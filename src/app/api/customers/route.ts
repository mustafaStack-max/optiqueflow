import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError, parseIntParam } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'

const createSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().email().max(120).optional().nullable().or(z.literal('')),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  forceCreate: z.boolean().optional(),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'customers.read' }, async (session) => {
    const url = new URL(req.url)
    const q = (url.searchParams.get('q') || '').trim()
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 25)
    const includeArchived = url.searchParams.get('archived') === '1'

    const where = {
      tenantId: session.tenantId,
      deletedAt: null,
      ...(includeArchived ? {} : { status: 'ACTIVE' }),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q } },
              { phone: { contains: q } },
              { email: { contains: q } },
            ],
          }
        : {}),
    }

    const [total, customers] = await Promise.all([
      db.customer.count({ where }),
      db.customer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          _count: { select: { prescriptions: true, orders: true, sales: true } },
        },
      }),
    ])

    return ok({ total, page, perPage, customers })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'customers.create' }, async (session) => {
    const body = await parseBody(req, createSchema)

    // كشف احتمال التكرار — لا نمنع بل نحذّر (حل يدوي)
    if (!body.forceCreate) {
      const dup = await db.customer.findFirst({
        where: {
          tenantId: session.tenantId,
          deletedAt: null,
          OR: [
            ...(body.phone ? [{ phone: body.phone }] : []),
            { fullName: body.fullName },
          ],
        },
        select: { id: true, fullName: true, phone: true },
      })
      if (dup) {
        return ok({ duplicate: dup }, { status: 200 })
      }
    }

    const customer = await db.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: {
          tenantId: session.tenantId,
          fullName: body.fullName,
          phone: body.phone || null,
          email: body.email || null,
          address: body.address || null,
          notes: body.notes || null,
          createdBy: session.userId,
        },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'customer.created',
        entityType: 'customer',
        entityId: created.id,
        after: { fullName: created.fullName, phone: created.phone },
      })
      await emitOutbox(tx, session.tenantId, {
        entityType: 'customer',
        entityId: created.id,
        eventType: 'customer.created',
        payload: { fullName: created.fullName, phone: created.phone },
      })
      return created
    })

    return ok({ customer }, { status: 201 })
  })
}
