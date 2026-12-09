import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'

const createSchema = z.object({
  name: z.string().trim().min(1).max(150),
  phone: z.string().trim().max(32).optional().nullable(),
  contactName: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
})

const updateSchema = createSchema.partial().extend({
  isActive: z.boolean().optional(),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'orders.read' }, async (session) => {
    const labs = await db.lab.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: { name: 'asc' },
    })
    return ok({ labs })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)
    const lab = await db.lab.create({
      data: {
        tenantId: session.tenantId,
        name: body.name,
        phone: body.phone || null,
        contactName: body.contactName || null,
        address: body.address || null,
        notes: body.notes || null,
      },
    })
    return ok({ lab }, { status: 201 })
  })
}

export async function PATCH(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.manage' }, async (session) => {
    const url = new URL(req.url)
    const id = url.searchParams.get('id') || ''
    const existing = await db.lab.findFirst({
      where: { id, tenantId: session.tenantId },
    })
    if (!existing) throw new ApiError(404, 'NOT_FOUND', 'المختبر غير موجود.')
    const body = await parseBody(req, updateSchema)
    const lab = await db.lab.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
        ...(body.contactName !== undefined ? { contactName: body.contactName || null } : {}),
        ...(body.address !== undefined ? { address: body.address || null } : {}),
        ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    })
    return ok({ lab })
  })
}
