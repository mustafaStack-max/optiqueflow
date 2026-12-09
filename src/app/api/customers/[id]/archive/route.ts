import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'customers.update' }, async (session) => {
    const { id } = await ctx.params
    const customer = await db.customer.findFirst({
      where: { id, tenantId: session.tenantId, deletedAt: null },
    })
    if (!customer) throw new ApiError(404, 'NOT_FOUND', 'العميل غير موجود.')

    const nextStatus = customer.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE'

    await db.$transaction(async (tx) => {
      await tx.customer.update({ where: { id }, data: { status: nextStatus } })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: `customer.${nextStatus === 'ARCHIVED' ? 'archived' : 'restored'}`,
        entityType: 'customer',
        entityId: id,
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'customer',
        entityId: id,
        eventType: 'customer.updated',
        payload: { status: nextStatus },
      })
    })

    return ok({ status: nextStatus })
  })
}
