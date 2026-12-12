import { defaultScoringWeights } from '@shared/constants/default-scoring-weights';
import { scoringWeightsSchema } from '@shared/schemas/settings/scoring-weights.schema';
import type { ScoringWeights } from '@shared/types/accreditation-score.type';
import { requireCapability } from '../../../auth/require-capability';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { loadProdiSetting } from '../lib/load-prodi-setting';

/** Loads Kaprodi's configurable 6-criterion weights (`accreditation_scoring_weights`), falling back to `[CONFIRM]` defaults. */
export async function getScoringWeightsQuery(): Promise<ScoringWeights> {
  await requireCapability('settings.validation');
  const prodiId = await getCurrentProdiId();

  const saved = await loadProdiSetting<ScoringWeights>(prodiId, 'accreditation_scoring_weights');
  const parsed = saved ? scoringWeightsSchema.safeParse(saved) : null;
  return parsed?.success ? parsed.data : defaultScoringWeights;
}
