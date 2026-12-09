import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, parseIntParam } from '@/lib/http'

/** سجل النشاط — للعمليات الحساسة فقط (Snapshots آمنة بلا بيانات طبية) */
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'settings.manage' }, async (session) => {
    const url = new URL(req.url)
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 30)

    const where = { tenantId: session.tenantId }
    const [total, logs] = await Promise.all([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ])

    // أسماء المستخدمين
    const userIds = [...new Set(logs.map((l) => l.actorUserId).filter((x): x is string => !!x))]
    const users = userIds.length
      ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } })
      : []
    const userMap = new Map(users.map((u) => [u.id, u.fullName]))

    return ok({
      total,
      page,
      perPage,
      logs: logs.map((l) => ({ ...l, actorName: l.actorUserId ? userMap.get(l.actorUserId) || '—' : 'نظام' })),
    })
  })
}
