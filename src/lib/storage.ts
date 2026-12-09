import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

// مخزن المرفقات المحلي — أسماء عشوائية وليست مسارات يختارها المستخدم
const ATTACHMENTS_DIR = path.join(process.cwd(), 'storage', 'attachments')
const MAX_SIZE = 8 * 1024 * 1024
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

export function ensureStorage(): void {
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true })
}

export function isAllowedMime(mime: string): boolean {
  return ALLOWED_MIME.includes(mime)
}

export function isAllowedSize(size: number): boolean {
  return size > 0 && size <= MAX_SIZE
}

export function saveAttachmentFile(buffer: Buffer): { storageKey: string; checksum: string } {
  ensureStorage()
  const key = `${crypto.randomUUID()}${Math.random().toString(36).slice(2, 8)}`
  fs.writeFileSync(path.join(ATTACHMENTS_DIR, key), buffer)
  return {
    storageKey: key,
    checksum: crypto.createHash('sha256').update(buffer).digest('hex'),
  }
}

export function readAttachmentFile(storageKey: string): Buffer | null {
  const safe = path.basename(storageKey)
  const full = path.join(ATTACHMENTS_DIR, safe)
  try {
    return fs.readFileSync(full)
  } catch {
    return null
  }
}

const BACKUPS_DIR = path.join(process.cwd(), 'storage', 'backups')

export function saveBackupFile(sourcePath: string): { storageReference: string; checksum: string; sizeBytes: number } {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true })
  const key = `optiqueflow-backup-${localStamp()}.db`
  fs.copyFileSync(sourcePath, path.join(BACKUPS_DIR, key))
  const buf = fs.readFileSync(path.join(BACKUPS_DIR, key))
  return {
    storageReference: key,
    checksum: crypto.createHash('sha256').update(buf).digest('hex'),
    sizeBytes: buf.length,
  }
}

export function backupDir(): string {
  return BACKUPS_DIR
}

function localStamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}
