import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { fail, ok, ApiError } from '@/lib/http'
import { ROLE_PERMISSIONS, type Role } from '@/lib/rbac'
import { ensureSeed } from '@/lib/seed'

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await ensureSeed()
  } catch (e) {
    console.error('[seed]', e)
    return fail(500, 'SEED_ERROR', 'تعذر تهيئة النظام.')
  }

  let session
  try {
    session = await getSession(req)
  } catch (e) {
    console.error('[session]', e)
    return fail(500, 'DB_ERROR', 'تعذر قراءة بيانات المستخدم.')
  }
  if (!session) return fail(401, 'UNAUTHORIZED', 'الجلسة منتهية.')

  try {
    const [tenant, store, settings] = await Promise.all([
      db.tenant.findUnique({ where: { id: session.tenantId } }),
      db.store.findUnique({ where: { tenantId: session.tenantId } }),
      db.tenantSetting.findUnique({ where: { tenantId: session.tenantId } }),
    ])

    return ok({
      user: {
        id: session.userId,
        username: session.username,
        fullName: session.fullName,
        role: session.role,
        permissions: ROLE_PERMISSIONS[session.role as Role] || [],
      },
      tenant: {
        name: tenant?.name ?? '',
        slug: tenant?.slug ?? '',
        status: tenant?.status ?? 'TRIAL',
        defaultLocale: tenant?.defaultLocale ?? 'ar',
        currency: tenant?.currency ?? 'MAD',
      },
      store: {
        name: store?.name ?? '',
        phone: store?.phone ?? null,
        address: store?.address ?? null,
        taxRate: store?.taxRate ?? 0,
      },
      settings: {
        invoicePrefix: settings?.invoicePrefix ?? 'FAC',
        salePrefix: settings?.salePrefix ?? 'VTE',
        orderPrefix: settings?.orderPrefix ?? 'CMD',
        paymentPrefix: settings?.receiptPrefix ?? 'RCP',
        purchasePrefix: settings?.purchasePrefix ?? 'ACH',
        defaultReorder: settings?.defaultReorder ?? 2,
      },
    })
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.code, e.message)
    console.error('[session]', e)
    return fail(500, 'DB_ERROR', 'تعذر تحميل الجلسة.')
  }
}
