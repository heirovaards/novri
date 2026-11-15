import { describe, expect, it } from 'vitest';
import { formatDateTimeId } from './format-date-time-id';

describe('formatDateTimeId', () => {
  it('formats an ISO timestamp as "DD Mon YYYY, HH.mm" in Asia/Jakarta time', () => {
    expect(formatDateTimeId('2026-11-08T07:05:00Z')).toBe('08 Nov 2026, 14.05');
  });

  it('formats a Date object', () => {
    expect(formatDateTimeId(new Date('2026-11-08T07:05:00Z'))).toBe('08 Nov 2026, 14.05');
  });
});
