'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import { Button } from '../../../shared/components/ui/button';
import { TableImportDialog } from './table-import-dialog.component';

/** Opens `TableImportDialog` for one `tableImportCatalog` key and refreshes the screen on commit. */
export function TableImportButton({ importKey, disabled, label }: { importKey: string; disabled?: boolean; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
        <Upload aria-hidden /> {label ?? 'Impor Excel'}
      </Button>
      <TableImportDialog importKey={importKey} open={open} onOpenChange={setOpen} onCommitted={() => router.refresh()} />
    </>
  );
}
