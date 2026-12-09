import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok } from '@/lib/http'
import { localDayKey } from '@/lib/tz'

// مؤشرات حقيقية من قاعدة البيانات — لا أرقام وهمية
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'reports.read' }, async (session) => {
    const tid = session.tenantId
    const today = localDayKey()

    const [
      salesTodayAgg,
      paymentsTodayAgg,
      issuedInvoices,
      ordersInProgress,
      readyForPickup,
      overdueOrders,
      lowStockProducts,
      cashSession,
      recentSales,
      recentOrders,
      pendingSync,
      todaySaleItems,
    ] = await Promise.all([
      // مبيعات اليوم = مجموع المبيعات المعتمدة (وليس النقد)
      db.sale.aggregate({
        where: { tenantId: tid, soldDay: today, status: 'COMPLETED' },
        _sum: { totalAmount: true },
      }),
      // المحصل اليوم = مدفوعات ناقصة المعكوسات (السجلات السالبة)
      db.payment.aggregate({
        where: { tenantId: tid, paidDay: today, status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      db.invoice.findMany({
        where: { tenantId: tid, status: 'ISSUED', isCreditNote: false },
        select: { totalAmount: true, allocations: { select: { allocatedAmount: true } } },
      }),
      db.opticalOrder.count({
        where: {
          tenantId: tid,
          status: { in: ['PENDING', 'SENT_TO_LAB', 'RECEIVED_FROM_LAB', 'IN_PREPARATION', 'QUALITY_CHECK', 'READY_FOR_PICKUP'] },
        },
      }),
      db.opticalOrder.count({
        where: { tenantId: tid, status: 'READY_FOR_PICKUP' },
      }),
      db.opticalOrder.findMany({
        where: {
          tenantId: tid,
          status: { in: ['PENDING', 'SENT_TO_LAB', 'RECEIVED_FROM_LAB', 'IN_PREPARATION', 'QUALITY_CHECK', 'READY_FOR_PICKUP'] },
          promisedAt: { lt: today },
        },
        orderBy: { promisedAt: 'asc' },
        take: 10,
        include: { customer: { select: { fullName: true, phone: true } } },
      }),
      (async () => {
        const products = await db.product.findMany({
          where: { tenantId: tid, trackStock: true, isActive: true, deletedAt: null },
          select: { id: true, name: true, sku: true, reorderLevel: true },
        })
        const ids = products.map((p) => p.id)
        if (!ids.length) return []
        const movements = await db.stockMovement.groupBy({
          by: ['productId'],
          where: { tenantId: tid, productId: { in: ids } },
          _sum: { quantity: true },
        })
        const balanceMap = new Map(movements.map((m) => [m.productId, m._sum.quantity || 0]))
        return products
          .map((p) => ({ ...p, balance: balanceMap.get(p.id) ?? 0 }))
          .filter((p) => p.balance <= (p.reorderLevel ?? 0))
          .slice(0, 10)
      })(),
      db.cashSession.findFirst({
        where: { tenantId: tid, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
        include: {
          movements: { orderBy: { createdAt: 'desc' }, take: 50 },
          _count: { select: { movements: true } },
        },
      }),
      db.sale.findMany({
        where: { tenantId: tid, status: 'COMPLETED' },
        orderBy: { soldAt: 'desc' },
        take: 6,
        include: { customer: { select: { fullName: true } } },
      }),
      db.opticalOrder.findMany({
        where: { tenantId: tid },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: { customer: { select: { fullName: true } } },
      }),
      db.syncOutbox.count({ where: { tenantId: tid, status: 'PENDING' } }),
      db.saleItem.findMany({
        where: { sale: { tenantId: tid, soldDay: today, status: 'COMPLETED' } },
        select: { lineTotal: true, unitCostSnapshot: true, quantity: true },
      }),
    ])

    // المستحق = فواتير صادرة - تخصيصات
    const outstanding = issuedInvoices.reduce(
      (acc, inv) =>
        acc + inv.totalAmount - inv.allocations.reduce((a, al) => a + al.allocatedAmount, 0),
      0
    )

    // هامش اليوم التقديري = سطور المبيعات - (تكلفة × كمية)
    const marginToday = todaySaleItems.reduce(
      (acc, it) => acc + (it.lineTotal - (it.unitCostSnapshot ?? 0) * it.quantity),
      0
    )

    // ملخص الصندوق: الافتتاحي + الداخل - الخارج
    let cashExpected = 0
    if (cashSession) {
      cashExpected = cashSession.openingBalance
      for (const m of cashSession.movements) {
        if (m.amount > 0) cashExpected += m.amount
        else cashExpected += m.amount // سالب أصلاً
      }
    }

    return ok({
      todayKey: today,
      kpis: {
        salesToday: salesTodayAgg._sum.totalAmount || 0,
        collectedToday: paymentsTodayAgg._sum.amount || 0,
        outstanding,
        ordersInProgress,
        readyForPickup,
        marginToday,
      },
      overdueOrders,
      lowStockProducts,
      cash: cashSession
        ? {
            id: cashSession.id,
            openedAt: cashSession.openedAt,
            openingBalance: cashSession.openingBalance,
            expectedBalance: cashExpected,
            movementsCount: cashSession._count.movements,
          }
        : null,
      recentSales,
      recentOrders,
      pendingSync,
    })
  })
}
