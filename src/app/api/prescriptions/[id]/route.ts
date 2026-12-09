import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

const eyeSchema = z.object({
  eye: z.enum(['RIGHT', 'LEFT']),
  sph: z.number().int().min(-4000).max(4000).nullable().optional(),
  cyl: z.number().int().min(-4000).max(4000).nullable().optional(),
  axis: z.number().int().min(0).max(180).nullable().optional(),
  addPower: z.number().int().min(0).max(4000).nullable().optional(),
  pd: z.number().int().min(0).max(1000).nullable().optional(),
  nearPd: z.number().int().min(0).max(1000).nullable().optional(),
})

const updateSchema = z.object({
  prescriptionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  doctorName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  attachmentId: z.string().uuid().optional().nullable(),
  eyes: z.array(eyeSchema).min(1).max(2).optional(),
})

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'prescriptions.read' }, async (session) => {
    const { id } = await ctx.params
    const prescription = await db.prescription.findFirst({
      where: { id, tenantId: session.tenantId, deletedAt: null },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        eyes: true,
        orders: { select: { id: true, orderNumber: true, status: true } },
      },
    })
    if (!prescription) throw new ApiError(404, 'NOT_FOUND', 'الوصفة غير موجودة.')

    let attachment = null
    if (prescription.attachmentId) {
      const att = await db.attachment.findFirst({
        where: { id: prescription.attachmentId, tenantId: session.tenantId },
        select: { id: true, fileName: true, mimeType: true, fileSize: true },
      })
      attachment = att
    }

    return ok({ prescription, attachment })
  })
}

export async function PATCH(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'prescriptions.update' }, async (session) => {
    const { id } = await ctx.params
    const existing = await db.prescription.findFirst({
      where: { id, tenantId: session.tenantId, deletedAt: null },
      include: { eyes: true },
    })
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'الوصفة غير موجودة.')

    const body = await parseBody(req, updateSchema)

    // منع تعديل وصفة مرتبطة بطلب — لحماية لقطة الطلب (الأمان التاريخي)
    const usedCount = await db.opticalOrder.count({
      where: { prescriptionId: id, tenantId: session.tenantId },
    })
    if (usedCount > 0 && body.eyes) {
      throw new ApiError(
        409,
        'IN_USE',
        'الوصفة مرتبطة بطلبات قائمة. أنشئ وصفة جديدة بدل تعديل هذه.'
      )
    }

    const updated = await db.$transaction(async (tx) => {
      const p = await tx.prescription.update({
        where: { id },
        data: {
          ...(body.prescriptionDate !== undefined ? { prescriptionDate: body.prescriptionDate } : {}),
          ...(body.expiryDate !== undefined ? { expiryDate: body.expiryDate || null } : {}),
          ...(body.doctorName !== undefined ? { doctorName: body.doctorName || null } : {}),
          ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
          ...(body.attachmentId !== undefined ? { attachmentId: body.attachmentId || null } : {}),
        },
      })

      if (body.eyes) {
        await tx.prescriptionEye.deleteMany({ where: { prescriptionId: id } })
        await tx.prescriptionEye.createMany({
          data: body.eyes.map((e) => ({
            prescriptionId: id,
            eye: e.eye,
            sph: e.sph ?? null,
            cyl: e.cyl ?? null,
            axis: e.axis ?? null,
            addPower: e.addPower ?? null,
            pd: e.pd ?? null,
            nearPd: e.nearPd ?? null,
          })),
        })
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'prescription.updated',
        entityType: 'prescription',
        entityId: id,
        after: { prescriptionDate: p.prescriptionDate },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'prescription',
        entityId: id,
        eventType: 'prescription.updated',
        payload: { prescriptionDate: p.prescriptionDate },
      })
      return tx.prescription.findUnique({ where: { id }, include: { eyes: true } })
    })

    return ok({ prescription: updated })
  })
}
