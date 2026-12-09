import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withApi, ok, parseBody } from '@/lib/http'
import { logAudit } from '@/lib/outbox'

const patchSchema = z.object({
  storeName: z.string().trim().min(2).max(150).optional(),
  storePhone: z.string().trim().max(32).optional().nullable(),
  storeAddress: z.string().trim().max(300).optional().nullable(),
  storeEmail: z.string().trim().max(120).optional().nullable(),
  taxRate: z.number().int().min(0).max(250).optional(), // بالألف ×1000 (20% = 20000؟ لا: 20 → ×1000 = 20000)
  defaultLocale: z.enum(['ar', 'fr']).optional(),
  invoicePrefix: z.string().trim().min(1).max(10).optional(),
  salePrefix: z.string().trim().min(1).max(10).optional(),
  orderPrefix: z.string().trim().min(1).max(10).optional(),
  paymentPrefix: z.string().trim().min(1).max(10).optional(),
  purchasePrefix: z.string().trim().min(1).max(10).optional(),
  defaultReorder: z.number().int().min(0).max(999).optional(),
})

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'settings.manage' }, async (session) => {
    const [tenant, store, settings] = await Promise.all([
      db.tenant.findUnique({ where: { id: session.tenantId } }),
      db.store.findUnique({ where: { tenantId: session.tenantId } }),
      db.tenantSetting.findUnique({ where: { tenantId: session.tenantId } }),
    ])
    return ok({ tenant, store, settings })
  })
}

export async function PATCH(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'settings.manage' }, async (session) => {
    const body = await parseBody(req, patchSchema)

    await db.$transaction(async (tx) => {
      const storeData: Record<string, unknown> = {}
      if (body.storeName !== undefined) storeData.name = body.storeName
      if (body.storePhone !== undefined) storeData.phone = body.storePhone || null
      if (body.storeAddress !== undefined) storeData.address = body.storeAddress || null
      if (body.storeEmail !== undefined) storeData.email = body.storeEmail || null
      if (body.taxRate !== undefined) storeData.taxRate = body.taxRate
      if (Object.keys(storeData).length > 0) {
        await tx.store.update({ where: { tenantId: session.tenantId }, data: storeData })
      }

      if (body.defaultLocale !== undefined) {
        await tx.tenant.update({
          where: { id: session.tenantId },
          data: { defaultLocale: body.defaultLocale },
        })
      }

      const settingsData: Record<string, unknown> = {}
      if (body.invoicePrefix !== undefined) settingsData.invoicePrefix = body.invoicePrefix
      if (body.salePrefix !== undefined) settingsData.salePrefix = body.salePrefix
      if (body.orderPrefix !== undefined) settingsData.orderPrefix = body.orderPrefix
      if (body.paymentPrefix !== undefined) settingsData.receiptPrefix = body.paymentPrefix
      if (body.purchasePrefix !== undefined) settingsData.purchasePrefix = body.purchasePrefix
      if (body.defaultReorder !== undefined) settingsData.defaultReorder = body.defaultReorder
      if (Object.keys(settingsData).length > 0) {
        await tx.tenantSetting.upsert({
          where: { tenantId: session.tenantId },
          update: settingsData,
          create: { tenantId: session.tenantId, ...settingsData },
        })
      }

      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'settings.updated',
        entityType: 'settings',
        entityId: session.tenantId,
        after: { ...body },
      })
    })

    return ok({ success: true })
  })
}
