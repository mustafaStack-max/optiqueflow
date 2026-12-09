'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api-client'

export type SessionUser = {
  id: string
  username: string
  fullName: string
  role: string
  permissions: string[]
}

export type SessionData = {
  user: SessionUser
  tenant: { name: string; slug: string; status: string; defaultLocale: string; currency: string }
  store: { name: string; phone: string | null; address: string | null; taxRate: number }
  settings: {
    invoicePrefix: string
    salePrefix: string
    orderPrefix: string
    paymentPrefix: string
    purchasePrefix: string
    defaultReorder: number
  }
}

export function useSession() {
  const queryClient = useQueryClient()
  const query = useQuery<SessionData>({
    queryKey: ['session'],
    queryFn: () => api.get<SessionData>('/api/auth/session'),
    retry: false,
    staleTime: 60_000,
  })

  const logout = async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      queryClient.clear()
      window.location.reload()
    }
  }

  const status: 'loading' | 'anon' | 'authed' = query.isLoading
    ? 'loading'
    : query.isError || !query.data
      ? 'anon'
      : 'authed'

  return { session: query.data, status, refetch: query.refetch, logout }
}

export function can(user: SessionUser | undefined, perm: string): boolean {
  if (!user) return false
  return user.permissions.includes(perm)
}
