import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox } from '@/lib/outbox'

const createSchema = z.object({
  name: z.string().trim().min(2).max(150),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  taxIdentifier: z.string().trim().max(64).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'suppliers.read' }, async (session) => {
    const suppliers = await db.supplier.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { purchaseOrders: true } },
      },
    })

    // مستحق كل مورد = فواتير - مدفوعات
    const bills = await db.supplierBill.findMany({
      where: { tenantId: session.tenantId },
      select: { supplierId: true, totalAmount: true, paidAmount: true },
    })
    const dueMap = new Map<string, number>()
    for (const b of bills) {
      const due = (dueMap.get(b.supplierId) || 0) + b.totalAmount - b.paidAmount
      dueMap.set(b.supplierId, due)
    }

    return ok({
      suppliers: suppliers.map((s) => ({ ...s, due: dueMap.get(s.id) || 0 })),
    })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'suppliers.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)
    const supplier = await db.$transaction(async (tx) => {
      const s = await tx.supplier.create({
        data: {
          tenantId: session.tenantId,
          name: body.name,
          phone: body.phone || null,
          email: body.email || null,
          address: body.address || null,
          taxIdentifier: body.taxIdentifier || null,
          notes: body.notes || null,
        },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'supplier',
        entityId: s.id,
        eventType: 'supplier.created',
        payload: { name: s.name },
      })
      return s
    })
    return ok({ supplier }, { status: 201 })
  })
}
