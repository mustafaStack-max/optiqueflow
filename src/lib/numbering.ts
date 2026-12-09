import type { Prisma } from '@prisma/client'
import { localMonthKey } from '@/lib/tz'

type Tx = Prisma.TransactionClient | { [K: string]: any }

/**
 * توليد رقم مستند فريد داخل معاملة.
 * الصيغة: {PREFIX}-{YYYY-MM}-{0001} — قابلة للتغيير من الإعدادات عبر prefix.
 */
export async function nextDocNumber(
  tx: Tx,
  tenantId: string,
  documentType: string,
  prefix: string
): Promise<string> {
  const periodKey = localMonthKey()
  const client = tx as any
  const seq = await client.numberSequence.upsert({
    where: {
      tenantId_documentType_periodKey: { tenantId, documentType, periodKey },
    },
    update: { nextNumber: { increment: 1 } },
    create: { tenantId, documentType, periodKey, nextNumber: 2 },
  })
  const n = (seq as { nextNumber: number }).nextNumber - 1
  return `${prefix}-${periodKey}-${String(n).padStart(4, '0')}`
}
