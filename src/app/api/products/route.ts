import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { PRODUCT_TYPES } from '@/lib/constants'

const variantSchema = z.object({
  id: z.string().uuid().optional(),
  variantSku: z.string().trim().max(64).optional().nullable(),
  color: z.string().trim().max(64).optional().nullable(),
  size: z.string().trim().max(64).optional().nullable(),
  model: z.string().trim().max(64).optional().nullable(),
  shape: z.string().trim().max(64).optional().nullable(),
  material: z.string().trim().max(64).optional().nullable(),
  purchasePrice: z.number().int().min(0).max(9_999_999_999).optional().nullable(),
  sellingPrice: z.number().int().min(0).max(9_999_999_999).optional().nullable(),
})

const createSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  barcode: z.string().trim().max(64).optional().nullable(),
  name: z.string().trim().min(2).max(200),
  productType: z.enum(PRODUCT_TYPES),
  categoryId: z.string().uuid().optional().nullable(),
  brandId: z.string().uuid().optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  purchasePrice: z.number().int().min(0).max(9_999_999_999),
  sellingPrice: z.number().int().min(0).max(9_999_999_999),
  reorderLevel: z.number().int().min(0).max(9999).optional().nullable(),
  trackStock: z.boolean().optional(),
  variants: z.array(variantSchema).max(50).optional(),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.read' }, async (session) => {
    const url = new URL(req.url)
    const q = (url.searchParams.get('q') || '').trim()
    const type = url.searchParams.get('type') || undefined
    const categoryId = url.searchParams.get('categoryId') || undefined
    const includeInactive = url.searchParams.get('all') === '1'
    const forSale = url.searchParams.get('forSale') === '1'
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where: Prisma.ProductWhereInput = {
      tenantId: session.tenantId,
      deletedAt: null,
      ...(includeInactive ? {} : { isActive: true }),
      ...(type ? { productType: type } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { sku: { contains: q } },
              { barcode: { contains: q } },
            ],
          }
        : {}),
    }

    const [total, products] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          category: { select: { name: true } },
          brand: { select: { name: true } },
          variants: { where: { isActive: true } },
          ...(forSale ? {} : {}),
        },
      }),
    ])

    // أرصدة المخزون من مجموع الحركات (Ledger)
    const ids = products.map((p) => p.id)
    const movements = ids.length
      ? await db.stockMovement.groupBy({
          by: ['productId'],
          where: { tenantId: session.tenantId, productId: { in: ids } },
          _sum: { quantity: true },
        })
      : []
    const balanceMap = new Map(movements.map((m) => [m.productId, m._sum.quantity || 0]))

    return ok({
      total,
      page,
      perPage,
      products: products.map((p) => ({
        ...p,
        balance: p.trackStock ? (balanceMap.get(p.id) ?? 0) : null,
      })),
    })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)

    const dup = await db.product.findFirst({
      where: { tenantId: session.tenantId, sku: body.sku, deletedAt: null },
    })
    if (dup) throw new ApiError(409, 'SKU_TAKEN', 'هذا الرمز مستخدم لمنتج آخر.')

    const product = await db.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          tenantId: session.tenantId,
          sku: body.sku,
          barcode: body.barcode || null,
          name: body.name,
          productType: body.productType,
          categoryId: body.categoryId || null,
          brandId: body.brandId || null,
          description: body.description || null,
          purchasePrice: body.purchasePrice,
          sellingPrice: body.sellingPrice,
          reorderLevel: body.reorderLevel ?? null,
          trackStock: body.productType === 'SERVICE' ? false : (body.trackStock ?? true),
          createdBy: session.userId,
          ...(body.variants?.length
            ? {
                variants: {
                  create: body.variants.map((v) => ({
                    tenantId: session.tenantId,
                    variantSku: v.variantSku || null,
                    color: v.color || null,
                    size: v.size || null,
                    model: v.model || null,
                    shape: v.shape || null,
                    material: v.material || null,
                    purchasePrice: v.purchasePrice ?? null,
                    sellingPrice: v.sellingPrice ?? null,
                  })),
                },
              }
            : {}),
        },
        include: { variants: true },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'product.created',
        entityType: 'product',
        entityId: p.id,
        after: { sku: p.sku, name: p.name, productType: p.productType },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'product',
        entityId: p.id,
        eventType: 'product.created',
        payload: { sku: p.sku, name: p.name },
      })
      return p
    })

    return ok({ product }, { status: 201 })
  })
}
