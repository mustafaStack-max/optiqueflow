import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSession, hashPassword, verifyPassword } from '@/lib/auth'
import { fail, ok, parseBody, ApiError } from '@/lib/http'
import { logAudit } from '@/lib/outbox'

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(128),
  confirmPassword: z.string().min(6).max(128),
})

export async function POST(req: Request): Promise<NextResponse> {
  const session = await getSession(req)
  if (!session) return fail(401, 'UNAUTHORIZED', 'الجلسة منتهية.')

  try {
    const body = await parseBody(req, schema)
    if (body.newPassword !== body.confirmPassword) {
      throw new ApiError(400, 'MISMATCH', 'كلمتا المرور غير متطابقتين.')
    }

    const user = await db.user.findUnique({ where: { id: session.userId } })
    if (!user || !verifyPassword(body.currentPassword, user.passwordHash)) {
      throw new ApiError(400, 'WRONG_CURRENT', 'كلمة المرور الحالية غير صحيحة.')
    }

    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(body.newPassword) },
    })
    await db.$transaction(async (tx) => {
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'auth.password_changed',
        entityType: 'user',
        entityId: user.id,
      })
    })

    return ok({ success: true })
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.code, e.message)
    console.error('[change-password]', e)
    return fail(500, 'INTERNAL', 'تعذر تغيير كلمة المرور.')
  }
}
