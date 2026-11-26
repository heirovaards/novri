'use server';

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';

export type DosenPrefill = { namaKetua: string; pendidikanTerakhir: string | null; jabatanFungsional: string | null };

const dosenIdSchema = z.uuid();

/**
 * Pre-fills "Nama Ketua", "Pendidikan Terakhir" and "Jabatan Fungsional" on Tabel 1.A.1's form
 * when a Dosen is picked (PRD §8.5). `PersonPicker`'s `onChange` only carries `{id, name, code}`,
 * so this is a second read, called directly from the client form the moment a Dosen is selected.
 *
 * The values are a one-time starting point, not a live link: the user may edit them afterward,
 * and `pimpinanUnitSchema`/the compiler never re-read the Dosen's own record once saved.
 *
 * Guarded the same way the Pimpinan Unit actions are: only `entries.manage_all` (Kaprodi, Admin
 * Prodi) writes this table, so only they may read a Dosen's data for it.
 */
export async function getDosenPrefillAction(dosenId: unknown): Promise<ActionResult<DosenPrefill>> {
  return runAction(async () => {
    await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const id = dosenIdSchema.parse(dosenId);

    // Scoped by prodi, the same as every other Dosen read: a Dosen id from another prodi must
    // answer `NOT_FOUND`, never leak that prodi's master data.
    const [row] = await db
      .select({ nama: dosenTable.nama, pendidikanTerakhir: dosenTable.pendidikanTerakhir, jabatanFungsional: dosenTable.jabatanFungsional })
      .from(dosenTable)
      .where(and(eq(dosenTable.id, id), eq(dosenTable.prodiId, prodiId)))
      .limit(1);
    if (!row) throw new DomainError('NOT_FOUND', 'Dosen tidak ditemukan.');

    return { namaKetua: row.nama, pendidikanTerakhir: row.pendidikanTerakhir, jabatanFungsional: row.jabatanFungsional };
  });
}
