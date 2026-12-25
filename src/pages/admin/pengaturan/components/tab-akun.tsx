import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  useToast,
} from '@/components';
import {
  InstallAppGuideModal,
  usePWAInstall,
} from '@/components/shared/pwa-provider';
import { PWA_APP_CONFIGS, type PwaAppKey } from '@/lib/pwa/pwa-config';
import {
  adminFetch,
  clearClientAdminToken,
  storeClientAdminToken,
} from '@/lib/keamanan/admin-session-client';
import { MIN_ADMIN_PASSWORD_LENGTH } from '@/lib/keamanan/admin-permissions';
import { setDevSandboxSession } from '@/lib/dev-sandbox/sandbox-config';
import { resolveClientLogoutUrl } from '@/lib/keamanan/logout-redirect';
import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import { clearSavedAppRoute } from '@/lib/utilitas/route-persistence';
import { cn } from '@/lib/utilitas/cn';
import type { PeranAdmin } from '@/types/domain';

export interface TabAkunUser {
  id: string;
  email: string;
  username?: string;
  nama: string;
  role: PeranAdmin;
  aktif: boolean;
  gasUrl?: string;
  createdAtIso: string;
}

export interface TabAkunProps {
  user: TabAkunUser;
  workerLinked: boolean | null;
  infraLoading: boolean;
  canManageUsers: boolean;
  canReadAudit: boolean;
  onUserNameUpdated: (nextName: string) => void;
  onProfileUpdated?: (patch: {
    nama: string;
    username?: string;
    gasUrl?: string;
  }) => void;
}

const ROLE_LABEL: Record<PeranAdmin, string> = {
  sales: 'Sales Lapangan',
  viewer: 'Viewer',
  editor: 'Editor',
  admin: 'Manajer / Admin',
  super_admin: 'Direktur / Super Admin',
  developer: 'Developer GMS (Internal)',
};

function computePasswordStrength(password: string): {
  label: string;
  level: 0 | 1 | 2 | 3 | 4;
  barClass: string;
} {
  if (!password) {
    return { label: 'Belum diisi', level: 0, barClass: 'bg-[var(--warna-border)]' };
  }
  let score = 0;
  if (password.length >= MIN_ADMIN_PASSWORD_LENGTH) score += 1;
  if (password.length >= 16) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { label: 'Lemah', level: 1, barClass: 'bg-[var(--warna-error)]' };
  if (score === 2) return { label: 'Cukup', level: 2, barClass: 'bg-[var(--warna-aksen-emas)]' };
  if (score === 3) return { label: 'Kuat', level: 3, barClass: 'bg-[var(--warna-sukses)]' };
  return { label: 'Sangat Kuat', level: 4, barClass: 'bg-[var(--warna-sukses)]' };
}

export function TabAkun({
  user,
  workerLinked,
  infraLoading,
  canManageUsers,
  canReadAudit,
  onUserNameUpdated,
  onProfileUpdated,
}: TabAkunProps) {
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [namaInput, setNamaInput] = useState(user.nama);
  const [usernameInput, setUsernameInput] = useState(user.username ?? '');
  const [gasUrlInput, setGasUrlInput] = useState(user.gasUrl ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const strength = useMemo(() => computePasswordStrength(newPassword), [newPassword]);
  const initials = useMemo(() => {
    const parts = (user.nama || user.email).trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'GM';
  }, [user.nama, user.email]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const clean = namaInput.trim();
    if (clean.length < 2) {
      pushToast({
        status: 'error',
        title: 'Nama Tidak Valid',
        description: 'Nama tampilan minimal 2 karakter.',
      });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await adminFetch('/api/admin/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'update_profile',
          nama: clean,
          ...(usernameInput.trim()
            ? { username: usernameInput.trim().toLowerCase() }
            : {}),
          gasUrl: gasUrlInput.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        token?: string;
        user?: { nama?: string; username?: string; gasUrl?: string };
      } | null;

      if (!res.ok || !data?.ok) {
        pushToast({
          status: 'error',
          title: 'Gagal Memperbarui Profil',
          description: data?.message || 'Terjadi kesalahan saat menyimpan profil.',
        });
        return;
      }

      if (data.token) {
        storeClientAdminToken(data.token);
      }
      const nextName = data.user?.nama || clean;
      const nextUsername = data.user?.username ?? (usernameInput.trim().toLowerCase() || undefined);
      const nextGasUrl = data.user?.gasUrl ?? '';
      setNamaInput(nextName);
      if (data.user?.username) {
        setUsernameInput(data.user.username);
      }
      setGasUrlInput(nextGasUrl);
      onUserNameUpdated(nextName);
      onProfileUpdated?.({
        nama: nextName,
        username: nextUsername,
        gasUrl: nextGasUrl || undefined,
      });
      pushToast({
        status: 'sukses',
        title: 'Profil Diperbarui',
        description: data.message || 'Profil akun dan URL GAS berhasil disimpan.',
      });
    } catch {
      pushToast({
        status: 'error',
        title: 'Koneksi Gagal',
        description: 'Tidak dapat menghubungi server untuk memperbarui profil.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      pushToast({
        status: 'error',
        title: 'Kata Sandi Lama Diperlukan',
        description: 'Masukkan kata sandi saat ini terlebih dahulu.',
      });
      return;
    }
    if (newPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
      pushToast({
        status: 'error',
        title: 'Kata Sandi Terlalu Pendek',
        description: `Kata sandi baru minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast({
        status: 'error',
        title: 'Konfirmasi Tidak Sama',
        description: 'Ulangi kata sandi baru dengan tepat.',
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await adminFetch('/api/admin/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'change_password',
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        workerLinked?: boolean;
      } | null;

      if (!res.ok || !data?.ok) {
        pushToast({
          status: 'error',
          title: 'Gagal Mengganti Kata Sandi',
          description: data?.message || 'Periksa kembali kata sandi saat ini Anda.',
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      pushToast({
        status: data.workerLinked ? 'info' : 'sukses',
        title: 'Kata Sandi Diperbarui',
        description: data.message || 'Kata sandi akun berhasil diganti.',
      });
    } catch {
      pushToast({
        status: 'error',
        title: 'Koneksi Gagal',
        description: 'Tidak dapat menghubungi server untuk mengganti kata sandi.',
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleConfirmLogout() {
    setLoggingOut(true);
    let serverRedirectTo: string | null = null;
    try {
      const resp = await adminFetch('/api/admin/logout', { method: 'POST' });
      const payload = (await resp.json().catch(() => null)) as {
        redirectTo?: string;
      } | null;
      if (payload && typeof payload.redirectTo === 'string') {
        serverRedirectTo = payload.redirectTo;
      }
    } catch {
      // Tetap lanjutkan pembersihan sesi sisi klien
    } finally {
      setDevSandboxSession(null);
      clearClientAdminToken();
      clearSavedAppRoute();
      d1RealtimeCache.clearAll();
      setLoggingOut(false);
      setLogoutModalOpen(false);
      const targetUrl = resolveClientLogoutUrl(
        typeof window !== 'undefined' ? window.location.hostname : '',
        serverRedirectTo,
      );
      if (typeof window !== 'undefined') {
        window.location.replace(targetUrl);
      } else {
        navigate('/auth', { replace: true });
      }
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
      {/* Profil Pengguna */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Identitas &amp; Profil Akun</span>
          </CardTitle>
          <CardDescription>
            Perbarui nama tampilan yang tercatat pada riwayat aktivitas portal internal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-3.5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--warna-aksen-emas)]/40 bg-[var(--warna-aksen-emas-bg)]/15 text-sm font-bold text-[var(--warna-aksen-emas)]">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--warna-teks-utama)]">
                {user.nama}
              </p>
              <p className="truncate text-xs text-[var(--warna-teks-muted)]">
                {user.username ? (
                  <span className="mr-1.5 font-mono font-medium text-[var(--warna-aksen-emas)]">
                    @{user.username}
                  </span>
                ) : null}
                <span>{user.email}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <Badge variant="accent">{ROLE_LABEL[user.role]}</Badge>
                {infraLoading ? (
                  <span className="text-[11px] text-[var(--warna-teks-muted)]">
                    Memeriksa sesi...
                  </span>
                ) : workerLinked ? (
                  <Badge variant="success">Cloud Worker Aktif</Badge>
                ) : (
                  <Badge variant="warning">Sesi Lokal</Badge>
                )}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <Input
              label="Nama Tampilan"
              name="nama"
              value={namaInput}
              onChange={(e) => setNamaInput(e.target.value)}
              placeholder="Nama lengkap akun"
              autoComplete="name"
              required
            />
            <Input
              label="Username (Login)"
              name="username"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value.toLowerCase())}
              placeholder="Contoh: sales.budi atau dir.harry"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              hint={`Gunakan username ini atau email untuk masuk. Peran akun otomatis mengarahkan ke ${
                user.role === 'developer'
                  ? 'Portal Developer (/developer)'
                  : user.role === 'sales'
                    ? 'Portal Sales (/sales)'
                    : 'Portal Manajemen (/admin)'
              }.`}
            />
            <Input
              label="Email Akun (Tetap)"
              name="email"
              type="email"
              value={user.email}
              disabled
              readOnly
            />
            <Input
              label="URL GAS (Google Apps Script)"
              name="gasUrl"
              type="url"
              value={gasUrlInput}
              onChange={(e) => setGasUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              autoCapitalize="none"
              spellCheck={false}
              hint="Opsional. Digunakan khusus akun ini untuk kirim email, integrasi Drive, atau otomasi Google Apps Script. Kosongkan untuk menghapus."
            />
            <div className="flex items-center justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={
                  savingProfile ||
                  (namaInput.trim() === user.nama &&
                    usernameInput.trim().toLowerCase() ===
                      (user.username ?? '').toLowerCase() &&
                    gasUrlInput.trim() === (user.gasUrl ?? ''))
                }
                data-testid="settings-save-profile"
              >
                {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Keamanan & Ganti Kata Sandi */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Ganti Kata Sandi</span>
          </CardTitle>
          <CardDescription>
            Gunakan kombinasi huruf besar, kecil, angka, dan simbol minimal {MIN_ADMIN_PASSWORD_LENGTH} karakter.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <div className="relative">
              <Input
                label="Kata Sandi Saat Ini"
                name="currentPassword"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Masukkan kata sandi lama"
                required
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showCurrent ? 'Sembunyikan kata sandi saat ini' : 'Tampilkan kata sandi saat ini'}
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-2.5 bottom-2.5 cursor-pointer text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="relative">
              <Input
                label={`Kata Sandi Baru (Min. ${MIN_ADMIN_PASSWORD_LENGTH} karakter)`}
                name="newPassword"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Masukkan kata sandi baru"
                required
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showNew ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2.5 bottom-2.5 cursor-pointer text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {newPassword && (
              <div className="space-y-1">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((idx) => (
                    <span
                      key={idx}
                      className={cn(
                        'h-1.5 rounded-full transition-colors',
                        idx <= strength.level ? strength.barClass : 'bg-[var(--warna-border)]',
                      )}
                    />
                  ))}
                </div>
                <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                  Kekuatan sandi:{' '}
                  <span className="text-[var(--warna-teks-utama)]">{strength.label}</span>
                </p>
              </div>
            )}

            <div className="relative">
              <Input
                label="Konfirmasi Kata Sandi Baru"
                name="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Ulangi kata sandi baru"
                required
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showConfirm ? 'Sembunyikan konfirmasi sandi' : 'Tampilkan konfirmasi sandi'}
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2.5 bottom-2.5 cursor-pointer text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="flex items-center justify-end pt-1">
              <Button
                type="submit"
                size="sm"
                disabled={savingPassword}
                data-testid="settings-save-password"
              >
                {savingPassword ? 'Memproses...' : 'Perbarui Kata Sandi'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Akses & Kontrol Sesi */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Hak Akses &amp; Tautan Cepat</span>
          </CardTitle>
          <CardDescription>
            Status otorisasi akun Anda dan pintasan ke pengelolaan pengguna maupun log keamanan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
              <dt className="text-[11px] text-[var(--warna-teks-muted)]">ID Akun</dt>
              <dd className="mt-1 truncate font-mono text-xs text-[var(--warna-teks-utama)]">
                {user.id}
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
              <dt className="text-[11px] text-[var(--warna-teks-muted)]">Status Akun</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--warna-sukses)]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{user.aktif ? 'Aktif & Terverifikasi' : 'Nonaktif'}</span>
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            {canManageUsers && (
              <Link
                to="/admin/pengguna"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Kelola Pengguna &amp; Peran
              </Link>
            )}
            {canReadAudit && (
              <Link
                to="/admin/audit-log"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Lihat Audit Log
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Status Aplikasi Perangkat (Per-Varian PWA) */}
      <PwaInstallStatusCard userRole={user.role} />

      {/* Keluar / Logout */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LogOut className="h-4 w-4 text-[var(--warna-error)]" aria-hidden="true" />
            <span className="text-[var(--warna-error)]">Sesi &amp; Keluar Akun</span>
          </CardTitle>
          <CardDescription>
            Mengakhiri sesi aktif di perangkat ini dan membersihkan token autentikasi lokal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={() => setLogoutModalOpen(true)}
            data-testid="settings-logout-trigger"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Keluar dari Akun</span>
          </Button>
        </CardContent>
      </Card>

      <Modal
        open={logoutModalOpen}
        onClose={() => !loggingOut && setLogoutModalOpen(false)}
        title="Konfirmasi Keluar Akun"
        description="Sesi Anda pada perangkat ini akan dicabut dan Anda harus masuk kembali untuk mengakses panel admin."
        showCloseButton
        closeOnBackdrop
        footer={
          <Button
            type="button"
            variant="danger"
            className="w-full"
            disabled={loggingOut}
            onClick={handleConfirmLogout}
            data-testid="settings-logout-confirm"
          >
            {loggingOut ? 'Mengakhiri sesi...' : 'Ya, Keluar Sekarang'}
          </Button>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
          Pastikan seluruh perubahan dokumen atau formulir telah disimpan sebelum keluar.
        </p>
      </Modal>
    </div>
  );
}

function PwaInstallStatusCard({ userRole }: { userRole: PeranAdmin }) {
  const {
    currentApp,
    isStandalone,
    isAppInstalled,
    isAppInstallable,
    shouldShowInstallFor,
    install,
  } = usePWAInstall();
  const [guideAppKey, setGuideAppKey] = useState<PwaAppKey | null>(null);

  const visibleAppKeys: PwaAppKey[] =
    userRole === 'sales'
      ? ['sales']
      : userRole === 'developer'
        ? ['developer', 'admin', 'sales']
        : ['admin', 'sales'];

  return (
    <>
      <Card className="lg:col-span-12" data-testid="settings-pwa-status-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Status Aplikasi di Perangkat</span>
          </CardTitle>
          <CardDescription>
            {isStandalone
              ? `Saat ini Anda membuka ${currentApp.name} langsung dari aplikasi terpasang.`
              : 'Status pemasangan masing-masing versi aplikasi di perangkat ini.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-[var(--warna-border)] p-0">
          {visibleAppKeys.map((key) => {
            const cfg = PWA_APP_CONFIGS[key];
            const installed = isAppInstalled(key);
            const showInstallAction = shouldShowInstallFor(key);
            const installable = isAppInstallable(key);
            return (
              <div
                key={key}
                data-testid={`pwa-status-row-${key}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                      {cfg.name}
                    </p>
                    <Badge variant={installed ? 'success' : 'warning'}>
                      {installed ? 'Terpasang' : 'Belum terpasang'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--warna-teks-muted)]">
                    {installed
                      ? isStandalone && currentApp.key === key
                        ? 'Sedang berjalan sebagai aplikasi mandiri.'
                        : `${cfg.shortName} sudah terpasang di perangkat ini.`
                      : cfg.installSubtitle}
                  </p>
                </div>
                {showInstallAction && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid={`settings-pwa-install-${key}`}
                    onClick={() => {
                      if (installable) {
                        void install(key);
                        return;
                      }
                      setGuideAppKey(key);
                    }}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{cfg.installLabel}</span>
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
      <InstallAppGuideModal
        open={guideAppKey !== null}
        onClose={() => setGuideAppKey(null)}
        appKey={guideAppKey ?? undefined}
      />
    </>
  );
}
