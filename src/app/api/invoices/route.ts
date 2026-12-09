import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, parseIntParam } from '@/lib/http'

// قائمة الفواتير مع المدفوع الفعلي (تخصيصات دفعات غير معكوسة)
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'invoices.read' }, async (session) => {
    const url = new URL(req.url)
    const status = url.searchParams.get('status')
    const q = (url.searchParams.get('q') || '').trim()
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where = {
      tenantId: session.tenantId,
      isCreditNote: false,
      ...(status && status !== 'ALL' ? { status } : {}),
      ...(q ? { OR: [{ invoiceNumber: { contains: q } }, { customer: { fullName: { contains: q } } }] } : {}),
    }

    const [total, invoices] = await Promise.all([
      db.invoice.count({ where }),
      db.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          customer: { select: { id: true, fullName: true } },
          allocations: {
            where: { payment: { status: 'COMPLETED' } },
            select: { allocatedAmount: true },
          },
        },
      }),
    ])

    return ok({
      total,
      page,
      perPage,
      invoices: invoices.map((inv) => {
        const paid = inv.allocations.reduce((a, al) => a + al.allocatedAmount, 0)
        const { allocations, ...rest } = inv
        return { ...rest, paid, remaining: Math.max(0, inv.totalAmount - paid) }
      }),
    })
  })
}
