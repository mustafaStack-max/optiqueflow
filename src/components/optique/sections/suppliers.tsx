'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money, MoneyInput } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge } from '../shared/ui'
import { displayDate } from '@/lib/tz'

type Supplier = {
  id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  taxIdentifier: string | null
  notes: string | null
  due: number
  _count: { purchaseOrders: number }
}

type Bill = {
  id: string
  billNumber: string
  billDate: string
  totalAmount: number
  paidAmount: number
  notes: string | null
  supplier: { id: string; name: string }
  purchaseOrder: { orderNumber: string } | null
}

const emptyForm = { name: '', phone: '', email: '', address: '', taxIdentifier: '', notes: '' }

export function SuppliersSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [billOpen, setBillOpen] = useState(false)
  const [billForm, setBillForm] = useState({ supplierId: '', billNumber: '', billDate: new Date().toISOString().slice(0, 10), amount: null as number | null, notes: '' })
  const [payFor, setPayFor] = useState<Bill | null>(null)
  const [payForm, setPayForm] = useState({ amount: null as number | null, method: 'CASH', reference: '' })
  const [billPage, setBillPage] = useState(1)

  const suppliers = useQuery<{ suppliers: Supplier[] }>({
    queryKey: ['suppliers'],
    queryFn: () => api.get('/api/suppliers'),
  })

  const bills = useQuery<{ total: number; bills: Bill[] }>({
    queryKey: ['supplier-bills', billPage],
    queryFn: () => api.get(`/api/supplier-bills?page=${billPage}&perPage=15`),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['suppliers'] })
    queryClient.invalidateQueries({ queryKey: ['supplier-bills'] })
  }

  const save = useMutation({
    mutationFn: () => {
      const payload = { ...form }
      if (editing) return api.patch(`/api/suppliers/${editing.id}`, payload)
      return api.post('/api/suppliers', payload)
    },
    onSuccess: () => {
      toast.success(t('common.saved'))
      setFormOpen(false)
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const recordBill = useMutation({
    mutationFn: () =>
      api.post('/api/supplier-bills', {
        supplierId: billForm.supplierId,
        billNumber: billForm.billNumber,
        billDate: billForm.billDate,
        totalAmount: billForm.amount,
        notes: billForm.notes || null,
      }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setBillOpen(false)
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const payBill = useMutation({
    mutationFn: () =>
      api.patch(`/api/supplier-bills?billId=${payFor!.id}`, {
        amount: payForm.amount,
        method: payForm.method,
        reference: payForm.reference || null,
      }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setPayFor(null)
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const columns: Column<Supplier>[] = [
    {
      key: 'name',
      header: t('common.name'),
      render: (s) => (
        <div>
          <p className="font-semibold">{s.name}</p>
          <p className="text-xs text-muted-foreground" dir="ltr">{s.phone || s.email || ''}</p>
        </div>
      ),
    },
    {
      key: 'po',
      header: t('purchases.title'),
      render: (s) => <span className="tabular">{s._count.purchaseOrders}</span>,
      className: 'hidden sm:table-cell',
    },
    {
      key: 'due',
      header: t('suppliers.amountDue'),
      render: (s) => <Money value={s.due} className={s.due > 0 ? 'font-bold text-destructive' : 'font-medium'} />,
    },
  ]

  const billColumns: Column<Bill>[] = [
    { key: 'num', header: t('suppliers.billNumber'), render: (b) => <span className="font-mono text-xs font-semibold" dir="ltr">{b.billNumber}</span> },
    { key: 'supplier', header: t('suppliers.title'), render: (b) => b.supplier.name },
    { key: 'date', header: t('suppliers.billDate'), render: (b) => displayDate(b.billDate, lang), className: 'hidden sm:table-cell' },
    { key: 'total', header: t('common.total'), render: (b) => <Money value={b.totalAmount} /> },
    {
      key: 'due',
      header: t('suppliers.amountDue'),
      render: (b) => <Money value={b.totalAmount - b.paidAmount} className={(b.totalAmount - b.paidAmount) > 0 ? 'font-bold text-destructive' : ''} />,
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (b) => (
        <StatusBadge
          label={b.paidAmount >= b.totalAmount ? t('invoices.paid') : b.paidAmount > 0 ? t('invoices.partiallyPaid') : t('invoices.unpaid')}
          tone={b.paidAmount >= b.totalAmount ? 'success' : b.paidAmount > 0 ? 'warning' : 'info'}
        />
      ),
    },
  ]

  return (
    <div>
      <SectionHeader
        title={t('suppliers.title')}
        actions={
          <div className="flex gap-2">
            {can(session?.user, 'suppliers.manage') && (
              <Button
                variant="outline"
                onClick={() => {
                  setBillForm({ ...billForm, supplierId: suppliers.data?.suppliers[0]?.id || '' })
                  setBillOpen(true)
                }}
              >
                {t('suppliers.recordBill')}
              </Button>
            )}
            <Button
              onClick={() => {
                setEditing(null)
                setForm(emptyForm)
                setFormOpen(true)
              }}
              disabled={!can(session?.user, 'suppliers.manage')}
              className="gap-1.5"
            >
              <Plus className="size-4" />
              {t('suppliers.add')}
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="suppliers">
        <TabsList>
          <TabsTrigger value="suppliers">{t('suppliers.title')}</TabsTrigger>
          <TabsTrigger value="bills">{t('suppliers.bills')}</TabsTrigger>
        </TabsList>

        <TabsContent value="suppliers" className="mt-4">
          <DataTable
            columns={columns}
            rows={suppliers.data?.suppliers || []}
            loading={suppliers.isLoading}
            error={suppliers.isError}
            onRetry={() => suppliers.refetch()}
            emptyTitle={t('suppliers.noSuppliers')}
            rowActions={(s) =>
              can(session?.user, 'suppliers.manage') ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => {
                    setEditing(s)
                    setForm({
                      name: s.name,
                      phone: s.phone || '',
                      email: s.email || '',
                      address: s.address || '',
                      taxIdentifier: s.taxIdentifier || '',
                      notes: s.notes || '',
                    })
                    setFormOpen(true)
                  }}
                >
                  <Pencil className="size-4" />
                </Button>
              ) : null
            }
          />
        </TabsContent>

        <TabsContent value="bills" className="mt-4">
          <DataTable
            columns={billColumns}
            rows={bills.data?.bills || []}
            loading={bills.isLoading}
            error={bills.isError}
            onRetry={() => bills.refetch()}
            emptyTitle={t('suppliers.noBills')}
            rowActions={(b) =>
              can(session?.user, 'suppliers.manage') && b.totalAmount - b.paidAmount > 0 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title={t('suppliers.payBill')}
                  onClick={() => {
                    setPayFor(b)
                    setPayForm({ amount: b.totalAmount - b.paidAmount, method: 'CASH', reference: '' })
                  }}
                >
                  <Plus className="size-4" />
                </Button>
              ) : null
            }
          />
          <Pager page={billPage} perPage={15} total={bills.data?.total || 0} onPage={setBillPage} />
        </TabsContent>
      </Tabs>

      {/* نموذج المورد */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? t('suppliers.edit') : t('suppliers.add')}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>{t('common.name')} *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.phone')}</Label>
              <Input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.email')}</Label>
              <Input dir="ltr" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('suppliers.taxId')}</Label>
              <Input dir="ltr" value={form.taxIdentifier} onChange={(e) => setForm({ ...form, taxIdentifier: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.address')}</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>{t('common.notes')}</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>{t('common.cancel')}</Button>
            <Button onClick={() => { if (form.name.trim().length < 2) return toast.error(t('common.required')); save.mutate() }} disabled={save.isPending}>
              {save.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* فاتورة مورد */}
      <Dialog open={billOpen} onOpenChange={setBillOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{t('suppliers.recordBill')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('suppliers.title')}</Label>
              <select
                className="flex h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={billForm.supplierId}
                onChange={(e) => setBillForm({ ...billForm, supplierId: e.target.value })}
              >
                <option value="">—</option>
                {(suppliers.data?.suppliers || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t('suppliers.billNumber')}</Label>
                <Input dir="ltr" value={billForm.billNumber} onChange={(e) => setBillForm({ ...billForm, billNumber: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('suppliers.billDate')}</Label>
                <Input type="date" value={billForm.billDate} onChange={(e) => setBillForm({ ...billForm, billDate: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.amount')}</Label>
              <MoneyInput value={billForm.amount} onChange={(v) => setBillForm({ ...billForm, amount: v })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.notes')}</Label>
              <Input value={billForm.notes} onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBillOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => recordBill.mutate()}
              disabled={recordBill.isPending || !billForm.supplierId || !billForm.billNumber || !billForm.amount}
            >
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دفع مورد */}
      <Dialog open={!!payFor} onOpenChange={(o) => !o && setPayFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t('suppliers.payBill')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="flex justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm">
              <span>{payFor?.billNumber}</span>
              <span>{t('suppliers.amountDue')}: <Money value={payFor ? payFor.totalAmount - payFor.paidAmount : 0} className="font-bold" /></span>
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.amount')}</Label>
              <MoneyInput value={payForm.amount} onChange={(v) => setPayForm({ ...payForm, amount: v })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('pos.selectPayment')}</Label>
              <Input value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} placeholder="CASH / CHEQUE / BANK_TRANSFER" dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.reference')} ({t('common.optional')})</Label>
              <Input dir="ltr" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => payBill.mutate()} disabled={payBill.isPending || !payForm.amount}>{t('common.save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
