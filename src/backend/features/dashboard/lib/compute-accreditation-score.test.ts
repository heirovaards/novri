import { describe, expect, it } from 'vitest';
import { defaultScoringWeights } from '@shared/constants/default-scoring-weights';
import type { AccreditationScoreInput } from '@shared/types/accreditation-score.type';
import { computeAccreditationScore } from './compute-accreditation-score';

function makeEmptyInput(overrides: Partial<AccreditationScoreInput> = {}): AccreditationScoreInput {
  return {
    weights: defaultScoringWeights,
    usingDefaultWeights: true,
    ewmpRange: { min: 12, max: 16 },
    completeness: {
      1: { complete: 0, total: 6 },
      2: { complete: 0, total: 11 },
      3: { complete: 0, total: 6 },
      4: { complete: 0, total: 5 },
      5: { complete: 0, total: 2 },
      6: { complete: 0, total: 1 },
    },
    metrics: {
      jumlahDtpr: 0,
      mahasiswaAktif: null,
      ewmpAvg: null,
      penelitianCount: 0,
      publikasiCount: 0,
      pkmCount: 0,
      masaTungguBulan: null,
      persenInfokom: null,
      verifiedTataKelolaCount: 0,
      verifiedPrasaranaPendidikanCount: 0,
    },
    ...overrides,
  };
}

function makeFullInput(overrides: Partial<AccreditationScoreInput> = {}): AccreditationScoreInput {
  return {
    weights: defaultScoringWeights,
    usingDefaultWeights: true,
    ewmpRange: { min: 12, max: 16 },
    completeness: {
      1: { complete: 6, total: 6 },
      2: { complete: 11, total: 11 },
      3: { complete: 6, total: 6 },
      4: { complete: 5, total: 5 },
      5: { complete: 2, total: 2 },
      6: { complete: 1, total: 1 },
    },
    metrics: {
      jumlahDtpr: 12,
      mahasiswaAktif: 300,
      ewmpAvg: 14,
      penelitianCount: 12,
      publikasiCount: 18,
      pkmCount: 12,
      masaTungguBulan: 4.5,
      persenInfokom: 85,
      verifiedTataKelolaCount: 5,
      verifiedPrasaranaPendidikanCount: 4,
    },
    ...overrides,
  };
}

describe('computeAccreditationScore', () => {
  it('returns 0 / 400 and preserves traceable raw inputs when no verified data exists', () => {
    const result = computeAccreditationScore(makeEmptyInput());

    expect(result.totalScore).toBe(0);
    expect(result.maxScore).toBe(400);
    expect(result.averageScore).toBe(0);
    expect(result.usingDefaultWeights).toBe(true);
    expect(result.criteria).toHaveLength(6);

    for (const item of result.criteria) {
      expect(item.score).toBe(0);
      expect(item.weightedScore).toBe(0);
      expect(item.rawInputs.length).toBeGreaterThan(0);
    }
  });

  it('returns 400 / 400 when all six criteria meet full completeness and top indicator thresholds', () => {
    const result = computeAccreditationScore(makeFullInput());

    expect(result.totalScore).toBe(400);
    expect(result.averageScore).toBe(4);
    for (const item of result.criteria) {
      expect(item.score).toBe(4);
      expect(item.weightedScore).toBe(item.weight * 4);
      expect(item.maxWeightedScore).toBe(item.weight * 4);
    }
  });

  it('computes partial scores accurately across intermediate thresholds', () => {
    const result = computeAccreditationScore(
      makeEmptyInput({
        completeness: {
          1: { complete: 3, total: 6 }, // 1.00
          2: { complete: 0, total: 11 }, // 0.00
          3: { complete: 3, total: 6 }, // 0.50
          4: { complete: 0, total: 5 }, // 0.00
          5: { complete: 1, total: 2 }, // 2.00
          6: { complete: 0, total: 1 }, // 0.00
        },
        metrics: {
          jumlahDtpr: 6, // K1: +0.75
          mahasiswaAktif: 210, // rasio 35:1 -> K2: +0.75
          ewmpAvg: 17.5, // within +2 of 16 -> K1: +0.50
          penelitianCount: 3, // 0.50/DTPR -> K3: +1.00
          publikasiCount: 5, // 0.83/DTPR -> K3: +1.00
          pkmCount: 3, // 0.50/DTPR -> K4: +1.50
          masaTungguBulan: 10, // <=12 -> K2: +0.75
          persenInfokom: 65, // >=60% -> K2: +0.75
          verifiedTataKelolaCount: 2,
          verifiedPrasaranaPendidikanCount: 1,
        },
      }),
    );

    const byCriterion = Object.fromEntries(result.criteria.map((c) => [c.criterion, c]));

    expect(byCriterion[1]!.score).toBe(2.25); // 1.00 + 0.50 + 0.75
    expect(byCriterion[2]!.score).toBe(2.25); // 0 + 0.75 + 0.75 + 0.75
    expect(byCriterion[3]!.score).toBe(2.5); // 0.50 + 1.00 + 1.00
    expect(byCriterion[4]!.score).toBe(1.5); // 0 + 1.50
    expect(byCriterion[5]!.score).toBe(2); // 1/2 * 4
    expect(byCriterion[6]!.score).toBe(0); // 0/1 * 4

    // Weighted total with default weights (15, 30, 20, 15, 12, 8):
    // 2.25*15 (33.75) + 2.25*30 (67.5) + 2.5*20 (50) + 1.5*15 (22.5) + 2*12 (24) + 0*8 (0) = 197.75
    expect(result.totalScore).toBe(197.75);
    expect(result.averageScore).toBe(1.98);
  });

  it('applies custom Kaprodi weights without changing per-criterion 0–4 scores', () => {
    const customWeights = { k1: 10, k2: 40, k3: 25, k4: 10, k5: 10, k6: 5 };
    const input = makeEmptyInput({
      weights: customWeights,
      usingDefaultWeights: false,
      completeness: {
        1: { complete: 6, total: 6 },
        2: { complete: 0, total: 11 },
        3: { complete: 0, total: 6 },
        4: { complete: 0, total: 5 },
        5: { complete: 2, total: 2 },
        6: { complete: 1, total: 1 },
      },
      metrics: {
        jumlahDtpr: 12,
        mahasiswaAktif: null,
        ewmpAvg: 14,
        penelitianCount: 0,
        publikasiCount: 0,
        pkmCount: 0,
        masaTungguBulan: null,
        persenInfokom: null,
        verifiedTataKelolaCount: 3,
        verifiedPrasaranaPendidikanCount: 2,
      },
    });

    const result = computeAccreditationScore(input);

    expect(result.usingDefaultWeights).toBe(false);
    // K1 = 4 (*10 = 40), K5 = 4 (*10 = 40), K6 = 4 (*5 = 20); K2/K3/K4 = 0 -> total = 100
    expect(result.totalScore).toBe(100);
    expect(result.averageScore).toBe(1);
    expect(result.criteria.find((c) => c.criterion === 2)?.weight).toBe(40);
  });

  it('handles zero DTPR cleanly without dividing by zero and still exposes raw counts', () => {
    const result = computeAccreditationScore(
      makeEmptyInput({
        metrics: {
          jumlahDtpr: 0,
          mahasiswaAktif: 120,
          ewmpAvg: 14,
          penelitianCount: 5,
          publikasiCount: 8,
          pkmCount: 4,
          masaTungguBulan: 5,
          persenInfokom: 90,
          verifiedTataKelolaCount: 1,
          verifiedPrasaranaPendidikanCount: 1,
        },
      }),
    );

    const k2 = result.criteria.find((c) => c.criterion === 2)!;
    const k3 = result.criteria.find((c) => c.criterion === 3)!;
    const k4 = result.criteria.find((c) => c.criterion === 4)!;

    expect(k2.rawInputs.find((r) => r.label.includes('Rasio'))?.value).toBe('—');
    expect(k3.score).toBe(0);
    expect(k4.score).toBe(0);
    expect(Number.isFinite(result.totalScore)).toBe(true);
  });
});
