import { ZodError } from 'zod';
import type { ActionResult, RuleViolation } from '@shared/types/action-result.type';
import { DomainError } from './domain-error';
import { logUnexpectedError } from './log-unexpected-error';

export function toActionResult(error: unknown): ActionResult<never> {
  if (error instanceof DomainError) {
    const fieldErrors = error.details?.fieldErrors as Record<string, string> | undefined;
    // VALIDATION_FAILED and WARNING_NOTE_REQUIRED carry the violations the form has to render;
    // dropping them here would leave ValidationSummary with an error code and nothing to show.
    const violations = error.details?.violations as RuleViolation[] | undefined;
    return { ok: false, code: error.code, message: error.message, ...(fieldErrors ? { fieldErrors } : {}), ...(violations ? { violations } : {}) };
  }

  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join('.');
      if (key && !(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    return { ok: false, code: 'INVALID_INPUT', message: 'Data tidak valid.', fieldErrors };
  }

  const { message } = logUnexpectedError(error);
  return { ok: false, code: 'UNEXPECTED', message };
}
