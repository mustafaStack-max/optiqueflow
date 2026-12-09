// طباعة الإيصال — يملأ منطقة الطباعة ثم يستدعي window.print
import { formatMoney } from '@/lib/money'

export type ReceiptData = {
  storeName: string
  storePhone?: string | null
  storeAddress?: string | null
  docType: 'RECEIPT' | 'INVOICE'
  docNumber: string
  dateLabel: string
  customerName?: string | null
  lines: { name: string; qty: number; price: number; total: number }[]
  subtotal: number
  discount: number
  tax: number
  total: number
  paid: number
  remaining: number
  method?: string
  locale: 'ar' | 'fr'
}

const dir = (l: 'ar' | 'fr') => (l === 'ar' ? 'rtl' : 'ltr')

export function printReceipt(d: ReceiptData): void {
  const m = (v: number) => formatMoney(v, d.locale)
  const rows = d.lines
    .map(
      (l) =>
        `<tr><td>${escapeHtml(l.name)}</td><td style="text-align:center">${l.qty}</td><td style="text-align:end">${m(l.price)}</td><td style="text-align:end">${m(l.total)}</td></tr>`
    )
    .join('')

  const html = `
  <div dir="${dir(d.locale)}" style="font-family: 'Segoe UI', Tahoma, sans-serif; max-width: 420px; margin: 0 auto; color: #111;">
    <div style="text-align:center; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 12px;">
      <div style="font-size: 20px; font-weight: bold;">${escapeHtml(d.storeName)}</div>
      ${d.storeAddress ? `<div style="font-size: 12px;">${escapeHtml(d.storeAddress)}</div>` : ''}
      ${d.storePhone ? `<div style="font-size: 12px;">${escapeHtml(d.storePhone)}</div>` : ''}
      <div style="font-size: 14px; font-weight: bold; margin-top: 6px;">
        ${d.docType === 'RECEIPT' ? (d.locale === 'ar' ? 'وصل دفع' : 'Reçu de paiement') : d.locale === 'ar' ? 'فاتورة' : 'Facture'}
      </div>
      <div style="font-size: 13px;">${escapeHtml(d.docNumber)} · ${escapeHtml(d.dateLabel)}</div>
    </div>
    ${d.customerName ? `<div style="font-size: 13px; margin-bottom: 8px;">${d.locale === 'ar' ? 'العميل' : 'Client'}: ${escapeHtml(d.customerName)}</div>` : ''}
    <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
      <thead>
        <tr style="border-bottom: 1px solid #999; font-weight: bold;">
          <th style="text-align:start; padding: 4px 0;">${d.locale === 'ar' ? 'الصنف' : 'Article'}</th>
          <th style="text-align:center; padding: 4px 0;">${d.locale === 'ar' ? 'كمية' : 'Qté'}</th>
          <th style="text-align:end; padding: 4px 0;">${d.locale === 'ar' ? 'السعر' : 'P.U.'}</th>
          <th style="text-align:end; padding: 4px 0;">${d.locale === 'ar' ? 'الإجمالي' : 'Total'}</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <table style="width: 100%; font-size: 13px; margin-top: 10px; border-collapse: collapse;">
      ${d.discount > 0 ? `<tr><td style="padding: 2px 0;">${d.locale === 'ar' ? 'الخصم' : 'Remise'}</td><td style="text-align:end">-${m(d.discount)}</td></tr>` : ''}
      ${d.tax > 0 ? `<tr><td style="padding: 2px 0;">${d.locale === 'ar' ? 'الضريبة' : 'TVA'}</td><td style="text-align:end">${m(d.tax)}</td></tr>` : ''}
      <tr style="font-weight: bold; font-size: 15px; border-top: 1px solid #111;">
        <td style="padding: 6px 0;">${d.locale === 'ar' ? 'الإجمالي' : 'Total'}</td>
        <td style="text-align:end">${m(d.total)}</td>
      </tr>
      ${d.paid > 0 ? `<tr><td style="padding: 2px 0;">${d.locale === 'ar' ? 'المدفوع' : 'Payé'}${d.method ? ` (${escapeHtml(d.method)})` : ''}</td><td style="text-align:end">${m(d.paid)}</td></tr>` : ''}
      ${d.remaining > 0 ? `<tr><td style="padding: 2px 0;">${d.locale === 'ar' ? 'المتبقي' : 'Reste'}</td><td style="text-align:end">${m(d.remaining)}</td></tr>` : ''}
    </table>
    <div style="text-align:center; font-size: 11px; margin-top: 14px; color: #555;">
      ${d.locale === 'ar' ? 'شكراً لثقتكم' : 'Merci de votre confiance'} — OptiqueFlow
    </div>
  </div>`

  let area = document.getElementById('print-area')
  if (!area) {
    area = document.createElement('div')
    area.id = 'print-area'
    document.body.appendChild(area)
  }
  area.innerHTML = html
  window.print()
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c
  )
}
