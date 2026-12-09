import { NextResponse } from 'next/server'
import { clearCookie } from '@/lib/auth'
import { ok } from '@/lib/http'

export async function POST(): Promise<NextResponse> {
  const res = ok({ success: true })
  res.headers.set('Set-Cookie', clearCookie())
  return res
}
