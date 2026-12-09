import crypto from 'crypto'
import type { Prisma } from '@prisma/client'
import { localDayKey } from '@/lib/tz'

type Tx = Prisma.TransactionClient | { [K: string]: any }

export type OutboxEvent = {
  entityType: string
  entityId: string
  eventType: string
  payload: Record<string, unknown>
  aggregateVersion?: number
}

/**
 * Transactional Outbox — يُستدعى داخل نفس معاملة العملية التجارية.
 * الحدث يبقى PENDING حتى وجود خدمة سحابية — الوضع المحلي هو مصدر الحقيقة.
 */
export async function emitOutbox(
  tx: Tx,
  tenantId: string,
  event: OutboxEvent
): Promise<void> {
  const client = tx as any
  await client.syncOutbox.create({
    data: {
      tenantId,
      eventId: crypto.randomUUID(),
      entityType: event.entityType,
      entityId: event.entityId,
      eventType: event.eventType,
      aggregateVersion: event.aggregateVersion ?? 1,
      payload: JSON.stringify(event.payload),
      payloadHash: crypto
        .createHash('sha256')
        .update(JSON.stringify(event.payload))
        .digest('hex'),
    },
  })
}

/** سجل تدقيق — snapshots آمنة بدون بيانات طبية */
export async function logAudit(
  tx: Tx,
  params: {
    tenantId: string
    actorUserId?: string | null
    action: string
    entityType: string
    entityId?: string | null
    before?: Record<string, unknown> | null
    after?: Record<string, unknown> | null
    correlationId?: string | null
  }
): Promise<void> {
  const client = tx as any
  await client.auditLog.create({
    data: {
      tenantId: params.tenantId,
      actorUserId: params.actorUserId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      beforeSnapshot: params.before ? JSON.stringify(params.before) : null,
      afterSnapshot: params.after ? JSON.stringify(params.after) : null,
      occurredDay: localDayKey(),
      correlationId: params.correlationId ?? null,
    },
  })
}
