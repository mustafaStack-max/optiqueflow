'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Languages, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'
import { api, ApiClientError } from '@/lib/api-client'
import { TaglineReveal } from './shared/tagline-reveal'

/** علامة النظارة — SVG مخصص بخط متناسق مع المنظومة */
function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <circle cx="21" cy="35" r="9.5" />
        <circle cx="43" cy="35" r="9.5" />
        <path d="M30.5 35c.8-1.6 2.2-1.6 3 0" />
        <path d="M11.5 33.5 9 26" />
        <path d="M52.5 33.5 55 26" />
      </g>
      <circle cx="21" cy="35" r="3.5" fill="#2dd4bf" />
      <circle cx="43" cy="35" r="3.5" fill="#2dd4bf" />
    </svg>
  )
}

export function LoginScreen({ onLoggedIn }: { onLoggedIn: () => void }) {
  const { t, lang, setLang } = useI18n()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)

  // من يفضّل تقليل الحركة: يبقى الفيديو على إطاره الثابت
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (mq.matches) videoRef.current?.pause()
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) videoRef.current?.pause()
      else videoRef.current?.play().catch(() => {})
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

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

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#0c3d3d]">
      {/* الخلفية السينمائية — فيديو المفهوم */}
      <video
        ref={videoRef}
        className="absolute inset-0 size-full object-cover"
        src="/media/concept.mp4"
        poster="/media/poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
      />
      {/* طبقة تعتيم مسطحة لسلامة القراءة */}
      <div className="absolute inset-0 bg-black/70" aria-hidden="true" />

      {/* مبدّل اللغة — يطفو على الحافة */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
        className="absolute top-4 end-4 z-20 gap-1.5 rounded-full border border-white/20 bg-white/15 text-white backdrop-blur-md hover:bg-white/25 hover:text-white"
      >
        <Languages className="size-4" />
        <span className="button-sm">{lang === 'ar' ? 'FR' : 'عربية'}</span>
      </Button>

      {/* العمود الرئيسي */}
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="flex w-full flex-col items-center gap-6">
          {/* العلامة */}
          <div className="flex animate-in fade-in slide-in-from-bottom-4 flex-col items-center gap-3 duration-700 ease-brand fill-mode-backwards">
            <div className="rounded-2xl border border-white/20 bg-white/15 p-3.5 backdrop-blur-md">
              <BrandMark className="size-10 text-white" />
            </div>
            <p className="caption-3 tracking-[0.22em] text-white/85 uppercase" dir="ltr">
              OptiqueFlow
            </p>
          </div>

          {/* العنوان — كسر السطر عند نقطة معنى */}
          <div className="animate-in fade-in slide-in-from-bottom-4 space-y-3 text-center duration-700 ease-brand fill-mode-backwards [animation-delay:100ms]">
            <h1 className="text-hero-gradient heading-4 [text-shadow:0_2px_16px_rgba(0,0,0,0.5)] sm:heading-3">
              {t('auth.heroLine1')}
              <br />
              {t('auth.heroLine2')}
            </h1>
            <p className="body-5 text-white/70">{t('auth.heroSub')}</p>
          </div>

          {/* بطاقة الدخول الزجاجية */}
          <Card className="animate-in fade-in slide-in-from-bottom-4 w-full border-white/15 bg-black/30 shadow-2xl backdrop-blur-2xl duration-700 ease-brand fill-mode-backwards [animation-delay:200ms]">
            <CardContent className="p-6">
              <h2 className="heading-6 text-center text-white">{t('auth.login')}</h2>
              <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  submit(username, password)
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="username" className="title-4 text-white/85">
                    {t('auth.username')}
                  </Label>
                  <Input
                    id="username"
                    autoComplete="username"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-11 rounded-lg border-white/20 bg-black/35 text-white transition-colors duration-300 ease-brand placeholder:text-white/35 focus-visible:border-white/40 focus-visible:ring-white/25"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password" className="title-4 text-white/85">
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
                      className="h-11 rounded-lg border-white/20 bg-black/35 pe-11 text-white transition-colors duration-300 ease-brand placeholder:text-white/35 focus-visible:border-white/40 focus-visible:ring-white/25"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-white/55 transition-colors duration-300 ease-brand hover:text-white"
                      aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={busy}
                  className="button-md h-11 w-full rounded-lg transition-transform duration-300 ease-brand hover:bg-primary/90 active:scale-[0.98]"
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
            <TaglineReveal text={t('auth.revealTagline')} className="body-5 max-w-md" />
          </div>
        </div>
      </main>

      {/* شريط سفلي مثبّت */}
      <footer className="relative z-10 px-4 pb-6 pt-8 text-center">
        <p className="caption-5 text-white/45">{t('auth.footerNote')}</p>
      </footer>
    </div>
  )
}
