import { describe, expect, it } from 'vitest';
import { formatDateInstrument } from './format-date-instrument';

describe('formatDateInstrument', () => {
  it('turns an ISO date into the instrument\'s DD-MM-YYYY', () => {
    expect(formatDateInstrument('2026-11-20')).toBe('20-11-2026');
  });

  it('reads the date out of a full timestamp', () => {
    expect(formatDateInstrument('2026-01-05T17:30:00.000Z')).toBe('05-01-2026');
  });

  it('does not shift the day across the WIB offset', () => {
    // A bare date parsed as UTC and formatted in Asia/Jakarta lands on the next day, which is
    // why this reformats the string instead of going through Date.
    expect(formatDateInstrument('2026-11-20')).toBe('20-11-2026');
    expect(formatDateInstrument('2026-12-31')).toBe('31-12-2026');
  });

  it('returns null for an absent date, so the cell renders "—"', () => {
    expect(formatDateInstrument(null)).toBeNull();
    expect(formatDateInstrument(undefined)).toBeNull();
    expect(formatDateInstrument('')).toBeNull();
  });

  it('returns null rather than guessing at an unparseable value', () => {
    expect(formatDateInstrument('20-11-2026')).toBeNull();
    expect(formatDateInstrument('kemarin')).toBeNull();
  });
});
