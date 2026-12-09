'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { LockOpen, Lock, ArrowDownToLine, ArrowUpFromLine, Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { can, useSession } from '../auth-context'
import { Money, MoneyInput } from '../shared/money'
import { SectionHeader, KpiCard, StatusBadge } from '../shared/ui'
import { EmptyState } from '../shared/states'
import { displayDateTime } from '@/lib/tz'
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/lib/constants'

type CashSession = {
  id: string
  openedAt: string
  openingBalance: number
  expectedBalance: number
  totalIn: number
  totalOut: number
  status: string
  movements: {
    id: string
    movementType: string
    amount: number
    reason: string | null
    createdAt: string
  }[]
}

export function CashSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()

  const [openForm, setOpenForm] = useState({ open: false, openingBalance: null as number | null })
  const [closeForm, setCloseForm] = useState({ open: false, actual: null as number | null })
  const [movementForm, setMovementForm] = useState({
    open: false,
    type: 'EXPENSE' as 'EXPENSE' | 'DEPOSIT' | 'WITHDRAWAL' | 'ADJUSTMENT',
    amount: null as number | null,
    reason: '',
  })
  const [expenseForm, setExpenseForm] = useState({
    open: false,
    category: 'AUTRE',
    description: '',
    amount: null as number | null,
    method: 'CASH' as const,
  })

  const cash = useQuery<{ cashSession: CashSession | null; history: { id: string; openedAt: string; closedAt: string; expectedBalance: number | null; actualBalance: number | null; variance: number | null }[] }>({
    queryKey: ['cash-current'],
    queryFn: () => api.get('/api/cash-sessions/current'),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['cash-current'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const openSession = useMutation({
    mutationFn: () => api.post('/api/cash-sessions/open', { openingBalance: openForm.openingBalance ?? 0 }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setOpenForm({ open: false, openingBalance: null })
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const closeSession = useMutation({
    mutationFn: () => api.post(`/api/cash-sessions/${cash.data?.cashSession?.id}/close`, { actualBalance: closeForm.actual ?? 0 }),
    onSuccess: (res) => {
      const variance = (res as { variance?: number }).variance
      toast.success(
        variance === 0
          ? `${t('common.saved')} — ${t('cash.varianceOk')}`
          : `${t('common.saved')} — ${t('cash.variance')}: ${((variance ?? 0) / 100).toFixed(2)}`
      )
      setCloseForm({ open: false, actual: null })
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const addMovement = useMutation({
    mutationFn: () =>
      api.post('/api/cash-sessions/movement', {
        movementType: movementForm.type,
        amount: movementForm.amount,
        reason: movementForm.reason,
      }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setMovementForm({ open: false, type: 'EXPENSE', amount: null, reason: '' })
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const addExpense = useMutation({
    mutationFn: () =>
      api.post('/api/expenses', {
        category: expenseForm.category,
        description: expenseForm.description,
        amount: expenseForm.amount,
        paymentMethod: expenseForm.method,
      }),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setExpenseForm({ open: false, category: 'AUTRE', description: '', amount: null, method: 'CASH' })
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const s = cash.data?.cashSession

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t('cash.title')}
        subtitle={t('cash.cashOnly')}
        actions={
          <div className="flex flex-wrap gap-2">
            {!s && can(session?.user, 'cash.open') && (
              <Button onClick={() => setOpenForm({ open: true, openingBalance: null })} className="gap-1.5">
                <LockOpen className="size-4" />
                {t('cash.open')}
              </Button>
            )}
            {s && can(session?.user, 'cash.expenses') && (
              <>
                <Button variant="outline" onClick={() => setExpenseForm({ ...expenseForm, open: true })} className="gap-1.5">
                  <Receipt className="size-4" />
                  {t('cash.addExpense')}
                </Button>
                <Button variant="outline" onClick={() => setMovementForm({ ...movementForm, type: 'DEPOSIT', open: true })} className="gap-1.5">
                  <ArrowDownToLine className="size-4" />
                  {t('cash.depositMoney')}
                </Button>
                <Button variant="outline" onClick={() => setMovementForm({ ...movementForm, type: 'WITHDRAWAL', open: true })} className="gap-1.5">
                  <ArrowUpFromLine className="size-4" />
                  {t('cash.withdrawMoney')}
                </Button>
              </>
            )}
            {s && can(session?.user, 'cash.close') && (
              <Button
                variant="destructive"
                onClick={() => setCloseForm({ open: true, actual: s.expectedBalance })}
                className="gap-1.5"
              >
                <Lock className="size-4" />
                {t('cash.close')}
              </Button>
            )}
          </div>
        }
      />

      {cash.isLoading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : !s ? (
        <EmptyState title={t('cash.noSession')} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label={t('cash.openingBalance')} value={<Money value={s.openingBalance} />} tone="neutral" />
            <KpiCard label={t('cash.todayIn')} value={<Money value={s.totalIn} />} tone="success" icon={<ArrowDownToLine className="size-5" />} />
            <KpiCard label={t('cash.todayOut')} value={<Money value={s.totalOut} />} tone="danger" icon={<ArrowUpFromLine className="size-5" />} />
            <KpiCard label={t('cash.expectedBalance')} value={<Money value={s.expectedBalance} />} tone="primary" />
          </div>

          <div className="rounded-xl border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h3 className="text-sm font-bold">{t('cash.movements')}</h3>
              <span className="text-xs text-muted-foreground">
                {t('cash.openedAt')}: {displayDateTime(s.openedAt, lang)}
              </span>
            </div>
            {s.movements.length === 0 ? (
              <EmptyState title={t('cash.noMovements')} />
            ) : (
              <ul className="max-h-96 divide-y overflow-y-auto scrollbar-thin">
                {s.movements.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusBadge
                        label={t(`cash.type.${m.movementType}` as never)}
                        tone={m.amount >= 0 ? 'success' : 'danger'}
                      />
                      <span className="truncate text-xs text-muted-foreground">
                        {m.reason || displayDateTime(m.createdAt, lang)}
                      </span>
                    </div>
                    <Money value={m.amount} className={m.amount >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-destructive'} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {/* الجلسات السابقة */}
      <div className="rounded-xl border bg-card shadow-sm">
        <p className="border-b px-4 py-2.5 text-sm font-bold">{t('cash.history')}</p>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-start">{t('cash.openedAt')}</th>
                <th className="px-4 py-2 text-start">{t('cash.closedAt')}</th>
                <th className="px-4 py-2 text-start">{t('cash.expectedBalance')}</th>
                <th className="px-4 py-2 text-start">{t('cash.actualBalance')}</th>
                <th className="px-4 py-2 text-start">{t('cash.variance')}</th>
              </tr>
            </thead>
            <tbody>
              {(cash.data?.history || []).map((h) => (
                <tr key={h.id} className="border-t">
                  <td className="px-4 py-2">{displayDateTime(h.openedAt, lang)}</td>
                  <td className="px-4 py-2">{displayDateTime(h.closedAt, lang)}</td>
                  <td className="px-4 py-2"><Money value={h.expectedBalance} /></td>
                  <td className="px-4 py-2"><Money value={h.actualBalance} /></td>
                  <td className="px-4 py-2">
                    <Money value={h.variance} className={h.variance === 0 ? 'font-bold text-emerald-700' : 'font-bold text-destructive'} />
                  </td>
                </tr>
              ))}
              {(cash.data?.history || []).length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">{t('common.noData')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* فتح الصندوق */}
      <Dialog open={openForm.open} onOpenChange={(o) => setOpenForm({ ...openForm, open: o })}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t('cash.open')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('cash.openingBalance')}</Label>
              <MoneyInput value={openForm.openingBalance} onChange={(v) => setOpenForm({ ...openForm, openingBalance: v })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenForm({ open: false, openingBalance: null })}>{t('common.cancel')}</Button>
            <Button onClick={() => openSession.mutate()} disabled={openSession.isPending}>{t('common.confirm')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* إغلاق الصندوق */}
      <Dialog open={closeForm.open} onOpenChange={(o) => setCloseForm({ ...closeForm, open: o })}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t('cash.close')}</DialogTitle></DialogHeader>
          {s && (
            <div className="space-y-3">
              <div className="flex justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <span>{t('cash.expectedBalance')}</span>
                <Money value={s.expectedBalance} className="font-bold" />
              </div>
              <div className="space-y-1.5">
                <Label>{t('cash.actualBalance')}</Label>
                <MoneyInput value={closeForm.actual} onChange={(v) => setCloseForm({ ...closeForm, actual: v })} />
              </div>
              {closeForm.actual !== null && (
                <p className={`text-sm ${s.expectedBalance - closeForm.actual === 0 ? 'text-emerald-700' : 'text-destructive'}`}>
                  {t('cash.variance')}: <Money value={closeForm.actual - s.expectedBalance} />
                </p>
              )}
              <p className="text-xs text-muted-foreground">{t('cash.closeConfirm')}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseForm({ open: false, actual: null })}>{t('common.cancel')}</Button>
            <Button variant="destructive" onClick={() => closeSession.mutate()} disabled={closeSession.isPending}>{t('common.confirm')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* حركة يدوية */}
      <Dialog open={movementForm.open} onOpenChange={(o) => setMovementForm({ ...movementForm, open: o })}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {movementForm.type === 'DEPOSIT' ? t('cash.depositMoney') : movementForm.type === 'WITHDRAWAL' ? t('cash.withdrawMoney') : t('cash.movements')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('common.amount')}</Label>
              <MoneyInput value={movementForm.amount} onChange={(v) => setMovementForm({ ...movementForm, amount: v })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.reason')}</Label>
              <Textarea rows={2} value={movementForm.reason} onChange={(e) => setMovementForm({ ...movementForm, reason: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovementForm({ ...movementForm, open: false })}>{t('common.cancel')}</Button>
            <Button
              onClick={() => addMovement.mutate()}
              disabled={addMovement.isPending || !movementForm.amount || movementForm.reason.trim().length < 3}
            >
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* مصروف */}
      <Dialog open={expenseForm.open} onOpenChange={(o) => setExpenseForm({ ...expenseForm, open: o })}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{t('cash.addExpense')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('cash.expenseCategory')}</Label>
              <Select value={expenseForm.category} onValueChange={(v) => setExpenseForm({ ...expenseForm, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>{t(`cash.expense.${c}` as never)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.description')}</Label>
              <Input value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.amount')}</Label>
              <MoneyInput value={expenseForm.amount} onChange={(v) => setExpenseForm({ ...expenseForm, amount: v })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('pos.selectPayment')}</Label>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <Button
                    key={m}
                    size="sm"
                    variant={expenseForm.method === m ? 'default' : 'outline'}
                    onClick={() => setExpenseForm({ ...expenseForm, method: m as 'CASH' })}
                  >
                    {t(`pos.method.${m}` as never)}
                  </Button>
                ))}
              </div>
              {expenseForm.method === 'CASH' && <p className="text-xs text-muted-foreground">{t('cash.expensePaidCash')}</p>}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExpenseForm({ ...expenseForm, open: false })}>{t('common.cancel')}</Button>
            <Button
              onClick={() => addExpense.mutate()}
              disabled={addExpense.isPending || !expenseForm.amount || expenseForm.description.trim().length < 2}
            >
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
