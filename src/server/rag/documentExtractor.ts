import crypto from 'node:crypto';
import path from 'node:path';
import { extractText } from 'unpdf';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt', '.md']);
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/octet-stream', // some browsers send generic mime for .md/.txt
]);

export interface ValidatedFileMetadata {
  sanitizedFileName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || 'document.txt');
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
  return cleaned.slice(0, 120) || 'document.txt';
}

export function validateUploadedFile(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
): ValidatedFileMetadata {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds maximum allowed size of 15 MB.');
  }

  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported file type. Only PDF (.pdf), TXT (.txt), and Markdown (.md) files are allowed.');
  }

  const normalizedMime = (mimeType || 'application/octet-stream').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_MIMES.has(normalizedMime)) {
    throw new Error(`Unsupported MIME type: ${normalizedMime}`);
  }

  // Verify PDF magic bytes (%PDF-) if extension is .pdf
  if (ext === '.pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new Error('File has a .pdf extension but invalid PDF header bytes.');
    }
  }

  return {
    sanitizedFileName: sanitizeFileName(originalName),
    extension: ext,
    mimeType: ext === '.pdf' ? 'application/pdf' : ext === '.md' ? 'text/markdown' : 'text/plain',
    sizeBytes: buffer.length,
    sha256: computeSha256(buffer),
  };
}

export function cleanExtractedText(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export async function extractDocumentText(buffer: Buffer, extension: string): Promise<string> {
  const ext = extension.toLowerCase();
  if (ext === '.txt' || ext === '.md') {
    const cleaned = cleanExtractedText(buffer.toString('utf-8'));
    if (!cleaned) throw new Error('No readable text content found in uploaded text file.');
    return cleaned;
  }

  if (ext === '.pdf') {
    const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const extracted = await extractText(uint8, { mergePages: true });
    const rawText = Array.isArray(extracted.text) ? extracted.text.join('\n\n') : String(extracted.text ?? '');
    const cleaned = cleanExtractedText(rawText);
    if (!cleaned) {
      throw new Error('PDF contains no extractable text (scanned image PDFs require OCR before upload).');
    }
    return cleaned;
  }

  throw new Error(`Unsupported document extension: ${ext}`);
}
