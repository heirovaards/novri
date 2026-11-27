'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { toggleCplProfilLulusanAction } from '@backend/features/kriteria-2/actions/toggle-cpl-profil-lulusan.action';
import { MatrixGrid } from '../../../shared/components/lkps/matrix-grid.component';
import type { MatrixGridColumn, MatrixGridRow } from '../../../shared/components/lkps/matrix-grid.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';

/** Shared across 2.B.1/2.B.2/2.B.3: confirming once on any of the three tables covers the rest of the browser session. */
const DEMOTE_CONFIRM_KEY = 'lkps.kurikulumPemetaan.demoteConfirmed';

export type CplProfilLulusanMatrixProps = {
  rows: { id: string; kode: string; deskripsi: string }[];
  columns: { id: string; kode: string }[];
  mapped: { cplId: string; profilLulusanId: string }[];
  /** `kurikulum_pemetaan` is `verified` and the caller is not Kaprodi: the next toggle demotes it to `submitted` (PRD §7.2 rule 6). */
  wouldDemoteVerified: boolean;
  readOnly: boolean;
};

/**
 * Tabel 2.B.2's matrix editor (PRD §8.15, DESIGN §7.7): a thin client wrapper around the shared
 * `MatrixGrid`, holding the once-per-session confirm for the verified→submitted demotion the
 * phase file asks for. `entries.manage_all` is the whole gate — every caller who reaches this
 * screen may edit every cell, so no row carries `disabled` the way 2.B.1's Dosen-owned rows do.
 */
export function CplProfilLulusanMatrix({ rows, columns, mapped, wouldDemoteVerified, readOnly }: CplProfilLulusanMatrixProps) {
  const router = useRouter();
  const [pendingConfirm, setPendingConfirm] = useState<((confirmed: boolean) => void) | null>(null);

  const mappedSet = new Set(mapped.map((pair) => `${pair.cplId}::${pair.profilLulusanId}`));
  const matrixRows: MatrixGridRow[] = rows.map((row) => ({ id: row.id, label: row.kode }));
  const matrixColumns: MatrixGridColumn[] = columns.map((column) => ({ id: column.id, label: column.kode }));

  async function confirmDemotionIfNeeded(): Promise<boolean> {
    if (!wouldDemoteVerified) return true;
    if (sessionStorage.getItem(DEMOTE_CONFIRM_KEY) === 'true') return true;
    return new Promise<boolean>((resolve) => setPendingConfirm(() => resolve));
  }

  async function handleToggle(rowId: string, columnId: string, next: boolean): Promise<boolean> {
    if (!(await confirmDemotionIfNeeded())) return false;

    const result = await toggleCplProfilLulusanAction({ cplId: rowId, profilLulusanId: columnId, checked: next });
    if (result.ok) {
      router.refresh();
      return true;
    }
    toast.error(result.message);
    return false;
  }

  return (
    <>
      <MatrixGrid
        rowHeader="CPL"
        rows={matrixRows}
        columns={matrixColumns}
        isChecked={(rowId, columnId) => mappedSet.has(`${rowId}::${columnId}`)}
        onToggle={handleToggle}
        cellLabel={(row, column) => `${row.label} × ${column.label}`}
        readOnly={readOnly}
      />
      <ConfirmDialog
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open) {
            pendingConfirm?.(false);
            setPendingConfirm(null);
          }
        }}
        title="Perubahan akan membatalkan verifikasi"
        description="Pemetaan Kurikulum sudah terverifikasi. Mengubah pemetaan ini akan mengembalikan statusnya ke Diajukan."
        confirmLabel="Lanjutkan"
        onConfirm={() => {
          sessionStorage.setItem(DEMOTE_CONFIRM_KEY, 'true');
          pendingConfirm?.(true);
          setPendingConfirm(null);
        }}
      />
    </>
  );
}
