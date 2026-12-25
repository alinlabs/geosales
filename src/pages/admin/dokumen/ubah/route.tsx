import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  Input,
  Select,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
  resolveAdminBackTarget,
} from '@/lib/keamanan/admin-route-guard';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import {
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  ensureRakOptionIncluded,
  MIN_RAK_FOLDER_LENGTH,
  sanitizeRakFolderName,
} from '@/lib/utilitas/dokumen-rak';
import { validateGoogleAppsScriptUrl } from '@/lib/utilitas/google-workspace';
import { listDokumenFilingForAdmin } from '@/services/blueprint-portal-store';
import {
  loadOrSeedFilingDocs,
  saveLocalFilingDoc,
} from '@/services/local-portal-db';
import type {
  DokumenFilingKategori,
  DokumenFilingRecord,
} from '@/types/blueprint';
import { useGdriveRakOptions } from '../lib/use-gdrive-rak-options';

export function meta() {
  return adminNoIndexMeta('Ubah Berkas — G-Drive');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'filing:write');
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
    appsScriptConfigured,
  };
}

export default function AdminDokumenUbahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, items: initialSeed, appsScriptConfigured } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backTarget = resolveAdminBackTarget({
    state: location.state,
    fallbackHref: '/admin/dokumen',
    fallbackLabel: 'Kembali ke G-Drive',
    allowedPrefix: '/admin/dokumen',
  });
  const {
    rakOptions,
    defaultRak,
    isSyncing: isSyncingRaks,
    remoteSynced,
    rememberRak,
  } = useGdriveRakOptions({
    appsScriptConfigured,
    seedDocs: initialSeed,
  });

  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<DokumenFilingRecord | null>(null);
  const [judul, setJudul] = useState('');
  const [kategoriRak, setKategoriRak] =
    useState<DokumenFilingKategori>('Umum');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadOrSeedFilingDocs(initialSeed).then((loaded) => {
      if (!active) return;
      const found = loaded.find((item) => item.id === id) ?? null;
      setTarget(found);
      if (found) {
        setJudul(found.judul);
        setKategoriRak(found.kategoriRak);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [initialSeed, id]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!target || isSaving) return;

    const cleanJudul = judul.trim();
    if (cleanJudul.length < 3) {
      setErrorMsg('Nama / judul dokumen wajib diisi minimal 3 karakter.');
      return;
    }

    const cleanRak = sanitizeRakFolderName(kategoriRak) || defaultRak || 'Umum';
    if (cleanRak.length < MIN_RAK_FOLDER_LENGTH) {
      setErrorMsg(`Nama rak / folder minimal ${MIN_RAK_FOLDER_LENGTH} karakter.`);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    if (target.googleFileId) {
      try {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'rename',
            fileId: target.googleFileId,
            title: cleanJudul,
            category: cleanRak,
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          pesan?: string;
        } | null;
        if (!res.ok || !payload?.ok) {
          setErrorMsg(
            payload?.message ||
              payload?.pesan ||
              `Gagal mengubah berkas di Google Drive (HTTP ${res.status}).`,
          );
          setIsSaving(false);
          return;
        }
      } catch {
        setErrorMsg(
          'Gagal menghubungi server Google Apps Script saat memperbarui berkas.',
        );
        setIsSaving(false);
        return;
      }
    }

    const updated: DokumenFilingRecord = {
      ...target,
      judul: cleanJudul,
      kategoriRak: cleanRak,
      updatedAtIso: new Date().toISOString(),
    };

    try {
      await saveLocalFilingDoc(updated);
      await rememberRak(cleanRak);
      navigate(backTarget.href, {
        state: {
          feedback: {
            ok: true,
            title: 'Berkas Diperbarui',
            fileName: updated.namaFile ?? updated.judul,
            mimeType: updated.mimeType ?? undefined,
            message: `Berkas "${updated.judul}" diperbarui di Google Drive & SQL D1.`,
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pembaruan berkas ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-dokumen-ubah';

  return (
    <AdminLayout
      user={user}
      backHref={backTarget.href}
      backLabel={backTarget.label}
      title="Ubah Berkas"
      subtitle="Nama & folder"
      fullWidth
      bottomBar={
        !loading && target ? (
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            isLoading={isSaving}
            className="w-full justify-center"
          >
            Simpan Perubahan
          </Button>
        ) : undefined
      }
    >
      <div className="w-full space-y-4">
        {errorMsg && (
          <Alert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        {loading ? (
          <div className="flex min-h-[240px] flex-1 items-center justify-center">
            <BrandLazyLoader mode="block" size="md" label="Memuat informasi berkas..." />
          </div>
        ) : !target ? (
          <Card className="space-y-4 p-8 text-center">
            <p className="text-sm text-[var(--warna-teks-sekunder)]">
              Berkas tidak ditemukan atau sudah dihapus.
            </p>
            <div>
              <Link
                to="/admin/dokumen"
                className={buttonVariants({ variant: 'outline' })}
              >
                Kembali ke G-Drive
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="p-6">
            <form id={formId} onSubmit={handleSubmit} className="space-y-5">
              <Input
                label="Nama / Judul Dokumen"
                name="judul"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
              />

              <Select
                label="Rak / Folder"
                name="kategoriRak"
                value={kategoriRak}
                allowCustomValue
                normalizeCustomValue={sanitizeRakFolderName}
                customOptionLabel={(val) => `Buat rak baru: "${val}"`}
                onChange={(e) =>
                  setKategoriRak(e.target.value as DokumenFilingKategori)
                }
                options={ensureRakOptionIncluded(rakOptions, kategoriRak)}
                hint={
                  isSyncingRaks
                    ? 'Menyesuaikan folder dari Google Drive...'
                    : remoteSynced
                      ? 'Pilih folder Google Drive atau ketik nama baru untuk membuat folder.'
                      : 'Pilih rak atau ketik nama baru untuk membuat folder custom.'
                }
              />
            </form>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
