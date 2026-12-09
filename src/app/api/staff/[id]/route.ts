import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { logAudit } from '@/lib/outbox'

const patchSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['OWNER', 'MANAGER', 'OPTICIAN', 'CASHIER', 'VIEWER']).optional(),
  isActive: z.boolean().optional(),
})

const passwordSchema = z.object({
  password: z.string().min(6).max(128),
})

type Ctx = { params: Promise<{ id: string }> }

async function findStaff(tenantId: string, id: string) {
  const user = await db.user.findFirst({
    where: { id, storeUser: { tenantId } },
    include: { storeUser: true },
  })
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'المستخدم غير موجود.')
  return user
}

export async function PATCH(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'staff.manage' }, async (session) => {
    const { id } = await ctx.params
    const existing = await findStaff(session.tenantId, id)
    if (id === session.userId && patchShape(existing) === undefined) {
      // مسموح التعديل لكن ليس إيقاف النفس
    }
    const body = await parseBody(req, patchSchema)

    if (id === session.userId && body.isActive === false) {
      throw new ApiError(400, 'SELF_DISABLE', 'لا يمكنك إيقاف حسابك الخاص.')
    }

    const updated = await db.$transaction(async (tx) => {
      if (body.fullName !== undefined) {
        await tx.user.update({ where: { id }, data: { fullName: body.fullName } })
      }
      if (body.role !== undefined && existing.storeUser) {
        await tx.storeUser.update({
          where: { id: existing.storeUser.id },
          data: { role: body.role },
        })
      }
      if (body.isActive !== undefined) {
        await tx.user.update({ where: { id }, data: { isActive: body.isActive } })
      }
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: body.isActive === false ? 'staff.deactivated' : 'staff.updated',
        entityType: 'user',
        entityId: id,
        after: { role: body.role ?? existing.storeUser?.role, isActive: body.isActive ?? existing.isActive },
      })
      return findStaff(session.tenantId, id)
    })

    return ok({ user: updated })
  })
}

function patchShape(_u: unknown) {
  return undefined
}

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'staff.manage' }, async (session) => {
    const { id } = await ctx.params
    await findStaff(session.tenantId, id)
    const body = await parseBody(req, passwordSchema)

    const { hashPassword } = await import('@/lib/auth')
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { passwordHash: hashPassword(body.password) },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'staff.password_reset',
        entityType: 'user',
        entityId: id,
      })
    })

    return ok({ success: true })
  })
}
