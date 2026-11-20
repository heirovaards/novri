import { describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { buildTsHeader } from './build-ts-header';

const period: ResolvedPeriod = {
  id: 'p1',
  status: 'open',
  instrumentVersion: '2.1',
  createdAt: new Date(),
  lockedAt: null,
  ts3: { id: 'y0', label: 'TS-3', startYear: 2022 },
  ts2: { id: 'y1', label: 'TS-2', startYear: 2023 },
  ts1: { id: 'y2', label: 'TS-1', startYear: 2024 },
  ts: { id: 'y3', label: 'TS', startYear: 2025 },
};

describe('buildTsHeader', () => {
  it('labels three columns oldest first for ts2_ts', () => {
    expect(buildTsHeader(period, 'ts2_ts').map((cell) => cell.label)).toEqual(['TS-2', 'TS-1', 'TS']);
  });

  it('labels four columns for ts3_ts, which only Tabel 2.A.1 uses', () => {
    expect(buildTsHeader(period, 'ts3_ts').map((cell) => cell.label)).toEqual(['TS-3', 'TS-2', 'TS-1', 'TS']);
  });

  it('labels the single TS column for ts', () => {
    expect(buildTsHeader(period, 'ts').map((cell) => cell.label)).toEqual(['TS']);
  });

  it('prints the TS label, never the academic year', () => {
    expect(buildTsHeader(period, 'ts2_ts').some((cell) => cell.label.includes('2023'))).toBe(false);
  });
});
