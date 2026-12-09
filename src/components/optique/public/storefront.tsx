'use client'

import React, { useEffect, useRef, useState } from 'react'
import {
  CalendarCheck,
  ChevronDown,
  Clock,
  Eye,
  Glasses,
  Languages,
  Layers,
  MapPin,
  Phone,
  Plus,
  ScanEye,
  Sun,
} from 'lucide-react'
import { toast } from 'sonner'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { BrandMark } from '../shared/brand-mark'
import { TaglineReveal } from '../shared/tagline-reveal'
import { ThemeToggle } from '../shared/theme-toggle'

/* ============ أدوات صغيرة ============ */

/** تمرير ناعم لقسم — يحترم تفضيل تقليل الحركة */
function useScrollTo() {
  return (id: string) => {
    const el = document.getElementById(id)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }
}

/** ظهور القسم مرة واحدة عند دخوله مجال الرؤية — يرتفع ويتلاشى من 0 (B7) */
function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { threshold: 0.15 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn(
        'transition-[opacity,transform] duration-700 ease-brand',
        shown ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0',
        className
      )}
    >
      {children}
    </div>
  )
}

/** رأس القسم — شريط ذهبي + عنوان أسرّيفي + وصف */
function SectionHead({
  eyebrow,
  title,
  sub,
  center = true,
}: {
  eyebrow: string
  title: string
  sub?: string
  center?: boolean
}) {
  return (
    <div className={cn('mx-auto max-w-2xl space-y-3', center && 'text-center')}>
      <p className="caption-3 uppercase tracking-[0.22em] text-gold">{eyebrow}</p>
      <h2 className="heading-4 font-display sm:heading-3">{title}</h2>
      {sub ? <p className="body-5 text-ink/60">{sub}</p> : null}
    </div>
  )
}

/* ============ التنقل الطافي (B7) ============ */

const NAV_IDS = ['collections', 'services', 'how', 'faq', 'visit'] as const

function FloatingNav({ onLogin }: { onLogin: () => void }) {
  const { t, lang, setLang } = useI18n()
  const [open, setOpen] = useState(false)
  const goTo = useScrollTo()

  const labels: Record<(typeof NAV_IDS)[number], string> = {
    collections: t('store.nav.collections'),
    services: t('store.nav.services'),
    how: t('store.nav.how'),
    faq: t('store.nav.faq'),
    visit: t('store.nav.visit'),
  }

  const nav = (id: string) => {
    setOpen(false)
    // أغلق القائمة أولاً ثم مرّر بعد إطار واحد ليستقر ارتفاع الصفحة
    requestAnimationFrame(() => goTo(id))
  }

  return (
    <header className="fixed inset-x-0 top-3 z-50 flex justify-center px-4 sm:top-4">
      <nav
        aria-label="Main"
        className={cn(
          'flex w-full max-w-5xl items-center justify-between gap-3 rounded-full border px-4 py-2 shadow-lg backdrop-blur-xl transition-colors duration-300 ease-brand sm:px-5',
          'border-ink/10 bg-cream/75 text-ink dark:border-white/10 dark:bg-[#1f1f1f]/80 dark:text-ink'
        )}
      >
        {/* العلامة */}
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0 })}
          className="flex shrink-0 items-center gap-2 rounded-full transition-opacity duration-300 ease-brand hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          aria-label="OptiqueFlow"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-gold/12 text-gold">
            <BrandMark className="size-5" />
          </span>
          <span className="font-display title-2 tracking-wide" dir="ltr">
            OptiqueFlow
          </span>
        </button>

        {/* روابط سطح المكتب */}
        <ul className="hidden items-center gap-1 lg:flex">
          {NAV_IDS.map((id) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => nav(id)}
                className="button-sm rounded-full px-3 py-2 text-ink/70 transition-colors duration-300 ease-brand hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {labels[id]}
              </button>
            </li>
          ))}
        </ul>

        {/* أدوات الحافة */}
        <div className="flex items-center gap-2">
          <ThemeToggle className="size-8" />
          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
            className="flex size-8 items-center justify-center rounded-full border border-ink/10 text-ink/70 transition-colors duration-300 ease-brand hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold dark:border-white/10"
            aria-label={lang === 'ar' ? 'Français' : 'العربية'}
          >
            <Languages className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onLogin}
            className="button-sm hidden rounded-full bg-ink px-4 py-2 text-cream transition-transform duration-300 ease-brand hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:inline-flex"
          >
            {t('store.nav.login')}
          </button>

          {/* زر القائمة — يتحول بين حالتيه */}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={t('store.nav.menu')}
            className="flex size-9 flex-col items-center justify-center gap-1.5 rounded-full border border-ink/10 lg:hidden dark:border-white/10"
          >
            <span
              className={cn(
                'h-0.5 w-4 rounded-full bg-current transition-transform duration-500 ease-brand',
                open && 'translate-y-1 rotate-45'
              )}
            />
            <span
              className={cn(
                'h-0.5 w-4 rounded-full bg-current transition-transform duration-500 ease-brand',
                open && '-translate-y-1 -rotate-45'
              )}
            />
          </button>
        </div>

        {/* لوحة الجوال — بملء الشاشة وتتابع دخول */}
        <div
          className={cn(
            'fixed inset-x-0 top-full flex flex-col gap-1 border-b border-ink/10 bg-cream/95 p-6 pt-8 shadow-xl backdrop-blur-2xl transition-[opacity,transform] duration-500 ease-brand lg:hidden dark:border-white/10 dark:bg-[#181818]/95',
            open ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-3 opacity-0'
          )}
          style={{ height: 'calc(100dvh - 4rem)' }}
        >
          {NAV_IDS.map((id, i) => (
            <button
              key={id}
              type="button"
              onClick={() => nav(id)}
              style={{ transitionDelay: open ? `${Math.min(i * 60, 300)}ms` : '0ms' }}
              className={cn(
                'title-2 rounded-2xl px-4 py-4 text-start text-ink/80 transition-all duration-500 ease-brand hover:bg-ink/5 hover:text-ink',
                open ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
              )}
            >
              {labels[id]}
            </button>
          ))}
          <button
            type="button"
            onClick={onLogin}
            style={{ transitionDelay: open ? `${Math.min(NAV_IDS.length * 60, 360)}ms` : '0ms' }}
            className={cn(
              'button-md mt-4 rounded-full bg-ink px-6 py-3 text-cream transition-all duration-500 ease-brand active:scale-[0.98]',
              open ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
            )}
          >
            {t('store.nav.login')}
          </button>
        </div>
      </nav>
    </header>
  )
}

/* ============ البطل — فيديو سينمائي ============ */

function Hero({ onLogin }: { onLogin: () => void }) {
  const { t } = useI18n()
  const videoRef = useRef<HTMLVideoElement>(null)
  const goTo = useScrollTo()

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

  const chips = [
    { icon: ScanEye, label: t('store.hero.chip1') },
    { icon: Layers, label: t('store.hero.chip2') },
    { icon: Glasses, label: t('store.hero.chip3') },
    { icon: CalendarCheck, label: t('store.hero.chip4') },
  ]

  return (
    <section className="relative flex min-h-dvh items-center overflow-hidden bg-[#131c2b]">
      {/* الفيديو — خلفية سينمائية */}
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
      <div className="absolute inset-0 bg-black/65" aria-hidden="true" />

      <main
        id="main"
        className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center px-4 pb-16 pt-32 text-center"
      >
        {/* الشريط العلوي */}
        <p className="caption-3 uppercase tracking-[0.28em] text-gold" dir="auto">
          {t('store.hero.eyebrow')}
        </p>

        {/* العنوان — كسر السطر عند نقطة معنى (B5) */}
        <h1 className="text-hero-gradient mt-5 max-w-[680px] font-display text-5xl leading-[1.2] sm:text-6xl sm:leading-[1.2]">
          {t('store.hero.line1')}
          <br />
          {t('store.hero.line2')}
        </h1>

        <p className="body-3 mt-6 max-w-[680px] text-white/75" dir="auto">
          {t('store.hero.sub')}
        </p>

        {/* أزرار الدعوة */}
        <div className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => goTo('visit')}
            className="button-md inline-flex items-center gap-2 rounded-full border border-gold/70 bg-ink px-7 py-3 text-cream shadow-lg shadow-black/30 transition-transform duration-300 ease-brand hover:opacity-95 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold dark:border-gold/60 dark:bg-[#131c2b]"
          >
            <CalendarCheck className="size-4 text-gold" aria-hidden="true" />
            {t('store.hero.ctaPrimary')}
          </button>
          <button
            type="button"
            onClick={onLogin}
            className="button-md inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-7 py-3 text-white backdrop-blur-sm transition-colors duration-300 ease-brand hover:bg-white/20 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {t('store.hero.ctaSecondary')}
          </button>
        </div>

        {/* شارات الثقة */}
        <ul className="mt-12 grid w-full max-w-3xl grid-cols-2 gap-2.5 sm:grid-cols-4">
          {chips.map((chip) => (
            <li
              key={chip.label}
              className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/8 px-3 py-3 text-center backdrop-blur-sm sm:flex-row sm:rounded-full sm:py-2.5"
            >
              <chip.icon className="size-4 shrink-0 text-gold" aria-hidden="true" />
              <span className="caption-2 text-white/85">{chip.label}</span>
            </li>
          ))}
        </ul>

        {/* مؤشر التمرير */}
        <button
          type="button"
          onClick={() => goTo('collections')}
          aria-label={t('store.nav.collections')}
          className="mt-14 text-white/40 transition-colors duration-300 ease-brand hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <ChevronDown className="size-6 animate-bounce" aria-hidden="true" />
        </button>
      </main>
    </section>
  )
}

/* ============ المجموعات ============ */

const COLLECTIONS = [
  { icon: Glasses, t: 'store.collections.c1title', s: 'store.collections.c1sub' },
  { icon: Sun, t: 'store.collections.c2title', s: 'store.collections.c2sub' },
  { icon: Layers, t: 'store.collections.c3title', s: 'store.collections.c3sub' },
  { icon: ScanEye, t: 'store.collections.c4title', s: 'store.collections.c4sub' },
] as const

function Collections() {
  const { t } = useI18n()
  const goTo = useScrollTo()
  return (
    <section id="collections" className="scroll-mt-24 bg-cream px-4 py-20 sm:py-24">
      <Reveal>
        <SectionHead
          eyebrow={t('store.collections.eyebrow')}
          title={t('store.collections.title')}
          sub={t('store.collections.sub')}
        />
      </Reveal>
      <div className="mx-auto mt-12 grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {COLLECTIONS.map((c, i) => (
          <Reveal key={c.t} delay={i * 80}>
            <button
              type="button"
              onClick={() => goTo('visit')}
              className="group flex h-full w-full flex-col items-center gap-4 rounded-2xl border border-ink/8 bg-card px-6 py-8 text-center transition-[transform,border-color,box-shadow] duration-500 ease-brand hover:-translate-y-1 hover:border-gold/50 hover:shadow-lg hover:shadow-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold dark:border-white/8"
            >
              <span className="flex size-14 items-center justify-center rounded-2xl bg-gold/12 text-gold transition-transform duration-500 ease-brand group-hover:scale-110">
                <c.icon className="size-7" aria-hidden="true" />
              </span>
              <span className="title-2 font-display">{t(c.t)}</span>
              <span className="body-6 text-ink/60">{t(c.s)}</span>
            </button>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ============ سطر الشعار (B11) ============ */

function Tagline() {
  const { t } = useI18n()
  return (
    <section className="border-y border-ink/6 bg-[#efede6] px-4 py-20 sm:py-28 dark:border-white/6 dark:bg-[#1f1f1f]">
      <TaglineReveal
        tone="on-surface"
        text={t('store.tagline')}
        className="heading-3 mx-auto max-w-[680px] font-display leading-snug sm:heading-2"
      />
    </section>
  )
}

/* ============ الخدمات ============ */

const SERVICES = [
  { icon: CalendarCheck, t: 'store.services.s1title', s: 'store.services.s1sub' },
  { icon: Glasses, t: 'store.services.s2title', s: 'store.services.s2sub' },
  { icon: Eye, t: 'store.services.s3title', s: 'store.services.s3sub' },
  { icon: Sun, t: 'store.services.s4title', s: 'store.services.s4sub' },
] as const

function Services() {
  const { t } = useI18n()
  return (
    <section id="services" className="scroll-mt-24 bg-cream px-4 py-20 sm:py-24">
      <Reveal>
        <SectionHead
          eyebrow={t('store.services.eyebrow')}
          title={t('store.services.title')}
          sub={t('store.services.sub')}
        />
      </Reveal>
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SERVICES.map((s, i) => (
          <Reveal key={s.t} delay={i * 80}>
            <article className="h-full rounded-2xl border border-ink/8 bg-card p-6 transition-colors duration-300 ease-brand hover:border-gold/40 dark:border-white/8">
              <span className="flex size-11 items-center justify-center rounded-xl bg-gold/12 text-gold">
                <s.icon className="size-5.5" aria-hidden="true" />
              </span>
              <h3 className="title-2 mt-4 font-display">{t(s.t)}</h3>
              <p className="body-6 mt-2 text-ink/60">{t(s.s)}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ============ كيف نعمل ============ */

function HowItWorks() {
  const { t } = useI18n()
  const steps = [
    { icon: Glasses, t: 'store.how.step1title', s: 'store.how.step1sub' },
    { icon: ScanEye, t: 'store.how.step2title', s: 'store.how.step2sub' },
    { icon: CalendarCheck, t: 'store.how.step3title', s: 'store.how.step3sub' },
  ] as const
  return (
    <section id="how" className="scroll-mt-24 border-y border-ink/6 bg-[#efede6] px-4 py-20 sm:py-24 dark:border-white/6 dark:bg-[#1f1f1f]">
      <Reveal>
        <SectionHead eyebrow={t('store.how.eyebrow')} title={t('store.how.title')} sub={t('store.how.sub')} />
      </Reveal>
      <ol className="mx-auto mt-14 grid max-w-5xl grid-cols-1 gap-10 sm:grid-cols-3 sm:gap-6">
        {steps.map((step, i) => (
          <Reveal key={step.t} delay={i * 100}>
            <li className="relative flex flex-col items-center gap-3 text-center">
              <span className="font-display text-5xl leading-none text-gold" dir="ltr">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="flex size-12 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-gold">
                <step.icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="title-2 font-display">{t(step.t)}</h3>
              <p className="body-6 max-w-xs text-ink/60">{t(step.s)}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}

/* ============ الأسئلة الشائعة ============ */

function Faq() {
  const { t } = useI18n()
  const items = [1, 2, 3, 4, 5, 6] as const
  return (
    <section id="faq" className="scroll-mt-24 bg-cream px-4 py-20 sm:py-24">
      <Reveal>
        <SectionHead eyebrow={t('store.faq.eyebrow')} title={t('store.faq.title')} />
      </Reveal>
      <Reveal delay={100}>
        <div className="mx-auto mt-10 max-w-3xl">
          <Accordion type="single" collapsible className="w-full">
            {items.map((n) => (
              <AccordionItem
                key={n}
                value={`q${n}`}
                className="border-b border-ink/10 last:border-b-0 dark:border-white/10"
              >
                <AccordionTrigger className="body-2 gap-4 py-5 text-start font-normal hover:text-gold hover:no-underline [&>svg]:hidden">
                  <span className="flex-1">{t(`store.faq.q${n}` as const)}</span>
                  <Plus
                    className="size-5 shrink-0 text-gold transition-transform duration-500 ease-brand [[data-state=open]>&]:rotate-45"
                    aria-hidden="true"
                  />
                </AccordionTrigger>
                <AccordionContent className="body-6 pb-5 text-ink/60">
                  {t(`store.faq.a${n}` as const)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </Reveal>
    </section>
  )
}

/* ============ الزيارة والدعوة الأخيرة ============ */

function Visit({ onLogin }: { onLogin: () => void }) {
  const { t } = useI18n()
  const infos = [
    { icon: MapPin, label: t('store.visit.address'), value: t('store.visit.addressValue') },
    {
      icon: Phone,
      label: t('store.visit.phone'),
      value: t('store.visit.phoneValue'),
      href: `tel:${t('store.visit.phoneValue').replace(/\s/g, '')}`,
    },
    { icon: Clock, label: t('store.visit.hours'), value: t('store.visit.hoursValue') },
  ]

  return (
    <section id="visit" className="scroll-mt-24 bg-cream px-4 py-20 sm:py-24">
      <Reveal>
        <SectionHead eyebrow={t('store.visit.eyebrow')} title={t('store.visit.title')} sub={t('store.visit.sub')} />
      </Reveal>

      <div className="mx-auto mt-12 grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-3">
        {infos.map((info, i) => (
          <Reveal key={info.label} delay={i * 80}>
            <article className="flex h-full flex-col items-center gap-3 rounded-2xl border border-ink/8 bg-card px-6 py-8 text-center dark:border-white/8">
              <span className="flex size-12 items-center justify-center rounded-full bg-gold/12 text-gold">
                <info.icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="caption-3 uppercase tracking-[0.18em] text-ink/50">{info.label}</h3>
              {info.href ? (
                <a
                  href={info.href}
                  dir="ltr"
                  className="title-3 transition-colors duration-300 ease-brand hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  {info.value}
                </a>
              ) : (
                <p className="title-3" dir="auto">
                  {info.value}
                </p>
              )}
              {info.label === t('store.visit.hours') && (
                <p className="caption-2 text-ink/45">{t('store.visit.hoursNote')}</p>
              )}
            </article>
          </Reveal>
        ))}
      </div>

      {/* لوحة الدعوة الأخيرة — نفس دعوة الأعلى */}
      <Reveal delay={120}>
        <div className="mx-auto mt-10 flex max-w-5xl flex-col items-center gap-6 rounded-3xl bg-[#131c2b] px-6 py-12 text-center sm:px-12 dark:bg-[#131209] dark:border dark:border-white/8">
          <h2 className="heading-4 max-w-[680px] font-display text-[#f2f0ea] sm:heading-3">
            {t('store.visit.ctaTitle')}
          </h2>
          <p className="body-3 max-w-[680px] text-white/70">{t('store.visit.ctaSub')}</p>
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <a
              href={`tel:${t('store.visit.phoneValue').replace(/\s/g, '')}`}
              className="button-md inline-flex items-center gap-2 rounded-full bg-gold px-7 py-3 text-[#131c2b] transition-colors duration-300 ease-brand hover:bg-gold-soft active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <Phone className="size-4" aria-hidden="true" />
              {t('store.visit.phoneValue')}
            </a>
            <button
              type="button"
              onClick={onLogin}
              className="button-md inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/5 px-7 py-3 text-white transition-colors duration-300 ease-brand hover:bg-white/15 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {t('store.hero.ctaSecondary')}
            </button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/* ============ التذييل — مثبّت أسفل الصفحة ============ */

function SiteFooter() {
  const { t } = useI18n()
  const goTo = useScrollTo()
  const year = new Date().getFullYear()
  const links = [
    { id: 'collections', label: t('store.nav.collections') },
    { id: 'services', label: t('store.nav.services') },
    { id: 'how', label: t('store.nav.how') },
    { id: 'faq', label: t('store.nav.faq') },
  ]

  return (
    <footer className="mt-auto bg-[#131c2b] px-4 pb-8 pt-16 text-white/70 dark:bg-[#131209]">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 sm:grid-cols-3">
        {/* العلامة */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-full bg-gold/15 text-gold">
              <BrandMark className="size-5.5" />
            </span>
            <span className="title-2 font-display text-[#f2f0ea]" dir="ltr">
              OptiqueFlow
            </span>
          </div>
          <p className="body-6 max-w-xs text-white/55">{t('store.footer.tagline')}</p>
        </div>

        {/* روابط سريعة */}
        <nav aria-label={t('store.footer.quickLinks')} className="space-y-3">
          <h3 className="caption-3 uppercase tracking-[0.18em] text-white/45">
            {t('store.footer.quickLinks')}
          </h3>
          <ul className="space-y-2">
            {links.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => goTo(l.id)}
                  className="body-6 text-white/70 transition-colors duration-300 ease-brand hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  {l.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* تواصل */}
        <div className="space-y-3">
          <h3 className="caption-3 uppercase tracking-[0.18em] text-white/45">
            {t('store.footer.contactUs')}
          </h3>
          <ul className="space-y-2">
            <li className="flex items-center gap-2">
              <MapPin className="size-4 shrink-0 text-gold" aria-hidden="true" />
              <span className="body-6" dir="auto">
                {t('store.visit.addressValue')}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="size-4 shrink-0 text-gold" aria-hidden="true" />
              <a
                href={`tel:${t('store.visit.phoneValue').replace(/\s/g, '')}`}
                dir="ltr"
                className="body-6 transition-colors duration-300 ease-brand hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {t('store.visit.phoneValue')}
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Clock className="size-4 shrink-0 text-gold" aria-hidden="true" />
              <span className="body-6" dir="auto">
                {t('store.visit.hoursValue')}
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* الشريط السفلي */}
      <div className="mx-auto mt-12 flex max-w-6xl flex-col items-center gap-4 border-t border-white/10 pt-6 sm:flex-row sm:justify-between">
        <p className="caption-4 text-white/45" dir="auto">
          © {year} OptiqueFlow · {t('store.footer.rights')}
        </p>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => toast.info(t('store.footer.legalSoon'))}
            className="caption-4 text-white/45 transition-colors duration-300 ease-brand hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {t('store.footer.privacy')}
          </button>
          <button
            type="button"
            onClick={() => toast.info(t('store.footer.legalSoon'))}
            className="caption-4 text-white/45 transition-colors duration-300 ease-brand hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {t('store.footer.terms')}
          </button>
        </div>
      </div>
    </footer>
  )
}

/* ============ الصفحة ============ */

export function Storefront({ onLogin }: { onLogin: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col bg-cream text-ink">
      {/* رابط التخطي لمستخدمي لوحة المفاتيح */}
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-gold px-4 py-2 text-[#131c2b] focus:not-sr-only focus:absolute focus:end-4 focus:top-4 focus:button-sm"
      >
        {t('store.skipToContent')}
      </a>

      <FloatingNav onLogin={onLogin} />
      <Hero onLogin={onLogin} />
      <Collections />
      <Tagline />
      <Services />
      <HowItWorks />
      <Faq />
      <Visit onLogin={onLogin} />
      <SiteFooter />
    </div>
  )
}
