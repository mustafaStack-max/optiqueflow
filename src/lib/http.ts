import { NextResponse } from 'next/server'
import { ZodSchema } from 'zod'
import { getSession, type Session } from '@/lib/auth'
import { hasPerm, type Permission } from '@/lib/rbac'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data as object, init)
}

export function fail(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status })
}

const GENERIC_MESSAGE = 'تعذر تنفيذ العملية. حاول مرة أخرى.'
export const OFFLINE_SAVED_NOTE = 'تم حفظ العملية محلياً، وستتم مزامنتها عند اتصال الخدمة السحابية.'

type Handler = (session: Session, req: Request) => Promise<NextResponse>

/** غلاف موحد: مصادقة + صلاحية + معالجة أخطاء بمغلف واحد */
export async function withApi(
  req: Request,
  opts: { permission?: Permission },
  fn: Handler
): Promise<NextResponse> {
  let session: Session | null
  try {
    session = await getSession(req)
  } catch {
    return fail(500, 'DB_ERROR', GENERIC_MESSAGE)
  }
  if (!session) return fail(401, 'UNAUTHORIZED', 'الجلسة منتهية. سجل الدخول من جديد.')
  if (opts.permission && !hasPerm(session.role, opts.permission)) {
    return fail(403, 'FORBIDDEN', 'ليست لديك صلاحية تنفيذ هذا الإجراء.')
  }
  try {
    return await fn(session, req)
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.code, e.message)
    console.error('[api]', e)
    return fail(500, 'INTERNAL', GENERIC_MESSAGE)
  }
}

export async function parseBody<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    throw new ApiError(400, 'BAD_JSON', 'صيغة الطلب غير صحيحة.')
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const path = first?.path?.join('.')
    throw new ApiError(400, 'VALIDATION', `${path ? path + ': ' : ''}${first?.message || 'بيانات غير صالحة'}`)
  }
  return parsed.data
}

export function parseIntParam(value: string | null, fallback: number, min = 1, max = 200): number {
  const n = parseInt(value || '', 10)
  if (Number.isNaN(n)) return fallback
  return Math.min(Math.max(n, min), max)
}
