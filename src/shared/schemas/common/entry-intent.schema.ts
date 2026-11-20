import { z } from 'zod';

// The base shape every entry schema extends (TRD §9.3). `id` and `rowVersion` are absent on
// create and both present on update; `saveEntry` rejects an update that omits `rowVersion`.
export const entryIntentSchema = z.object({
  id: z.uuid().optional(),
  rowVersion: z.number().int().optional(),
  intent: z.enum(['draft', 'submit']),
  buktiFileIds: z.array(z.uuid()).default([]),
  warningNotes: z.record(z.string(), z.string()).default({}),
});
