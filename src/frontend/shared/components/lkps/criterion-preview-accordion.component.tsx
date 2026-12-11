'use client';

import type { TableModel } from '@shared/types/table-model.type';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';
import { ExportDownloadLink } from './export-download-link.component';
import { OfficialTable } from './official-table.component';
import { StatusBadge } from './status-badge.component';

/**
 * The official tables of one criterion, one accordion item each (DESIGN §6.1, FR-12.1): code and
 * title, row count and status badge in the header; the issue line, the table and the per-table
 * export link in the body.
 */
export type CriterionPreviewAccordionProps = {
  /** Compiled models in instrument order. */
  tables: TableModel[];
  /** Href per issue id, forwarded to each `OfficialTable`'s issue line. */
  issueHrefs?: Record<string, string>;
  /** Href per table code for "Ekspor tabel ini". A code without one renders no link. */
  exportHrefs?: Record<string, string>;
  /** Table codes expanded on first render. Defaults to the first table. */
  defaultOpenCodes?: string[];
};

export function CriterionPreviewAccordion({ tables, issueHrefs, exportHrefs, defaultOpenCodes }: CriterionPreviewAccordionProps) {
  if (tables.length === 0) return null;

  const defaultValue = defaultOpenCodes ?? (tables[0] ? [tables[0].code] : []);

  return (
    <Accordion type="multiple" defaultValue={defaultValue} className="flex flex-col">
      {tables.map((table) => {
        const exportHref = exportHrefs?.[table.code];

        return (
          <AccordionItem key={table.code} value={table.code}>
            <AccordionTrigger className="items-center">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-[13px] text-muted-foreground">{table.code}</span>
                <span className="text-[15px] font-semibold leading-[22px]">{stripCodePrefix(table.title, table.code)}</span>
                <span className="text-[13px] font-normal leading-[19px] text-muted-foreground">{countRows(table)} baris</span>
                <StatusBadge status={table.status} nihil={table.isNihil} />
              </span>
            </AccordionTrigger>
            <AccordionContent className="flex flex-col gap-3">
              <OfficialTable model={table} issueHrefs={issueHrefs} />
              {exportHref ? (
                <ExportDownloadLink href={exportHref} ariaLabel={`Ekspor Tabel ${table.code}`} className="self-start">
                  Ekspor Tabel
                </ExportDownloadLink>
              ) : null}
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}

/** Rows a reader counts: data rows. Group, subheader and derived rows are layout or aggregates. */
function countRows(table: TableModel): number {
  if (table.isNihil) return 0;
  return table.rows.filter((row) => (row.variant ?? 'data') === 'data').length;
}

/**
 * A `TableModel` title is the full instrument heading ("Tabel 3.A.2 Penelitian …"), so the code
 * shown beside it would otherwise appear twice. Identitas titles carry no such prefix and are
 * left alone.
 */
function stripCodePrefix(title: string, code: string): string {
  const prefix = `Tabel ${code}`;
  if (!title.startsWith(prefix)) return title;
  return title.slice(prefix.length).replace(/^[\s.·-]+/, '');
}
