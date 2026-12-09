'use client'

import React from 'react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** شارة حالة ملونة — لا يعتمد على اللون وحده (نص واضح) */
const TONES: Record<string, string> = {
  neutral: 'bg-muted text-muted-foreground border-border',
  primary: 'bg-primary/10 text-primary border-primary/20',
  success: 'bg-emerald-600/10 text-emerald-700 border-emerald-600/20',
  warning: 'bg-amber-500/10 text-amber-700 border-amber-500/25',
  danger: 'bg-destructive/10 text-destructive border-destructive/20',
  info: 'bg-teal-600/10 text-teal-700 border-teal-600/20',
}

export type BadgeTone = keyof typeof TONES

export function StatusBadge({
  label,
  tone = 'neutral',
  className,
}: {
  label: string
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONES[tone] || TONES.neutral,
        className
      )}
    >
      {label}
    </span>
  )
}

// خرائط حالات النطاق → نغمة بصرية
export const ORDER_TONES: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  PENDING: 'warning',
  SENT_TO_LAB: 'info',
  RECEIVED_FROM_LAB: 'info',
  IN_PREPARATION: 'info',
  QUALITY_CHECK: 'info',
  READY_FOR_PICKUP: 'primary',
  DELIVERED: 'success',
  CANCELLED: 'danger',
}

export function KpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
}: {
  label: string
  value: React.ReactNode
  hint?: string
  icon?: React.ReactNode
  tone?: BadgeTone
}) {
  const iconTones: Record<string, string> = {
    neutral: 'bg-muted text-muted-foreground',
    primary: 'bg-primary/10 text-primary',
    success: 'bg-emerald-600/10 text-emerald-700',
    warning: 'bg-amber-500/10 text-amber-700',
    danger: 'bg-destructive/10 text-destructive',
    info: 'bg-teal-600/10 text-teal-700',
  }
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-xl font-bold tracking-tight text-card-foreground">{value}</p>
          {hint && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground/80">{hint}</p>}
        </div>
        {icon && (
          <div className={cn('shrink-0 rounded-lg p-2', iconTones[tone])}>{icon}</div>
        )}
      </div>
    </div>
  )
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}) {
  const { t } = useI18n()
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-card-foreground sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
