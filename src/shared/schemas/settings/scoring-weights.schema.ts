import { z } from 'zod';
import '../common/zod-error-map-id';

const weightField = z.number().finite().min(0).max(100);

/**
 * Validates Kaprodi's configurable weights for the 6 LAM INFOKOM criteria (`prodi_setting` key
 * `accreditation_scoring_weights`). Weights may have up to two decimal places and must sum to
 * exactly 100%.
 */
export const scoringWeightsSchema = z
  .object({
    k1: weightField,
    k2: weightField,
    k3: weightField,
    k4: weightField,
    k5: weightField,
    k6: weightField,
  })
  .refine(
    (data) => {
      const sum = data.k1 + data.k2 + data.k3 + data.k4 + data.k5 + data.k6;
      return Math.round(sum * 100) === 10000;
    },
    {
      message: 'Total bobot keenam kriteria harus tepat 100%.',
      path: ['k6'],
    },
  );
