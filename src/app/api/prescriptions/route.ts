import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

// القياسات تصل بالوحدات الصغرى (ديوبتر×100، مم×10) — التحقق من الحدود المنطقية
const eyeSchema = z.object({
  eye: z.enum(['RIGHT', 'LEFT']),
  sph: z.number().int().min(-4000).max(4000).nullable().optional(),
  cyl: z.number().int().min(-4000).max(4000).nullable().optional(),
  axis: z.number().int().min(0).max(180).nullable().optional(),
  addPower: z.number().int().min(0).max(4000).nullable().optional(),
  pd: z.number().int().min(0).max(1000).nullable().optional(),
  nearPd: z.number().int().min(0).max(1000).nullable().optional(),
})

const createSchema = z.object({
  customerId: z.string().uuid(),
  prescriptionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  doctorName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  attachmentId: z.string().uuid().optional().nullable(),
  eyes: z.array(eyeSchema).min(1).max(2),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'prescriptions.read' }, async (session) => {
    const url = new URL(req.url)
    const q = (url.searchParams.get('q') || '').trim()
    const customerId = url.searchParams.get('customerId') || undefined
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)

    const where = {
      tenantId: session.tenantId,
      deletedAt: null,
      ...(customerId ? { customerId } : {}),
      ...(q
        ? {
            OR: [
              { customer: { fullName: { contains: q } } },
              { doctorName: { contains: q } },
            ],
          }
        : {}),
    }

    const [total, prescriptions] = await Promise.all([
      db.prescription.count({ where }),
      db.prescription.findMany({
        where,
        orderBy: [{ prescriptionDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          customer: { select: { id: true, fullName: true, phone: true } },
          eyes: true,
          _count: { select: { orders: true } },
        },
      }),
    ])

    return ok({ total, page, perPage, prescriptions })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'prescriptions.create' }, async (session) => {
    const body = await parseBody(req, createSchema)

    const customer = await db.customer.findFirst({
      where: { id: body.customerId, tenantId: session.tenantId, deletedAt: null },
    })
    if (!customer) throw new ApiError(404, 'NOT_FOUND', 'العميل غير موجود.')

    const eyes = body.eyes.filter((e) => e.eye)
    const hasData = eyes.some(
      (e) =>
        e.sph !== undefined && e.sph !== null ||
        e.cyl !== undefined && e.cyl !== null ||
        e.addPower !== undefined && e.addPower !== null
    )
    if (!hasData) throw new ApiError(400, 'NO_EYE_DATA', 'أدخل قياسات عين واحدة على الأقل.')

    const created = await db.$transaction(async (tx) => {
      const prescription = await tx.prescription.create({
        data: {
          tenantId: session.tenantId,
          customerId: body.customerId,
          prescriptionDate: body.prescriptionDate,
          expiryDate: body.expiryDate || null,
          doctorName: body.doctorName || null,
          notes: body.notes || null,
          attachmentId: body.attachmentId || null,
          createdBy: session.userId,
          eyes: {
            create: eyes.map((e) => ({
              eye: e.eye,
              sph: e.sph ?? null,
              cyl: e.cyl ?? null,
              axis: e.axis ?? null,
              addPower: e.addPower ?? null,
              pd: e.pd ?? null,
              nearPd: e.nearPd ?? null,
            })),
          },
        },
        include: { eyes: true },
      })
      // التدقيق بدون القيم الطبية — فقط بيانات وصفية
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'prescription.created',
        entityType: 'prescription',
        entityId: prescription.id,
        after: { customerId: body.customerId, prescriptionDate: body.prescriptionDate },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'prescription',
        entityId: prescription.id,
        eventType: 'prescription.created',
        payload: { customerId: body.customerId, prescriptionDate: body.prescriptionDate },
      })
      return prescription
    })

    return ok({ prescription: created }, { status: 201 })
  })
}
