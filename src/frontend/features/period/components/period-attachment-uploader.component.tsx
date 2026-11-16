'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import type { FileRef } from '@shared/types/file-ref.type';
import type { PeriodAttachmentKind } from '@shared/constants/period-attachment-kinds';
import { periodAttachmentKindLabels } from '@shared/constants/period-attachment-kind-labels';
import { savePeriodAttachmentAction } from '@backend/features/period/actions/save-period-attachment.action';
import { removePeriodAttachmentAction } from '@backend/features/period/actions/remove-period-attachment.action';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Alert } from '../../../shared/components/ui/alert';

/** One period-level attachment (FR-10.7): exactly one file per kind, saved as soon as it is chosen. */
export function PeriodAttachmentUploader({ kind, file, readOnly = false }: { kind: PeriodAttachmentKind; file: FileRef | null; readOnly?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleChange(files: FileRef[]) {
    const next = files.at(-1) ?? null;
    setErrorMessage(null);

    startTransition(async () => {
      const result = next ? await savePeriodAttachmentAction({ kind, fileId: next.id }) : await removePeriodAttachmentAction({ kind });

      if (result.ok) {
        toast.success(next ? 'Tersimpan sebagai draf.' : 'Lampiran dihapus.');
        router.refresh();
        return;
      }

      setErrorMessage(result.message);
      toast.error(result.message);
    });
  }

  return (
    <div className="space-y-2">
      <EvidenceUploader label={periodAttachmentKindLabels[kind]} value={file ? [file] : []} onChange={handleChange} readOnly={readOnly || pending} />
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}
    </div>
  );
}
