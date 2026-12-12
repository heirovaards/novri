import { randomUUID } from 'node:crypto';

/**
 * Logs an unexpected server error with a unique short reference ID and returns a safe generic
 * Bahasa Indonesia message carrying that ID so users can quote it to Admin Sistem without ever
 * exposing stack traces or internal database errors (Phase 18 Step 4, TRD §20.3).
 */
export function logUnexpectedError(error: unknown): { refId: string; message: string } {
  const refId = `ERR-${randomUUID().slice(0, 8).toUpperCase()}`;
  console.error(`[${refId}]`, error);
  return {
    refId,
    message: `Terjadi kesalahan. Coba lagi. (Kode referensi: ${refId})`,
  };
}
