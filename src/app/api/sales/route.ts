import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'
import { PAYMENT_METHODS } from '@/lib/constants'

const itemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional().nullable(),
  quantity: z.number().int().min(1).max(100),
  unitPrice: z.number().int().min(0).max(9_999_999_999).optional(), // 0 = سعر المنتج
})

const createSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  items: z.array(itemSchema).min(1).max(60),
  discountAmount: z.number().int().min(0).max(9_999_999_999).optional(),
  payment: z.object({
    amount: z.number().int().min(0).max(9_999_999_999),
    method: z.enum(PAYMENT_METHODS),
  }),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'sales.read' }, async (session) => {
    const url = new URL(req.url)
    const day = url.searchParams.get('day') || undefined
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 20)

    const where = {
      tenantId: session.tenantId,
      status: 'COMPLETED' as const,
      ...(day ? { soldDay: day } : {}),
    }

    const [total, sales] = await Promise.all([
      db.sale.count({ where }),
      db.sale.findMany({
        where,
        orderBy: { soldAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          customer: { select: { fullName: true } },
          invoice: { select: { invoiceNumber: true, status: true } },
        },
      }),
    ])
    return ok({ total, page, perPage, sales })
  })
}

/** بيع نقطة البيع — معاملة واحدة: بيع + بنود + مخزون + فاتورة + دفعة + صندوق */
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'sales.create' }, async (session) => {
    const body = await parseBody(req, createSchema)
    const tid = session.tenantId
    const today = localDayKey()

    // تحضير البنود مع لقطات الأسعار والتكلفة + فحص الرصيد
    const prepared: {
      productId: string; variantId: string | null; descriptionSnapshot: string
      skuSnapshot: string | null; quantity: number; unitPrice: number
      unitCostSnapshot: number; lineTotal: number; trackStock: boolean
    }[] = []

    for (const item of body.items) {
      const p = await db.product.findFirst({
        where: { id: item.productId, tenantId: tid, deletedAt: null, isActive: true },
      })
      if (!p) throw new ApiError(404, 'NOT_FOUND', 'منتج في السلة غير موجود.')

      const price = item.unitPrice && item.unitPrice > 0 ? item.unitPrice : p.sellingPrice
      prepared.push({
        productId: p.id,
        variantId: item.variantId ?? null,
        descriptionSnapshot: p.name,
        skuSnapshot: p.sku,
        quantity: item.quantity,
        unitPrice: price,
        unitCostSnapshot: p.purchasePrice,
        lineTotal: price * item.quantity,
        trackStock: p.trackStock,
      })

      if (p.trackStock) {
        const [mov, res] = await Promise.all([
          db.stockMovement.aggregate({ where: { tenantId: tid, productId: p.id }, _sum: { quantity: true } }),
          db.stockReservation.aggregate({
            where: { tenantId: tid, productId: p.id, status: 'ACTIVE' },
            _sum: { quantity: true },
          }),
        ])
        const available = (mov._sum.quantity || 0) - (res._sum.quantity || 0)
        if (available < item.quantity) {
          throw new ApiError(409, 'OUT_OF_STOCK', `الرصيد غير كافٍ من ${p.name} (المتاح: ${available})`)
        }
      }
    }

    const subtotal = prepared.reduce((acc, i) => acc + i.lineTotal, 0)
    const discount = body.discountAmount ?? 0
    if (discount > subtotal) throw new ApiError(400, 'VALIDATION', 'الخصم أكبر من المجموع.')
    const afterDiscount = subtotal - discount
    const store = await db.store.findUnique({ where: { tenantId: tid } })
    const taxRate = store?.taxRate ?? 0
    const taxAmount = Math.round((afterDiscount * taxRate) / 1000)
    const total = afterDiscount + taxAmount
    const paid = body.payment.amount
    if (paid > total) throw new ApiError(400, 'OVERPAY', 'المبلغ المدفوع أكبر من الإجمالي.')
    if (paid < total && !body.customerId) {
      throw new ApiError(400, 'NEED_CUSTOMER', 'البيع الآجل يتطلب اختيار عميل.')
    }

    const settings = await db.tenantSetting.findUnique({ where: { tenantId: tid } })

    const result = await db.$transaction(async (tx) => {
      const saleNumber = await nextDocNumber(tx, tid, 'SALE', settings?.salePrefix ?? 'VTE')
      const sale = await tx.sale.create({
        data: {
          tenantId: tid,
          customerId: body.customerId ?? null,
          saleNumber,
          status: 'COMPLETED',
          subtotal,
          discountAmount: discount,
          taxAmount,
          totalAmount: total,
          soldDay: today,
          createdBy: session.userId,
          items: {
            create: prepared.map((i) => ({
              tenantId: tid,
              productId: i.productId,
              variantId: i.variantId,
              descriptionSnapshot: i.descriptionSnapshot,
              skuSnapshot: i.skuSnapshot,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              unitCostSnapshot: i.unitCostSnapshot,
              lineTotal: i.lineTotal,
            })),
          },
        },
      })

      // حركات مخزون SALE
      for (const i of prepared) {
        if (!i.trackStock) continue
        await tx.stockMovement.create({
          data: {
            tenantId: tid,
            productId: i.productId,
            variantId: i.variantId,
            movementType: 'SALE',
            quantity: -i.quantity,
            unitCost: i.unitCostSnapshot,
            referenceType: 'SALE',
            referenceId: sale.id,
            occurredDay: today,
            createdBy: session.userId,
            eventId: crypto.randomUUID(),
          },
        })
      }

      // فاتورة تلقائية
      const invoiceNumber = await nextDocNumber(tx, tid, 'INVOICE', settings?.invoicePrefix ?? 'FAC')
      const invoice = await tx.invoice.create({
        data: {
          tenantId: tid,
          saleId: sale.id,
          customerId: body.customerId ?? null,
          invoiceNumber,
          status: 'ISSUED',
          issueDate: today,
          subtotal,
          discountAmount: discount,
          taxAmount,
          totalAmount: total,
          issuedBy: session.userId,
          issuedAt: new Date(),
          createdBy: session.userId,
        },
      })

      // الدفعة + التخصيص
      if (paid > 0) {
        const paymentNumber = await nextDocNumber(tx, tid, 'PAYMENT', settings?.paymentPrefix ?? 'RCP')
        const payment = await tx.payment.create({
          data: {
            tenantId: tid,
            paymentNumber,
            paymentMethod: body.payment.method,
            amount: paid,
            customerId: body.customerId ?? null,
            paidDay: today,
            receivedBy: session.userId,
          },
        })
        await tx.paymentAllocation.create({
          data: {
            tenantId: tid,
            paymentId: payment.id,
            invoiceId: invoice.id,
            allocatedAmount: paid,
          },
        })
        if (body.payment.method === 'CASH') {
          const openSession = await tx.cashSession.findFirst({
            where: { tenantId: tid, status: 'OPEN' },
          })
          if (!openSession) throw new ApiError(409, 'NO_CASH_SESSION', 'افتح الصندوق أولاً لقبض نقدية.')
          await tx.cashMovement.create({
            data: {
              tenantId: tid,
              cashSessionId: openSession.id,
              movementType: 'PAYMENT_IN',
              amount: paid,
              sourceType: 'SALE',
              sourceId: sale.id,
              createdBy: session.userId,
              createdDay: today,
            },
          })
        }
      }

      await logAudit(tx, {
        tenantId: tid,
        actorUserId: session.userId,
        action: 'sale.created',
        entityType: 'sale',
        entityId: sale.id,
        after: { saleNumber, total, paid },
      })
      await emitOutbox(tx, tid, {
        entityType: 'sale',
        entityId: sale.id,
        eventType: 'sale.created',
        payload: { saleNumber, total },
      })
      await emitOutbox(tx, tid, {
        entityType: 'invoice',
        entityId: invoice.id,
        eventType: 'invoice.issued',
        payload: { invoiceNumber, total },
      })

      return { sale, invoice, saleNumber, invoiceNumber, remaining: total - paid }
    })

    return ok(result, { status: 201 })
  })
}
