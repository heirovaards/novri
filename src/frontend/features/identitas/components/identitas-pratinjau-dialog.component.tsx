'use client';

import { Eye } from 'lucide-react';
import type { TableModel } from '@shared/types/table-model.type';
import { Button } from '../../../shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../../../shared/components/ui/dialog';
import { OfficialTable } from '../../../shared/components/lkps/official-table.component';

/**
 * The temporary Identitas preview of phase 07 step 9: the three compiled Identitas sheets, read
 * only, in one dialog. Phase 16's export centre shows the same models.
 *
 * `OfficialTable` renders no visible heading — its title reaches a screen reader through a
 * visually hidden `<caption>` and the scroll region's `aria-label` — so the heading above each
 * table is this dialog's job.
 */
export function IdentitasPratinjauDialog({ tables }: { tables: TableModel[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Eye aria-hidden /> Pratinjau
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[960px]">
        <DialogHeader>
          <DialogTitle>Pratinjau Tabel Resmi — Identitas</DialogTitle>
          <DialogDescription>Hanya baca. Tabel disusun otomatis dari data yang diinput.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-8">
          {tables.map((table) => (
            <section key={table.code} className="flex flex-col gap-2">
              <h3 className="text-[15px] font-semibold leading-[22px]">{table.title}</h3>
              <OfficialTable model={table} />
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
