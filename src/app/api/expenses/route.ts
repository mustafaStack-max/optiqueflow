import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { localDayKey } from '@/lib/tz'
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/lib/constants'

const schema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(2).max(300),
  amount: z.number().int().min(1).max(99_999_999),
  paymentMethod: z.enum(PAYMENT_METHODS),
})

/** مصروف — يسجل دائماً، ويدخل الصندوق إذا كان نقدياً وجلسة مفتوحة */
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'cash.expenses' }, async (session) => {
    const body = await parseBody(req, schema)

    let cashMovementId: string | null = null
    const today = localDayKey()

    const expense = await db.$transaction(async (tx) => {
      const e = await tx.expense.create({
        data: {
          tenantId: session.tenantId,
          category: body.category,
          description: body.description,
          amount: body.amount,
          expenseDate: today,
          paymentMethod: body.paymentMethod,
          createdBy: session.userId,
        },
      })

      if (body.paymentMethod === 'CASH') {
        const openSession = await tx.cashSession.findFirst({
          where: { tenantId: session.tenantId, status: 'OPEN' },
        })
        if (!openSession) {
          throw new ApiError(409, 'NO_CASH_SESSION', 'افتح الصندوق أولاً لتسجيل مصروف نقدي.')
        }
        const m = await tx.cashMovement.create({
          data: {
            tenantId: session.tenantId,
            cashSessionId: openSession.id,
            movementType: 'EXPENSE',
            amount: -body.amount,
            sourceType: 'EXPENSE',
            sourceId: e.id,
            reason: body.description,
            createdBy: session.userId,
            createdDay: today,
          },
        })
        cashMovementId = m.id
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'expense.created',
        entityType: 'expense',
        entityId: e.id,
        after: { category: body.category, amount: body.amount, description: body.description },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'expense',
        entityId: e.id,
        eventType: 'expense.created',
        payload: { category: body.category, amount: body.amount },
      })
      return e
    })

    return ok({ expense, cashMovementId }, { status: 201 })
  })
}
