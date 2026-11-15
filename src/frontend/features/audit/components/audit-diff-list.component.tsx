const TECHNICAL_KEYS = new Set(['id', 'created_at', 'updated_at', 'row_version', 'created_by', 'updated_by', 'prodi_id']);

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function AuditDiffList({ before, after }: { before: Record<string, unknown> | null; after: Record<string, unknown> | null }) {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changes = [...keys]
    .filter((key) => !TECHNICAL_KEYS.has(key))
    .filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .sort();

  if (changes.length === 0) {
    return <p className="text-[13px] text-muted-foreground">Tidak ada perubahan kolom yang tercatat.</p>;
  }

  return (
    <ul className="flex flex-col gap-1 text-[13px]">
      {changes.map((key) => (
        <li key={key} className="flex flex-wrap items-baseline gap-1">
          <span className="font-medium">{key}:</span>
          <span className="text-muted-foreground line-through">{formatValue(before?.[key])}</span>
          <span>→</span>
          <span>{formatValue(after?.[key])}</span>
        </li>
      ))}
    </ul>
  );
}
