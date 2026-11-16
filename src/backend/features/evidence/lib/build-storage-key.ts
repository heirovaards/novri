import { randomUUID } from 'node:crypto';

export function buildStorageKey(params: { prodiId: string; ext: string; now?: Date }): string {
  const now = params.now ?? new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${params.prodiId}/${year}/${month}/${randomUUID()}.${params.ext}`;
}
