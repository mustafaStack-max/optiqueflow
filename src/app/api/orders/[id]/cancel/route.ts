import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

type Ctx = { params: Promise<{ id: string }> }

// إلغاء الطلب مع تحرير الحجوزات
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'orders.update' }, async (session) => {
    const { id } = await ctx.params
    const order = await db.opticalOrder.findFirst({
      where: { id, tenantId: session.tenantId },
    })
    if (!order) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.')
    if (order.status === 'DELIVERED') throw new ApiError(409, 'BAD_STATE', 'لا يمكن إلغاء طلب مسلّم.')
    if (order.status === 'CANCELLED') return ok({ order })
    const linkedSale = await db.sale.findFirst({
      where: { opticalOrderId: order.id },
      select: { id: true },
    })
    if (linkedSale) throw new ApiError(409, 'HAS_SALE', 'الطلب محوّل لعملية بيع — يُلغى عبر إشعار دائن.')

    const updated = await db.$transaction(async (tx) => {
      await tx.stockReservation.updateMany({
        where: { orderId: id, status: 'ACTIVE' },
        data: { status: 'RELEASED' },
      })
      const o = await tx.opticalOrder.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      })
      await tx.orderStatusHistory.create({
        data: {
          tenantId: session.tenantId,
          orderId: id,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          changedBy: session.userId,
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'order.cancelled',
        entityType: 'order',
        entityId: id,
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'order',
        entityId: id,
        eventType: 'order.cancelled',
        payload: { orderNumber: o.orderNumber },
      })
      return o
    })

    return ok({ order: updated })
  })
}
