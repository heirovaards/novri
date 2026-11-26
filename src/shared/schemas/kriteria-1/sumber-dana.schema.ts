import { danaBaseSchema } from './dana-base.schema';

/**
 * One row of Tabel 1.A.2 Sumber Pendanaan UPPS/PS (PRD §8.6) — type E, `year_values`, owner Prodi.
 * Identical in shape to `penggunaanDanaSchema`; `createSumberDanaAction`/`updateSumberDanaAction`
 * are what fix `kind: 'sumber'` and the `sumber_dana` reference list.
 */
export const sumberDanaSchema = danaBaseSchema;
