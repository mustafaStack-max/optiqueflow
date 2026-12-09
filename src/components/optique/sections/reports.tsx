'use client'

import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { Money } from '../shared/money'
import { SectionHeader, KpiCard, StatusBadge, ORDER_TONES } from '../shared/ui'
import { ErrorState, EmptyState } from '../shared/states'
import { displayDate } from '@/lib/tz'
import { localDayKey } from '@/lib/tz'
import { ORDER_STATUSES } from '@/lib/constants'

type ReportData = {
  from: string
  to: string
  summary: {
    grossSales: number
    netCollected: number
    expenses: number
    margin: number
    itemsSold: number
    debts: number
  }
  salesByDay: { day: string; total: number }[]
  collectedByDay: { day: string; total: number }[]
  cashByDay: { day: string; total: number }[]
  ordersByStatus: { status: string; count: number }[]
  topProducts: { name: string; sku: string; quantity: number; revenue: number }[]
  slowProducts: { id: string; name: string; sku: string; balance: number; stockValue: number }[]
  lowStock: { id: string; name: string; sku: string; balance: number; reorderLevel: number | null }[]
  purchasesBySupplier: { name: string; count: number; total: number }[]
}

function addDaysLocal(dayKey: string, days: number): string {
  const d = new Date(Date.parse(`${dayKey}T12:00:00Z`) + days * 86_400_000)
  return d.toISOString().slice(0, 10)
}

function csvExport(filename: string, headers: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function ReportsSection() {
  const { t, lang } = useI18n()
  const today = localDayKey()
  const [range, setRange] = useState<'last7' | 'last30' | 'month' | 'custom'>('last30')
  const [customFrom, setCustomFrom] = useState(addDaysLocal(today, -29))
  const [customTo, setCustomTo] = useState(today)

  const from = useMemo(() => {
    if (range === 'last7') return addDaysLocal(today, -6)
    if (range === 'last30') return addDaysLocal(today, -29)
    if (range === 'month') return today.slice(0, 7) + '-01'
    return customFrom
  }, [range, customFrom, today])

  const to = range === 'custom' ? customTo : today

  const report = useQuery<ReportData>({
    queryKey: ['report', from, to],
    queryFn: () => api.get(`/api/reports?from=${from}&to=${to}`),
  })

  const d = report.data
  const maxSales = Math.max(1, ...(d?.salesByDay || []).map((x) => x.total))

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t('reports.title')}
        subtitle={`${displayDate(from, lang)} → ${displayDate(to, lang)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={range} onValueChange={(v) => setRange(v as typeof range)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="last7">{t('reports.last7')}</SelectItem>
                <SelectItem value="last30">{t('reports.last30')}</SelectItem>
                <SelectItem value="month">{t('reports.thisMonth')}</SelectItem>
                <SelectItem value="custom">{t('reports.custom')}</SelectItem>
              </SelectContent>
            </Select>
            {range === 'custom' && (
              <>
                <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="w-36" />
                <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="w-36" />
              </>
            )}
          </div>
        }
      />

      {report.isError ? (
        <ErrorState onRetry={() => report.refetch()} />
      ) : !d ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : (
        <>
          {/* ملخص */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <KpiCard label={t('reports.grossSales')} value={<Money value={d.summary.grossSales} />} hint={t('reports.formulaSales')} tone="primary" />
            <KpiCard label={t('reports.netCollected')} value={<Money value={d.summary.netCollected} />} hint={t('reports.formulaCollected')} tone="success" />
            <KpiCard label={t('reports.margin')} value={<Money value={d.summary.margin} />} hint={t('reports.marginFormula')} tone="info" />
            <KpiCard label={t('reports.expenses')} value={<Money value={d.summary.expenses} />} tone="danger" />
            <KpiCard label={t('reports.debts')} value={<Money value={d.summary.debts} />} hint={t('reports.formulaDebts')} tone="warning" />
            <KpiCard label={t('reports.itemsSold')} value={<span className="tabular">{d.summary.itemsSold}</span>} tone="neutral" />
          </div>

          <Tabs defaultValue="sales">
            <TabsList className="flex-wrap">
              <TabsTrigger value="sales">{t('reports.sales')}</TabsTrigger>
              <TabsTrigger value="collected">{t('reports.collected')}</TabsTrigger>
              <TabsTrigger value="orders">{t('reports.orders')}</TabsTrigger>
              <TabsTrigger value="products">{t('reports.topProducts')}</TabsTrigger>
              <TabsTrigger value="inventory">{t('reports.inventory')}</TabsTrigger>
              <TabsTrigger value="purchases">{t('reports.purchases')}</TabsTrigger>
            </TabsList>

            <TabsContent value="sales" className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{t('reports.salesByDay')}</h3>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() =>
                    csvExport('sales.csv', ['Day', 'Total MAD'], d.salesByDay.map((r) => [r.day, (r.total / 100).toFixed(2)]))
                  }
                >
                  <Download className="size-4" />
                  {t('common.export')}
                </Button>
              </div>
              {d.salesByDay.length === 0 ? (
                <EmptyState title={t('reports.noData')} />
              ) : (
                <div className="flex h-48 items-end gap-1 rounded-xl border bg-card p-4">
                  {d.salesByDay.map((s) => (
                    <div key={s.day} className="group flex flex-1 flex-col items-center justify-end gap-1">
                      <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100">
                        {(s.total / 100).toFixed(0)}
                      </span>
                      <div
                        className="w-full rounded-t bg-primary/80 transition group-hover:bg-primary"
                        style={{ height: `${Math.max(3, (s.total / maxSales) * 100)}%` }}
                        title={`${s.day}: ${(s.total / 100).toFixed(2)}`}
                      />
                      <span className="text-[9px] text-muted-foreground">{s.day.slice(8)}</span>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="collected" className="mt-4 space-y-3">
              <h3 className="font-bold">{t('reports.collected')}</h3>
              {d.collectedByDay.length === 0 ? (
                <EmptyState title={t('reports.noData')} />
              ) : (
                <div className="overflow-hidden rounded-xl border bg-card">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 text-start">{t('common.date')}</th>
                        <th className="px-4 py-2 text-end">{t('reports.netCollected')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...d.collectedByDay].reverse().map((c) => (
                        <tr key={c.day} className="border-t">
                          <td className="px-4 py-2">{displayDate(c.day, lang)}</td>
                          <td className="px-4 py-2 text-end"><Money value={c.total} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="orders" className="mt-4 space-y-3">
              <h3 className="font-bold">{t('reports.ordersByStatus')}</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {ORDER_STATUSES.filter((s) => s !== 'DRAFT').map((st) => {
                  const row = d.ordersByStatus.find((o) => o.status === st)
                  return (
                    <div key={st} className="rounded-xl border bg-card p-4 text-center">
                      <StatusBadge label={t(`orders.status.${st}` as never)} tone={ORDER_TONES[st] || 'neutral'} />
                      <p className="mt-2 text-2xl font-bold tabular">{row?.count || 0}</p>
                    </div>
                  )
                })}
              </div>
            </TabsContent>

            <TabsContent value="products" className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">{t('reports.topProducts')}</h3>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() =>
                      csvExport('top-products.csv', ['Product', 'SKU', 'Qty', 'Revenue MAD'], d.topProducts.map((r) => [r.name, r.sku, r.quantity, (r.revenue / 100).toFixed(2)]))
                    }
                  >
                    <Download className="size-4" />
                    {t('common.export')}
                  </Button>
                </div>
                {d.topProducts.length === 0 ? (
                  <EmptyState title={t('reports.noData')} />
                ) : (
                  <ol className="mt-3 space-y-1.5">
                    {d.topProducts.map((p, i) => (
                      <li key={i} className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
                          <span className="truncate">{p.name}</span>
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="tabular text-xs text-muted-foreground">×{p.quantity}</span>
                          <Money value={p.revenue} className="font-bold" />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div>
                <h3 className="font-bold">{t('reports.slowProducts')}</h3>
                {d.slowProducts.length === 0 ? (
                  <EmptyState title={t('reports.noData')} />
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {d.slowProducts.map((p) => (
                      <li key={p.id} className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
                        <span className="truncate">{p.name}</span>
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          {t('inventory.balance')}: <span className="tabular font-bold">{p.balance}</span>
                          <Money value={p.stockValue} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </TabsContent>

            <TabsContent value="inventory" className="mt-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{t('inventory.lowStock')} ({d.lowStock.length})</h3>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() =>
                    csvExport('low-stock.csv', ['Product', 'SKU', 'Balance', 'Reorder'], d.lowStock.map((r) => [r.name, r.sku, r.balance, r.reorderLevel ?? '']))
                  }
                >
                  <Download className="size-4" />
                  {t('common.export')}
                </Button>
              </div>
              {d.lowStock.length === 0 ? (
                <EmptyState title={t('common.noData')} />
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {d.lowStock.map((p) => (
                    <li key={p.id} className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
                      <span className="min-w-0 truncate">
                        <span className="font-medium">{p.name}</span>
                        <span className="ms-2 font-mono text-xs text-muted-foreground" dir="ltr">{p.sku}</span>
                      </span>
                      <StatusBadge label={`${p.balance}`} tone="warning" />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>

            <TabsContent value="purchases" className="mt-4">
              <h3 className="font-bold">{t('reports.purchasesBySupplier')}</h3>
              {d.purchasesBySupplier.length === 0 ? (
                <EmptyState title={t('reports.noData')} />
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {d.purchasesBySupplier.map((p, i) => (
                    <li key={i} className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
                      <span className="truncate font-medium">{p.name}</span>
                      <span className="flex items-center gap-3">
                        <span className="tabular text-xs text-muted-foreground">{p.count} × {t('purchases.title')}</span>
                        <Money value={p.total} className="font-bold" />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}
