import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'
import { PAYMENT_METHODS } from '@/lib/constants'

const openSchema = z.object({
  openingBalance: z.number().int().min(0).max(99_999_999),
})

/** فتح جلسة صندوق — جلسة واحدة مفتوحة كحد أقصى */
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'cash.open' }, async (session) => {
    const body = await parseBody(req, openSchema)
    const existing = await db.cashSession.findFirst({
      where: { tenantId: session.tenantId, status: 'OPEN' },
    })
    if (existing) throw new ApiError(409, 'ALREADY_OPEN', 'توجد جلسة مفتوحة بالفعل.')

    const today = localDayKey()
    const cashSession = await db.$transaction(async (tx) => {
      const s = await tx.cashSession.create({
        data: {
          tenantId: session.tenantId,
          openedBy: session.userId,
          openedDay: today,
          openingBalance: body.openingBalance,
          status: 'OPEN',
        },
      })
      await tx.cashMovement.create({
        data: {
          tenantId: session.tenantId,
          cashSessionId: s.id,
          movementType: 'OPENING',
          amount: body.openingBalance,
          createdBy: session.userId,
          createdDay: today,
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'cash.opened',
        entityType: 'cash_session',
        entityId: s.id,
        after: { openingBalance: body.openingBalance },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'cash_session',
        entityId: s.id,
        eventType: 'cash.opened',
        payload: { openingBalance: body.openingBalance },
      })
      return s
    })

    return ok({ cashSession }, { status: 201 })
  })
}
