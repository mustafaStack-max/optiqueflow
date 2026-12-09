// التوقيت — كل الأعمال بتوقيت Africa/Casablanca
export const STORE_TZ = 'Africa/Casablanca'

/** مفتاح اليوم المحلي YYYY-MM-DD بتوقيت المحل */
export function localDayKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: STORE_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/** أول لحظة UTC يبدأ عندها اليوم المحلي المعطى */
export function startOfLocalDay(dayKey: string): Date {
  // نبحث عن أول دقيقة (UTC) يظهر فيها اليوم المحلي
  let t = Date.parse(`${dayKey}T00:00:00Z`) - 2 * 3600_000
  const end = t + 4 * 3600_000
  let prev = t
  while (t < end) {
    if (localDayKey(new Date(t)) === dayKey) {
      // نرجع للدقيقة الأولى من اليوم
      const probe = new Date(t - 60_000)
      if (localDayKey(probe) === dayKey) {
        t = probe.getTime()
        continue
      }
      return new Date(t)
    }
    prev = t
    t += 60_000
  }
  return new Date(prev)
}

/** مفتاح الشهر المحلي YYYY-MM */
export function localMonthKey(date: Date = new Date()): string {
  return localDayKey(date).slice(0, 7)
}

export function addDays(dayKey: string, days: number): string {
  const d = new Date(Date.parse(`${dayKey}T12:00:00Z`) + days * 86_400_000)
  return d.toISOString().slice(0, 10)
}

/** عرض تاريخ (YYYY-MM-DD) بصيغة مقروءة */
export function displayDate(dayKey: string | null | undefined, locale: 'ar' | 'fr' = 'ar'): string {
  if (!dayKey) return '—'
  const d = new Date(`${dayKey}T12:00:00Z`)
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-MA', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d)
}

/** عرض لحظة UTC بتوقيت المحل */
export function displayDateTime(date: Date | string | null | undefined, locale: 'ar' | 'fr' = 'ar'): string {
  if (!date) return '—'
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-MA', {
    timeZone: STORE_TZ,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}
