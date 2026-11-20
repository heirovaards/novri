import { describe, expect, it } from 'vitest';
import { averageCells } from './average-cells';

describe('averageCells', () => {
  it('averages the values that are present', () => {
    expect(averageCells([2, 4, 6]).v).toBe(4);
  });

  it('divides by how many values are present, not by the column length', () => {
    expect(averageCells([3, null, 5]).v).toBe(4);
  });

  it('returns null when nothing is reported', () => {
    expect(averageCells([null, undefined]).v).toBeNull();
  });
});
