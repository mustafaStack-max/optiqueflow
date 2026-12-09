'use client'

import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Minus, Plus, Printer, ShoppingBag, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money, MoneyInput } from '../shared/money'
import { SectionHeader, StatusBadge } from '../shared/ui'
import { ProductPicker } from '../shared/product-picker'
import { printReceipt } from '../shared/print'
import { displayDateTime } from '@/lib/tz'
import { PAYMENT_METHODS } from '@/lib/constants'

type CartLine = {
  productId: string
  name: string
  sku: string
  unitPrice: number
  quantity: number
  trackStock: boolean
  balance: number | null
}

type DoneResult = {
  sale: { id: string; saleNumber: string; totalAmount: number; subtotal: number; discountAmount: number; taxAmount: number }
  invoice: { invoiceNumber: string }
  remaining: number
}

export function PosSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()

  const [cart, setCart] = useState<CartLine[]>([])
  const [customerId, setCustomerId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [discount, setDiscount] = useState<number | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const [payAmount, setPayAmount] = useState<number | null>(null)
  const [payMethod, setPayMethod] = useState<'CASH'>('CASH')
  const [done, setDone] = useState<DoneResult | null>(null)

  const recent = useQuery<{ sales: { id: string; saleNumber: string; totalAmount: number; soldAt: string; customer: { fullName: string } | null }[] }>({
    queryKey: ['recent-sales'],
    queryFn: () => api.get('/api/sales?perPage=8'),
    refetchInterval: 30_000,
  })

  const customers = useQuery<{ customers: { id: string; fullName: string; phone: string | null }[] }>({
    queryKey: ['cust-pos', customerSearch],
    queryFn: () => api.get(`/api/customers?q=${encodeURIComponent(customerSearch)}&perPage=6`),
  })

  const subtotal = useMemo(() => cart.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0), [cart])
  const afterDiscount = Math.max(0, subtotal - (discount || 0))
  const taxRate = (session?.store.taxRate ?? 0) / 1000
  const tax = Math.round(afterDiscount * taxRate)
  const total = afterDiscount + tax

  const checkout = useMutation({
    mutationFn: () =>
      api.post<DoneResult>('/api/sales', {
        customerId: customerId || null,
        items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        discountAmount: discount || 0,
        payment: { amount: payAmount ?? 0, method: payMethod },
      }),
    onSuccess: (res) => {
      setDone(res)
      setPayOpen(false)
      setCart([])
      setDiscount(null)
      setCustomerId('')
      setCustomerName('')
      setPayAmount(null)
      toast.success(t('pos.saleCompleted'))
      queryClient.invalidateQueries({ queryKey: ['recent-sales'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-balances'] })
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const addToCart = (p: { id: string; name: string; sku: string; sellingPrice: number; trackStock: boolean; balance: number | null }) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === p.id)
      const nextQty = existing ? existing.quantity + 1 : 1
      if (p.trackStock && p.balance !== null && nextQty > p.balance) {
        toast.error(t('pos.outOfStockItem', { name: p.name, qty: p.balance }))
        return prev
      }
      if (existing) {
        return prev.map((l) => (l.productId === p.id ? { ...l, quantity: nextQty } : l))
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          unitPrice: p.sellingPrice,
          quantity: 1,
          trackStock: p.trackStock,
          balance: p.balance,
        },
      ]
    })
  }

  const printDone = () => {
    if (!done) return
    printReceipt({
      storeName: session?.store.name || 'OptiqueFlow',
      storePhone: session?.store.phone,
      storeAddress: session?.store.address,
      docType: 'INVOICE',
      docNumber: done.invoice.invoiceNumber,
      dateLabel: displayDateTime(new Date(), lang),
      customerName: customerName || t('pos.walkIn'),
      lines: cart.length ? cart.map((l) => ({ name: l.name, qty: l.quantity, price: l.unitPrice, total: l.unitPrice * l.quantity })) : [],
      subtotal: done.sale.subtotal,
      discount: done.sale.discountAmount,
      tax: done.sale.taxAmount,
      total: done.sale.totalAmount,
      paid: (payAmount ?? 0),
      remaining: done.remaining,
      locale: lang,
    })
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
      {/* المنتجات */}
      <div className="space-y-4 lg:col-span-3">
        <SectionHeader
          title={t('pos.title')}
          subtitle={t('pos.invoiceAuto')}
        />
        <ProductPicker types={[]} onPick={addToCart} placeholder={t('pos.scan')} />

        {/* آخر المبيعات */}
        <div className="rounded-xl border bg-card shadow-sm">
          <p className="border-b px-4 py-2.5 text-sm font-bold">{t('pos.recentSales')}</p>
          <ul className="divide-y">
            {(recent.data?.sales || []).map((s) => (
              <li key={s.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <p className="font-mono text-xs" dir="ltr">{s.saleNumber}</p>
                  <p className="text-xs text-muted-foreground">{s.customer?.fullName || t('pos.walkIn')} · {displayDateTime(s.soldAt, lang)}</p>
                </div>
                <Money value={s.totalAmount} className="font-bold" />
              </li>
            ))}
            {(recent.data?.sales || []).length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-muted-foreground">{t('common.noData')}</li>
            )}
          </ul>
        </div>
      </div>

      {/* السلة */}
      <div className="lg:col-span-2">
        <div className="sticky top-[4.5rem] space-y-3 rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">{t('pos.cart')}</h3>
            {cart.length > 0 && (
              <Button variant="ghost" size="sm" className="gap-1 text-destructive" onClick={() => setCart([])}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>

          {/* العميل */}
          <div className="space-y-1.5">
            <Label className="text-xs">{t('pos.customerOptional')}</Label>
            {customerId ? (
              <div className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <span className="font-medium">{customerName}</span>
                <Button variant="ghost" size="sm" onClick={() => { setCustomerId(''); setCustomerName('') }}>×</Button>
              </div>
            ) : (
              <div className="relative">
                <Input
                  placeholder={t('prescriptions.searchCustomer')}
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                />
                {customerSearch && (
                  <div className="absolute z-20 mt-1 max-h-40 w-full overflow-y-auto rounded-md border bg-popover shadow-lg scrollbar-thin">
                    {(customers.data?.customers || []).map((c) => (
                      <button
                        key={c.id}
                        className="flex w-full items-center justify-between px-3 py-2 text-start text-sm hover:bg-accent"
                        onClick={() => {
                          setCustomerId(c.id)
                          setCustomerName(c.fullName)
                          setCustomerSearch('')
                        }}
                      >
                        <span>{c.fullName}</span>
                        <span className="text-xs text-muted-foreground" dir="ltr">{c.phone || ''}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* البنود */}
          {cart.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('pos.emptyCart')}</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto scrollbar-thin">
              {cart.map((l) => (
                <div key={l.productId} className="flex items-center gap-2 rounded-lg border px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.name}</p>
                    <Money value={l.unitPrice} className="text-xs text-muted-foreground" />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-7"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((x) => (x.productId === l.productId ? { ...x, quantity: x.quantity - 1 } : x))
                            .filter((x) => x.quantity > 0)
                        )
                      }
                    >
                      <Minus className="size-3.5" />
                    </Button>
                    <span className="tabular w-6 text-center text-sm font-bold">{l.quantity}</span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-7"
                      onClick={() => {
                        if (l.trackStock && l.balance !== null && l.quantity + 1 > l.balance) {
                          toast.error(t('pos.outOfStockItem', { name: l.name, qty: l.balance }))
                          return
                        }
                        setCart((prev) =>
                          prev.map((x) => (x.productId === l.productId ? { ...x, quantity: x.quantity + 1 } : x))
                        )
                      }}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                  <Money value={l.unitPrice * l.quantity} className="w-20 text-end text-sm font-bold" />
                </div>
              ))}
            </div>
          )}

          {/* الخصم والمجاميع */}
          {cart.length > 0 && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">{t('pos.discount')}</Label>
                <MoneyInput value={discount} onChange={setDiscount} />
              </div>
              <div className="space-y-1 border-t pt-3 text-sm">
                <div className="flex justify-between"><span>{t('pos.subtotal')}</span><Money value={subtotal} /></div>
                {(discount || 0) > 0 && <div className="flex justify-between"><span>{t('pos.discount')}</span><Money value={-(discount || 0)} /></div>}
                {tax > 0 && <div className="flex justify-between"><span>{t('pos.tax')}</span><Money value={tax} /></div>}
                <div className="flex justify-between text-lg font-bold"><span>{t('common.total')}</span><Money value={total} /></div>
              </div>
              <Button
                className="w-full gap-2 text-base font-bold"
                disabled={checkout.isPending}
                onClick={() => {
                  setPayAmount(total)
                  setPayMethod('CASH')
                  setPayOpen(true)
                }}
              >
                <ShoppingBag className="size-5" />
                {t('pos.payNow')}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* حوار الدفع */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('pos.pay')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm">
              <span>{t('common.total')}</span>
              <Money value={total} className="text-base font-bold" />
            </div>
            <div className="space-y-1.5">
              <Label>{t('pos.amountReceived')}</Label>
              <MoneyInput value={payAmount} onChange={setPayAmount} />
              {(payAmount ?? 0) < total && (
                <p className="text-xs text-amber-700">{t('pos.partialPayment')}</p>
              )}
              {(payAmount ?? 0) < total && !customerId && (
                <p className="text-xs text-destructive">{t('common.customer')} — {t('prescriptions.selectCustomer')}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>{t('pos.selectPayment')}</Label>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <Button
                    key={m}
                    size="sm"
                    variant={payMethod === m ? 'default' : 'outline'}
                    onClick={() => setPayMethod(m as 'CASH')}
                  >
                    {t(`pos.method.${m}` as never)}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => checkout.mutate()}
              disabled={
                checkout.isPending ||
                (payAmount ?? 0) <= 0 ||
                ((payAmount ?? 0) < total && !customerId)
              }
            >
              {checkout.isPending ? t('common.saving') : t('pos.payNow')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* تم البيع */}
      <Dialog open={!!done} onOpenChange={(o) => !o && setDone(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700">
              <StatusBadge label={t('pos.saleCompleted')} tone="success" />
            </DialogTitle>
          </DialogHeader>
          {done && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">{t('pos.saleCompletedHint')}</p>
              <div className="flex justify-between"><span>{t('pos.saleNumber')}</span><span className="font-mono" dir="ltr">{done.sale.saleNumber}</span></div>
              <div className="flex justify-between"><span>{t('invoices.invoiceNumber')}</span><span className="font-mono" dir="ltr">{done.invoice.invoiceNumber}</span></div>
              <div className="flex justify-between font-bold"><span>{t('common.total')}</span><Money value={done.sale.totalAmount} /></div>
              {done.remaining > 0 && (
                <div className="flex justify-between text-amber-700"><span>{t('pos.remaining')}</span><Money value={done.remaining} /></div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDone(null)}>{t('pos.newSale')}</Button>
            <Button onClick={printDone} className="gap-1.5">
              <Printer className="size-4" />
              {t('pos.printReceipt')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
