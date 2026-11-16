import { uploadLimits } from '@shared/constants/upload-limits';

/**
 * The single place the configurable upload limit (PRD FR-10.3) is resolved. The server is the
 * only enforcement point; `uploadLimits` stays the client-side hint and cheap pre-check.
 */
export function getMaxUploadBytes(): number {
  const configured = Number(process.env.MAX_UPLOAD_MB);
  const megabytes = Number.isFinite(configured) && configured > 0 ? configured : uploadLimits.maxSizeMb;
  return Math.floor(megabytes * 1024 * 1024);
}
