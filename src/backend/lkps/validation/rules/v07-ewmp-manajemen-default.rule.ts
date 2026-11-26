import { resolveJabatanStrukturalDefaultSks } from '../../../features/kriteria-1/lib/resolve-jabatan-struktural-default-sks';
import type { Rule } from '../rule.type';

type EwmpRow = { dosenId?: string | null; academicYearId?: string | null; sksManPtSendiri?: string | number | null };

/**
 * V-07 (PRD §10, §8.8): a warning when "SKS Manajemen PT Sendiri" departs from the default of
 * the Dosen's Jabatan Struktural — the same default the form pre-fills
 * (`resolveJabatanStrukturalDefaultSks`), so this only ever fires on a value the user changed by
 * hand.
 *
 * Judgment call: the rule is silent when the Dosen holds no Jabatan Struktural that year. The
 * default is still 0 in that case (so the form still pre-fills 0), but the message template
 * names "<jabatan>" — there is no jabatan to name, so warning about a difference from one would
 * read as a warning about nothing.
 */
export const ruleV07EwmpManajemenDefault: Rule = {
  id: 'V-07',
  severity: 'warning',
  appliesTo: ['ewmp'],
  check: async (ctx) => {
    const row = ctx.row as EwmpRow;
    if (!row.dosenId || !row.academicYearId || row.sksManPtSendiri === null || row.sksManPtSendiri === undefined || row.sksManPtSendiri === '') return null;

    const typed = Number(row.sksManPtSendiri);
    if (Number.isNaN(typed)) return null;

    const { defaultSks, jabatanLabel } = await resolveJabatanStrukturalDefaultSks(ctx.tx, row.dosenId, row.academicYearId);
    if (jabatanLabel === null || typed === defaultSks) return null;

    return { ruleId: 'V-07', severity: 'warning', field: 'sksManPtSendiri', message: `SKS manajemen ${typed} berbeda dari ketentuan jabatan ${jabatanLabel} (${defaultSks} SKS).` };
  },
};
