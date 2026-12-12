export type CriterionNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type CriterionWeightKey = 'k1' | 'k2' | 'k3' | 'k4' | 'k5' | 'k6';

/** Configurable percentage weights for the 6 LAM INFOKOM criteria (must sum to 100). */
export type ScoringWeights = Record<CriterionWeightKey, number>;

export type AccreditationRawInput = {
  label: string;
  value: string;
  source: string;
};

export type CriterionCompletenessInput = {
  complete: number;
  total: number;
};

export type AccreditationScoreInput = {
  weights: ScoringWeights;
  usingDefaultWeights: boolean;
  ewmpRange: { min: number; max: number };
  completeness: Record<CriterionNumber, CriterionCompletenessInput>;
  metrics: {
    jumlahDtpr: number;
    mahasiswaAktif: number | null;
    ewmpAvg: number | null;
    penelitianCount: number;
    publikasiCount: number;
    pkmCount: number;
    masaTungguBulan: number | null;
    persenInfokom: number | null;
    verifiedTataKelolaCount: number;
    verifiedPrasaranaPendidikanCount: number;
  };
};

export type CriterionScoreBreakdown = {
  criterion: CriterionNumber;
  weightKey: CriterionWeightKey;
  label: string;
  /** Criterion rubric score on the 0–4 scale. */
  score: number;
  /** Weight percentage (0–100). */
  weight: number;
  /** Weighted contribution (`score * weight`, max `4 * weight`). */
  weightedScore: number;
  maxWeightedScore: number;
  rawInputs: AccreditationRawInput[];
};

export type AccreditationScoreResult = {
  /** Sum of weighted criterion scores on the 0–400 scale. */
  totalScore: number;
  maxScore: 400;
  /** Equivalent weighted average on the 0–4 scale (`totalScore / 100`). */
  averageScore: number;
  usingDefaultWeights: boolean;
  criteria: CriterionScoreBreakdown[];
};
