import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'

const schema = z.object({
  reason: z.string().trim().min(3).max(500),
})

type Ctx = { params: Promise<{ id: string }> }

/** عكس دفعة — سجل سالب مرتبط بالأصل. لا حذف أبداً (Append-only) */
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'payments.reverse' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const payment = await db.payment.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { allocations: true },
    })
    if (!payment) throw new ApiError(404, 'NOT_FOUND', 'الدفعة غير موجودة.')
    if (payment.status === 'REVERSED') throw new ApiError(409, 'ALREADY_REVERSED', 'الدفعة معكوسة سابقاً.')
    if (payment.amount < 0) throw new ApiError(409, 'IS_REVERSAL', 'هذه عملية عكسية أصلاً.')

    const today = localDayKey()
    const settings = await db.tenantSetting.findUnique({ where: { tenantId: session.tenantId } })

    const result = await db.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: payment.id }, data: { status: 'REVERSED' } })

      const paymentNumber = await nextDocNumber(tx, session.tenantId, 'PAYMENT', settings?.paymentPrefix ?? 'RCP')
      const reversal = await tx.payment.create({
        data: {
          tenantId: session.tenantId,
          paymentNumber,
          paymentMethod: payment.paymentMethod,
          amount: -payment.amount,
          customerId: payment.customerId,
          orderId: payment.orderId,
          paidDay: today,
          reference: payment.paymentNumber,
          note: `عكس الدفعة ${payment.paymentNumber}: ${body.reason}`,
          status: 'COMPLETED',
          receivedBy: session.userId,
          reversedPaymentId: payment.id,
        },
      })

      // حركة صندوق عكسية إذا كانت الأصلية نقدية ومرتبطة بجلسة
      if (payment.paymentMethod === 'CASH') {
        const openSession = await tx.cashSession.findFirst({
          where: { tenantId: session.tenantId, status: 'OPEN' },
        })
        if (openSession) {
          await tx.cashMovement.create({
            data: {
              tenantId: session.tenantId,
              cashSessionId: openSession.id,
              movementType: 'REFUND',
              amount: -payment.amount,
              sourceType: 'PAYMENT',
              sourceId: reversal.id,
              reason: body.reason,
              createdBy: session.userId,
              createdDay: today,
            },
          })
        }
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'payment.reversed',
        entityType: 'payment',
        entityId: payment.id,
        after: { reversalNumber: paymentNumber, reason: body.reason },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'payment',
        entityId: reversal.id,
        eventType: 'payment.reversed',
        payload: { originalPaymentId: payment.id, amount: -payment.amount },
      })
      return reversal
    })

    return ok({ reversal: result }, { status: 201 })
  })
}
