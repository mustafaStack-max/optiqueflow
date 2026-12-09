'use client'

import React, { useState } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Languages, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'
import { api, ApiClientError } from '@/lib/api-client'
import { TaglineReveal } from './shared/tagline-reveal'
import { BrandMark } from './shared/brand-mark'
import { ThemeToggle } from './shared/theme-toggle'

/**
 * شاشة الدخول — تصميم أتيليه فاخر بلا فيديو: كريم دافئ، حبر كحلي، لمسات ذهبية،
 * وخط Amiri للعناوين. علامة مائية كبيرة تعطي عمقاً بدل الخلفية السينمائية.
 */
export function LoginScreen({
  onLoggedIn,
  onBack,
}: {
  onLoggedIn: () => void
  onBack?: () => void
}) {
  const { t, lang, setLang, isRTL } = useI18n()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (u: string, p: string) => {
    if (busy) return
    setBusy(true)
    try {
      await api.post('/api/auth/login', { username: u.trim(), password: p })
      onLoggedIn()
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : 'تعذر تسجيل الدخول'
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  const BackIcon = isRTL ? ArrowRight : ArrowLeft

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-cream text-ink">
      {/* العلامة المائية — نظارة ضخمة بلمسة ذهبية شفافة بدل الفيديو */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <BrandMark className="size-[440px] text-gold opacity-[0.06] dark:opacity-[0.05]" />
      </div>
      {/* خط ذهبي رفيع أعلى الصفحة */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gold/70" />

      {/* الشريط العلوي — رجوع يساراً وأدوات يميناً (حسب الاتجاه) */}
      <div className="absolute inset-x-0 top-4 z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-4">
        {onBack ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="gap-1.5 rounded-full border border-ink/10 bg-card text-ink/75 hover:bg-ink/5 hover:text-ink"
          >
            <BackIcon className="size-4" aria-hidden="true" />
            <span className="button-sm">{t('auth.backToStore')}</span>
          </Button>
        ) : (
          <span aria-hidden="true" />
        )}
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
            className="flex size-9 items-center justify-center rounded-full border border-ink/10 bg-card text-ink/70 transition-colors duration-300 ease-brand hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            aria-label={lang === 'ar' ? 'Français' : 'العربية'}
          >
            <Languages className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* العمود الرئيسي */}
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16">
        <div className="flex w-full flex-col items-center gap-6">
          {/* العلامة */}
          <div className="flex animate-in fade-in slide-in-from-bottom-4 flex-col items-center gap-3 duration-700 ease-brand fill-mode-backwards">
            <div className="rounded-2xl border border-gold/30 bg-gold/10 p-3.5">
              <BrandMark className="size-10 text-gold" />
            </div>
            <p className="font-display title-1 tracking-wide text-ink" dir="ltr">
              OptiqueFlow
            </p>
          </div>

          {/* العنوان — تدرج الحبر في الوضع الفاتح (B5) */}
          <div className="animate-in fade-in slide-in-from-bottom-4 space-y-3 text-center duration-700 ease-brand fill-mode-backwards [animation-delay:100ms]">
            <h1 className="text-hero-gradient-ink font-display heading-4 sm:heading-3">
              {t('auth.panelTitle')}
            </h1>
            <p className="body-5 max-w-xs text-ink/60">{t('auth.panelSub')}</p>
          </div>

          {/* بطاقة الدخول */}
          <Card className="animate-in fade-in slide-in-from-bottom-4 w-full border-ink/8 bg-card shadow-xl shadow-ink/5 duration-700 ease-brand fill-mode-backwards [animation-delay:200ms] dark:border-white/10">
            <CardContent className="p-6">
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  submit(username, password)
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="username" className="title-4 text-ink/80">
                    {t('auth.username')}
                  </Label>
                  <Input
                    id="username"
                    autoComplete="username"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-11 rounded-lg bg-background transition-colors duration-300 ease-brand focus-visible:border-gold focus-visible:ring-gold/25"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password" className="title-4 text-ink/80">
                    {t('auth.password')}
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 rounded-lg bg-background pe-11 transition-colors duration-300 ease-brand focus-visible:border-gold focus-visible:ring-gold/25"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-ink/45 transition-colors duration-300 ease-brand hover:text-ink"
                      aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={busy}
                  className="button-md h-11 w-full rounded-full border border-gold/50 bg-ink text-cream transition-transform duration-300 ease-brand hover:opacity-90 active:scale-[0.98]"
                >
                  {busy ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin" />
                      {t('auth.signingIn')}
                    </span>
                  ) : (
                    t('auth.login')
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* سطر الشعار — يتفعّل كلمة بكلمة */}
          <div className="animate-in fade-in duration-700 ease-brand fill-mode-backwards [animation-delay:300ms]">
            <TaglineReveal
              tone="on-surface"
              text={t('auth.revealTagline')}
              className="body-5 max-w-md"
            />
          </div>
        </div>
      </main>

      {/* شريط سفلي مثبّت */}
      <footer className="relative z-10 px-4 pb-6 pt-8 text-center">
        <p className="caption-4 text-ink/45">{t('auth.footerNote')}</p>
      </footer>
    </div>
  )
}
