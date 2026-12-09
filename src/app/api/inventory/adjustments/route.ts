import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { localDayKey } from '@/lib/tz'

const adjustSchema = z.object({
  productId: z.string().uuid(),
  direction: z.enum(['IN', 'OUT']),
  quantity: z.number().int().min(1).max(10000),
  reason: z.string().trim().min(3).max(300),
})

// تسوية مخزنية — سبب إجباري + حركة Ledger + تدقيق + Outbox
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'inventory.adjust' }, async (session) => {
    const body = await parseBody(req, adjustSchema)

    const product = await db.product.findFirst({
      where: { id: body.productId, tenantId: session.tenantId, deletedAt: null },
    })
    if (!product) throw new ApiError(404, 'NOT_FOUND', 'المنتج غير موجود.')
    if (!product.trackStock) {
      throw new ApiError(400, 'NOT_TRACKED', 'هذا المنتج لا يتبع المخزون.')
    }

    const movement = await db.$transaction(async (tx) => {
      const m = await tx.stockMovement.create({
        data: {
          tenantId: session.tenantId,
          productId: product.id,
          movementType: body.direction === 'IN' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
          quantity: body.direction === 'IN' ? body.quantity : -body.quantity,
          unitCost: product.purchasePrice,
          referenceType: 'ADJUSTMENT',
          reason: body.reason,
          occurredDay: localDayKey(),
          createdBy: session.userId,
          eventId: crypto.randomUUID(),
        },
        include: { product: { select: { name: true, sku: true } } },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'inventory.adjusted',
        entityType: 'product',
        entityId: product.id,
        after: { direction: body.direction, quantity: body.quantity, reason: body.reason },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'stock_movement',
        entityId: m.id,
        eventType: 'stock.adjusted',
        payload: { productId: product.id, sku: product.sku, quantity: m.quantity, reason: body.reason },
      })
      return m
    })

    return ok({ movement }, { status: 201 })
  })
}
