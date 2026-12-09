import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok } from '@/lib/http'

/** الجلسة المفتوحة الحالية مع الحركات والملخص */
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'cash.open' }, async (session) => {
    const cashSession = await db.cashSession.findFirst({
      where: { tenantId: session.tenantId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
      },
    })

    let totalIn = 0
    let totalOut = 0
    if (cashSession) {
      for (const m of cashSession.movements) {
        if (m.movementType === 'OPENING') continue
        if (m.amount >= 0) totalIn += m.amount
        else totalOut += Math.abs(m.amount)
      }
    }

    const history = await db.cashSession.findMany({
      where: { tenantId: session.tenantId, status: 'CLOSED' },
      orderBy: { closedAt: 'desc' },
      take: 10,
      select: {
        id: true, openedAt: true, closedAt: true, openingBalance: true,
        expectedBalance: true, actualBalance: true, variance: true,
      },
    })

    return ok({
      cashSession: cashSession
        ? {
            ...cashSession,
            totalIn,
            totalOut,
            expectedBalance: cashSession.openingBalance + totalIn - totalOut,
          }
        : null,
      history,
    })
  })
}
