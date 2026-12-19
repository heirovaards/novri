import { describe, expect, it } from 'vitest';
import { defaultScoringWeights } from '../../constants/default-scoring-weights';
import { scoringWeightsSchema } from './scoring-weights.schema';

describe('scoringWeightsSchema', () => {
  it('accepts the default weights summing to 100%', () => {
    expect(scoringWeightsSchema.safeParse(defaultScoringWeights).success).toBe(true);
  });

  it('accepts decimal weights summing to 100%', () => {
    const result = scoringWeightsSchema.safeParse({
      k1: 12.5,
      k2: 27.5,
      k3: 20,
      k4: 15,
      k5: 15,
      k6: 10,
    });
    expect(result.success).toBe(true);
  });

  it('accepts zero weight on individual criteria when the remaining sum to 100%', () => {
    const result = scoringWeightsSchema.safeParse({
      k1: 0,
      k2: 50,
      k3: 50,
      k4: 0,
      k5: 0,
      k6: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects weights summing to less than 100%', () => {
    const result = scoringWeightsSchema.safeParse({
      k1: 15,
      k2: 30,
      k3: 20,
      k4: 15,
      k5: 12,
      k6: 7,
    });
    expect(result.success).toBe(false);
  });

  it('rejects weights summing to more than 100%', () => {
    const result = scoringWeightsSchema.safeParse({
      k1: 20,
      k2: 30,
      k3: 20,
      k4: 15,
      k5: 12,
      k6: 8,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative weights or weights above 100', () => {
    expect(
      scoringWeightsSchema.safeParse({ k1: -5, k2: 35, k3: 20, k4: 20, k5: 15, k6: 15 }).success,
    ).toBe(false);
    expect(
      scoringWeightsSchema.safeParse({ k1: 105, k2: 0, k3: 0, k4: 0, k5: 0, k6: 0 }).success,
    ).toBe(false);
  });
});
