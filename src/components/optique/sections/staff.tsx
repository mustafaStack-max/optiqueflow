'use client'

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, PowerOff, Power, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { api, ApiClientError } from '@/lib/api-client'
import { useI18n } from '@/lib/i18n'
import { useSession } from '../auth-context'
import { DataTable, type Column } from '../shared/data-table'
import { SectionHeader, StatusBadge } from '../shared/ui'
import { displayDateTime } from '@/lib/tz'
import { ROLES } from '@/lib/constants'
import { roleLabel } from '@/lib/rbac'

type StaffUser = {
  id: string
  username: string
  fullName: string
  isActive: boolean
  lastLoginAt: string | null
  createdAt: string
  storeUser: { role: string; status: string } | null
}

export function StaffSection() {
  const { t, lang } = useI18n()
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({ username: '', fullName: '', role: 'OPTICIAN', password: '' })
  const [pwFor, setPwFor] = useState<StaffUser | null>(null)
  const [pw, setPw] = useState('')

  const list = useQuery<{ users: StaffUser[] }>({
    queryKey: ['staff'],
    queryFn: () => api.get('/api/staff'),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['staff'] })

  const add = useMutation({
    mutationFn: () => api.post('/api/staff', form),
    onSuccess: () => {
      toast.success(t('common.saved'))
      setAddOpen(false)
      setForm({ username: '', fullName: '', role: 'OPTICIAN', password: '' })
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const toggle = useMutation({
    mutationFn: (u: StaffUser) => api.patch(`/api/staff/${u.id}`, { isActive: !u.isActive }),
    onSuccess: () => {
      toast.success(t('common.updated'))
      invalidate()
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const resetPw = useMutation({
    mutationFn: () => api.post(`/api/staff/${pwFor!.id}/password`, { password: pw }),
    onSuccess: () => {
      toast.success(t('staff.passwordSaved'))
      setPwFor(null)
      setPw('')
    },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : 'خطأ'),
  })

  const columns: Column<StaffUser>[] = [
    {
      key: 'name',
      header: t('common.name'),
      render: (u) => (
        <div>
          <p className={`font-semibold ${!u.isActive ? 'text-muted-foreground line-through' : ''}`}>{u.fullName}</p>
          <p className="font-mono text-xs text-muted-foreground" dir="ltr">{u.username}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: t('staff.role'),
      render: (u) => <StatusBadge label={roleLabel(u.storeUser?.role || '', lang)} tone={u.storeUser?.role === 'OWNER' ? 'primary' : 'info'} />,
    },
    {
      key: 'last',
      header: t('staff.lastLogin'),
      render: (u) => (u.lastLoginAt ? displayDateTime(u.lastLoginAt, lang) : t('staff.never')),
      className: 'hidden sm:table-cell',
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (u) => (
        <StatusBadge label={u.isActive ? t('common.active') : t('common.inactive')} tone={u.isActive ? 'success' : 'neutral'} />
      ),
    },
  ]

  return (
    <div>
      <SectionHeader
        title={t('staff.title')}
        actions={
          <Button onClick={() => setAddOpen(true)} className="gap-1.5">
            <Plus className="size-4" />
            {t('staff.add')}
          </Button>
        }
      />

      <DataTable
        columns={columns}
        rows={list.data?.users || []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={t('staff.noStaff')}
        rowActions={(u) => (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              title={t('staff.resetPassword')}
              onClick={() => {
                setPwFor(u)
                setPw('')
              }}
            >
              <KeyRound className="size-4" />
            </Button>
            {u.id !== session?.user.id && (
              <Button
                variant="ghost"
                size="icon"
                className={`size-8 ${u.isActive ? 'text-destructive' : 'text-emerald-600'}`}
                title={u.isActive ? t('staff.deactivate') : t('staff.activate')}
                onClick={() => toggle.mutate(u)}
              >
                {u.isActive ? <PowerOff className="size-4" /> : <Power className="size-4" />}
              </Button>
            )}
          </div>
        )}
      />

      {/* إضافة موظف */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('staff.add')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t('staff.username')} *</Label>
                <Input dir="ltr" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="ex: karim" />
              </div>
              <div className="space-y-1.5">
                <Label>{t('common.name')} *</Label>
                <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('staff.role')}</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>{roleLabel(r, lang)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t(`staff.roleDesc.${form.role}` as never)}</p>
            </div>
            <div className="space-y-1.5">
              <Label>{t('auth.password')} *</Label>
              <Input dir="ltr" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <p className="text-xs text-muted-foreground">{t('auth.passwordTooShort')}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => add.mutate()}
              disabled={
                add.isPending ||
                form.username.trim().length < 3 ||
                form.fullName.trim().length < 2 ||
                form.password.length < 6
              }
            >
              {add.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* تعيين كلمة مرور */}
      <Dialog open={!!pwFor} onOpenChange={(o) => !o && setPwFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('staff.resetPassword')} — {pwFor?.fullName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>{t('auth.newPassword')}</Label>
            <Input dir="ltr" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t('staff.resetPasswordHint')}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwFor(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => resetPw.mutate()} disabled={resetPw.isPending || pw.length < 6}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
