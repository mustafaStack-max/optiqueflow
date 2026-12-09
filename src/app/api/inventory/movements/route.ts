import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, parseIntParam } from '@/lib/http'
import { localDayKey } from '@/lib/tz'
import { MOVEMENT_TYPES } from '@/lib/constants'

// سجل حركات المخزون — Ledger كامل
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'inventory.read' }, async (session) => {
    const url = new URL(req.url)
    const productId = url.searchParams.get('productId') || undefined
    const movementType =
      (url.searchParams.get('type') || undefined as (typeof MOVEMENT_TYPES)[number] | undefined) || undefined
    const dayFrom = url.searchParams.get('dayFrom') || undefined
    const dayTo = url.searchParams.get('dayTo') || undefined
    const page = parseIntParam(url.searchParams.get('page'), 1)
    const perPage = parseIntParam(url.searchParams.get('perPage'), 30)

    const where = {
      tenantId: session.tenantId,
      ...(productId ? { productId } : {}),
      ...(movementType ? { movementType } : {}),
      ...(dayFrom || dayTo
        ? { occurredDay: { ...(dayFrom ? { gte: dayFrom } : {}), ...(dayTo ? { lte: dayTo } : {}) } }
        : {}),
    }

    const [total, movements] = await Promise.all([
      db.stockMovement.count({ where }),
      db.stockMovement.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          product: { select: { id: true, name: true, sku: true } },
        },
      }),
    ])

    return ok({ total, page, perPage, movements, todayKey: localDayKey() })
  })
}
