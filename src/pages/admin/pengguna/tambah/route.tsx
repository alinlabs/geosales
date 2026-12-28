import { useState } from 'react';
import { Form, redirect, useActionData, useNavigation } from 'react-router';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Button,
  Card,
  Input,
  Select,
} from '@/components';
import {
  createAdminUserWithWorkerSync,
  fetchMitraPerusahaanList,
} from '@/lib/cloudflare/admin-directory-client';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminAction,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { MIN_ADMIN_PASSWORD_LENGTH } from '@/lib/keamanan/admin-permissions';
import {
  ROLE_METADATA,
  getRoleMeta,
} from '@/lib/keamanan/audit-and-role-helpers';
import {
  ROLE_USERNAME_META,
  suggestUsernameFromNameAndRole,
} from '@/lib/keamanan/username-helpers';
import type { PeranAdmin } from '@/types/domain';

export function meta() {
  return adminNoIndexMeta('Tambah Akun');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'users:manage');
  const mitraRes = await fetchMitraPerusahaanList({ request, session });
  return {
    user: session.user,
    mitraList: mitraRes.mitraList,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const gate = requireAdminAction(request, 'users:manage');
  if (!gate.ok) {
    return { ok: false, message: gate.message };
  }

  const form = await request.formData();
  const res = await createAdminUserWithWorkerSync({
    request,
    session: gate.session,
    mitraId: String(form.get('mitraId') ?? ''),
    nama: String(form.get('nama') ?? ''),
    email: String(form.get('email') ?? ''),
    username: String(form.get('username') ?? ''),
    password: String(form.get('password') ?? ''),
    role: String(form.get('role') ?? 'editor') as PeranAdmin,
    gasUrl: String(form.get('gasUrl') ?? ''),
  });

  if (!res.ok) {
    return { ok: false, message: res.message };
  }

  const createdLabel = res.user.username
    ? `@${res.user.username} (${res.user.email})`
    : res.user.email;
  return redirect(
    `/admin/pengguna?created=${encodeURIComponent(createdLabel)}`,
    { headers: adminNoIndexHeaders() },
  );
}

const ROLE_OPTIONS = ROLE_METADATA.map((item) => ({
  value: item.role,
  label: item.label,
}));

export default function AdminPenggunaTambahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, mitraList } = loaderData;
  const actionData = useActionData<{ ok: boolean; message: string }>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state !== 'idle';

  const [mitraId, setMitraId] = useState(user.mitraId || 'mitra-gmg');
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState<PeranAdmin>('sales');
  const [username, setUsername] = useState('');
  const [usernameManual, setUsernameManual] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const mitraOptions = mitraList.map((m) => ({
    value: m.id,
    label: m.kodeMitra ? `${m.kodeMitra} — ${m.namaMitra}` : m.namaMitra,
  }));

  const formId = 'form-pengguna-tambah';
  const roleMeta = getRoleMeta(selectedRole);
  const roleUsernameMeta = ROLE_USERNAME_META[selectedRole];

  function updateAutoUsername(nextNama: string, nextRole: PeranAdmin, nextEmail: string) {
    if (usernameManual) return;
    if (!nextNama.trim() && !nextEmail.trim()) {
      setUsername('');
      return;
    }
    setUsername(suggestUsernameFromNameAndRole(nextNama, nextRole, nextEmail));
  }

  function handleRegenerateUsername() {
    setUsernameManual(false);
    setUsername(suggestUsernameFromNameAndRole(nama, selectedRole, email));
  }

  return (
    <AdminLayout
      user={user}
      backHref="/admin/pengguna"
      backLabel="Kembali ke Pengguna & Peran"
      title="Tambah Akun"
      subtitle="Akun tim baru"
      fullWidth
      bottomBar={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="sm"
          isLoading={isSubmitting}
          className="w-full justify-center"
          data-testid="pengguna-tambah-submit"
        >
          Buat Akun
        </Button>
      }
    >
      <div className="w-full space-y-4">
        {actionData && !actionData.ok && (
          <Alert variant="error">{actionData.message}</Alert>
        )}

        <Card className="p-5 sm:p-6">
          <Form id={formId} method="post" className="space-y-5">
            <Select
              label="Mitra Perusahaan (Tenant)"
              name="mitraId"
              value={mitraId}
              onChange={(e) => setMitraId(e.target.value)}
              options={mitraOptions}
              hint="Akun ini hanya akan membaca & menyimpan data milik perusahaan yang dipilih."
            />
            <Input
              label="Nama Lengkap"
              name="nama"
              value={nama}
              onChange={(e) => {
                const nextNama = e.target.value;
                setNama(nextNama);
                updateAutoUsername(nextNama, selectedRole, email);
              }}
              required
              placeholder="Contoh: Budi Santoso"
            />
            <Input
              label="Email Resmi"
              name="email"
              type="email"
              value={email}
              onChange={(e) => {
                const nextEmail = e.target.value;
                setEmail(nextEmail);
                updateAutoUsername(nama, selectedRole, nextEmail);
              }}
              required
              placeholder="budi@pt-gmg.com"
            />

            <div className="space-y-2">
              <Select
                label="Peran Akses"
                name="role"
                value={selectedRole}
                onChange={(e) => {
                  const nextRole = e.target.value as PeranAdmin;
                  setSelectedRole(nextRole);
                  updateAutoUsername(nama, nextRole, email);
                }}
                options={ROLE_OPTIONS}
              />
              <p className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] px-3 py-2 text-xs text-[var(--warna-teks-sekunder)]">
                {roleMeta.description} · Tujuan login otomatis:{' '}
                <strong>
                  {roleUsernameMeta.portalLabel} ({roleUsernameMeta.targetPath})
                </strong>
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    label="Username (Login)"
                    name="username"
                    value={username}
                    onChange={(e) => {
                      setUsernameManual(true);
                      setUsername(e.target.value.toLowerCase());
                    }}
                    placeholder={`${roleUsernameMeta.prefix}.nama`}
                    required
                    autoCapitalize="none"
                    spellCheck={false}
                    hint={`Otomatis diawali "${roleUsernameMeta.prefix}." sesuai peran. Bisa diubah sesuai kebutuhan (huruf kecil, angka, titik, underscore, strip).`}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerateUsername}
                  className="mb-[22px] shrink-0"
                  title="Buat ulang username sesuai nama & peran"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Otomatis</span>
                </Button>
              </div>
            </div>

            <div className="relative">
              <Input
                label="Kata Sandi Awal"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={MIN_ADMIN_PASSWORD_LENGTH}
                hint={`Minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`}
              />
              <button
                type="button"
                aria-label={
                  showPassword
                    ? 'Sembunyikan kata sandi'
                    : 'Tampilkan kata sandi'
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

            <Input
              label="URL GAS (Google Apps Script) — Opsional"
              name="gasUrl"
              type="url"
              placeholder="https://script.google.com/macros/s/.../exec"
              autoCapitalize="none"
              spellCheck={false}
              hint="Endpoint Google Apps Script khusus akun ini untuk kirim email, Drive, atau integrasi lainnya. Boleh dikosongkan dan diisi nanti."
            />
          </Form>
        </Card>
      </div>
    </AdminLayout>
  );
}
