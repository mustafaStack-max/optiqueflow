import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'
import { PAYMENT_METHODS } from '@/lib/constants'

const schema = z.object({
  amount: z.number().int().min(1).max(9_999_999_999),
  method: z.enum(PAYMENT_METHODS),
  note: z.string().trim().max(300).optional().nullable(),
})

type Ctx = { params: Promise<{ id: string }> }

/** دفعة مخصصة لفاتورة — لا تتجاوز المتبقي */
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'payments.create' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const invoice = await db.invoice.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        allocations: { where: { payment: { status: 'COMPLETED' } }, select: { allocatedAmount: true } },
      },
    })
    if (!invoice) throw new ApiError(404, 'NOT_FOUND', 'الفاتورة غير موجودة.')
    if (invoice.status !== 'ISSUED') throw new ApiError(409, 'BAD_STATE', 'الفاتورة ليست قابلة للدفع.')
    if (invoice.isCreditNote) throw new ApiError(409, 'CREDIT_NOTE', 'لا تُدفع الإشعارات الدائنة.')

    const paid = invoice.allocations.reduce((a, al) => a + al.allocatedAmount, 0)
    const remaining = invoice.totalAmount - paid
    if (body.amount > remaining) {
      throw new ApiError(400, 'OVERPAY', `المتبقي من الفاتورة ${remaining / 100} ولا يمكن قبول أكثر منه.`)
    }

    const today = localDayKey()
    const settings = await db.tenantSetting.findUnique({ where: { tenantId: session.tenantId } })

    const payment = await db.$transaction(async (tx) => {
      const paymentNumber = await nextDocNumber(tx, session.tenantId, 'PAYMENT', settings?.paymentPrefix ?? 'RCP')
      const p = await tx.payment.create({
        data: {
          tenantId: session.tenantId,
          paymentNumber,
          paymentMethod: body.method,
          amount: body.amount,
          customerId: invoice.customerId,
          paidDay: today,
          reference: invoice.invoiceNumber,
          note: body.note || `دفعة على فاتورة ${invoice.invoiceNumber}`,
          receivedBy: session.userId,
        },
      })
      await tx.paymentAllocation.create({
        data: {
          tenantId: session.tenantId,
          paymentId: p.id,
          invoiceId: invoice.id,
          allocatedAmount: body.amount,
        },
      })

      if (body.method === 'CASH') {
        const openSession = await tx.cashSession.findFirst({
          where: { tenantId: session.tenantId, status: 'OPEN' },
        })
        if (!openSession) throw new ApiError(409, 'NO_CASH_SESSION', 'افتح الصندوق أولاً لتسجيل دفعة نقدية.')
        await tx.cashMovement.create({
          data: {
            tenantId: session.tenantId,
            cashSessionId: openSession.id,
            movementType: 'PAYMENT_IN',
            amount: body.amount,
            sourceType: 'PAYMENT',
            sourceId: p.id,
            createdBy: session.userId,
            createdDay: today,
          },
        })
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'invoice.payment',
        entityType: 'invoice',
        entityId: invoice.id,
        after: { amount: body.amount, method: body.method },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'payment',
        entityId: p.id,
        eventType: 'payment.created',
        payload: { amount: body.amount, method: body.method, invoiceId: invoice.id },
      })
      return p
    })

    return ok({ payment, remaining: remaining - body.amount }, { status: 201 })
  })
}
