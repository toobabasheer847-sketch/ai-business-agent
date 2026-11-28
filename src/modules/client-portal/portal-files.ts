import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { BadRequestException, Injectable } from '@nestjs/common';

export const MAX_PORTAL_FILE_BYTES = 5 * 1024 * 1024;
export const PORTAL_SCAN_NOTE =
  'No malware scanner is configured. The file was checked for type and size only.';

const PDF = Buffer.from('%PDF', 'ascii');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const EXTENSIONS = ['.pdf', '.txt', '.png', '.jpg', '.jpeg'] as const;

export function newPortalToken() {
  return randomBytes(32).toString('base64url');
}

export function hashPortalToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function stripControls(value: string) {
  let cleaned = '';
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code > 31 && code !== 127) cleaned += char;
  }
  return cleaned;
}

export function preparePortalFile(originalName: string, buffer: Buffer) {
  if (!originalName || typeof originalName !== 'string') {
    throw new BadRequestException('A file name is required.');
  }
  const base = path.basename(originalName.replace(/\\/g, '/')).trim();
  const cleaned = stripControls(base)
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    !cleaned ||
    cleaned === '.' ||
    cleaned === '..' ||
    cleaned.includes('..')
  ) {
    throw new BadRequestException('Invalid file name.');
  }
  const name = cleaned.slice(0, 180);
  const ext = path.extname(name).toLowerCase();
  if (!(EXTENSIONS as readonly string[]).includes(ext)) {
    throw new BadRequestException('Upload a PDF, TXT, PNG, or JPEG file.');
  }
  if (buffer.length === 0) {
    throw new BadRequestException('The uploaded file is empty.');
  }
  if (buffer.length > MAX_PORTAL_FILE_BYTES) {
    throw new BadRequestException('File exceeds the 5MB limit.');
  }
  if (ext === '.pdf' && !buffer.subarray(0, 4).equals(PDF)) {
    throw new BadRequestException('File is not a valid PDF.');
  }
  if (ext === '.png' && !buffer.subarray(0, 4).equals(PNG)) {
    throw new BadRequestException('File is not a valid PNG.');
  }
  if (
    (ext === '.jpg' || ext === '.jpeg') &&
    !buffer.subarray(0, 3).equals(JPEG)
  ) {
    throw new BadRequestException('File is not a valid JPEG.');
  }
  if (ext === '.txt' && buffer.includes(0)) {
    throw new BadRequestException('Text files cannot contain binary data.');
  }
  return { name, ext, scanned: false as const, note: PORTAL_SCAN_NOTE };
}

export function portalStorageKey(
  tenantId: string,
  clientId: string,
  fileId: string,
  ext: string,
) {
  const uuid = /^[0-9a-f-]{36}$/i;
  if (![tenantId, clientId, fileId].every((value) => uuid.test(value))) {
    throw new BadRequestException('Invalid file location.');
  }
  if (!(EXTENSIONS as readonly string[]).includes(ext)) {
    throw new BadRequestException('Invalid file location.');
  }
  return `${tenantId}/${clientId}/${fileId}${ext}`;
}

export function resolvePortalPath(root: string, storageKey: string) {
  if (
    !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|txt|png|jpg|jpeg)$/i.test(
      storageKey,
    )
  ) {
    throw new BadRequestException('Invalid file location.');
  }
  const full = path.resolve(root, storageKey);
  const base = path.resolve(root);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new BadRequestException('Invalid file location.');
  }
  return full;
}

@Injectable()
export class PortalFileStore {
  constructor(
    private readonly root = path.join(process.cwd(), 'storage', 'portal'),
  ) {}

  async save(storageKey: string, buffer: Buffer) {
    const full = resolvePortalPath(this.root, storageKey);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, buffer);
  }

  async read(storageKey: string) {
    return readFile(resolvePortalPath(this.root, storageKey));
  }
}
