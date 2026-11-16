'use client';

import { useCallback, useRef, useState } from 'react';
import type { UploadedFile } from '@shared/types/file-ref.type';
import { uploadLimits } from '@shared/constants/upload-limits';

const MESSAGE_BY_STATUS: Record<number, string> = {
  413: `Ukuran file melebihi ${uploadLimits.maxSizeMb} MB.`,
  415: 'Jenis file tidak didukung.',
};

export type FileUploadState = {
  upload: (file: File) => Promise<UploadedFile | null>;
  uploading: boolean;
  /** 0–100 while a file is in flight. */
  progress: number;
  error: string | null;
  clearError: () => void;
};

/**
 * XHR rather than fetch: only XHR reports real upload progress, which DESIGN §6.2's
 * "Uploading" state needs.
 */
export function useFileUpload(): FileUploadState {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<XMLHttpRequest | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const upload = useCallback(async (file: File): Promise<UploadedFile | null> => {
    // Cheap client-side guard so an obviously oversized file never leaves the browser; the
    // server re-checks and remains the authority.
    if (file.size > uploadLimits.maxSizeBytes) {
      setError(`Ukuran file melebihi ${uploadLimits.maxSizeMb} MB.`);
      return null;
    }

    setUploading(true);
    setProgress(0);
    setError(null);

    const body = new FormData();
    body.append('file', file);

    try {
      return await new Promise<UploadedFile | null>((resolve) => {
        const request = new XMLHttpRequest();
        inFlight.current = request;
        request.open('POST', '/api/files');

        request.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
        });

        request.addEventListener('load', () => {
          if (request.status >= 200 && request.status < 300) {
            resolve(JSON.parse(request.responseText) as UploadedFile);
            return;
          }
          setError(MESSAGE_BY_STATUS[request.status] ?? 'Terjadi kesalahan. Coba lagi.');
          resolve(null);
        });

        request.addEventListener('error', () => {
          setError('Terjadi kesalahan. Coba lagi.');
          resolve(null);
        });

        request.send(body);
      });
    } finally {
      inFlight.current = null;
      setUploading(false);
      setProgress(0);
    }
  }, []);

  return { upload, uploading, progress, error, clearError };
}
