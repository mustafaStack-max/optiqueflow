'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Download, HardDriveDownload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { Money } from '../shared/money'
import { SectionHeader } from '../shared/ui'
import { displayDateTime } from '@/lib/tz'

type SettingsData = {
  tenant: { name: string; defaultLocale: string; currency: string }
  store: { name: string; phone: string | null; address: string | null; taxRate: number }
  settings: {
    invoicePrefix: string
    salePrefix: string
    orderPrefix: string
    receiptPrefix: string
    purchasePrefix: string
    defaultReorder: number
  }
}

type Backup = {
  id: string
  storageReference: string
  sizeBytes: number
  createdAt: string
}

type AuditEntry = {
  id: string
  action: string
  entityType: string
  actorName: string
  occurredAt: string
  afterSnapshot: string | null
}

/** حوار تغيير كلمة المرور — متاح لكل المستخدمين من قائمة الحساب */
export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useI18n()
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const change = useMutation({
    mutationFn: () => api.post('/api/auth/change-password', {
      currentPassword: form.current,
      newPassword: form.next,
      confirmPassword: form.confirm,
    }),
    onSuccess: () => {
      toast.success(t('auth.passwordChanged'))
      setForm({ current: '', next: '', confirm: '' })
      onOpenChange(false)
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('auth.changePassword')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t('auth.currentPassword')}</Label>
            <Input dir="ltr" type="password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('auth.newPassword')}</Label>
            <Input dir="ltr" type="password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('auth.confirmPassword')}</Label>
            <Input dir="ltr" type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button
            onClick={() => change.mutate()}
            disabled={change.isPending || form.current.length < 1 || form.next.length < 6 || form.next !== form.confirm}
          >
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function SettingsSection() {
  const { t, lang } = useI18n()
  const queryClient = useQueryClient()

  const data = useQuery<SettingsData>({
    queryKey: ['settings'],
    queryFn: () => api.get<SettingsData>('/api/settings'),
  })

  const [auditPage, setAuditPage] = useState(1)
  const audit = useQuery<{ total: number; logs: AuditEntry[] }>({
    queryKey: ['audit', auditPage],
    queryFn: () => api.get(`/api/audit?page=${auditPage}&perPage=25`),
  })

  const backups = useQuery<{ backups: Backup[] }>({
    queryKey: ['backups'],
    queryFn: () => api.get('/api/backup'),
  })

  const [store, setStore] = useState<{ name: string; phone: string; address: string } | null>(null)
  const [taxPercent, setTaxPercent] = useState<number | null>(null)
  const [locale, setLocale] = useState<string>('')
  const [prefixes, setPrefixes] = useState<{ invoice: string; sale: string; order: string; payment: string; purchase: string } | null>(null)
  const [reorder, setReorder] = useState<number | null>(null)

  React.useEffect(() => {
    if (data.data && store === null) {
      setStore({
        name: data.data.store.name,
        phone: data.data.store.phone || '',
        address: data.data.store.address || '',
      })
      setTaxPercent(data.data.store.taxRate / 10) // بالألف → % (مخزنة ×1000)
      setLocale(data.data.tenant.defaultLocale)
      setPrefixes({
        invoice: data.data.settings.invoicePrefix,
        sale: data.data.settings.salePrefix,
        order: data.data.settings.orderPrefix,
        payment: data.data.settings.receiptPrefix,
        purchase: data.data.settings.purchasePrefix,
      })
      setReorder(data.data.settings.defaultReorder)
    }
  }, [data.data, store])

  const save = useMutation({
    mutationFn: () =>
      api.patch('/api/settings', {
        storeName: store?.name,
        storePhone: store?.phone || null,
        storeAddress: store?.address || null,
        taxRate: taxPercent !== null ? Math.round(taxPercent * 10) : undefined,
        defaultLocale: locale,
        invoicePrefix: prefixes?.invoice,
        salePrefix: prefixes?.sale,
        orderPrefix: prefixes?.order,
        paymentPrefix: prefixes?.payment,
        purchasePrefix: prefixes?.purchase,
        defaultReorder: reorder ?? undefined,
      }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      queryClient.invalidateQueries({ queryKey: ['settings'] })
      queryClient.invalidateQueries({ queryKey: ['session'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const createBackup = useMutation({
    mutationFn: () => api.post('/api/backup'),
    onSuccess: () => {
      toast.success(t('settings.backupCreated'))
      queryClient.invalidateQueries({ queryKey: ['backups'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  if (data.isLoading || !store || !prefixes) {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t('settings.title')}
        actions={
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="min-w-28">
            {save.isPending ? t('common.saving') : t('common.save')}
          </Button>
        }
      />

      <Tabs defaultValue="store">
        <TabsList>
          <TabsTrigger value="store">{t('settings.storeInfo')}</TabsTrigger>
          <TabsTrigger value="backup">{t('settings.backup')}</TabsTrigger>
          <TabsTrigger value="activity">{t('settings.activityLog')}</TabsTrigger>
          <TabsTrigger value="about">{t('settings.about')}</TabsTrigger>
        </TabsList>

        <TabsContent value="store" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('settings.storeName')}</Label>
              <Input value={store.name} onChange={(e) => setStore({ ...store, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.phone')}</Label>
              <Input dir="ltr" value={store.phone} onChange={(e) => setStore({ ...store, phone: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>{t('common.address')}</Label>
              <Input value={store.address} onChange={(e) => setStore({ ...store, address: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('settings.taxRate')}</Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                dir="ltr"
                className="tabular"
                value={taxPercent ?? 0}
                onChange={(e) => setTaxPercent(parseFloat(e.target.value) || 0)}
              />
              <p className="text-xs text-muted-foreground">{t('settings.taxHint')} — {t('settings.taxZero')}</p>
            </div>
            <div className="space-y-1.5">
              <Label>{t('settings.language')}</Label>
              <Select value={locale} onValueChange={setLocale}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ar">العربية</SelectItem>
                  <SelectItem value="fr">Français</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <h3 className="mb-3 text-sm font-bold">{t('settings.numbering')}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {([
                ['invoice', t('settings.prefix.INVOICE')],
                ['sale', t('settings.prefix.SALE')],
                ['order', t('settings.prefix.ORDER')],
                ['payment', t('settings.prefix.PAYMENT')],
                ['purchase', t('settings.prefix.PURCHASE')],
              ] as const).map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label className="text-xs">{label}</Label>
                  <Input
                    dir="ltr"
                    maxLength={10}
                    value={prefixes[key]}
                    onChange={(e) => setPrefixes({ ...prefixes, [key]: e.target.value.toUpperCase() })}
                  />
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              FAC-2026-12-0001 · VTE-2026-12-0001 · CMD-2026-12-0001
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <div className="max-w-40 space-y-1.5">
              <Label>{t('settings.defaultReorder')}</Label>
              <Input
                type="number"
                min="0"
                dir="ltr"
                className="tabular"
                value={reorder ?? 0}
                onChange={(e) => setReorder(parseInt(e.target.value, 10) || 0)}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="backup" className="mt-4 space-y-3">
          <div className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">{t('settings.backup')}</h3>
                <p className="text-xs text-muted-foreground">{t('settings.backupHint')}</p>
              </div>
              <Button onClick={() => createBackup.mutate()} disabled={createBackup.isPending} className="gap-1.5">
                <HardDriveDownload className="size-4" />
                {t('settings.createBackup')}
              </Button>
            </div>
          </div>

          <div className="rounded-xl border bg-card">
            <p className="border-b px-4 py-2.5 text-sm font-bold">{t('settings.backups')}</p>
            {(backups.data?.backups || []).length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">{t('settings.noBackups')}</p>
            ) : (
              <ul className="divide-y">
                {(backups.data?.backups || []).map((b) => (
                  <li key={b.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <p className="font-mono text-xs" dir="ltr">{b.storageReference}</p>
                      <p className="text-xs text-muted-foreground">{displayDateTime(b.createdAt, lang)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular text-xs text-muted-foreground">
                        {(b.sizeBytes / 1024).toFixed(0)} KB
                      </span>
                      <a href={`/api/backup/${b.id}/download`}>
                        <Button variant="outline" size="sm" className="gap-1.5">
                          <Download className="size-3.5" />
                          {t('settings.download')}
                        </Button>
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <div className="rounded-xl border bg-card">
            <p className="border-b px-4 py-2.5 text-sm font-bold">{t('settings.activityLog')}</p>
            <p className="border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground">{t('settings.activityHint')}</p>
            <ul className="max-h-96 divide-y overflow-y-auto scrollbar-thin">
              {(audit.data?.logs || []).map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{l.action}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {l.entityType} · {l.actorName}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">{displayDateTime(l.occurredAt, lang)}</span>
                </li>
              ))}
              {(audit.data?.logs || []).length === 0 && (
                <li className="px-4 py-6 text-center text-sm text-muted-foreground">{t('settings.noActivity')}</li>
              )}
            </ul>
          </div>
          <div className="mt-3 flex justify-center gap-2">
            <Button variant="outline" size="sm" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)}>
              {t('common.back')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={auditPage * 25 >= (audit.data?.total || 0)}
              onClick={() => setAuditPage((p) => p + 1)}
            >
              {t('common.next')}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="about" className="mt-4">
          <div className="max-w-md space-y-2 rounded-xl border bg-card p-5 text-sm">
            <p className="text-lg font-bold text-primary">OptiqueFlow</p>
            <p className="text-muted-foreground">{t('auth.appTagline')}</p>
            <p>{t('settings.version')}: 1.0.0 MVP — Local-First</p>
            <p className="text-muted-foreground">{t('settings.storageNote')}</p>
            <p className="text-xs text-muted-foreground">
              Next.js 16 · React 19 · Prisma 6 · SQLite — MAD · Africa/Casablanca
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
