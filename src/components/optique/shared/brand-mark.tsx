import React from 'react'

/** علامة النظارة — SVG مخصص بخط متناسق مع المنظومة */
export function BrandMark({ className }: { className?: string }) {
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
