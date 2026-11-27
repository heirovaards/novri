'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListTree, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { setCpmkMataKuliahAction } from '@backend/features/kriteria-2/actions/set-cpmk-mata-kuliah.action';
import type { PetaPemenuhanCplCpmk, PetaPemenuhanCplData, PetaPemenuhanCplMataKuliahOption } from '@backend/features/kriteria-2/queries/get-peta-pemenuhan-cpl.query';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../../../shared/components/ui/accordion';
import { Badge } from '../../../shared/components/ui/badge';
import { Button } from '../../../shared/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from '../../../shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '../../../shared/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../../shared/components/ui/tooltip';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';

const DEMOTE_CONFIRM_KEY = 'lkps.kurikulumPemetaan.demoteConfirmed';
const DISABLED_REASON = 'Hanya pengampu mata kuliah ini yang dapat mengubah.';

export type PetaPemenuhanCplEditorProps = {
  data: PetaPemenuhanCplData;
  /** The shared Pemetaan Kurikulum record's current status, to decide the demotion confirm. */
  mappingStatus: EntryStatus;
  /** A Kaprodi change keeps `verified` (PRD §7.2 rule 6); only a non-Kaprodi change demotes it. */
  isKaprodi: boolean;
  readOnly?: boolean;
};

function hasConfirmedDemotionThisSession(): boolean {
  try {
    return sessionStorage.getItem(DEMOTE_CONFIRM_KEY) === 'true';
  } catch {
    return false; // Storage unavailable (private mode, etc.): fall back to asking every time.
  }
}

function rememberDemotionConfirmed(): void {
  try {
    sessionStorage.setItem(DEMOTE_CONFIRM_KEY, 'true');
  } catch {
    // Ignore — the dialog simply shows again next time.
  }
}

/**
 * The accordion + multi-pick editor behind 2.B.3 (PRD §8.16, DESIGN §7.7) — deliberately not
 * `MatrixGrid`: a CPMK's Mata Kuliah set is a multi-select, not a checkbox cell, and the row list
 * (CPMK under CPL) has no second dimension to toggle against.
 *
 * The once-per-session verified→submitted demotion confirm (the phase file's "Rules to honour")
 * lives here, at the one call site every change passes through, gated by a `sessionStorage` flag
 * shared with 2.B.1/2.B.2's own editors (`lkps.kurikulumPemetaan.demoteConfirmed`) so confirming
 * once on any of the three tables covers the rest of the session.
 */
export function PetaPemenuhanCplEditor({ data, mappingStatus, isKaprodi, readOnly = false }: PetaPemenuhanCplEditorProps) {
  const router = useRouter();
  const [pendingCpmkId, setPendingCpmkId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ cpmkId: string; mataKuliahIds: string[] } | null>(null);

  async function applyChange(cpmkId: string, mataKuliahIds: string[]): Promise<void> {
    setPendingCpmkId(cpmkId);
    try {
      const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds });
      if (result.ok) router.refresh();
      else toast.error(result.message);
    } finally {
      setPendingCpmkId(null);
    }
  }

  function requestChange(cpmkId: string, mataKuliahIds: string[]): void {
    const wouldDemote = mappingStatus === 'verified' && !isKaprodi;
    if (wouldDemote && !hasConfirmedDemotionThisSession()) {
      setConfirmTarget({ cpmkId, mataKuliahIds });
      return;
    }
    void applyChange(cpmkId, mataKuliahIds);
  }

  function handleConfirm(): void {
    if (!confirmTarget) return;
    rememberDemotionConfirmed();
    const { cpmkId, mataKuliahIds } = confirmTarget;
    setConfirmTarget(null);
    void applyChange(cpmkId, mataKuliahIds);
  }

  if (data.cpl.length === 0) {
    return <EmptyState icon={ListTree} message="Belum ada CPL. Tambahkan di Master Data → CPL & CPMK." />;
  }

  return (
    <TooltipProvider>
      <Accordion type="multiple" className="rounded-md border border-border px-4">
        {data.cpl.map((cpl) => (
          <AccordionItem key={cpl.id} value={cpl.id}>
            <AccordionTrigger>
              <div className="flex flex-1 flex-wrap items-center justify-between gap-2 pr-2 text-left">
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold">{cpl.kode}</span>
                  <span className="text-sm text-muted-foreground">{cpl.deskripsi}</span>
                </div>
                <span className="text-xs text-muted-foreground">{cpl.cpmk.length} CPMK</span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <div className="flex flex-col gap-3">
                {cpl.cpmk.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada CPMK.</p>
                ) : (
                  cpl.cpmk.map((cpmk) => (
                    <CpmkRow
                      key={cpmk.id}
                      cpmk={cpmk}
                      options={data.mataKuliahOptions}
                      pending={pendingCpmkId === cpmk.id}
                      readOnly={readOnly}
                      onChange={(mataKuliahIds) => requestChange(cpmk.id, mataKuliahIds)}
                    />
                  ))
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <ConfirmDialog
        open={confirmTarget !== null}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
        title="Ubah pemetaan yang sudah terverifikasi?"
        description="Pemetaan Kurikulum ini sudah diverifikasi. Perubahan ini akan mengembalikannya ke status Diajukan."
        confirmLabel="Lanjutkan"
        onConfirm={handleConfirm}
      />
    </TooltipProvider>
  );
}

function CpmkRow({
  cpmk,
  options,
  pending,
  readOnly,
  onChange,
}: {
  cpmk: PetaPemenuhanCplCpmk;
  options: PetaPemenuhanCplMataKuliahOption[];
  pending: boolean;
  readOnly: boolean;
  onChange: (mataKuliahIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const mappedIds = new Set(cpmk.mataKuliah.map((mk) => mk.id));
  const addable = options.filter((option) => !mappedIds.has(option.id));
  const optionsById = new Map(options.map((option) => [option.id, option]));

  function remove(mataKuliahId: string): void {
    onChange(cpmk.mataKuliah.filter((mk) => mk.id !== mataKuliahId).map((mk) => mk.id));
  }

  function add(mataKuliahId: string): void {
    setOpen(false);
    onChange([...cpmk.mataKuliah.map((mk) => mk.id), mataKuliahId]);
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-border p-3">
      <div>
        <span className="font-semibold">{cpmk.kode}</span> <span className="text-sm text-muted-foreground">{cpmk.deskripsi}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {cpmk.mataKuliah.map((mk) => {
          const canEdit = optionsById.get(mk.id)?.canEdit ?? false;
          const chip = (
            <Badge key={mk.id} variant="outline" className="gap-1 py-1">
              {mk.kode} · Smt {mk.semester}
              {!readOnly && canEdit ? (
                <button type="button" onClick={() => remove(mk.id)} disabled={pending} aria-label={`Hapus ${mk.kode}`} className="rounded-full p-0.5 hover:bg-muted">
                  <X className="size-3" />
                </button>
              ) : null}
            </Badge>
          );
          return !readOnly && !canEdit ? (
            <Tooltip key={mk.id}>
              <TooltipTrigger asChild>
                <span className="inline-flex">{chip}</span>
              </TooltipTrigger>
              <TooltipContent>{DISABLED_REASON}</TooltipContent>
            </Tooltip>
          ) : (
            chip
          );
        })}
        {!readOnly ? (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" disabled={pending}>
                <Plus className="size-3.5" /> Tambah
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-0" align="start">
              <Command>
                <CommandList>
                  {addable.length === 0 ? <CommandEmpty>Tidak ada mata kuliah lain.</CommandEmpty> : null}
                  <CommandGroup>
                    {addable.map((option) => {
                      const item = (
                        <CommandItem
                          key={option.id}
                          value={`${option.kode} ${option.nama}`}
                          disabled={!option.canEdit}
                          onSelect={() => option.canEdit && add(option.id)}
                        >
                          {option.kode} · Smt {option.semester} — {option.nama}
                        </CommandItem>
                      );
                      return option.canEdit ? (
                        item
                      ) : (
                        <Tooltip key={option.id}>
                          <TooltipTrigger asChild>
                            <span>{item}</span>
                          </TooltipTrigger>
                          <TooltipContent>{DISABLED_REASON}</TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        ) : null}
      </div>
    </div>
  );
}
