import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'
import { ORDER_STATUSES, PAYMENT_METHODS } from '@/lib/constants'
import type { Session } from '@/lib/auth'

const itemSchema = z.object({
  itemType: z.enum(['FRAME', 'LENS', 'SERVICE', 'ACCESSORY', 'OTHER']),
  productId: z.string().uuid().optional().nullable(),
  variantId: z.string().uuid().optional().nullable(),
  description: z.string().trim().max(300).optional().nullable(),
  quantity: z.number().int().min(1).max(100),
  unitPrice: z.number().int().min(0).max(9_999_999_999).optional(), // 0 أو غيابه = سعر المنتج
  lensSpecification: z.string().max(2000).optional().nullable(),
})

const createSchema = z.object({
  customerId: z.string().uuid(),
  prescriptionId: z.string().uuid().optional().nullable(),
  labId: z.string().uuid().optional().nullable(),
  promisedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  discountAmount: z.number().int().min(0).max(9_999_999_999).optional(),
  depositAmount: z.number().int().min(0).max(9_999_999_999).optional(),
  depositMethod: z.enum(PAYMENT_METHODS).optional(),
  items: z.array(itemSchema).min(1).max(20),
})

async function getSettings(tenantId: string) {
  return (await db.tenantSetting.findUnique({ where: { tenantId } }))!
}

/** رصيد متاح = حركات - حجوزات نشطة */
async function availableOf(tx: Prisma.TransactionClient, tenantId: string, productId: string): Promise<number> {
  const [mov, res] = await Promise.all([
    tx.stockMovement.aggregate({ where: { tenantId, productId }, _sum: { quantity: true } }),
    tx.stockReservation.aggregate({
      where: { tenantId, productId, status: 'ACTIVE' },
      _sum: { quantity: true },
    }),
  ])
  return (mov._sum.quantity || 0) - (res._sum.quantity || 0)
}

/** حجز المخزون داخل المعاملة — يفشل الطلب إذا كان الرصيد غير كافٍ */
async function reserveFrame(tx: Prisma.TransactionClient, session: Session, orderId: string, productId: string, quantity: number) {
  const available = await availableOf(tx, session.tenantId, productId)
  if (available < quantity) {
    const p = await tx.product.findUnique({ where: { id: productId } })
    throw new ApiError(409, 'OUT_OF_STOCK', `الرصيد غير كافٍ من ${p?.name || 'المنتج'} (المتاح: ${available})`)
  }
  await tx.stockReservation.create({
    data: {
      tenantId: session.tenantId,
      productId,
      orderId,
      quantity,
      status: 'ACTIVE',
    },
  })
}

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'orders.read' }, async (session) => {
    const url = new URL(req.url)
    const status = url.searchParams.get('status')
    const q = (url.searchParams.get('q') || '').trim()
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where = {
      tenantId: session.tenantId,
      ...(status && status !== 'ALL' ? { status } : {}),
      ...(q ? { OR: [{ customer: { fullName: { contains: q } } }, { orderNumber: { contains: q } }] } : {}),
    }

    const [total, orders] = await Promise.all([
      db.opticalOrder.count({ where }),
      db.opticalOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          customer: { select: { id: true, fullName: true, phone: true } },
          lab: { select: { name: true } },
          _count: { select: { items: true } },
        },
      }),
    ])

    // المدفوعات المرتبطة (عرابين + دفعات) لكل طلب
    const ids = orders.map((o) => o.id)
    const payments = ids.length
      ? await db.payment.findMany({
          where: { tenantId: session.tenantId, orderId: { in: ids }, status: 'COMPLETED' },
          select: { orderId: true, amount: true },
        })
      : []
    const paidMap = new Map<string, number>()
    for (const p of payments) paidMap.set(p.orderId, (paidMap.get(p.orderId) || 0) + p.amount)

    const today = localDayKey()
    return ok({
      total,
      page,
      perPage,
      todayKey: today,
      orders: orders.map((o) => ({
        ...o,
        paid: paidMap.get(o.id) || 0,
        isLate:
          o.promisedAt !== null &&
          o.promisedAt < today &&
          !['DELIVERED', 'CANCELLED'].includes(o.status),
      })),
    })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'orders.create' }, async (session) => {
    const body = await parseBody(req, createSchema)

    const customer = await db.customer.findFirst({
      where: { id: body.customerId, tenantId: session.tenantId, deletedAt: null },
    })
    if (!customer) throw new ApiError(404, 'NOT_FOUND', 'العميل غير موجود.')

    // لقطة الوصفة داخل الطلب — لا تتغير تفاصيل الطلب القديم عند تعديل الوصفة لاحقاً
    let prescriptionSnapshot: string | null = null
    if (body.prescriptionId) {
      const p = await db.prescription.findFirst({
        where: { id: body.prescriptionId, tenantId: session.tenantId, deletedAt: null },
        include: { eyes: true },
      })
      if (!p) throw new ApiError(404, 'NOT_FOUND', 'الوصفة غير موجودة.')
      prescriptionSnapshot = JSON.stringify({
        prescriptionDate: p.prescriptionDate,
        doctorName: p.doctorName,
        eyes: p.eyes.map((e) => ({
          eye: e.eye, sph: e.sph, cyl: e.cyl, axis: e.axis,
          addPower: e.addPower, pd: e.pd, nearPd: e.nearPd,
        })),
      })
    }

    // بنود الطلب مع لقطات المنتج
    const preparedItems: {
      itemType: string; productId: string | null; variantId: string | null
      descriptionSnapshot: string; skuSnapshot: string | null; quantity: number
      unitPrice: number; unitCostSnapshot: number | null; totalAmount: number
      lensSpecification: string | null
    }[] = []
    for (const item of body.items) {
      let description = item.description || ''
      let sku: string | null = null
      let cost: number | null = null
      let price = item.unitPrice ?? 0
      if (item.productId) {
        const p = await db.product.findFirst({
          where: { id: item.productId, tenantId: session.tenantId, deletedAt: null },
        })
        if (!p) throw new ApiError(404, 'NOT_FOUND', 'صنف في الطلب غير موجود.')
        description = description || p.name
        sku = p.sku
        cost = p.purchasePrice
        if (!item.unitPrice) price = p.sellingPrice
      }
      if (!description) throw new ApiError(400, 'VALIDATION', 'وصف الصنف مطلوب.')
      preparedItems.push({
        itemType: item.itemType,
        productId: item.productId ?? null,
        variantId: item.variantId ?? null,
        descriptionSnapshot: description,
        skuSnapshot: sku,
        quantity: item.quantity,
        unitPrice: price,
        unitCostSnapshot: cost,
        totalAmount: price * item.quantity,
        lensSpecification: item.lensSpecification || null,
      })
    }

    const subtotal = preparedItems.reduce((acc, i) => acc + i.totalAmount, 0)
    const discount = body.discountAmount ?? 0
    if (discount > subtotal) throw new ApiError(400, 'VALIDATION', 'الخصم أكبر من إجمالي الطلب.')
    const total = subtotal - discount
    const deposit = Math.min(body.depositAmount ?? 0, total)

    const settings = await getSettings(session.tenantId)
    const today = localDayKey()

    const order = await db.$transaction(async (tx) => {
      const orderNumber = await nextDocNumber(tx, session.tenantId, 'ORDER', settings.orderPrefix)

      const created = await tx.opticalOrder.create({
        data: {
          tenantId: session.tenantId,
          customerId: body.customerId,
          prescriptionId: body.prescriptionId ?? null,
          labId: body.labId ?? null,
          orderNumber,
          status: 'PENDING',
          prescriptionSnapshot,
          promisedAt: body.promisedAt ?? null,
          subtotal,
          discountAmount: discount,
          totalAmount: total,
          depositAmount: deposit,
          notes: body.notes ?? null,
          createdBy: session.userId,
          items: { create: preparedItems.map((i) => ({ ...i, tenantId: session.tenantId })) },
          statusHistory: {
            create: {
              tenantId: session.tenantId,
              fromStatus: null,
              toStatus: 'PENDING',
              changedBy: session.userId,
            },
          },
        },
        include: { items: true },
      })

      // حجز الإطارات تلقائياً
      for (const item of created.items) {
        if (item.itemType === 'FRAME' && item.productId) {
          const product = await tx.product.findUnique({ where: { id: item.productId } })
          if (product?.trackStock) {
            await reserveFrame(tx, session, created.id, item.productId, item.quantity)
          }
        }
      }

      // العربون = دفعة مرتبطة بالطلب (وليست إيراداً مزدوجاً)
      if (deposit > 0) {
        const method = body.depositMethod ?? 'CASH'
        const paymentNumber = await nextDocNumber(tx, session.tenantId, 'PAYMENT', settings.paymentPrefix)
        await tx.payment.create({
          data: {
            tenantId: session.tenantId,
            paymentNumber,
            paymentMethod: method,
            amount: deposit,
            customerId: body.customerId,
            orderId: created.id,
            paidDay: today,
            receivedBy: session.userId,
            note: 'عربون طلب ' + orderNumber,
          },
        })
        if (method === 'CASH') {
          const openSession = await tx.cashSession.findFirst({
            where: { tenantId: session.tenantId, status: 'OPEN' },
          })
          if (!openSession) throw new ApiError(409, 'NO_CASH_SESSION', 'افتح الصندوق أولاً لتسجيل عربون نقدي.')
          await tx.cashMovement.create({
            data: {
              tenantId: session.tenantId,
              cashSessionId: openSession.id,
              movementType: 'PAYMENT_IN',
              amount: deposit,
              sourceType: 'PAYMENT',
              sourceId: created.id,
              createdBy: session.userId,
              createdDay: today,
            },
          })
        }
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'order.created',
        entityType: 'order',
        entityId: created.id,
        after: { orderNumber, total, deposit },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'order',
        entityId: created.id,
        eventType: 'order.created',
        payload: { orderNumber, total, customerId: body.customerId },
      })
      return created
    })

    return ok({ order }, { status: 201 })
  })
}
