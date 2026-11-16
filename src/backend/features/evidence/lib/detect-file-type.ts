import { fileTypeFromBuffer } from 'file-type';

export type DetectedFileType = { ext: string; mime: string };

/**
 * Reads the real type from the bytes. Returns null when the content matches no known
 * signature (a plain text file renamed .pdf, for example) — the caller treats that as
 * unsupported rather than trusting the client's extension or MIME header.
 */
export async function detectFileType(buffer: Buffer): Promise<DetectedFileType | null> {
  const detected = await fileTypeFromBuffer(buffer);
  return detected ? { ext: detected.ext, mime: detected.mime } : null;
}
