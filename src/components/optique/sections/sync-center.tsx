'use client'

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { CloudOff, Database, HardDriveDownload, RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { SectionHeader, KpiCard, StatusBadge } from '../shared/ui'
import { ErrorState, EmptyState } from '../shared/states'
import { displayDateTime } from '@/lib/tz'
import { formatMoney } from '@/lib/money'

type SyncStatus = {
  cloudConfigured: boolean
  online: boolean
  dbOk: boolean
  pending: number
  failed: number
  needsReview: number
  lastSync: string | null
  oldestPending: string | null
  lastBackup: string | null
  outbox: {
    id: string
    eventId: string
    entityType: string
    eventType: string
    status: string
    attempts: number
    createdAt: string
  }[]
}

const STATUS_TONES: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  PENDING: 'warning',
  SENDING: 'warning',
  SYNCED: 'success',
  FAILED: 'danger',
  NEEDS_REVIEW: 'danger',
}

export function SyncSection() {
  const { t, lang } = useI18n()
  const status = useQuery<SyncStatus>({
    queryKey: ['sync-status'],
    queryFn: () => api.get<SyncStatus>('/api/sync/status'),
    refetchInterval: 30_000,
  })

  if (status.isError) return <ErrorState onRetry={() => status.refetch()} />
  if (!status.data) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>

  const d = status.data

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t('sync.title')}
        subtitle={t('sync.subtitle')}
        actions={
          <Button variant="outline" onClick={() => status.refetch()} className="gap-1.5">
            <RefreshCcw className="size-4" />
            {t('common.retry')}
          </Button>
        }
      />

      {/* حالة النظام */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={t('sync.status')}
          value={<StatusBadge label={t('sync.offline')} tone="warning" />}
          hint={t('sync.cloudNotConfigured')}
          icon={<CloudOff className="size-5" />}
          tone="warning"
        />
        <KpiCard
          label={t('sync.dbHealthy')}
          value={<StatusBadge label={d.dbOk ? t('sync.healthy') : t('sync.dbError')} tone={d.dbOk ? 'success' : 'danger'} />}
          icon={<Database className="size-5" />}
          tone={d.dbOk ? 'success' : 'danger'}
        />
        <KpiCard
          label={t('sync.pendingEvents')}
          value={<span className="tabular">{d.pending}</span>}
          hint={d.oldestPending ? `${t('sync.queuedAt')}: ${displayDateTime(d.oldestPending, lang)}` : undefined}
          tone="warning"
        />
        <KpiCard
          label={t('sync.lastBackup')}
          value={d.lastBackup ? displayDateTime(d.lastBackup, lang) : t('sync.never')}
          icon={<HardDriveDownload className="size-5" />}
          tone="info"
        />
      </div>

      <div className="rounded-xl border bg-primary/5 p-4 text-sm">
        <p className="font-semibold text-primary">{t('sync.localFirst')}</p>
        <p className="mt-1 text-muted-foreground">{t('sync.pendingHint')}</p>
      </div>

      {d.failed > 0 && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {t('sync.failedEvents')}: <span className="tabular font-bold">{d.failed}</span> — {t('sync.healthy')}
        </p>
      )}

      {/* صندوق الصادر */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="text-sm font-bold">{t('sync.outbox')}</h3>
          <span className="text-xs text-muted-foreground">{t('sync.lastSync')}: {d.lastSync ? displayDateTime(d.lastSync, lang) : t('sync.never')}</span>
        </div>
        {d.outbox.length === 0 ? (
          <EmptyState title={t('sync.noEvents')} />
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto scrollbar-thin">
            {d.outbox.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <StatusBadge label={e.eventType} tone={STATUS_TONES[e.status] || 'neutral'} />
                  <span className="truncate text-xs text-muted-foreground">{e.entityType}</span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {t('sync.attempts')}: <span className="tabular">{e.attempts}</span> · {displayDateTime(e.createdAt, lang)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
