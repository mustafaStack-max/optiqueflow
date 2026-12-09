import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody, ApiError } from '@/lib/http'

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.read' }, async (session) => {
    const brands = await db.brand.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: { name: 'asc' },
    })
    return ok({ brands })
  })
}

export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'products.manage' }, async (session) => {
    const body = await parseBody(req, createSchema)
    const dup = await db.brand.findFirst({
      where: { tenantId: session.tenantId, name: body.name },
    })
    if (dup) throw new ApiError(409, 'EXISTS', 'هذه العلامة موجودة بالفعل.')
    const brand = await db.brand.create({
      data: { tenantId: session.tenantId, name: body.name },
    })
    return ok({ brand }, { status: 201 })
  })
}
