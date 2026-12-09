import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { verifyPassword, sessionCookie, signSession } from '@/lib/auth'
import { fail, ok } from '@/lib/http'
import { ensureSeed } from '@/lib/seed'
import { ROLE_PERMISSIONS, type Role } from '@/lib/rbac'
import { logAudit } from '@/lib/outbox'

const schema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
})

// حد معدل المحاولات — في الذاكرة (كافٍ لجهاز محلي واحد)
const attempts = new Map<string, { count: number; until: number }>()
const WINDOW_MS = 10 * 60_000
const MAX_ATTEMPTS = 8

function rateLimited(key: string): boolean {
  const now = Date.now()
  const rec = attempts.get(key)
  if (rec && rec.until > now && rec.count >= MAX_ATTEMPTS) return true
  if (!rec || rec.until <= now) attempts.set(key, { count: 0, until: now + WINDOW_MS })
  return false
}

function recordAttempt(key: string): void {
  const rec = attempts.get(key)
  if (rec) rec.count += 1
}

export async function POST(req: Request): Promise<NextResponse> {
  let body: z.infer<typeof schema>
  try {
    body = schema.parse(await req.json())
  } catch {
    return fail(400, 'VALIDATION', 'بيانات غير مكتملة.')
  }

  const ip = req.headers.get('x-forwarded-for') || 'local'
  const key = `${body.username}|${ip}`
  if (rateLimited(key)) {
    return fail(429, 'RATE_LIMITED', 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.')
  }

  try {
    await ensureSeed()
  } catch (e) {
    console.error('[seed]', e)
    return fail(500, 'SEED_ERROR', 'تعذر تهيئة النظام.')
  }

  const user = await db.user.findUnique({
    where: { username: body.username.toLowerCase() },
    include: { storeUser: true },
  })

  if (!user || !user.storeUser) {
    recordAttempt(key)
    return fail(401, 'INVALID', 'اسم المستخدم أو كلمة المرور غير صحيحة.')
  }
  if (!user.isActive || user.storeUser.status !== 'ACTIVE') {
    return fail(403, 'DISABLED', 'هذا الحساب موقوف. اتصل بالمسؤول.')
  }
  if (!verifyPassword(body.password, user.passwordHash)) {
    recordAttempt(key)
    return fail(401, 'INVALID', 'اسم المستخدم أو كلمة المرور غير صحيحة.')
  }

  const tenant = await db.tenant.findUnique({ where: { id: user.storeUser.tenantId } })
  if (!tenant || tenant.status === 'SUSPENDED' || tenant.status === 'CANCELLED') {
    return fail(403, 'TENANT_DISABLED', 'اشتراك المحل موقوف.')
  }

  const exp = Date.now() + 7 * 86_400_000
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  await db.$transaction(async (tx) => {
    await logAudit(tx, {
      tenantId: user.storeUser!.tenantId,
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
    })
  })

  const res = ok({
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.storeUser.role,
      permissions: ROLE_PERMISSIONS[user.storeUser.role as Role] || [],
    },
    tenant: { name: tenant.name, defaultLocale: tenant.defaultLocale, currency: tenant.currency },
  })
  res.headers.set('Set-Cookie', sessionCookie(signSession({ uid: user.id, exp })))
  return res
}
