'use client'

import React, { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * سطر الشعار — تفعيل كلمة بكلمة بترتيب القراءة عند دخول مجال الرؤية.
 * tone='on-dark' للخلفيات الداكنة (أبيض) و'tone=on-surface' للخلفيات التيمية (حبر).
 * مع prefers-reduced-motion يظهر النص بلونه الكامل فوراً (انتقال لحظي — راجع globals.css).
 */
export function TaglineReveal({
  text,
  className,
  tone = 'on-dark',
}: {
  text: string
  className?: string
  tone?: 'on-dark' | 'on-surface'
}) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setActive(true)
          io.disconnect()
        }
      },
      { threshold: 0.5 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const words = text.split(' ')
  const full = tone === 'on-dark' ? 'text-white' : 'text-ink'
  const muted = tone === 'on-dark' ? 'text-white/30' : 'text-ink/30'

  return (
    <p ref={ref} className={cn('mx-auto max-w-xl text-center', className)}>
      {words.map((word, i) => (
        <span
          key={`${word}-${i}`}
          style={{ transitionDelay: `${i * 60}ms` }}
          className={cn(
            'tagline-word transition-colors duration-500 ease-brand',
            active ? full : muted
          )}
        >
          {word}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </p>
  )
}
