import type { z } from 'zod';

type WithIntent = { intent: 'draft' | 'submit' };

/**
 * The `superRefine` body every entry schema uses for fields that are required only on "Ajukan"
 * (TRD §9.3). Identity fields stay required in the base shape; everything else is optional while
 * the entry is a draft, so a half-filled row can still be saved.
 */
export function requireOnSubmit<T extends WithIntent>(fields: (keyof T & string)[]) {
  return (value: T, ctx: z.RefinementCtx<T>): void => {
    if (value.intent !== 'submit') return;

    for (const field of fields) {
      const candidate = value[field];
      const missing = candidate === undefined || candidate === null || candidate === '' || (Array.isArray(candidate) && candidate.length === 0);
      if (missing) ctx.addIssue({ code: 'custom', message: 'Wajib diisi.', path: [field] });
    }
  };
}
