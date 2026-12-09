import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { fail } from '@/lib/http'

type Ctx = { params: Promise<{ id: string }> }

/** تنزيل نسخة احتياطية — بصلاحية backup.manage فقط */
export async function GET(req: Request, ctx: Ctx): Promise<NextResponse> {
  const session = await getSession(req)
  if (!session) return fail(401, 'UNAUTHORIZED', 'الجلسة منتهية.')
  if (!session.role || !['OWNER', 'MANAGER'].includes(session.role)) {
    return fail(403, 'FORBIDDEN', 'ليست لديك صلاحية تنزيل النسخ الاحتياطية.')
  }

  const { id } = await ctx.params
  const record = await db.backupRecord.findFirst({
    where: { id, tenantId: session.tenantId, status: 'SUCCESS' },
  })
  if (!record) return fail(404, 'NOT_FOUND', 'النسخة غير موجودة.')

  const safe = path.basename(record.storageReference)
  const full = path.join(process.cwd(), 'storage', 'backups', safe)
  try {
    const buffer = fs.readFileSync(full)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safe}"`,
        'Content-Length': String(buffer.length),
      },
    })
  } catch {
    return fail(404, 'NOT_FOUND', 'ملف النسخة غير موجود على التخزين.')
  }
}
