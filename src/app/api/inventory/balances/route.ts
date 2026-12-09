import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, parseIntParam } from '@/lib/http'

// قائمة الأرصدة — Ledger مجموع الحركات + المحجوز
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'inventory.read' }, async (session) => {
    const url = new URL(req.url)
    const q = (url.searchParams.get('q') || '').trim()
    const type = url.searchParams.get('type') || undefined
    const onlyLow = url.searchParams.get('low') === '1'
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 50)

    const where = {
      tenantId: session.tenantId,
      deletedAt: null,
      trackStock: true,
      isActive: true,
      ...(type ? { productType: type } : {}),
      ...(q
        ? { OR: [{ name: { contains: q } }, { sku: { contains: q } }] }
        : {}),
    }

    const [total, products] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: { category: { select: { name: true } }, brand: { select: { name: true } } },
      }),
    ])

    const ids = products.map((p) => p.id)
    const [movements, reservations] = await Promise.all([
      ids.length
        ? db.stockMovement.groupBy({
            by: ['productId'],
            where: { tenantId: session.tenantId, productId: { in: ids } },
            _sum: { quantity: true },
          })
        : Promise.resolve([]),
      ids.length
        ? db.stockReservation.groupBy({
            by: ['productId'],
            where: {
              tenantId: session.tenantId,
              productId: { in: ids },
              status: 'ACTIVE',
            },
            _sum: { quantity: true },
          })
        : Promise.resolve([]),
    ])
    const balanceMap = new Map(movements.map((m) => [m.productId, m._sum.quantity || 0]))
    const reservedMap = new Map(reservations.map((r) => [r.productId, r._sum.quantity || 0]))

    let items = products.map((p) => {
      const balance = balanceMap.get(p.id) ?? 0
      const reserved = reservedMap.get(p.id) ?? 0
      const reorderLevel = p.reorderLevel ?? 0
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        productType: p.productType,
        category: p.category?.name ?? null,
        brand: p.brand?.name ?? null,
        purchasePrice: p.purchasePrice,
        reorderLevel: p.reorderLevel,
        balance,
        reserved,
        available: balance - reserved,
        isLow: balance <= reorderLevel,
      }
    })
    if (onlyLow) items = items.filter((i) => i.isLow)

    return ok({ total, page, perPage, items })
  })
}
