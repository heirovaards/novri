import { describe, expect, it } from 'vitest';
import { computeEwmpTotal } from './compute-ewmp-total';

const complete = {
  sksPsSendiri: '6.00',
  sksPsLainPtSendiri: '2.00',
  sksPtLain: '0.00',
  sksPenelitian: '3.00',
  sksPkm: '2.00',
  sksManPtSendiri: '1.00',
  sksManPtLain: '0.00',
};

describe('computeEwmpTotal', () => {
  it('sums the seven columns', () => {
    expect(computeEwmpTotal(complete)).toBe(14);
  });

  it('returns null when every column is absent, rather than 0', () => {
    expect(
      computeEwmpTotal({
        sksPsSendiri: null,
        sksPsLainPtSendiri: null,
        sksPtLain: null,
        sksPenelitian: null,
        sksPkm: null,
        sksManPtSendiri: null,
        sksManPtLain: null,
      }),
    ).toBeNull();
  });

  it('treats a missing column as 0 once at least one column is present', () => {
    expect(computeEwmpTotal({ ...complete, sksPtLain: undefined, sksManPtLain: '' })).toBe(computeEwmpTotal(complete)! - 0);
  });

  it('accepts numeric input the same as the numeric-column string input', () => {
    expect(computeEwmpTotal({ ...complete, sksPsSendiri: 6 })).toBe(14);
  });
});
