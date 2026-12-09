import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'sales.read' }, async (session) => {
    const { id } = await ctx.params
    const sale = await db.sale.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        customer: { select: { fullName: true, phone: true } },
        items: true,
        invoices: { include: { allocations: { include: { payment: true } } } },
      },
    })
    if (!sale) throw new ApiError(404, 'NOT_FOUND', 'العملية غير موجودة.')
    return ok({ sale })
  })
}
