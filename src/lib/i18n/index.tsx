'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ar, type Dict } from './ar'
import { fr } from './fr'

export type Lang = 'ar' | 'fr'

const DICTS: Record<Lang, Dict> = { ar, fr }

type I18nContextType = {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: keyof Dict, vars?: Record<string, string | number>) => string
  isRTL: boolean
}

const I18nContext = createContext<I18nContextType | null>(null)

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ar')

  // استرجاع اللغة المحفوظة بعد الترطيب — تجنّب تعارض SSR
  useEffect(() => {
    const saved = localStorage.getItem('of-lang')
    if (saved === 'fr' || saved === 'ar') {
      queueMicrotask(() => setLangState(saved))
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem('of-lang', lang)
  }, [lang])

  const setLang = useCallback((l: Lang) => setLangState(l), [])

  const t = useCallback(
    (key: keyof Dict, vars?: Record<string, string | number>) => {
      let text: string = DICTS[lang][key] ?? DICTS.ar[key] ?? String(key)
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(`{${k}}`, String(v))
        }
      }
      return text
    },
    [lang]
  )

  const value = useMemo(
    () => ({ lang, setLang, t, isRTL: lang === 'ar' }),
    [lang, setLang, t]
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextType {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within I18nProvider')
  return ctx
}
