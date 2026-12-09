'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, PackagePlus, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money, MoneyInput } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge, type BadgeTone } from '../shared/ui'
import { ProductPicker } from '../shared/product-picker'
import { displayDate } from '@/lib/tz'

type PO = {
  id: string
  orderNumber: string
  status: string
  orderedAt: string
  expectedAt: string | null
  totalAmount: number
  supplier: { id: string; name: string }
  items: {
    id: string
    quantityOrdered: number
    quantityReceived: number
    unitCost: number
    product: { name: string; sku: string }
  }[]
}

const PO_TONES: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  SENT: 'info',
  PARTIALLY_RECEIVED: 'warning',
  RECEIVED: 'success',
  CANCELLED: 'danger',
}

type NewLine = { productId: string; name: string; quantity: number; unitCost: number }

export function PurchasesSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const perPage = 20
  const list = useQuery<{ total: number; orders: PO[] }>({
    queryKey: ['purchase-orders', page],
    queryFn: () => api.get(`/api/purchase-orders?page=${page}&perPage=${perPage}`),
  })

  const suppliers = useQuery<{ suppliers: { id: string; name: string }[] }>({
    queryKey: ['suppliers-lite'],
    queryFn: () => api.get('/api/suppliers'),
  })

  // إنشاء
  const [poOpen, setPoOpen] = useState(false)
  const [supplierId, setSupplierId] = useState('')
  const [expectedAt, setExpectedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<NewLine[]>([])

  // استلام
  const [receiveFor, setReceiveFor] = useState<PO | null>(null)
  const [receiveQty, setReceiveQty] = useState<Record<string, string>>({})

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
    queryClient.invalidateQueries({ queryKey: ['inventory-balances'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const createPO = useMutation({
    mutationFn: () =>
      api.post('/api/purchase-orders', {
        supplierId,
        expectedAt: expectedAt || null,
        notes: notes || null,
        items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitCost: l.unitCost })),
      }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setPoOpen(false)
      setLines([])
      setSupplierId('')
      setExpectedAt('')
      setNotes('')
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const markSent = useMutation({
    mutationFn: (id: string) => api.post(`/api/purchase-orders/${id}/status`, { status: 'SENT' }),
    onSuccess: () => {
      toast.success(t('common.updated'))
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const receive = useMutation({
    mutationFn: () => {
      if (!receiveFor) throw new Error('—')
      const payload = receiveFor.items
        .map((i) => ({ itemId: i.id, quantity: parseInt(receiveQty[i.id] || '0', 10) || 0 }))
        .filter((l) => l.quantity > 0)
      return api.post(`/api/purchase-orders/${receiveFor.id}/receive`, { lines: payload })
    },
    onSuccess: () => {
      toast.success(t('common.saved'))
      setReceiveFor(null)
      setReceiveQty({})
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const columns: Column<PO>[] = [
    {
      key: 'num',
      header: t('orders.orderNumber'),
      render: (o) => (
        <div>
          <p className="font-mono text-xs font-semibold" dir="ltr">{o.orderNumber}</p>
          <p className="text-xs text-muted-foreground">{displayDate(o.orderedAt, lang)}</p>
        </div>
      ),
    },
    { key: 'supplier', header: t('purchases.supplier'), render: (o) => <span className="font-medium">{o.supplier.name}</span> },
    {
      key: 'items',
      header: t('common.product'),
      render: (o) => (
        <span className="line-clamp-2 max-w-40 text-xs text-muted-foreground">
          {o.items.map((i) => `${i.product.name} ×${i.quantityOrdered}`).join('، ')}
        </span>
      ),
      className: 'hidden sm:table-cell',
    },
    { key: 'total', header: t('common.total'), render: (o) => <Money value={o.totalAmount} className="font-bold" /> },
    {
      key: 'status',
      header: t('common.status'),
      render: (o) => <StatusBadge label={t(`purchases.status.${o.status}` as never)} tone={PO_TONES[o.status] || 'neutral'} />,
    },
  ]

  return (
    <div>
      <SectionHeader
        title={t('purchases.title')}
        actions={
          <Button
            onClick={() => {
              setSupplierId(suppliers.data?.suppliers[0]?.id || '')
              setPoOpen(true)
            }}
            disabled={!can(session?.user, 'purchases.create')}
            className="gap-1.5"
          >
            <Plus className="size-4" />
            {t('purchases.new')}
          </Button>
        }
      />

      <DataTable
        columns={columns}
        rows={list.data?.orders || []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('purchases.noPurchases')}
        onRowClick={(o) => {
          if (o.status === 'DRAFT' || o.status === 'SENT' || o.status === 'PARTIALLY_RECEIVED') {
            if (!can(session?.user, 'purchases.receive')) return
            const initial: Record<string, string> = {}
            for (const i of o.items) {
              initial[i.id] = String(i.quantityOrdered - i.quantityReceived)
            }
            setReceiveQty(initial)
            setReceiveFor(o)
          }
        }}
        rowActions={(o) =>
          can(session?.user, 'purchases.create') && o.status === 'DRAFT' ? (
            <Button variant="ghost" size="icon" className="size-8" title={t('purchases.markSent')} onClick={() => markSent.mutate(o.id)}>
              <Send className="size-4" />
            </Button>
          ) : can(session?.user, 'purchases.receive') && ['SENT', 'PARTIALLY_RECEIVED'].includes(o.status) ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              title={t('purchases.receive')}
              onClick={() => {
                const initial: Record<string, string> = {}
                for (const i of o.items) initial[i.id] = String(i.quantityOrdered - i.quantityReceived)
                setReceiveQty(initial)
                setReceiveFor(o)
              }}
            >
              <PackagePlus className="size-4" />
            </Button>
          ) : null
        }
      />
      <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />

      {/* أمر شراء جديد */}
      <Dialog open={poOpen} onOpenChange={setPoOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{t('purchases.new')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t('purchases.supplier')} *</Label>
                <select
                  className="flex h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  <option value="">—</option>
                  {(suppliers.data?.suppliers || []).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('purchases.expectedDate')}</Label>
                <Input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t('purchases.addItem')}</Label>
              <ProductPicker types={[]} onPick={(p) => {
                if (lines.find((l) => l.productId === p.id)) {
                  toast.info(t('common.saved'))
                  return
                }
                setLines((prev) => [...prev, { productId: p.id, name: p.name, quantity: 1, unitCost: p.purchasePrice }])
              }} />
            </div>

            {lines.length === 0 && <p className="text-sm text-muted-foreground">{t('purchases.noItems')}</p>}
            {lines.length > 0 && (
              <div className="space-y-2">
                {lines.map((l, idx) => (
                  <div key={l.productId} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{l.name}</span>
                    <div className="flex items-center gap-1.5">
                      <Label className="text-xs">{t('common.quantity')}</Label>
                      <Input
                        type="number"
                        min="1"
                        dir="ltr"
                        className="h-8 w-20 tabular"
                        value={l.quantity}
                        onChange={(e) => {
                          const next = [...lines]
                          next[idx] = { ...l, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) }
                          setLines(next)
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Label className="text-xs">{t('products.purchasePrice')}</Label>
                      <div className="w-24">
                        <MoneyInput
                          value={l.unitCost}
                          onChange={(v) => {
                            const next = [...lines]
                            next[idx] = { ...l, unitCost: v ?? 0 }
                            setLines(next)
                          }}
                        />
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}>
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
                <p className="text-end text-sm font-bold">
                  {t('common.total')}: <Money value={lines.reduce((acc, l) => acc + l.quantity * l.unitCost, 0)} />
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>{t('common.notes')}</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPoOpen(false)}>{t('common.cancel')}</Button>
            <Button onClick={() => createPO.mutate()} disabled={createPO.isPending || !supplierId || lines.length === 0}>
              {createPO.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* استلام */}
      <Dialog open={!!receiveFor} onOpenChange={(o) => !o && setReceiveFor(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('purchases.receiveTitle')} — {receiveFor?.orderNumber}</DialogTitle>
          </DialogHeader>
          {receiveFor && (
            <div className="space-y-2">
              {receiveFor.items.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{i.product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('purchases.orderedQty')}: <span className="tabular">{i.quantityOrdered}</span>
                      · {t('purchases.receivedQty')}: <span className="tabular">{i.quantityReceived}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min="0"
                      max={i.quantityOrdered - i.quantityReceived}
                      dir="ltr"
                      className="h-8 w-20 tabular"
                      value={receiveQty[i.id] ?? ''}
                      onChange={(e) =>
                        setReceiveQty((prev) => ({
                          ...prev,
                          [i.id]: String(Math.max(0, Math.min(i.quantityOrdered - i.quantityReceived, parseInt(e.target.value, 10) || 0))),
                        }))
                      }
                    />
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">{t('purchases.receiveConfirm')}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveFor(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => receive.mutate()} disabled={receive.isPending}>
              {receive.isPending ? t('common.saving') : t('purchases.receive')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
