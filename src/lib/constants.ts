// ثوابت النطاق — الحالات والانتقالات والقوائم
export const ORDER_STATUSES = [
  'DRAFT', 'PENDING', 'SENT_TO_LAB', 'RECEIVED_FROM_LAB', 'IN_PREPARATION',
  'QUALITY_CHECK', 'READY_FOR_PICKUP', 'DELIVERED', 'CANCELLED',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

// انتقالات الحالات المسموحة — لا انتقال عشوائي
export const ORDER_TRANSITIONS: Record<string, OrderStatus[]> = {
  DRAFT: ['PENDING', 'CANCELLED'],
  PENDING: ['SENT_TO_LAB', 'CANCELLED'],
  SENT_TO_LAB: ['RECEIVED_FROM_LAB', 'CANCELLED'],
  RECEIVED_FROM_LAB: ['IN_PREPARATION', 'QUALITY_CHECK', 'READY_FOR_PICKUP', 'CANCELLED'],
  IN_PREPARATION: ['QUALITY_CHECK', 'READY_FOR_PICKUP', 'CANCELLED'],
  QUALITY_CHECK: ['READY_FOR_PICKUP', 'CANCELLED'],
  READY_FOR_PICKUP: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
}

export const PRODUCT_TYPES = ['FRAME', 'SUNGLASSES', 'LENS', 'CONTACT_LENS', 'ACCESSORY', 'SERVICE'] as const
export type ProductType = (typeof PRODUCT_TYPES)[number]

export const PAYMENT_METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'OTHER'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const MOVEMENT_TYPES = [
  'PURCHASE_RECEIPT', 'SALE', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN',
  'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'RESERVATION', 'RESERVATION_RELEASE',
] as const

export const EXPENSE_CATEGORIES = ['LOYER', 'ELECTRICITE', 'EAU', 'TRANSPORT', 'FOURNITURES', 'SALAIRE', 'AUTRE'] as const

export const PO_STATUSES = ['DRAFT', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'] as const

export const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'VOIDED', 'CREDITED'] as const

export const SALE_STATUSES = ['DRAFT', 'COMPLETED', 'VOIDED', 'PARTIALLY_RETURNED', 'RETURNED'] as const

export const ROLES = ['OWNER', 'MANAGER', 'OPTICIAN', 'CASHIER', 'VIEWER'] as const

export const DOC_PREFIX_DEFAULTS: Record<string, string> = {
  ORDER: 'CMD',
  SALE: 'VTE',
  INVOICE: 'FAC',
  PAYMENT: 'RCP',
  QUOTE: 'DEV',
  PURCHASE: 'ACH',
}
