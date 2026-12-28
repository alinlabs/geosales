import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { BrandLazyLoader, Button, buttonVariants } from '@/components';
import {
  getDocumentDisplayName,
  getPreviewSurfaceClasses,
  getSafePreviewSpec,
  isGoogleDriveFilePreviewUrl,
  isImageDocument,
  isSpreadsheetDocument,
  type DokumenInteractionMode,
} from '@/lib/utilitas/dokumen-view';
import { getLocalFilingBinaryRecord } from '@/services/local-portal-db';
import type { DokumenFilingRecord } from '@/types/blueprint';
import {
  DokumenPreviewZoomStage,
  GoogleDrivePopoutShield,
  useDocumentPreviewZoom,
} from './dokumen-preview-stage';
import {
  DokumenPreviewFab,
  type DokumenPreviewFabExtraItem,
} from './dokumen-preview-modal';

export interface DokumenPreviewFullViewProps {
  doc: DokumenFilingRecord;
  interactionMode: DokumenInteractionMode;
  onModeChange: (mode: DokumenInteractionMode) => void;
  sidebarHidden?: boolean;
  onToggleSidebar?: () => void;
  activeFolder?: string | null;
  backLabel?: string;
  onClose: () => void;
  onDownload: (doc: DokumenFilingRecord) => void;
}

export function DokumenPreviewFullView({
  doc,
  interactionMode,
  onModeChange,
  sidebarHidden = false,
  onToggleSidebar,
  activeFolder,
  backLabel,
  onClose,
  onDownload,
}: DokumenPreviewFullViewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localMime, setLocalMime] = useState<string | null>(null);
  const [localLoading, setLocalLoading] = useState(false);

  const previewSpec = getSafePreviewSpec(doc, interactionMode);

  useEffect(() => {
    setImageFailed(false);
  }, [doc.id]);

  useEffect(() => {
    if (previewSpec.mode !== 'local_binary' || !doc.mediaId) {
      setLocalUrl(null);
      setLocalMime(null);
      setLocalLoading(false);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    setLocalLoading(true);
    getLocalFilingBinaryRecord(doc.mediaId)
      .then((bin) => {
        if (!active) return;
        if (!bin) {
          setLocalLoading(false);
          return;
        }
        const blob = new Blob([bin.buffer], { type: bin.mimeType });
        objectUrl = URL.createObjectURL(blob);
        setLocalUrl(objectUrl);
        setLocalMime(bin.mimeType);
        setLocalLoading(false);
      })
      .catch(() => {
        if (active) {
          setLocalLoading(false);
          setLocalUrl(null);
        }
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.mediaId, previewSpec.mode]);

  const displayName = getDocumentDisplayName(doc);
  const showImage =
    previewSpec.mode === 'image' && Boolean(previewSpec.src) && !imageFailed;
  const iframeSrc =
    previewSpec.mode === 'iframe'
      ? previewSpec.src
      : previewSpec.mode === 'image' && imageFailed
        ? previewSpec.iframeFallbackSrc
        : null;
  const localIsImage =
    Boolean(localMime?.startsWith('image/')) || isImageDocument(doc);
  const isSpreadsheet = isSpreadsheetDocument(doc, localMime);
  const isDriveFilePreview =
    interactionMode === 'preview' && isGoogleDriveFilePreviewUrl(iframeSrc);
  const surface = getPreviewSurfaceClasses(isSpreadsheet, {
    isDriveFilePreview,
  });
  const linkState = activeFolder ? { backToFolder: activeFolder } : undefined;
  const zoomController = useDocumentPreviewZoom(`${doc.id}-${interactionMode}`);

  return (
    <div
      data-testid="gdrive-preview-fullview"
      data-mode={interactionMode}
      data-layout={surface.layoutMode}
      aria-label={`${interactionMode === 'edit' ? 'Edit' : 'Pratinjau'} ${displayName}`}
      className={surface.containerClass}
    >
      {showImage && previewSpec.src ? (
        <DokumenPreviewZoomStage
          zoom={zoomController.zoom}
          pan={zoomController.pan}
          onZoomChange={zoomController.setZoom}
          onPanChange={zoomController.setPan}
          onZoomReset={zoomController.resetZoom}
          viewportRef={zoomController.viewportRef}
          isInteractivePan
        >
          <div
            data-testid="gdrive-preview-paper"
            className="flex h-full max-h-full w-full max-w-full items-center justify-center"
          >
            <img
              src={previewSpec.src}
              alt={displayName}
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              data-testid="gdrive-preview-image"
              className={surface.imageClass}
            />
          </div>
        </DokumenPreviewZoomStage>
      ) : iframeSrc ? (
        <DokumenPreviewZoomStage
          zoom={zoomController.zoom}
          pan={zoomController.pan}
          onZoomChange={zoomController.setZoom}
          onPanChange={zoomController.setPan}
          onZoomReset={zoomController.resetZoom}
          viewportRef={zoomController.viewportRef}
        >
          <div data-testid="gdrive-preview-paper" className={surface.frameClass}>
            <iframe
              key={`${doc.id}-${interactionMode}`}
              src={iframeSrc}
              title={displayName}
              data-testid="gdrive-preview-iframe"
              className="h-full min-h-0 w-full flex-1 border-0 bg-transparent"
              allow="clipboard-read; clipboard-write; fullscreen"
            />
            {isDriveFilePreview && <GoogleDrivePopoutShield />}
          </div>
        </DokumenPreviewZoomStage>
      ) : previewSpec.mode === 'local_binary' ? (
        localLoading ? (
          <BrandLazyLoader
            mode="block"
            size="sm"
            label="Memuat pratinjau berkas..."
          />
        ) : localUrl ? (
          localIsImage ? (
            <DokumenPreviewZoomStage
              zoom={zoomController.zoom}
              pan={zoomController.pan}
              onZoomChange={zoomController.setZoom}
              onPanChange={zoomController.setPan}
              onZoomReset={zoomController.resetZoom}
              viewportRef={zoomController.viewportRef}
              isInteractivePan
            >
              <div
                data-testid="gdrive-preview-paper"
                className="flex h-full max-h-full w-full max-w-full items-center justify-center"
              >
                <img
                  src={localUrl}
                  alt={displayName}
                  draggable={false}
                  data-testid="gdrive-preview-image"
                  className={surface.imageClass}
                />
              </div>
            </DokumenPreviewZoomStage>
          ) : (
            <DokumenPreviewZoomStage
              zoom={zoomController.zoom}
              pan={zoomController.pan}
              onZoomChange={zoomController.setZoom}
              onPanChange={zoomController.setPan}
              onZoomReset={zoomController.resetZoom}
              viewportRef={zoomController.viewportRef}
            >
              <div data-testid="gdrive-preview-paper" className={surface.frameClass}>
                <iframe
                  src={localUrl}
                  title={displayName}
                  data-testid="gdrive-preview-iframe"
                  className="h-full min-h-0 w-full flex-1 border-0 bg-transparent"
                />
              </div>
            </DokumenPreviewZoomStage>
          )
        ) : (
          <div className="space-y-3 p-6 text-center">
            <p className="text-sm text-[var(--warna-teks-sekunder)]">
              Pratinjau berkas lokal tidak tersedia.
            </p>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onDownload(doc)}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Unduh Berkas
            </Button>
          </div>
        )
      ) : previewSpec.mode === 'workspace' ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Dokumen ini menggunakan editor ruang kerja internal.
          </p>
          <Link
            to={`/admin/dokumen/${doc.id}`}
            state={linkState}
            className={buttonVariants({ variant: 'primary', size: 'sm' })}
          >
            Buka Ruang Kerja
          </Link>
        </div>
      ) : (
        <div className="space-y-3 p-6 text-center">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Pratinjau langsung tidak tersedia untuk berkas ini.
          </p>
          {doc.urlBerkas && (
            <a
              href={doc.urlBerkas}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'primary', size: 'sm' })}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Buka di Tab Baru
            </a>
          )}
        </div>
      )}

      <DokumenPreviewFab
        doc={doc}
        activeFolder={activeFolder}
        backLabel={backLabel}
        interactionMode={interactionMode}
        onModeChange={onModeChange}
        sidebarHidden={sidebarHidden}
        onToggleSidebar={onToggleSidebar}
        zoom={zoomController.zoom}
        onZoomIn={zoomController.zoomIn}
        onZoomOut={zoomController.zoomOut}
        onZoomReset={zoomController.resetZoom}
        onBack={onClose}
        onDownload={onDownload}
      />
    </div>
  );
}


