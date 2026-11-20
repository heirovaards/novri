import { z } from 'zod';
import { entryRefSchema } from './entry-ref.schema';

// PRD §7.1 makes the note mandatory and at least 10 characters long; the owner reads it at the
// top of the form while the entry is `returned`.
export const returnEntrySchema = entryRefSchema.extend({
  note: z.string().trim().min(10, 'Catatan minimal 10 karakter.'),
});
