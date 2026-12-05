'use client';

import type { ResolvedYear } from '@shared/types/period.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { CircleX } from 'lucide-react';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { YearAmountGrid } from '../../../shared/components/form/year-amount-grid.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Input } from '../../../shared/components/ui/input';

const SUMBER_OPTIONS = [
  { value: 'L', label: 'L — Lokal/Wilayah' },
  { value: 'N', label: 'N — Nasional' },
  { value: 'I', label: 'I — Internasional' },
] as const;

const NONE_VALUE = '__none__';

/**
 * The fields Tabel 3.A.2 Penelitian and 4.A.2 PkM share verbatim (PRD §8.22/§8.28, differing only
 * in labels and which `tridharma.kind` is written) — Judul, Ketua, Anggota Dosen, Mahasiswa, Jenis
 * Hibah, Sumber, Durasi, Pendanaan per tahun and the evidence uploader. Built once here rather
 * than in each table's own form, the same reasoning `compileTridharmaTable` follows for the
 * compiler half.
 *
 * Takes primitive value/`onChange` props rather than a `UseFormReturn`, since `PenelitianForm`
 * and the PkM form (Phase 13) each own a separately-written Zod schema (no shared base schema for
 * `tridharma` — only the frontend components and backend lib are shared) — tying this component
 * to one schema's generated type would defeat the point of sharing it with the other.
 */
export function TridharmaFormFields({
  judulLabel,
  judul,
  onJudulChange,
  judulError,

  ketuaLabel = 'Ketua',
  ketua,
  onKetuaChange,
  onSearchKetua,
  canPickKetua,
  fixedKetua,
  ketuaError,

  anggota,
  onAnggotaChange,
  onSearchAnggota,

  mahasiswa,
  onMahasiswaChange,
  onSearchMahasiswa,

  jenisHibahLabel,
  jenisHibahId,
  onJenisHibahChange,
  jenisHibahOptions,
  jenisHibahError,

  sumberLabel = 'Sumber',
  sumberLingkup,
  onSumberLingkupChange,
  sumberError,

  durasiTahun,
  onDurasiTahunChange,
  durasiError,

  years,
  pendanaan,
  onPendanaanChange,

  bukti,
  onBuktiChange,
  buktiInvalid,

  readOnly,
}: {
  judulLabel: string;
  judul: string;
  onJudulChange: (value: string) => void;
  judulError?: string;

  ketuaLabel?: string;
  /** 0 or 1 — `PersonPicker` with `multiple={false}`. */
  ketua: PersonOption[];
  onKetuaChange: (value: PersonOption[]) => void;
  onSearchKetua: (query: string) => Promise<PersonOption[]>;
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full picker. */
  canPickKetua: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickKetua` is `false`; `null` otherwise. */
  fixedKetua: PersonOption | null;
  ketuaError?: string;

  /** Excludes the Ketua — enforced by `onSearchAnggota`'s caller, not re-checked here. */
  anggota: PersonOption[];
  onAnggotaChange: (value: PersonOption[]) => void;
  onSearchAnggota: (query: string) => Promise<PersonOption[]>;

  mahasiswa: PersonOption[];
  onMahasiswaChange: (value: PersonOption[]) => void;
  onSearchMahasiswa: (query: string) => Promise<PersonOption[]>;

  jenisHibahLabel: string;
  jenisHibahId: string | null;
  onJenisHibahChange: (value: string | null) => void;
  jenisHibahOptions: { id: string; label: string }[];
  jenisHibahError?: string;

  sumberLabel?: string;
  sumberLingkup: 'L' | 'N' | 'I' | '';
  onSumberLingkupChange: (value: 'L' | 'N' | 'I') => void;
  sumberError?: string;

  durasiTahun: number | '';
  onDurasiTahunChange: (value: number | '') => void;
  durasiError?: string;

  years: ResolvedYear[];
  /** Keyed by `academic_year.id`; `null` is a blank year, distinct from 0 (PRD §8.22). */
  pendanaan: Record<string, number | null>;
  onPendanaanChange: (academicYearId: string, value: number | null) => void;

  bukti: FileRef[];
  onBuktiChange: (files: FileRef[]) => void;
  buktiInvalid?: boolean;

  readOnly?: boolean;
}) {
  return (
    <fieldset disabled={readOnly} className="flex flex-col gap-4">
      <FormField id="judul" label={judulLabel} required error={judulError}>
        <Input id="judul" value={judul} onChange={(event) => onJudulChange(event.target.value)} />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ketua" className="text-[13px] font-semibold text-foreground">
          {ketuaLabel}
          <span className="text-destructive"> *</span>
        </label>
        {canPickKetua ? (
          <PersonPicker value={ketua} onChange={onKetuaChange} onSearch={onSearchKetua} placeholder="Cari nama atau NIDN…" disabled={readOnly} />
        ) : (
          <div id="ketua" className="flex items-center rounded-md border border-input bg-muted px-3 py-2 text-sm">
            {fixedKetua ? (
              <span>
                {fixedKetua.name} <span className="text-muted-foreground">· {fixedKetua.code}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">Akun Anda belum tertaut ke data Dosen.</span>
            )}
          </div>
        )}
        {ketuaError ? (
          <p className="flex items-center gap-1 text-[13px] leading-[19px] text-destructive">
            <CircleX aria-hidden className="size-3.5" />
            {ketuaError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-foreground">Anggota Dosen</span>
        <PersonPicker multiple value={anggota} onChange={onAnggotaChange} onSearch={onSearchAnggota} placeholder="Cari nama atau NIDN…" disabled={readOnly} />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-foreground">Mahasiswa yang Terlibat</span>
        <PersonPicker multiple value={mahasiswa} onChange={onMahasiswaChange} onSearch={onSearchMahasiswa} placeholder="Cari nama atau NIM…" disabled={readOnly} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="jenisHibahId" label={jenisHibahLabel} required error={jenisHibahError}>
          <RefSelect id="jenisHibahId" value={jenisHibahId} onChange={onJenisHibahChange} options={jenisHibahOptions} disabled={readOnly} />
        </FormField>

        <FormField id="sumberLingkup" label={sumberLabel} required error={sumberError}>
          <Select value={sumberLingkup || NONE_VALUE} onValueChange={(value) => onSumberLingkupChange(value as 'L' | 'N' | 'I')} disabled={readOnly}>
            <SelectTrigger id="sumberLingkup" className="w-full">
              <SelectValue placeholder="Pilih…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE} disabled>
                Pilih…
              </SelectItem>
              {SUMBER_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <FormField id="durasiTahun" label="Durasi (tahun)" required error={durasiError}>
        <NumberInput id="durasiTahun" value={durasiTahun === '' ? undefined : durasiTahun} onChange={(next) => onDurasiTahunChange(next ?? '')} />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-foreground">
          Pendanaan<span className="text-destructive"> *</span>
        </span>
        <YearAmountGrid idPrefix="pendanaan" years={years} values={pendanaan} onChange={onPendanaanChange} mode="money" disabled={readOnly} />
      </div>

      <EvidenceUploader value={bukti} onChange={onBuktiChange} required invalid={buktiInvalid} readOnly={readOnly} />
    </fieldset>
  );
}
