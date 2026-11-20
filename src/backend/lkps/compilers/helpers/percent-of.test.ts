import { describe, expect, it } from 'vitest';
import { percentOf } from './percent-of';

describe('percentOf', () => {
  it('expresses the part as a percentage of the whole', () => {
    expect(percentOf(25, 200).v).toBe(12.5);
  });

  it('returns null rather than Infinity when the divisor is zero', () => {
    expect(percentOf(5, 0).v).toBeNull();
  });

  it('returns null when either side is missing', () => {
    expect(percentOf(null, 10).v).toBeNull();
    expect(percentOf(10, undefined).v).toBeNull();
  });

  it('keeps a real zero part', () => {
    expect(percentOf(0, 10).v).toBe(0);
  });
});
