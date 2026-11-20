import { z } from 'zod';
import { entryRefSchema } from './entry-ref.schema';

// Bulk verify is atomic (FR-09.5): one transaction for every ref, and a single stale row rolls
// the whole thing back.
export const verifyEntriesSchema = z.object({
  entries: z.array(entryRefSchema).min(1),
});
