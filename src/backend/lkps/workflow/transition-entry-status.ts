import type { EntryStatus } from '@shared/types/entry-status.type';
import type { SessionUser } from '@shared/types/session-user.type';
import { DomainError } from '../../shared/domain-error';
import { resolveSubmitStatus } from './resolve-submit-status';

export type EntryTransition = 'save_draft' | 'submit' | 'verify' | 'return';

/**
 * The columns a transition writes. Nothing outside this file produces one, which is what makes
 * `transitionEntryStatus` the only writer of an entry's workflow state (TRD §13.1). A caller
 * spreads the patch into its update and writes nothing of its own.
 */
export type WorkflowPatch = {
  status: EntryStatus;
  selfVerified: boolean;
  submittedAt?: Date | null;
  submittedBy?: string | null;
  verifiedAt?: Date | null;
  verifiedBy?: string | null;
  returnNote?: string | null;
};

type TransitionInput = {
  /** `null` for a row being created. */
  current: EntryStatus | null;
  transition: EntryTransition;
  user: Pick<SessionUser, 'id' | 'roles'>;
  /** Required by `return`, ignored otherwise. PRD §7.1 wants at least 10 characters. */
  note?: string;
  now?: Date;
};

/**
 * PRD §7.1's state machine, as a table rather than a chain of conditions. An illegal pair throws
 * `CONFLICT`; the legal ones each name the columns they write.
 *
 * Two readings of PRD §7.1 that are easy to get backwards and are pinned by tests:
 * editing a `verified` row is always a re-submit, never a draft save (§7.2 rule 1), and a
 * Kaprodi's "Ajukan" lands on `verified` from *any* state including `verified` itself (D-12).
 */
export function transitionEntryStatus(input: TransitionInput): WorkflowPatch {
  const now = input.now ?? new Date();
  const isKaprodi = input.user.roles.includes('kaprodi');

  if (input.transition === 'save_draft') {
    // §7.2 rule 1: a submitted or verified entry has no "Simpan Draf"; an edit there re-submits.
    if (input.current === 'submitted' || input.current === 'verified') {
      throw new DomainError('CONFLICT', 'Entri yang sudah diajukan hanya dapat disimpan dengan "Ajukan".');
    }
    // A new row starts as a draft; a draft or returned row keeps the status it has, so the owner
    // of a returned entry still sees the note while they work on it.
    return { status: input.current ?? 'draft', selfVerified: false };
  }

  if (input.transition === 'submit') {
    const resolved = resolveSubmitStatus(input.user);

    if (resolved.status === 'verified') {
      return {
        status: 'verified',
        selfVerified: true,
        submittedAt: now,
        submittedBy: input.user.id,
        verifiedAt: now,
        verifiedBy: input.user.id,
        returnNote: null,
      };
    }

    // Non-Kaprodi: new, draft, returned and submitted all land on submitted, and so does an edit
    // of a verified row — which drops out of the exports until it is verified again (D-11).
    return {
      status: 'submitted',
      selfVerified: false,
      submittedAt: now,
      submittedBy: input.user.id,
      verifiedAt: null,
      verifiedBy: null,
      returnNote: null,
    };
  }

  if (input.transition === 'verify') {
    if (!isKaprodi) throw new DomainError('FORBIDDEN', 'Hanya Kaprodi yang dapat memverifikasi entri.');
    if (input.current !== 'submitted') throw new DomainError('CONFLICT', 'Hanya entri berstatus Diajukan yang dapat diverifikasi.');

    return { status: 'verified', selfVerified: false, verifiedAt: now, verifiedBy: input.user.id, returnNote: null };
  }

  if (!isKaprodi) throw new DomainError('FORBIDDEN', 'Hanya Kaprodi yang dapat mengembalikan entri.');
  if (input.current !== 'submitted') throw new DomainError('CONFLICT', 'Hanya entri berstatus Diajukan yang dapat dikembalikan.');

  const note = input.note?.trim() ?? '';
  if (note.length < 10) throw new DomainError('INVALID_INPUT', 'Catatan minimal 10 karakter.');

  // §7.2 rule 2: returning clears any previous verification.
  return { status: 'returned', selfVerified: false, verifiedAt: null, verifiedBy: null, returnNote: note };
}
