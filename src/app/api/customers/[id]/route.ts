import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

const updateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().email().max(120).optional().nullable().or(z.literal('')),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
})

type Ctx = { params: Promise<{ id: string }> }

async function findCustomer(tenantId: string, id: string) {
  const customer = await db.customer.findFirst({
    where: { id, tenantId, deletedAt: null },
  })
  if (!customer) throw new ApiError(404, 'NOT_FOUND', 'العميل غير موجود.')
  return customer
}

export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'customers.read' }, async (session) => {
    const { id } = await ctx.params
    const customer = await findCustomer(session.tenantId, id)

    const [prescriptions, orders, sales, payments] = await Promise.all([
      db.prescription.findMany({
        where: { customerId: id, tenantId: session.tenantId, deletedAt: null },
        orderBy: { prescriptionDate: 'desc' },
        include: { eyes: true },
      }),
      db.opticalOrder.findMany({
        where: { customerId: id, tenantId: session.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      db.sale.findMany({
        where: { customerId: id, tenantId: session.tenantId, status: 'COMPLETED' },
        orderBy: { soldAt: 'desc' },
        take: 30,
      }),
      db.payment.findMany({
        where: { customerId: id, tenantId: session.tenantId },
        orderBy: { paidAt: 'desc' },
        take: 50,
        include: { allocations: true },
      }),
    ])

    // المتبقي على العميل = مجموع الفواتير الصادرة غير الملغاة - مجموع التخصيصات
    const invoices = await db.invoice.findMany({
      where: { customerId: id, tenantId: session.tenantId, status: 'ISSUED', isCreditNote: false },
      include: { allocations: { select: { allocatedAmount: true } } },
    })
    const due = invoices.reduce(
      (acc, inv) =>
        acc +
        inv.totalAmount -
        inv.allocations.reduce((a, al) => a + al.allocatedAmount, 0),
      0
    )

    return ok({ customer, prescriptions, orders, sales, payments, due })
  })
}

export async function PATCH(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'customers.update' }, async (session) => {
    const { id } = await ctx.params
    const existing = await findCustomer(session.tenantId, id)
    const body = await parseBody(req, updateSchema)

    const updated = await db.$transaction(async (tx) => {
      const c = await tx.customer.update({
        where: { id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
          ...(body.email !== undefined ? { email: body.email || null } : {}),
          ...(body.address !== undefined ? { address: body.address || null } : {}),
          ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'customer.updated',
        entityType: 'customer',
        entityId: id,
        before: { fullName: existing.fullName, phone: existing.phone },
        after: { fullName: c.fullName, phone: c.phone },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'customer',
        entityId: id,
        eventType: 'customer.updated',
        payload: { fullName: c.fullName, phone: c.phone },
      })
      return c
    })

    return ok({ customer: updated })
  })
}
