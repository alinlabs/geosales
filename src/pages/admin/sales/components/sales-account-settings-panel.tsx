import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useFetcher } from 'react-router';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  RefreshCw,
  Route as RouteIcon,
  Settings,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  useToast,
} from '@/components';
import type { MitraPerusahaanEntry } from '@/lib/cloudflare/admin-directory-client';
import { MIN_ADMIN_PASSWORD_LENGTH } from '@/lib/keamanan/admin-permissions';
import { suggestUsernameFromNameAndRole } from '@/lib/keamanan/username-helpers';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import {
  addCustomSalesArea,
  loadCustomSalesAreas,
  saveSalesAreaCoverage,
} from '@/services/portal-extensions-db';
import type {
  CustomSalesAreaItem,
  SalesTeamMemberSummary,
} from '@/services/sales-team-logic';
import { SalesAreaSelector } from './sales-area-selector';

export interface SalesAccountSettingsPanelProps {
  member: SalesTeamMemberSummary;
  mitraList: readonly MitraPerusahaanEntry[];
  canManageUsers: boolean;
}

export function SalesAccountSettingsPanel({
  member,
  mitraList,
  canManageUsers,
}: SalesAccountSettingsPanelProps) {
  const fetcher = useFetcher<{ ok: boolean; intent?: string; message: string }>();
  const { pushToast } = useToast();
  const lastFeedbackRef = useRef<typeof fetcher.data>(undefined);

  const [nama, setNama] = useState(member.nama);
  const [username, setUsername] = useState(
    member.username ||
      suggestUsernameFromNameAndRole(member.nama, 'sales', member.email),
  );
  const [mitraId, setMitraId] = useState(member.mitraId || 'mitra-gmg');
  const [gasUrl, setGasUrl] = useState(member.gasUrl ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedAreas, setSelectedAreas] = useState<string[]>(member.areas);
  const [customAreas, setCustomAreas] = useState<CustomSalesAreaItem[]>([]);

  useEffect(() => {
    setNama(member.nama);
    setUsername(
      member.username ||
        suggestUsernameFromNameAndRole(member.nama, 'sales', member.email),
    );
    setMitraId(member.mitraId || 'mitra-gmg');
    setGasUrl(member.gasUrl ?? '');
    setNewPassword('');
    setSelectedAreas(member.areas);
    setCustomAreas(loadCustomSalesAreas());
  }, [member.id, member.nama, member.username, member.mitraId, member.gasUrl, member.email, member.areas]);

  useEffect(() => {
    if (fetcher.data?.message && fetcher.data !== lastFeedbackRef.current) {
      lastFeedbackRef.current = fetcher.data;
      pushToast({
        status: fetcher.data.ok ? 'sukses' : 'error',
        title: fetcher.data.ok ? 'Akun Sales Diperbarui' : 'Gagal Memperbarui Akun',
        description: fetcher.data.message,
      });
      if (fetcher.data.ok) {
        setNewPassword('');
      }
    }
  }, [fetcher.data, pushToast]);

  const isBusy = fetcher.state !== 'idle';

  const mitraOptions =
    mitraList.length > 0
      ? mitraList.map((m) => ({
          value: m.id,
          label: m.kodeMitra ? `${m.kodeMitra} — ${m.namaMitra}` : m.namaMitra,
        }))
      : [{ value: 'mitra-gmg', label: 'GMG — PT Galaksi Mitra Gemilang (GMG)' }];

  function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    if (!canManageUsers || !member.hasDirectoryAccount) return;

    const payload: Record<string, string> = {
      intent: 'update_sales_account',
      targetUserId: member.id,
      mitraId,
      nama: nama.trim(),
      username: username.trim().toLowerCase(),
      gasUrl: gasUrl.trim(),
    };
    if (newPassword.trim().length > 0) {
      payload.newPassword = newPassword;
    }
    fetcher.submit(payload, { method: 'post' });
  }

  function handleToggleStatus() {
    if (!canManageUsers || !member.hasDirectoryAccount) return;
    fetcher.submit(
      {
        intent: 'toggle_sales_active',
        targetUserId: member.id,
        aktif: member.aktif ? 'false' : 'true',
      },
      { method: 'post' },
    );
  }

  function handleSaveAreasOnly() {
    saveSalesAreaCoverage(member.id, selectedAreas, member.nama);
    pushToast({
      status: 'sukses',
      title: 'Cakupan Wilayah Disimpan',
      description: `${selectedAreas.length} area tugas untuk ${member.nama} telah diperbarui.`,
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Kolom Kiri: Form Pengaturan Akun & Cakupan Area */}
      <div className="space-y-4 lg:col-span-7">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Pengaturan Akun Sales
          </CardTitle>
          <CardDescription>
            Kelola identitas login, tenant mitra perusahaan, URL integrasi Apps Script, dan reset kata sandi akun ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!member.hasDirectoryAccount && (
            <Alert variant="info">
              Data ini berasal dari aktivitas regional/sandbox tanpa entri login di direktori pengguna utama. Anda tetap dapat mengatur cakupan area wilayahnya di bawah ini.
            </Alert>
          )}

          {member.hasDirectoryAccount && !canManageUsers && (
            <Alert variant="info">
              Anda masuk dengan peran Admin Operasional (mode baca). Perubahan profil login, status aktif, atau kata sandi akun hanya dapat dilakukan oleh Direktur / Super Admin.
            </Alert>
          )}

          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nama Lengkap Sales"
                name="nama"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                disabled={!canManageUsers || !member.hasDirectoryAccount || isBusy}
                required
              />
              <Input
                label="Email Terdaftar"
                name="email_readonly"
                value={member.email || '-'}
                disabled
                hint="Email digunakan sebagai identitas utama akun."
              />
            </div>

            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  label="Username (Login)"
                  name="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  disabled={!canManageUsers || !member.hasDirectoryAccount || isBusy}
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              {canManageUsers && member.hasDirectoryAccount && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setUsername(
                      suggestUsernameFromNameAndRole(nama, 'sales', member.email),
                    )
                  }
                  className="mb-[2px] shrink-0"
                  title="Buat ulang username sesuai nama sales"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Otomatis</span>
                </Button>
              )}
            </div>

            <Select
              label="Mitra Perusahaan (Tenant)"
              name="mitraId"
              value={mitraId}
              onChange={(e) => setMitraId(e.target.value)}
              disabled={!canManageUsers || !member.hasDirectoryAccount || isBusy}
              options={mitraOptions}
            />

            <Input
              label="URL Google Apps Script (Opsional)"
              name="gasUrl"
              type="url"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              disabled={!canManageUsers || !member.hasDirectoryAccount || isBusy}
              placeholder="https://script.google.com/macros/s/.../exec"
              hint="Kosongkan untuk memakai URL Apps Script default perusahaan."
            />

            {canManageUsers && member.hasDirectoryAccount && (
              <div className="relative">
                <Input
                  label="Reset Kata Sandi Baru (Opsional)"
                  name="newPassword"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={MIN_ADMIN_PASSWORD_LENGTH}
                  placeholder={`Minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter — kosongkan jika tidak diubah`}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  aria-label={
                    showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
                  }
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-[34px] cursor-pointer text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}

            {canManageUsers && member.hasDirectoryAccount && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--warna-border)] pt-3">
                <Button
                  type="button"
                  variant={member.aktif ? 'outline' : 'secondary'}
                  size="sm"
                  onClick={handleToggleStatus}
                  disabled={isBusy}
                  data-testid="sales-detail-toggle-aktif"
                >
                  {member.aktif ? (
                    <>
                      <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Nonaktifkan Akun</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Aktifkan Kembali</span>
                    </>
                  )}
                </Button>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isBusy}
                  data-testid="sales-detail-save-account"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Simpan Perubahan Akun</span>
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Cakupan Wilayah Tugas
          </CardTitle>
          <CardDescription>
            Atur provinsi/kota tanggung jawab personel sales ini untuk penyaringan tim dan distribusi prospek.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SalesAreaSelector
            selectedAreas={selectedAreas}
            onChange={setSelectedAreas}
            customAreas={customAreas}
            onAddCustomArea={(label, region) => {
              setCustomAreas(addCustomSalesArea({ label, region }));
            }}
          />
          <div className="flex justify-end border-t border-[var(--warna-border)] pt-3">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveAreasOnly}
              data-testid="sales-detail-save-area"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simpan Cakupan Area</span>
            </Button>
          </div>
        </CardContent>
      </Card>
      </div>

      {/* Kolom Kanan: Status Akun & Preferensi GPS / Rute */}
      <div className="space-y-4 lg:col-span-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              Ringkasan Status & Akses
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--warna-border)] pb-2">
              <span className="text-[var(--warna-teks-muted)]">Status Akun</span>
              <span
                className={
                  member.aktif
                    ? 'font-semibold text-[var(--warna-sukses)]'
                    : 'font-semibold text-[var(--warna-error)]'
                }
              >
                {member.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-[var(--warna-border)] pb-2">
              <span className="text-[var(--warna-teks-muted)]">Peran Portal</span>
              <span className="font-medium text-[var(--warna-teks-utama)]">Sales Lapangan</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-[var(--warna-border)] pb-2">
              <span className="text-[var(--warna-teks-muted)]">Sumber Data</span>
              <span className="font-medium text-[var(--warna-teks-utama)]">
                {member.source === 'worker_d1'
                  ? 'Cloudflare D1'
                  : member.source === 'lokal'
                    ? 'Direktori Lokal'
                    : 'Aktivitas Sandbox'}
              </span>
            </div>
            {member.createdAtIso && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--warna-teks-muted)]">Terdaftar Pada</span>
                <span className="tabular-nums text-[var(--warna-teks-utama)]">
                  {formatTanggalWaktuWib(member.createdAtIso)}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RouteIcon className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              Pengaturan Pelacakan Rute & GPS
            </CardTitle>
            <CardDescription>
              Interval pengiriman titik GPS, toleransi keterlambatan, dan ambang batas mangkir berlaku untuk pemantauan tim sales.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Link
              to="/admin/pengaturan?tab=gps"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs font-semibold text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atur Parameter GPS & Rute</span>
            </Link>
            {canManageUsers && (
              <Link
                to="/admin/pengguna"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]"
              >
                <span>Buka Direktori Pengguna Lengkap</span>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
