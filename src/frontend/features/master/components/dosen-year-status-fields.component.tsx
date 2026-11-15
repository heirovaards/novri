'use client';

import type { ResolvedYear } from '@shared/types/period.type';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { TsChip } from '../../../shared/components/lkps/ts-chip.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { Switch } from '../../../shared/components/ui/switch';

export type DosenYearStatusValue = { academicYearId: string; isDtpr: boolean; jabatanStrukturalId: string | null };

export function DosenYearStatusFields({
  years,
  value,
  onChange,
  jabatanStrukturalOptions,
}: {
  years: ResolvedYear[];
  value: DosenYearStatusValue[];
  onChange: (value: DosenYearStatusValue[]) => void;
  jabatanStrukturalOptions: RefOptionPickerItem[];
}) {
  if (years.length === 0) {
    return <p className="text-[13px] leading-[19px] text-muted-foreground">Status per tahun dapat diisi setelah periode dibuat.</p>;
  }

  function updateYear(academicYearId: string, patch: Partial<DosenYearStatusValue>) {
    onChange(value.map((status) => (status.academicYearId === academicYearId ? { ...status, ...patch } : status)));
  }

  return (
    <div className="flex flex-col gap-3">
      {years.map((year) => {
        const status = value.find((item) => item.academicYearId === year.id);
        return (
          <div key={year.id} className="flex flex-col gap-2 rounded-md border border-border p-3">
            <TsChip year={{ label: year.label, startYear: year.startYear }} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={status?.isDtpr ?? false} onCheckedChange={(checked) => updateYear(year.id, { isDtpr: checked })} />
              DTPR
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">Jabatan Struktural</span>
              <RefSelect
                value={status?.jabatanStrukturalId ?? null}
                onChange={(next) => updateYear(year.id, { jabatanStrukturalId: next })}
                options={jabatanStrukturalOptions.map((option) => ({ id: option.id, label: option.label }))}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
