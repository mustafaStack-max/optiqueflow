import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { localDayKey } from '@/lib/tz'

const schema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        quantity: z.number().int().min(0).max(1000),
      })
    )
    .min(1)
    .max(50),
})

type Ctx = { params: Promise<{ id: string }> }

/** استلام بضاعة — زيادة المخزون فقط عند الاستلام المؤكد داخل معاملة */
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'purchases.receive' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const po = await db.purchaseOrder.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { items: { include: { product: true } } },
    })
    if (!po) throw new ApiError(404, 'NOT_FOUND', 'أمر الشراء غير موجود.')
    if (po.status === 'CANCELLED') throw new ApiError(409, 'BAD_STATE', 'أمر الشراء ملغى.')

    const today = localDayKey()

    const result = await db.$transaction(async (tx) => {
      let fullyReceived = true
      for (const line of body.lines) {
        const item = po.items.find((i) => i.id === line.itemId)
        if (!item) throw new ApiError(404, 'NOT_FOUND', 'صنف استلام غير موجود في الأمر.')
        const newReceived = item.quantityReceived + line.quantity
        if (newReceived > item.quantityOrdered) {
          throw new ApiError(400, 'OVER_RECEIVE', `الكمية المستلمة من ${item.product?.name || 'صنف'} أكبر من المطلوبة.`)
        }
        if (line.quantity > 0) {
          await tx.purchaseOrderItem.update({
            where: { id: item.id },
            data: { quantityReceived: newReceived },
          })
          await tx.stockMovement.create({
            data: {
              tenantId: session.tenantId,
              productId: item.productId,
              movementType: 'PURCHASE_RECEIPT',
              quantity: line.quantity,
              unitCost: item.unitCost,
              referenceType: 'PURCHASE_ORDER',
              referenceId: po.id,
              reason: `استلام أمر الشراء ${po.orderNumber}`,
              occurredDay: today,
              createdBy: session.userId,
              eventId: crypto.randomUUID(),
            },
          })
        }
        if (newReceived < item.quantityOrdered) fullyReceived = false
      }

      const newStatus = fullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED'
      const updated = await tx.purchaseOrder.update({
        where: { id },
        data: { status: newStatus },
      })

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'purchase.received',
        entityType: 'purchase_order',
        entityId: po.id,
        after: { status: newStatus, lines: body.lines.map((l) => l.quantity) },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'purchase_order',
        entityId: po.id,
        eventType: 'purchase.received',
        payload: { status: newStatus },
      })
      return updated
    })

    return ok({ order: result })
  })
}
