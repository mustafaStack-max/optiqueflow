import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { fail } from '@/lib/http'
import { readAttachmentFile } from '@/lib/storage'

type Ctx = { params: Promise<{ id: string }> }

// تنزيل مرفق — يتطلب مصادقة + ملكية داخل نفس المحل. لا وصول مباشر للملفات.
export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  const session = await getSession(req)
  if (!session) return fail(401, 'UNAUTHORIZED', 'الجلسة منتهية.')

  const { id } = await ctx.params
  const att = await db.attachment.findFirst({
    where: { id, tenantId: session.tenantId },
  })
  if (!att) return fail(404, 'NOT_FOUND', 'الملف غير موجود.')

  const buffer = readAttachmentFile(att.storageKey)
  if (!buffer) return fail(404, 'NOT_FOUND', 'الملف غير موجود على التخزين.')

  const body = new Uint8Array(buffer)
  return new NextResponse(body, {
    headers: {
      'Content-Type': att.mimeType,
      'Content-Disposition': `inline; filename="${encodeURIComponent(att.fileName)}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
