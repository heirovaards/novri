'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, ListTree } from 'lucide-react';
import { toast } from 'sonner';
import type { CplWithCpmkRow, CpmkRow } from '@backend/features/master/queries/list-cpl-with-cpmk.query';
import { archiveMasterRecordAction } from '@backend/features/master/actions/archive-master-record.action';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../../../shared/components/ui/accordion';
import { Button } from '../../../shared/components/ui/button';
import { Switch } from '../../../shared/components/ui/switch';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { FilterBar } from '../../../shared/components/data/filter-bar.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { CplForm } from './cpl-form.component';
import { CpmkForm } from './cpmk-form.component';

export function CplCpmkAccordion({ rows }: { rows: CplWithCpmkRow[] }) {
  const router = useRouter();
  const [cplSheet, setCplSheet] = useState<CplWithCpmkRow | 'new' | null>(null);
  const [cpmkSheet, setCpmkSheet] = useState<{ cplId: string; record: CpmkRow | 'new' } | null>(null);
  const [archiveCplTarget, setArchiveCplTarget] = useState<CplWithCpmkRow | null>(null);
  const [archiveCpmkTarget, setArchiveCpmkTarget] = useState<CpmkRow | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const visibleRows = rows.filter((row) => showArchived || row.active);

  async function handleArchiveCpl() {
    if (!archiveCplTarget) return;
    const result = await archiveMasterRecordAction({ master: 'cpl', id: archiveCplTarget.id, archived: archiveCplTarget.active });
    if (result.ok) {
      toast.success(archiveCplTarget.active ? 'CPL diarsipkan.' : 'CPL dipulihkan.');
      setCplSheet(null);
      router.refresh();
    } else {
      toast.error(result.message);
    }
    setArchiveCplTarget(null);
  }

  async function handleArchiveCpmk() {
    if (!archiveCpmkTarget) return;
    const result = await archiveMasterRecordAction({ master: 'cpmk', id: archiveCpmkTarget.id, archived: archiveCpmkTarget.active });
    if (result.ok) {
      toast.success(archiveCpmkTarget.active ? 'CPMK diarsipkan.' : 'CPMK dipulihkan.');
      setCpmkSheet(null);
      router.refresh();
    } else {
      toast.error(result.message);
    }
    setArchiveCpmkTarget(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setCplSheet('new')}>
          <Plus className="size-4" /> Tambah CPL
        </Button>
      </div>
      <FilterBar hasActiveFilters={showArchived} onReset={() => setShowArchived(false)}>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} /> Tampilkan arsip
        </label>
      </FilterBar>
      {visibleRows.length === 0 ? (
        <EmptyState icon={ListTree} message="Belum ada CPL." />
      ) : (
        <Accordion type="multiple" className="rounded-md border border-border px-4">
          {visibleRows.map((cpl) => {
            const visibleCpmk = cpl.cpmk.filter((item) => showArchived || item.active);
            return (
              <AccordionItem key={cpl.id} value={cpl.id}>
                {/* "Ubah" sits beside the trigger, never inside it: a <button> nested in the
                    trigger's own <button> is invalid HTML and a serious axe `nested-interactive`
                    finding, and Tab cannot reach the inner control reliably. */}
                <div className="flex items-center gap-2">
                  <AccordionTrigger className="pr-2">
                    <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5 text-left">
                        <span className="font-semibold">{cpl.kode}</span>
                        <span className="text-sm text-muted-foreground">{cpl.deskripsi}</span>
                      </div>
                      <StatusBadge status={cpl.active ? 'active' : 'inactive'} />
                    </div>
                  </AccordionTrigger>
                  <Button type="button" variant="outline" size="sm" aria-label={`Ubah ${cpl.kode}`} onClick={() => setCplSheet(cpl)}>
                    Ubah
                  </Button>
                </div>
                <AccordionContent>
                  <div className="flex flex-col gap-2">
                    {visibleCpmk.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Belum ada CPMK.</p>
                    ) : (
                      visibleCpmk.map((cpmk) => (
                        <button
                          key={cpmk.id}
                          type="button"
                          onClick={() => setCpmkSheet({ cplId: cpl.id, record: cpmk })}
                          className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-brand-50"
                        >
                          <span>
                            <span className="font-semibold">{cpmk.kode}</span> · {cpmk.deskripsi}
                          </span>
                          <StatusBadge status={cpmk.active ? 'active' : 'inactive'} />
                        </button>
                      ))
                    )}
                    <div>
                      <Button type="button" variant="outline" size="sm" onClick={() => setCpmkSheet({ cplId: cpl.id, record: 'new' })}>
                        <Plus className="size-4" /> Tambah CPMK
                      </Button>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
      <EntitySheet open={cplSheet !== null} onOpenChange={(open) => !open && setCplSheet(null)} title={cplSheet === 'new' ? 'Tambah CPL' : 'Ubah CPL'}>
        {cplSheet ? (
          <CplForm
            record={cplSheet === 'new' ? null : cplSheet}
            onDone={() => {
              setCplSheet(null);
              router.refresh();
            }}
            onArchiveToggle={cplSheet !== 'new' ? () => setArchiveCplTarget(cplSheet) : undefined}
          />
        ) : null}
      </EntitySheet>
      <EntitySheet open={cpmkSheet !== null} onOpenChange={(open) => !open && setCpmkSheet(null)} title={cpmkSheet?.record === 'new' ? 'Tambah CPMK' : 'Ubah CPMK'}>
        {cpmkSheet ? (
          <CpmkForm
            cplId={cpmkSheet.cplId}
            record={cpmkSheet.record === 'new' ? null : cpmkSheet.record}
            onDone={() => {
              setCpmkSheet(null);
              router.refresh();
            }}
            onArchiveToggle={cpmkSheet.record !== 'new' ? () => setArchiveCpmkTarget(cpmkSheet.record as CpmkRow) : undefined}
          />
        ) : null}
      </EntitySheet>
      {archiveCplTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setArchiveCplTarget(null)}
          title={archiveCplTarget.active ? 'Arsipkan CPL?' : 'Pulihkan CPL?'}
          description={archiveCplTarget.active ? `"${archiveCplTarget.kode}" tidak akan tersedia pada pemilihan baru.` : `"${archiveCplTarget.kode}" akan tersedia kembali pada pemilihan baru.`}
          confirmLabel={archiveCplTarget.active ? 'Arsipkan' : 'Pulihkan'}
          destructive={archiveCplTarget.active}
          onConfirm={handleArchiveCpl}
        />
      ) : null}
      {archiveCpmkTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setArchiveCpmkTarget(null)}
          title={archiveCpmkTarget.active ? 'Arsipkan CPMK?' : 'Pulihkan CPMK?'}
          description={
            archiveCpmkTarget.active ? `"${archiveCpmkTarget.kode}" tidak akan tersedia pada pemilihan baru.` : `"${archiveCpmkTarget.kode}" akan tersedia kembali pada pemilihan baru.`
          }
          confirmLabel={archiveCpmkTarget.active ? 'Arsipkan' : 'Pulihkan'}
          destructive={archiveCpmkTarget.active}
          onConfirm={handleArchiveCpmk}
        />
      ) : null}
    </div>
  );
}
