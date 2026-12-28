import { ActionMenu, type ActionMenuItem } from '@/components/ui/action-menu';
import {
  getDocumentCardTheme,
  getDocumentDisplayName,
} from '@/lib/utilitas/dokumen-view';
import type { DokumenFilingRecord } from '@/types/blueprint';
import { DokumenFilename } from './dokumen-filename';
import { DokumenThumbnail } from './dokumen-thumbnail';

export function DokumenFileListView({
  visibleDocs,
  canWrite,
  onOpenFile,
  buildDocActionItems,
}: {
  visibleDocs: DokumenFilingRecord[];
  canWrite: boolean;
  onOpenFile: (doc: DokumenFilingRecord, mode: 'preview' | 'edit') => void;
  buildDocActionItems: (doc: DokumenFilingRecord) => ActionMenuItem[];
}) {
  return (
          <div data-testid="gdrive-file-list" className="space-y-2">
            {visibleDocs.map((doc) => {
              const displayName = getDocumentDisplayName(doc);
              const theme = getDocumentCardTheme(doc);
              return (
                <article
                  key={doc.id}
                  data-testid="gdrive-file-row"
                  data-file-category={theme.category}
                  className={`group flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${theme.rowClass}`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenFile(doc, 'preview')}
                    aria-label={`Pratinjau ${displayName}`}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none cursor-pointer"
                  >
                    <DokumenThumbnail doc={doc} variant="list" />
                    <DokumenFilename
                      name={displayName}
                      className={`text-sm font-semibold ${theme.textClass}`}
                    />
                  </button>
                  {canWrite && (
                    <div className="shrink-0">
                      <ActionMenu
                        ariaLabel={`Aksi untuk ${displayName}`}
                        items={buildDocActionItems(doc)}
                        className={theme.menuButtonClass}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
  );
}
