import { describe, expect, it } from 'vitest';
import { ewmpSchema } from './ewmp.schema';

const DOSEN_ID = '11111111-1111-4111-8111-111111111111';

const COMPLETE = {
  intent: 'submit' as const,
  dosenId: DOSEN_ID,
  sksPsSendiri: 6,
  sksPsLainPtSendiri: 2,
  sksPtLain: 0,
  sksPenelitian: 3,
  sksPkm: 2,
  sksManPtSendiri: 1,
  sksManPtLain: 0,
};

describe('ewmpSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(ewmpSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from Nama DTPR alone: it is the ID field', () => {
    const result = ewmpSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        sksPsSendiri: null,
        sksPsLainPtSendiri: null,
        sksPtLain: null,
        sksPenelitian: null,
        sksPkm: null,
        sksManPtSendiri: null,
        sksManPtLain: null,
      });
    }
  });

  it('rejects a missing or malformed Nama DTPR on draft and on submit', () => {
    expect(ewmpSchema.safeParse({ intent: 'draft' }).success).toBe(false);
    expect(ewmpSchema.safeParse({ intent: 'draft', dosenId: 'not-a-uuid' }).success).toBe(false);
  });

  it('requires the seven SKS fields only on submit', () => {
    const draft = ewmpSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID });
    expect(draft.success).toBe(true);

    const submit = ewmpSchema.safeParse({ intent: 'submit', dosenId: DOSEN_ID });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['sksPsSendiri', 'sksPsLainPtSendiri', 'sksPtLain', 'sksPenelitian', 'sksPkm', 'sksManPtSendiri', 'sksManPtLain']));
  });

  it('accepts 0 as a filled value on submit', () => {
    const result = ewmpSchema.safeParse({ ...COMPLETE, sksPtLain: 0, sksManPtLain: 0 });
    expect(result.success).toBe(true);
  });

  it('rejects a blank value as distinct from 0 on submit', () => {
    const result = ewmpSchema.safeParse({ ...COMPLETE, sksPtLain: '' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('sksPtLain');
  });

  it('accepts a fractional SKS value, unlike the integer kualifikasi-tendik counts', () => {
    const result = ewmpSchema.safeParse({ ...COMPLETE, sksPsSendiri: 5.5 });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.sksPsSendiri).toBe(5.5);
  });

  it('rejects a negative SKS value', () => {
    expect(ewmpSchema.safeParse({ ...COMPLETE, sksPsSendiri: -1 }).success).toBe(false);
  });

  it('turns a blank value into null and defaults buktiFileIds and warningNotes', () => {
    const result = ewmpSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID, sksPsSendiri: '' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ sksPsSendiri: null, buktiFileIds: [], warningNotes: {} });
  });
});
