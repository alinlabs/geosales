import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ExternalLink, Link2, Pencil, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  Input,
  Modal,
  useToast,
  type RichFeedbackPayload,
} from '@/components';
import {
  d1RealtimeCache,
  useSqlRealtimeSubscription,
} from '@/lib/cloudflare/d1-realtime-cache';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import {
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  buildGoogleEmbedUrl,
  buildGooglePreviewUrl,
  getDokumenTipeLabel,
  normalizeSheetData,
  validateGoogleAppsScriptUrl,
  validateGoogleWorkspaceEmbedUrl,
} from '@/lib/utilitas/google-workspace';
import {
  getPreviewSurfaceClasses,
  isGoogleDriveFilePreviewUrl,
  isSpreadsheetDocument,
  type DokumenInteractionMode,
} from '@/lib/utilitas/dokumen-view';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { listDokumenFilingForAdmin } from '@/services/blueprint-portal-store';
import {
  deleteLocalFilingDoc,
  loadOrSeedFilingDocs,
  saveLocalFilingDoc,
} from '@/services/local-portal-db';
import type { DokumenFilingRecord } from '@/types/blueprint';
import { LocalDocsEditor } from '../components/local-docs-editor';
import { LocalSheetEditor } from '../components/local-sheet-editor';
import {
  DokumenPreviewFab,
  DokumenPreviewZoomStage,
  GoogleDrivePopoutShield,
  useDocumentPreviewZoom,
  type DokumenPreviewFabExtraItem,
} from '../components/dokumen-preview-modal';

export function meta() {
  return adminNoIndexMeta('Ruang Kerja Dokumen — G-Drive');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'filing:read');
  const res = listDokumenFilingForAdmin(session);
  const health = getCloudflareWorkerUrl()
    ? await fetchWorkerHealthStatus()
    : null;
  const appsScriptConfigured = health
    ? health.gdriveSiap
    : Boolean(validateGoogleAppsScriptUrl(process.env.GOOGLE_APPS_SCRIPT_URL));
  return {
    user: session.user,
    items: res.ok ? res.items : [],
    canWrite: canPerformAdminAction(session.user, 'filing:write'),
    appsScriptConfigured,
  };
}

function getSafeEmbedUrl(
  doc: DokumenFilingRecord,
  mode: DokumenInteractionMode = 'preview',
): string | null {
  const kind =
    doc.tipe === 'sheets'
      ? 'sheets'
      : doc.tipe === 'docs'
        ? 'docs'
        : 'file';

  if (doc.googleFileId) {
    const built =
      mode === 'edit'
        ? buildGoogleEmbedUrl(doc.googleFileId, kind)
        : buildGooglePreviewUrl(doc.googleFileId, kind);
    if (built) return built;
  }
  const candidate = doc.googleEmbedUrl || doc.urlBerkas;
  if (candidate && (kind === 'docs' || kind === 'sheets')) {
    const checked = validateGoogleWorkspaceEmbedUrl(candidate, kind);
    if (checked.ok) {
      return mode === 'edit'
        ? checked.embedUrl
        : buildGooglePreviewUrl(checked.fileId, checked.kind);
    }
  }
  return null;
}

export default function AdminDokumenDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const {
    user,
    items: initialSeed,
    canWrite,
    appsScriptConfigured,
  } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { pushFeedback } = useToast();
  const backToFolder =
    (location.state as { backToFolder?: string | null } | null)?.backToFolder ??
    null;

  const [loading, setLoading] = useState(true);
  const [doc, setDoc] = useState<DokumenFilingRecord | null>(null);
  const [docsContent, setDocsContent] = useState('');
  const [sheetRows, setSheetRows] = useState<string[][]>(() =>
    normalizeSheetData(null, 18, 8),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(null);
  const [useLocalMode, setUseLocalMode] = useState(false);
  const [embedMode, setEmbedMode] = useState<DokumenInteractionMode>('preview');
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const zoomController = useDocumentPreviewZoom(`${id ?? 'doc'}-${embedMode}`);

  useEffect(() => {
    const state = location.state as {
      feedback?: RichFeedbackPayload;
    } | null;
    if (state?.feedback) {
      pushFeedback(state.feedback);
      if (window.history.state) {
        window.history.replaceState({ ...window.history.state, usr: null }, '');
      }
    }
  }, [location.state, pushFeedback]);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    let active = true;
    loadOrSeedFilingDocs(initialSeed)
      .then((loaded) => {
        if (!active) return;
        const found = loaded.find((item) => item.id === id) ?? null;
        setDoc(found);
        if (found) {
          setDocsContent(found.kontenDocs ?? '');
          setSheetRows(normalizeSheetData(found.kontenSheet, 18, 8));
          setLastSavedLabel(
            formatTanggalSingkatWib(found.updatedAtIso || found.createdAtIso),
          );
          setLinkInput(found.urlBerkas ?? '');
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        pushFeedback({
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Gagal memuat dokumen dari SQL D1.',
        });
      });
    return () => {
      active = false;
    };
  }, [initialSeed, id, pushFeedback]);

  useSqlRealtimeSubscription(['dokumen_gdrive'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('dokumen_gdrive');
    if (!snap || !id) return;
    const latest = snap.find((item) => item.id === id) ?? null;
    if (latest) {
      setDoc(latest);
      if (!isDirty) {
        setDocsContent(latest.kontenDocs ?? '');
        setSheetRows(normalizeSheetData(latest.kontenSheet, 18, 8));
        setLastSavedLabel(
          formatTanggalSingkatWib(latest.updatedAtIso || latest.createdAtIso),
        );
      }
    }
  });

  const tipe = doc?.tipe ?? 'file';
  const isSheet = tipe === 'sheets';
  const safeEmbedUrl = doc ? getSafeEmbedUrl(doc, embedMode) : null;
  const showingEmbed = Boolean(safeEmbedUrl && !useLocalMode);

  async function handleSaveLocalContent() {
    if (!doc || !canWrite || isSaving) return;
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const updated: DokumenFilingRecord = {
      ...doc,
      kontenDocs: isSheet ? doc.kontenDocs : docsContent,
      kontenSheet: isSheet ? sheetRows : doc.kontenSheet,
      updatedAtIso: nowIso,
    };

    if (doc.googleFileId) {
      try {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isSheet
              ? {
                  action: 'update_sheet',
                  fileId: doc.googleFileId,
                  title: doc.judul,
                  rows: sheetRows,
                }
              : {
                  action: 'update_doc',
                  fileId: doc.googleFileId,
                  title: doc.judul,
                  content: docsContent,
                },
          ),
        });
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          pesan?: string;
        } | null;
        if (!res.ok || !payload?.ok) {
          setIsSaving(false);
          pushFeedback({
            ok: false,
            mimeType: isSheet
              ? 'application/vnd.google-apps.spreadsheet'
              : 'application/vnd.google-apps.document',
            message:
              payload?.message ||
              payload?.pesan ||
              `Gagal menyimpan perubahan ke Google ${isSheet ? 'Sheets' : 'Docs'} (HTTP ${res.status}).`,
          });
          return;
        }
      } catch {
        setIsSaving(false);
        pushFeedback({
          ok: false,
          mimeType: isSheet
            ? 'application/vnd.google-apps.spreadsheet'
            : 'application/vnd.google-apps.document',
          message: 'Koneksi ke Google Apps Script terputus. Perubahan belum tersimpan.',
        });
        return;
      }
    }

    try {
      await saveLocalFilingDoc(updated);
      setDoc(updated);
      setIsDirty(false);
      setIsSaving(false);
      setLastSavedLabel(formatTanggalSingkatWib(nowIso));
      pushFeedback({
        ok: true,
        title: isSheet ? 'Spreadsheet Disimpan' : 'Dokumen Disimpan',
        fileName: updated.judul,
        mimeType: isSheet
          ? 'application/vnd.google-apps.spreadsheet'
          : 'application/vnd.google-apps.document',
        message: `${isSheet ? 'Spreadsheet' : 'Dokumen'} "${updated.judul}" tersimpan.`,
      });
    } catch (err) {
      setIsSaving(false);
      pushFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan pembaruan ke SQL D1.',
      });
    }
  }

  async function handleSaveGoogleLink(event: FormEvent) {
    event.preventDefault();
    if (!doc || !canWrite) return;

    const expectedKind = isSheet ? 'sheets' : 'docs';
    const checked = validateGoogleWorkspaceEmbedUrl(linkInput, expectedKind);
    if (!checked.ok) {
      setLinkError(checked.message);
      return;
    }

    setLinkError(null);
    setIsSaving(true);
    const updated: DokumenFilingRecord = {
      ...doc,
      googleFileId: checked.fileId,
      googleEmbedUrl: checked.embedUrl,
      urlBerkas: checked.url,
      sumber: 'google_apps_script',
      updatedAtIso: new Date().toISOString(),
    };
    try {
      await saveLocalFilingDoc(updated);
      setDoc(updated);
      setUseLocalMode(false);
      setLinkModalOpen(false);
      setIsSaving(false);
      pushFeedback({
        ok: true,
        title: `Google ${isSheet ? 'Sheets' : 'Docs'} Terhubung`,
        mimeType: isSheet
          ? 'application/vnd.google-apps.spreadsheet'
          : 'application/vnd.google-apps.document',
        message: `Tautan Google ${isSheet ? 'Sheets' : 'Docs'} berhasil dihubungkan.`,
      });
    } catch (err) {
      setLinkError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan tautan dokumen ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!doc || !canWrite || isSaving) return;
    setIsSaving(true);

    if (doc.googleFileId) {
      try {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete',
            fileId: doc.googleFileId,
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          pesan?: string;
        } | null;
        if (!res.ok || !payload?.ok) {
          setDeleteOpen(false);
          setIsSaving(false);
          pushFeedback({
            ok: false,
            mediaKind: 'delete',
            message:
              payload?.message ||
              payload?.pesan ||
              'Gagal menghapus berkas dari Google Drive.',
          });
          return;
        }
      } catch {
        setDeleteOpen(false);
        setIsSaving(false);
        pushFeedback({
          ok: false,
          mediaKind: 'delete',
          message: 'Koneksi ke Google Apps Script gagal saat menghapus berkas.',
        });
        return;
      }
    }

    try {
      await deleteLocalFilingDoc(doc);
      navigate('/admin/dokumen', {
        state: {
          feedback: {
            ok: true,
            title: 'Berkas Dihapus',
            mediaKind: 'delete',
            fileName: doc.namaFile ?? doc.judul,
            mimeType: doc.mimeType ?? undefined,
            message: `"${doc.judul}" dihapus dari Google Drive & SQL D1.`,
          },
        },
      });
    } catch (err) {
      setDeleteOpen(false);
      setIsSaving(false);
      pushFeedback({
        ok: false,
        mediaKind: 'delete',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghapus dokumen dari SQL D1.',
      });
    }
  }

  const isEmbedFullView = !loading && Boolean(doc && showingEmbed && safeEmbedUrl);
  const handleBackToDrive = () => {
    setSidebarHidden(false);
    navigate('/admin/dokumen', {
      state: backToFolder ? { restoreFolder: backToFolder } : undefined,
    });
  };
  const embedFabExtraItems: DokumenPreviewFabExtraItem[] = doc
    ? [
        ...(tipe !== 'file' && canWrite
          ? [
              {
                label: 'Ganti Tautan',
                icon: Link2,
                onClick: () => {
                  setLinkInput(doc.urlBerkas ?? '');
                  setLinkError(null);
                  setLinkModalOpen(true);
                },
              },
            ]
          : []),
        ...(tipe !== 'file'
          ? [
              {
                label: 'Editor Lokal',
                icon: Pencil,
                onClick: () => setUseLocalMode(true),
              },
            ]
          : []),
        ...(canWrite
          ? [
              {
                label: 'Ubah Metadata',
                icon: Pencil,
                onClick: () =>
                  navigate(`/admin/dokumen/ubah/${doc.id}`, {
                    state: {
                      backTo: `/admin/dokumen/${doc.id}`,
                      backLabel: 'Kembali ke Ruang Kerja Dokumen',
                    },
                  }),
              },
              {
                label: 'Hapus',
                icon: Trash2,
                variant: 'danger' as const,
                onClick: () => setDeleteOpen(true),
              },
            ]
          : []),
      ]
    : [];

  return (
    <AdminLayout
      user={user}
      onBack={handleBackToDrive}
      backLabel={backToFolder ? `Kembali ke ${backToFolder}` : 'Kembali ke G-Drive'}
      title={doc?.judul ?? 'Ruang Kerja Dokumen'}
      subtitle={
        doc
          ? `${doc.kategoriRak} · ${getDokumenTipeLabel(doc.tipe)}`
          : undefined
      }
      hideHeader={isEmbedFullView}
      hideSidebar={isEmbedFullView && sidebarHidden}
      flushContent
      actions={
        doc ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            {doc.urlBerkas && (
              <a
                href={doc.urlBerkas}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka di tab baru"
                title="Tab Baru"
                className={buttonVariants({
                  variant: 'outline',
                  size: 'sm',
                  className: 'h-9 w-9 p-0 sm:w-auto sm:px-3',
                })}
              >
                <ExternalLink className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Tab Baru</span>
              </a>
            )}
            {canWrite && (
              <>
                <Link
                  to={`/admin/dokumen/ubah/${doc.id}`}
                  state={{
                    backTo: `/admin/dokumen/${doc.id}`,
                    backLabel: 'Kembali ke Ruang Kerja Dokumen',
                  }}
                  aria-label="Ubah dokumen"
                  title="Ubah"
                  className={buttonVariants({
                    variant: 'outline',
                    size: 'sm',
                    className: 'h-9 w-9 p-0 sm:w-auto sm:px-3',
                  })}
                >
                  <Pencil className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Ubah</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  aria-label="Hapus dokumen"
                  title="Hapus dokumen"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border-kuat)] bg-transparent p-0 text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-error)] hover:bg-[var(--warna-error-bg)] hover:text-[var(--warna-error)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <BrandLazyLoader mode="block" size="md" label="Memuat ruang kerja dokumen..." />
        </div>
      ) : !doc ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <Card className="max-w-md space-y-4 p-8 text-center">
            <p className="text-sm text-[var(--warna-teks-sekunder)]">
              Dokumen tidak ditemukan atau sudah dihapus.
            </p>
            <Link
              to="/admin/dokumen"
              className={buttonVariants({ variant: 'outline' })}
            >
              Kembali ke G-Drive
            </Link>
          </Card>
        </div>
      ) : showingEmbed && safeEmbedUrl ? (() => {
        const isSpreadsheetPreview = doc
          ? isSpreadsheetDocument(doc)
          : isSheet;
        const isDriveFilePreview =
          embedMode === 'preview' && isGoogleDriveFilePreviewUrl(safeEmbedUrl);
        const previewSurface = getPreviewSurfaceClasses(isSpreadsheetPreview, {
          isDriveFilePreview,
        });
        return (
        <div
          data-testid="gdrive-preview-fullview"
          data-mode={embedMode}
          data-layout={previewSurface.layoutMode}
          className={previewSurface.containerClass}
        >
          <DokumenPreviewZoomStage
            zoom={zoomController.zoom}
            pan={zoomController.pan}
            onZoomChange={zoomController.setZoom}
            onPanChange={zoomController.setPan}
            onZoomReset={zoomController.resetZoom}
            viewportRef={zoomController.viewportRef}
          >
            <div
              data-testid="gdrive-preview-paper"
              className={previewSurface.frameClass}
            >
              <iframe
                key={`${doc.id}-${embedMode}`}
                src={safeEmbedUrl}
                title={doc.judul}
                data-testid="google-workspace-iframe"
                className="h-full min-h-0 w-full flex-1 border-0 bg-transparent"
                allow="clipboard-read; clipboard-write; fullscreen"
              />
              {isDriveFilePreview && <GoogleDrivePopoutShield />}
            </div>
          </DokumenPreviewZoomStage>
          <DokumenPreviewFab
            doc={doc}
            activeFolder={backToFolder}
            backLabel={backToFolder ? `Kembali ke ${backToFolder}` : 'Kembali'}
            interactionMode={embedMode}
            onModeChange={setEmbedMode}
            sidebarHidden={sidebarHidden}
            onToggleSidebar={() => setSidebarHidden((prev) => !prev)}
            showWorkspaceLink={false}
            zoom={zoomController.zoom}
            onZoomIn={zoomController.zoomIn}
            onZoomOut={zoomController.zoomOut}
            onZoomReset={zoomController.resetZoom}
            extraItems={embedFabExtraItems}
            onBack={handleBackToDrive}
          />
        </div>
        );
      })() : isSheet ? (
        <LocalSheetEditor
          title={doc.judul}
          rows={sheetRows}
          onChange={(next) => {
            setSheetRows(next);
            setIsDirty(true);
          }}
          onSave={handleSaveLocalContent}
          onConnectGoogle={() => {
            setLinkInput(doc.urlBerkas ?? '');
            setLinkError(null);
            setLinkModalOpen(true);
          }}
          isSaving={isSaving}
          isDirty={isDirty}
          canWrite={canWrite}
          lastSavedLabel={lastSavedLabel}
        />
      ) : tipe === 'docs' ? (
        <LocalDocsEditor
          value={docsContent}
          onChange={(next) => {
            setDocsContent(next);
            setIsDirty(true);
          }}
          onSave={handleSaveLocalContent}
          onConnectGoogle={() => {
            setLinkInput(doc.urlBerkas ?? '');
            setLinkError(null);
            setLinkModalOpen(true);
          }}
          isSaving={isSaving}
          isDirty={isDirty}
          canWrite={canWrite}
          lastSavedLabel={lastSavedLabel}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6">
          <Card className="max-w-md space-y-4 p-8 text-center">
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              {doc.judul}
            </h2>
            <p className="text-xs text-[var(--warna-teks-muted)]">
              {doc.namaFile ?? 'Berkas terlampir'} · {doc.kategoriRak}
            </p>
            <div className="flex justify-center gap-3">
              <Link
                to="/admin/dokumen"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Kembali ke G-Drive
              </Link>
              {doc.urlBerkas && (
                <a
                  href={doc.urlBerkas}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: 'primary', size: 'sm' })}
                >
                  Buka Berkas
                </a>
              )}
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={`Tautkan Google ${isSheet ? 'Sheets' : 'Docs'}`}
        description={`Tempelkan URL Google ${isSheet ? 'Sheets' : 'Docs'} agar ditampilkan langsung di dalam ruang kerja ini.`}
        size="md"
      >
        <form onSubmit={handleSaveGoogleLink} className="space-y-4">
          {linkError && (
            <Alert variant="error" onDismiss={() => setLinkError(null)}>
              {linkError}
            </Alert>
          )}
          <Input
            label={`URL Google ${isSheet ? 'Sheets' : 'Docs'}`}
            type="url"
            required
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder={
              isSheet
                ? 'https://docs.google.com/spreadsheets/d/...'
                : 'https://docs.google.com/document/d/...'
            }
          />
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            Hanya tautan resmi <code>https://docs.google.com/</code> yang diizinkan.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLinkModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              Simpan Tautan
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Konfirmasi Hapus Dokumen"
        description={
          doc
            ? `Apakah Anda yakin ingin menghapus "${doc.judul}" dari G-Drive?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isSaving}
          onClick={handleConfirmDelete}
        >
          Ya, Hapus
        </Button>
      </Modal>
    </AdminLayout>
  );
}
