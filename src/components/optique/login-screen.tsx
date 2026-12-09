'use client'

import React, { useState } from 'react'
import { Eye, EyeOff, Glasses, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'
import { api, ApiClientError } from '@/lib/api-client'

export function LoginScreen({ onLoggedIn }: { onLoggedIn: () => void }) {
  const { t, lang, setLang } = useI18n()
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

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-950 p-4">
      {/* زخرفة خلفية هادئة */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]">
        <svg className="absolute -top-24 -start-24 size-96 text-white" viewBox="0 0 100 100" fill="currentColor">
          <circle cx="30" cy="35" r="22" />
          <circle cx="70" cy="35" r="22" />
          <path d="M52 35 q4 14 0 22 h-4 q-4 -8 0 -22" />
        </svg>
        <svg className="absolute -bottom-32 -end-32 size-[28rem] text-white" viewBox="0 0 100 100" fill="currentColor">
          <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="50" cy="50" r="28" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <Glasses className="size-10 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">{t('auth.appName')}</h1>
            <p className="mt-1 text-sm text-teal-100/80">{t('auth.appTagline')}</p>
          </div>
        </div>

        <Card className="border-white/20 bg-white/95 shadow-2xl backdrop-blur">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-card-foreground">{t('auth.login')}</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
                className="gap-1 font-semibold"
              >
                <span className="text-xs">{lang === 'ar' ? 'FR' : 'عربية'}</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                submit(username, password)
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="username">{t('auth.username')}</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">{t('auth.password')}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pe-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? 'hide' : 'show'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full font-semibold" disabled={busy}>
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
      </div>
    </div>
  )
}
