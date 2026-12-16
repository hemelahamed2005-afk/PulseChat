import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_MEDIA_BYTES = 12 * 1024 * 1024; // 12 MB

const ALLOWED_MEDIA_MIME_MAP = new Map<string, { ext: string; kind: 'image' | 'video' | 'audio' | 'document' }>([
  ['image/jpeg', { ext: 'jpg', kind: 'image' }],
  ['image/png', { ext: 'png', kind: 'image' }],
  ['image/webp', { ext: 'webp', kind: 'image' }],
  ['image/gif', { ext: 'gif', kind: 'image' }],
  ['video/mp4', { ext: 'mp4', kind: 'video' }],
  ['video/webm', { ext: 'webm', kind: 'video' }],
  ['audio/webm', { ext: 'webm', kind: 'audio' }],
  ['audio/ogg', { ext: 'ogg', kind: 'audio' }],
  ['audio/mp4', { ext: 'm4a', kind: 'audio' }],
  ['audio/mpeg', { ext: 'mp3', kind: 'audio' }],
  ['application/pdf', { ext: 'pdf', kind: 'document' }],
]);

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  pdf: 'application/pdf',
};

const SAFE_MEDIA_FILENAME_REGEX = /^media_[a-f0-9\-]{36}\.(jpg|png|webp|gif|mp4|webm|ogg|m4a|mp3|pdf)$/;

export function getUploadsBaseDir(): string {
  const dir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function saveUploadedMedia(params: {
  mimeType: string;
  dataBase64: string;
  originalName?: string;
}): {
  fileName: string;
  url: string;
  attachmentType: 'image' | 'video' | 'audio' | 'document';
  sizeBytes: number;
} {
  const normalizedMime = params.mimeType.split(';')[0].trim().toLowerCase();
  const meta = ALLOWED_MEDIA_MIME_MAP.get(normalizedMime);
  if (!meta) {
    const err = new Error('Unsupported file type. Allowed: images, MP4/WebM videos, voice audio, and PDF.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  const rawBase64 = params.dataBase64.includes(',')
    ? params.dataBase64.split(',').pop() || ''
    : params.dataBase64;
  if (!rawBase64 || rawBase64.length > Math.ceil((MAX_MEDIA_BYTES * 4) / 3) + 64) {
    const err = new Error('File is empty or exceeds the 12 MB attachment limit.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    const err = new Error('File exceeds the 12 MB attachment limit.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  const baseDir = getUploadsBaseDir();
  const storedName = `media_${crypto.randomUUID()}.${meta.ext}`;
  const targetPath = path.resolve(baseDir, storedName);
  if (!targetPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid upload target path.');
  }

  fs.writeFileSync(targetPath, buffer);

  return {
    fileName: storedName,
    url: `/api/media/${storedName}`,
    attachmentType: meta.kind,
    sizeBytes: buffer.length,
  };
}

export function resolveUploadedMedia(fileName: string): {
  filePath: string;
  mimeType: string;
} | null {
  if (!SAFE_MEDIA_FILENAME_REGEX.test(fileName)) {
    return null;
  }
  const baseDir = getUploadsBaseDir();
  const resolved = path.resolve(baseDir, fileName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  const ext = fileName.split('.').pop() || '';
  const mimeType = EXT_TO_MIME[ext] || 'application/octet-stream';
  return { filePath: resolved, mimeType };
}
