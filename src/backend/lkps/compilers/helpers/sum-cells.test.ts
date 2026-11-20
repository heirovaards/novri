import { describe, expect, it } from 'vitest';
import { sumCells } from './sum-cells';

describe('sumCells', () => {
  it('adds the values that are present', () => {
    expect(sumCells([1, 2, 3])).toMatchObject({ v: 6, align: 'right', bold: true });
  });

  it('ignores absent values rather than treating them as zero', () => {
    expect(sumCells([5, null, undefined, 5]).v).toBe(10);
  });

  it('returns null, not 0, when nothing is reported', () => {
    expect(sumCells([null, undefined]).v).toBeNull();
  });

  it('keeps a zero that was actually reported', () => {
    expect(sumCells([0, 0]).v).toBe(0);
  });

  it('carries the cell kind it was given, for money columns', () => {
    expect(sumCells([1_000_000], 'money_juta').kind).toBe('money_juta');
  });
});
