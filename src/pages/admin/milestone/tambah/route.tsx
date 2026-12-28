import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Button,
  Card,
  DateInput,
  Input,
  Select,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  dateInputToIsoTimestamp,
  getTodayIsoDate,
} from '@/lib/utilitas/date-input';
import { saveLocalMilestone } from '@/services/local-portal-db';
import type {
  MilestoneChecklistItem,
  MilestoneFase,
} from '@/types/blueprint';
import { MILESTONE_FASE_OPTIONS } from '../components/milestone-card';

export function meta() {
  return adminNoIndexMeta('Tambah Target Milestone');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'operations:write');
  return { user: session.user };
}

export default function AdminMilestoneTambahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user } = loaderData;
  const navigate = useNavigate();

  const [fase, setFase] = useState<MilestoneFase>('Target Internal');
  const [judul, setJudul] = useState('');
  const [pic, setPic] = useState('');
  const [tanggalDibuat, setTanggalDibuat] = useState(() => getTodayIsoDate());
  const [targetWaktu, setTargetWaktu] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) return;

    const cleanJudul = judul.trim();
    if (cleanJudul.length < 3) {
      setErrorMsg('Judul milestone wajib diisi minimal 3 karakter.');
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

    if (!targetWaktu.trim()) {
      setErrorMsg('Pilih tanggal deadline dari kalender.');
      return;
    }

    const nowIso = new Date().toISOString();
    const createdAtIso = dateInputToIsoTimestamp(tanggalDibuat, nowIso);
    const newItem: MilestoneChecklistItem = {
      id: `ms_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`,
      fase,
      judul: cleanJudul,
      deskripsi: '',
      pic: cleanPic,
      targetWaktu: targetWaktu.trim(),
      status: 'belum',
      progresPersen: 0,
      buktiPencapaian: '',
      riwayat: [],
      createdAtIso,
      hasBeenUpdated: false,
      updatedAtIso: createdAtIso,
      updatedByNama: user.nama,
      custom: true,
    };

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalMilestone(newItem);
      navigate('/admin/milestone', {
        state: {
          feedback: {
            ok: true,
            message: `Target milestone "${newItem.judul}" disimpan ke SQL D1.`,
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan milestone ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-milestone-tambah';

  return (
    <AdminLayout
      user={user}
      backHref="/admin/milestone"
      backLabel="Kembali ke Target & Milestone"
      title="Tambah Milestone"
      subtitle="Target baru"
      fullWidth
      bottomBar={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="sm"
          isLoading={isSaving}
          className="w-full justify-center"
        >
          Simpan Milestone
        </Button>
      }
    >
      <div className="w-full space-y-4">
        {errorMsg && (
          <Alert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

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
                required
                value={targetWaktu}
                onValueChange={setTargetWaktu}
              />
              <Input
                label="PIC"
                name="pic"
                required
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Tim IT / Direktur"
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
              placeholder="Contoh: Aktivasi email domain perusahaan"
            />
          </form>
        </Card>
      </div>
    </AdminLayout>
  );
}
