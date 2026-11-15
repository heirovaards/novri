import type { ImportRowResult } from '@shared/types/import-preview.type';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../shared/components/ui/table';

export function ImportReviewTable({ rows }: { rows: ImportRowResult[] }) {
  const lines = rows.flatMap((row) => row.issues.map((issue) => ({ row: row.row, ...issue })));

  if (lines.length === 0) {
    return <p className="text-sm text-muted-foreground">Tidak ada baris bermasalah.</p>;
  }

  return (
    <div className="max-h-[320px] overflow-y-auto rounded-md border border-border">
      <Table>
        <TableHeader>
          <TableRow className="bg-table-agg">
            <TableHead>Baris</TableHead>
            <TableHead>Kolom</TableHead>
            <TableHead>Nilai</TableHead>
            <TableHead>Keterangan</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line, index) => (
            <TableRow key={`${line.row}-${index}`}>
              <TableCell>{line.row}</TableCell>
              <TableCell>{line.column}</TableCell>
              <TableCell>{line.value || '—'}</TableCell>
              <TableCell>{line.message}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
