import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { SpmiUnitLevel } from '@shared/constants/spmi-unit-level-values';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { spmiUnitTable } from '../../../db/tables/spmi-unit.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type UnitSpmiDetail = {
  id: string;
  level: SpmiUnitLevel | null;
  levelCustom: string | null;
  nama: string | null;
  jumlahAuditor: number | null;
  certified: number | null;
  nonCertified: number | null;
  frekuensiPerTahun: number | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  evidence: { dokumenSpmi: FileRef[]; buktiCertified: FileRef[]; laporanAudit: FileRef[] };
};

/**
 * One row of Tabel 1.B for `UnitSpmiForm`, with its three evidence slots resolved to `FileRef[]`
 * so `EvidenceUploader` can render each slot's existing files, or `null` when the id is unknown,
 * belongs to another prodi or has been deleted.
 */
export async function getUnitSpmiQuery(id: string): Promise<UnitSpmiDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(spmiUnitTable)
    .where(and(eq(spmiUnitTable.id, id), eq(spmiUnitTable.prodiId, prodiId), isNull(spmiUnitTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const links = await db
    .select({ slot: evidenceLinkTable.slot, id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'spmi_unit'), eq(evidenceLinkTable.entityId, id)));

  const bySlot = (slot: string): FileRef[] => links.filter((link) => link.slot === slot).map((link) => ({ id: link.id, name: link.name, size: link.size, mime: link.mime }));

  return {
    id: row.id,
    level: row.level as SpmiUnitLevel | null,
    levelCustom: row.levelCustom,
    nama: row.nama,
    jumlahAuditor: row.jumlahAuditor,
    certified: row.certified,
    nonCertified: row.nonCertified,
    frekuensiPerTahun: row.frekuensiPerTahun,
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
    evidence: { dokumenSpmi: bySlot('dokumen_spmi'), buktiCertified: bySlot('bukti_certified'), laporanAudit: bySlot('laporan_audit') },
  };
}
