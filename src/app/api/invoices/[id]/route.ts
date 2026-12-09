import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'invoices.read' }, async (session) => {
    const { id } = await ctx.params
    const invoice = await db.invoice.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        sale: { include: { items: true } },
        allocations: {
          include: {
            payment: {
              include: { allocations: true },
            },
          },
        },
        originalInvoice: { select: { invoiceNumber: true } },
      },
    })
    if (!invoice) throw new ApiError(404, 'NOT_FOUND', 'الفاتورة غير موجودة.')

    const paid = invoice.allocations
      .filter((a) => a.payment.status === 'COMPLETED')
      .reduce((acc, a) => acc + a.allocatedAmount, 0)

    const store = await db.store.findUnique({ where: { tenantId: session.tenantId } })
    return ok({ invoice, paid, remaining: Math.max(0, invoice.totalAmount - paid), store })
  })
}
