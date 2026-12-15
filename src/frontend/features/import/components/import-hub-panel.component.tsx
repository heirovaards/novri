'use client';

import { Download, FileArchive } from 'lucide-react';
import type { TableImportCatalogItem } from '@shared/types/table-import.type';
import { tableImportCatalog } from '@shared/constants/table-import-catalog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../../../shared/components/ui/accordion';
import { Button } from '../../../shared/components/ui/button';
import { TableImportButton } from './table-import-button.component';

type Group = { key: string; label: string; items: TableImportCatalogItem[] };

function buildGroups(): Group[] {
  const groups: Group[] = [
    { key: 'master', label: 'Master Data', items: tableImportCatalog.filter((item) => item.category === 'master') },
    { key: 'identitas', label: 'Identitas', items: tableImportCatalog.filter((item) => item.category === 'identitas') },
  ];
  for (const criterion of [1, 2, 3, 4, 5, 6] as const) {
    groups.push({ key: `k${criterion}`, label: `Kriteria ${criterion}`, items: tableImportCatalog.filter((item) => item.criterion === criterion) });
  }
  return groups.filter((group) => group.items.length > 0);
}

const GROUPS = buildGroups();

/** Client wrapper (DESIGN pattern): the accordion's open/closed state is the only interactivity here. */
export function ImportHubPanel({ periodClosed }: { periodClosed: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button asChild variant="outline">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a file download, not a page; `Link` would prefetch/client-navigate instead of downloading. */}
          <a href="/api/import/tabel/semua-templat">
            <FileArchive aria-hidden /> Unduh Semua Templat (.zip)
          </a>
        </Button>
      </div>

      <Accordion type="multiple" defaultValue={GROUPS.map((group) => group.key)} className="rounded-md border border-border">
        {GROUPS.map((group) => (
          <AccordionItem key={group.key} value={group.key} className="px-4">
            <AccordionTrigger>{group.label}</AccordionTrigger>
            <AccordionContent>
              <div className="flex flex-col divide-y divide-border">
                {group.items.map((item) => (
                  <div key={item.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{item.code ? `${item.code} · ${item.title}` : item.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button asChild variant="ghost" size="sm">
                        <a href={`/api/import/tabel/${item.key}/template`}>
                          <Download aria-hidden /> Unduh Templat (.xlsx)
                        </a>
                      </Button>
                      <TableImportButton importKey={item.key} disabled={item.requiresOpenPeriod && periodClosed} label="Impor Excel" />
                    </div>
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
