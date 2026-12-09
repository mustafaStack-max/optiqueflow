// إدارة الأموال والقياسات البصرية — أعداد صحيحة بالوحدات الصغرى حصراً

/** "123.45" أو 123.45 → 12345 سنتيم | null عند الخطأ */
export function parseMoneyInput(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null
  const s = typeof v === 'number' ? String(v) : v.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null
  const n = Math.round(parseFloat(s) * 100)
  if (!Number.isSafeInteger(n) || Math.abs(n) > 9_999_999_999) return null
  return n
}

/** 12345 → "123.45" */
export function moneyToInput(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return ''
  return (minor / 100).toFixed(2)
}

/** 12345 → "123,45 د.م." أو "123,45 MAD" */
export function formatMoney(minor: number | null | undefined, locale: 'ar' | 'fr' = 'ar'): string {
  if (minor === null || minor === undefined) return '—'
  const neg = minor < 0
  const abs = Math.abs(minor)
  const whole = Math.floor(abs / 100)
  const cents = String(abs % 100).padStart(2, '0')
  const wholeStr = new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : 'fr-MA', {
    useGrouping: true,
  }).format(whole).replace(/[\u200e\u200f]/g, '')
  const body = `${wholeStr},${cents}`
  const sign = neg ? '−' : ''
  return locale === 'ar' ? `${sign}${body} د.م.` : `${sign}${body} MAD`
}

/** "-2.75" → -275 سنتي-ديوبتر | null */
export function parseDiopter(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null
  const s = typeof v === 'number' ? String(v) : v.trim().replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null
  const n = Math.round(parseFloat(s) * 100)
  if (Math.abs(n) > 4000) return null // ضمن ±40.00
  return n
}

/** -275 → "-2.75" */
export function diopterToInput(v: number | null | undefined): string {
  if (v === null || v === undefined) return ''
  return (v / 100).toFixed(2)
}

/** "62.5" → 625 مم×10 | null */
export function parsePd(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null
  const s = typeof v === 'number' ? String(v) : v.trim().replace(',', '.')
  if (!/^-?\d+(\.\d{1,1})?$/.test(s)) return null
  const n = Math.round(parseFloat(s) * 10)
  if (n < 0 || n > 1000) return null
  return n
}

/** 625 → "62.5" */
export function pdToInput(v: number | null | undefined): string {
  if (v === null || v === undefined) return ''
  return (v / 10).toFixed(1)
}
