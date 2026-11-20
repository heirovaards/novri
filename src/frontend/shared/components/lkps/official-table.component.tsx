import { Fragment } from 'react';
import { cn } from 'cn';
import { CircleAlert } from 'lucide-react';
import { formatRupiahJuta } from '@shared/format/format-rupiah-juta';
import type { BodyRow, Cell, TableModel } from '@shared/types/table-model.type';
import { StatusBadge } from './status-badge.component';

/**
 * One official table, rendered from the compiled `TableModel` that also feeds the Excel export
 * (FR-12.7), exactly as DESIGN §7.6 describes it.
 *
 * No `'use client'`: the component is a pure function of its props with no state and no handlers,
 * so it renders in a Server Component as well as inside a client dialog or accordion. Links are
 * plain `<a>` rather than `next/link` because both targets are route handlers (`/api/files/…`,
 * the export route) and because it keeps the component renderable under `renderToStaticMarkup`.
 */
export type OfficialTableProps = {
  model: TableModel;
  /**
   * Href per issue id (the entry's id) for the issue-line links, which only the caller can build:
   * the table code → work-screen route map lives in `lkpsTableRegistry`, backend code the frontend
   * may not import. An issue with no href renders as plain danger text.
   */
  issueHrefs?: Record<string, string>;
  /** Set `false` when the caller renders the issue line itself. */
  showIssues?: boolean;
  className?: string;
};

const EMPTY = '—';
const CHECK = '√';

const integerFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function OfficialTable({ model, issueHrefs, showIssues = true, className }: OfficialTableProps) {
  const columnNumbers = Array.from({ length: model.columnCount }, (_, index) => index + 1);
  const notes = model.isNihil && model.nihilNote ? [model.nihilNote, ...model.notes] : model.notes;

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {showIssues ? issueLine(model.issues, issueHrefs) : null}

      {model.preamble && model.preamble.length > 0 ? (
        <dl className="grid grid-cols-[minmax(0,16rem)_minmax(0,1fr)] gap-x-4 gap-y-1 text-[13px] leading-[19px]">
          {model.preamble.map((item) => (
            <Fragment key={item.label}>
              <dt className="font-semibold">{item.label}</dt>
              <dd className={alignClass(alignOf(item.cell))}>{cellContent(item.cell)}</dd>
            </Fragment>
          ))}
        </dl>
      ) : null}

      {/* Keyboard-scrollable per DESIGN §7.6: a wide table must be reachable without a pointer. */}
      <div
        role="region"
        aria-label={model.title}
        tabIndex={0}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <table className="w-full border-collapse text-[13px] leading-[19px]">
          <caption className="sr-only">{model.title}</caption>

          {/*
           * A header-less model is not a bug: the Tim Penyusun sheet is a signature block, not a
           * table with column headings, so it carries `header: []` and gets no column-number row
           * either — "(1) (2)" over nothing would label nothing.
           */}
          {model.header.length > 0 ? (
            <thead>
              {model.header.map((headerRow, rowIndex) => (
                <tr key={`header-${rowIndex}`}>
                  {headerRow.map((head, cellIndex) => (
                    <th
                      key={`header-${rowIndex}-${cellIndex}`}
                      scope="col"
                      colSpan={head.colSpan}
                      rowSpan={head.rowSpan}
                      className={cn(
                        'border border-border bg-table-head px-2 py-1.5 text-center align-middle font-semibold',
                        stickyClass(cellIndex, head.colSpan, model.columnCount),
                      )}
                    >
                      {head.label}
                    </th>
                  ))}
                </tr>
              ))}
              {/* The instrument's column-number row: decoration, so it is hidden from assistive tech. */}
              <tr aria-hidden>
                {columnNumbers.map((number) => (
                  <td
                    key={`column-number-${number}`}
                    className={cn(
                      'border border-border bg-table-head px-2 py-1 text-center text-[11px] text-muted-foreground',
                      stickyClass(number - 1, 1, model.columnCount),
                    )}
                  >
                    ({number})
                  </td>
                ))}
              </tr>
            </thead>
          ) : null}

          <tbody>
            {model.isNihil ? (
              <tr>
                <td colSpan={model.columnCount} className="border border-border bg-card px-2 py-3 text-center text-muted-foreground">
                  Tidak ada data
                </td>
              </tr>
            ) : (
              model.rows.map((row, rowIndex) =>
                bodyRow(row, rowIndex, model.columnCount, row.entry ? model.rows[rowIndex - 1]?.entry?.id !== row.entry.id : false),
              )
            )}
          </tbody>

          {model.footer.length > 0 ? (
            <tfoot>
              {model.footer.map((footerRow, rowIndex) => (
                <tr key={`footer-${rowIndex}`} className="font-semibold">
                  <th
                    scope="row"
                    colSpan={footerRow.labelColSpan}
                    className={cn(
                      'border border-border bg-table-agg px-2 py-1.5 text-right align-middle',
                      stickyClass(0, footerRow.labelColSpan, model.columnCount),
                    )}
                  >
                    {footerRow.label}
                  </th>
                  {footerRow.cells.map((cell, cellIndex) => (
                    <td
                      key={`footer-${rowIndex}-${cellIndex}`}
                      colSpan={cell.colSpan}
                      rowSpan={cell.rowSpan}
                      className={cn('border border-border bg-table-agg px-2 py-1.5 align-middle', cellClass(cell))}
                    >
                      {cellContent(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tfoot>
          ) : null}
        </table>
      </div>

      {notes.length > 0 ? (
        <div className="flex flex-col gap-0.5 text-[13px] leading-[19px] text-muted-foreground">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A `group` row is bold and carries no numbers; a `subheader` row sits on the table-head fill; a
 * `derived` row is an aggregate line inside the body, so it reads like the footer it resembles.
 * A row without an `entry` is computed and has no status to mark.
 *
 * `startsEntry` is false on the later rows of a block-shaped table — Tim Penyusun prints one
 * entry as five consecutive rows — so the "Diajukan" badge marks the entry once while the dashed
 * edge and the italics still run down every row of it.
 */
function bodyRow(row: BodyRow, rowIndex: number, columnCount: number, startsEntry: boolean) {
  const variant = row.variant ?? 'data';
  const isLabelRow = variant === 'group' || variant === 'subheader';
  const isUnverified = Boolean(row.entry && row.entry.status !== 'verified');
  const background = variant === 'subheader' ? 'bg-table-head' : variant === 'derived' ? 'bg-table-agg' : 'bg-card';

  return (
    <tr
      key={`row-${rowIndex}`}
      className={cn((isLabelRow || variant === 'derived') && 'font-semibold', isUnverified && 'italic text-muted-foreground') || undefined}
    >
      {row.cells.map((cell, cellIndex) => {
        const content = cellContent(cell);
        const classes = cn(
          'border border-border px-2 py-1.5 align-middle',
          background,
          cellClass(cell),
          isLabelRow && !cell.align && 'text-left',
          stickyClass(cellIndex, cell.colSpan, columnCount),
          // Unverified rows (preview only) carry a dashed brand marker on their leading edge.
          cellIndex === 0 && isUnverified && 'border-l-2 border-l-brand-500 [border-left-style:dashed]',
        );

        const body =
          cellIndex === 0 && isUnverified && startsEntry && row.entry ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="not-italic">
                <StatusBadge status={row.entry.status} />
              </span>
              {content}
            </span>
          ) : (
            content
          );

        return isLabelRow ? (
          <th key={`row-${rowIndex}-${cellIndex}`} scope="rowgroup" colSpan={cell.colSpan} rowSpan={cell.rowSpan} className={classes}>
            {body}
          </th>
        ) : (
          <td key={`row-${rowIndex}-${cellIndex}`} colSpan={cell.colSpan} rowSpan={cell.rowSpan} className={classes}>
            {body}
          </td>
        );
      })}
    </tr>
  );
}

/**
 * The issue line above the table (FR-12.4). Issues are grouped by their problem so the common
 * case — several entries failing the same rule — reads as one sentence, as DESIGN §7.6's example
 * does. The problem text is the rule's own message; it is not re-worded here.
 */
function issueLine(issues: TableModel['issues'], issueHrefs: Record<string, string> | undefined) {
  if (issues.length === 0) return null;

  const groups = new Map<string, TableModel['issues']>();
  for (const issue of issues) {
    const group = groups.get(issue.problem);
    if (group) group.push(issue);
    else groups.set(issue.problem, [issue]);
  }

  return (
    <div className="flex flex-col gap-1">
      {[...groups.entries()].map(([problem, group]) => (
        <p key={problem} className="flex items-start gap-2 text-[13px] leading-[19px] text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            {problem} ({group.length} entri):{' '}
            {group.map((issue, index) => {
              const href = issueHrefs?.[issue.id];
              return (
                <Fragment key={issue.id}>
                  {index > 0 ? ', ' : null}
                  {href ? (
                    <a href={href} className="underline underline-offset-2">
                      {issue.label}
                    </a>
                  ) : (
                    issue.label
                  )}
                </Fragment>
              );
            })}
          </span>
        </p>
      ))}
    </div>
  );
}

/**
 * `null` renders "—" rather than an empty cell, so "no value" is not read as a layout gap. An
 * empty string is the opposite instruction and stays empty: the "Tanda Tangan" cell of the Tim
 * Penyusun block is blank on purpose, because a dash cannot be signed over.
 */
function cellContent(cell: Cell) {
  if (cell.kind === 'evidence') {
    const files = cell.evidence ?? [];
    if (files.length === 0) return EMPTY;
    return (
      <span className="flex flex-col gap-0.5">
        {files.map((file) => (
          <a
            key={file.fileId}
            href={`/api/files/${file.fileId}`}
            target="_blank"
            rel="noreferrer"
            className="break-all underline underline-offset-2"
          >
            {file.name}
          </a>
        ))}
      </span>
    );
  }

  return formatCellValue(cell);
}

function formatCellValue(cell: Cell): string {
  // Only an absent value becomes a dash; `''` is a deliberate blank and stays blank, whatever the
  // kind — `Number('')` would otherwise print a zero into a cell meant to be signed by hand.
  if (cell.v === null || typeof cell.v === 'undefined') return EMPTY;
  if (cell.v === '') return '';
  if (cell.kind === 'check') return CHECK;

  const kind = cell.kind ?? 'text';
  if (kind === 'int' || kind === 'dec' || kind === 'money_juta' || kind === 'percent') {
    // A bigint column arrives from the database as a string, so numeric kinds accept both.
    const numeric = typeof cell.v === 'number' ? cell.v : Number(cell.v);
    if (Number.isFinite(numeric)) {
      if (kind === 'int') return integerFormat.format(numeric);
      if (kind === 'dec') return decimalFormat.format(numeric);
      if (kind === 'money_juta') return formatRupiahJuta(numeric);
      return percentFormat.format(numeric);
    }
  }

  return String(cell.v);
}

function alignOf(cell: Cell): 'left' | 'right' | 'center' {
  if (cell.align) return cell.align;
  const kind = cell.kind ?? 'text';
  if (kind === 'check') return 'center';
  if (kind === 'int' || kind === 'dec' || kind === 'money_juta' || kind === 'percent') return 'right';
  return 'left';
}

function alignClass(align: 'left' | 'right' | 'center'): string {
  if (align === 'right') return 'text-right tabular-nums';
  if (align === 'center') return 'text-center';
  return 'text-left';
}

/** Long values wrap rather than truncate (DESIGN §10), and a newline in a text cell stays a line. */
function cellClass(cell: Cell): string {
  return cn(alignClass(alignOf(cell)), 'whitespace-pre-line break-words', cell.indent && 'pl-6', cell.bold && 'font-semibold');
}

/**
 * The first column stays put while a wide table scrolls. The inset shadow stands in for the right
 * border, which a collapsed-border table paints with the table rather than with the sticky cell.
 * A cell spanning the whole width has nothing to stick to.
 */
function stickyClass(cellIndex: number, colSpan: number | undefined, columnCount: number): string | false {
  const spansTable = (colSpan ?? 1) >= columnCount;
  return cellIndex === 0 && !spansTable && 'sticky left-0 z-10 shadow-[1px_0_0_0_var(--color-border)]';
}
