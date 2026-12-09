import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok } from '@/lib/http'

/** حالة المزامنة — أرقام حقيقية من Outbox. السحابة غير مهيأة في الوضع المحلي */
export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'sync.manage' }, async (session) => {
    const tid = session.tenantId

    const [pending, failed, needsReview, lastSynced, recent, lastBackup] = await Promise.all([
      db.syncOutbox.count({ where: { tenantId: tid, status: 'PENDING' } }),
      db.syncOutbox.count({ where: { tenantId: tid, status: 'FAILED' } }),
      db.syncOutbox.count({ where: { tenantId: tid, status: 'NEEDS_REVIEW' } }),
      db.syncOutbox.findFirst({
        where: { tenantId: tid, status: 'SYNCED' },
        orderBy: { syncedAt: 'desc' },
        select: { syncedAt: true },
      }),
      db.syncOutbox.findMany({
        where: { tenantId: tid, status: { in: ['PENDING', 'FAILED', 'NEEDS_REVIEW'] } },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true, eventId: true, entityType: true, eventType: true,
          status: true, attempts: true, createdAt: true, lastErrorCode: true,
        },
      }),
      db.backupRecord.findFirst({
        where: { tenantId: tid, status: 'SUCCESS' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, sizeBytes: true },
      }),
    ])

    let dbOk = true
    try {
      await db.$queryRaw`SELECT 1`
    } catch {
      dbOk = false
    }

    const oldest = await db.syncOutbox.findFirst({
      where: { tenantId: tid, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    })

    return ok({
      cloudConfigured: false, // سارٍ في MVP: لا سحابة مكونة — مصدر الحقيقة محلي
      online: false,
      dbOk,
      pending,
      failed,
      needsReview,
      lastSync: lastSynced?.syncedAt ?? null,
      oldestPending: oldest?.createdAt ?? null,
      lastBackup: lastBackup?.createdAt ?? null,
      lastBackupSize: lastBackup?.sizeBytes ?? null,
      outbox: recent,
    })
  })
}
