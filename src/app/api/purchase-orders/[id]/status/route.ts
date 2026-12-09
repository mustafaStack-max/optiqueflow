import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox } from '@/lib/outbox'

const schema = z.object({
  status: z.enum(['SENT', 'CANCELLED']),
})

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'purchases.create' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const po = await db.purchaseOrder.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { items: true },
    })
    if (!po) throw new ApiError(404, 'NOT_FOUND', 'أمر الشراء غير موجود.')
    if (po.status !== 'DRAFT') throw new ApiError(409, 'BAD_STATE', 'أمر الشراء ليس مسودة.')

    const updated = await db.$transaction(async (tx) => {
      const updatedPo = await tx.purchaseOrder.update({
        where: { id },
        data: { status: body.status },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'purchase_order',
        entityId: id,
        eventType: 'purchase.status_changed',
        payload: { status: body.status },
      })
      return updatedPo
    })

    return ok({ order: updated })
  })
}
