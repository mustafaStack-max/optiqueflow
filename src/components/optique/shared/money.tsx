'use client'

import React from 'react'
import { formatMoney, moneyToInput, parseMoneyInput } from '@/lib/money'
import { useI18n } from '@/lib/i18n'
import { Input } from '@/components/ui/input'

/** عرض مبلغ بالسنتيم بتنسيق العملة المحلية */
export function Money({
  value,
  className = '',
}: {
  value: number | null | undefined
  className?: string
}) {
  const { lang } = useI18n()
  return (
    <span className={`tabular ${className}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {formatMoney(value, lang)}
    </span>
  )
}

/** حقل إدخال مبلغ بالسنتيم — يعرض/يقبل صيغة عشرية */
export function MoneyInput({
  value,
  onChange,
  placeholder,
  id,
  disabled,
  className,
}: {
  value: number | null
  onChange: (minor: number | null) => void
  placeholder?: string
  id?: string
  disabled?: boolean
  className?: string
}) {
  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      step="0.01"
      min="0"
      dir="ltr"
      className={`tabular ${className || ''}`}
      disabled={disabled}
      placeholder={placeholder || '0.00'}
      value={moneyToInput(value)}
      onChange={(e) => {
        const v = e.target.value
        if (v === '') return onChange(null)
        const parsed = parseMoneyInput(v)
        if (parsed !== null) onChange(parsed)
        else if (/^\d+[.,]?\d{0,1}$/.test(v)) onChange(parseMoneyInput(v + '0'))
      }}
    />
  )
}
