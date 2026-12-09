'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Banknote, Printer, Undo2, FileMinus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Money, MoneyInput } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge, type BadgeTone } from '../shared/ui'
import { printReceipt } from '../shared/print'
import { displayDate, displayDateTime } from '@/lib/tz'
import { PAYMENT_METHODS } from '@/lib/constants'

type InvoiceRow = {
  id: string
  invoiceNumber: string
  status: string
  isCreditNote: boolean
  issueDate: string | null
  totalAmount: number
  paid: number
  remaining: number
  createdAt: string
  customer: { id: string; fullName: string } | null
}

type InvoiceDetail = {
  invoice: {
    id: string
    invoiceNumber: string
    status: string
    isCreditNote: boolean
    issueDate: string | null
    subtotal: number
    discountAmount: number
    taxAmount: number
    totalAmount: number
    customer: { id: string; fullName: string; phone: string | null } | null
    sale: { items: { descriptionSnapshot: string; quantity: number; unitPrice: number; lineTotal: number }[] } | null
    allocations: { payment: { id: string; paymentNumber: string; amount: number; paymentMethod: string; paidAt: string; status: string }[] }[]
  }
  paid: number
  remaining: number
  store: { name: string; phone: string | null; address: string | null } | null
}

const INV_TONES: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  ISSUED: 'info',
  VOIDED: 'danger',
  CREDITED: 'warning',
}

export function InvoicesSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('ALL')
  const [q, setQ] = useState('')
  const perPage = 25

  const list = useQuery<{ total: number; invoices: InvoiceRow[] }>({
    queryKey: ['invoices', page, status, q],
    queryFn: () => api.get(`/api/invoices?page=${page}&perPage=${perPage}${status !== 'ALL' ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
  })

  const [payFor, setPayFor] = useState<InvoiceRow | null>(null)
  const [payAmount, setPayAmount] = useState<number | null>(null)
  const [payMethod, setPayMethod] = useState<'CASH'>('CASH')
  const [reverseId, setReverseId] = useState<string | null>(null)
  const [reverseReason, setReverseReason] = useState('')
  const [cnFor, setCnFor] = useState<InvoiceRow | null>(null)
  const [cnReason, setCnReason] = useState('')
  const [cnRestock, setCnRestock] = useState(true)
  const [detailId, setDetailId] = useState<string | null>(null)

  const detail = useQuery<InvoiceDetail>({
    queryKey: ['invoice-detail', detailId],
    queryFn: () => api.get<InvoiceDetail>(`/api/invoices/${detailId}`),
    enabled: !!detailId,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['invoices'] })
    queryClient.invalidateQueries({ queryKey: ['invoice-detail'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const addPayment = useMutation({
    mutationFn: () => api.post(`/api/invoices/${payFor!.id}/payment`, { amount: payAmount, method: payMethod }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setPayFor(null)
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const reversePayment = useMutation({
    mutationFn: () => api.post(`/api/payments/${reverseId}/reverse`, { reason: reverseReason }),
    onSuccess: () => {
      toast.success(t('common.updated'))
      setReverseId(null)
      setReverseReason('')
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const creditNote = useMutation({
    mutationFn: () => api.post(`/api/invoices/${cnFor!.id}/credit-note`, { reason: cnReason, restock: cnRestock }),
    onSuccess: () => {
      toast.success(t('invoices.creditNoteIssued'))
      setCnFor(null)
      setCnReason('')
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const columns: Column<InvoiceRow>[] = [
    {
      key: 'num',
      header: t('invoices.invoiceNumber'),
      render: (i) => (
        <div>
          <p className="font-mono text-xs font-semibold" dir="ltr">{i.invoiceNumber}</p>
          <p className="text-xs text-muted-foreground">{displayDate(i.issueDate, lang)}</p>
          {i.isCreditNote && <StatusBadge label={t('invoices.creditNote')} tone="warning" className="mt-0.5" />}
        </div>
      ),
    },
    {
      key: 'customer',
      header: t('common.customer'),
      render: (i) => <span className="font-medium">{i.customer?.fullName || t('pos.walkIn')}</span>,
    },
    {
      key: 'total',
      header: t('common.total'),
      render: (i) => <Money value={i.totalAmount} className="font-bold" />,
    },
    {
      key: 'paid',
      header: t('invoices.paid'),
      render: (i) => (
        <div className="text-start">
          <Money value={i.paid} />
          {i.remaining > 0 && i.status === 'ISSUED' && (
            <p className="text-xs text-amber-700">
              {t('invoices.remainingAmount')}: <Money value={i.remaining} />
            </p>
          )}
        </div>
      ),
      className: 'hidden sm:table-cell',
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (i) => {
        const tone = i.isCreditNote ? 'warning' : INV_TONES[i.status] || 'neutral'
        const label =
          i.status === 'ISSUED'
            ? i.paid >= i.totalAmount
              ? t('invoices.paid')
              : i.paid > 0 ? t('invoices.partiallyPaid') : t('invoices.unpaid')
            : t(`invoices.status.${i.status}` as never)
        return <StatusBadge label={label} tone={i.status === 'ISSUED' ? (i.paid >= i.totalAmount ? 'success' : i.paid > 0 ? 'warning' : 'info') : tone} />
      },
    },
  ]

  const openPay = (inv: InvoiceRow) => {
    setPayFor(inv)
    setPayAmount(inv.remaining)
    setPayMethod('CASH')
  }

  const printDetail = () => {
    const d = detail.data
    if (!d) return
    printReceipt({
      storeName: d.store?.name || 'OptiqueFlow',
      storePhone: d.store?.phone,
      storeAddress: d.store?.address,
      docType: 'INVOICE',
      docNumber: d.invoice.invoiceNumber,
      dateLabel: displayDate(d.invoice.issueDate, lang),
      customerName: d.invoice.customer?.fullName || t('pos.walkIn'),
      lines: (d.invoice.sale?.items || []).map((i) => ({ name: i.descriptionSnapshot, qty: i.quantity, price: i.unitPrice, total: i.lineTotal })),
      subtotal: d.invoice.subtotal,
      discount: d.invoice.discountAmount,
      tax: d.invoice.taxAmount,
      total: d.invoice.totalAmount,
      paid: d.paid,
      remaining: d.remaining,
      locale: lang,
    })
  }

  return (
    <div>
      <SectionHeader title={t('invoices.title')} />

      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">{t('invoices.invoices')}</TabsTrigger>
          <TabsTrigger value="payments">{t('invoices.payments')}</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices" className="mt-4">
          <DataTable
            columns={columns}
            rows={list.data?.invoices || []}
            loading={list.isLoading}
            error={list.isError}
            onRetry={() => list.refetch()}
            emptyTitle={t('invoices.noInvoices')}
            searchable
            searchPlaceholder={t('common.search')}
            toolbar={
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder={t('common.search')}
                  value={q}
                  onChange={(e) => { setPage(1); setQ(e.target.value) }}
                  className="w-40"
                />
                <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1) }}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">{t('common.all')}</SelectItem>
                    <SelectItem value="ISSUED">{t('invoices.status.ISSUED')}</SelectItem>
                    <SelectItem value="CREDITED">{t('invoices.status.CREDITED')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
            onRowClick={(i) => setDetailId(i.id)}
            rowActions={(i) => (
              <div className="flex justify-end gap-1">
                {can(session?.user, 'payments.create') && i.status === 'ISSUED' && !i.isCreditNote && i.remaining > 0 && (
                  <Button variant="ghost" size="icon" className="size-8" title={t('invoices.addPayment')} onClick={() => openPay(i)}>
                    <Banknote className="size-4" />
                  </Button>
                )}
                {can(session?.user, 'invoices.credit_note') && i.status === 'ISSUED' && !i.isCreditNote && (
                  <Button variant="ghost" size="icon" className="size-8" title={t('invoices.creditNote')} onClick={() => setCnFor(i)}>
                    <FileMinus className="size-4" />
                  </Button>
                )}
              </div>
            )}
          />
          <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <PaymentsTab onReverse={(id) => { setReverseId(id); setReverseReason('') }} />
        </TabsContent>
      </Tabs>

      {/* دفعة على فاتورة */}
      <Dialog open={!!payFor} onOpenChange={(o) => !o && setPayFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('invoices.addPayment')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm">
              <span>{payFor?.invoiceNumber}</span>
              <span>
                {t('invoices.remainingAmount')}: <Money value={payFor?.remaining} className="font-bold" />
              </span>
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.amount')}</Label>
              <MoneyInput value={payAmount} onChange={setPayAmount} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('pos.selectPayment')}</Label>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <Button key={m} size="sm" variant={payMethod === m ? 'default' : 'outline'} onClick={() => setPayMethod(m as 'CASH')}>
                    {t(`pos.method.${m}` as never)}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => addPayment.mutate()} disabled={addPayment.isPending || !payAmount || payAmount <= 0}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* عكس دفعة */}
      <Dialog open={!!reverseId} onOpenChange={(o) => !o && setReverseId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('invoices.reversePayment')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t('invoices.reverseConfirm')}</p>
            <div className="space-y-1.5">
              <Label>{t('common.reason')}</Label>
              <Input value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder={t('inventory.reasonRequired')} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReverseId(null)}>{t('common.cancel')}</Button>
            <Button variant="destructive" onClick={() => reversePayment.mutate()} disabled={reverseReason.trim().length < 3}>
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* إشعار دائن */}
      <Dialog open={!!cnFor} onOpenChange={(o) => !o && setCnFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('invoices.creditNote')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm">
              {t('invoices.creditNoteConfirm', { amount: '' })} <Money value={cnFor?.totalAmount} className="font-bold" />
            </p>
            <div className="space-y-1.5">
              <Label>{t('common.reason')}</Label>
              <Input value={cnReason} onChange={(e) => setCnReason(e.target.value)} placeholder={t('inventory.reasonRequired')} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={cnRestock} onCheckedChange={(v) => setCnRestock(!!v)} />
              {t('inventory.adjustIn')} — {t('inventory.movements')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCnFor(null)}>{t('common.cancel')}</Button>
            <Button variant="destructive" onClick={() => creditNote.mutate()} disabled={cnReason.trim().length < 3 || creditNote.isPending}>
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* تفاصيل الفاتورة */}
      <Dialog open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 text-start">
              <span className="font-mono" dir="ltr">{detail.data?.invoice.invoiceNumber}</span>
              {detail.data && (
                <StatusBadge
                  label={detail.data.invoice.isCreditNote ? t('invoices.creditNote') : t(`invoices.status.${detail.data.invoice.status}` as never)}
                  tone={detail.data.invoice.isCreditNote ? 'warning' : INV_TONES[detail.data.invoice.status] || 'neutral'}
                />
              )}
            </DialogTitle>
          </DialogHeader>
          {detail.data ? (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('common.customer')}</span>
                <span className="font-medium">{detail.data.invoice.customer?.fullName || t('pos.walkIn')}</span>
              </div>
              {(detail.data.invoice.sale?.items || []).map((i, x) => (
                <div key={x} className="flex justify-between">
                  <span className="min-w-0 truncate">{i.descriptionSnapshot} ×{i.quantity}</span>
                  <Money value={i.lineTotal} />
                </div>
              ))}
              <div className="space-y-1 border-t pt-2">
                <div className="flex justify-between"><span>{t('pos.subtotal')}</span><Money value={detail.data.invoice.subtotal} /></div>
                {detail.data.invoice.discountAmount > 0 && (
                  <div className="flex justify-between"><span>{t('pos.discount')}</span><Money value={-detail.data.invoice.discountAmount} /></div>
                )}
                {detail.data.invoice.taxAmount > 0 && (
                  <div className="flex justify-between"><span>{t('pos.tax')}</span><Money value={detail.data.invoice.taxAmount} /></div>
                )}
                <div className="flex justify-between font-bold"><span>{t('common.total')}</span><Money value={detail.data.invoice.totalAmount} /></div>
                <div className="flex justify-between"><span>{t('invoices.paid')}</span><Money value={detail.data.paid} /></div>
                <div className="flex justify-between"><span>{t('invoices.remainingAmount')}</span><Money value={detail.data.remaining} /></div>
              </div>
              {detail.data.invoice.allocations.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold">{t('invoices.payments')}</p>
                  {detail.data.invoice.allocations.map((a) => (
                    <div key={a.payment.id} className="flex items-center justify-between">
                      <span className="font-mono text-xs" dir="ltr">
                        {a.payment.paymentNumber} · {t(`pos.method.${a.payment.paymentMethod}` as never)} · {displayDateTime(a.payment.paidAt, lang)}
                      </span>
                      <span className="flex items-center gap-2">
                        <Money value={a.payment.amount} className="font-medium" />
                        {can(session?.user, 'payments.reverse') && a.payment.status === 'COMPLETED' && a.payment.amount > 0 && (
                          <Button variant="ghost" size="icon" className="size-7 text-destructive" title={t('invoices.reversePayment')} onClick={() => { setReverseId(a.payment.id); setReverseReason('') }}>
                            <Undo2 className="size-3.5" />
                          </Button>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailId(null)}>{t('common.close')}</Button>
            <Button onClick={printDetail} className="gap-1.5">
              <Printer className="size-4" />
              {t('common.print')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PaymentsTab({ onReverse }: { onReverse: (paymentId: string) => void }) {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const [page, setPage] = useState(1)
  const perPage = 25

  const list = useQuery<{
    total: number
    payments: {
      id: string
      paymentNumber: string
      paymentMethod: string
      amount: number
      status: string
      paidAt: string
      reference: string | null
      customer: { fullName: string } | null
    }[]
  }>({
    queryKey: ['payments', page],
    queryFn: () => api.get(`/api/payments?page=${page}&perPage=${perPage}`),
  })

  if (!list.data && list.isLoading) return <p className="p-4 text-sm text-muted-foreground">{t('common.loading')}</p>

  const columns: Column<{ id: string; paymentNumber: string; paymentMethod: string; amount: number; status: string; paidAt: string; customer: { fullName: string } | null }>[] = [
    { key: 'num', header: t('invoices.paymentNumber'), render: (p) => <span className="font-mono text-xs font-semibold" dir="ltr">{p.paymentNumber}</span> },
    { key: 'customer', header: t('common.customer'), render: (p) => p.customer?.fullName || t('pos.walkIn') },
    { key: 'method', header: t('pos.selectPayment'), render: (p) => <StatusBadge label={t(`pos.method.${p.paymentMethod}` as never)} tone="info" /> },
    { key: 'amount', header: t('common.amount'), render: (p) => <Money value={p.amount} className={p.amount < 0 ? 'font-bold text-destructive' : 'font-bold'} /> },
    { key: 'date', header: t('common.date'), render: (p) => displayDateTime(p.paidAt, lang), className: 'hidden sm:table-cell' },
    { key: 'status', header: t('common.status'), render: (p) => <StatusBadge label={p.status === 'REVERSED' ? t('invoices.reversed') : t('sync.healthy')} tone={p.status === 'REVERSED' ? 'danger' : 'success'} />, className: 'hidden md:table-cell' },
  ]

  return (
    <>
      <DataTable
        columns={columns}
        rows={(list.data?.payments || []) as never}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('invoices.noPayments')}
        rowActions={(p) =>
          can(session?.user, 'payments.reverse') && p.status === 'COMPLETED' && p.amount > 0 ? (
            <Button variant="ghost" size="icon" className="size-8 text-destructive" title={t('invoices.reversePayment')} onClick={() => onReverse(p.id)}>
              <Undo2 className="size-4" />
            </Button>
          ) : null
        }
      />
      <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />
    </>
  )
}
