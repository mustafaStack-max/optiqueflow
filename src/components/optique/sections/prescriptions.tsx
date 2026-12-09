'use client'

import React, { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Pencil, Paperclip, FileText } from 'lucide-react'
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
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge } from '../shared/ui'
import { displayDate } from '@/lib/tz'
import { diopterToInput, parseDiopter, parsePd, pdToInput } from '@/lib/money'

type Eye = {
  eye: 'RIGHT' | 'LEFT'
  sph: number | null
  cyl: number | null
  axis: number | null
  addPower: number | null
  pd: number | null
  nearPd: number | null
}

type Prescription = {
  id: string
  customerId: string
  prescriptionDate: string
  expiryDate: string | null
  doctorName: string | null
  notes: string | null
  attachmentId: string | null
  customer: { id: string; fullName: string; phone: string | null }
  eyes: Eye[]
  _count: { orders: number }
}

type CustomerOption = { id: string; fullName: string; phone: string | null }

const todayStr = () => new Date().toISOString().slice(0, 10)

function emptyEyes(): Eye[] {
  return [
    { eye: 'RIGHT', sph: null, cyl: null, axis: null, addPower: null, pd: null, nearPd: null },
    { eye: 'LEFT', sph: null, cyl: null, axis: null, addPower: null, pd: null, nearPd: null },
  ]
}

export function PrescriptionsSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Prescription | null>(null)
  const [customerId, setCustomerId] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [form, setForm] = useState({ prescriptionDate: todayStr(), expiryDate: '', doctorName: '', notes: '' })
  const [eyes, setEyes] = useState<Eye[]>(emptyEyes())
  const [attachment, setAttachment] = useState<{ id: string; fileName: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const perPage = 20

  const list = useQuery<{ total: number; prescriptions: Prescription[] }>({
    queryKey: ['prescriptions', page, q],
    queryFn: () => api.get(`/api/prescriptions?page=${page}&perPage=${perPage}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
  })

  const customerOptions = useQuery<{ customers: CustomerOption[] }>({
    queryKey: ['customer-options', customerSearch],
    queryFn: () => api.get(`/api/customers?q=${encodeURIComponent(customerSearch)}&perPage=10`),
    enabled: formOpen,
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ prescriptionDate: todayStr(), expiryDate: '', doctorName: '', notes: '' })
    setEyes(emptyEyes())
    setCustomerId('')
    setCustomerSearch('')
    setAttachment(null)
    setFormOpen(true)
  }

  const openEdit = (p: Prescription) => {
    setEditing(p)
    setCustomerId(p.customerId)
    setCustomerSearch(p.customer.fullName)
    setForm({
      prescriptionDate: p.prescriptionDate,
      expiryDate: p.expiryDate || '',
      doctorName: p.doctorName || '',
      notes: p.notes || '',
    })
    const base = emptyEyes()
    for (const e of p.eyes) {
      const idx = base.findIndex((b) => b.eye === e.eye)
      if (idx >= 0) base[idx] = e
    }
    setEyes(base)
    setAttachment(p.attachmentId ? { id: p.attachmentId, fileName: 'image' } : null)
    setFormOpen(true)
  }

  const uploadFile = async (file: File) => {
    if (!editing && !attachment) return
    const fd = new FormData()
    fd.append('file', file)
    setUploading(true)
    try {
      const res = await fetch(editing ? `/api/prescriptions/${editing.id}/attachment` : `/api/prescriptions/${attachment?.id || ''}/attachment`, {
        method: 'POST',
        body: fd,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error?.message || t('prescriptions.imageType'))
      }
      const data = await res.json()
      setAttachment(data.attachment)
      toast.success(t('common.saved'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('prescriptions.imageType'))
    } finally {
      setUploading(false)
    }
  }

  const save = useMutation({
    mutationFn: () => {
      const hasData = eyes.some(
        (e) => e.sph !== null || e.cyl !== null || e.addPower !== null
      )
      if (!hasData) throw new Error(t('prescriptions.noEyeData'))
      if (!customerId) throw new Error(t('prescriptions.selectCustomer'))
      const payload = {
        customerId,
        prescriptionDate: form.prescriptionDate,
        expiryDate: form.expiryDate || null,
        doctorName: form.doctorName || null,
        notes: form.notes || null,
        attachmentId: attachment?.id || null,
        eyes,
      }
      if (editing) return api.patch(`/api/prescriptions/${editing.id}`, payload)
      return api.post('/api/prescriptions', payload)
    },
    onSuccess: () => {
      toast.success(t('common.saved'))
      setFormOpen(false)
      queryClient.invalidateQueries({ queryKey: ['prescriptions'] })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'خطأ'),
  })

  const updateEye = (idx: number, field: keyof Eye, value: string) => {
    setEyes((prev) =>
      prev.map((e, i) => {
        if (i !== idx) return e
        if (field === 'axis') return { ...e, axis: value === '' ? null : Math.max(0, Math.min(180, parseInt(value, 10) || 0)) }
        if (field === 'pd' || field === 'nearPd') return { ...e, [field]: parsePd(value) }
        return { ...e, [field]: parseDiopter(value) }
      })
    )
  }

  const columns: Column<Prescription>[] = [
    {
      key: 'customer',
      header: t('common.customer'),
      render: (p) => (
        <div>
          <p className="font-semibold">{p.customer.fullName}</p>
          <p className="text-xs text-muted-foreground" dir="ltr">{p.customer.phone || ''}</p>
        </div>
      ),
    },
    {
      key: 'date',
      header: t('prescriptions.prescriptionDate'),
      render: (p) => (
        <div>
          <p>{displayDate(p.prescriptionDate, lang)}</p>
          {p.expiryDate && p.expiryDate < todayStr() && (
            <StatusBadge label={t('prescriptions.expired')} tone="danger" className="mt-1" />
          )}
        </div>
      ),
    },
    {
      key: 'values',
      header: 'OD / OS',
      render: (p) => {
        const r = p.eyes.find((e) => e.eye === 'RIGHT')
        return (
          <span className="tabular text-xs text-muted-foreground" dir="ltr">
            {r?.sph !== null && r?.sph !== undefined ? diopterToInput(r.sph) : '—'} /{' '}
            {r?.cyl !== null && r?.cyl !== undefined ? diopterToInput(r.cyl) : '—'}
          </span>
        )
      },
      className: 'hidden sm:table-cell',
    },
    {
      key: 'doctor',
      header: t('prescriptions.doctor'),
      render: (p) => p.doctorName || '—',
      className: 'hidden md:table-cell',
    },
    {
      key: 'orders',
      header: t('nav.orders'),
      render: (p) => (
        <span className="tabular">{p._count.orders > 0 ? t('prescriptions.usedInOrders', { count: p._count.orders }) : '—'}</span>
      ),
      className: 'hidden lg:table-cell',
    },
  ]

  return (
    <div>
      <SectionHeader
        title={t('prescriptions.title')}
        subtitle={t('prescriptions.valuesHint')}
        actions={
          <Button onClick={openCreate} disabled={!can(session?.user, 'prescriptions.create')} className="gap-1.5">
            <Plus className="size-4" />
            {t('prescriptions.add')}
          </Button>
        }
      />

      <DataTable
        columns={columns}
        rows={list.data?.prescriptions || []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('prescriptions.noResults')}
        searchable
        searchPlaceholder={t('common.search')}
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
        onRowClick={(p) => openEdit(p)}
        rowActions={(p) => (
          <div className="flex justify-end gap-1">
            {can(session?.user, 'prescriptions.update') && (
              <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(p)}>
                <Pencil className="size-4" />
              </Button>
            )}
            {p.attachmentId && (
              <a href={`/api/attachments/${p.attachmentId}`} target="_blank" rel="noreferrer">
                <Button variant="ghost" size="icon" className="size-8">
                  <Paperclip className="size-4" />
                </Button>
              </a>
            )}
          </div>
        )}
      />
      <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />

      {/* نموذج الوصفة */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? t('prescriptions.edit')
                : customerId && customerSearch
                  ? t('prescriptions.newFor', { name: customerSearch })
                  : t('prescriptions.add')}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* العميل */}
            <div className="space-y-1.5">
              <Label>{t('prescriptions.selectCustomer')} *</Label>
              {editing ? (
                <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{customerSearch}</p>
              ) : (
                <div className="space-y-2">
                  <Input
                    placeholder={t('prescriptions.searchCustomer')}
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                  />
                  <div className="max-h-40 overflow-y-auto rounded-lg border scrollbar-thin">
                    {(customerOptions.data?.customers || []).map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setCustomerId(c.id)
                          setCustomerSearch(c.fullName)
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-start text-sm hover:bg-accent ${customerId === c.id ? 'bg-accent font-semibold' : ''}`}
                      >
                        <span>{c.fullName}</span>
                        <span className="text-xs text-muted-foreground" dir="ltr">{c.phone || ''}</span>
                      </button>
                    ))}
                    {(customerOptions.data?.customers || []).length === 0 && (
                      <p className="px-3 py-2 text-sm text-muted-foreground">{t('common.noData')}</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* بيانات عامة */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{t('prescriptions.prescriptionDate')} *</Label>
                <Input type="date" value={form.prescriptionDate} onChange={(e) => setForm({ ...form, prescriptionDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('prescriptions.expiryDate')}</Label>
                <Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('prescriptions.doctor')}</Label>
                <Input value={form.doctorName} onChange={(e) => setForm({ ...form, doctorName: e.target.value })} />
              </div>
            </div>

            {/* قياسات العينين */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(['RIGHT', 'LEFT'] as const).map((side, idx) => (
                <div key={side} className="rounded-lg border p-3">
                  <p className="mb-2 text-sm font-bold">{side === 'RIGHT' ? t('prescriptions.rightEye') : t('prescriptions.leftEye')}</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">SPH</Label>
                      <Input dir="ltr" placeholder="-2.75" value={diopterToInput(eyes[idx].sph)} onChange={(e) => updateEye(idx, 'sph', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">CYL</Label>
                      <Input dir="ltr" placeholder="-1.25" value={diopterToInput(eyes[idx].cyl)} onChange={(e) => updateEye(idx, 'cyl', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">AXIS</Label>
                      <Input dir="ltr" placeholder="90" value={eyes[idx].axis?.toString() ?? ''} onChange={(e) => updateEye(idx, 'axis', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">ADD</Label>
                      <Input dir="ltr" placeholder="+1.50" value={diopterToInput(eyes[idx].addPower)} onChange={(e) => updateEye(idx, 'addPower', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">PD</Label>
                      <Input dir="ltr" placeholder="62.5" value={pdToInput(eyes[idx].pd)} onChange={(e) => updateEye(idx, 'pd', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t('prescriptions.nearPd')}</Label>
                      <Input dir="ltr" placeholder="60.0" value={pdToInput(eyes[idx].nearPd)} onChange={(e) => updateEye(idx, 'nearPd', e.target.value)} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label>{t('common.notes')}</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>

            {/* المرفق — يرفع بعد الحفظ الأول */}
            <div className="space-y-1.5">
              <Label>{t('prescriptions.attachImage')}</Label>
              {editing ? (
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0])}
                  />
                  <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    <FileText className="size-4" />
                    {uploading ? t('common.saving') : attachment ? t('prescriptions.changeImage') : t('prescriptions.attachImage')}
                  </Button>
                  {attachment && (
                    <a href={`/api/attachments/${attachment.id}`} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">
                      {t('prescriptions.viewImage')}
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t('common.save')} → {t('prescriptions.attachImage')}
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>{t('common.cancel')}</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
