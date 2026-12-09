'use client'

import React, { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * سطر الشعار — تفعيل كلمة بكلمة بترتيب القراءة عند دخول مجال الرؤية.
 * مع prefers-reduced-motion يظهر النص بلونه الكامل مباشرة (عبر CSS — راجع globals.css).
 */
export function TaglineReveal({ text, className }: { text: string; className?: string }) {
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

  return (
    <p ref={ref} className={cn('mx-auto max-w-xl text-center', className)}>
      {words.map((word, i) => (
        <span
          key={`${word}-${i}`}
          style={{ transitionDelay: `${i * 60}ms` }}
          className={cn(
            'tagline-word transition-colors duration-500 ease-brand',
            active ? 'text-white' : 'text-white/30'
          )}
        >
          {word}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </p>
  )
}
