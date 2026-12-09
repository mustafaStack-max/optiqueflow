import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok } from '@/lib/http'
import { logAudit } from '@/lib/outbox'
import { saveBackupFile } from '@/lib/storage'

const DB_PATH = '/home/z/my-project/db/custom.db'

/** إنشاء نسخة احتياطية محلية — نسخة كاملة مع بصمة SHA256 */
export async function POST(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'backup.manage' }, async (session) => {
    const meta = saveBackupFile(DB_PATH)

    const record = await db.backupRecord.create({
      data: {
        tenantId: session.tenantId,
        backupType: 'LOCAL',
        storageReference: meta.storageReference,
        checksumSha256: meta.checksum,
        sizeBytes: meta.sizeBytes,
        status: 'SUCCESS',
      },
    })

    await db.$transaction(async (tx) => {
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'backup.created',
        entityType: 'backup',
        entityId: record.id,
        after: { reference: meta.storageReference, sizeBytes: meta.sizeBytes },
      })
    })

    return ok({ backup: record }, { status: 201 })
  })
}

export async function GET(req: Request): Promise<NextResponse> {
  return withApi(req, { permission: 'backup.manage' }, async (session) => {
    const backups = await db.backupRecord.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })
    return ok({ backups })
  })
}
