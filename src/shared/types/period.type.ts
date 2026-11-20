export type TsLabel = 'TS' | 'TS-1' | 'TS-2' | 'TS-3';

export type ResolvedYear = { id: string; label: TsLabel; startYear: number };

export type PeriodStatus = 'open' | 'locked';

export type ResolvedPeriod = {
  id: string;
  status: PeriodStatus;
  /** Which LAM INFOKOM instrument this period was created under; keys the compiler registry. */
  instrumentVersion: string;
  createdAt: Date;
  lockedAt: Date | null;
  ts3: ResolvedYear;
  ts2: ResolvedYear;
  ts1: ResolvedYear;
  ts: ResolvedYear;
};
