import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'orders.read' }, async (session) => {
    const { id } = await ctx.params
    const orderBase = await db.opticalOrder.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        prescription: { include: { eyes: true } },
        lab: { select: { id: true, name: true } },
        items: true,
        statusHistory: { orderBy: { changedAt: 'asc' } },
        sale: { select: { id: true, saleNumber: true } },
        invoice: { select: { id: true, invoiceNumber: true, status: true } },
      },
    })
    if (!orderBase) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.')
    const orderPayments = await db.payment.findMany({
      where: { tenantId: session.tenantId, orderId: orderBase.id, status: 'COMPLETED' },
      orderBy: { paidAt: 'desc' },
    })
    const order = { ...orderBase, payments: orderPayments }
    return ok({ order })
  })
}
