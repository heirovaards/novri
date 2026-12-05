import { describe, expect, it } from 'vitest';
import { weightedAverage } from './weighted-average';

describe('weightedAverage', () => {
  it('weighs each value by its own weight', () => {
    // (10*2 + 20*2) / 4 = 15
    expect(weightedAverage([{ value: 10, weight: 2 }, { value: 20, weight: 2 }]).v).toBe(15);
  });

  it('gives more influence to a heavier weight', () => {
    // (10*1 + 20*3) / 4 = 17.5
    expect(weightedAverage([{ value: 10, weight: 1 }, { value: 20, weight: 3 }]).v).toBe(17.5);
  });

  it('excludes a pair with a zero weight, not treating it as zero contribution', () => {
    expect(weightedAverage([{ value: 10, weight: 2 }, { value: 999, weight: 0 }]).v).toBe(10);
  });

  it('excludes a pair with a missing weight or value', () => {
    expect(weightedAverage([{ value: 10, weight: 2 }, { value: null, weight: 5 }, { value: 30, weight: undefined }]).v).toBe(10);
  });

  it('returns null, not NaN or Infinity, when every weight is zero or missing', () => {
    expect(weightedAverage([{ value: 10, weight: 0 }, { value: 20, weight: null }]).v).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(weightedAverage([]).v).toBeNull();
  });

  it('carries the cell kind it was given', () => {
    expect(weightedAverage([{ value: 1, weight: 1 }], 'int').kind).toBe('int');
  });
});
