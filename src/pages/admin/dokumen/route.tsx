import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Button,
  Card,
  LazyLoaderContainer,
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
  DEFAULT_GDRIVE_VIEW_PREFS,
  getDocumentCardTheme,
  getDocumentDisplayName,
  groupDocsByFolder,
  readGdriveViewPrefs,
  saveGdriveViewPrefs,
  type DokumenInteractionMode,
  type GdriveViewPrefs,
} from '@/lib/utilitas/dokumen-view';
import {
  buildGoogleThumbnailUrl,
  validateGoogleAppsScriptUrl,
} from '@/lib/utilitas/google-workspace';
import { sanitizeDocumentUrl } from '@/lib/validasi/safe-url';
import { listDokumenFilingForAdmin } from '@/services/blueprint-portal-store';
import {
  deleteLocalFilingDoc,
  getLocalFilingBinaryRecord,
  loadOrSeedFilingDocs,
  saveLocalFilingDoc,
  sortDocsLatestFirst,
} from '@/services/local-portal-db';
import type { DokumenFilingRecord, DokumenFilingTipe } from '@/types/blueprint';
import { DokumenFilename } from './components/dokumen-filename';
import { DokumenPreviewFullView } from './components/dokumen-preview-modal';
import { DokumenTambahMenu } from './components/dokumen-tambah-menu';
import { DokumenThumbnail } from './components/dokumen-thumbnail';
import { DokumenViewMenu } from './components/dokumen-view-menu';
import { clearPendingGdriveFiles } from './lib/pending-upload-files';
import { useGdriveRakOptions } from './lib/use-gdrive-rak-options';

export function meta() {
  return adminNoIndexMeta('G-Drive — Berkas & Dokumen Internal');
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

interface RemoteDriveFileItem {
  fileId: string;
  name: string;
  mimeType: string | null;
  kind: DokumenFilingTipe;
  category: string;
  sizeBytes: number | null;
  url: string | null;
  embedUrl: string | null;
  thumbnailUrl?: string | null;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export default function AdminDokumenFilingPage({
  loaderData,
}: Route.ComponentProps) {
  const {
    user,
    items: initialSeed,
    canWrite,
    appsScriptConfigured,
  } = loaderData;
  const location = useLocation();
  const navigate = useNavigate();
  const { pushFeedback } = useToast();

  const [items, setItems] = useState<DokumenFilingRecord[]>(() =>
    sortDocsLatestFirst(initialSeed),
  );
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [viewPrefs, setViewPrefs] = useState<GdriveViewPrefs>(
    DEFAULT_GDRIVE_VIEW_PREFS,
  );
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [filterRak, setFilterRak] = useState('semua');
  const [searchText, setSearchText] = useState('');
  const [previewTarget, setPreviewTarget] =
    useState<DokumenFilingRecord | null>(null);
  const [previewMode, setPreviewMode] =
    useState<DokumenInteractionMode>('preview');
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<DokumenFilingRecord | null>(null);

  const isSalesRole = user.role === 'sales';
  const [folderScope, setFolderScope] = useState<'management' | 'sales'>(() =>
    isSalesRole ? 'sales' : 'management',
  );
  const effectiveFolderScope: 'management' | 'sales' = isSalesRole
    ? 'sales'
    : folderScope;

  const { rakOptions, rememberRak } = useGdriveRakOptions({
    appsScriptConfigured,
    folderScope: effectiveFolderScope,
    seedDocs: initialSeed,
    liveDocs: items,
  });

  useEffect(() => {
    setViewPrefs(readGdriveViewPrefs());
    clearPendingGdriveFiles();
  }, []);

  useEffect(() => {
    const state = location.state as {
      feedback?: RichFeedbackPayload;
      restoreFolder?: string | null;
    } | null;
    if (state?.restoreFolder) {
      setViewPrefs((prev) => {
        const next: GdriveViewPrefs = { ...prev, mode: 'folder' };
        saveGdriveViewPrefs(next);
        return next;
      });
      setActiveFolder(state.restoreFolder);
    }
    if (state?.feedback) {
      pushFeedback(state.feedback);
    }
    if (state?.feedback || state?.restoreFolder) {
      if (window.history.state) {
        window.history.replaceState(
          { ...window.history.state, usr: null },
          '',
        );
      }
    }
  }, [location.state, pushFeedback]);

  const handleChangeViewPrefs = useCallback((next: GdriveViewPrefs) => {
    setViewPrefs(next);
    saveGdriveViewPrefs(next);
    if (next.mode === 'semua') {
      setActiveFolder(null);
    }
  }, []);

  const syncRemoteGoogleDrive = useCallback(
    async (currentDocs: DokumenFilingRecord[]) => {
      try {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'list',
            folderScope: effectiveFolderScope,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          pesan?: string;
          files?: RemoteDriveFileItem[];
        } | null;

        if (!res.ok || !data?.ok || !Array.isArray(data.files)) {
          if (res.status >= 400) {
            const msg =
              data?.message ||
              data?.pesan ||
              `Gagal memuat berkas Google Drive (HTTP ${res.status}).`;
            pushFeedback({ ok: false, message: msg });
          }
          return;
        }

        const nextList = [...currentDocs];
        let changed = false;

        if (canWrite) {
          for (const ghost of currentDocs) {
            if (!ghost.googleFileId && ghost.sumber === 'lokal') {
              try {
                await deleteLocalFilingDoc(ghost);
                const idx = nextList.findIndex((x) => x.id === ghost.id);
                if (idx >= 0) nextList.splice(idx, 1);
                changed = true;
              } catch {
                // Abaikan jika gagal membersihkan ghost lokal lama
              }
            }
          }
        }

        const byDriveId = new Map<string, number>();
        nextList.forEach((d, idx) => {
          if (d.googleFileId) byDriveId.set(d.googleFileId, idx);
        });

        for (const remote of data.files) {
          if (!remote.fileId) continue;
          const resolvedThumb =
            remote.thumbnailUrl || buildGoogleThumbnailUrl(remote.fileId, 600);
          const existingIdx = byDriveId.get(remote.fileId);

          if (existingIdx !== undefined) {
            const existing = nextList[existingIdx];
            if (existing && !existing.thumbnailUrl && resolvedThumb) {
              nextList[existingIdx] = {
                ...existing,
                thumbnailUrl: resolvedThumb,
              };
              changed = true;
            }
            continue;
          }

          const nowIso = new Date().toISOString();
          const newDoc: DokumenFilingRecord = {
            id: `doc_${remote.fileId.slice(0, 24)}`,
            judul: remote.name || 'Dokumen Google Drive',
            kategoriRak: remote.category || 'Umum',
            nomorDokumen: '-',
            tanggalDokumen: (remote.createdAtIso || nowIso).slice(0, 10),
            divisi: 'korporat',
            ringkasan: '',
            statusFiling: 'aktif',
            mediaId: null,
            namaFile: remote.kind === 'file' ? remote.name : null,
            ukuranByte: remote.sizeBytes ?? null,
            mimeType: remote.mimeType ?? null,
            urlBerkas: remote.url,
            tipe: remote.kind,
            googleFileId: remote.fileId,
            googleEmbedUrl: remote.embedUrl,
            thumbnailUrl: resolvedThumb || null,
            sumber: 'google_apps_script',
            diarsipOlehNama: user.nama,
            createdAtIso: remote.createdAtIso || nowIso,
            updatedAtIso: remote.updatedAtIso || remote.createdAtIso || nowIso,
          };
          if (canWrite) {
            try {
              await saveLocalFilingDoc(newDoc);
              await rememberRak(newDoc.kategoriRak);
            } catch {
              // Tetap tampilkan di daftar sementara meski D1 upsert ditolak
            }
          }
          byDriveId.set(remote.fileId, nextList.length);
          nextList.push(newDoc);
          changed = true;
        }

        if (changed) {
          setItems(sortDocsLatestFirst(nextList));
        }
      } catch {
        // Kegagalan jaringan diam saat auto-load awal agar daftar cache D1 tetap tampil
      }
    },
    [canWrite, effectiveFolderScope, pushFeedback, rememberRak, user.nama],
  );

  const syncRemoteGoogleDriveRef = useRef(syncRemoteGoogleDrive);
  useEffect(() => {
    syncRemoteGoogleDriveRef.current = syncRemoteGoogleDrive;
  }, [syncRemoteGoogleDrive]);

  useEffect(() => {
    let active = true;
    loadOrSeedFilingDocs()
      .then(async (loaded) => {
        if (!active) return;
        setItems(loaded);
        setIsLoadingDocs(false);
        await syncRemoteGoogleDriveRef.current(loaded);
      })
      .catch((err) => {
        if (!active) return;
        setIsLoadingDocs(false);
        pushFeedback({
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Gagal memuat arsip dokumen dari SQL D1.',
        });
      });
    return () => {
      active = false;
    };
  }, [effectiveFolderScope, pushFeedback]);

  useSqlRealtimeSubscription(['dokumen_gdrive'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('dokumen_gdrive');
    if (snap) {
      setItems(sortDocsLatestFirst(snap));
    }
  });

  const handleOpenFile = useCallback(
    (doc: DokumenFilingRecord, mode: DokumenInteractionMode = 'preview') => {
      const tipe = doc.tipe ?? 'file';
      const isWorkspace = tipe === 'docs' || tipe === 'sheets';
      if (isWorkspace && !doc.googleFileId && !doc.googleEmbedUrl) {
        navigate(`/admin/dokumen/${doc.id}`, {
          state: activeFolder ? { backToFolder: activeFolder } : undefined,
        });
        return;
      }
      setPreviewMode(mode);
      setSidebarHidden(false);
      setPreviewTarget(doc);
    },
    [activeFolder, navigate],
  );

  async function handleDownloadFile(doc: DokumenFilingRecord) {
    if (doc.mediaId) {
      const bin = await getLocalFilingBinaryRecord(doc.mediaId);
      if (bin) {
        const blob = new Blob([bin.buffer], { type: bin.mimeType });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = bin.fileName || doc.namaFile || 'berkas';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
    }
    const safeUrl = sanitizeDocumentUrl(doc.urlBerkas);
    if (safeUrl) {
      const anchor = document.createElement('a');
      anchor.href = safeUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return;
    }
    pushFeedback({
      ok: false,
      fileName: doc.namaFile ?? doc.judul,
      mimeType: doc.mimeType ?? undefined,
      message: `Tautan berkas Google Drive untuk "${doc.judul}" tidak tersedia.`,
    });
  }

  async function handleConfirmDelete() {
    if (!canWrite || !deleteTarget || isSaving) return;
    setIsSaving(true);

    if (deleteTarget.googleFileId) {
      try {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete',
            fileId: deleteTarget.googleFileId,
            folderScope: effectiveFolderScope,
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          pesan?: string;
        } | null;
        if (!res.ok || !payload?.ok) {
          const msg =
            payload?.message ||
            payload?.pesan ||
            'Gagal menghapus berkas di Google Drive asli.';
          setDeleteTarget(null);
          pushFeedback({
            ok: false,
            mediaKind: 'delete',
            fileName: deleteTarget.namaFile ?? deleteTarget.judul,
            mimeType: deleteTarget.mimeType ?? undefined,
            message: msg,
          });
          setIsSaving(false);
          return;
        }
      } catch {
        setDeleteTarget(null);
        pushFeedback({
          ok: false,
          mediaKind: 'delete',
          fileName: deleteTarget.namaFile ?? deleteTarget.judul,
          mimeType: deleteTarget.mimeType ?? undefined,
          message: 'Koneksi ke Google Apps Script gagal saat menghapus berkas.',
        });
        setIsSaving(false);
        return;
      }
    }

    try {
      await deleteLocalFilingDoc(deleteTarget);
      const removedTitle = deleteTarget.judul;
      const removedFileName = deleteTarget.namaFile ?? deleteTarget.judul;
      const removedMime = deleteTarget.mimeType ?? undefined;
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      if (previewTarget?.id === deleteTarget.id) {
        setPreviewTarget(null);
        setSidebarHidden(false);
      }
      setDeleteTarget(null);
      pushFeedback({
        ok: true,
        title: 'Berkas Dihapus',
        mediaKind: 'delete',
        fileName: removedFileName,
        mimeType: removedMime,
        message: `"${removedTitle}" dihapus dari Google Drive & SQL D1.`,
      });
    } catch (err) {
      setDeleteTarget(null);
      pushFeedback({
        ok: false,
        mediaKind: 'delete',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghapus metadata dokumen dari SQL D1.',
      });
    } finally {
      setIsSaving(false);
    }
  }

  const trimmedQuery = searchText.trim().toLowerCase();
  const isFolderRootView =
    viewPrefs.mode === 'folder' && activeFolder === null && !trimmedQuery;

  const folders = useMemo(
    () =>
      groupDocsByFolder(
        items,
        rakOptions.map((o) => o.value),
      ),
    [items, rakOptions],
  );

  const visibleDocs = useMemo(() => {
    return items.filter((doc) => {
      if (viewPrefs.mode === 'folder' && activeFolder !== null) {
        const docFolder = (doc.kategoriRak ?? '').trim() || 'Umum';
        if (docFolder !== activeFolder) return false;
      } else if (filterRak !== 'semua' && doc.kategoriRak !== filterRak) {
        return false;
      }

      if (trimmedQuery) {
        return (
          doc.judul.toLowerCase().includes(trimmedQuery) ||
          doc.kategoriRak.toLowerCase().includes(trimmedQuery) ||
          (doc.namaFile ?? '').toLowerCase().includes(trimmedQuery)
        );
      }
      return true;
    });
  }, [activeFolder, filterRak, items, trimmedQuery, viewPrefs.mode]);

  const isPreviewOpen = Boolean(previewTarget);
  const insideFolder = viewPrefs.mode === 'folder' && activeFolder !== null;
  const headerTitle = previewTarget
    ? getDocumentDisplayName(previewTarget)
    : insideFolder
      ? activeFolder
      : 'G-Drive';
  const headerSubtitle = previewTarget
    ? (previewTarget.kategoriRak ?? '').trim() || 'Umum'
    : insideFolder
      ? `${visibleDocs.length} berkas`
      : 'Docs, Sheets & arsip';
  const headerOnBack = previewTarget
    ? () => {
        setPreviewTarget(null);
        setPreviewMode('preview');
        setSidebarHidden(false);
      }
    : insideFolder
      ? () => setActiveFolder(null)
      : undefined;
  const headerBackLabel = previewTarget
    ? insideFolder
      ? `Kembali ke ${activeFolder}`
      : 'Kembali ke G-Drive'
    : insideFolder
      ? 'Kembali ke Daftar Folder'
      : undefined;

  function buildDocActionItems(doc: DokumenFilingRecord) {
    const tipe = doc.tipe ?? 'file';
    const isWorkspace = tipe === 'docs' || tipe === 'sheets';
    const Icon =
      tipe === 'sheets'
        ? FileSpreadsheet
        : tipe === 'docs'
          ? FileText
          : Pencil;

    return [
      {
        label: 'Pratinjau (Lihat)',
        icon: Eye,
        onClick: () => handleOpenFile(doc, 'preview'),
      },
      ...(isWorkspace
        ? [
            {
              label: tipe === 'sheets' ? 'Edit Spreadsheet' : 'Edit Docs',
              onClick: () => handleOpenFile(doc, 'edit'),
              icon: Icon,
            },
          ]
        : doc.mediaId || doc.urlBerkas
          ? [
              {
                label: 'Unduh',
                icon: Download,
                onClick: () => handleDownloadFile(doc),
              },
            ]
          : []),
      {
        label: 'Ubah Info',
        href: `/admin/dokumen/ubah/${doc.id}`,
        icon: Pencil,
      },
      {
        label: 'Hapus',
        icon: Trash2,
        variant: 'danger' as const,
        onClick: () => setDeleteTarget(doc),
      },
    ];
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'G-Drive' },
      ]}
      title={headerTitle}
      subtitle={headerSubtitle}
      onBack={headerOnBack}
      backLabel={headerBackLabel}
      hideHeader={isPreviewOpen}
      hideSidebar={isPreviewOpen && sidebarHidden}
      flushContent={isPreviewOpen}
      headerBeforeSearch={
        isPreviewOpen ? undefined : (
          <div className="flex items-center gap-2">
            {!isSalesRole && (
              <div
                role="group"
                aria-label="Pilih ruang folder Google Drive"
                className="inline-flex shrink-0 items-center rounded-md border border-white/30 bg-black/15 p-0.5 text-[11px] font-medium"
              >
                <button
                  type="button"
                  data-testid="gdrive-scope-management"
                  aria-pressed={effectiveFolderScope === 'management'}
                  onClick={() => {
                    setFolderScope('management');
                    setActiveFolder(null);
                  }}
                  className={`cursor-pointer rounded px-2.5 py-1 transition-colors ${
                    effectiveFolderScope === 'management'
                      ? 'bg-white font-semibold text-[#b91c1c] shadow-sm'
                      : 'text-white/90 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  Management
                </button>
                <button
                  type="button"
                  data-testid="gdrive-scope-sales"
                  aria-pressed={effectiveFolderScope === 'sales'}
                  onClick={() => {
                    setFolderScope('sales');
                    setActiveFolder(null);
                  }}
                  className={`cursor-pointer rounded px-2.5 py-1 transition-colors ${
                    effectiveFolderScope === 'sales'
                      ? 'bg-white font-semibold text-[#b91c1c] shadow-sm'
                      : 'text-white/90 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  Sales
                </button>
              </div>
            )}
            <DokumenViewMenu prefs={viewPrefs} onChange={handleChangeViewPrefs} />
          </div>
        )
      }
      headerSearch={
        isPreviewOpen
          ? undefined
          : {
              value: searchText,
              onChange: setSearchText,
              placeholder: 'Cari nama file atau folder...',
              filters: insideFolder
                ? undefined
                : [
                    {
                      id: 'dokumen-rak',
                      label: 'Filter Rak / Folder',
                      value: filterRak,
                      defaultValue: 'semua',
                      onChange: setFilterRak,
                      options: [
                        { value: 'semua', label: 'Semua Rak Dokumen' },
                        ...rakOptions,
                      ],
                    },
                  ],
            }
      }
      actions={
        !isPreviewOpen && canWrite ? (
          <DokumenTambahMenu folderScope={effectiveFolderScope} />
        ) : undefined
      }
    >
      {previewTarget ? (
        <DokumenPreviewFullView
          doc={previewTarget}
          interactionMode={previewMode}
          onModeChange={setPreviewMode}
          sidebarHidden={sidebarHidden}
          onToggleSidebar={() => setSidebarHidden((prev) => !prev)}
          activeFolder={activeFolder}
          backLabel={
            insideFolder && activeFolder
              ? `Kembali ke ${activeFolder}`
              : 'Kembali'
          }
          onClose={() => {
            setPreviewTarget(null);
            setPreviewMode('preview');
            setSidebarHidden(false);
          }}
          onDownload={handleDownloadFile}
        />
      ) : (
      <LazyLoaderContainer
        loading={isLoadingDocs || isSaving}
        label={isSaving ? 'Memperbarui arsip...' : 'Memuat arsip G-Drive...'}
        minHeightClassName="min-h-[160px]"
      >
        {isFolderRootView ? (
          folders.length === 0 ? (
            <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
              Belum ada folder di G-Drive. Klik tombol Tambah untuk mulai mengunggah berkas.
            </Card>
          ) : viewPrefs.layout === 'grid' ? (
            <div
              data-testid="gdrive-folder-grid"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"
            >
              {folders.map((folder) => (
                <button
                  key={folder.name}
                  type="button"
                  data-testid={`gdrive-folder-card-${folder.name}`}
                  onClick={() => setActiveFolder(folder.name)}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-left transition-colors hover:border-[var(--warna-aksen-emas)] cursor-pointer"
                >
                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 bg-[var(--warna-permukaan-sekunder)]">
                    <Folder
                      className="h-10 w-10 text-[var(--warna-aksen-emas)] transition-transform duration-150 group-hover:scale-105"
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-medium text-[var(--warna-teks-muted)] tabular-nums">
                      {folder.count} berkas
                    </span>
                  </div>
                  <div className="flex min-w-0 items-center px-3 py-2.5">
                    <span
                      title={folder.name}
                      className="truncate text-xs font-semibold text-[var(--warna-teks-utama)]"
                    >
                      {folder.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div data-testid="gdrive-folder-list" className="space-y-2">
              {folders.map((folder) => (
                <button
                  key={folder.name}
                  type="button"
                  data-testid={`gdrive-folder-row-${folder.name}`}
                  onClick={() => setActiveFolder(folder.name)}
                  className="flex w-full min-w-0 items-center justify-between gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 py-2.5 text-left transition-colors hover:border-[var(--warna-aksen-emas)] cursor-pointer"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]">
                      <Folder
                        className="h-5 w-5 text-[var(--warna-aksen-emas)]"
                        aria-hidden="true"
                      />
                    </span>
                    <span
                      title={folder.name}
                      className="truncate text-sm font-semibold text-[var(--warna-teks-utama)]"
                    >
                      {folder.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-[var(--warna-teks-muted)] tabular-nums">
                    {folder.count} berkas
                  </span>
                </button>
              ))}
            </div>
          )
        ) : visibleDocs.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            {insideFolder
              ? 'Belum ada berkas di folder ini. Klik tombol Tambah untuk mengunggah file, membuat Spreadsheet, atau membuat Docs.'
              : 'Belum ada berkas di G-Drive. Klik tombol Tambah untuk mengunggah file, membuat Spreadsheet, atau membuat Docs.'}
          </Card>
        ) : viewPrefs.layout === 'grid' ? (
          <div
            data-testid="gdrive-file-grid"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"
          >
            {visibleDocs.map((doc) => {
              const displayName = getDocumentDisplayName(doc);
              const theme = getDocumentCardTheme(doc);
              return (
                <article
                  key={doc.id}
                  data-testid="gdrive-file-card"
                  data-file-category={theme.category}
                  className={`group relative flex min-w-0 flex-col overflow-hidden rounded-lg border transition-colors ${theme.cardClass}`}
                >
                  {canWrite && (
                    <div
                      data-testid="gdrive-card-menu-slot"
                      className={`absolute top-1.5 right-1.5 z-10 rounded-md border ${theme.menuSlotClass}`}
                    >
                      <ActionMenu
                        ariaLabel={`Aksi untuk ${displayName}`}
                        items={buildDocActionItems(doc)}
                        className={theme.menuButtonClass}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenFile(doc, 'preview')}
                    aria-label={`Pratinjau ${displayName}`}
                    className="block w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-aksen-emas)] cursor-pointer"
                  >
                    <DokumenThumbnail doc={doc} variant="grid" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenFile(doc, 'preview')}
                    className="flex w-full min-w-0 items-center px-2.5 py-2 text-left focus-visible:outline-none cursor-pointer"
                  >
                    <DokumenFilename
                      name={displayName}
                      className={`text-xs font-semibold ${theme.textClass}`}
                    />
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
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
                    onClick={() => handleOpenFile(doc, 'preview')}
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
        )}
      </LazyLoaderContainer>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus Berkas"
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus "${deleteTarget.judul}" dari G-Drive?`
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
