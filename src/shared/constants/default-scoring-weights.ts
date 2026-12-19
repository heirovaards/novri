import type { ScoringWeights } from '../types/accreditation-score.type';

/**
 * Isolated `[CONFIRM]` default percentage weights across the 6 LAM INFOKOM APS 2.1 Sarjana
 * criteria (sum = 100%). Kaprodi can override these in `prodi_setting`
 * (`accreditation_scoring_weights`) with official SALAM INFOKOM weights without code changes.
 */
export const defaultScoringWeights: ScoringWeights = {
  k1: 15,
  k2: 30,
  k3: 20,
  k4: 15,
  k5: 12,
  k6: 8,
};
