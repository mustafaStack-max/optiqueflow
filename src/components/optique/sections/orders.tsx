'use client'

import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Glasses, ChevronRight, ChevronLeft, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money, MoneyInput } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge, ORDER_TONES } from '../shared/ui'
import { ProductPicker } from '../shared/product-picker'
import { displayDate, displayDateTime } from '@/lib/tz'
import { ORDER_STATUSES, ORDER_TRANSITIONS, PAYMENT_METHODS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { diopterToInput } from '@/lib/money'

type OrderItem = {
  id?: string
  itemType: 'FRAME' | 'LENS' | 'SERVICE' | 'ACCESSORY' | 'OTHER'
  productId?: string | null
  descriptionSnapshot: string
  quantity: number
  unitPrice: number
  totalAmount: number
  balanceAtPick?: number | null
}

type OrderRow = {
  id: string
  orderNumber: string
  status: string
  totalAmount: number
  promisedAt: string | null
  createdAt: string
  paid: number
  isLate: boolean
  customer: { id: string; fullName: string; phone: string | null }
  lab: { name: string } | null
  _count: { items: number }
}

type OrderDetail = {
  order: {
    id: string
    orderNumber: string
    status: string
    subtotal: number
    discountAmount: number
    totalAmount: number
    promisedAt: string | null
    notes: string | null
    createdAt: string
    prescriptionSnapshot: string | null
    prescriptionSnapshotParsed?: { prescriptionDate: string; doctorName: string | null; eyes: { eye: string; sph: number | null; cyl: number | null; axis: number | null; addPower: number | null; pd: number | null }[] } | null
    customer: { id: string; fullName: string; phone: string | null }
    lab: { id: string; name: string } | null
    items: (OrderItem & { skuSnapshot: string | null })[]
    statusHistory: { id: string; fromStatus: string | null; toStatus: string; note: string | null; changedAt: string }[]
    payments: { id: string; paymentNumber: string; amount: number; paymentMethod: string; paidAt: string }[]
    sale: { id: string; saleNumber: string } | null
    invoice: { id: string; invoiceNumber: string; status: string } | null
  }
}

const STEPS = ['customer', 'prescription', 'frame', 'lenses', 'lab', 'pricing', 'deposit', 'confirm'] as const
type Step = (typeof STEPS)[number]

export function OrdersSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()

  // القائمة
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('ALL')
  const [q, setQ] = useState('')
  const perPage = 25

  const list = useQuery<{ total: number; orders: OrderRow[] }>({
    queryKey: ['orders', page, status, q],
    queryFn: () =>
      api.get(`/api/orders?page=${page}&perPage=${perPage}${status !== 'ALL' ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
  })

  // المعالج
  const [wizardOpen, setWizardOpen] = useState(false)
  const [step, setStep] = useState<Step>('customer')
  const [customerId, setCustomerId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerPhone, setNewCustomerPhone] = useState('')
  const [prescriptionId, setPrescriptionId] = useState<string | null>(null)
  const [frame, setFrame] = useState<OrderItem | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [labId, setLabId] = useState('')
  const [promisedAt, setPromisedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [discount, setDiscount] = useState<number | null>(null)
  const [deposit, setDeposit] = useState<number | null>(null)
  const [depositMethod, setDepositMethod] = useState<'CASH'>('CASH')

  // التفاصيل
  const [detailId, setDetailId] = useState<string | null>(null)
  const [depositOpen, setDepositOpen] = useState(false)
  const [depositForm, setDepositForm] = useState({ amount: null as number | null, method: 'CASH' as const })
  const [statusChange, setStatusChange] = useState<{ row: OrderRow; to: string } | null>(null)

  const customers = useQuery<{ customers: { id: string; fullName: string; phone: string | null }[] }>({
    queryKey: ['cust-quick', customerSearch],
    queryFn: () => api.get(`/api/customers?q=${encodeURIComponent(customerSearch)}&perPage=8`),
    enabled: wizardOpen && step === 'customer',
  })

  const prescriptions = useQuery<{ prescriptions: { id: string; prescriptionDate: string; doctorName: string | null; eyes: { eye: string; sph: number | null; cyl: number | null }[] }[] }>({
    queryKey: ['rx-of-customer', customerId],
    queryFn: () => api.get(`/api/prescriptions?customerId=${customerId}&perPage=20`),
    enabled: wizardOpen && !!customerId,
  })

  const labs = useQuery<{ labs: { id: string; name: string }[] }>({
    queryKey: ['labs'],
    queryFn: () => api.get('/api/labs'),
    enabled: wizardOpen,
  })

  const detail = useQuery<OrderDetail>({
    queryKey: ['order-detail', detailId],
    queryFn: () => api.get<OrderDetail>(`/api/orders/${detailId}`),
    enabled: !!detailId,
  })

  const resetWizard = () => {
    setStep('customer')
    setCustomerId('')
    setCustomerName('')
    setCustomerSearch('')
    setNewCustomerName('')
    setNewCustomerPhone('')
    setPrescriptionId(null)
    setFrame(null)
    setItems([])
    setLabId('')
    setPromisedAt('')
    setNotes('')
    setDiscount(null)
    setDeposit(null)
  }

  const subtotal = useMemo(
    () => (frame ? frame.totalAmount : 0) + items.reduce((acc, i) => acc + i.totalAmount, 0),
    [frame, items]
  )
  const total = Math.max(0, subtotal - (discount || 0))

  const createOrder = useMutation({
    mutationFn: async () => {
      const allItems = [
        ...(frame ? [frame] : []),
        ...items,
      ].map((i) => ({
        itemType: i.itemType,
        productId: i.productId ?? undefined,
        description: i.descriptionSnapshot,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      }))
      if (!allItems.length) throw new Error(t('orders.noItems'))
      return api.post('/api/orders', {
        customerId,
        prescriptionId: prescriptionId || null,
        labId: labId || null,
        promisedAt: promisedAt || null,
        notes: notes || null,
        discountAmount: discount || 0,
        depositAmount: deposit || 0,
        depositMethod: deposit && deposit > 0 ? depositMethod : undefined,
        items: allItems,
      })
    },
    onSuccess: () => {
      toast.success(t('common.saved'))
      setWizardOpen(false)
      resetWizard()
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'خطأ'),
  })

  const quickCreateCustomer = useMutation({
    mutationFn: () =>
      api.post<{ customer: { id: string; fullName: string }; duplicate?: unknown }>('/api/customers', {
        fullName: newCustomerName.trim(),
        phone: newCustomerPhone.trim() || null,
        forceCreate: true,
      }),
    onSuccess: (res) => {
      if (res?.customer) {
        setCustomerId(res.customer.id)
        setCustomerName(res.customer.fullName)
        toast.success(t('common.saved'))
        setStep('prescription')
      }
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const changeStatus = useMutation({
    mutationFn: (v: { id: string; to: string }) =>
      api.post(`/api/orders/${v.id}/status`, { status: v.to }),
    onSuccess: () => {
      toast.success(t('common.updated'))
      setStatusChange(null)
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['order-detail'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const cancelOrder = useMutation({
    mutationFn: (id: string) => api.post(`/api/orders/${id}/cancel`),
    onSuccess: () => {
      toast.success(t('common.updated'))
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['order-detail'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const convertOrder = useMutation({
    mutationFn: (id: string) => api.post(`/api/orders/${id}/convert`),
    onSuccess: () => {
      toast.success(t('common.saved'))
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['order-detail'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const addDeposit = useMutation({
    mutationFn: (v: { id: string; amount: number; method: string }) =>
      api.post(`/api/orders/${v.id}/deposit`, { amount: v.amount, method: v.method }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setDepositOpen(false)
      queryClient.invalidateQueries({ queryKey: ['order-detail'] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const stepIdx = STEPS.indexOf(step)
  const nextStep = () => setStep(STEPS[Math.min(stepIdx + 1, STEPS.length - 1)])
  const prevStep = () => setStep(STEPS[Math.max(stepIdx - 1, 0)])

  const stepLabel: Record<Step, string> = {
    customer: t('orders.step.customer'),
    prescription: t('orders.step.prescription'),
    frame: t('orders.step.frame'),
    lenses: t('orders.step.lenses'),
    lab: t('orders.step.lab'),
    pricing: t('orders.step.pricing'),
    deposit: t('orders.step.deposit'),
    confirm: t('orders.step.confirm'),
  }

  const columns: Column<OrderRow>[] = [
    {
      key: 'num',
      header: t('orders.orderNumber'),
      render: (o) => (
        <div>
          <p className="font-mono text-xs font-semibold" dir="ltr">{o.orderNumber}</p>
          <p className="text-xs text-muted-foreground">{displayDate(o.createdAt.slice(0, 10), lang)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: t('common.customer'),
      render: (o) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{o.customer.fullName}</p>
          {o.promisedAt && (
            <p className={`text-xs ${o.isLate ? 'font-bold text-destructive' : 'text-muted-foreground'}`}>
              {t('orders.promisedAt')}: {displayDate(o.promisedAt, lang)}
              {o.isLate ? ` — ${t('orders.late')}` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (o) => (
        <StatusBadge label={t(`orders.status.${o.status}` as never)} tone={ORDER_TONES[o.status] || 'neutral'} />
      ),
    },
    {
      key: 'total',
      header: t('common.total'),
      render: (o) => (
        <div className="text-start">
          <Money value={o.totalAmount} className="font-bold" />
          <p className="text-xs text-muted-foreground">
            {t('orders.paid' as never) || ''}{o.paid > 0 ? <Money value={o.paid} /> : '—'}
          </p>
        </div>
      ),
      className: 'hidden sm:table-cell',
    },
  ]

  const activeFilters = ORDER_STATUSES.filter((s) => s !== 'DRAFT')

  return (
    <div>
      <SectionHeader
        title={t('orders.title')}
        actions={
          <Button onClick={() => { resetWizard(); setWizardOpen(true) }} disabled={!can(session?.user, 'orders.create')} className="gap-1.5">
            <Plus className="size-4" />
            {t('orders.new')}
          </Button>
        }
      />

      <DataTable
        columns={columns}
        rows={list.data?.orders || []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('orders.noOrders')}
        searchable
        searchPlaceholder={t('common.search')}
        toolbar={
          <div className="flex flex-wrap items-center gap-1">
            <Button variant={status === 'ALL' ? 'default' : 'outline'} size="sm" onClick={() => { setStatus('ALL'); setPage(1) }}>
              {t('common.all')}
            </Button>
            {activeFilters.map((s) => (
              <Button key={s} variant={status === s ? 'default' : 'outline'} size="sm" onClick={() => { setStatus(s); setPage(1) }}>
                {t(`orders.status.${s}` as never)}
              </Button>
            ))}
          </div>
        }
        onRowClick={(o) => setDetailId(o.id)}
      />
      <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />

      {/* ===== معالج الطلب ===== */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="max-h-[94vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Glasses className="size-5" />
              {t('orders.wizardTitle')}
            </DialogTitle>
          </DialogHeader>

          {/* مؤشر الخطوات */}
          <div className="flex flex-wrap gap-1">
            {STEPS.map((s, i) => (
              <button
                key={s}
                onClick={() => i <= stepIdx && setStep(s)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium',
                  i === stepIdx
                    ? 'bg-primary text-primary-foreground'
                    : i < stepIdx
                      ? 'bg-primary/10 text-primary'
                      : 'bg-muted text-muted-foreground'
                )}
              >
                {i + 1}. {stepLabel[s]}
              </button>
            ))}
          </div>

          {/* الخطوة 1: العميل */}
          {step === 'customer' && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{t('orders.selectCustomer')}</p>
              <Input
                placeholder={t('customers.searchPlaceholder')}
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
              />
              <div className="max-h-48 overflow-y-auto rounded-lg border scrollbar-thin">
                {(customers.data?.customers || []).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setCustomerId(c.id)
                      setCustomerName(c.fullName)
                      setStep('prescription')
                    }}
                    className="flex w-full items-center justify-between border-b px-3 py-2 text-start text-sm hover:bg-accent last:border-0"
                  >
                    <span className="font-medium">{c.fullName}</span>
                    <span className="text-xs text-muted-foreground" dir="ltr">{c.phone || ''}</span>
                  </button>
                ))}
              </div>
              <div className="rounded-lg border p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('dashboard.newCustomer')}</p>
                <div className="flex flex-wrap gap-2">
                  <Input placeholder={t('customers.fullName')} value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} className="min-w-32 flex-1" />
                  <Input placeholder={t('common.phone')} dir="ltr" value={newCustomerPhone} onChange={(e) => setNewCustomerPhone(e.target.value)} className="w-36" />
                  <Button
                    size="sm"
                    disabled={!can(session?.user, 'customers.create') || newCustomerName.trim().length < 2 || quickCreateCustomer.isPending}
                    onClick={() => quickCreateCustomer.mutate()}
                  >
                    {t('common.add')}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* الخطوة 2: الوصفة */}
          {step === 'prescription' && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{t('orders.selectPrescription')}</p>
              <p className="text-xs text-muted-foreground">{t('orders.selectPrescriptionHint')}</p>
              <div className="max-h-52 space-y-2 overflow-y-auto scrollbar-thin">
                {(prescriptions.data?.prescriptions || []).length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('customers.noPrescriptions')}</p>
                )}
                {(prescriptions.data?.prescriptions || []).map((p) => {
                  const r = p.eyes.find((e) => e.eye === 'RIGHT')
                  return (
                    <button
                      key={p.id}
                      onClick={() => { setPrescriptionId(p.id); nextStep() }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-start hover:bg-accent',
                        prescriptionId === p.id && 'border-primary bg-primary/5'
                      )}
                    >
                      <div>
                        <p className="text-sm font-semibold">{displayDate(p.prescriptionDate, lang)}</p>
                        <p className="text-xs text-muted-foreground">{p.doctorName || '—'}</p>
                      </div>
                      <span className="tabular text-xs text-muted-foreground" dir="ltr">
                        {r?.sph !== null && r?.sph !== undefined ? diopterToInput(r.sph) : '—'}
                      </span>
                    </button>
                  )
                })}
              </div>
              <Button variant="outline" onClick={() => { setPrescriptionId(null); nextStep() }}>
                {t('orders.noPrescription')}
              </Button>
            </div>
          )}

          {/* الخطوة 3: الإطار */}
          {step === 'frame' && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{t('orders.selectFrame')}</p>
              <ProductPicker
                types={['FRAME', 'SUNGLASSES']}
                onPick={(p) => {
                  if (p.trackStock && p.balance !== null && p.balance < 1) {
                    toast.warning(t('orders.frameLowStock', { count: p.balance }))
                  }
                  setFrame({
                    itemType: 'FRAME',
                    productId: p.id,
                    descriptionSnapshot: p.name,
                    quantity: 1,
                    unitPrice: p.sellingPrice,
                    totalAmount: p.sellingPrice,
                    balanceAtPick: p.balance,
                  })
                  toast.info(t('orders.frameReserved'))
                  nextStep()
                }}
              />
              {frame && (
                <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                  <span>{frame.descriptionSnapshot}</span>
                  <Money value={frame.unitPrice} className="font-bold" />
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setFrame(null); nextStep() }}>{t('orders.noFrame')}</Button>
              </div>
            </div>
          )}

          {/* الخطوة 4: العدسات والخدمات */}
          {step === 'lenses' && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{t('orders.step.lenses')}</p>
              <ProductPicker
                types={['LENS', 'CONTACT_LENS', 'SERVICE', 'ACCESSORY']}
                placeholder={t('purchases.selectProduct')}
                onPick={(p) => {
                  setItems((prev) => [
                    ...prev,
                    {
                      itemType: p.productType === 'LENS' || p.productType === 'CONTACT_LENS'
                        ? 'LENS'
                        : p.productType === 'SERVICE' ? 'SERVICE' : 'ACCESSORY',
                      productId: p.id,
                      descriptionSnapshot: p.name,
                      quantity: p.productType === 'SERVICE' ? 1 : 2,
                      unitPrice: p.sellingPrice,
                      totalAmount: p.sellingPrice * (p.productType === 'SERVICE' ? 1 : 2),
                    },
                  ])
                }}
              />
              {items.length > 0 && (
                <div className="space-y-1.5">
                  {items.map((it, idx) => (
                    <div key={idx} className="flex items-center gap-2 rounded-lg border px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{it.descriptionSnapshot}</p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{t('common.quantity')}:</span>
                          <Input
                            type="number"
                            min="1"
                            dir="ltr"
                            className="h-6 w-16 tabular"
                            value={it.quantity}
                            onChange={(e) => {
                              const qty = Math.max(1, parseInt(e.target.value, 10) || 1)
                              const next = [...items]
                              next[idx] = { ...it, quantity: qty, totalAmount: it.unitPrice * qty }
                              setItems(next)
                            }}
                          />
                        </div>
                      </div>
                      <Money value={it.unitPrice * it.quantity} className="font-bold" />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        onClick={() => setItems(items.filter((_, x) => x !== idx))}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* الخطوة 5: المختبر والموعد */}
          {step === 'lab' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>{t('orders.lab')}</Label>
                <select
                  className="flex h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={labId}
                  onChange={(e) => setLabId(e.target.value)}
                >
                  <option value="">—</option>
                  {(labs.data?.labs || []).map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('orders.promisedAt')}</Label>
                <Input type="date" value={promisedAt} onChange={(e) => setPromisedAt(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('common.notes')}</Label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          )}

          {/* الخطوة 6: السعر والخصم */}
          {step === 'pricing' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>{t('pos.discount')}</Label>
                <MoneyInput value={discount} onChange={setDiscount} />
              </div>
              <div className="rounded-lg border bg-muted/40 p-4 text-sm">
                <div className="flex justify-between"><span>{t('pos.subtotal')}</span><Money value={subtotal} /></div>
                <div className="mt-1 flex justify-between"><span>{t('pos.discount')}</span><Money value={-(discount || 0)} /></div>
                <div className="mt-2 flex justify-between border-t pt-2 text-base font-bold"><span>{t('common.total')}</span><Money value={total} /></div>
              </div>
            </div>
          )}

          {/* الخطوة 7: العربون */}
          {step === 'deposit' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>{t('orders.depositAmount')}</Label>
                <MoneyInput value={deposit} onChange={setDeposit} placeholder="0.00" />
                <p className="text-xs text-muted-foreground">{t('orders.depositHint')}</p>
              </div>
              <div className="space-y-1.5">
                <Label>{t('orders.depositMethod')}</Label>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_METHODS.map((m) => (
                    <Button
                      key={m}
                      variant={depositMethod === m ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setDepositMethod(m as 'CASH')}
                    >
                      {t(`pos.method.${m}` as never)}
                    </Button>
                  ))}
                </div>
              </div>
              {(deposit || 0) > 0 && (
                <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
                  {depositMethod === 'CASH' ? t('cash.expensePaidCash') : ''}
                </p>
              )}
            </div>
          )}

          {/* الخطوة 8: التأكيد */}
          {step === 'confirm' && (
            <div className="space-y-2 text-sm">
              <p className="font-medium">{t('orders.summary')}</p>
              <div className="rounded-lg border p-3">
                <p><span className="text-muted-foreground">{t('common.customer')}: </span>{customerName}</p>
                <p><span className="text-muted-foreground">{t('orders.promisedAt')}: </span>{promisedAt ? displayDate(promisedAt, lang) : '—'}</p>
                {frame && <p><span className="text-muted-foreground">{t('orders.step.frame')}: </span>{frame.descriptionSnapshot}</p>}
                {items.map((i, x) => (
                  <p key={x}><span className="text-muted-foreground">· </span>{i.descriptionSnapshot} ×{i.quantity}</p>
                ))}
                <div className="mt-2 border-t pt-2">
                  <div className="flex justify-between"><span>{t('pos.subtotal')}</span><Money value={subtotal} /></div>
                  <div className="flex justify-between"><span>{t('pos.discount')}</span><Money value={-(discount || 0)} /></div>
                  <div className="flex justify-between font-bold"><span>{t('common.total')}</span><Money value={total} /></div>
                  <div className="mt-1 flex justify-between"><span>{t('orders.depositAmount')}</span><Money value={deposit || 0} /></div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            {stepIdx > 0 && (
              <Button variant="outline" onClick={prevStep} className="gap-1">
                <ChevronRight className="size-4 rtl:rotate-180" />
                {t('common.back')}
              </Button>
            )}
            {stepIdx < STEPS.length - 1 ? (
              <Button
                onClick={nextStep}
                disabled={
                  (step === 'customer' && !customerId) ||
                  (step === 'confirm' && false)
                }
                className="gap-1"
              >
                {t('common.next')}
                <ChevronLeft className="size-4 rtl:rotate-180" />
              </Button>
            ) : (
              <Button onClick={() => createOrder.mutate()} disabled={createOrder.isPending || !customerId || (!frame && items.length === 0)}>
                {createOrder.isPending ? t('common.saving') : t('common.confirm')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== بطاقة تفاصيل الطلب ===== */}
      <Sheet open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        <SheetContent side="start" className="w-full overflow-y-auto p-0 sm:max-w-xl">
          {detail.data ? (
            <>
              <SheetHeader className="border-b bg-muted/40 px-5 py-4">
                <SheetTitle className="text-start">
                  <span className="font-mono text-base" dir="ltr">{detail.data.order.orderNumber}</span>
                  <span className="ms-2 font-semibold">{detail.data.order.customer.fullName}</span>
                </SheetTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={t(`orders.status.${detail.data.order.status}` as never)}
                    tone={ORDER_TONES[detail.data.order.status] || 'neutral'}
                  />
                  {detail.data.order.promisedAt && (
                    <span className="text-xs text-muted-foreground">
                      {t('orders.promisedAt')}: {displayDate(detail.data.order.promisedAt, lang)}
                    </span>
                  )}
                </div>
              </SheetHeader>
              <div className="space-y-4 p-5">
                {/* الإجراءات */}
                <div className="flex flex-wrap gap-2">
                  {can(session?.user, 'orders.update') &&
                    !['DELIVERED', 'CANCELLED'].includes(detail.data.order.status) &&
                    (ORDER_TRANSITIONS[detail.data.order.status] || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(ORDER_TRANSITIONS[detail.data.order.status] || []).map((s) => (
                          <Button
                            key={s}
                            size="sm"
                            variant={s === 'CANCELLED' ? 'destructive' : 'default'}
                            onClick={() => {
                              const row = { id: detail.data!.order.id, to: s } as { id: string; to: string } & Record<string, unknown>
                              setStatusChange({ row: row as OrderRow, to: s })
                            }}
                          >
                            {s === 'CANCELLED' ? t('orders.cancelOrder') : t(`orders.status.${s}` as never)}
                          </Button>
                        ))}
                      </div>
                    )}
                  {can(session?.user, 'payments.create') &&
                    !['DELIVERED', 'CANCELLED'].includes(detail.data.order.status) &&
                    !detail.data.order.invoice && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDepositForm({ amount: null, method: 'CASH' })
                          setDepositOpen(true)
                        }}
                      >
                        {t('orders.addDeposit')}
                      </Button>
                    )}
                  {can(session?.user, 'sales.create') &&
                    !detail.data.order.sale &&
                    !['CANCELLED', 'DELIVERED'].includes(detail.data.order.status) && (
                      <Button
                        size="sm"
                        onClick={() => convertOrder.mutate(detail.data!.order.id)}
                        disabled={convertOrder.isPending}
                        title={t('orders.convertHint')}
                      >
                        {t('orders.convertToSale')}
                      </Button>
                    )}
                  {can(session?.user, 'orders.update') &&
                    !['CANCELLED', 'DELIVERED'].includes(detail.data.order.status) &&
                    detail.data.order.status !== 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => cancelOrder.mutate(detail.data!.order.id)}
                      >
                        {t('orders.cancelOrder')}
                      </Button>
                    )}
                </div>

                {detail.data.order.invoice && (
                  <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">
                    {t('invoices.title')}: <span className="font-mono" dir="ltr">{detail.data.order.invoice.invoiceNumber}</span>
                    {detail.data.order.sale && <> · {t('pos.saleNumber')}: <span className="font-mono" dir="ltr">{detail.data.order.sale.saleNumber}</span></>}
                  </p>
                )}

                {/* البنود */}
                <div>
                  <p className="mb-1.5 text-sm font-bold">{t('orders.summary')}</p>
                  <div className="space-y-1.5">
                    {detail.data.order.items.map((i) => (
                      <div key={i.id} className="flex justify-between text-sm">
                        <span className="min-w-0 truncate">
                          {i.descriptionSnapshot} <span className="text-muted-foreground">×{i.quantity}</span>
                        </span>
                        <Money value={i.totalAmount} className="font-medium" />
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 space-y-1 border-t pt-2 text-sm">
                    <div className="flex justify-between"><span>{t('pos.subtotal')}</span><Money value={detail.data.order.subtotal} /></div>
                    <div className="flex justify-between"><span>{t('pos.discount')}</span><Money value={-detail.data.order.discountAmount} /></div>
                    <div className="flex justify-between text-base font-bold"><span>{t('common.total')}</span><Money value={detail.data.order.totalAmount} /></div>
                  </div>
                </div>

                {/* لقطة الوصفة */}
                {detail.data.order.prescriptionSnapshot && (
                  <div>
                    <p className="mb-1.5 text-sm font-bold">{t('orders.prescriptionSnapshot')}</p>
                    {(() => {
                      try {
                        const snap = JSON.parse(detail.data.order.prescriptionSnapshot)
                        return (
                          <table className="w-full text-center text-xs">
                            <thead className="text-muted-foreground">
                              <tr><th /><th>SPH</th><th>CYL</th><th>AXIS</th><th>ADD</th><th>PD</th></tr>
                            </thead>
                            <tbody className="tabular">
                              {(['RIGHT', 'LEFT'] as const).map((side) => {
                                const e = snap.eyes?.find((x: { eye: string }) => x.eye === side)
                                return (
                                  <tr key={side} className="border-t">
                                    <td className="py-1">{side === 'RIGHT' ? t('prescriptions.rightEye') : t('prescriptions.leftEye')}</td>
                                    <td>{e?.sph !== null && e?.sph !== undefined ? diopterToInput(e.sph) : '—'}</td>
                                    <td>{e?.cyl !== null && e?.cyl !== undefined ? diopterToInput(e.cyl) : '—'}</td>
                                    <td>{e?.axis ?? '—'}</td>
                                    <td>{e?.addPower !== null && e?.addPower !== undefined ? diopterToInput(e.addPower) : '—'}</td>
                                    <td>{e?.pd !== null && e?.pd !== undefined ? (e.pd / 10).toFixed(1) : '—'}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        )
                      } catch {
                        return null
                      }
                    })()}
                  </div>
                )}

                {/* الدفعات */}
                <div>
                  <p className="mb-1.5 text-sm font-bold">{t('customers.payments')}</p>
                  {detail.data.order.payments.length === 0 && (
                    <p className="text-sm text-muted-foreground">{t('customers.noPayments')}</p>
                  )}
                  {detail.data.order.payments.map((p) => (
                    <div key={p.id} className="flex justify-between text-sm">
                      <span className="font-mono text-xs" dir="ltr">{p.paymentNumber} · {t(`pos.method.${p.paymentMethod}` as never)}</span>
                      <Money value={p.amount} className="font-medium" />
                    </div>
                  ))}
                </div>

                {/* سجل الحالة */}
                <div>
                  <p className="mb-1.5 text-sm font-bold">{t('orders.statusHistory')}</p>
                  <ol className="space-y-1.5 border-s-2 ps-3">
                    {detail.data.order.statusHistory.map((h) => (
                      <li key={h.id} className="relative text-sm">
                        <span className="absolute -start-[19px] top-1.5 size-2.5 rounded-full bg-primary" />
                        <span className="font-medium">{t(`orders.status.${h.toStatus}` as never)}</span>
                        <span className="text-xs text-muted-foreground"> — {displayDateTime(h.changedAt, lang)}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {detail.data.order.notes && (
                  <p className="rounded-lg bg-muted/50 p-3 text-sm">{detail.data.order.notes}</p>
                )}
              </div>
            </>
          ) : (
            <div className="p-6 text-sm text-muted-foreground">{t('common.loading')}</div>
          )}
        </SheetContent>
      </Sheet>

      {/* تسجيل دفعة على الطلب */}
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('orders.addDeposit')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('common.amount')}</Label>
              <MoneyInput value={depositForm.amount} onChange={(v) => setDepositForm({ ...depositForm, amount: v })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('orders.depositMethod')}</Label>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <Button
                    key={m}
                    size="sm"
                    variant={depositForm.method === m ? 'default' : 'outline'}
                    onClick={() => setDepositForm({ ...depositForm, method: m as 'CASH' })}
                  >
                    {t(`pos.method.${m}` as never)}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDepositOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => {
                if (!detailId || !depositForm.amount || depositForm.amount <= 0) return
                addDeposit.mutate({ id: detailId, amount: depositForm.amount, method: depositForm.method })
              }}
              disabled={addDeposit.isPending}
            >
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* تأكيد تغيير الحالة */}
      <Dialog open={!!statusChange} onOpenChange={(o) => !o && setStatusChange(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('orders.changeStatus')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            {t('common.confirm')}: <b>{statusChange ? t(`orders.status.${statusChange.to}` as never) : ''}</b>
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusChange(null)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => statusChange && changeStatus.mutate({ id: detailId || '', to: statusChange.to })}
              disabled={changeStatus.isPending}
            >
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
