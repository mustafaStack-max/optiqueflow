import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok } from '@/lib/http'
import { localDayKey, addDays } from '@/lib/tz'

/** تقارير مجمعة لفترة — كل الأرقام من استعلامات حقيقية */
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'reports.read' }, async (session) => {
    const url = new URL(req.url)
    const to = url.searchParams.get('to') || localDayKey()
    const from = url.searchParams.get('from') || addDays(to, -29)
    const tid = session.tenantId

    const [
      salesByDayRaw,
      paymentsByDayRaw,
      salesItems,
      ordersByStatus,
      topProductsRaw,
      expensesAgg,
      slowProducts,
      lowStock,
      purchasesBySupplierRaw,
      cashByDayRaw,
    ] = await Promise.all([
      db.sale.groupBy({
        by: ['soldDay'],
        where: { tenantId: tid, status: 'COMPLETED', soldDay: { gte: from, lte: to } },
        _sum: { totalAmount: true },
        orderBy: { soldDay: 'asc' },
      }),
      db.payment.groupBy({
        by: ['paidDay'],
        where: { tenantId: tid, status: 'COMPLETED', paidDay: { gte: from, lte: to } },
        _sum: { amount: true },
        orderBy: { paidDay: 'asc' },
      }),
      db.saleItem.findMany({
        where: { sale: { tenantId: tid, status: 'COMPLETED', soldDay: { gte: from, lte: to } } },
        select: {
          descriptionSnapshot: true, quantity: true, lineTotal: true, unitCostSnapshot: true,
        },
      }),
      db.opticalOrder.groupBy({
        by: ['status'],
        where: { tenantId: tid },
        _count: { id: true },
      }),
      db.saleItem.groupBy({
        by: ['productId'],
        where: { sale: { tenantId: tid, status: 'COMPLETED', soldDay: { gte: from, lte: to } }, productId: { not: null } },
        _sum: { quantity: true, lineTotal: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 10,
      }),
      db.expense.aggregate({
        where: { tenantId: tid, expenseDate: { gte: from, lte: to } },
        _sum: { amount: true },
      }),
      (async () => {
        // الأقل حركة: منتجات مخزنة بلا مبيعات في الفترة
        const soldIds = await db.saleItem.findMany({
          where: { sale: { tenantId: tid, soldDay: { gte: from, lte: to } }, productId: { not: null } },
          select: { productId: true },
          distinct: ['productId'],
        })
        const soldSet = new Set(soldIds.map((s) => s.productId))
        const products = await db.product.findMany({
          where: { tenantId: tid, trackStock: true, isActive: true, deletedAt: null },
          select: { id: true, name: true, sku: true, purchasePrice: true },
        })
        const ids = products.map((p) => p.id)
        const movements = ids.length
          ? await db.stockMovement.groupBy({
              by: ['productId'],
              where: { tenantId: tid, productId: { in: ids } },
              _sum: { quantity: true },
            })
          : []
        const balMap = new Map(movements.map((m) => [m.productId, m._sum.quantity || 0]))
        return products
          .filter((p) => !soldSet.has(p.id))
          .map((p) => ({ ...p, balance: balMap.get(p.id) ?? 0, stockValue: (balMap.get(p.id) ?? 0) * p.purchasePrice }))
          .sort((a, b) => b.stockValue - a.stockValue)
          .slice(0, 10)
      })(),
      (async () => {
        const products = await db.product.findMany({
          where: { tenantId: tid, trackStock: true, isActive: true, deletedAt: null },
          select: { id: true, name: true, sku: true, reorderLevel: true },
        })
        const ids = products.map((p) => p.id)
        const movements = ids.length
          ? await db.stockMovement.groupBy({
              by: ['productId'],
              where: { tenantId: tid, productId: { in: ids } },
              _sum: { quantity: true },
            })
          : []
        const balMap = new Map(movements.map((m) => [m.productId, m._sum.quantity || 0]))
        return products
          .map((p) => ({ ...p, balance: balMap.get(p.id) ?? 0 }))
          .filter((p) => p.balance <= (p.reorderLevel ?? 0))
      })(),
      db.purchaseOrder.groupBy({
        by: ['supplierId'],
        where: { tenantId: tid, orderedAt: { gte: from, lte: to }, status: { not: 'CANCELLED' } },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      db.cashMovement.groupBy({
        by: ['createdDay'],
        where: { tenantId: tid, createdDay: { gte: from, lte: to }, movementType: { not: 'OPENING' } },
        _sum: { amount: true },
        orderBy: { createdDay: 'asc' },
      }),
    ])

    const grossSales = salesByDayRaw.reduce((acc, s) => acc + (s._sum.totalAmount || 0), 0)
    const netCollected = paymentsByDayRaw.reduce((acc, p) => acc + (p._sum.amount || 0), 0)
    const itemsSold = salesItems.reduce((acc, i) => acc + i.quantity, 0)
    const margin = salesItems.reduce(
      (acc, i) => acc + (i.lineTotal - (i.unitCostSnapshot ?? 0) * i.quantity),
      0
    )

    // أسماء المنتجات والموردين
    const topIds = topProductsRaw.map((t) => t.productId).filter((x): x is string => !!x)
    const [topProducts, supplierNames] = await Promise.all([
      topIds.length
        ? db.product.findMany({
            where: { id: { in: topIds } },
            select: { id: true, name: true, sku: true },
          })
        : Promise.resolve([]),
      db.supplier.findMany({
        where: { tenantId: tid },
        select: { id: true, name: true },
      }),
    ])
    const prodMap = new Map(topProducts.map((p) => [p.id, p]))
    const suppMap = new Map(supplierNames.map((s) => [s.id, s.name]))

    const topList = topProductsRaw
      .filter((t) => t.productId)
      .map((t) => ({
        name: prodMap.get(t.productId!)?.name || '—',
        sku: prodMap.get(t.productId!)?.sku || '',
        quantity: t._sum.quantity || 0,
        revenue: t._sum.lineTotal || 0,
      }))

    const purchasesBySupplier = purchasesBySupplierRaw.map((p) => ({
      name: suppMap.get(p.supplierId) || '—',
      count: p._count.id,
      total: p._sum.totalAmount || 0,
    }))

    // المستحق من الفواتير الصادرة (كل الوقت)
    const issuedInvoices = await db.invoice.findMany({
      where: { tenantId: tid, status: 'ISSUED', isCreditNote: false },
      select: { totalAmount: true, allocations: { where: { payment: { status: 'COMPLETED' } }, select: { allocatedAmount: true } } },
    })
    const debts = issuedInvoices.reduce(
      (acc, inv) => acc + inv.totalAmount - inv.allocations.reduce((a, al) => a + al.allocatedAmount, 0),
      0
    )

    return ok({
      from,
      to,
      summary: {
        grossSales,
        netCollected,
        expenses: expensesAgg._sum.amount || 0,
        margin,
        itemsSold,
        debts,
      },
      salesByDay: salesByDayRaw.map((s) => ({ day: s.soldDay, total: s._sum.totalAmount || 0 })),
      collectedByDay: paymentsByDayRaw.map((p) => ({ day: p.paidDay, total: p._sum.amount || 0 })),
      cashByDay: cashByDayRaw.map((c) => ({ day: c.createdDay, total: c._sum.amount || 0 })),
      ordersByStatus: ordersByStatus.map((o) => ({ status: o.status, count: o._count.id })),
      topProducts: topList,
      slowProducts,
      lowStock,
      purchasesBySupplier,
    })
  })
}
