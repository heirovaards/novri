import { danaBaseSchema } from './dana-base.schema';

/**
 * One row of Tabel 1.A.3 Penggunaan Dana UPPS/PS (PRD §8.7) — type E, `year_values`, owner Prodi.
 * Identical in shape to `sumberDanaSchema`; `createPenggunaanDanaAction`/`updatePenggunaanDanaAction`
 * are what fix `kind: 'penggunaan'` and the `penggunaan_dana` reference list.
 */
export const penggunaanDanaSchema = danaBaseSchema;
