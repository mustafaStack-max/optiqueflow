'use client'

import React, { useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

/**
 * مبدّل الوضع الليلي — يعرف التركيب عبر useSyncExternalStore لتفادي تعارض الترطيب.
 * `variant="ghost"` شفاف للأسطح الداكنة، و`solid` للأسطح الفاتحة.
 */
const emptySubscribe = () => () => {}

export function ThemeToggle({
  className,
  variant = 'solid',
}: {
  className?: string
  variant?: 'solid' | 'ghost'
}) {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useI18n()
  // أثناء الترطيب: اللقطة الخادمية false ثم تصبح true بعد التركيب — بلا setState داخل effect
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  const dark = resolvedTheme === 'dark'

  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={t('store.theme.toggle')}
      title={t('store.theme.toggle')}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-full transition-colors duration-300 ease-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold active:scale-[0.96]',
        variant === 'ghost'
          ? 'border border-white/20 bg-white/15 text-white backdrop-blur-md hover:bg-white/25'
          : 'border border-ink/10 bg-card text-ink/70 hover:bg-ink/5 hover:text-ink',
        className
      )}
    >
      {mounted ? (
        dark ? (
          <Sun className="size-4" aria-hidden="true" />
        ) : (
          <Moon className="size-4" aria-hidden="true" />
        )
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </button>
  )
}
