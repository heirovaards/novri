/** The six period-level attachments of FR-10.7, matching the `period_attachment_kind` enum. */
export const periodAttachmentKinds = ['org_chart', 'roadmap_penelitian', 'roadmap_pkm', 'sk_pendirian', 'sk_pembukaan', 'sk_akreditasi'] as const;

export type PeriodAttachmentKind = (typeof periodAttachmentKinds)[number];
