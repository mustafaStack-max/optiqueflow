import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

const schema = z.object({
  actualBalance: z.number().int().min(0).max(99_999_999),
})

type Ctx = { params: Promise<{ id: string }> }

/** إغلاق الجلسة — حساب المتوقع والفرق. لا يغلق مرتين */
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'cash.close' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const cashSession = await db.cashSession.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { movements: true },
    })
    if (!cashSession) throw new ApiError(404, 'NOT_FOUND', 'الجلسة غير موجودة.')
    if (cashSession.status === 'CLOSED') throw new ApiError(409, 'ALREADY_CLOSED', 'الجلسة مغلقة بالفعل.')

    let expected = cashSession.openingBalance
    for (const m of cashSession.movements) {
      if (m.movementType === 'OPENING') continue // الافتتاحي محسوب في openingBalance
      expected += m.amount
    }
    const variance = body.actualBalance - expected

    const closed = await db.$transaction(async (tx) => {
      const s = await tx.cashSession.update({
        where: { id },
        data: {
          status: 'CLOSED',
          closedBy: session.userId,
          closedAt: new Date(),
          expectedBalance: expected,
          actualBalance: body.actualBalance,
          variance,
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'cash.closed',
        entityType: 'cash_session',
        entityId: id,
        after: { expected, actual: body.actualBalance, variance },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'cash_session',
        entityId: id,
        eventType: 'cash.closed',
        payload: { expected, actual: body.actualBalance, variance },
      })
      return s
    })

    return ok({ cashSession: closed, variance })
  })
}
