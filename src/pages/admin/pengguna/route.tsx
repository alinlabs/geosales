import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  useFetcher,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Plus } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Button,
  Select,
  useToast,
} from '@/components';
import {
  fetchAdminUsersDirectory,
  fetchMitraPerusahaanList,
  type MitraPerusahaanEntry,
} from '@/lib/cloudflare/admin-directory-client';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  ROLE_METADATA,
  buildRolePermissionMatrix,
  canMutateTargetUser,
  getRoleMeta,
  type AdminUserDirectoryEntry,
} from '@/lib/keamanan/audit-and-role-helpers';
import { suggestUsernameFromNameAndRole } from '@/lib/keamanan/username-helpers';
import { cn } from '@/lib/utilitas/cn';
import type { PeranAdmin } from '@/types/domain';
import { penggunaRouteAction } from './pengguna-action.server';
import {
  PenggunaMatrixTab,
  PenggunaMitraTab,
} from './components/pengguna-secondary-tabs';
import { PenggunaModals } from './components/pengguna-modals';
import { PenggunaDirectoryList } from './components/pengguna-directory-list';

export function meta() {
  return adminNoIndexMeta('Pengguna & Peran', {
    description:
      'Pengelolaan akun tim internal, pembagian peran akses, status aktif, serta matriks izin portal admin GMG.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'users:manage');
  const [dir, mitraRes] = await Promise.all([
    fetchAdminUsersDirectory({ request, session }),
    fetchMitraPerusahaanList({ request, session }),
  ]);
  return {
    user: session.user,
    users: dir.users,
    mitraList: mitraRes.mitraList,
    source: dir.source,
    mitraSource: mitraRes.source,
    workerError: dir.workerError || mitraRes.workerError,
  };
}

export { penggunaRouteAction as action };

type PenggunaTabId = 'pengguna' | 'mitra' | 'matriks';

const ROLE_SELECT_OPTIONS = ROLE_METADATA.map((item) => ({
  value: item.role,
  label: item.label,
}));

export default function AdminPenggunaPage({ loaderData }: Route.ComponentProps) {
  const { user, users, mitraList, source, workerError } = loaderData;
  const fetcher = useFetcher<{ ok: boolean; intent?: string; message: string }>();
  const revalidator = useRevalidator();
  const { pushFeedback } = useToast();
  const lastFeedbackRef = useRef<typeof fetcher.data>(undefined);
  const lastAutoSyncRef = useRef(0);

  useEffect(() => {
    const revalidateIfStale = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastAutoSyncRef.current < 30_000) return;
      lastAutoSyncRef.current = Date.now();
      if (revalidator.state === 'idle') revalidator.revalidate();
    };
    window.addEventListener('focus', revalidateIfStale);
    document.addEventListener('visibilitychange', revalidateIfStale);
    return () => {
      window.removeEventListener('focus', revalidateIfStale);
      document.removeEventListener('visibilitychange', revalidateIfStale);
    };
  }, [revalidator]);
  const emittedCreatedRef = useRef<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const createdEmail = searchParams.get('created');

  const rawTab = searchParams.get('tab');
  const activeTab: PenggunaTabId =
    rawTab === 'matriks' ? 'matriks' : rawTab === 'mitra' ? 'mitra' : 'pengguna';

  const [searchText, setSearchText] = useState('');
  const [filterRole, setFilterRole] = useState('semua');
  const [filterAktif, setFilterAktif] = useState('semua');

  const [editingUser, setEditingUser] = useState<AdminUserDirectoryEntry | null>(
    null,
  );
  const [editMitraId, setEditMitraId] = useState('mitra-gmg');
  const [editNama, setEditNama] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<PeranAdmin>('editor');
  const [editGasUrl, setEditGasUrl] = useState('');
  const [editPassword, setEditPassword] = useState('');

  const [deletingUser, setDeletingUser] =
    useState<AdminUserDirectoryEntry | null>(null);

  const [mitraModalOpen, setMitraModalOpen] = useState(false);
  const [editingMitra, setEditingMitra] = useState<MitraPerusahaanEntry | null>(null);
  const [mitraFormId, setMitraFormId] = useState('');
  const [mitraFormKode, setMitraFormKode] = useState('');
  const [mitraFormNama, setMitraFormNama] = useState('');
  const [mitraFormStatus, setMitraFormStatus] = useState('aktif');
  const [mitraFormFolderMgmt, setMitraFormFolderMgmt] = useState('');
  const [mitraFormFolderSales, setMitraFormFolderSales] = useState('');
  const [mitraFormKota, setMitraFormKota] = useState('Indonesia');
  const [mitraFormEmail, setMitraFormEmail] = useState('');
  const [mitraFormPic, setMitraFormPic] = useState('');
  const [mitraFormWa, setMitraFormWa] = useState('');
  const [deletingMitra, setDeletingMitra] = useState<MitraPerusahaanEntry | null>(null);

  const isBusy = fetcher.state !== 'idle' || revalidator.state !== 'idle';

  const permissionMatrix = useMemo(() => buildRolePermissionMatrix(), []);
  const mitraOptions = useMemo(
    () =>
      mitraList.map((m) => ({
        value: m.id,
        label: m.kodeMitra ? `${m.kodeMitra} — ${m.namaMitra}` : m.namaMitra,
      })),
    [mitraList],
  );
  const mitraLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of mitraList) {
      map.set(m.id, m.kodeMitra || m.namaMitra);
    }
    return map;
  }, [mitraList]);

  useEffect(() => {
    if (fetcher.data?.message && fetcher.data !== lastFeedbackRef.current) {
      lastFeedbackRef.current = fetcher.data;
      pushFeedback({
        ok: Boolean(fetcher.data.ok),
        mediaKind: fetcher.data.ok
          ? fetcher.data.intent === 'delete' || fetcher.data.intent === 'mitra_delete'
            ? 'delete'
            : fetcher.data.intent === 'mitra_create'
              ? 'create'
              : 'update'
          : undefined,
        message: fetcher.data.message,
      });
      if (fetcher.data.ok) {
        if (fetcher.data.intent === 'edit') {
          setEditingUser(null);
          setEditPassword('');
        }
        if (fetcher.data.intent === 'delete') {
          setDeletingUser(null);
        }
        if (fetcher.data.intent === 'mitra_create' || fetcher.data.intent === 'mitra_update') {
          setMitraModalOpen(false);
          setEditingMitra(null);
        }
        if (fetcher.data.intent === 'mitra_delete') {
          setDeletingMitra(null);
        }
      }
    }
  }, [fetcher.data, pushFeedback]);

  useEffect(() => {
    if (createdEmail && emittedCreatedRef.current !== createdEmail) {
      emittedCreatedRef.current = createdEmail;
      pushFeedback({
        ok: true,
        mediaKind: 'create',
        title: 'Pengguna Dibuat',
        message: `Akun ${createdEmail} berhasil dibuat.`,
      });
      const next = new URLSearchParams(searchParams);
      next.delete('created');
      setSearchParams(next, { replace: true });
    }
  }, [createdEmail, pushFeedback, searchParams, setSearchParams]);

  const stats = useMemo(() => {
    const byRole: Record<PeranAdmin, number> = {
      super_admin: 0,
      admin: 0,
      editor: 0,
      sales: 0,
      viewer: 0,
      developer: 0,
    };
    let activeCount = 0;
    for (const item of users) {
      byRole[item.role] += 1;
      if (item.aktif) activeCount += 1;
    }
    return {
      total: users.length,
      active: activeCount,
      inactive: users.length - activeCount,
      byRole,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return users.filter((item) => {
      if (filterRole !== 'semua' && item.role !== filterRole) return false;
      if (filterAktif === 'aktif' && !item.aktif) return false;
      if (filterAktif === 'nonaktif' && item.aktif) return false;
      if (!q) return true;
      const roleLabel = getRoleMeta(item.role).label.toLowerCase();
      return (
        item.nama.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.username ?? '').toLowerCase().includes(q) ||
        item.role.toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [users, searchText, filterRole, filterAktif]);

  function handleSwitchTab(tab: PenggunaTabId) {
    const next = new URLSearchParams(searchParams);
    if (tab === 'pengguna') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  }

  function openEditModal(target: AdminUserDirectoryEntry) {
    setEditingUser(target);
    setEditMitraId(target.mitraId || 'mitra-gmg');
    setEditNama(target.nama);
    setEditUsername(
      target.username ||
        suggestUsernameFromNameAndRole(target.nama, target.role, target.email),
    );
    setEditRole(target.role);
    setEditGasUrl(target.gasUrl ?? '');
    setEditPassword('');
  }

  function openCreateMitraModal() {
    setEditingMitra(null);
    setMitraFormId('');
    setMitraFormKode('');
    setMitraFormNama('');
    setMitraFormStatus('aktif');
    setMitraFormFolderMgmt('');
    setMitraFormFolderSales('');
    setMitraFormKota('Indonesia');
    setMitraFormEmail('');
    setMitraFormPic('');
    setMitraFormWa('');
    setMitraModalOpen(true);
  }

  function openEditMitraModal(item: MitraPerusahaanEntry) {
    setEditingMitra(item);
    setMitraFormId(item.id);
    setMitraFormKode(item.kodeMitra);
    setMitraFormNama(item.namaMitra);
    setMitraFormStatus(item.statusKerjasama || 'aktif');
    setMitraFormFolderMgmt(item.folderIdManagement);
    setMitraFormFolderSales(item.folderIdSales);
    setMitraFormKota(item.kotaNegara || 'Indonesia');
    setMitraFormEmail(item.emailPerusahaan);
    setMitraFormPic(item.namaPic);
    setMitraFormWa(item.whatsappPic);
    setMitraModalOpen(true);
  }

  function handleSubmitMitra() {
    const payload: Record<string, string> = {
      intent: editingMitra ? 'mitra_update' : 'mitra_create',
      id: editingMitra ? editingMitra.id : mitraFormId.trim(),
      kodeMitra: mitraFormKode.trim(),
      namaMitra: mitraFormNama.trim(),
      statusKerjasama: mitraFormStatus,
      folderIdManagement: mitraFormFolderMgmt.trim(),
      folderIdSales: mitraFormFolderSales.trim(),
      kotaNegara: mitraFormKota.trim(),
      emailPerusahaan: mitraFormEmail.trim(),
      namaPic: mitraFormPic.trim(),
      whatsappPic: mitraFormWa.trim(),
    };
    fetcher.submit(payload, { method: 'post' });
  }

  function handleConfirmDeleteMitra() {
    if (!deletingMitra) return;
    fetcher.submit(
      { intent: 'mitra_delete', id: deletingMitra.id },
      { method: 'post' },
    );
  }

  function handleRoleChange(target: AdminUserDirectoryEntry, nextRoleRaw: string) {
    const nextRole = nextRoleRaw as PeranAdmin;
    if (nextRole === target.role) return;
    fetcher.submit(
      {
        intent: 'update',
        targetUserId: target.id,
        role: nextRole,
      },
      { method: 'post' },
    );
  }

  function handleToggleActive(target: AdminUserDirectoryEntry) {
    fetcher.submit(
      {
        intent: 'update',
        targetUserId: target.id,
        aktif: target.aktif ? 'false' : 'true',
      },
      { method: 'post' },
    );
  }

  function handleSubmitEdit() {
    if (!editingUser) return;
    const payload: Record<string, string> = {
      intent: 'edit',
      targetUserId: editingUser.id,
      mitraId: editMitraId,
      nama: editNama.trim(),
      username: editUsername.trim().toLowerCase(),
      role: editRole,
      gasUrl: editGasUrl.trim(),
    };
    if (editPassword.trim().length > 0) {
      payload.newPassword = editPassword;
    }
    fetcher.submit(payload, { method: 'post' });
  }

  function handleConfirmDelete() {
    if (!deletingUser) return;
    fetcher.submit(
      {
        intent: 'delete',
        targetUserId: deletingUser.id,
      },
      { method: 'post' },
    );
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Panel Admin', href: '/admin' },
        { label: 'Pengguna & Peran' },
      ]}
      title="Pengguna & Peran"
      subtitle="Akun & hak akses"
      flushContent
      headerSearch={
        activeTab === 'pengguna'
          ? {
              value: searchText,
              onChange: setSearchText,
              placeholder: 'Cari nama, email, atau peran...',
              ariaLabel: 'Cari pengguna admin',
              filters: [
                {
                  id: 'role',
                  label: 'Peran',
                  value: filterRole,
                  defaultValue: 'semua',
                  onChange: setFilterRole,
                  options: [
                    { value: 'semua', label: 'Semua Peran' },
                    ...ROLE_SELECT_OPTIONS,
                  ],
                },
                {
                  id: 'aktif',
                  label: 'Status Akun',
                  value: filterAktif,
                  defaultValue: 'semua',
                  onChange: setFilterAktif,
                  options: [
                    { value: 'semua', label: 'Semua Status' },
                    { value: 'aktif', label: 'Aktif' },
                    { value: 'nonaktif', label: 'Nonaktif' },
                  ],
                },
              ],
              onReset: () => {
                setSearchText('');
                setFilterRole('semua');
                setFilterAktif('semua');
              },
            }
          : undefined
      }
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          {activeTab === 'mitra' ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              aria-label="Tambah Mitra"
              title="Tambah Mitra"
              onClick={openCreateMitraModal}
              data-testid="btn-tambah-mitra"
              className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Tambah Mitra</span>
            </Button>
          ) : (
            <Link
              to="/admin/pengguna/tambah"
              data-testid="btn-tambah-pengguna"
              aria-label="Tambah pengguna"
              title="Tambah pengguna"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] p-0 text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] whitespace-nowrap transition-colors duration-150 hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] sm:w-auto sm:gap-2 sm:px-3"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Tambah</span>
            </Link>
          )}
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Bar Tab Teks Garis Bawah */}
        <nav
          aria-label="Navigasi pengguna dan peran"
          className="shrink-0 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
        >
          <div
            role="tablist"
            aria-orientation="horizontal"
            className="no-scrollbar flex items-center gap-5 overflow-x-auto px-3 sm:gap-7 sm:px-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pengguna'}
              onClick={() => handleSwitchTab('pengguna')}
              data-testid="pengguna-tab-daftar"
              className={cn(
                'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                activeTab === 'pengguna'
                  ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                  : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
              )}
            >
              Daftar Pengguna
              <span className="ml-1.5 text-xs tabular-nums opacity-75">
                ({users.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mitra'}
              onClick={() => handleSwitchTab('mitra')}
              data-testid="pengguna-tab-mitra"
              className={cn(
                'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                activeTab === 'mitra'
                  ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                  : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
              )}
            >
              Mitra Perusahaan
              <span className="ml-1.5 text-xs tabular-nums opacity-75">
                ({mitraList.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'matriks'}
              onClick={() => handleSwitchTab('matriks')}
              data-testid="pengguna-tab-matriks"
              className={cn(
                'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                activeTab === 'matriks'
                  ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                  : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
              )}
            >
              Matriks Peran &amp; Izin
            </button>
          </div>
        </nav>

        <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-6">
            {workerError && (
              <Alert variant="peringatan">
                {workerError.includes('data lokal')
                  ? workerError
                  : `${workerError} Menampilkan daftar akun sesi lokal yang tersedia.`}
              </Alert>
            )}

            {activeTab === 'pengguna' ? (
              <>
                {/* Ringkasan Akun */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                  <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                    <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                      Total Akun
                    </p>
                    <p className="mt-1 text-xl font-bold text-[var(--warna-teks-utama)] tabular-nums">
                      {stats.total}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                    <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                      Aktif
                    </p>
                    <p className="mt-1 text-xl font-bold text-[var(--warna-sukses)] tabular-nums">
                      {stats.active}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                    <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                      Nonaktif
                    </p>
                    <p className="mt-1 text-xl font-bold text-[var(--warna-teks-sekunder)] tabular-nums">
                      {stats.inactive}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                    <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                      Super Admin
                    </p>
                    <p className="mt-1 text-xl font-bold text-[var(--warna-aksen-emas)] tabular-nums">
                      {stats.byRole.super_admin}
                    </p>
                  </div>
                </div>

                <PenggunaDirectoryList
                  actor={user}
                  users={users}
                  filteredUsers={filteredUsers}
                  mitraLabelMap={mitraLabelMap}
                  roleSelectOptions={ROLE_SELECT_OPTIONS}
                  isBusy={isBusy}
                  onRoleChange={handleRoleChange}
                  onOpenEditModal={openEditModal}
                  onToggleActive={handleToggleActive}
                  onRequestDelete={setDeletingUser}
                />

                <p className="text-center text-[11px] text-[var(--warna-teks-muted)]">
                  Sumber direktori:{' '}
                  {source === 'gabungan'
                    ? 'Database cloud (D1) & penyimpanan sesi lokal'
                    : source === 'worker_d1'
                      ? 'Database cloud (D1)'
                      : 'Penyimpanan sesi server lokal'}
                  . Super Admin aktif terakhir dilindungi agar tidak terkunci.
                </p>
              </>
            ) : activeTab === 'mitra' ? (
              <PenggunaMitraTab
                mitraList={mitraList}
                onEditMitra={openEditMitraModal}
                onDeleteMitra={setDeletingMitra}
              />
            ) : (
              <PenggunaMatrixTab
                byRole={stats.byRole}
                permissionMatrix={permissionMatrix}
              />
            )}
          </div>
        </div>
      </div>

      <PenggunaModals
        actor={user}
        users={users}
        roleSelectOptions={ROLE_SELECT_OPTIONS}
        mitraOptions={mitraOptions}
        isBusy={isBusy}
        isSubmitting={fetcher.state !== 'idle'}
        editingUser={editingUser}
        setEditingUser={setEditingUser}
        editMitraId={editMitraId}
        setEditMitraId={setEditMitraId}
        editNama={editNama}
        setEditNama={setEditNama}
        editUsername={editUsername}
        setEditUsername={setEditUsername}
        editRole={editRole}
        setEditRole={setEditRole}
        editGasUrl={editGasUrl}
        setEditGasUrl={setEditGasUrl}
        editPassword={editPassword}
        setEditPassword={setEditPassword}
        onSubmitEdit={handleSubmitEdit}
        deletingUser={deletingUser}
        setDeletingUser={setDeletingUser}
        onConfirmDelete={handleConfirmDelete}
        mitraModalOpen={mitraModalOpen}
        setMitraModalOpen={setMitraModalOpen}
        editingMitra={editingMitra}
        mitraFormId={mitraFormId}
        setMitraFormId={setMitraFormId}
        mitraFormKode={mitraFormKode}
        setMitraFormKode={setMitraFormKode}
        mitraFormNama={mitraFormNama}
        setMitraFormNama={setMitraFormNama}
        mitraFormStatus={mitraFormStatus}
        setMitraFormStatus={setMitraFormStatus}
        mitraFormFolderMgmt={mitraFormFolderMgmt}
        setMitraFormFolderMgmt={setMitraFormFolderMgmt}
        mitraFormFolderSales={mitraFormFolderSales}
        setMitraFormFolderSales={setMitraFormFolderSales}
        mitraFormEmail={mitraFormEmail}
        setMitraFormEmail={setMitraFormEmail}
        mitraFormPic={mitraFormPic}
        setMitraFormPic={setMitraFormPic}
        onSubmitMitra={handleSubmitMitra}
        deletingMitra={deletingMitra}
        setDeletingMitra={setDeletingMitra}
        onConfirmDeleteMitra={handleConfirmDeleteMitra}
      />
    </AdminLayout>
  );
}
