import { describe, expect, it } from 'vitest';
import { kepuasanPenggunaSchema } from './kepuasan-pengguna.schema';

const COMPLETE_ITEM = { pctSangatBaik: 40, pctBaik: 30, pctCukup: 20, pctKurang: 10, rencanaTindakLanjut: 'Tingkatkan pelatihan.' };

const COMPLETE = {
  intent: 'submit' as const,
  jumlahResponden: 25,
  items: Array.from({ length: 7 }, () => ({ ...COMPLETE_ITEM })),
};

describe('kepuasanPenggunaSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(kepuasanPenggunaSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a blank draft: items default to seven all-null rows', () => {
    const result = kepuasanPenggunaSchema.safeParse({ intent: 'draft' });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.items).toHaveLength(7);
    expect(result.data.items[0]).toMatchObject({ pctSangatBaik: null, pctBaik: null, pctCukup: null, pctKurang: null, rencanaTindakLanjut: null });
    expect(result.data.jumlahResponden).toBeNull();
  });

  it('requires jumlahResponden and every item field only on submit', () => {
    const draft = kepuasanPenggunaSchema.safeParse({ intent: 'draft' });
    expect(draft.success).toBe(true);

    const submit = kepuasanPenggunaSchema.safeParse({ intent: 'submit' });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toContain('jumlahResponden');
    expect(paths).toContain('items.0.pctSangatBaik');
    expect(paths).toContain('items.6.rencanaTindakLanjut');
  });

  it('reports only the rows missing a field on submit, not every row', () => {
    const items = Array.from({ length: 7 }, () => ({ ...COMPLETE_ITEM }));
    items[3] = { ...COMPLETE_ITEM, pctBaik: null as unknown as number };

    const result = kepuasanPenggunaSchema.safeParse({ intent: 'submit', jumlahResponden: 25, items });
    expect(result.success).toBe(false);
    if (result.success) return;
    const paths = result.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(['items.3.pctBaik']);
  });

  it('rejects a percentage outside 0–100 and a non-array items of the wrong length', () => {
    expect(kepuasanPenggunaSchema.safeParse({ ...COMPLETE, items: [{ ...COMPLETE_ITEM, pctSangatBaik: 101 }, ...COMPLETE.items.slice(1)] }).success).toBe(false);
    expect(kepuasanPenggunaSchema.safeParse({ ...COMPLETE, items: COMPLETE.items.slice(0, 6) }).success).toBe(false);
  });

  it('accepts 0 as a filled percentage on submit, distinct from blank', () => {
    const items = Array.from({ length: 7 }, () => ({ ...COMPLETE_ITEM, pctKurang: 0 }));
    expect(kepuasanPenggunaSchema.safeParse({ ...COMPLETE, items }).success).toBe(true);
  });

  it('defaults buktiFileIds and warningNotes', () => {
    const result = kepuasanPenggunaSchema.safeParse({ intent: 'draft' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ buktiFileIds: [], warningNotes: {} });
  });
});
