'use client'

import React from 'react'
import { Loader2 } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

/** هيكل تحميل على شكل صفوف الجدول الحقيقية — ليس دوائر دوران */
export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4" role="status" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg p-1">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
        </div>
      ))}
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
      <div className="rounded-2xl bg-destructive/10 p-4">
        <svg className="size-8 text-destructive" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
        </svg>
      </div>
      <p className="title-3 text-foreground">{t('common.error')}</p>
      <p className="body-6 max-w-sm text-muted-foreground">{t('common.errorHint')}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="button-sm mt-1" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title?: string
  hint?: string
  action?: React.ReactNode
}) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
      <div className="rounded-2xl bg-muted p-4">
        <svg className="size-8 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.8 1 6.4 2.6L21 8" />
          <path d="M21 3v5h-5" />
        </svg>
      </div>
      <p className="title-3 text-foreground">{title || t('common.noData')}</p>
      <p className="body-6 max-w-sm text-muted-foreground">{hint || t('common.noDataHint')}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function SavingSpinner() {
  const { t } = useI18n()
  return (
    <span className="flex items-center gap-2">
      <Loader2 className="size-4 animate-spin" />
      {t('common.saving')}
    </span>
  )
}

export function PageLoader() {
  const { t } = useI18n()
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <Loader2 className="size-10 animate-spin text-primary" />
      <p className="caption-5 text-muted-foreground">{t('common.loading')}</p>
    </div>
  )
}
