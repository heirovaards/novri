export type ImportIssue = { column: string; value: string; message: string };

export type ImportRowResult = {
  row: number;
  outcome: 'valid' | 'error' | 'duplicate';
  data?: Record<string, unknown>;
  issues: ImportIssue[];
};

export type ImportPreview = {
  jobId: string;
  totalRows: number;
  validCount: number;
  errorCount: number;
  duplicateCount: number;
  problemRows: ImportRowResult[];
};
