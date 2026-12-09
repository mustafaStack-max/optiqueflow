'use client'

import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { Money } from './money'
import { PRODUCT_TYPES } from '@/lib/constants'
import { cn } from '@/lib/utils'

type PickProduct = {
  id: string
  sku: string
  name: string
  productType: string
  sellingPrice: number
  purchasePrice: number
  balance: number | null
  trackStock: boolean
}

/** منتقي منتجات — بحث بالاسم/SKU/باركود مع الرصيد */
export function ProductPicker({
  types,
  onPick,
  placeholder,
}: {
  types: string[]
  onPick: (p: PickProduct) => void
  placeholder?: string
}) {
  const { t } = useI18n()
  const [q, setQ] = useState('')

  const results = useQuery<{ products: PickProduct[] }>({
    queryKey: ['product-pick', q, types],
    queryFn: () =>
      api.get(
        `/api/products?forSale=1&perPage=12&q=${encodeURIComponent(q)}${types.length ? `&type=${types[0]}` : ''}`
      ),
  })

  return (
    <div className="space-y-2">
      <Input
        placeholder={placeholder || t('pos.scan')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            const list = results.data?.products || []
            const exact = list.find((p) => p.sku?.toLowerCase() === q.trim().toLowerCase()) || list[0]
            if (exact) {
              onPick(exact)
              setQ('')
            }
          }
        }}
      />
      <div className="max-h-64 overflow-y-auto rounded-lg border scrollbar-thin">
        {results.isLoading && (
          <p className="p-3 text-sm text-muted-foreground">{t('common.loading')}</p>
        )}
        {(results.data?.products || [])
          .filter((p) => types.length === 0 || types.includes(p.productType))
          .map((p) => (
            <button
              key={p.id}
              onClick={() => {
                onPick(p)
                setQ('')
              }}
              className="flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-start text-sm transition last:border-0 hover:bg-accent"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground" dir="ltr">
                  {p.sku}
                  {p.trackStock && p.balance !== null && ` · ${t('orders.frameStock')}: ${p.balance}`}
                </p>
              </div>
              <Money value={p.sellingPrice} className="shrink-0 font-bold" />
            </button>
          ))}
        {results.isSuccess && (results.data?.products || []).filter((p) => types.length === 0 || types.includes(p.productType)).length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">{t('common.noData')}</p>
        )}
      </div>
    </div>
  )
}
