import { useEffect, useMemo, useState } from 'react';
import {
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Presentation,
} from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import {
  buildThumbnailCandidateUrls,
  extractLocalContentPreview,
  isValidLoadedThumbnailDimensions,
  shouldUseTopCropForThumbnail,
  type ThumbnailPreviewPayload,
} from '@/lib/utilitas/dokumen-thumbnail';
import {
  getDocumentCardTheme,
  getDocumentDisplayName,
  isImageDocument,
  splitFilenameExtension,
} from '@/lib/utilitas/dokumen-view';
import { getLocalFilingBinaryRecord } from '@/services/local-portal-db';
import type { DokumenFilingRecord } from '@/types/blueprint';
import {
  fetchAuthenticatedDriveThumbnail,
  getCachedRemoteThumbnail,
} from '../lib/thumbnail-cache';

export interface DokumenThumbnailProps {
  doc: DokumenFilingRecord;
  variant: 'grid' | 'list';
  className?: string;
}

const GRID_COLS_CLASS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

function SheetMiniPreview({
  rows,
  title,
}: {
  rows: string[][];
  title: string;
}) {
  const header = rows[0] ?? [];
  const bodyRows = rows.slice(1, 7);
  const colCount = Math.min(5, Math.max(header.length, 1));
  const gridColsClass = GRID_COLS_CLASS[colCount] ?? 'grid-cols-3';

  return (
    <div
      data-testid="gdrive-thumb-sheet-preview"
      aria-label={`Pratinjau isi spreadsheet ${title}`}
      className="flex h-full w-full flex-col overflow-hidden bg-white p-1.5 text-zinc-900 select-none"
    >
      <div className="flex h-full w-full flex-col overflow-hidden rounded border border-zinc-200">
        <div
          className={cn(
            'grid shrink-0 border-b border-emerald-200 bg-emerald-50 text-[8px] font-bold text-emerald-900',
            gridColsClass,
          )}
        >
          {header.slice(0, colCount).map((cell, idx) => (
            <div
              key={idx}
              className="truncate border-r border-emerald-200/80 px-1 py-0.5 last:border-r-0"
            >
              {cell || '—'}
            </div>
          ))}
        </div>
        <div className="flex flex-1 flex-col divide-y divide-zinc-200 overflow-hidden bg-white">
          {bodyRows.map((row, rIdx) => (
            <div
              key={rIdx}
              className={cn(
                'grid text-[7.5px] leading-tight text-zinc-700',
                gridColsClass,
              )}
            >
              {Array.from({ length: colCount }, (_, cIdx) => (
                <div
                  key={cIdx}
                  className="truncate border-r border-zinc-100 px-1 py-0.5 last:border-r-0"
                >
                  {row[cIdx] ?? ''}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TextMiniPreview({
  text,
  title,
  accentClass,
}: {
  text: string;
  title: string;
  accentClass: string;
}) {
  return (
    <div
      data-testid="gdrive-thumb-text-preview"
      aria-label={`Pratinjau isi dokumen ${title}`}
      className="flex h-full w-full flex-col overflow-hidden bg-white p-2.5 text-left text-zinc-800 select-none"
    >
      <div className={cn('mb-1.5 h-1 w-8 shrink-0 rounded-full', accentClass)} />
      <p className="mb-1 line-clamp-1 shrink-0 text-[9px] font-bold leading-tight text-zinc-950">
        {title}
      </p>
      <p className="whitespace-pre-line text-[7.5px] leading-[1.38] text-zinc-600 line-clamp-8">
        {text}
      </p>
    </div>
  );
}

export function DokumenThumbnail({
  doc,
  variant,
  className,
}: DokumenThumbnailProps) {
  const thumbSize = variant === 'grid' ? 600 : 180;
  const candidateUrls = useMemo(
    () => buildThumbnailCandidateUrls(doc, thumbSize),
    [doc.googleFileId, doc.thumbnailUrl, thumbSize],
  );
  const localContent = useMemo(
    () => extractLocalContentPreview(doc),
    [doc.tipe, doc.kontenDocs, doc.kontenSheet],
  );

  const [candidateIdx, setCandidateIdx] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [proxyPreview, setProxyPreview] = useState<ThumbnailPreviewPayload>(
    () =>
      doc.googleFileId
        ? getCachedRemoteThumbnail(doc.googleFileId) ?? { kind: 'none' }
        : { kind: 'none' },
  );

  useEffect(() => {
    setCandidateIdx(0);
    setImgLoaded(false);
    setProxyPreview(
      doc.googleFileId
        ? getCachedRemoteThumbnail(doc.googleFileId) ?? { kind: 'none' }
        : { kind: 'none' },
    );
  }, [doc.id, doc.googleFileId, doc.thumbnailUrl]);

  useEffect(() => {
    if (candidateUrls.length > 0 || !doc.mediaId || !isImageDocument(doc)) {
      setLocalBlobUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    getLocalFilingBinaryRecord(doc.mediaId)
      .then((bin) => {
        if (!active || !bin) return;
        const blob = new Blob([bin.buffer], { type: bin.mimeType });
        objectUrl = URL.createObjectURL(blob);
        setLocalBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setLocalBlobUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [candidateUrls.length, doc]);

  const directExhausted = candidateIdx >= candidateUrls.length;
  const directSrc = directExhausted ? null : candidateUrls[candidateIdx] ?? null;

  useEffect(() => {
    if (!directExhausted) return;
    if (!doc.googleFileId) return;
    if (proxyPreview.kind !== 'none') return;
    if (localContent.kind !== 'none') return;

    const cached = getCachedRemoteThumbnail(doc.googleFileId);
    if (cached) {
      if (cached.kind !== 'none') setProxyPreview(cached);
      return;
    }

    let active = true;
    fetchAuthenticatedDriveThumbnail(doc.googleFileId, doc.tipe ?? 'file').then(
      (result) => {
        if (!active) return;
        if (result.kind !== 'none') {
          setImgLoaded(false);
          setProxyPreview(result);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [directExhausted, doc.googleFileId, doc.tipe, localContent.kind, proxyPreview.kind]);

  const activeImageSrc =
    directSrc ??
    (proxyPreview.kind === 'image' ? proxyPreview.dataUrl : null) ??
    localBlobUrl;
  const activeContentPreview =
    proxyPreview.kind === 'sheet' || proxyPreview.kind === 'text'
      ? proxyPreview
      : localContent;

  const advanceImageSource = () => {
    setImgLoaded(false);
    if (directSrc) {
      setCandidateIdx((prev) => prev + 1);
    } else if (proxyPreview.kind === 'image') {
      setProxyPreview({ kind: 'none' });
    } else if (localBlobUrl) {
      setLocalBlobUrl(null);
    }
  };

  const theme = getDocumentCardTheme(doc);
  const displayName = getDocumentDisplayName(doc);
  const useTopCrop = shouldUseTopCropForThumbnail(doc);
  const rawExt = splitFilenameExtension(doc.namaFile || doc.judul).ext
    .replace('.', '')
    .toUpperCase();
  const badgeExt =
    theme.category === 'sheet'
      ? rawExt || 'SHEET'
      : theme.category === 'docs'
        ? rawExt || 'DOCS'
        : theme.category === 'slide'
          ? rawExt || 'SLIDE'
          : theme.category === 'pdf'
            ? 'PDF'
            : rawExt;

  const Icon =
    theme.category === 'sheet'
      ? FileSpreadsheet
      : theme.category === 'slide'
        ? Presentation
        : theme.category === 'image'
          ? FileImage
          : theme.category === 'pdf' || theme.category === 'docs'
            ? FileText
            : File;

  const accentBarClass =
    theme.category === 'pdf'
      ? 'bg-red-500'
      : theme.category === 'sheet'
        ? 'bg-emerald-500'
        : theme.category === 'docs'
          ? 'bg-blue-500'
          : theme.category === 'slide'
            ? 'bg-amber-500'
            : 'bg-[var(--warna-aksen-emas)]';

  const containerClass =
    variant === 'grid'
      ? cn(
          'relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden',
          theme.thumbBgClass,
        )
      : cn(
          'relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border',
          theme.thumbBorderClass,
          theme.thumbBgClass,
        );

  const hasLoadedImage = Boolean(activeImageSrc && imgLoaded);
  const showContentPreview =
    variant === 'grid' &&
    !hasLoadedImage &&
    (activeContentPreview.kind === 'sheet' ||
      activeContentPreview.kind === 'text');

  return (
    <div className={cn(containerClass, className)}>
      {showContentPreview ? (
        activeContentPreview.kind === 'sheet' ? (
          <SheetMiniPreview rows={activeContentPreview.rows} title={displayName} />
        ) : (
          <TextMiniPreview
            text={activeContentPreview.text}
            title={displayName}
            accentClass={accentBarClass}
          />
        )
      ) : (
        <div
          className={cn(
            'flex h-full w-full flex-col items-center justify-center gap-1.5 transition-opacity duration-200',
            hasLoadedImage ? 'opacity-0' : 'opacity-100',
            variant === 'grid' && 'p-2.5',
          )}
        >
          {variant === 'grid' ? (
            <div className="flex h-full w-full max-w-[140px] flex-col overflow-hidden rounded-md border border-black/10 bg-white/95 p-2.5 text-left shadow-sm">
              <div className="mb-2 flex items-center justify-between gap-1.5">
                <Icon className={cn('h-4 w-4 shrink-0', theme.iconClass)} aria-hidden="true" />
                {badgeExt && (
                  <span
                    className={cn(
                      'truncate text-[9px] font-bold tracking-wider',
                      theme.badgeClass,
                    )}
                  >
                    {badgeExt}
                  </span>
                )}
              </div>
              <p className="mb-1.5 line-clamp-2 text-[9px] font-semibold leading-tight text-zinc-900">
                {displayName}
              </p>
              <div className="mt-auto space-y-1 opacity-45" aria-hidden="true">
                <div className="h-1 w-full rounded bg-zinc-300" />
                <div className="h-1 w-5/6 rounded bg-zinc-300" />
                <div className="h-1 w-2/3 rounded bg-zinc-300" />
              </div>
            </div>
          ) : (
            <Icon className={cn('h-5 w-5', theme.iconClass)} aria-hidden="true" />
          )}
        </div>
      )}

      {activeImageSrc && (
        <img
          key={activeImageSrc}
          src={activeImageSrc}
          alt={displayName}
          loading="lazy"
          referrerPolicy="no-referrer"
          data-testid="gdrive-thumb-image"
          onLoad={(event) => {
            const img = event.currentTarget;
            if (
              !isValidLoadedThumbnailDimensions(
                img.naturalWidth,
                img.naturalHeight,
              )
            ) {
              advanceImageSource();
              return;
            }
            setImgLoaded(true);
          }}
          onError={advanceImageSource}
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-200',
            useTopCrop ? 'bg-white object-top' : 'object-center',
            imgLoaded ? 'opacity-100' : 'opacity-0',
          )}
        />
      )}
    </div>
  );
}
