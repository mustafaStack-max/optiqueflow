'use client'

import React, { useState } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Sidebar, Topbar, type SectionId } from './nav'
import { useSession } from './auth-context'
import { useI18n } from '@/lib/i18n'
import { PageLoader } from './shared/states'

export function Shell({
  active,
  onNavigate,
  onOpenPassword,
  children,
}: {
  active: SectionId
  onNavigate: (id: SectionId) => void
  onOpenPassword: () => void
  children: React.ReactNode
}) {
  const { session } = useSession()
  const { t, lang } = useI18n()
  const [mobileOpen, setMobileOpen] = useState(false)

  if (!session) return <PageLoader />

  return (
    <div className="flex min-h-dvh bg-background">
      {/* الشريط الجانبي — ثابت على الشاشات الكبيرة */}
      <aside className="hidden w-60 shrink-0 border-e bg-card lg:block">
        <Sidebar
          active={active}
          onNavigate={onNavigate}
          user={session.user}
          storeName={session.store.name}
        />
      </aside>

      {/* الشريط الجانبي — درج كامل الارتفاع على الجوال، من جهة القراءة */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side={lang === 'ar' ? 'right' : 'left'}
          className="w-64 gap-0 bg-background/95 p-0 backdrop-blur-xl"
        >
          <SheetTitle className="sr-only">{t('nav.work')}</SheetTitle>
          <Sidebar
            active={active}
            onNavigate={(id) => {
              onNavigate(id)
              setMobileOpen(false)
            }}
            user={session.user}
            storeName={session.store.name}
            stagger
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          sidebarOpen={mobileOpen}
          onToggleSidebar={() => setMobileOpen((s) => !s)}
          onOpenPassword={onOpenPassword}
        />
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
