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

// تسجيل دفعة على طلب (قبل التحويل لبيع) — تُخصص تلقائياً للفاتورة عند التحويل
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'payments.create' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const order = await db.opticalOrder.findFirst({
      where: { id, tenantId: session.tenantId },
    })
    if (!order) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.')
    if (['DELIVERED', 'CANCELLED'].includes(order.status)) {
      throw new ApiError(409, 'BAD_STATE', 'الطلب مغلق — لا يمكن تسجيل دفعات عليه.')
    }
    const existingPayments = await db.payment.findMany({
      where: { tenantId: session.tenantId, orderId: order.id, status: 'COMPLETED' },
    })

    const paid = existingPayments.reduce((acc, p) => acc + p.amount, 0)
    if (paid + body.amount > order.totalAmount) {
      throw new ApiError(400, 'OVERPAY', 'مجموع الدفعات يتجاوز إجمالي الطلب.')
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
          customerId: order.customerId,
          orderId: order.id,
          paidDay: today,
          reference: order.orderNumber,
          note: body.note || `دفعة على طلب ${order.orderNumber}`,
          receivedBy: session.userId,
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
        action: 'order.payment_added',
        entityType: 'order',
        entityId: order.id,
        after: { amount: body.amount, method: body.method },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'payment',
        entityId: p.id,
        eventType: 'payment.created',
        payload: { amount: body.amount, method: body.method, orderId: order.id },
      })
      return p
    })

    return ok({ payment }, { status: 201 })
  })
}
