import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi, ok, ApiError } from '@/lib/http'
import { emitOutbox, logAudit } from '@/lib/outbox'
import { isAllowedMime, isAllowedSize, saveAttachmentFile } from '@/lib/storage'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  return withApi(req, { permission: 'prescriptions.update' }, async (session) => {
    const { id } = await ctx.params
    const prescription = await db.prescription.findFirst({
      where: { id, tenantId: session.tenantId, deletedAt: null },
    })
    if (!prescription) throw new ApiError(404, 'NOT_FOUND', 'الوصفة غير موجودة.')

    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) throw new ApiError(400, 'NO_FILE', 'لم يتم اختيار ملف.')

    if (!isAllowedMime(file.type)) {
      throw new ApiError(400, 'BAD_MIME', 'الصيغ المسموحة: JPG / PNG / WEBP / PDF')
    }
    if (!isAllowedSize(file.size)) {
      throw new ApiError(400, 'TOO_LARGE', 'حجم الملف كبير (الحد 8MB)')
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const { storageKey, checksum } = saveAttachmentFile(buffer)

    const attachment = await db.$transaction(async (tx) => {
      const att = await tx.attachment.create({
        data: {
          tenantId: session.tenantId,
          fileName: file.name.slice(0, 200),
          storageKey,
          mimeType: file.type,
          fileSize: file.size,
          checksumSha256: checksum,
          uploadedBy: session.userId,
        },
      })
      await tx.prescription.update({
        where: { id },
        data: { attachmentId: att.id },
      })
      await logAudit(tx, {
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: 'prescription.attachment_uploaded',
        entityType: 'prescription',
        entityId: id,
        after: { attachmentId: att.id, mimeType: file.type, fileSize: file.size },
      })
      return att
    })

    return ok({
      attachment: {
        id: attachment.id,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        fileSize: attachment.fileSize,
      },
    })
  })
}
