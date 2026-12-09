'use client'

import React, { useState } from 'react'
import { Providers } from './providers'
import { useSession, can } from './auth-context'
import { LoginScreen } from './login-screen'
import { Shell } from './shell'
import { PageLoader } from './shared/states'
import { Storefront } from './public/storefront'
import { ChangePasswordDialog } from './sections/settings'
import type { SectionId } from './nav'

import { DashboardSection } from './sections/dashboard'
import { CustomersSection } from './sections/customers'
import { PrescriptionsSection } from './sections/prescriptions'
import { OrdersSection } from './sections/orders'
import { ProductsSection } from './sections/products'
import { InventorySection } from './sections/inventory'
import { PosSection } from './sections/pos'
import { InvoicesSection } from './sections/invoices'
import { SuppliersSection } from './sections/suppliers'
import { PurchasesSection } from './sections/purchases'
import { CashSection } from './sections/cash'
import { ReportsSection } from './sections/reports'
import { SyncSection } from './sections/sync-center'
import { StaffSection } from './sections/staff'
import { SettingsSection } from './sections/settings'

function UserArea({
  session,
}: {
  session: NonNullable<ReturnType<typeof useSession>['session']>
}) {
  const [section, setSection] = useState<SectionId>(() => {
    const u = session.user
    if (can(u, 'reports.read')) return 'dashboard'
    if (can(u, 'sales.create')) return 'pos'
    if (can(u, 'customers.read')) return 'customers'
    if (can(u, 'orders.read')) return 'orders'
    return 'pos'
  })
  const [passwordOpen, setPasswordOpen] = useState(false)

  const navigate = (id: SectionId) => {
    setSection(id)
    window.scrollTo({ top: 0 })
  }

  return (
    <Shell active={section} onNavigate={navigate} onOpenPassword={() => setPasswordOpen(true)}>
      {section === 'dashboard' && <DashboardSection onNavigate={navigate} />}
      {section === 'customers' && <CustomersSection />}
      {section === 'prescriptions' && <PrescriptionsSection />}
      {section === 'orders' && <OrdersSection />}
      {section === 'products' && <ProductsSection />}
      {section === 'inventory' && <InventorySection />}
      {section === 'pos' && <PosSection />}
      {section === 'invoices' && <InvoicesSection />}
      {section === 'suppliers' && <SuppliersSection />}
      {section === 'purchases' && <PurchasesSection />}
      {section === 'cash' && <CashSection />}
      {section === 'reports' && <ReportsSection />}
      {section === 'sync' && <SyncSection />}
      {section === 'staff' && <StaffSection />}
      {section === 'settings' && <SettingsSection />}
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </Shell>
  )
}

/**
 * واجهة الزائر غير المسجّل: المتجر افتراضياً، وزر «دخول النظام» يقود إلى شاشة الدخول.
 */
function PublicEntry({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [view, setView] = useState<'store' | 'login'>('store')

  if (view === 'login') {
    return <LoginScreen onLoggedIn={onLoggedIn} onBack={() => setView('store')} />
  }
  return <Storefront onLogin={() => setView('login')} />
}

function AppInner() {
  const { session, status, refetch } = useSession()

  if (status === 'loading') return <PageLoader />
  if (status === 'anon') return <PublicEntry onLoggedIn={() => refetch()} />
  if (!session) return <PageLoader />

  return <UserArea key={session.user.id} session={session} />
}

export default function OptiqueFlowApp() {
  return (
    <Providers>
      <AppInner />
    </Providers>
  )
}
