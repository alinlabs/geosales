import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { History } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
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
import {
  dateInputToIsoTimestamp,
  getTodayIsoDate,
  isoTimestampToDateInput,
} from '@/lib/utilitas/date-input';
import { listMilestonesForAdmin } from '@/services/blueprint-portal-store';
import {
  loadOrSeedMilestones,
  saveLocalMilestone,
  toIsoDateInputValue,
} from '@/services/local-portal-db';
import type {
  MilestoneChecklistItem,
  MilestoneFase,
} from '@/types/blueprint';
import { MILESTONE_FASE_OPTIONS } from '../components/milestone-card';

export function meta() {
  return adminNoIndexMeta('Ubah Detail Milestone');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'operations:write');
  const res = listMilestonesForAdmin(session);
  return {
    user: session.user,
    items: res.ok ? res.items : [],
  };
}

export default function AdminMilestoneUbahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, items: initialSeed } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backTarget = resolveAdminBackTarget({
    state: location.state,
    fallbackHref: '/admin/milestone',
    fallbackLabel: 'Kembali ke Target & Milestone',
    allowedPrefix: '/admin/milestone',
  });

  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<MilestoneChecklistItem | null>(null);
  const [fase, setFase] = useState<MilestoneFase>('Target Internal');
  const [judul, setJudul] = useState('');
  const [pic, setPic] = useState('');
  const [tanggalDibuat, setTanggalDibuat] = useState(() => getTodayIsoDate());
  const [targetWaktu, setTargetWaktu] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadOrSeedMilestones(initialSeed)
      .then((loaded) => {
        if (!active) return;
        const found = loaded.find((item) => item.id === id) ?? null;
        setTarget(found);
        if (found) {
          setFase(found.fase);
          setJudul(found.judul);
          setPic(found.pic);
          setTanggalDibuat(
            isoTimestampToDateInput(found.createdAtIso ?? found.updatedAtIso) ||
              getTodayIsoDate(),
          );
          setTargetWaktu(toIsoDateInputValue(found.targetWaktu));
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat detail milestone dari SQL D1.',
        );
      });
    return () => {
      active = false;
    };
  }, [initialSeed, id]);

  const legacyDeadlineHint =
    target && !toIsoDateInputValue(target.targetWaktu) && !targetWaktu
      ? `Jadwal sebelumnya: ${target.targetWaktu}`
      : undefined;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!target || isSaving) return;

    const cleanJudul = judul.trim();
    if (cleanJudul.length < 3) {
      setErrorMsg('Judul milestone minimal 3 karakter.');
      return;
    }

    const cleanPic = pic.trim();
    if (cleanPic.length < 2) {
      setErrorMsg('PIC wajib diisi minimal 2 karakter.');
      return;
    }

    if (!tanggalDibuat.trim()) {
      setErrorMsg('Tanggal dibuat wajib diisi.');
      return;
    }

    const updated: MilestoneChecklistItem = {
      ...target,
      fase,
      judul: cleanJudul,
      pic: cleanPic,
      targetWaktu: targetWaktu.trim() || target.targetWaktu,
      deskripsi: '',
      createdAtIso: dateInputToIsoTimestamp(
        tanggalDibuat,
        target.createdAtIso ?? target.updatedAtIso,
      ),
      hasBeenUpdated: true,
      updatedAtIso: new Date().toISOString(),
      updatedByNama: user.nama,
    };

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalMilestone(updated);
      navigate(backTarget.href, {
        state: {
          feedback: {
            ok: true,
            message: `Detail milestone "${updated.judul}" diperbarui.`,
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pembaruan milestone ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-milestone-ubah';

  return (
    <AdminLayout
      user={user}
      backHref={backTarget.href}
      backLabel={backTarget.label}
      title="Ubah Milestone"
      subtitle="Edit target"
      fullWidth
      actions={
        !loading && target ? (
          <Link
            to={`/admin/milestone/${target.id}`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lihat Riwayat</span>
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
            <BrandLazyLoader mode="block" size="md" label="Memuat detail milestone..." />
          </div>
        ) : !target ? (
          <Card className="space-y-4 p-8 text-center">
            <p className="text-sm text-[var(--warna-teks-sekunder)]">
              Target milestone tidak ditemukan atau sudah dihapus.
            </p>
            <div>
              <Link
                to="/admin/milestone"
                className={buttonVariants({ variant: 'outline' })}
              >
                Kembali ke Target &amp; Milestone
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="p-6">
            <form id={formId} onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <DateInput
                  label="Tanggal Dibuat"
                  name="tanggalDibuat"
                  required
                  value={tanggalDibuat}
                  onValueChange={setTanggalDibuat}
                />
                <DateInput
                  label="Target Waktu (Deadline)"
                  name="targetWaktu"
                  value={targetWaktu}
                  onValueChange={setTargetWaktu}
                  hint={legacyDeadlineHint}
                />
                <Input
                  label="PIC"
                  name="pic"
                  required
                  value={pic}
                  onChange={(e) => setPic(e.target.value)}
                />
              </div>

              <Select
                label="Kategori"
                name="fase"
                value={fase}
                onChange={(e) => setFase(e.target.value as MilestoneFase)}
                options={MILESTONE_FASE_OPTIONS}
              />

              <Input
                label="Judul Target / Milestone"
                name="judul"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
              />
            </form>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
