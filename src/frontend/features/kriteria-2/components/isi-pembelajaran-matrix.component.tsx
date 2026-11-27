'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { appRoutes } from '@shared/constants/app-routes';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { toggleMkProfilLulusanAction } from '@backend/features/kriteria-2/actions/toggle-mk-profil-lulusan.action';
import type { IsiPembelajaranMatrixData } from '@backend/features/kriteria-2/queries/get-isi-pembelajaran-matrix.query';
import { MatrixGrid } from '../../../shared/components/lkps/matrix-grid.component';
import type { MatrixGridColumn, MatrixGridRow } from '../../../shared/components/lkps/matrix-grid.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';

/**
 * Shared across all three of 2.B.1/2.B.2/2.B.3's own matrix/editor components (one `sessionStorage`
 * key, agreed in the phase 10 item-2 workgroup thread): confirming the verified→submitted demotion
 * once on any of the three tables covers the rest of the browser session, rather than nagging the
 * same user again on the next tab.
 */
const DEMOTE_CONFIRM_KEY = 'lkps.kurikulumPemetaan.demoteConfirmed';

export type IsiPembelajaranMatrixProps = {
  data: IsiPembelajaranMatrixData;
  /** The shared "Pemetaan Kurikulum" record's current status (DESIGN §7.7's `KurikulumPemetaanBar`). */
  status: EntryStatus;
  isKaprodi: boolean;
  readOnly: boolean;
};

function hasConfirmedDemote(): boolean {
  try {
    return window.sessionStorage.getItem(DEMOTE_CONFIRM_KEY) === 'true';
  } catch {
    return false;
  }
}

function markDemoteConfirmed(): void {
  try {
    window.sessionStorage.setItem(DEMOTE_CONFIRM_KEY, 'true');
  } catch {
    // Private browsing or storage disabled: the dialog just asks again next time, which is safe.
  }
}

/**
 * TRD §7.6, DESIGN §7.7: wraps the shared `MatrixGrid`, unmodified, with 2.B.1's rows/columns and
 * `toggleMkProfilLulusanAction`. The once-per-session demotion confirm sits here, not inside
 * `MatrixGrid` (the phase PRD's own design decision) — `MatrixGrid` already flips a cell
 * optimistically before `onToggle` resolves, so the dialog is awaited **inside** `onToggle`
 * itself: a cancel resolves `false`, which rolls the optimistic flip back exactly like a failed
 * save would.
 */
export function IsiPembelajaranMatrix({ data, status, isKaprodi, readOnly }: IsiPembelajaranMatrixProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const resolveRef = useRef<((proceed: boolean) => void) | null>(null);

  const mappedSet = useMemo(() => new Set(data.mapped), [data.mapped]);

  function resolveConfirm(proceed: boolean): void {
    setConfirmOpen(false);
    const resolve = resolveRef.current;
    resolveRef.current = null;
    resolve?.(proceed);
  }

  function waitForDemoteConfirm(): Promise<boolean> {
    setConfirmOpen(true);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }

  async function handleToggle(mataKuliahId: string, profilLulusanId: string, next: boolean): Promise<boolean> {
    if (status === 'verified' && !isKaprodi && !hasConfirmedDemote()) {
      const proceed = await waitForDemoteConfirm();
      if (!proceed) return false;
      markDemoteConfirmed();
    }

    const result = await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: next });
    if (!result.ok) {
      toast.error(result.message);
      return false;
    }
    router.refresh();
    return true;
  }

  if (data.columns.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        message="Belum ada Profil Lulusan. Tambahkan di Master Data → Profil Lulusan."
        actionLabel="Buka Profil Lulusan"
        onAction={() => router.push(appRoutes.masterProfilLulusan)}
      />
    );
  }

  if (data.rows.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        message="Belum ada Mata Kuliah aktif. Tambahkan di Master Data → Mata Kuliah."
        actionLabel="Buka Mata Kuliah"
        onAction={() => router.push(appRoutes.masterMataKuliah)}
      />
    );
  }

  const rows: MatrixGridRow[] = data.rows.map((row) => ({ id: row.id, label: `${row.kode} · ${row.nama}`, disabled: row.disabled }));
  const columns: MatrixGridColumn[] = data.columns.map((column) => ({ id: column.id, label: column.kode }));

  return (
    <>
      <MatrixGrid
        rowHeader="Mata Kuliah"
        rows={rows}
        columns={columns}
        isChecked={(rowId, columnId) => mappedSet.has(`${rowId}::${columnId}`)}
        onToggle={handleToggle}
        cellLabel={(row, column) => `${row.label} – ${column.label}`}
        readOnly={readOnly}
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) resolveConfirm(false);
        }}
        title="Pemetaan sudah terverifikasi"
        description="Pemetaan Kurikulum ini sudah terverifikasi. Mengubah satu sel akan mengembalikan statusnya ke Diajukan sampai Kaprodi memverifikasi ulang."
        confirmLabel="Lanjutkan"
        cancelLabel="Batal"
        onConfirm={() => resolveConfirm(true)}
      />
    </>
  );
}
