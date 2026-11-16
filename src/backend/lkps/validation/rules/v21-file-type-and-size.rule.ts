import { uploadLimits } from '@shared/constants/upload-limits';
import type { RuleViolation } from '@shared/types/action-result.type';

export type FileTypeAndSizeViolation = { violation: RuleViolation; reason: 'size' | 'type' };

/**
 * V-21 (PRD §10): the real file type must be PDF, JPG or PNG and the size within the limit.
 * `mime` is what content sniffing found, never what the client claimed; null means the bytes
 * matched no known signature.
 *
 * `reason` exists so the upload handler can answer 413 for size and 415 for type — neither
 * maps to an `ActionErrorCode`, so it cannot go through `jsonErrorResponse`.
 */
export function ruleV21FileTypeAndSize(params: { mime: string | null; sizeBytes: number; maxSizeBytes: number }): FileTypeAndSizeViolation | null {
  // Size first, matching TRD §16.2's order: oversize bodies are rejected before the type matters.
  if (params.sizeBytes > params.maxSizeBytes) {
    const limitMb = Math.floor(params.maxSizeBytes / (1024 * 1024));
    return {
      reason: 'size',
      violation: { ruleId: 'V-21', severity: 'error', field: 'file', message: `Ukuran file melebihi ${limitMb} MB.` },
    };
  }

  const allowed = uploadLimits.allowedMimeTypes as readonly string[];
  if (params.mime === null || !allowed.includes(params.mime)) {
    return {
      reason: 'type',
      violation: { ruleId: 'V-21', severity: 'error', field: 'file', message: 'Jenis file tidak didukung.' },
    };
  }

  return null;
}
