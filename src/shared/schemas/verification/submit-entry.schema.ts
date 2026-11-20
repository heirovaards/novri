import { z } from 'zod';
import { entryRefSchema } from './entry-ref.schema';

// Submitting an existing draft or returned entry from a list, without opening its form
// (TRD §13.4). The notes answer whatever warnings the entry already carries (FR-11.1).
export const submitEntrySchema = entryRefSchema.extend({
  warningNotes: z.record(z.string(), z.string()).default({}),
});
