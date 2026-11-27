import { describe, expect, it } from 'vitest';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { Role } from '@shared/permissions/capability.type';
import { transitionEntryStatus } from './transition-entry-status';
import type { EntryTransition } from './transition-entry-status';

const now = new Date('2026-11-19T10:00:00.000Z');
const actor = (roles: Role[]) => ({ id: 'user-1', roles });

const owner = actor(['dtpr']);
const adminProdi = actor(['admin_prodi']);
const kaprodi = actor(['kaprodi']);

const states: (EntryStatus | null)[] = [null, 'draft', 'returned', 'submitted', 'verified'];
const transitions: EntryTransition[] = ['save_draft', 'submit', 'verify', 'return'];

/** PRD §7.1, as a table. `null` means the pair is illegal and must throw. */
const expectedForNonKaprodi: Record<string, EntryStatus | null> = {
  'null|save_draft': 'draft',
  'draft|save_draft': 'draft',
  'returned|save_draft': 'returned',
  'submitted|save_draft': null,
  'verified|save_draft': null,
  'null|submit': 'submitted',
  'draft|submit': 'submitted',
  'returned|submit': 'submitted',
  'submitted|submit': 'submitted',
  'verified|submit': 'submitted',
  'null|verify': null,
  'draft|verify': null,
  'returned|verify': null,
  'submitted|verify': null,
  'verified|verify': null,
  'null|return': null,
  'draft|return': null,
  'returned|return': null,
  'submitted|return': null,
  'verified|return': null,
};

const expectedForKaprodi: Record<string, EntryStatus | null> = {
  ...expectedForNonKaprodi,
  'null|submit': 'verified',
  'draft|submit': 'verified',
  'returned|submit': 'verified',
  'submitted|submit': 'verified',
  'verified|submit': 'verified',
  'submitted|verify': 'verified',
  'submitted|return': 'returned',
};

describe('transitionEntryStatus — every pair in PRD §7.1', () => {
  for (const current of states) {
    for (const transition of transitions) {
      const key = `${current}|${transition}`;

      it(`${current ?? 'new'} + ${transition} as a non-Kaprodi owner`, () => {
        const expected = expectedForNonKaprodi[key];
        const run = () => transitionEntryStatus({ current, transition, user: owner, note: 'cukup panjang untuk lolos', now });
        if (expected === null) expect(run).toThrow();
        else expect(run().status).toBe(expected);
      });

      it(`${current ?? 'new'} + ${transition} as Kaprodi`, () => {
        const expected = expectedForKaprodi[key];
        const run = () => transitionEntryStatus({ current, transition, user: kaprodi, note: 'cukup panjang untuk lolos', now });
        if (expected === null) expect(run).toThrow();
        else expect(run().status).toBe(expected);
      });
    }
  }
});

describe('transitionEntryStatus — the columns each transition writes', () => {
  it('marks a Kaprodi submit as self-verified and stamps both pairs of fields (D-12)', () => {
    const patch = transitionEntryStatus({ current: 'draft', transition: 'submit', user: kaprodi, now });
    expect(patch).toEqual({
      status: 'verified',
      selfVerified: true,
      submittedAt: now,
      submittedBy: 'user-1',
      verifiedAt: now,
      verifiedBy: 'user-1',
      returnNote: null,
    });
  });

  it('does not mark a Kaprodi verification of someone else\'s entry as self-verified', () => {
    const patch = transitionEntryStatus({ current: 'submitted', transition: 'verify', user: kaprodi, now });
    expect(patch.selfVerified).toBe(false);
    expect(patch.verifiedBy).toBe('user-1');
    expect(patch.submittedAt).toBeUndefined();
  });

  it('clears the verification when a verified entry is edited and re-submitted (D-11)', () => {
    const patch = transitionEntryStatus({ current: 'verified', transition: 'submit', user: adminProdi, now });
    expect(patch.status).toBe('submitted');
    expect(patch.verifiedAt).toBeNull();
    expect(patch.verifiedBy).toBeNull();
    expect(patch.selfVerified).toBe(false);
  });

  it('stores the note and clears the verification on return (§7.2 rule 2)', () => {
    const patch = transitionEntryStatus({ current: 'submitted', transition: 'return', user: kaprodi, note: '  Mohon lengkapi bukti pendanaan.  ', now });
    expect(patch.status).toBe('returned');
    expect(patch.returnNote).toBe('Mohon lengkapi bukti pendanaan.');
    expect(patch.verifiedAt).toBeNull();
  });

  it('refuses a return note shorter than 10 characters', () => {
    expect(() => transitionEntryStatus({ current: 'submitted', transition: 'return', user: kaprodi, note: 'kurang', now })).toThrow(/10 karakter/);
  });

  it('keeps a returned entry returned on "Simpan Draf" so its note stays visible', () => {
    const patch = transitionEntryStatus({ current: 'returned', transition: 'save_draft', user: owner, now });
    expect(patch.status).toBe('returned');
    expect(patch.returnNote).toBeUndefined();
  });

  it('clears the return note once the entry is submitted again', () => {
    expect(transitionEntryStatus({ current: 'returned', transition: 'submit', user: owner, now }).returnNote).toBeNull();
  });

  it('refuses verify and return to a non-Kaprodi even from a submitted row', () => {
    expect(() => transitionEntryStatus({ current: 'submitted', transition: 'verify', user: adminProdi, now })).toThrow();
    expect(() => transitionEntryStatus({ current: 'submitted', transition: 'return', user: adminProdi, note: 'cukup panjang untuk lolos', now })).toThrow();
  });
});

describe('transitionEntryStatus — touch (PRD §7.2 rule 6)', () => {
  it('starts a fresh mapping as draft', () => {
    expect(transitionEntryStatus({ current: null, transition: 'touch', user: owner, now }).status).toBe('draft');
  });

  it('keeps a draft mapping draft', () => {
    const patch = transitionEntryStatus({ current: 'draft', transition: 'touch', user: owner, now });
    expect(patch.status).toBe('draft');
    expect(patch.selfVerified).toBe(false);
  });

  it('brings a returned mapping back to draft', () => {
    const patch = transitionEntryStatus({ current: 'returned', transition: 'touch', user: owner, now });
    expect(patch.status).toBe('draft');
    expect(patch.selfVerified).toBe(false);
  });

  it('keeps a submitted mapping submitted', () => {
    const patch = transitionEntryStatus({ current: 'submitted', transition: 'touch', user: adminProdi, now });
    expect(patch.status).toBe('submitted');
    expect(patch.selfVerified).toBe(false);
  });

  it('sends a verified mapping back to submitted when touched by a non-Kaprodi, clearing its verification', () => {
    const patch = transitionEntryStatus({ current: 'verified', transition: 'touch', user: adminProdi, now });
    expect(patch.status).toBe('submitted');
    expect(patch.verifiedAt).toBeNull();
    expect(patch.verifiedBy).toBeNull();
  });

  it('keeps a verified mapping verified when touched by Kaprodi, preserving its existing self-verified flag', () => {
    const verifiedByOther = transitionEntryStatus({ current: 'verified', transition: 'touch', user: kaprodi, currentSelfVerified: false, now });
    expect(verifiedByOther.status).toBe('verified');
    expect(verifiedByOther.selfVerified).toBe(false);
    expect(verifiedByOther.verifiedAt).toBeUndefined();

    const selfVerified = transitionEntryStatus({ current: 'verified', transition: 'touch', user: kaprodi, currentSelfVerified: true, now });
    expect(selfVerified.selfVerified).toBe(true);
  });
});
