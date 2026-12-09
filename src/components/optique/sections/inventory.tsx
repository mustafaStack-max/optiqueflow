'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, KpiCard, StatusBadge } from '../shared/ui'
import { displayDateTime } from '@/lib/tz'
import { PRODUCT_TYPES, MOVEMENT_TYPES } from '@/lib/constants'

type BalanceItem = {
  id: string
  sku: string
  name: string
  productType: string
  category: string | null
  brand: string | null
  purchasePrice: number
  reorderLevel: number | null
  balance: number
  reserved: number
  available: number
  isLow: boolean
}

type Movement = {
  id: string
  movementType: string
  quantity: number
  reason: string | null
  occurredAt: string
  referenceType: string | null
  product: { id: string; name: string; sku: string }
}

export function InventorySection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()

  // أرصدة
  const [balPage, setBalPage] = useState(1)
  const [balQ, setBalQ] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const balances = useQuery<{ total: number; items: BalanceItem[] }>({
    queryKey: ['inventory-balances', balPage, balQ, onlyLow],
    queryFn: () =>
      api.get(`/api/inventory/balances?page=${balPage}&perPage=50${balQ ? `&q=${encodeURIComponent(balQ)}` : ''}${onlyLow ? '&low=1' : ''}`),
  })

  // حركات
  const [movPage, setMovPage] = useState(1)
  const [movType, setMovType] = useState('ALL')
  const movements = useQuery<{ total: number; movements: Movement[] }>({
    queryKey: ['inventory-movements', movPage, movType],
    queryFn: () => api.get(`/api/inventory/movements?page=${movPage}&perPage=30${movType !== 'ALL' ? `&type=${movType}` : ''}`),
  })

  // تسوية
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustProduct, setAdjustProduct] = useState<BalanceItem | null>(null)
  const [adjust, setAdjust] = useState({ direction: 'IN', quantity: '1', reason: '' })

  const doAdjust = useMutation({
    mutationFn: () => {
      if (!adjustProduct) throw new Error('—')
      return api.post('/api/inventory/adjustments', {
        productId: adjustProduct.id,
        direction: adjust.direction,
        quantity: Math.max(1, parseInt(adjust.quantity, 10) || 1),
        reason: adjust.reason.trim(),
      })
    },
    onSuccess: () => {
      toast.success(t('common.saved'))
      setAdjustOpen(false)
      queryClient.invalidateQueries({ queryKey: ['inventory-balances'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-movements'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const lowCount = (balances.data?.items || []).filter((i) => i.isLow).length
  const stockValue = (balances.data?.items || []).reduce((acc, i) => acc + i.balance * i.purchasePrice, 0)

  const balanceColumns: Column<BalanceItem>[] = [
    {
      key: 'name',
      header: t('common.product'),
      render: (i) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{i.name}</p>
          <p className="truncate text-xs text-muted-foreground" dir="ltr">{i.sku}</p>
        </div>
      ),
    },
    {
      key: 'balance',
      header: t('inventory.balance'),
      render: (i) => (
        <span className="flex items-center gap-2">
          <span className={`tabular font-bold ${i.balance <= 0 ? 'text-destructive' : i.isLow ? 'text-amber-600' : ''}`}>
            {i.balance}
          </span>
          {i.reserved > 0 && (
            <StatusBadge label={`${t('inventory.reserved')} ${i.reserved}`} tone="warning" />
          )}
        </span>
      ),
    },
    {
      key: 'reorder',
      header: t('products.reorderLevel'),
      render: (i) => <span className="tabular">{i.reorderLevel ?? '—'}</span>,
      className: 'hidden sm:table-cell',
    },
    {
      key: 'value',
      header: t('inventory.value'),
      render: (i) => <Money value={i.balance * i.purchasePrice} />,
      className: 'hidden lg:table-cell',
    },
  ]

  const movementColumns: Column<Movement>[] = [
    {
      key: 'type',
      header: t('common.status'),
      render: (m) => (
        <StatusBadge
          label={t(`inventory.type.${m.movementType}` as never)}
          tone={m.quantity >= 0 ? 'success' : 'danger'}
        />
      ),
    },
    {
      key: 'product',
      header: t('common.product'),
      render: (m) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{m.product.name}</p>
          <p className="truncate text-xs text-muted-foreground" dir="ltr">{m.product.sku}</p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: t('common.quantity'),
      render: (m) => (
        <span className={`tabular font-bold ${m.quantity >= 0 ? 'text-emerald-700' : 'text-destructive'}`} dir="ltr">
          {m.quantity >= 0 ? '+' : ''}{m.quantity}
        </span>
      ),
    },
    {
      key: 'reason',
      header: t('common.reason'),
      render: (m) => <span className="text-xs">{m.reason || m.referenceType || '—'}</span>,
      className: 'hidden sm:table-cell',
    },
    {
      key: 'date',
      header: t('common.date'),
      render: (m) => displayDateTime(m.occurredAt, lang),
      className: 'hidden md:table-cell',
    },
  ]

  return (
    <div className="space-y-5">
      <SectionHeader title={t('inventory.title')} subtitle={t('inventory.ledgerHint')} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard label={t('inventory.lowStock')} value={<span className="tabular">{onlyLow ? (balances.data?.total ?? 0) : lowCount}</span>} hint={t('inventory.lowStockHint')} tone="warning" />
        <KpiCard label={t('inventory.value')} value={<Money value={stockValue} />} hint={t('reports.marginFormula')} tone="info" />
        <KpiCard
          label={t('inventory.balance')}
          value={<span className="tabular">{balances.data?.total ?? 0}</span>}
          tone="primary"
        />
      </div>

      <Tabs defaultValue="balances">
        <TabsList>
          <TabsTrigger value="balances">{t('inventory.balance')}</TabsTrigger>
          <TabsTrigger value="movements">{t('inventory.movements')}</TabsTrigger>
        </TabsList>

        <TabsContent value="balances" className="mt-4">
          <DataTable
            columns={balanceColumns}
            rows={balances.data?.items || []}
            loading={balances.isLoading}
            error={balances.isError}
            onRetry={() => balances.refetch()}
            emptyTitle={t('common.noData')}
            toolbar={
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder={t('common.search')}
                  value={balQ}
                  onChange={(e) => { setBalPage(1); setBalQ(e.target.value) }}
                  className="w-40"
                />
                <Button variant={onlyLow ? 'default' : 'outline'} size="sm" onClick={() => { setOnlyLow((s) => !s); setBalPage(1) }}>
                  {t('inventory.lowStock')}
                </Button>
              </div>
            }
            onRowClick={(i) => {
              if (!can(session?.user, 'inventory.adjust')) return
              setAdjustProduct(i)
              setAdjust({ direction: 'IN', quantity: '1', reason: '' })
              setAdjustOpen(true)
            }}
            rowActions={(i) =>
              can(session?.user, 'inventory.adjust') ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title={t('inventory.adjust')}
                  onClick={() => {
                    setAdjustProduct(i)
                    setAdjust({ direction: 'IN', quantity: '1', reason: '' })
                    setAdjustOpen(true)
                  }}
                >
                  <ArrowUpFromLine className="size-4" />
                </Button>
              ) : null
            }
          />
          <Pager page={balPage} perPage={50} total={balances.data?.total || 0} onPage={setBalPage} />
        </TabsContent>

        <TabsContent value="movements" className="mt-4">
          <DataTable
            columns={movementColumns}
            rows={movements.data?.movements || []}
            loading={movements.isLoading}
            error={movements.isError}
            onRetry={() => movements.refetch()}
            emptyTitle={t('inventory.noMovements')}
            toolbar={
              <Select value={movType} onValueChange={(v) => { setMovType(v); setMovPage(1) }}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('common.all')}</SelectItem>
                  {MOVEMENT_TYPES.map((m) => (
                    <SelectItem key={m} value={m}>
                      {t(`inventory.type.${m}` as never)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
          <Pager page={movPage} perPage={30} total={movements.data?.total || 0} onPage={setMovPage} />
        </TabsContent>
      </Tabs>

      {/* حوار التسوية */}
      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('inventory.adjust')}</DialogTitle>
          </DialogHeader>
          {adjustProduct && (
            <div className="space-y-3">
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm font-medium">
                {adjustProduct.name}
                <span className="ms-2 text-xs text-muted-foreground" dir="ltr">{adjustProduct.sku}</span>
                <span className="ms-2 text-xs text-muted-foreground">
                  {t('inventory.balance')}: <span className="tabular">{adjustProduct.balance}</span>
                </span>
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t('common.actions')}</Label>
                  <Select value={adjust.direction} onValueChange={(v) => setAdjust({ ...adjust, direction: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="IN">{t('inventory.adjustIn')}</SelectItem>
                      <SelectItem value="OUT">{t('inventory.adjustOut')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>{t('common.quantity')}</Label>
                  <Input
                    type="number"
                    min="1"
                    dir="ltr"
                    className="tabular"
                    value={adjust.quantity}
                    onChange={(e) => setAdjust({ ...adjust, quantity: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{t('inventory.reason')} *</Label>
                <Textarea
                  rows={2}
                  value={adjust.reason}
                  onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}
                  placeholder={t('inventory.reasonRequired')}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {adjust.direction === 'IN' ? <ArrowDownToLine className="inline size-4" /> : <ArrowUpFromLine className="inline size-4" />}
                {' '}
                {t('inventory.adjustConfirm', {
                  product: adjustProduct.name,
                  qty: `${adjust.direction === 'IN' ? '+' : '-'}${adjust.quantity || 0}`,
                })}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => {
                if (adjust.reason.trim().length < 3) {
                  toast.error(t('inventory.reasonRequired'))
                  return
                }
                doAdjust.mutate()
              }}
              disabled={doAdjust.isPending}
            >
              {doAdjust.isPending ? t('common.saving') : t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
