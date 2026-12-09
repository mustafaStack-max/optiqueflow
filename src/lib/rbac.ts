// الأدوار والصلاحيات — التحقق على الخادم دائماً
export type Role = 'OWNER' | 'MANAGER' | 'OPTICIAN' | 'CASHIER' | 'VIEWER'

export const PERMISSIONS = [
  'customers.read', 'customers.create', 'customers.update',
  'prescriptions.read', 'prescriptions.create', 'prescriptions.update',
  'products.read', 'products.manage',
  'inventory.read', 'inventory.adjust',
  'orders.read', 'orders.create', 'orders.update', 'orders.complete',
  'sales.read', 'sales.create', 'sales.refund',
  'payments.read', 'payments.create', 'payments.reverse',
  'invoices.read', 'invoices.issue', 'invoices.credit_note',
  'cash.open', 'cash.close', 'cash.expenses',
  'purchases.read', 'purchases.create', 'purchases.receive',
  'suppliers.read', 'suppliers.manage',
  'reports.read', 'staff.manage', 'settings.manage', 'sync.manage', 'backup.manage',
] as const

export type Permission = (typeof PERMISSIONS)[number]

const READ_ALL: Permission[] = [
  'customers.read', 'prescriptions.read', 'products.read', 'inventory.read',
  'orders.read', 'sales.read', 'payments.read', 'invoices.read',
  'purchases.read', 'suppliers.read', 'reports.read',
]

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: [...PERMISSIONS],
  MANAGER: [
    ...READ_ALL,
    'customers.create', 'customers.update',
    'prescriptions.create', 'prescriptions.update',
    'products.manage', 'inventory.adjust',
    'orders.create', 'orders.update', 'orders.complete',
    'sales.create', 'sales.refund',
    'payments.create', 'payments.reverse',
    'invoices.issue', 'invoices.credit_note',
    'cash.open', 'cash.close', 'cash.expenses',
    'purchases.create', 'purchases.receive', 'suppliers.manage',
    'sync.manage', 'backup.manage',
  ],
  OPTICIAN: [
    'customers.read', 'customers.create', 'customers.update',
    'prescriptions.read', 'prescriptions.create', 'prescriptions.update',
    'products.read', 'inventory.read',
    'orders.read', 'orders.create', 'orders.update', 'orders.complete',
  ],
  CASHIER: [
    'customers.read', 'customers.create',
    'products.read', 'inventory.read',
    'orders.read', 'sales.read', 'sales.create',
    'payments.read', 'payments.create',
    'invoices.read', 'invoices.issue',
    'cash.open', 'cash.close', 'cash.expenses',
  ],
  VIEWER: [...READ_ALL],
}

export function hasPerm(role: string, perm: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as Role]
  if (!perms) return false
  return perms.includes(perm)
}

export function roleLabel(role: string, locale: 'ar' | 'fr' = 'ar'): string {
  const map: Record<string, { ar: string; fr: string }> = {
    OWNER: { ar: 'المالك', fr: 'Propriétaire' },
    MANAGER: { ar: 'المدير', fr: 'Gestionnaire' },
    OPTICIAN: { ar: 'بصرياتي', fr: 'Opticien' },
    CASHIER: { ar: 'أمين الصندوق', fr: 'Caissier' },
    VIEWER: { ar: 'قارئ', fr: 'Consultation' },
  }
  return map[role]?.[locale] || role
}
