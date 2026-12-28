import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { UploadQueueCardHeader } from './upload-queue-card-header';
import { WorkspaceCreateForm } from './workspace-create-form';
import { useNavigate, useSearchParams } from 'react-router';
import {
  CheckCircle2,
  File as FileIcon,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Badge,
  BrandLazyLoader,
  Button,
  Card,
  Input,
  LazyLoaderContainer,
  Select,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import { logDiagError } from '@/lib/utilitas/dev-logger';
import {
  compressImageToOptimalWebp,
  isCompressibleImageMime,
  readUploadOptimizationPrefs,
  shouldCompressForScope,
} from '@/lib/utilitas/image-compression';
import { normalizeUploadMimeType } from '@/lib/utilitas/upload-mime';
import {
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  ensureRakOptionIncluded,
  MIN_RAK_FOLDER_LENGTH,
  sanitizeRakFolderName,
} from '@/lib/utilitas/dokumen-rak';
import {
  createDefaultSheetData,
  validateGoogleAppsScriptUrl,
  validateGoogleWorkspaceEmbedUrl,
} from '@/lib/utilitas/google-workspace';
import { saveLocalFilingDoc } from '@/services/local-portal-db';
import type {
  DokumenFilingKategori,
  DokumenFilingRecord,
} from '@/types/blueprint';
import {
  clearPendingGdriveFiles,
  formatUploadSize,
  GDRIVE_FILE_ACCEPT,
  getPendingGdriveFiles,
  MAX_GDRIVE_BULK_FILES,
  setPendingGdriveFiles,
  stripFileExtension,
  validateGdriveUploadFile,
} from '../lib/pending-upload-files';
import { useGdriveRakOptions } from '../lib/use-gdrive-rak-options';

export function meta({ location }: Route.MetaArgs) {
  const tipe = new URLSearchParams(location.search).get('tipe');
  if (tipe === 'sheets') return adminNoIndexMeta('Buat Spreadsheet — G-Drive');
  if (tipe === 'docs') return adminNoIndexMeta('Buat Dokumen Docs — G-Drive');
  return adminNoIndexMeta('Upload File — G-Drive');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'filing:write');
  const health = getCloudflareWorkerUrl()
    ? await fetchWorkerHealthStatus()
    : null;
  const appsScriptConfigured = health
    ? health.gdriveSiap
    : Boolean(validateGoogleAppsScriptUrl(process.env.GOOGLE_APPS_SCRIPT_URL));
  return { user: session.user, appsScriptConfigured };
}

import {
  arrayBufferToBase64,
  createQueueKey,
  filesToQueueItems,
  type UploadQueueItem,
  type UploadQueueStatus,
} from './upload-queue-helpers';
export default function AdminDokumenTambahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, appsScriptConfigured } = loaderData;
  const [searchParams] = useSearchParams();
  const tipeParam = searchParams.get('tipe');
  const scopeParam = (searchParams.get('scope') ?? '').trim().toLowerCase();
  const folderScope: 'management' | 'sales' =
    user.role === 'sales'
      ? 'sales'
      : scopeParam === 'sales'
        ? 'sales'
        : 'management';
  const workspaceKind =
    tipeParam === 'sheets' || tipeParam === 'docs' ? tipeParam : null;

  if (workspaceKind) {
    return (
      <WorkspaceCreateForm
        kind={workspaceKind}
        user={user}
        appsScriptConfigured={appsScriptConfigured}
        folderScope={folderScope}
      />
    );
  }

  return (
    <FileUploadForm
      user={user}
      appsScriptConfigured={appsScriptConfigured}
      folderScope={folderScope}
    />
  );
}

function FileUploadForm({
  user,
  appsScriptConfigured,
  folderScope,
}: {
  user: Route.ComponentProps['loaderData']['user'];
  appsScriptConfigured: boolean;
  folderScope: 'management' | 'sales';
}) {
  const navigate = useNavigate();
  const addFileInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const {
    rakOptions,
    defaultRak,
    isSyncing: isSyncingRaks,
    remoteSynced,
    rememberRak,
  } = useGdriveRakOptions({ appsScriptConfigured, folderScope });
  const bulkRakTouchedRef = useRef(false);
  const itemRakTouchedRef = useRef<Set<string>>(new Set());

  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [bulkRak, setBulkRak] = useState<DokumenFilingKategori>(defaultRak);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string | null>(null);

  useEffect(() => {
    const incoming = getPendingGdriveFiles();
    if (incoming.length > 0) {
      setQueue(filesToQueueItems(incoming, defaultRak));
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!bulkRakTouchedRef.current) {
      setBulkRak(defaultRak);
    }
    setQueue((prev) =>
      prev.map((item) =>
        item.status === 'done' || itemRakTouchedRef.current.has(item.key)
          ? item
          : { ...item, kategoriRak: defaultRak },
      ),
    );
  }, [defaultRak]);

  const isBulkMode = queue.length > 1;
  const hasFiles = queue.length > 0;
  const pendingCount = queue.filter((item) => item.status !== 'done').length;

  function syncPendingFiles(nextQueue: UploadQueueItem[]) {
    setPendingGdriveFiles(nextQueue.map((item) => item.file));
  }

  function handleAddFiles(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;

    const remainingSlots = Math.max(0, MAX_GDRIVE_BULK_FILES - queue.length);
    if (remainingSlots === 0) {
      setErrorMsg(`Maksimal ${MAX_GDRIVE_BULK_FILES} file dalam satu unggahan.`);
      return;
    }

    const accepted = picked.slice(0, remainingSlots);
    if (picked.length > remainingSlots) {
      setErrorMsg(
        `Hanya ${remainingSlots} file tambahan yang dimasukkan (batas ${MAX_GDRIVE_BULK_FILES} file per unggahan).`,
      );
    } else {
      setErrorMsg(null);
    }

    const defaultRak = queue[0]?.kategoriRak ?? bulkRak;
    const next = [...queue, ...filesToQueueItems(accepted, defaultRak)];
    setQueue(next);
    syncPendingFiles(next);
  }

  function handleReplaceSingleFile(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;

    const next = filesToQueueItems(
      picked.slice(0, MAX_GDRIVE_BULK_FILES),
      queue[0]?.kategoriRak ?? bulkRak,
    );
    setQueue(next);
    syncPendingFiles(next);
    setErrorMsg(null);
  }

  function handleUpdateItem(
    key: string,
    patch: Partial<Pick<UploadQueueItem, 'judul' | 'kategoriRak'>>,
  ) {
    if (patch.kategoriRak !== undefined) {
      itemRakTouchedRef.current.add(key);
    }
    setQueue((prev) =>
      prev.map((item) =>
        item.key === key
          ? {
              ...item,
              ...patch,
              error: item.status === 'error' && validateGdriveUploadFile(item.file).ok
                ? undefined
                : item.error,
              status:
                item.status === 'error' && validateGdriveUploadFile(item.file).ok
                  ? 'idle'
                  : item.status,
            }
          : item,
      ),
    );
  }

  function handleRemoveItem(key: string) {
    itemRakTouchedRef.current.delete(key);
    setQueue((prev) => {
      const next = prev.filter((item) => item.key !== key);
      syncPendingFiles(next);
      return next;
    });
  }

  function handleApplyRakToAll() {
    const cleanBulkRak = sanitizeRakFolderName(bulkRak) || defaultRak || 'Umum';
    setBulkRak(cleanBulkRak);
    setQueue((prev) =>
      prev.map((item) => {
        if (item.status === 'done') return item;
        itemRakTouchedRef.current.add(item.key);
        return { ...item, kategoriRak: cleanBulkRak };
      }),
    );
  }

  async function uploadSingleItem(
    item: UploadQueueItem,
  ): Promise<{ ok: true; sumber: 'google_apps_script' } | { ok: false; message: string }> {
    const cleanJudul = item.judul.trim();
    if (cleanJudul.length < 3) {
      return {
        ok: false,
        message: 'Nama / judul dokumen wajib diisi minimal 3 karakter.',
      };
    }

    const cleanRak =
      sanitizeRakFolderName(item.kategoriRak) || defaultRak || 'Umum';
    if (cleanRak.length < MIN_RAK_FOLDER_LENGTH) {
      return {
        ok: false,
        message: `Nama rak / folder minimal ${MIN_RAK_FOLDER_LENGTH} karakter.`,
      };
    }

    const fileCheck = validateGdriveUploadFile(item.file);
    if (!fileCheck.ok) {
      return { ok: false, message: fileCheck.message };
    }

    const originalMime = normalizeUploadMimeType(item.file.type, item.file.name);
    let fileToUpload: File = item.file;
    if (isCompressibleImageMime(originalMime)) {
      const uploadPrefs = readUploadOptimizationPrefs();
      if (shouldCompressForScope(uploadPrefs, 'gdriveImage')) {
        const compressed = await compressImageToOptimalWebp(item.file, {
          enabled: true,
          maxDimensionPx: uploadPrefs.maxDimensionPx,
          qualityPercent: uploadPrefs.qualityPercent,
        });
        fileToUpload = compressed.file;
      }
    }

    const buffer = await fileToUpload.arrayBuffer();
    const mimeType = normalizeUploadMimeType(fileToUpload.type, fileToUpload.name);
    let googleFileId: string | null = null;
    let googleEmbedUrl: string | null = null;
    let urlBerkas: string | null = null;

    try {
      const contentBase64 = arrayBufferToBase64(buffer);
      const res = await adminFetch('/api/admin/gdrive-apps-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upload',
          title: cleanJudul,
          fileName: fileToUpload.name,
          mimeType,
          category: cleanRak,
          contentBase64,
          folderScope,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        message?: string;
        pesan?: string;
        file?: {
          fileId: string;
          url: string | null;
          embedUrl: string | null;
        };
      } | null;

      if (!res.ok || !data?.ok || !data.file?.fileId) {
        const msg =
          data?.message ||
          data?.pesan ||
          `Gagal mengunggah berkas "${item.file.name}" ke Google Drive (HTTP ${res.status}).`;
        logDiagError({
          scope: 'dokumen-upload',
          event: 'gdrive_upload_failed',
          status: res.status,
          code: data?.code,
          message: msg,
          meta: {
            fileName: item.file.name,
            rawMime: item.file.type,
            normalizedMime: mimeType,
            sizeBytes: item.file.size,
            category: cleanRak,
          },
        });
        return { ok: false, message: msg };
      }

      googleFileId = data.file.fileId;
      googleEmbedUrl = data.file.embedUrl;
      urlBerkas = data.file.url;
    } catch (err) {
      logDiagError({
        scope: 'dokumen-upload',
        event: 'gdrive_upload_network_error',
        message: err instanceof Error ? err.message : String(err),
        meta: { fileName: item.file.name, mimeType, sizeBytes: item.file.size },
      });
      return {
        ok: false,
        message: 'Gagal menghubungi server saat mengunggah berkas ke Google Drive.',
      };
    }

    const nowIso = new Date().toISOString();
    const doc: DokumenFilingRecord = {
      id: `doc_${
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      }`,
      judul: cleanJudul,
      kategoriRak: cleanRak,
      nomorDokumen: '-',
      tanggalDokumen: nowIso.slice(0, 10),
      divisi: 'korporat',
      ringkasan: '',
      statusFiling: 'aktif',
      mediaId: null,
      namaFile: fileToUpload.name,
      ukuranByte: fileToUpload.size,
      mimeType,
      urlBerkas,
      tipe: 'file',
      googleFileId,
      googleEmbedUrl,
      sumber: 'google_apps_script',
      diarsipOlehNama: user.nama,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    try {
      await saveLocalFilingDoc(doc);
      await rememberRak(cleanRak);
      return { ok: true, sumber: 'google_apps_script' };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Berkas masuk ke Google Drive, tetapi gagal menyimpan metadata ke SQL D1.',
      };
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving || queue.length === 0) return;

    const toUpload = queue.filter((item) => item.status !== 'done');
    if (toUpload.length === 0) return;

    setIsSaving(true);
    setErrorMsg(null);

    let successCount = 0;
    let remoteCount = 0;
    let failCount = 0;

    for (let i = 0; i < toUpload.length; i += 1) {
      const current = toUpload[i];
      if (!current) continue;
      setProgressText(`Mengunggah ${i + 1} dari ${toUpload.length} file...`);
      setQueue((prev) =>
        prev.map((q) =>
          q.key === current.key
            ? { ...q, status: 'uploading', error: undefined }
            : q,
        ),
      );

      const result = await uploadSingleItem(current);
      if (result.ok) {
        successCount += 1;
        if (result.sumber === 'google_apps_script') remoteCount += 1;
        setQueue((prev) =>
          prev.map((q) =>
            q.key === current.key ? { ...q, status: 'done', error: undefined } : q,
          ),
        );
      } else {
        failCount += 1;
        setQueue((prev) =>
          prev.map((q) =>
            q.key === current.key
              ? { ...q, status: 'error', error: result.message }
              : q,
          ),
        );
      }
    }

    setIsSaving(false);
    setProgressText(null);

    if (failCount === 0) {
      clearPendingGdriveFiles();
      const firstItem = toUpload[0];
      const firstTitle = firstItem?.judul.trim() ?? 'Berkas';
      const firstMime = firstItem
        ? normalizeUploadMimeType(firstItem.file.type, firstItem.file.name)
        : undefined;
      const msg =
        successCount === 1
          ? remoteCount === 1
            ? `Berkas "${firstTitle}" berhasil diunggah ke Google Drive.`
            : `Berkas "${firstTitle}" berhasil disimpan.`
          : remoteCount === successCount
            ? `${successCount} berkas berhasil diunggah ke Google Drive.`
            : `${successCount} berkas berhasil disimpan.`;
      navigate('/admin/dokumen', {
        state: {
          feedback: {
            ok: true,
            title:
              successCount === 1
                ? 'Berkas Berhasil Diunggah'
                : `${successCount} Berkas Berhasil Diunggah`,
            fileName: firstItem?.file.name ?? firstTitle,
            mimeType: firstMime,
            message: msg,
          },
        },
      });
      return;
    }

    setErrorMsg(
      successCount > 0
        ? `${successCount} file berhasil diunggah, ${failCount} file gagal. Perbaiki item bertanda merah lalu coba lagi.`
        : `${failCount} file gagal diunggah. Periksa pesan pada masing-masing form di bawah.`,
    );
  }

  const formId = 'form-dokumen-tambah';
  const submitLabel =
    pendingCount > 1 ? `Upload ${pendingCount} File` : 'Upload File';

  return (
    <AdminLayout
      user={user}
      backHref="/admin/dokumen"
      backLabel="Kembali ke G-Drive"
      title={isBulkMode ? 'Upload Bulk File' : 'Upload File'}
      subtitle={
        isBulkMode
          ? `${queue.length} file dipilih — lengkapi nama dan rak untuk setiap berkas`
          : 'Lengkapi informasi berkas yang dipilih untuk diunggah ke G-Drive'
      }
      fullWidth
      actions={
        hasFiles ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Tambah File"
            title="Tambah File"
            disabled={isSaving || queue.length >= MAX_GDRIVE_BULK_FILES}
            onClick={() => addFileInputRef.current?.click()}
            data-testid="btn-tambah-file-bulk"
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
          >
            <Plus className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Tambah File</span>
          </Button>
        ) : undefined
      }
      bottomBar={
        hasFiles && pendingCount > 0 ? (
          <div className="flex w-full items-center gap-3">
            {progressText && (
              <span className="shrink-0 text-xs text-[var(--warna-teks-muted)]">
                {progressText}
              </span>
            )}
            <Button
              type="submit"
              form={formId}
              variant="primary"
              size="sm"
              isLoading={isSaving}
              data-testid="btn-submit-upload-gdrive"
              className="w-full justify-center"
            >
              {submitLabel}
            </Button>
          </div>
        ) : undefined
      }
    >
      <input
        ref={addFileInputRef}
        type="file"
        multiple
        accept={GDRIVE_FILE_ACCEPT}
        onChange={handleAddFiles}
        data-testid="input-add-more-files"
        className="hidden"
      />
      <input
        ref={replaceFileInputRef}
        type="file"
        multiple
        accept={GDRIVE_FILE_ACCEPT}
        onChange={handleReplaceSingleFile}
        data-testid="input-replace-files"
        className="hidden"
      />

      <div className="w-full space-y-4">
        {errorMsg && (
          <Alert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        {!hydrated ? (
          <div className="flex min-h-[240px] flex-1 items-center justify-center">
            <BrandLazyLoader mode="block" size="md" label="Menyiapkan daftar file..." />
          </div>
        ) : !hasFiles ? (
          <Card
            className="flex flex-col items-center justify-center gap-4 border-dashed p-10 text-center"
            data-testid="gdrive-empty-picker"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                Pilih file terlebih dahulu
              </h2>
              <p className="text-xs text-[var(--warna-teks-muted)]">
                Pilih satu file atau beberapa file sekaligus (maksimal{' '}
                {MAX_GDRIVE_BULK_FILES} file, masing-masing 10 MB).
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => addFileInputRef.current?.click()}
              data-testid="btn-pilih-file-awal"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Pilih File</span>
            </Button>
          </Card>
        ) : (
          <LazyLoaderContainer
            loading={isSaving}
            label={progressText ?? 'Mengunggah berkas...'}
          >
          <form id={formId} onSubmit={handleSubmit} className="space-y-4">
            {isBulkMode && (
              <Card
                className="flex flex-wrap items-center justify-between gap-4 p-4"
                data-testid="bulk-rak-toolbar"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="accent">Mode Bulk · {queue.length} File</Badge>
                  <span className="text-[var(--warna-teks-muted)]">
                    Atur rak sekaligus atau sesuaikan per file di bawah.
                  </span>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-56">
                    <Select
                      label="Rak Default Semua File"
                      name="bulkRak"
                      value={bulkRak}
                      allowCustomValue
                      normalizeCustomValue={sanitizeRakFolderName}
                      customOptionLabel={(val) => `Buat rak baru: "${val}"`}
                      onChange={(e) => {
                        bulkRakTouchedRef.current = true;
                        setBulkRak(e.target.value as DokumenFilingKategori);
                      }}
                      options={ensureRakOptionIncluded(rakOptions, bulkRak)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSaving}
                    onClick={handleApplyRakToAll}
                    data-testid="btn-terapkan-rak-semua"
                    className="min-h-11"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Terapkan ke Semua</span>
                  </Button>
                </div>
              </Card>
            )}

            <div
              className={
                isBulkMode
                  ? 'grid grid-cols-1 gap-4 lg:grid-cols-2'
                  : 'space-y-4'
              }
              data-testid={isBulkMode ? 'gdrive-bulk-forms' : 'gdrive-single-form'}
            >
              {queue.map((item, idx) => (
                <Card
                  key={item.key}
                  className="space-y-4 p-5"
                  data-testid={`upload-form-card-${idx}`}
                >
                  <UploadQueueCardHeader
                    item={item}
                    idx={idx}
                    totalCount={queue.length}
                    isBulkMode={isBulkMode}
                    isSaving={isSaving}
                    formatUploadSize={formatUploadSize}
                    onReplaceClick={() => replaceFileInputRef.current?.click()}
                    onRemoveItem={handleRemoveItem}
                  />

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Nama / Judul Dokumen"
                      name={`judul-${idx}`}
                      required
                      disabled={isSaving || item.status === 'done'}
                      value={item.judul}
                      onChange={(e) =>
                        handleUpdateItem(item.key, { judul: e.target.value })
                      }
                      placeholder="Masukkan nama dokumen"
                    />

                    <Select
                      label="Rak / Folder"
                      name={`kategoriRak-${idx}`}
                      disabled={isSaving || item.status === 'done'}
                      value={item.kategoriRak}
                      allowCustomValue
                      normalizeCustomValue={sanitizeRakFolderName}
                      customOptionLabel={(val) => `Buat rak baru: "${val}"`}
                      onChange={(e) =>
                        handleUpdateItem(item.key, {
                          kategoriRak: e.target.value as DokumenFilingKategori,
                        })
                      }
                      options={ensureRakOptionIncluded(
                        rakOptions,
                        item.kategoriRak,
                      )}
                      hint={
                        idx === 0 && isSyncingRaks
                          ? 'Menyesuaikan folder dari Google Drive...'
                          : idx === 0 && remoteSynced
                            ? 'Pilih folder Drive atau ketik nama baru.'
                            : undefined
                      }
                    />
                  </div>
                </Card>
              ))}
            </div>

            {!appsScriptConfigured && (
              <Alert variant="info">
                Status awal Worker melaporkan Google Apps Script belum terkonfirmasi siap. Saat tombol Upload ditekan, sistem tetap mengirim langsung ke Google Drive API.
              </Alert>
            )}
          </form>
          </LazyLoaderContainer>
        )}
      </div>
    </AdminLayout>
  );
}
