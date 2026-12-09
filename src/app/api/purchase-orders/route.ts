import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'

const itemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(1000),
  unitCost: z.number().int().min(0).max(9_999_999_999),
})

const createSchema = z.object({
  supplierId: z.string().uuid(),
  expectedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(itemSchema).min(1).max(50),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'purchases.read' }, async (session) => {
    const url = new URL(req.url)
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where = { tenantId: session.tenantId }
    const [total, orders] = await Promise.all([
      db.purchaseOrder.count({ where }),
      db.purchaseOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          supplier: { select: { id: true, name: true } },
          items: { include: { product: { select: { name: true, sku: true } } } },
          _count: { select: { items: true } },
        },
      }),
    ])
    return ok({ total, page, perPage, orders })
  })
}

/** أمر شراء — يسجل DRAFT ثم يرسل ثم يُستلم (الاستلام فقط يزيد المخزون) */
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'purchases.create' }, async (session) => {
    const body = await parseBody(req, createSchema)

    const supplier = await db.supplier.findFirst({
      where: { id: body.supplierId, tenantId: session.tenantId },
    })
    if (!supplier) throw new ApiError(404, 'NOT_FOUND', 'المورد غير موجود.')

    for (const item of body.items) {
      const p = await db.product.findFirst({
        where: { id: item.productId, tenantId: session.tenantId, deletedAt: null },
      })
      if (!p) throw new ApiError(404, 'NOT_FOUND', 'صنف في أمر الشراء غير موجود.')
    }

    const total = body.items.reduce((acc, i) => acc + i.unitCost * i.quantity, 0)
    const settings = await db.tenantSetting.findUnique({ where: { tenantId: session.tenantId } })
    const today = localDayKey()

    const order = await db.$transaction(async (tx) => {
      const orderNumber = await nextDocNumber(tx, session.tenantId, 'PURCHASE', settings?.purchasePrefix ?? 'ACH')
      const po = await tx.purchaseOrder.create({
        data: {
          tenantId: session.tenantId,
          supplierId: body.supplierId,
          orderNumber,
          status: 'DRAFT',
          orderedAt: today,
          expectedAt: body.expectedAt ?? null,
          totalAmount: total,
          notes: body.notes ?? null,
          createdBy: session.userId,
          items: {
            create: body.items.map((i) => ({
              tenantId: session.tenantId,
              productId: i.productId,
              quantityOrdered: i.quantity,
              unitCost: i.unitCost,
            })),
          },
        },
        include: { items: true },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'purchase_order',
        entityId: po.id,
        eventType: 'purchase.created',
        payload: { orderNumber, total },
      })
      return po
    })

    return ok({ order }, { status: 201 })
  })
}
