import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { localDayKey } from '@/lib/tz'

const schema = z.object({
  movementType: z.enum(['EXPENSE', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT']),
  amount: z.number().int().min(1).max(99_999_999),
  reason: z.string().trim().min(3).max(300),
})

/** حركة صندوق يدوية: مصروف/إيداع/سحب/تسوية — بسبب إجباري */
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'cash.expenses' }, async (session) => {
    const body = await parseBody(req, schema)

    const openSession = await db.cashSession.findFirst({
      where: { tenantId: session.tenantId, status: 'OPEN' },
    })
    if (!openSession) throw new ApiError(409, 'NO_CASH_SESSION', 'لا توجد جلسة مفتوحة.')

    const today = localDayKey()
    const signed = body.movementType === 'DEPOSIT' || body.movementType === 'ADJUSTMENT'
      ? body.amount
      : -body.amount

    const movement = await db.$transaction(async (tx) => {
      const m = await tx.cashMovement.create({
        data: {
          tenantId: session.tenantId,
          cashSessionId: openSession.id,
          movementType: body.movementType,
          amount: signed,
          reason: body.reason,
          createdBy: session.userId,
          createdDay: today,
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: `cash.${body.movementType.toLowerCase()}`,
        entityType: 'cash_session',
        entityId: openSession.id,
        after: { amount: signed, reason: body.reason },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'cash_movement',
        entityId: m.id,
        eventType: 'cash.movement',
        payload: { type: body.movementType, amount: signed },
      })
      return m
    })

    return ok({ movement }, { status: 201 })
  })
}
