'use client'

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ShoppingBag, Coins, AlertCircle, Clock, PackageCheck, Package, Glasses, UserPlus, Layers,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { Money } from '../shared/money'
import { KpiCard, SectionHeader, StatusBadge, ORDER_TONES } from '../shared/ui'
import { ErrorState } from '../shared/states'
import { displayDate, displayDateTime } from '@/lib/tz'
import type { SectionId } from '../nav'

type DashboardData = {
  todayKey: string
  kpis: {
    salesToday: number
    collectedToday: number
    outstanding: number
    ordersInProgress: number
    readyForPickup: number
    marginToday: number
  }
  overdueOrders: {
    id: string
    orderNumber: string
    promisedAt: string | null
    customer: { fullName: string; phone: string | null }
  }[]
  lowStockProducts: { id: string; name: string; sku: string; balance: number; reorderLevel: number | null }[]
  cash: {
    id: string
    openedAt: string
    openingBalance: number
    expectedBalance: number
    movementsCount: number
  } | null
  recentSales: { id: string; saleNumber: string; totalAmount: number; soldAt: string; customer: { fullName: string } | null }[]
  recentOrders: { id: string; orderNumber: string; status: string; createdAt: string; customer: { fullName: string } | null }[]
  pendingSync: number
}

export function DashboardSection({ onNavigate }: { onNavigate: (id: SectionId) => void }) {
  const { t, lang } = useI18n()
  const query = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardData>('/api/dashboard'),
    refetchInterval: 60_000,
  })

  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />
  if (query.isLoading || !query.data) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    )
  }

  const d = query.data
  const k = d.kpis

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t('dashboard.title')}
        subtitle={t('dashboard.todaySubtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onNavigate('pos')} className="gap-1.5">
              <ShoppingBag className="size-4" />
              {t('dashboard.newSale')}
            </Button>
            <Button variant="outline" onClick={() => onNavigate('orders')} className="gap-1.5">
              <Glasses className="size-4" />
              {t('dashboard.newOrder')}
            </Button>
            <Button variant="outline" onClick={() => onNavigate('customers')} className="gap-1.5">
              <UserPlus className="size-4" />
              {t('dashboard.newCustomer')}
            </Button>
          </div>
        }
      />

      {/* مؤشرات اليوم */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label={t('dashboard.todaySales')}
          value={<Money value={k.salesToday} />}
          hint={t('dashboard.todaySalesHint')}
          icon={<ShoppingBag className="size-5" />}
          tone="primary"
        />
        <KpiCard
          label={t('dashboard.collectedToday')}
          value={<Money value={k.collectedToday} />}
          hint={t('dashboard.collectedHint')}
          icon={<Coins className="size-5" />}
          tone="success"
        />
        <KpiCard
          label={t('dashboard.marginToday')}
          value={<Money value={k.marginToday} />}
          hint={t('reports.marginFormula')}
          icon={<Layers className="size-5" />}
          tone="info"
        />
        <KpiCard
          label={t('dashboard.outstanding')}
          value={<Money value={k.outstanding} />}
          hint={t('dashboard.outstandingHint')}
          icon={<AlertCircle className="size-5" />}
          tone="warning"
        />
        <KpiCard
          label={t('dashboard.ordersInProgress')}
          value={<span className="tabular">{k.ordersInProgress}</span>}
          icon={<Clock className="size-5" />}
          tone="info"
        />
        <KpiCard
          label={t('dashboard.readyForPickup')}
          value={<span className="tabular">{k.readyForPickup}</span>}
          icon={<PackageCheck className="size-5" />}
          tone="success"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* الطلبات المتأخرة */}
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h3 className="text-sm font-bold">{t('dashboard.overdueTable')}</h3>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('orders')}>
              {t('dashboard.viewAll')}
            </Button>
          </div>
          {d.overdueOrders.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t('dashboard.noOverdue')}</p>
          ) : (
            <ul className="divide-y">
              {d.overdueOrders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{o.customer.fullName}</p>
                    <p className="truncate text-xs text-muted-foreground" dir="ltr">
                      {o.orderNumber}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge label={t('orders.late')} tone="danger" />
                    <span className="text-xs text-muted-foreground">{displayDate(o.promisedAt, lang)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* منتجات تحت حد الطلب */}
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h3 className="text-sm font-bold">{t('dashboard.lowStock')}</h3>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('inventory')}>
              {t('dashboard.viewAll')}
            </Button>
          </div>
          {d.lowStockProducts.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t('common.noData')}</p>
          ) : (
            <ul className="divide-y">
              {d.lowStockProducts.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground" dir="ltr">{p.sku}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5 text-sm">
                    <Package className="size-4 text-amber-600" />
                    <span className="tabular font-bold">{p.balance}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* الصندوق والمزامنة */}
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-bold">{t('dashboard.cashSummary')}</h3>
            {d.cash ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('cash.openedAt')}</span>
                  <span>{displayDateTime(d.cash.openedAt, lang)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('dashboard.expectedCash')}</span>
                  <Money value={d.cash.expectedBalance} className="font-bold" />
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('dashboard.noOpenSession')}</p>
            )}
          </div>
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-bold">{t('dashboard.syncStatus')}</h3>
            <p className="flex items-center gap-2 text-sm">
              <span className={`size-2.5 rounded-full ${d.pendingSync > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              {t('dashboard.localMode')}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('dashboard.pendingSync')}: <span className="tabular font-bold">{d.pendingSync}</span>
            </p>
          </div>
        </div>

        {/* آخر المبيعات */}
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h3 className="text-sm font-bold">{t('dashboard.recentActivity')}</h3>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('invoices')}>
              {t('dashboard.viewAll')}
            </Button>
          </div>
          <ul className="divide-y">
            {d.recentSales.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">{t('common.noData')}</p>
            )}
            {d.recentSales.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {s.customer?.fullName || t('pos.walkIn')}
                  </p>
                  <p className="text-xs text-muted-foreground" dir="ltr">{s.saleNumber}</p>
                </div>
                <Money value={s.totalAmount} className="shrink-0 text-sm font-bold" />
              </li>
            ))}
          </ul>
        </div>

        {/* آخر الطلبات */}
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h3 className="text-sm font-bold">{t('nav.orders')}</h3>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('orders')}>
              {t('dashboard.viewAll')}
            </Button>
          </div>
          <ul className="divide-y">
            {d.recentOrders.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">{t('common.noData')}</p>
            )}
            {d.recentOrders.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{o.customer?.fullName || '—'}</p>
                  <p className="text-xs text-muted-foreground" dir="ltr">{o.orderNumber}</p>
                </div>
                <StatusBadge
                  label={t(`orders.status.${o.status}` as never)}
                  tone={ORDER_TONES[o.status] || 'neutral'}
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
