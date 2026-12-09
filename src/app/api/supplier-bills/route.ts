import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox } from '@/lib/outbox'

const createSchema = z.object({
  supplierId: z.string().uuid(),
  purchaseOrderId: z.string().uuid().optional().nullable(),
  billNumber: z.string().trim().min(1).max(64),
  billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalAmount: z.number().int().min(1).max(99_999_999),
  notes: z.string().trim().max(500).optional().nullable(),
})

const paySchema = z.object({
  amount: z.number().int().min(1).max(99_999_999),
  method: z.string().min(1).max(32),
  reference: z.string().trim().max(120).optional().nullable(),
})

/** فواتير المورد — سجل منفصل عن الدفع */
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'suppliers.read' }, async (session) => {
    const url = new URL(req.url)
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where = { tenantId: session.tenantId }
    const [total, bills] = await Promise.all([
      db.supplierBill.count({ where }),
      db.supplierBill.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          supplier: { select: { id: true, name: true } },
          purchaseOrder: { select: { orderNumber: true } },
        },
      }),
    ])
    return ok({ total, page, perPage, bills })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'suppliers.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)
    const supplier = await db.supplier.findFirst({
      where: { id: body.supplierId, tenantId: session.tenantId },
    })
    if (!supplier) throw new ApiError(404, 'NOT_FOUND', 'المورد غير موجود.')

    const bill = await db.$transaction(async (tx) => {
      const b = await tx.supplierBill.create({
        data: {
          tenantId: session.tenantId,
          supplierId: body.supplierId,
          purchaseOrderId: body.purchaseOrderId ?? null,
          billNumber: body.billNumber,
          billDate: body.billDate,
          totalAmount: body.totalAmount,
          notes: body.notes ?? null,
        },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'supplier_bill',
        entityId: b.id,
        eventType: 'supplier.bill_recorded',
        payload: { billNumber: b.billNumber, total: b.totalAmount },
      })
      return b
    })
    return ok({ bill }, { status: 201 })
  })
}

/** دفعة مورد — PATCH مع billId عبر الجسم */
export async function PATCH(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'suppliers.manage' }, async (session) => {
    const url = new URL(req.url)
    const billId = url.searchParams.get('billId') || ''
    const body = await parseBody(req, paySchema)

    const bill = await db.supplierBill.findFirst({
      where: { id: billId, tenantId: session.tenantId },
    })
    if (!bill) throw new ApiError(404, 'NOT_FOUND', 'فاتورة المورد غير موجودة.')

    const remaining = bill.totalAmount - bill.paidAmount
    if (body.amount > remaining) throw new ApiError(400, 'OVERPAY', 'الدفعة أكبر من المتبقي لل مورد.')

    const result = await db.$transaction(async (tx) => {
      const payment = await tx.supplierPayment.create({
        data: {
          tenantId: session.tenantId,
          supplierId: bill.supplierId,
          supplierBillId: bill.id,
          amount: body.amount,
          method: body.method,
          reference: body.reference ?? null,
          createdBy: session.userId,
        },
      })
      const b = await tx.supplierBill.update({
        where: { id: bill.id },
        data: { paidAmount: { increment: body.amount } },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'supplier_payment',
        entityId: payment.id,
        eventType: 'supplier.paid',
        payload: { amount: body.amount, billNumber: b.billNumber },
      })
      return b
    })
    return ok({ bill: result })
  })
}
