import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { ORDER_TRANSITIONS } from '@/lib/constants'

const schema = z.object({
  status: z.string().min(1),
  note: z.string().trim().max(500).optional(),
})

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'orders.update' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const order = await db.opticalOrder.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { reservations: { where: { status: 'ACTIVE' } } },
    })
    if (!order) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.')

    const allowed = ORDER_TRANSITIONS[order.status] || []
    if (!allowed.includes(body.status as never)) {
      throw new ApiError(400, 'BAD_TRANSITION', `انتقال غير مسموح من ${order.status} إلى ${body.status}`)
    }
    if (body.status === 'DELIVERED' && !hasPermDelivery(session.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'تسليم الطلب يتطلب صلاحية أعلى.')
    }

    const isCancel = body.status === 'CANCELLED'

    const updated = await db.$transaction(async (tx) => {
      const o = await tx.opticalOrder.update({
        where: { id },
        data: {
          status: body.status,
          ...(body.status === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
          ...(isCancel ? { cancelledAt: new Date() } : {}),
        },
      })

      // تحرير الحجوزات عند الإلغاء
      if (isCancel && order.reservations.length > 0) {
        await tx.stockReservation.updateMany({
          where: { orderId: id, status: 'ACTIVE' },
          data: { status: 'RELEASED' },
        })
      }

      await tx.orderStatusHistory.create({
        data: {
          tenantId: session.tenantId,
          orderId: id,
          fromStatus: order.status,
          toStatus: body.status,
          note: body.note || null,
          changedBy: session.userId,
        },
      })

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: `order.status.${body.status.toLowerCase()}`,
        entityType: 'order',
        entityId: id,
        after: { from: order.status, to: body.status },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'order',
        entityId: id,
        eventType: 'order.status_changed',
        payload: { from: order.status, to: body.status },
      })
      return o
    })

    return ok({ order: updated })
  })
}

// التسليم النهائي: OPTICIAN/MANAGER/OWNER (كلها تملك orders.complete)
function hasPermDelivery(role: string): boolean {
  return ['OWNER', 'MANAGER', 'OPTICIAN'].includes(role)
}
