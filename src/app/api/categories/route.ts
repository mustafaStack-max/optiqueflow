import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().max(32).optional().nullable(),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.read' }, async (session) => {
    const categories = await db.category.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: { name: 'asc' },
    })
    return ok({ categories })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)
    const dup = await db.category.findFirst({
      where: { tenantId: session.tenantId, name: body.name },
    })
    if (dup) throw new ApiError(409, 'EXISTS', 'هذه الفئة موجودة بالفعل.')
    const category = await db.category.create({
      data: { tenantId: session.tenantId, name: body.name, code: body.code || null },
    })
    return ok({ category }, { status: 201 })
  })
}
