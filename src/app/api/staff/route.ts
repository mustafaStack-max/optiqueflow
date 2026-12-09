import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { hashPassword } from '@/lib/auth'
import { ROLES } from '@/lib/constants'

const createSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.]+$/, 'أحرف لاتينية وأرقام فقط'),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(ROLES),
  password: z.string().min(6).max(128),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'staff.manage' }, async (session) => {
    const users = await db.user.findMany({
      where: { storeUser: { tenantId: session.tenantId } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        storeUser: { select: { role: true, status: true } },
      },
    })
    return ok({ users })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'staff.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)

    const dup = await db.user.findUnique({ where: { username: body.username.toLowerCase() } })
    if (dup) throw new ApiError(409, 'USERNAME_TAKEN', 'اسم المستخدم مستخدم بالفعل.')

    const store = await db.store.findUnique({ where: { tenantId: session.tenantId } })
    if (!store) throw new ApiError(500, 'NO_STORE', 'بيانات المحل غير مهيأة.')

    const user = await db.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          username: body.username.toLowerCase(),
          fullName: body.fullName,
          passwordHash: hashPassword(body.password),
        },
      })
      await tx.storeUser.create({
        data: {
          tenantId: session.tenantId,
          storeId: store.id,
          userId: u.id,
          role: body.role,
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'staff.created',
        entityType: 'user',
        entityId: u.id,
        after: { username: u.username, role: body.role },
      })
      return u
    })

    return ok({ user: { id: user.id, username: user.username } }, { status: 201 })
  })
}
