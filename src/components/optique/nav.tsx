'use client'

import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard, Users, FileHeart, Glasses, Boxes, Package,
  ShoppingCart, Receipt, Truck, ClipboardList, Wallet, BarChart3,
  RefreshCcw, UserCog, Settings, Menu, LogOut, KeyRound, Languages,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import { api } from '@/lib/api-client'
import { can, useSession, type SessionUser } from './auth-context'
import { cn } from '@/lib/utils'
import { displayDateTime } from '@/lib/tz'

export type SectionId =
  | 'dashboard' | 'customers' | 'prescriptions' | 'orders' | 'products'
  | 'inventory' | 'pos' | 'invoices' | 'suppliers' | 'purchases'
  | 'cash' | 'reports' | 'sync' | 'staff' | 'settings'

type NavItem = {
  id: SectionId
  labelKey: string
  icon: React.ReactNode
  perm: string | string[]
  group: 'work' | 'management' | 'system'
}

const NAV: NavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: <LayoutDashboard className="size-4" />, perm: 'reports.read', group: 'work' },
  { id: 'customers', labelKey: 'nav.customers', icon: <Users className="size-4" />, perm: 'customers.read', group: 'work' },
  { id: 'prescriptions', labelKey: 'nav.prescriptions', icon: <FileHeart className="size-4" />, perm: 'prescriptions.read', group: 'work' },
  { id: 'orders', labelKey: 'nav.orders', icon: <Glasses className="size-4" />, perm: 'orders.read', group: 'work' },
  { id: 'pos', labelKey: 'nav.pos', icon: <ShoppingCart className="size-4" />, perm: 'sales.create', group: 'work' },
  { id: 'invoices', labelKey: 'nav.invoices', icon: <Receipt className="size-4" />, perm: 'invoices.read', group: 'work' },
  { id: 'products', labelKey: 'nav.products', icon: <Package className="size-4" />, perm: 'products.read', group: 'management' },
  { id: 'inventory', labelKey: 'nav.inventory', icon: <Boxes className="size-4" />, perm: 'inventory.read', group: 'management' },
  { id: 'suppliers', labelKey: 'nav.suppliers', icon: <Truck className="size-4" />, perm: 'suppliers.read', group: 'management' },
  { id: 'purchases', labelKey: 'nav.purchases', icon: <ClipboardList className="size-4" />, perm: 'purchases.read', group: 'management' },
  { id: 'cash', labelKey: 'nav.cash', icon: <Wallet className="size-4" />, perm: ['cash.open', 'cash.close', 'cash.expenses'], group: 'management' },
  { id: 'reports', labelKey: 'nav.reports', icon: <BarChart3 className="size-4" />, perm: 'reports.read', group: 'management' },
  { id: 'sync', labelKey: 'nav.sync', icon: <RefreshCcw className="size-4" />, perm: 'sync.manage', group: 'system' },
  { id: 'staff', labelKey: 'nav.staff', icon: <UserCog className="size-4" />, perm: 'staff.manage', group: 'system' },
  { id: 'settings', labelKey: 'nav.settings', icon: <Settings className="size-4" />, perm: 'settings.manage', group: 'system' },
]

function canAny(user: SessionUser, perm: string | string[]): boolean {
  if (Array.isArray(perm)) return perm.some((p) => can(user, p))
  return can(user, perm)
}

export function Sidebar({
  active,
  onNavigate,
  user,
  storeName,
}: {
  active: SectionId
  onNavigate: (id: SectionId) => void
  user: SessionUser
  storeName: string
}) {
  const { t } = useI18n()
  const items = useMemo(() => NAV.filter((n) => canAny(user, n.perm)), [user])
  const groups: { key: 'work' | 'management' | 'system'; label: string }[] = [
    { key: 'work', label: t('nav.work') },
    { key: 'management', label: t('nav.management') },
    { key: 'system', label: t('nav.system') },
  ]

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-4">
        <div className="rounded-xl bg-primary p-2">
          <Glasses className="size-5 text-primary-foreground" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-card-foreground">OptiqueFlow</p>
          <p className="truncate text-xs text-muted-foreground">{storeName}</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto scrollbar-thin p-3">
        {groups.map((g) => {
          const groupItems = items.filter((i) => i.group === g.key)
          if (!groupItems.length) return null
          return (
            <div key={g.key} className="mb-4">
              <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70">
                {g.label}
              </p>
              <div className="space-y-0.5">
                {groupItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                      active === item.id
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    {item.icon}
                    <span className="truncate">{t(item.labelKey as never)}</span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </nav>
    </div>
  )
}

type SyncStatus = { pending: number; dbOk: boolean }

export function Topbar({
  onToggleSidebar,
  onOpenPassword,
}: {
  onToggleSidebar: () => void
  onOpenPassword: () => void
}) {
  const { t, lang, setLang } = useI18n()
  const { session, logout } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)

  const sync = useQuery<SyncStatus>({
    queryKey: ['sync-chip'],
    queryFn: () => api.get<SyncStatus>('/api/sync/status'),
    refetchInterval: 60_000,
    enabled: !!session,
  })

  const pending = sync.data?.pending ?? 0

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card/80 px-3 backdrop-blur sm:px-5">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onToggleSidebar} aria-label="menu">
        <Menu className="size-5" />
      </Button>

      <div className="flex-1" />

      {/* شارة المزامنة */}
      <div
        className={cn(
          'hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:flex',
          pending > 0
            ? 'border-amber-500/30 bg-amber-500/10 text-amber-700'
            : 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700'
        )}
        title={t('dashboard.localMode')}
      >
        <span className={cn('size-2 rounded-full', pending > 0 ? 'bg-amber-500' : 'bg-emerald-500')} />
        <span className="tabular">
          {t('dashboard.pendingSync')}: {pending}
        </span>
      </div>

      <Button variant="ghost" size="sm" onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')} className="gap-1.5 font-semibold">
        <Languages className="size-4" />
        <span className="hidden sm:inline">{lang === 'ar' ? 'FR' : 'عربية'}</span>
      </Button>

      {/* قائمة المستخدم */}
      <div className="relative">
        <button
          onClick={() => setMenuOpen((s) => !s)}
          className="flex items-center gap-2 rounded-full border bg-muted/50 py-1 ps-1 pe-3 hover:bg-accent"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {session?.user.fullName?.[0] || '؟'}
          </span>
          <span className="hidden max-w-[120px] truncate text-sm font-medium sm:block">
            {session?.user.fullName}
          </span>
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
            <div className="absolute end-0 top-full z-50 mt-1 w-56 rounded-xl border bg-popover p-1.5 shadow-lg">
              <div className="border-b px-3 py-2">
                <p className="truncate text-sm font-semibold">{session?.user.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {session?.user.username} · {displayDateTime(new Date(), lang)}
                </p>
              </div>
              <button
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenPassword()
                }}
              >
                <KeyRound className="size-4" />
                {t('auth.changePassword')}
              </button>
              <button
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                onClick={() => {
                  setMenuOpen(false)
                  logout()
                }}
              >
                <LogOut className="size-4" />
                {t('auth.logout')}
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  )
}
