import { useEffect, useState } from 'react';
import { Link2, Save } from 'lucide-react';
import { Button } from '@/components';
import { cn } from '@/lib/utilitas/cn';

export interface LocalDocsEditorProps {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onConnectGoogle: () => void;
  isSaving: boolean;
  isDirty: boolean;
  canWrite: boolean;
  lastSavedLabel: string | null;
}

export function LocalDocsEditor({
  value,
  onChange,
  onSave,
  onConnectGoogle,
  isSaving,
  isDirty,
  canWrite,
  lastSavedLabel,
}: LocalDocsEditorProps) {
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (canWrite && !isSaving) {
          onSave();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canWrite, isSaving, onSave]);

  const trimmed = value.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;

  return (
    <div
      data-testid="local-docs-editor"
      className="flex h-full min-h-0 flex-1 flex-col bg-[var(--warna-latar)]"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center overflow-hidden rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)]">
            {(['sm', 'base', 'lg'] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setFontSize(size)}
                className={cn(
                  'px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  fontSize === size
                    ? 'bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]'
                    : 'text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]',
                )}
              >
                {size === 'sm' ? 'Kecil' : size === 'base' ? 'Normal' : 'Besar'}
              </button>
            ))}
          </div>

          <span className="tabular-nums text-[var(--warna-teks-muted)]">
            {wordCount} kata
          </span>

          {lastSavedLabel && (
            <span className="text-[var(--warna-teks-muted)]">
              · {isDirty ? 'Belum disimpan' : `Tersimpan ${lastSavedLabel}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canWrite && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onConnectGoogle}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tautkan Google Docs</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={isSaving}
                onClick={onSave}
                data-testid="btn-simpan-docs"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simpan</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 lg:py-9">
        <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col">
          <textarea
            aria-label="Isi dokumen"
            data-testid="textarea-docs-content"
            value={value}
            readOnly={!canWrite}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Mulai menulis dokumen di sini..."
            className={cn(
              'min-h-[calc(100dvh-220px)] w-full flex-1 resize-none bg-transparent p-4 leading-relaxed text-[var(--warna-teks-utama)] placeholder:text-[var(--warna-teks-muted)] focus:outline-none sm:p-8 md:p-12',
              fontSize === 'sm' && 'text-sm',
              fontSize === 'base' && 'text-base',
              fontSize === 'lg' && 'text-lg',
            )}
          />
        </div>
      </div>
    </div>
  );
}
