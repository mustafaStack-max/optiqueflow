'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Archive, ArchiveRestore, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge, ORDER_TONES } from '../shared/ui'
import { displayDate, displayDateTime } from '@/lib/tz'
import { diopterToInput } from '@/lib/money'

type Customer = {
  id: string
  fullName: string
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  status: string
  createdAt: string
  _count: { prescriptions: number; orders: number; sales: number }
}

type CustomerFile = {
  customer: Customer
  prescriptions: {
    id: string
    prescriptionDate: string
    expiryDate: string | null
    doctorName: string | null
    attachmentId: string | null
    eyes: { eye: string; sph: number | null; cyl: number | null; axis: number | null; addPower: number | null; pd: number | null }[]
  }[]
  orders: { id: string; orderNumber: string; status: string; totalAmount: number; promisedAt: string | null; createdAt: string }[]
  sales: { id: string; saleNumber: string; totalAmount: number; soldAt: string }[]
  payments: { id: string; paymentNumber: string; amount: number; paymentMethod: string; paidAt: string; status: string }[]
  due: number
}

const emptyForm = { fullName: '', phone: '', email: '', address: '', notes: '' }

export function CustomersSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [archived, setArchived] = useState(false)
  const [q, setQ] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [dupWarning, setDupWarning] = useState<{ fullName: string; phone: string | null } | null>(null)
  const [fileId, setFileId] = useState<string | null>(null)
  const perPage = 20

  const list = useQuery<{ total: number; customers: Customer[] }>({
    queryKey: ['customers', page, archived, q],
    queryFn: () =>
      api.get(`/api/customers?page=${page}&perPage=${perPage}${archived ? '&archived=1' : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
  })

  const file = useQuery<CustomerFile>({
    queryKey: ['customer-file', fileId],
    queryFn: () => api.get<CustomerFile>(`/api/customers/${fileId}`),
    enabled: !!fileId,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['customers'] })
    queryClient.invalidateQueries({ queryKey: ['customer-file'] })
  }

  const save = useMutation({
    mutationFn: async (force: boolean) => {
      const payload = { ...form, ...(force ? { forceCreate: true } : {}) }
      if (editing) return api.patch(`/api/customers/${editing.id}`, payload)
      return api.post<{ duplicate?: unknown; customer?: unknown }>('/api/customers', payload)
    },
    onSuccess: (res) => {
      if (res && typeof res === 'object' && 'duplicate' in (res as object)) {
        setDupWarning((res as { duplicate: { fullName: string; phone: string | null } }).duplicate)
        return
      }
      toast.success(t('common.saved'))
      setFormOpen(false)
      setDupWarning(null)
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const toggleArchive = useMutation({
    mutationFn: (id: string) => api.post(`/api/customers/${id}/archive`),
    onSuccess: () => {
      toast.success(t('common.updated'))
      invalidate()
      setFileId(null)
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setDupWarning(null)
    setFormOpen(true)
  }

  const openEdit = (c: Customer) => {
    setEditing(c)
    setForm({
      fullName: c.fullName,
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      notes: c.notes || '',
    })
    setDupWarning(null)
    setFormOpen(true)
  }

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: t('customers.fullName'),
      render: (c) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-card-foreground">{c.fullName}</p>
          {c.status === 'ARCHIVED' && <StatusBadge label={t('customers.archived')} tone="neutral" className="mt-0.5" />}
        </div>
      ),
    },
    {
      key: 'phone',
      header: t('common.phone'),
      render: (c) => <span className="tabular" dir="ltr">{c.phone || '—'}</span>,
      className: 'hidden sm:table-cell',
    },
    {
      key: 'counts',
      header: t('customers.file'),
      render: (c) => (
        <span className="flex gap-2 text-xs text-muted-foreground">
          <span title={t('customers.prescriptions')} className="tabular">{c._count.prescriptions} و</span>
          <span title={t('customers.orders')} className="tabular">{c._count.orders} ط</span>
          <span title={t('customers.sales')} className="tabular">{c._count.sales} م</span>
        </span>
      ),
      className: 'hidden md:table-cell',
    },
    {
      key: 'created',
      header: t('common.createdAt'),
      render: (c) => displayDate(c.createdAt.slice(0, 10), lang),
      className: 'hidden lg:table-cell',
    },
  ]

  return (
    <div>
      <SectionHeader
        title={t('customers.title')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <Switch checked={archived} onCheckedChange={setArchived} />
              {t('customers.archived')}
            </label>
            <Button onClick={openCreate} disabled={!can(session?.user, 'customers.create')} className="gap-1.5">
              <Plus className="size-4" />
              {t('customers.add')}
            </Button>
          </div>
        }
      />

      <DataTable
        columns={columns}
        rows={list.data?.customers || []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('customers.title')}
        emptyHint={t('common.noDataHint')}
        emptyAction={
          can(session?.user, 'customers.create') ? (
            <Button size="sm" variant="outline" onClick={openCreate}>
              {t('customers.add')}
            </Button>
          ) : undefined
        }
        searchable
        searchPlaceholder={t('customers.searchPlaceholder')}
        toolbar={
          <Input
            placeholder={t('common.search')}
            value={q}
            onChange={(e) => {
              setPage(1)
              setQ(e.target.value)
            }}
            className="w-44"
          />
        }
        onRowClick={(c) => setFileId(c.id)}
        rowActions={(c) => (
          <div className="flex justify-end gap-1">
            {can(session?.user, 'customers.update') && (
              <>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(c)} title={t('common.edit')}>
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => toggleArchive.mutate(c.id)}
                  title={c.status === 'ACTIVE' ? t('customers.archive') : t('customers.restore')}
                >
                  {c.status === 'ACTIVE' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
                </Button>
              </>
            )}
          </div>
        )}
      />
      <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />

      {/* نموذج إضافة/تعديل */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? t('customers.edit') : t('customers.add')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('customers.fullName')} *</Label>
              <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('common.phone')}</Label>
                <Input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="06XXXXXXXX" />
              </div>
              <div className="space-y-1.5">
                <Label>{t('common.email')}</Label>
                <Input dir="ltr" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.address')}</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.notes')}</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>

            {dupWarning && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800">
                <p className="font-semibold">{t('customers.duplicateFound')}: {dupWarning.fullName}</p>
                <p className="mt-1">{t('customers.duplicateWarn')}</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  onClick={() => save.mutate(true)}
                  disabled={save.isPending}
                >
                  {t('common.confirm')}
                </Button>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => {
                if (form.fullName.trim().length < 2) {
                  toast.error(t('customers.required'))
                  return
                }
                save.mutate(false)
              }}
              disabled={save.isPending}
            >
              {save.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ملف العميل */}
      <Sheet open={!!fileId} onOpenChange={(o) => !o && setFileId(null)}>
        <SheetContent side="start" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
          <SheetHeader className="border-b bg-muted/40 px-5 py-4">
            <SheetTitle className="text-start">
              {file.data?.customer.fullName || '…'}
              {file.data && (
                <span className="ms-2 text-sm font-normal text-muted-foreground" dir="ltr">
                  {file.data.customer.phone}
                </span>
              )}
            </SheetTitle>
            {file.data && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <StatusBadge label={file.data.customer.status === 'ACTIVE' ? t('customers.active') : t('customers.archived')} tone={file.data.customer.status === 'ACTIVE' ? 'success' : 'neutral'} />
                <span className="text-muted-foreground">{t('customers.createdAt')}: {displayDate(file.data.customer.createdAt.slice(0, 10), lang)}</span>
                <span className="ms-auto font-bold">
                  {t('customers.balanceDue')}: <Money value={file.data.due} />
                </span>
              </div>
            )}
          </SheetHeader>
          <div className="p-5">
            {file.isLoading ? (
              <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : file.data ? (
              <Tabs defaultValue="prescriptions">
                <TabsList className="w-full">
                  <TabsTrigger value="prescriptions" className="flex-1">{t('customers.prescriptions')} ({file.data.prescriptions.length})</TabsTrigger>
                  <TabsTrigger value="orders" className="flex-1">{t('customers.orders')} ({file.data.orders.length})</TabsTrigger>
                  <TabsTrigger value="sales" className="flex-1">{t('customers.sales')} ({file.data.sales.length})</TabsTrigger>
                  <TabsTrigger value="payments" className="flex-1">{t('customers.payments')} ({file.data.payments.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="prescriptions" className="mt-4 space-y-3">
                  {file.data.prescriptions.length === 0 && <p className="text-sm text-muted-foreground">{t('customers.noPrescriptions')}</p>}
                  {file.data.prescriptions.map((p) => (
                    <div key={p.id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{displayDate(p.prescriptionDate, lang)}</p>
                        <div className="flex items-center gap-2">
                          {p.doctorName && <span className="text-xs text-muted-foreground">{p.doctorName}</span>}
                          {p.attachmentId && (
                            <a href={`/api/attachments/${p.attachmentId}`} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary hover:underline">
                              {t('prescriptions.viewImage')}
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 overflow-x-auto scrollbar-thin">
                        <table className="w-full text-center text-xs">
                          <thead>
                            <tr className="text-muted-foreground">
                              <th />
                              <th>SPH</th><th>CYL</th><th>AXIS</th><th>ADD</th><th>PD</th>
                            </tr>
                          </thead>
                          <tbody className="tabular">
                            {(['RIGHT', 'LEFT'] as const).map((side) => {
                              const eye = p.eyes.find((e) => e.eye === side)
                              return (
                                <tr key={side} className="border-t">
                                  <td className="py-1 font-medium">{side === 'RIGHT' ? t('prescriptions.rightEye') : t('prescriptions.leftEye')}</td>
                                  <td>{eye?.sph !== null && eye?.sph !== undefined ? diopterToInput(eye.sph) : '—'}</td>
                                  <td>{eye?.cyl !== null && eye?.cyl !== undefined ? diopterToInput(eye.cyl) : '—'}</td>
                                  <td>{eye?.axis ?? '—'}</td>
                                  <td>{eye?.addPower !== null && eye?.addPower !== undefined ? diopterToInput(eye.addPower) : '—'}</td>
                                  <td>{eye?.pd !== null && eye?.pd !== undefined ? (eye.pd / 10).toFixed(1) : '—'}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="orders" className="mt-4 space-y-2">
                  {file.data.orders.length === 0 && <p className="text-sm text-muted-foreground">{t('customers.noOrders')}</p>}
                  {file.data.orders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                      <div>
                        <p className="font-mono text-xs" dir="ltr">{o.orderNumber}</p>
                        <p className="text-xs text-muted-foreground">{displayDate(o.createdAt.slice(0, 10), lang)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={t(`orders.status.${o.status}` as never)} tone={ORDER_TONES[o.status] || 'neutral'} />
                        <Money value={o.totalAmount} className="font-bold" />
                      </div>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="sales" className="mt-4 space-y-2">
                  {file.data.sales.length === 0 && <p className="text-sm text-muted-foreground">{t('customers.noSales')}</p>}
                  {file.data.sales.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                      <div>
                        <p className="font-mono text-xs" dir="ltr">{s.saleNumber}</p>
                        <p className="text-xs text-muted-foreground">{displayDateTime(s.soldAt, lang)}</p>
                      </div>
                      <Money value={s.totalAmount} className="font-bold" />
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="payments" className="mt-4 space-y-2">
                  {file.data.payments.length === 0 && <p className="text-sm text-muted-foreground">{t('customers.noPayments')}</p>}
                  {file.data.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                      <div>
                        <p className="font-mono text-xs" dir="ltr">{p.paymentNumber}</p>
                        <p className="text-xs text-muted-foreground">{displayDateTime(p.paidAt, lang)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={t(`pos.method.${p.paymentMethod}` as never)} tone="info" />
                        <Money value={p.amount} className={p.amount < 0 ? 'font-bold text-destructive' : 'font-bold'} />
                      </div>
                    </div>
                  ))}
                </TabsContent>
              </Tabs>
            ) : (
              <p className="text-sm text-destructive">{t('common.error')}</p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
