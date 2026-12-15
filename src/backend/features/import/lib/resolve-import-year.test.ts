import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { resolveImportYear } from './resolve-import-year';

const samplePeriod: ResolvedPeriod = {
  id: '00000000-0000-4000-8000-000000000001',
  status: 'open',
  instrumentVersion: 'lam-infokom-aps-2.1',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  lockedAt: null,
  ts3: { id: 'y-2022', label: 'TS-3', startYear: 2022 },
  ts2: { id: 'y-2023', label: 'TS-2', startYear: 2023 },
  ts1: { id: 'y-2024', label: 'TS-1', startYear: 2024 },
  ts: { id: 'y-2025', label: 'TS', startYear: 2025 },
};

describe('resolveImportYear', () => {
  it('resolves relative TS labels case-insensitively and with spaces', () => {
    expect(resolveImportYear('TS', samplePeriod, 'ts')?.id).toBe('y-2025');
    expect(resolveImportYear('ts-1', samplePeriod, 'ts2_ts')?.id).toBe('y-2024');
    expect(resolveImportYear(' TS - 2 ', samplePeriod, 'ts2_ts')?.id).toBe('y-2023');
    expect(resolveImportYear('TS-3', samplePeriod, 'ts3_ts')?.id).toBe('y-2022');
  });

  it('resolves explicit academic year strings with slash or hyphen', () => {
    expect(resolveImportYear('2025/2026', samplePeriod, 'ts')?.id).toBe('y-2025');
    expect(resolveImportYear('2024/2025', samplePeriod, 'ts2_ts')?.id).toBe('y-2024');
    expect(resolveImportYear('2023-2024', samplePeriod, 'ts2_ts')?.id).toBe('y-2023');
    expect(resolveImportYear('2022/2023', samplePeriod, 'ts3_ts')?.id).toBe('y-2022');
  });

  it('rejects years outside the requested range and malformed strings', () => {
    expect(resolveImportYear('TS-1', samplePeriod, 'ts')).toBeNull();
    expect(resolveImportYear('TS-3', samplePeriod, 'ts2_ts')).toBeNull();
    expect(resolveImportYear('2021/2022', samplePeriod, 'ts3_ts')).toBeNull();
    expect(resolveImportYear('2025/2027', samplePeriod, 'ts')).toBeNull();
    expect(resolveImportYear('2025', samplePeriod, 'ts')).toBeNull();
    expect(resolveImportYear('', samplePeriod, 'ts3_ts')).toBeNull();
  });
});
