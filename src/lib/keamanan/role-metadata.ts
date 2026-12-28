import {
  canPerformAdminAction,
  type AdminPermissionAction,
  type AdminUserPublic,
} from './admin-permissions.ts';
import type { PeranAdmin } from '../../types/domain.ts';

export interface RoleMetadataItem {
  role: PeranAdmin;
  label: string;
  shortLabel: string;
  description: string;
  badgeVariant: 'warning' | 'accent' | 'success' | 'default';
}

export const ROLE_METADATA: readonly RoleMetadataItem[] = [
  {
    role: 'super_admin',
    label: 'Direktur / Manajemen Utama',
    shortLabel: 'Manajemen',
    description:
      'Akses penuh portal Manajemen: monitoring & rute sales, keuangan, pengguna & peran, pengaturan sistem, serta audit log.',
    badgeVariant: 'warning',
  },
  {
    role: 'admin',
    label: 'Manajemen',
    shortLabel: 'Manajemen',
    description:
      'Akses operasional & pengawasan Manajemen: monitoring kunjungan & sales route, keuangan, publikasi konten, serta audit log.',
    badgeVariant: 'accent',
  },
  {
    role: 'editor',
    label: 'Editor',
    shortLabel: 'Editor',
    description:
      'Dapat membuat dan mengubah catatan, dokumen, data CRM, serta draf konten tanpa hak keuangan atau manajemen sistem.',
    badgeVariant: 'success',
  },
  {
    role: 'sales',
    label: 'Sales Lapangan',
    shortLabel: 'Sales',
    description:
      'Akses khusus Portal Sales: presensi, rute kunjungan, database klien, dan pengajuan harga.',
    badgeVariant: 'success',
  },
  {
    role: 'viewer',
    label: 'Viewer',
    shortLabel: 'Viewer',
    description:
      'Akses baca terbatas pada dashboard, catatan, dokumen, dan progres milestone internal.',
    badgeVariant: 'default',
  },
  {
    role: 'developer',
    label: 'Developer GMS (Internal)',
    shortLabel: 'Developer',
    description:
      'Akses internal Geo Mitra Sales (dev.geosales.my.id) untuk monitoring traffic, log request, kontrol domain, status layanan, dan audit sistem.',
    badgeVariant: 'accent',
  },
];

export function getRoleMeta(role: PeranAdmin): RoleMetadataItem {
  return (
    ROLE_METADATA.find((item) => item.role === role) ??
    ROLE_METADATA[ROLE_METADATA.length - 1]!
  );
}

export interface RoleCapabilityGroup {
  group: string;
  items: ReadonlyArray<{
    action: AdminPermissionAction;
    label: string;
  }>;
}

export const ROLE_CAPABILITY_GROUPS: readonly RoleCapabilityGroup[] = [
  {
    group: 'Akses & Keamanan',
    items: [
      { action: 'dashboard:view', label: 'Akses Dashboard & Pengaturan' },
      { action: 'audit:read', label: 'Lihat Audit Log Aktivitas' },
      { action: 'users:manage', label: 'Kelola Pengguna & Peran' },
      { action: 'settings:manage', label: 'Pengaturan Sistem Lanjutan' },
      { action: 'developer:access', label: 'Akses Portal Developer Internal GMS' },
      { action: 'traffic:read', label: 'Lihat Traffic & Log Request' },
      { action: 'traffic:manage', label: 'Kontrol Mode Pemeliharaan & Traffic' },
    ],
  },
  {
    group: 'Keuangan & Dokumen',
    items: [
      { action: 'finance:read', label: 'Lihat Transaksi & Rencana Keuangan' },
      { action: 'finance:write', label: 'Catat & Ubah Keuangan' },
      { action: 'filing:read', label: 'Lihat Dokumen G-Drive' },
      { action: 'filing:write', label: 'Unggah & Kelola Dokumen G-Drive' },
      { action: 'notes:read', label: 'Lihat Catatan Internal' },
      { action: 'notes:write', label: 'Buat & Ubah Catatan Internal' },
    ],
  },
  {
    group: 'Operasional, Database & CRM',
    items: [
      { action: 'operations:read', label: 'Lihat Milestone & Legalitas' },
      { action: 'operations:write', label: 'Ubah Milestone & Legalitas' },
      { action: 'crm:read_all', label: 'Lihat Seluruh Database Klien/Mitra' },
      { action: 'crm:write', label: 'Tambah & Ubah Database Klien/Mitra' },
      { action: 'pricing:approve', label: 'Setujui Harga & Penawaran' },
    ],
  },
  {
    group: 'Sales & Presensi Lapangan',
    items: [
      { action: 'sales:access', label: 'Akses Portal Kerja Sales' },
      { action: 'presensi:write', label: 'Presensi GPS & Unggah Foto' },
      { action: 'presensi:read_all', label: 'Monitor Presensi Semua Sales' },
      { action: 'rute:write', label: 'Kelola Rute & Check-in Kunjungan' },
    ],
  },
  {
    group: 'Konten & Media',
    items: [
      { action: 'berita:write_draft', label: 'Tulis Draf Berita' },
      { action: 'berita:publish', label: 'Publikasi Berita' },
      { action: 'portofolio:publish', label: 'Publikasi Portofolio' },
      { action: 'media:access_private', label: 'Akses Berkas Privat R2' },
    ],
  },
];

export function buildRolePermissionMatrix() {
  return ROLE_CAPABILITY_GROUPS.map((group) => ({
    group: group.group,
    rows: group.items.map((item) => ({
      action: item.action,
      label: item.label,
      permissions: {
        sales: canPerformAdminAction('sales', item.action),
        viewer: canPerformAdminAction('viewer', item.action),
        editor: canPerformAdminAction('editor', item.action),
        admin: canPerformAdminAction('admin', item.action),
        super_admin: canPerformAdminAction('super_admin', item.action),
        developer: canPerformAdminAction('developer', item.action),
      } satisfies Record<PeranAdmin, boolean>,
    })),
  }));
}

export function canMutateTargetUser(params: {
  actor: Pick<AdminUserPublic, 'id' | 'role'>;
  target: Pick<AdminUserPublic, 'id' | 'role' | 'aktif'>;
  allUsers: ReadonlyArray<Pick<AdminUserPublic, 'id' | 'role' | 'aktif'>>;
  action: 'update' | 'delete';
  nextRole?: PeranAdmin;
  nextAktif?: boolean;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      allowed: false,
      reason: 'Hanya Super Admin yang berhak mengelola akun dan peran.',
    };
  }

  const isSelf = params.actor.id === params.target.id;
  if (params.action === 'delete' && isSelf) {
    return {
      allowed: false,
      reason: 'Anda tidak dapat menghapus akun yang sedang dipakai.',
    };
  }

  if (params.action === 'update' && isSelf && params.nextAktif === false) {
    return {
      allowed: false,
      reason: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = params.allUsers.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  const targetIsActiveSuperAdmin =
    params.target.role === 'super_admin' && params.target.aktif;

  if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
    if (params.action === 'delete') {
      return {
        allowed: false,
        reason: 'Super Admin aktif terakhir tidak dapat dihapus.',
      };
    }
    if (params.nextAktif === false) {
      return {
        allowed: false,
        reason: 'Super Admin aktif terakhir tidak dapat dinonaktifkan.',
      };
    }
    if (params.nextRole && params.nextRole !== 'super_admin') {
      return {
        allowed: false,
        reason: 'Super Admin aktif terakhir tidak dapat diturunkan perannya.',
      };
    }
  }

  return { allowed: true };
}
