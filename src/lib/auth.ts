import crypto from 'crypto'
import { db } from '@/lib/db'

const COOKIE_NAME = 'of_session'
const SESSION_DAYS = 7

function secret(): string {
  return process.env.SESSION_SECRET || 'optiqueflow-dev-secret-change-me'
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex')
  const a = Buffer.from(candidate, 'hex')
  const b = Buffer.from(hash, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

type SessionPayload = { uid: string; exp: number }

function sign(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url')
  return `${body}.${mac}`
}

export function signSession(payload: SessionPayload): string {
  return sign(payload)
}

function verify(token: string): SessionPayload | null {
  const [body, mac] = token.split('.')
  if (!body || !mac) return null
  const expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url')
  const a = Buffer.from(mac)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionPayload
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

export function sessionCookie(token: string): string {
  const exp = new Date(Date.now() + SESSION_DAYS * 86_400_000).toUTCString()
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${exp}`
}

export function clearCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
}

export type Session = {
  userId: string
  username: string
  fullName: string
  role: string
  tenantId: string
  storeId: string
  isSuperAdmin: boolean
}

/** يقرأ الجلسة من الطلب ويجلب الدور الحالي من قاعدة البيانات (لا يثق بالكوكي وحده) */
export async function getSession(req: Request): Promise<Session | null> {
  const cookies = req.headers.get('cookie') || ''
  const match = cookies.split(/;\s*/).find((c) => c.startsWith(`${COOKIE_NAME}=`))
  if (!match) return null
  const payload = verify(match.slice(COOKIE_NAME.length + 1))
  if (!payload) return null

  const row = await db.user.findUnique({
    where: { id: payload.uid },
    include: { storeUser: true },
  })
  if (!row || !row.isActive || !row.storeUser || row.storeUser.status !== 'ACTIVE') return null

  return {
    userId: row.id,
    username: row.username,
    fullName: row.fullName,
    role: row.storeUser.role,
    tenantId: row.storeUser.tenantId,
    storeId: row.storeUser.storeId,
    isSuperAdmin: row.isSuperAdmin,
  }
}
