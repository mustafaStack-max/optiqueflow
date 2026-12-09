'use client'

import React, { useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export type Column<T> = {
  key: string
  header: string
  render: (row: T) => React.ReactNode
  className?: string
  hideOnMobile?: boolean
}

/**
 * جدول عام: بحث محلي + ترقيم صفحات + حالات فراغ/خطأ.
 * الترقيم على العميل للقوائم الصغيرة وعلى الخادم عبر props.
 */
export function DataTable<T extends { id: string }>({
  columns,
  rows,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyHint,
  emptyAction,
  searchable,
  searchPlaceholder,
  onRowClick,
  toolbar,
  rowActions,
}: {
  columns: Column<T>[]
  rows: T[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  emptyTitle?: string
  emptyHint?: string
  emptyAction?: React.ReactNode
  searchable?: boolean
  searchPlaceholder?: string
  onRowClick?: (row: T) => void
  toolbar?: React.ReactNode
  rowActions?: (row: T) => React.ReactNode
}) {
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const filtered = searchable && q
    ? rows.filter((r) =>
        JSON.stringify(r).toLowerCase().includes(q.toLowerCase())
      )
    : rows

  return (
    <div className="rounded-xl border bg-card shadow-sm">
      {(searchable || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          {searchable && (
            <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
              <Search className="absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder || t('common.search')}
                className="ps-9"
              />
            </div>
          )}
          {toolbar}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center p-10">
          <span className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-sm font-medium text-destructive">{t('common.error')}</p>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              {t('common.retry')}
            </Button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-sm font-medium text-foreground">{emptyTitle || t('common.noData')}</p>
          {(emptyHint || emptyAction) && (
            <p className="text-sm text-muted-foreground">{emptyHint || t('common.noDataHint')}</p>
          )}
          {emptyAction}
        </div>
      ) : (
        <div className="overflow-x-auto scrollbar-thin">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                {columns.map((c) => (
                  <TableHead
                    key={c.key}
                    className={cn('text-start', c.hideOnMobile && 'hidden md:table-cell', c.className)}
                  >
                    {c.header}
                  </TableHead>
                ))}
                {rowActions && <TableHead className="w-16 text-end">{t('common.actions')}</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn(onRowClick && 'cursor-pointer')}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((c) => (
                    <TableCell
                      key={c.key}
                      className={cn(c.hideOnMobile && 'hidden md:table-cell', c.className)}
                    >
                      {c.render(row)}
                    </TableCell>
                  ))}
                  {rowActions && (
                    <TableCell className="text-end" onClick={(e) => e.stopPropagation()}>
                      {rowActions(row)}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

export function Pager({
  page,
  perPage,
  total,
  onPage,
}: {
  page: number
  perPage: number
  total: number
  onPage: (p: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / perPage))
  if (pages <= 1) return null
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
      <span className="tabular">
        {total} — {(page - 1) * perPage + 1}..{Math.min(page * perPage, total)}
      </span>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="size-4 rtl:rotate-180" />
        </Button>
        <Button variant="outline" size="icon" className="size-8" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="size-4 rtl:rotate-180" />
        </Button>
      </div>
    </div>
  )
}
