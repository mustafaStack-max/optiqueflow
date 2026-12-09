'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard, Users, FileHeart, Glasses, Boxes, Package,
  ShoppingCart, Receipt, Truck, ClipboardList, Wallet, BarChart3,
  RefreshCcw, UserCog, Settings, LogOut, KeyRound, Languages,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import { api } from '@/lib/api-client'
import { can, useSession, type SessionUser } from './auth-context'
import { cn } from '@/lib/utils'
import { displayDateTime } from '@/lib/tz'
import { BrandMark } from './shared/brand-mark'
import { ThemeToggle } from './shared/theme-toggle'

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
  stagger = false,
}: {
  active: SectionId
  onNavigate: (id: SectionId) => void
  user: SessionUser
  storeName: string
  /** تفعيل متتابع لعناصر القائمة — عند فتح درج الجوال فقط */
  stagger?: boolean
}) {
  const { t } = useI18n()
  const items = useMemo(() => NAV.filter((n) => canAny(user, n.perm)), [user])
  const groups: { key: 'work' | 'management' | 'system'; label: string }[] = [
    { key: 'work', label: t('nav.work') },
    { key: 'management', label: t('nav.management') },
    { key: 'system', label: t('nav.system') },
  ]

  let order = 0

  return (
    <div className="flex h-full flex-col">
      {/* العلامة */}
      <div className="flex items-center gap-3 px-4 py-4">
        <div className="shrink-0 rounded-xl bg-primary p-2 text-primary-foreground shadow-sm">
          <BrandMark className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="title-3 truncate text-card-foreground">OptiqueFlow</p>
          <p className="caption-5 truncate text-muted-foreground">{storeName}</p>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-3" aria-label={t('nav.work')}>
        {groups.map((g) => {
          const groupItems = items.filter((i) => i.group === g.key)
          if (!groupItems.length) return null
          return (
            <div key={g.key} className="mb-4 last:mb-0">
              <p className="caption-4 mb-1.5 px-3 uppercase tracking-wide text-muted-foreground/70">
                {g.label}
              </p>
              <div className="space-y-0.5">
                {groupItems.map((item) => {
                  const isActive = active === item.id
                  return (
                    <button
                      key={item.id}
                      onClick={() => onNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      style={
                        stagger
                          ? {
                              animationDelay: `${Math.min(order++ * 28, 400)}ms`,
                            }
                          : undefined
                      }
                      className={cn(
                        'relative flex h-11 w-full items-center gap-3 rounded-lg px-3 text-start outline-offset-2 transition-colors duration-300 ease-brand',
                        stagger &&
                          'animate-in fade-in slide-in-from-bottom-6 fill-mode-backwards duration-500 ease-brand',
                        isActive
                          ? 'bg-primary/10 text-primary'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground active:scale-[0.99]'
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute start-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-primary"
                        />
                      )}
                      <span className={cn('shrink-0 transition-transform duration-300 ease-brand', isActive && 'scale-110')}>
                        {item.icon}
                      </span>
                      <span className={cn('title-4 truncate', isActive && 'font-semibold')}>{t(item.labelKey as never)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>
    </div>
  )
}

/** زر القائمة — خطّان يتحوّلان بين حالتي الفتح والإغلاق */
function MenuToggle({ open }: { open: boolean }) {
  return (
    <span className="relative flex size-5 items-center justify-center" aria-hidden="true">
      <span
        className={cn(
          'absolute h-0.5 w-5 rounded-full bg-current transition-all duration-300 ease-brand',
          open ? 'rotate-45' : '-translate-y-[3.5px] rotate-0'
        )}
      />
      <span
        className={cn(
          'absolute h-0.5 w-5 rounded-full bg-current transition-all duration-300 ease-brand',
          open ? '-rotate-45' : 'translate-y-[3.5px] rotate-0'
        )}
      />
    </span>
  )
}

type SyncStatus = { pending: number; dbOk: boolean }

export function Topbar({
  sidebarOpen,
  onToggleSidebar,
  onOpenPassword,
}: {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  onOpenPassword: () => void
}) {
  const { t, lang, setLang } = useI18n()
  const { session, logout } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const sync = useQuery<SyncStatus>({
    queryKey: ['sync-chip'],
    queryFn: () => api.get<SyncStatus>('/api/sync/status'),
    refetchInterval: 60_000,
    enabled: !!session,
  })

  const pending = sync.data?.pending ?? 0

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card/70 px-3 backdrop-blur-lg sm:px-5">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onToggleSidebar}
        aria-label={t('nav.work')}
        aria-expanded={sidebarOpen}
      >
        <MenuToggle open={sidebarOpen} />
      </Button>

      <div className="flex-1" />

      {/* شارة المزامنة */}
      <div
        className={cn(
          'caption-4 hidden items-center gap-1.5 rounded-full border px-3 py-1 sm:flex',
          pending > 0
            ? 'border-amber-500/30 bg-amber-500/10 text-amber-700'
            : 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700'
        )}
        title={t('dashboard.localMode')}
      >
        <span
          className={cn(
            'size-2 rounded-full',
            pending > 0 ? 'bg-amber-500' : 'bg-emerald-500'
          )}
        />
        <span className="tabular">
          {t('dashboard.pendingSync')}: {pending}
        </span>
      </div>

      <ThemeToggle className="size-8" />

      <Button
        variant="ghost"
        size="sm"
        onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
        className="gap-1.5"
      >
        <Languages className="size-4" />
        <span className="button-sm hidden sm:inline">{lang === 'ar' ? 'FR' : 'عربية'}</span>
      </Button>

      {/* قائمة المستخدم */}
      <div ref={menuRef} className="relative">
        <button
          onClick={() => setMenuOpen((s) => !s)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="flex items-center gap-2 rounded-full border bg-background py-1 ps-1 pe-3 transition-colors duration-300 ease-brand hover:bg-accent"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {session?.user.fullName?.[0] || '؟'}
          </span>
          <span className="title-4 hidden max-w-[120px] truncate sm:block">
            {session?.user.fullName}
          </span>
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
            <div
              role="menu"
              className="animate-in fade-in zoom-in-95 absolute end-0 top-full z-50 mt-1.5 w-56 rounded-xl border bg-popover p-1.5 shadow-lg fill-mode-backwards duration-300 ease-brand"
            >
              <div className="px-3 py-2.5">
                <p className="title-4 truncate font-semibold">{session?.user.fullName}</p>
                <p className="caption-5 truncate text-muted-foreground">
                  {session?.user.username} · {displayDateTime(new Date(), lang)}
                </p>
              </div>
              <button
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-start transition-colors duration-300 ease-brand hover:bg-accent"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenPassword()
                }}
              >
                <KeyRound className="size-4" />
                <span className="title-4">{t('auth.changePassword')}</span>
              </button>
              <button
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-start text-destructive transition-colors duration-300 ease-brand hover:bg-destructive/10"
                onClick={() => {
                  setMenuOpen(false)
                  logout()
                }}
              >
                <LogOut className="size-4" />
                <span className="title-4">{t('auth.logout')}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  )
}
