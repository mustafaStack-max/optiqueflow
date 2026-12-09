import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { PRODUCT_TYPES } from '@/lib/constants'

const updateSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  barcode: z.string().trim().max(64).optional().nullable(),
  productType: z.enum(PRODUCT_TYPES).optional(),
  categoryId: z.string().uuid().optional().nullable(),
  brandId: z.string().uuid().optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  purchasePrice: z.number().int().min(0).max(9_999_999_999).optional(),
  sellingPrice: z.number().int().min(0).max(9_999_999_999).optional(),
  reorderLevel: z.number().int().min(0).max(9999).optional().nullable(),
  trackStock: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'products.read' }, async (session) => {
    const { id } = await ctx.params
    const product = await db.product.findFirst({
      where: { id, tenantId: session.tenantId, deletedAt: null },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        variants: true,
      },
    })
    if (!product) throw new ApiError(404, 'NOT_FOUND', 'المنتج غير موجود.')

    const [agg] = await db.stockMovement.aggregate({
      where: { tenantId: session.tenantId, productId: id },
      _sum: { quantity: true },
    })

    return ok({ product, balance: agg._sum.quantity || 0 })
  })
}

export async function PATCH(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'products.manage' }, async (session) => {
    const { id } = await ctx.params
    const existing = await db.product.findFirst({
      where: { id, tenantId: session.tenantId, deletedAt: null },
    })
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'المنتج غير موجود.')

    const body = await parseBody(req, updateSchema)

    const updated = await db.$transaction(async (tx) => {
      const p = await tx.product.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.barcode !== undefined ? { barcode: body.barcode || null } : {}),
          ...(body.productType !== undefined ? { productType: body.productType } : {}),
          ...(body.categoryId !== undefined ? { categoryId: body.categoryId || null } : {}),
          ...(body.brandId !== undefined ? { brandId: body.brandId || null } : {}),
          ...(body.description !== undefined ? { description: body.description || null } : {}),
          ...(body.purchasePrice !== undefined ? { purchasePrice: body.purchasePrice } : {}),
          ...(body.sellingPrice !== undefined ? { sellingPrice: body.sellingPrice } : {}),
          ...(body.reorderLevel !== undefined ? { reorderLevel: body.reorderLevel } : {}),
          ...(body.trackStock !== undefined ? { trackStock: body.trackStock } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: body.isActive === false ? 'product.deactivated' : 'product.updated',
        entityType: 'product',
        entityId: id,
        before: { name: existing.name, sellingPrice: existing.sellingPrice },
        after: { name: p.name, sellingPrice: p.sellingPrice },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'product',
        entityId: id,
        eventType: 'product.updated',
        payload: { name: p.name },
      })
      return p
    })

    return ok({ product: updated })
  })
}
