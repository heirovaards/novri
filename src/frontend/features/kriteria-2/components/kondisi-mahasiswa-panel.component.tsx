'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { TableStatus } from '@shared/types/table-status.type';
import type { KondisiMahasiswaCard } from '@backend/features/kriteria-2/queries/list-kondisi-mahasiswa.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { YearCardList } from '../../../shared/components/lkps/year-card-list.component';
import type { YearCard } from '../../../shared/components/lkps/year-card-list.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { KondisiMahasiswaForm } from './kondisi-mahasiswa-form.component';

/**
 * The four pages of Kriteria 2 built so far, hardcoded here rather than read from `appRoutes`:
 * this phase's table verticals are built in parallel against a leader who adds these exact routes
 * to `appRoutes`/`navItems` only after every vertical reports back, so no two subagents may edit
 * that shared file (`unit-spmi-panel.component.tsx` set this precedent in Kriteria 1).
 *
 * Phase 10 added 2.B.1–2.B.3; this screen is `entries.manage_all`-only already, so every one of
 * them (2.B.2 included) is always shown — no Dosen-filter needed here.
 */
const KRITERIA_2_TABLES: CriterionTab[] = [
  { code: '2.A.1', href: '/kriteria-2/data-mahasiswa' },
  { code: '2.A.2', href: '/kriteria-2/asal-mahasiswa' },
  { code: '2.A.3', href: '/kriteria-2/kondisi-mahasiswa' },
  { code: '2.B.1', href: '/kriteria-2/isi-pembelajaran' },
  { code: '2.B.2', href: '/kriteria-2/pemetaan-cpl-pl' },
  { code: '2.B.3', href: '/kriteria-2/peta-pemenuhan-cpl' },
  { code: '2.B.4–2.B.5', href: '/kriteria-2/data-lulusan' },
  { code: '2.B.6', href: '/kriteria-2/kepuasan-pengguna' },
  { code: '2.C', href: '/kriteria-2/fleksibilitas-pembelajaran' },
  { code: '2.D', href: '/kriteria-2/rekognisi-lulusan' },
  { code: 'Pratinjau', href: '/kriteria-2/pratinjau' },
];

export type KondisiMahasiswaPanelProps = {
  /** Always exactly three: TS-2, TS-1, TS, in that order. */
  cards: KondisiMahasiswaCard[];
  tableStatus?: TableStatus;
  selectedYearId: string;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=mhs_kondisi:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

/**
 * Tabel 2.A.3's work screen body (DESIGN §7.4): `YearCardList` on the left, the selected cohort's
 * form on the right. The first consumer of `YearCardList` in this codebase, so `?tahun=<cohortYearId>`
 * is a new convention, not an established one — chosen so the open card survives a refresh, the
 * same reasoning behind every other sheet/drawer's own search param.
 *
 * Switching cards while the form has unsaved edits asks first (DESIGN §7.4's last bullet):
 * `KondisiMahasiswaForm` reports its own dirtiness up through `onDirtyChange` since there is no
 * `EntitySheet` here to carry `useUnsavedChangesGuard`'s `onBeforeClose`, so the guard lives here
 * instead, at the point the switch itself happens.
 */
export function KondisiMahasiswaPanel({ cards, tableStatus, selectedYearId, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: KondisiMahasiswaPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isDirty, setIsDirty] = useState(false);
  const [pendingYearId, setPendingYearId] = useState<string | null>(null);

  function setQuery(patch: { tahun?: string; riwayat?: string | null }) {
    const params = new URLSearchParams(searchParams.toString());
    if (patch.tahun !== undefined) params.set('tahun', patch.tahun);
    if (patch.riwayat !== undefined) {
      if (patch.riwayat) params.set('riwayat', patch.riwayat);
      else params.delete('riwayat');
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function selectYear(yearId: string) {
    if (yearId === selectedYearId) return;
    if (!isDirty) {
      setQuery({ tahun: yearId });
      return;
    }
    setPendingYearId(yearId);
  }

  function discardAndSwitch() {
    const target = pendingYearId;
    setPendingYearId(null);
    setIsDirty(false);
    if (target) setQuery({ tahun: target });
  }

  const selected = cards.find((card) => card.year.id === selectedYearId) ?? cards[0]!;

  const yearCards: YearCard[] = cards.map((card) => ({
    year: card.year,
    status: card.row?.status,
    // PRD §8.13 / DESIGN §8: Aktif, Lulus, DO are the year card's key numbers — not Mahasiswa
    // Baru, which is derived and always shown inside the form instead.
    metrics: card.row
      ? [
          { label: 'Aktif', value: card.row.aktifTs === null ? '—' : String(card.row.aktifTs) },
          { label: 'Lulus', value: card.row.lulusTs === null ? '—' : String(card.row.lulusTs) },
          { label: 'DO', value: card.row.doTs === null ? '—' : String(card.row.doTs) },
        ]
      : undefined,
  }));

  return (
    <div>
      <TableWorkHeader tableCode="2.A.3" title="Kondisi Jumlah Mahasiswa" status={tableStatus} previewHref="/kriteria-2/pratinjau" importKey="2a3" importDisabled={readOnly} />
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.A.3" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <div className="flex flex-col gap-2 rounded-md border border-border p-4">
          <h2 className="text-[13px] font-semibold text-foreground">Data per Angkatan</h2>
          <YearCardList cards={yearCards} selectedYearId={selectedYearId} onSelect={selectYear} />
        </div>

        <KondisiMahasiswaForm
          key={selected.year.id}
          card={selected}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onSaved={() => {
            setIsDirty(false);
            router.refresh();
          }}
          onHistory={selected.row ? () => setQuery({ riwayat: `mhs_kondisi:${selected.row!.id}` }) : undefined}
          onDirtyChange={setIsDirty}
        />
      </div>

      <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && setQuery({ riwayat: null })} entries={historyEntries ?? []} />

      <ConfirmDialog
        open={pendingYearId !== null}
        onOpenChange={(open) => !open && setPendingYearId(null)}
        title="Buang perubahan yang belum disimpan?"
        description="Perubahan pada formulir ini akan hilang."
        confirmLabel="Buang"
        destructive
        onConfirm={discardAndSwitch}
      />
    </div>
  );
}
