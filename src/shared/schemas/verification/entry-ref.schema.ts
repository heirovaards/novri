import { z } from 'zod';
import { entityTypes } from '@shared/constants/entity-types';

// Addresses one entry for a workflow action. `rowVersion` is what makes verify and return
// reject a row that moved since the caller read it (TRD §13.4).
export const entryRefSchema = z.object({
  entityType: z.enum(entityTypes),
  id: z.uuid(),
  rowVersion: z.number().int(),
});
