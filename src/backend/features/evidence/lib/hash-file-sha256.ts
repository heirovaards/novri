import { createHash } from 'node:crypto';

export function hashFileSha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}
