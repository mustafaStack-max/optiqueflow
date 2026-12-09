import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'

type Ctx = { params: Promise<{ id: string }> }

/**
 * تحويل الطلب إلى بيع/فاتورة:
 * - لا يكرر العربون (دفعات الطلب تُخصص تلقائياً للفاتورة الجديدة)
 * - المخزون يُخصم الآن (حجوزات CONSUMED + حركات SALE)
 */
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'sales.create' }, async (session) => {
    const { id } = await ctx.params
    const tid = session.tenantId

    const order = await db.opticalOrder.findFirst({
      where: { id, tenantId: tid },
      include: { items: true },
    })
    if (!order) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.')
    if (['CANCELLED', 'DELIVERED'].includes(order.status)) {
      throw new ApiError(409, 'BAD_STATE', 'لا يمكن تحويل طلب مغلق.')
    }
    const existingSale = await db.sale.findFirst({ where: { opticalOrderId: order.id }, select: { id: true } })
    const existingInvoice = await db.invoice.findFirst({ where: { opticalOrderId: order.id }, select: { id: true } })
    if (existingSale || existingInvoice) {
      throw new ApiError(409, 'ALREADY_CONVERTED', 'الطلب محوّل لعملية بيع بالفعل.')
    }
    const orderPayments = await db.payment.findMany({
      where: { tenantId: tid, orderId: order.id, status: 'COMPLETED' },
    })

    const settings = await db.tenantSetting.findUnique({ where: { tenantId: tid } })
    const store = await db.store.findUnique({ where: { tenantId: tid } })
    const today = localDayKey()
    const taxRate = store?.taxRate ?? 0 // بالألف (×1000)
    const taxAmount = Math.round((order.totalAmount * taxRate) / 1000)

    const result = await db.$transaction(async (tx) => {
      const saleNumber = await nextDocNumber(tx, tid, 'SALE', settings?.salePrefix ?? 'VTE')
      const sale = await tx.sale.create({
        data: {
          tenantId: tid,
          customerId: order.customerId,
          opticalOrderId: order.id,
          saleNumber,
          status: 'COMPLETED',
          subtotal: order.subtotal,
          discountAmount: order.discountAmount,
          taxAmount,
          totalAmount: order.totalAmount + taxAmount,
          soldDay: today,
          createdBy: session.userId,
          items: {
            create: order.items.map((i) => ({
              tenantId: tid,
              productId: i.productId,
              variantId: i.variantId,
              descriptionSnapshot: i.descriptionSnapshot,
              skuSnapshot: i.skuSnapshot,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              unitCostSnapshot: i.unitCostSnapshot,
              lineTotal: i.totalAmount,
            })),
          },
        },
      })

      const invoiceNumber = await nextDocNumber(tx, tid, 'INVOICE', settings?.invoicePrefix ?? 'FAC')
      const invoice = await tx.invoice.create({
        data: {
          tenantId: tid,
          saleId: sale.id,
          customerId: order.customerId,
          opticalOrderId: order.id,
          invoiceNumber,
          status: 'ISSUED',
          issueDate: today,
          subtotal: order.subtotal,
          discountAmount: order.discountAmount,
          taxAmount,
          totalAmount: order.totalAmount + taxAmount,
          issuedBy: session.userId,
          issuedAt: new Date(),
          createdBy: session.userId,
        },
      })

      // تخصيص دفعات الطلب (العربون وغيره) للفاتورة — لا تكرار
      let allocated = 0
      for (const p of orderPayments) {
        const remainingOnPayment = p.amount
        if (remainingOnPayment <= 0) continue
        const invRemaining = invoice.totalAmount - allocated
        const put = Math.min(remainingOnPayment, invRemaining)
        if (put <= 0) break
        await tx.paymentAllocation.create({
          data: {
            tenantId: tid,
            paymentId: p.id,
            invoiceId: invoice.id,
            allocatedAmount: put,
          },
        })
        allocated += put
      }

      // خصم المخزون: الحجوزات CONSUMED + حركة SALE فعلية
      const reservations = await tx.stockReservation.findMany({
        where: { orderId: order.id, status: 'ACTIVE' },
      })
      for (const r of reservations) {
        const item = order.items.find((i) => i.productId === r.productId)
        await tx.stockMovement.create({
          data: {
            tenantId: tid,
            productId: r.productId,
            variantId: r.variantId,
            movementType: 'SALE',
            quantity: -r.quantity,
            unitCost: item?.unitCostSnapshot ?? null,
            referenceType: 'ORDER',
            referenceId: order.id,
            reason: `بيع من الطلب ${order.orderNumber}`,
            occurredDay: today,
            createdBy: session.userId,
            eventId: crypto.randomUUID(),
          },
        })
      }
      if (reservations.length > 0) {
        await tx.stockReservation.updateMany({
          where: { orderId: order.id, status: 'ACTIVE' },
          data: { status: 'CONSUMED' },
        })
      }

      // البيع والفاتورة مرتبطان بالطلب عبر opticalOrderId — لا تحديث إضافي على الطلب
      await tx.invoice.update({ where: { id: invoice.id }, data: { opticalOrderId: order.id } })

      await logAudit(tx, {
        tenantId: tid,
        actorUserId: session.userId,
        action: 'order.converted_to_sale',
        entityType: 'order',
        entityId: order.id,
        after: { saleNumber, invoiceNumber, allocated },
      })
      await emitOutbox(tx, tid, {
        entityType: 'sale',
        entityId: sale.id,
        eventType: 'sale.created',
        payload: { saleNumber, total: sale.totalAmount, orderId: order.id },
      })
      await emitOutbox(tx, tid, {
        entityType: 'invoice',
        entityId: invoice.id,
        eventType: 'invoice.issued',
        payload: { invoiceNumber, total: invoice.totalAmount },
      })

      return { sale, invoice, allocated }
    })

    return ok({
      sale: result.sale,
      invoice: result.invoice,
      allocated: result.allocated,
      remaining: result.invoice.totalAmount - result.allocated,
    })
  })
}
