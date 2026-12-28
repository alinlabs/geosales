import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Eye } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  CurrencyInput,
  DateInput,
  Input,
  Select,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
  resolveAdminBackTarget,
} from '@/lib/keamanan/admin-route-guard';
import { deleteImageKitAsset } from '@/lib/utilitas/imagekit-client';
import { getFinanceSnapshotForAdmin } from '@/services/blueprint-portal-store';
import {
  computeRencanaRealisasiMap,
  createSimpleFinanceEntry,
  extractUniqueFinanceCategories,
  loadOrSeedFinanceEntries,
  loadSavedFinanceCategories,
  sanitizeFinanceCategoryName,
  saveLocalFinanceEntry,
} from '@/services/local-portal-db';
import type { LeanFinanceEntry } from '@/types/blueprint';
import {
  BuktiTransaksiUpload,
  RealisasiRencanaSelect,
} from '../components/pengeluaran-extras';

export function meta() {
  return adminNoIndexMeta('Ubah Transaksi Keuangan');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'finance:write');
  const snap = getFinanceSnapshotForAdmin(session);
  return {
    user: session.user,
    entries: snap.ok ? snap.entries : [],
  };
}

export default function AdminKeuanganUbahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, entries: initialSeed } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backTarget = resolveAdminBackTarget({
    state: location.state,
    fallbackHref: '/admin/keuangan',
    fallbackLabel: 'Kembali ke Keuangan Umum',
    allowedPrefix: '/admin/keuangan',
  });

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<LeanFinanceEntry[]>(initialSeed);
  const [savedCategories, setSavedCategories] = useState<string[]>([]);
  const [target, setTarget] = useState<LeanFinanceEntry | null>(null);
  const [tanggal, setTanggal] = useState('');
  const [jenis, setJenis] = useState<'rencana' | 'pengeluaran' | 'pemasukan'>(
    'pengeluaran',
  );
  const [kategoriPos, setKategoriPos] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [nominalRp, setNominalRp] = useState('');
  const [rencanaId, setRencanaId] = useState('');
  const [buktiUrl, setBuktiUrl] = useState('');
  const [buktiFileName, setBuktiFileName] = useState('');
  const [buktiFileId, setBuktiFileId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrSeedFinanceEntries(initialSeed),
      loadSavedFinanceCategories(),
    ]).then(([loaded, categories]) => {
      if (!active) return;
      setEntries(loaded);
      setSavedCategories(categories);
      const found = loaded.find((item) => item.id === id) ?? null;
      setTarget(found);
      if (found) {
        setTanggal(found.tanggal);
        setJenis(found.jenis);
        setKategoriPos(found.kategoriPos || '');
        setDeskripsi(found.deskripsi);
        setNominalRp(String(found.nominalRp));
        setRencanaId(found.rencanaId ?? '');
        setBuktiUrl(found.buktiUrl ?? '');
        setBuktiFileName(found.buktiFileName ?? '');
        setBuktiFileId(found.buktiFileId ?? '');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [initialSeed, id]);

  const categoryOptions = useMemo(
    () => extractUniqueFinanceCategories(entries, savedCategories),
    [entries, savedCategories],
  );

  const rencanaOptions = useMemo(() => {
    // Exclude current entry's own deduction when displaying remaining balance while editing
    const withoutCurrent = target
      ? entries.filter((item) => item.id !== target.id)
      : entries;
    const map = computeRencanaRealisasiMap(withoutCurrent);
    return withoutCurrent
      .filter((item) => item.jenis === 'rencana')
      .map((item) => ({
        id: item.id,
        deskripsi: item.deskripsi,
        anggaranAwalRp: map[item.id]?.anggaranAwalRp ?? item.nominalRp,
        sisaRp: map[item.id]?.sisaRp ?? item.nominalRp,
      }));
  }, [entries, target]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || isSaving) return;

    const formData = new FormData(event.currentTarget);
    const cleanKategori = sanitizeFinanceCategoryName(
      kategoriPos || String(formData.get('kategoriPos') ?? ''),
    );
    if (!cleanKategori) {
      setErrorMsg('Kategori transaksi wajib diisi.');
      return;
    }

    const safeRencanaId =
      jenis === 'pengeluaran' &&
      rencanaId &&
      rencanaOptions.some((opt) => opt.id === rencanaId)
        ? rencanaId
        : '';

    const updated = createSimpleFinanceEntry({
      id: target.id,
      jenis,
      kategoriPos: cleanKategori,
      deskripsi,
      nominalRp: Number(nominalRp || 0),
      recordedByNama: target.recordedByNama || user.nama,
      tanggal: tanggal || target.tanggal,
      createdAtIso: target.createdAtIso,
      rencanaId: safeRencanaId,
      buktiUrl: jenis !== 'rencana' ? buktiUrl : '',
      buktiFileName: jenis !== 'rencana' ? buktiFileName : '',
      buktiFileId: jenis !== 'rencana' ? buktiFileId : '',
    });

    if (!updated.ok) {
      setErrorMsg(updated.message);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalFinanceEntry(updated.entry);
      const oldFileId = target.buktiFileId?.trim() ?? '';
      const oldUrl = target.buktiUrl?.trim() ?? '';
      const newFileId = updated.entry.buktiFileId?.trim() ?? '';
      const newUrl = updated.entry.buktiUrl?.trim() ?? '';
      const buktiChanged =
        (Boolean(oldFileId) && oldFileId !== newFileId) ||
        (Boolean(oldUrl) && oldUrl !== newUrl);
      if (buktiChanged) {
        await deleteImageKitAsset('/api/admin/keuangan-bukti', {
          fileId: oldFileId,
          url: oldUrl,
        });
      }
      navigate(backTarget.href, {
        state: {
          feedback: {
            ok: true,
            title: 'Transaksi Diperbarui',
            message: `Transaksi "${updated.entry.deskripsi}" diperbarui di SQL D1.`,
            imageUrl: updated.entry.buktiUrl || null,
            fileName: updated.entry.buktiFileName || null,
            mediaKind: updated.entry.buktiUrl ? 'image' : 'update',
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui transaksi di SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-keuangan-ubah';

  return (
    <AdminLayout
      user={user}
      backHref={backTarget.href}
      backLabel={backTarget.label}
      title="Ubah Transaksi"
      subtitle="Edit data kas"
      fullWidth
      actions={
        !loading && target && target.jenis === 'rencana' ? (
          <Link
            to={`/admin/keuangan/${target.id}`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lihat Detail</span>
          </Link>
        ) : undefined
      }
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
            <BrandLazyLoader mode="block" size="md" label="Memuat data catatan keuangan..." />
          </div>
        ) : !target ? (
          <Card className="space-y-4 p-8 text-center">
            <p className="text-sm text-[var(--warna-teks-sekunder)]">
              Data catatan keuangan tidak ditemukan atau sudah dihapus.
            </p>
            <div>
              <Link
                to="/admin/keuangan"
                className={buttonVariants({ variant: 'outline' })}
              >
                Kembali ke Keuangan Umum
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="p-6">
            <form id={formId} onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <DateInput
                  label="Tanggal"
                  name="tanggal"
                  required
                  value={tanggal}
                  onValueChange={setTanggal}
                />
                <Select
                  label="Jenis"
                  name="jenis"
                  value={jenis}
                  onChange={(e) => {
                    const nextJenis = e.target.value as
                      | 'rencana'
                      | 'pengeluaran'
                      | 'pemasukan';
                    setJenis(nextJenis);
                    if (nextJenis !== 'pengeluaran') {
                      setRencanaId('');
                    }
                    if (nextJenis === 'rencana') {
                      setBuktiUrl('');
                      setBuktiFileName('');
                      setBuktiFileId('');
                    }
                  }}
                  options={[
                    { value: 'rencana', label: 'Rencana' },
                    { value: 'pengeluaran', label: 'Pengeluaran' },
                    { value: 'pemasukan', label: 'Pemasukan' },
                  ]}
                />
                <Select
                  label="Kategori"
                  name="kategoriPos"
                  required
                  allowCustomValue
                  value={kategoriPos}
                  placeholder="Ketik atau pilih kategori..."
                  emptyMessage="Belum ada kategori. Ketik nama kategori baru."
                  customOptionLabel={(val) => `Tambah "${val}"`}
                  normalizeCustomValue={sanitizeFinanceCategoryName}
                  onChange={(e) => setKategoriPos(e.target.value)}
                  options={categoryOptions.map((kategori) => ({
                    value: kategori,
                    label: kategori,
                  }))}
                />
              </div>

              {jenis === 'pengeluaran' && (
                <RealisasiRencanaSelect
                  rencanaOptions={rencanaOptions}
                  rencanaId={rencanaId}
                  onRencanaIdChange={setRencanaId}
                />
              )}

              <Input
                label="Keterangan"
                name="deskripsi"
                required
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
              />

              <CurrencyInput
                label="Nominal (Rp)"
                name="nominalRp"
                min={1}
                required
                value={nominalRp}
                onValueChange={(raw) => setNominalRp(raw)}
              />

              {(jenis === 'pengeluaran' || jenis === 'pemasukan') && (
                <BuktiTransaksiUpload
                  buktiUrl={buktiUrl}
                  buktiFileName={buktiFileName}
                  buktiFileId={buktiFileId}
                  contextTitle={deskripsi}
                  isPersistedBukti={
                    Boolean(target.buktiUrl || target.buktiFileId) &&
                    buktiFileId === (target.buktiFileId ?? '') &&
                    buktiUrl === (target.buktiUrl ?? '')
                  }
                  onBuktiChange={(next) => {
                    setBuktiUrl(next.url);
                    setBuktiFileName(next.fileName);
                    setBuktiFileId(next.fileId);
                  }}
                />
              )}
            </form>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
