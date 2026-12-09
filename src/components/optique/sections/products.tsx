'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Pencil, PowerOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money, MoneyInput } from '../shared/money'
import { DataTable, Pager, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge } from '../shared/ui'
import { PRODUCT_TYPES } from '@/lib/constants'

type Variant = {
  id?: string
  variantSku?: string | null
  color?: string | null
  size?: string | null
  model?: string | null
  shape?: string | null
  material?: string | null
  purchasePrice?: number | null
  sellingPrice?: number | null
}

type Product = {
  id: string
  sku: string
  barcode: string | null
  name: string
  productType: string
  description: string | null
  purchasePrice: number
  sellingPrice: number
  reorderLevel: number | null
  trackStock: boolean
  isActive: boolean
  categoryId: string | null
  brandId: string | null
  category: { name: string } | null
  brand: { name: string } | null
  variants: Variant[]
  balance: number | null
}

const emptyForm = {
  sku: '',
  barcode: '',
  name: '',
  productType: 'FRAME' as (typeof PRODUCT_TYPES)[number],
  description: '',
  purchasePrice: 0,
  sellingPrice: 0,
  reorderLevel: 2,
  trackStock: true,
  categoryId: '',
  brandId: '',
  variants: [] as Variant[],
}

export function ProductsSection() {
  const { t } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [type, setType] = useState<string>('ALL')
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [form, setForm] = useState(emptyForm)
  const perPage = 20

  const list = useQuery<{ total: number; products: Product[] }>({
    queryKey: ['products', page, type, q, showAll],
    queryFn: () =>
      api.get(
        `/api/products?page=${page}&perPage=${perPage}${type !== 'ALL' ? `&type=${type}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}${showAll ? '&all=1' : ''}`
      ),
  })

  const categories = useQuery<{ categories: { id: string; name: string }[] }>({
    queryKey: ['categories'],
    queryFn: () => api.get('/api/categories'),
  })
  const brands = useQuery<{ brands: { id: string; name: string }[] }>({
    queryKey: ['brands'],
    queryFn: () => api.get('/api/brands'),
  })

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        sku: form.sku.trim(),
        barcode: form.barcode || null,
        name: form.name.trim(),
        productType: form.productType,
        description: form.description || null,
        purchasePrice: form.purchasePrice,
        sellingPrice: form.sellingPrice,
        reorderLevel: form.productType === 'SERVICE' ? null : form.reorderLevel,
        trackStock: form.productType === 'SERVICE' ? false : form.trackStock,
        categoryId: form.categoryId || null,
        brandId: form.brandId || null,
        ...(editing ? {} : { variants: form.variants.filter((v) => v.color || v.size || v.model || v.variantSku) }),
      }
      if (editing) return api.patch(`/api/products/${editing.id}`, payload)
      return api.post('/api/products', payload)
    },
    onSuccess: () => {
      toast.success(t('common.saved'))
      setFormOpen(false)
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const toggleActive = useMutation({
    mutationFn: (p: Product) => api.patch(`/api/products/${p.id}`, { isActive: !p.isActive }),
    onSuccess: () => {
      toast.success(t('common.updated'))
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  const openEdit = (p: Product) => {
    setEditing(p)
    setForm({
      sku: p.sku,
      barcode: p.barcode || '',
      name: p.name,
      productType: p.productType as (typeof PRODUCT_TYPES)[number],
      description: p.description || '',
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      reorderLevel: p.reorderLevel ?? 2,
      trackStock: p.trackStock,
      categoryId: p.categoryId || '',
      brandId: p.brandId || '',
      variants: [],
    })
    setFormOpen(true)
  }

  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: t('common.name'),
      render: (p) => (
        <div className="min-w-0">
          <p className={`truncate font-semibold ${!p.isActive ? 'text-muted-foreground line-through' : ''}`}>{p.name}</p>
          <p className="truncate text-xs text-muted-foreground" dir="ltr">
            {p.sku}{p.brand ? ` · ${p.brand.name}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('products.type'),
      render: (p) => <StatusBadge label={t(`products.type.${p.productType}` as never)} tone="info" />,
      className: 'hidden sm:table-cell',
    },
    {
      key: 'sell',
      header: t('products.sellingPrice'),
      render: (p) => <Money value={p.sellingPrice} />,
    },
    {
      key: 'purchase',
      header: t('products.purchasePrice'),
      render: (p) => <Money value={p.purchasePrice} />,
      className: 'hidden md:table-cell',
    },
    {
      key: 'stock',
      header: t('nav.inventory'),
      render: (p) =>
        p.trackStock ? (
          <span className={`tabular font-bold ${p.balance !== null && p.balance <= (p.reorderLevel ?? 0) ? 'text-amber-600' : ''}`}>
            {p.balance ?? 0}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">{t('products.serviceNoStock')}</span>
        ),
    },
  ]

  return (
    <div>
      <SectionHeader
        title={t('products.title')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <Switch checked={showAll} onCheckedChange={(o) => { setShowAll(o); setPage(1) }} />
              {t('common.inactive')}
            </label>
            <Button onClick={openCreate} disabled={!can(session?.user, 'products.manage')} className="gap-1.5">
              <Plus className="size-4" />
              {t('products.add')}
            </Button>
          </div>
        }
      />

      <DataTable
        columns={columns}
        rows={list.data?.products || []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('products.noProducts')}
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
            <Select value={type} onValueChange={(v) => { setType(v); setPage(1) }}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('common.all')}</SelectItem>
                {PRODUCT_TYPES.map((ty) => (
                  <SelectItem key={ty} value={ty}>
                    {t(`products.type.${ty}` as never)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
        rowActions={(p) => (
          <div className="flex justify-end gap-1">
            {can(session?.user, 'products.manage') && (
              <>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(p)}>
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => toggleActive.mutate(p)}
                  title={p.isActive ? t('products.deactivate') : t('common.active')}
                >
                  <PowerOff className={`size-4 ${p.isActive ? '' : 'text-emerald-600'}`} />
                </Button>
              </>
            )}
          </div>
        )}
      />
      <Pager page={page} perPage={perPage} total={list.data?.total || 0} onPage={setPage} />

      {/* نموذج المنتج */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t('products.edit') : t('products.add')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('products.sku')} *</Label>
                <Input dir="ltr" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} disabled={!!editing} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('products.barcode')}</Label>
                <Input dir="ltr" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.name')} *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{t('products.type')}</Label>
                <Select
                  value={form.productType}
                  onValueChange={(v) => setForm({ ...form, productType: v as (typeof PRODUCT_TYPES)[number] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRODUCT_TYPES.map((ty) => (
                      <SelectItem key={ty} value={ty}>
                        {t(`products.type.${ty}` as never)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('common.category')}</Label>
                <Select value={form.categoryId || 'none'} onValueChange={(v) => setForm({ ...form, categoryId: v === 'none' ? '' : v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {(categories.data?.categories || []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('products.brand')}</Label>
                <Select value={form.brandId || 'none'} onValueChange={(v) => setForm({ ...form, brandId: v === 'none' ? '' : v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {(brands.data?.brands || []).map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{t('products.purchasePrice')} *</Label>
                <MoneyInput value={form.purchasePrice} onChange={(v) => setForm({ ...form, purchasePrice: v ?? 0 })} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('products.sellingPrice')} *</Label>
                <MoneyInput value={form.sellingPrice} onChange={(v) => setForm({ ...form, sellingPrice: v ?? 0 })} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('products.reorderLevel')}</Label>
                <Input
                  type="number"
                  min="0"
                  dir="ltr"
                  className="tabular"
                  value={form.reorderLevel ?? ''}
                  onChange={(e) => setForm({ ...form, reorderLevel: e.target.value === '' ? 0 : parseInt(e.target.value, 10) })}
                  disabled={form.productType === 'SERVICE'}
                />
              </div>
            </div>
            {form.productType !== 'SERVICE' && (
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={form.trackStock} onCheckedChange={(o) => setForm({ ...form, trackStock: o })} />
                {t('products.trackStock')}
              </label>
            )}
            <div className="space-y-1.5">
              <Label>{t('common.description')}</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            {/* متغيرات الإطارات — فقط عند الإنشاء */}
            {!editing && (form.productType === 'FRAME' || form.productType === 'SUNGLASSES') && (
              <div className="rounded-lg border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <Label className="text-sm">{t('products.variants')}</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setForm({ ...form, variants: [...form.variants, { color: '', size: '', model: '', variantSku: '' }] })
                    }
                  >
                    <Plus className="size-4" />
                    {t('products.addVariant')}
                  </Button>
                </div>
                {form.variants.length === 0 && (
                  <p className="text-xs text-muted-foreground">{t('common.optional')}</p>
                )}
                <div className="space-y-2">
                  {form.variants.map((v, i) => (
                    <div key={i} className="grid grid-cols-4 gap-2">
                      <Input placeholder={t('products.color')} value={v.color || ''} onChange={(e) => {
                        const next = [...form.variants]
                        next[i] = { ...v, color: e.target.value }
                        setForm({ ...form, variants: next })
                      }} />
                      <Input placeholder={t('products.size')} value={v.size || ''} onChange={(e) => {
                        const next = [...form.variants]
                        next[i] = { ...v, size: e.target.value }
                        setForm({ ...form, variants: next })
                      }} />
                      <Input placeholder={t('products.model')} value={v.model || ''} onChange={(e) => {
                        const next = [...form.variants]
                        next[i] = { ...v, model: e.target.value }
                        setForm({ ...form, variants: next })
                      }} />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => setForm({ ...form, variants: form.variants.filter((_, x) => x !== i) })}
                      >
                        {t('common.delete')}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => {
                if (!form.sku.trim() || form.name.trim().length < 2) {
                  toast.error(t('common.required'))
                  return
                }
                save.mutate()
              }}
              disabled={save.isPending}
            >
              {save.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
