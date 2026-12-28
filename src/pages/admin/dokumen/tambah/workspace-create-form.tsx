import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Button, Card, Input, LazyLoaderContainer, Select } from '@/components';
import { AdminLayout, type AdminLayoutUser } from '@/components/layout/admin-layout';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import {
  ensureRakOptionIncluded,
  MIN_RAK_FOLDER_LENGTH,
  sanitizeRakFolderName,
} from '@/lib/utilitas/dokumen-rak';
import {
  createDefaultSheetData,
  validateGoogleWorkspaceEmbedUrl,
} from '@/lib/utilitas/google-workspace';
import { saveLocalFilingDoc } from '@/services/local-portal-db';
import type {
  DokumenFilingKategori,
  DokumenFilingRecord,
} from '@/types/blueprint';
import { useGdriveRakOptions } from '../lib/use-gdrive-rak-options';

export function WorkspaceCreateForm({
  kind,
  user,
  appsScriptConfigured,
  folderScope,
}: {
  kind: 'docs' | 'sheets';
  user: AdminLayoutUser;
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

