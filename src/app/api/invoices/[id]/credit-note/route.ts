import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { nextDocNumber } from '@/lib/numbering'
import { localDayKey } from '@/lib/tz'

const schema = z.object({
  reason: z.string().trim().min(3).max(500),
  restock: z.boolean().optional(),
})

type Ctx = { params: Promise<{ id: string }> }

/** إشعار دائن — وثيقة تصحيح مرتبطة بالأصل، لا حذف للفاتورة */
export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'invoices.credit_note' }, async (session) => {
    const { id } = await ctx.params
    const body = await parseBody(req, schema)

    const invoice = await db.invoice.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        sale: { include: { items: true } },
        allocations: { where: { payment: { status: 'COMPLETED' } }, select: { allocatedAmount: true } },
      },
    })
    if (!invoice) throw new ApiError(404, 'NOT_FOUND', 'الفاتورة غير موجودة.')
    if (invoice.status !== 'ISSUED') throw new ApiError(409, 'BAD_STATE', 'لا يمكن إصدار إشعار دائن عن فاتورة غير صادرة.')
    if (invoice.isCreditNote) throw new ApiError(409, 'CREDIT_NOTE', 'هذه وثيقة تصحيح أصلاً.')

    const paid = invoice.allocations.reduce((a, al) => a + al.allocatedAmount, 0)
    const today = localDayKey()
    const settings = await db.tenantSetting.findUnique({ where: { tenantId: session.tenantId } })

    const note = await db.$transaction(async (tx) => {
      const creditNumber = await nextDocNumber(tx, session.tenantId, 'INVOICE', settings?.invoicePrefix ?? 'FAC')
      const cn = await tx.invoice.create({
        data: {
          tenantId: session.tenantId,
          customerId: invoice.customerId,
          invoiceNumber: creditNumber,
          status: 'ISSUED',
          isCreditNote: true,
          originalInvoiceId: invoice.id,
          issueDate: today,
          subtotal: -invoice.subtotal,
          discountAmount: 0,
          taxAmount: -invoice.taxAmount,
          totalAmount: -invoice.totalAmount,
          issuedBy: session.userId,
          issuedAt: new Date(),
          createdBy: session.userId,
        },
      })
      await tx.invoice.update({ where: { id: invoice.id }, data: { status: 'CREDITED' } })

      // إرجاع المخزون عند الطلب
      if (body.restock && invoice.sale) {
        for (const item of invoice.sale.items) {
          if (!item.productId) continue
          const product = await tx.product.findUnique({ where: { id: item.productId } })
          if (!product?.trackStock) continue
          await tx.stockMovement.create({
            data: {
              tenantId: session.tenantId,
              productId: item.productId,
              variantId: item.variantId,
              movementType: 'CUSTOMER_RETURN',
              quantity: item.quantity,
              unitCost: item.unitCostSnapshot,
              referenceType: 'INVOICE',
              referenceId: cn.id,
              reason: `إشعار دائن ${creditNumber}: ${body.reason}`,
              occurredDay: today,
              createdBy: session.userId,
              eventId: crypto.randomUUID(),
            },
          })
        }
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'invoice.credit_note',
        entityType: 'invoice',
        entityId: invoice.id,
        after: { creditNumber, reason: body.reason, restock: !!body.restock },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'invoice',
        entityId: cn.id,
        eventType: 'invoice.credit_note',
        payload: { creditNumber, originalInvoiceId: invoice.id },
      })
      return cn
    })

    return ok({ creditNote: note, originalPaid: paid }, { status: 201 })
  })
}
