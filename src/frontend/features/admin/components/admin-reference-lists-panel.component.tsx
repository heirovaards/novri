'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { RefOptionType } from '@shared/constants/ref-option-type-labels';
import { refOptionTypeLabels } from '@shared/constants/ref-option-type-labels';
import type { RefOptionRow } from '@backend/features/admin/queries/list-ref-options.query';
import { reorderRefOptionsAction } from '@backend/features/admin/actions/reorder-ref-options.action';
import { appRoutes } from '@shared/constants/app-routes';
import { Button } from '../../../shared/components/ui/button';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { RefOptionList } from './ref-option-list.component';
import { RefOptionForm } from './ref-option-form.component';

export function AdminReferenceListsPanel({
  types,
  selectedType,
  options,
}: {
  types: RefOptionType[];
  selectedType: RefOptionType;
  options: RefOptionRow[];
}) {
  const router = useRouter();
  const [sheetOption, setSheetOption] = useState<RefOptionRow | 'new' | null>(null);

  function closeAndRefresh() {
    setSheetOption(null);
    router.refresh();
  }

  async function handleReorder(orderedIds: string[]) {
    const result = await reorderRefOptionsAction({ type: selectedType, orderedIds });
    if (result.ok) router.refresh();
    else toast.error(result.message);
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
      <nav className="flex flex-col gap-1">
        {types.map((type) => (
          <a
            key={type}
            href={`${appRoutes.adminReferensi}?type=${type}`}
            className={`rounded-md px-3 py-2 text-sm ${type === selectedType ? 'bg-brand-700 font-semibold text-white' : 'text-foreground hover:bg-muted'}`}
          >
            {refOptionTypeLabels[type]}
          </a>
        ))}
      </nav>
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <Button onClick={() => setSheetOption('new')}>
            <Plus className="size-4" /> Tambah opsi
          </Button>
        </div>
        <RefOptionList options={options} onReorder={handleReorder} onEdit={setSheetOption} onToggled={() => router.refresh()} />
      </div>
      <EntitySheet open={sheetOption !== null} onOpenChange={(open) => !open && setSheetOption(null)} title={sheetOption === 'new' ? 'Tambah Opsi' : 'Ubah Opsi'}>
        {sheetOption ? <RefOptionForm type={selectedType} option={sheetOption === 'new' ? null : sheetOption} onDone={closeAndRefresh} /> : null}
      </EntitySheet>
    </div>
  );
}
