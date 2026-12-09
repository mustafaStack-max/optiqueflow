import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox } from '@/lib/outbox'

const schema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  taxIdentifier: z.string().trim().max(64).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
})

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'suppliers.manage' }, async (session) => {
    const { id } = await ctx.params
    const existing = await db.supplier.findFirst({
      where: { id, tenantId: session.tenantId },
    })
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'المورد غير موجود.')
    const body = await parseBody(req, schema)

    const supplier = await db.$transaction(async (tx) => {
      const s = await tx.supplier.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
          ...(body.email !== undefined ? { email: body.email || null } : {}),
          ...(body.address !== undefined ? { address: body.address || null } : {}),
          ...(body.taxIdentifier !== undefined ? { taxIdentifier: body.taxIdentifier || null } : {}),
          ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
        },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'supplier',
        entityId: id,
        eventType: 'supplier.updated',
        payload: { name: s.name },
      })
      return s
    })
    return ok({ supplier })
  })
}
