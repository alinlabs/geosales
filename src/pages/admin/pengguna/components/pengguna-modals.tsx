import { RefreshCw } from 'lucide-react';
import { Button, Input, Modal, Select } from '@/components';
import type { MitraPerusahaanEntry } from '@/lib/cloudflare/admin-directory-client';
import { MIN_ADMIN_PASSWORD_LENGTH } from '@/lib/keamanan/admin-permissions';
import {
  canMutateTargetUser,
  getRoleMeta,
  type AdminUserDirectoryEntry,
} from '@/lib/keamanan/audit-and-role-helpers';
import {
  ROLE_USERNAME_META,
  suggestUsernameFromNameAndRole,
} from '@/lib/keamanan/username-helpers';
import type { PeranAdmin } from '@/types/domain';

export interface PenggunaModalsProps {
  actor: AdminUserDirectoryEntry | { id: string; role: PeranAdmin; nama: string; email: string };
  users: AdminUserDirectoryEntry[];
  roleSelectOptions: Array<{ value: PeranAdmin; label: string }>;
  mitraOptions: Array<{ value: string; label: string }>;
  isBusy: boolean;
  isSubmitting: boolean;
  editingUser: AdminUserDirectoryEntry | null;
  setEditingUser: (v: AdminUserDirectoryEntry | null) => void;
  editMitraId: string;
  setEditMitraId: (v: string) => void;
  editNama: string;
  setEditNama: (v: string) => void;
  editUsername: string;
  setEditUsername: (v: string) => void;
  editRole: PeranAdmin;
  setEditRole: (v: PeranAdmin) => void;
  editGasUrl: string;
  setEditGasUrl: (v: string) => void;
  editPassword: string;
  setEditPassword: (v: string) => void;
  onSubmitEdit: () => void;
  deletingUser: AdminUserDirectoryEntry | null;
  setDeletingUser: (v: AdminUserDirectoryEntry | null) => void;
  onConfirmDelete: () => void;
  mitraModalOpen: boolean;
  setMitraModalOpen: (v: boolean) => void;
  editingMitra: MitraPerusahaanEntry | null;
  mitraFormId: string;
  setMitraFormId: (v: string) => void;
  mitraFormKode: string;
  setMitraFormKode: (v: string) => void;
  mitraFormNama: string;
  setMitraFormNama: (v: string) => void;
  mitraFormStatus: string;
  setMitraFormStatus: (v: string) => void;
  mitraFormFolderMgmt: string;
  setMitraFormFolderMgmt: (v: string) => void;
  mitraFormFolderSales: string;
  setMitraFormFolderSales: (v: string) => void;
  mitraFormEmail: string;
  setMitraFormEmail: (v: string) => void;
  mitraFormPic: string;
  setMitraFormPic: (v: string) => void;
  onSubmitMitra: () => void;
  deletingMitra: MitraPerusahaanEntry | null;
  setDeletingMitra: (v: MitraPerusahaanEntry | null) => void;
  onConfirmDeleteMitra: () => void;
}

export function PenggunaModals(p: PenggunaModalsProps) {
  const {
    actor, users, roleSelectOptions, mitraOptions, isBusy, isSubmitting,
    editingUser, setEditingUser, editMitraId, setEditMitraId, editNama, setEditNama,
    editUsername, setEditUsername, editRole, setEditRole, editGasUrl, setEditGasUrl,
    editPassword, setEditPassword, onSubmitEdit, deletingUser, setDeletingUser,
    onConfirmDelete, mitraModalOpen, setMitraModalOpen, editingMitra,
    mitraFormId, setMitraFormId, mitraFormKode, setMitraFormKode, mitraFormNama, setMitraFormNama,
    mitraFormStatus, setMitraFormStatus, mitraFormFolderMgmt, setMitraFormFolderMgmt,
    mitraFormFolderSales, setMitraFormFolderSales, mitraFormEmail, setMitraFormEmail,
    mitraFormPic, setMitraFormPic, onSubmitMitra, deletingMitra, setDeletingMitra,
    onConfirmDeleteMitra,
  } = p;

  return (
    <>
      <Modal
        open={Boolean(editingUser)}
        onClose={() => !isBusy && setEditingUser(null)}
        title="Edit Akun & Peran"
        description={editingUser ? editingUser.email : undefined}
        size="sm"
        showCloseButton
        closeOnBackdrop={!isBusy}
        footer={
          <Button
            type="button"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            onClick={onSubmitEdit}
            data-testid="pengguna-edit-submit"
          >
            Simpan Perubahan
          </Button>
        }
      >
        {editingUser && (
          <div className="space-y-4">
            <Select
              label="Mitra Perusahaan (Tenant)"
              value={editMitraId}
              onChange={(e) => setEditMitraId(e.target.value)}
              options={mitraOptions}
              hint="Menentukan isolasi data & folder Google Drive yang diakses akun ini."
            />
            <Input
              label="Nama Lengkap"
              value={editNama}
              onChange={(e) => setEditNama(e.target.value)}
              placeholder="Nama lengkap anggota tim"
            />
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  label="Username (Login)"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value.toLowerCase())}
                  placeholder={`${ROLE_USERNAME_META[editRole].prefix}.nama`}
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="mb-px shrink-0"
                aria-label="Buat username sesuai nama dan peran"
                onClick={() =>
                  setEditUsername(
                    suggestUsernameFromNameAndRole(editNama, editRole, editingUser.email),
                  )
                }
                title="Buat username sesuai nama & peran"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
            <Select
              label="Peran Akses"
              value={editRole}
              disabled={
                !canMutateTargetUser({
                  actor,
                  target: editingUser,
                  allUsers: users,
                  action: 'update',
                  nextRole: 'editor',
                }).allowed
              }
              onChange={(e) => setEditRole(e.target.value as PeranAdmin)}
              options={roleSelectOptions}
              hint={`${getRoleMeta(editRole).description} · Tujuan login: ${ROLE_USERNAME_META[editRole].portalLabel} (${ROLE_USERNAME_META[editRole].targetPath})`}
            />
            <Input
              label="URL GAS (Google Apps Script) — Opsional"
              type="url"
              value={editGasUrl}
              onChange={(e) => setEditGasUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              autoCapitalize="none"
              spellCheck={false}
              hint="Endpoint Google Apps Script akun ini untuk kirim email, Drive, atau integrasi lainnya. Kosongkan untuk menghapus."
            />
            <Input
              label="Reset Kata Sandi (Opsional)"
              type="password"
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="Kosongkan jika tidak diubah"
              hint={`Jika diisi, minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`}
            />
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deletingUser)}
        onClose={() => !isBusy && setDeletingUser(null)}
        title="Hapus Akun Pengguna?"
        description={
          deletingUser
            ? `Akun ${deletingUser.email} akan dihapus dan seluruh sesinya dicabut.`
            : undefined
        }
        size="sm"
        showCloseButton
        closeOnBackdrop={!isBusy}
        footer={
          <Button
            type="button"
            variant="danger"
            className="w-full"
            isLoading={isSubmitting}
            onClick={onConfirmDelete}
            data-testid="pengguna-delete-confirm"
          >
            Ya, Hapus Akun
          </Button>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
          Pastikan tidak ada kebutuhan akses aktif untuk akun ini. Tindakan penghapusan akan dicatat pada Audit Log.
        </p>
      </Modal>

      <Modal
        open={mitraModalOpen}
        onClose={() => !isBusy && setMitraModalOpen(false)}
        title={editingMitra ? 'Edit Mitra & Folder G-Drive' : 'Tambah Mitra Perusahaan'}
        description={
          editingMitra
            ? `ID Tenant: ${editingMitra.id}`
            : 'Daftarkan perusahaan klien baru untuk isolasi multi-tenant di database D1.'
        }
        size="md"
        showCloseButton
        closeOnBackdrop={!isBusy}
        footer={
          <Button
            type="button"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            onClick={onSubmitMitra}
            data-testid="mitra-modal-submit"
          >
            {editingMitra ? 'Simpan Perubahan' : 'Daftarkan Mitra'}
          </Button>
        }
      >
        <div className="space-y-4">
          {!editingMitra && (
            <Input
              label="ID Tenant (Opsional)"
              value={mitraFormId}
              onChange={(e) => setMitraFormId(e.target.value.toLowerCase())}
              placeholder="Contoh: mitra-abc"
              hint="Huruf kecil, angka, tanda hubung/underscore. Kosongkan untuk dibuat otomatis."
            />
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Kode Mitra"
              value={mitraFormKode}
              onChange={(e) => setMitraFormKode(e.target.value.toUpperCase())}
              placeholder="Contoh: ABC"
            />
            <div className="sm:col-span-2">
              <Input
                label="Nama Perusahaan"
                value={mitraFormNama}
                onChange={(e) => setMitraFormNama(e.target.value)}
                placeholder="PT Contoh Mitra Nusantara"
                required
              />
            </div>
          </div>
          <Input
            label="Folder ID Google Drive — Management"
            value={mitraFormFolderMgmt}
            onChange={(e) => setMitraFormFolderMgmt(e.target.value)}
            placeholder="Tempel ID folder atau URL folder Google Drive"
            hint="Diakses oleh Admin, Editor, Viewer, dan Super Admin perusahaan ini."
          />
          <Input
            label="Folder ID Google Drive — Sales"
            value={mitraFormFolderSales}
            onChange={(e) => setMitraFormFolderSales(e.target.value)}
            placeholder="Tempel ID folder atau URL folder Google Drive"
            hint="Satu-satunya folder yang dapat diakses akun Sales; Admin juga bisa membukanya."
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Email Perusahaan"
              type="email"
              value={mitraFormEmail}
              onChange={(e) => setMitraFormEmail(e.target.value)}
              placeholder="admin@mitra.co.id"
            />
            <Input
              label="PIC / Kontak"
              value={mitraFormPic}
              onChange={(e) => setMitraFormPic(e.target.value)}
              placeholder="Nama penanggung jawab"
            />
          </div>
          {editingMitra && (
            <Select
              label="Status Kemitraan"
              value={mitraFormStatus}
              onChange={(e) => setMitraFormStatus(e.target.value)}
              options={[
                { value: 'aktif', label: 'Aktif' },
                { value: 'negosiasi', label: 'Negosiasi / Onboarding' },
                { value: 'nonaktif', label: 'Nonaktif' },
              ]}
            />
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(deletingMitra)}
        onClose={() => !isBusy && setDeletingMitra(null)}
        title="Hapus Mitra Perusahaan?"
        description={
          deletingMitra
            ? `Mitra "${deletingMitra.namaMitra}" (${deletingMitra.id}) akan dihapus dari daftar tenant.`
            : undefined
        }
        size="sm"
        showCloseButton
        closeOnBackdrop={!isBusy}
        footer={
          <Button
            type="button"
            variant="danger"
            className="w-full"
            isLoading={isSubmitting}
            onClick={onConfirmDeleteMitra}
            data-testid="mitra-delete-confirm"
          >
            Ya, Hapus Mitra
          </Button>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
          Pastikan tidak ada pengguna aktif atau data operasional penting yang masih terikat pada tenant ini.
        </p>
      </Modal>
    </>
  );
}
