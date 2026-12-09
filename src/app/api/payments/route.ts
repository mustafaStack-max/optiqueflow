import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, parseIntParam } from '@/lib/http'

/** سجل المدفوعات — شامل المعكوسات (سجلات سالبة) لشفافية مالية كاملة */
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'payments.read' }, async (session) => {
    const url = new URL(req.url)
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where = { tenantId: session.tenantId }
    const [total, payments] = await Promise.all([
      db.payment.count({ where }),
      db.payment.findMany({
        where,
        orderBy: { paidAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: { customer: { select: { fullName: true } } },
      }),
    ])
    return ok({ total, page, perPage, payments })
  })
}
