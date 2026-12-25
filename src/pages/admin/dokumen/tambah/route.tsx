import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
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

type UploadQueueStatus = 'idle' | 'uploading' | 'done' | 'error';

interface UploadQueueItem {
  key: string;
  file: File;
  judul: string;
  kategoriRak: DokumenFilingKategori;
  status: UploadQueueStatus;
  error?: string;
}

function createQueueKey(): string {
  return `q_${
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  }`;
}

function filesToQueueItems(
  files: readonly File[],
  defaultRak: DokumenFilingKategori = 'Umum',
): UploadQueueItem[] {
  return files.map((file) => {
    const check = validateGdriveUploadFile(file);
    return {
      key: createQueueKey(),
      file,
      judul: stripFileExtension(file.name),
      kategoriRak: defaultRak,
      status: check.ok ? 'idle' : 'error',
      error: check.ok ? undefined : check.message,
    };
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function WorkspaceCreateForm({
  kind,
  user,
  appsScriptConfigured,
  folderScope,
}: {
  kind: 'docs' | 'sheets';
  user: Route.ComponentProps['loaderData']['user'];
  appsScriptConfigured: boolean;
  folderScope: 'management' | 'sales';
}) {
  const navigate = useNavigate();
  const {
    rakOptions,
    defaultRak,
    isSyncing: isSyncingRaks,
    remoteSynced,
    rememberRak,
  } = useGdriveRakOptions({ appsScriptConfigured, folderScope });
  const [judul, setJudul] = useState('');
  const [kategoriRak, setKategoriRak] =
    useState<DokumenFilingKategori>(defaultRak);
  const rakTouchedRef = useRef(false);
  const [googleUrl, setGoogleUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setJudul('');
    rakTouchedRef.current = false;
    setKategoriRak(defaultRak);
    setGoogleUrl('');
    setErrorMsg(null);
    setIsSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  useEffect(() => {
    if (!rakTouchedRef.current) {
      setKategoriRak(defaultRak);
    }
  }, [defaultRak]);

  const isSheet = kind === 'sheets';
  const label = isSheet ? 'Spreadsheet' : 'Docs';
  const formId = 'form-dokumen-workspace-tambah';
  const selectableRakOptions = ensureRakOptionIncluded(rakOptions, kategoriRak);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) return;

    const cleanJudul = judul.trim();
    if (cleanJudul.length < 2) {
      setErrorMsg(`Judul ${label} wajib diisi minimal 2 karakter.`);
      return;
    }

    const cleanRak = sanitizeRakFolderName(kategoriRak) || defaultRak || 'Umum';
    if (cleanRak.length < MIN_RAK_FOLDER_LENGTH) {
      setErrorMsg(`Nama rak / folder minimal ${MIN_RAK_FOLDER_LENGTH} karakter.`);
      return;
    }

    setErrorMsg(null);
    setIsSaving(true);

    const nowIso = new Date().toISOString();
    const localId = `doc_${
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    }`;

    let googleFileId: string | null = null;
    let googleEmbedUrl: string | null = null;
    let urlBerkas: string | null = null;

    if (googleUrl.trim()) {
      const checked = validateGoogleWorkspaceEmbedUrl(googleUrl, kind);
      if (!checked.ok) {
        setErrorMsg(checked.message);
        setIsSaving(false);
        return;
      }
      googleFileId = checked.fileId;
      googleEmbedUrl = checked.embedUrl;
      urlBerkas = checked.url;
    } else {
      try {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: isSheet ? 'create_sheet' : 'create_doc',
            title: cleanJudul,
            category: cleanRak,
            folderScope,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          pesan?: string;
          file?: {
            fileId: string;
            url: string | null;
            embedUrl: string | null;
          };
        } | null;

        if (!res.ok || !data?.ok || !data.file?.fileId) {
          setErrorMsg(
            data?.message ||
              data?.pesan ||
              `Gagal membuat ${label} di Google Drive (HTTP ${res.status}). Pastikan Google Apps Script & folder Drive aktif.`,
          );
          setIsSaving(false);
          return;
        }
        googleFileId = data.file.fileId;
        googleEmbedUrl = data.file.embedUrl;
        urlBerkas = data.file.url;
      } catch {
        setErrorMsg('Gagal menghubungi server untuk membuat dokumen di Google Drive.');
        setIsSaving(false);
        return;
      }
    }

    const record: DokumenFilingRecord = {
      id: localId,
      judul: cleanJudul,
      kategoriRak: cleanRak,
      nomorDokumen: '-',
      tanggalDokumen: nowIso.slice(0, 10),
      divisi: 'korporat',
      ringkasan: '',
      statusFiling: 'aktif',
      mediaId: null,
      namaFile: null,
      ukuranByte: null,
      mimeType: isSheet
        ? 'application/vnd.google-apps.spreadsheet'
        : 'application/vnd.google-apps.document',
      urlBerkas,
      tipe: kind,
      googleFileId,
      googleEmbedUrl,
      kontenDocs: isSheet ? undefined : '',
      kontenSheet: isSheet ? createDefaultSheetData(18, 8) : undefined,
      sumber: 'google_apps_script',
      diarsipOlehNama: user.nama,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    try {
      await saveLocalFilingDoc(record);
      await rememberRak(cleanRak);
      navigate(`/admin/dokumen/${record.id}`, {
        state: {
          feedback: {
            ok: true,
            title: isSheet ? 'Spreadsheet Dibuat' : 'Dokumen Docs Dibuat',
            fileName: record.judul,
            mimeType: record.mimeType,
            message: `${label} "${record.judul}" berhasil dibuat di Google Drive.`,
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan metadata dokumen ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  return (
    <AdminLayout
      user={user}
      backHref="/admin/dokumen"
      backLabel="Kembali ke G-Drive"
      title={isSheet ? 'Buat Sheet' : 'Buat Docs'}
      subtitle="Google Drive"
      fullWidth
      bottomBar={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="sm"
          isLoading={isSaving}
          data-testid="btn-submit-buat-workspace"
          className="w-full justify-center"
        >
          {isSheet ? 'Buat & Buka Spreadsheet' : 'Buat & Buka Docs'}
        </Button>
      }
    >
      <div className="w-full space-y-4">
        {errorMsg && (
          <Alert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        <LazyLoaderContainer
          loading={isSaving}
          label={`Membuat ${label}...`}
        >
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          <Card className="space-y-5 p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={`Judul ${label}`}
                name="judul"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder={
                  isSheet
                    ? 'Contoh: Rekap Anggaran Operasional Q1'
                    : 'Contoh: Draft MoU Kemitraan'
                }
                autoFocus
              />

              <Select
                label="Rak / Folder"
                name="kategoriRak"
                value={kategoriRak}
                allowCustomValue
                normalizeCustomValue={sanitizeRakFolderName}
                customOptionLabel={(val) => `Buat rak baru: "${val}"`}
                onChange={(e) => {
                  rakTouchedRef.current = true;
                  setKategoriRak(e.target.value as DokumenFilingKategori);
                }}
                options={selectableRakOptions}
                hint={
                  isSyncingRaks
                    ? 'Menyesuaikan folder dari Google Drive...'
                    : remoteSynced
                      ? 'Pilih folder Google Drive yang ada atau ketik nama baru untuk membuat folder.'
                      : 'Pilih rak atau ketik nama baru untuk membuat folder custom.'
                }
              />
            </div>

            <Input
              label={`Tautan Google ${label} (Opsional)`}
              name="googleUrl"
              type="url"
              value={googleUrl}
              onChange={(e) => setGoogleUrl(e.target.value)}
              placeholder={
                isSheet
                  ? 'https://docs.google.com/spreadsheets/d/...'
                  : 'https://docs.google.com/document/d/...'
              }
              hint="Kosongkan untuk membuat dokumen baru langsung di folder Google Drive."
            />
          </Card>

          {!appsScriptConfigured && (
            <Alert variant="info">
              Status awal Worker melaporkan Google Apps Script belum siap. Pengajuan tetap akan memanggil API Google Drive secara langsung.
            </Alert>
          )}
        </form>
        </LazyLoaderContainer>
      </div>
    </AdminLayout>
  );
}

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
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]">
                        {item.status === 'done' ? (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <FileIcon className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--warna-teks-utama)]">
                          {item.file.name}
                        </p>
                        <p className="text-[11px] tabular-nums text-[var(--warna-teks-muted)]">
                          {formatUploadSize(item.file.size)}
                          {isBulkMode ? ` · File ${idx + 1} dari ${queue.length}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isBulkMode && item.status !== 'done' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSaving}
                          onClick={() => replaceFileInputRef.current?.click()}
                        >
                          Ganti File
                        </Button>
                      )}
                      {item.status === 'done' ? (
                        <Badge variant="success">Selesai</Badge>
                      ) : item.status === 'uploading' ? (
                        <Badge variant="accent">Mengunggah...</Badge>
                      ) : (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleRemoveItem(item.key)}
                          aria-label={`Hapus ${item.file.name} dari antrean`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--warna-teks-muted)] transition-colors hover:bg-[var(--warna-error-bg)] hover:text-[var(--warna-error)] cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {item.error && (
                    <p
                      role="alert"
                      className="rounded-md border border-[var(--warna-error)]/40 bg-[var(--warna-error-bg)] px-3 py-2 text-xs text-[var(--warna-error)]"
                    >
                      {item.error}
                    </p>
                  )}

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
