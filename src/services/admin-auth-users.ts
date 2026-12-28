import crypto from 'node:crypto';
import {
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
  type AdminUserPublic,
} from '@/lib/keamanan/admin-permissions';
import {
  deriveDefaultUsername,
  normalizeUsername,
  validateUsername,
} from '@/lib/keamanan/username-helpers';
import { normalizeAccountGasUrl } from '@/lib/utilitas/google-workspace';
import { recordAuditLog } from '@/services/audit-log';
import type { PeranAdmin } from '@/types/domain';
import { hashPasswordScrypt, verifyPasswordHash } from './admin-auth-crypto';
import {
  DEFAULT_MITRA_ID,
  revokedSessionIds,
  sessionStore,
  toPublicUser,
  userStore,
  type AdminUserRecord,
} from './admin-auth-store';

export function listAdminUsersForSuperAdmin(): AdminUserPublic[] {
  return userStore.map(toPublicUser);
}

export function createAdminUserBySuperAdmin(params: {
  actor: AdminUserPublic;
  mitraId?: string;
  nama: string;
  email: string;
  username?: string;
  password: string;
  role: PeranAdmin;
  gasUrl?: string;
}):
  | { ok: true; user: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 409; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak membuat akun admin baru.',
    };
  }

  const cleanEmail = params.email.trim().toLowerCase();
  const cleanNama = params.nama.trim();
  if (cleanNama.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      status: 400,
      message: 'Nama dan email pengguna harus valid.',
    };
  }

  if (!isValidAdminRole(params.role)) {
    return { ok: false, status: 400, message: 'Peran admin tidak dikenali.' };
  }

  if (params.password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Kata sandi minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
    };
  }

  if (userStore.some((u) => u.email === cleanEmail)) {
    return {
      ok: false,
      status: 409,
      message: 'Email tersebut sudah terdaftar pada panel admin.',
    };
  }

  let resolvedUsername = deriveDefaultUsername(cleanEmail, params.role);
  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    resolvedUsername = uCheck.username;
  }
  if (
    userStore.some(
      (u) =>
        normalizeUsername(u.username || deriveDefaultUsername(u.email, u.role)) ===
        resolvedUsername,
    )
  ) {
    return {
      ok: false,
      status: 409,
      message: `Username @${resolvedUsername} sudah digunakan oleh akun lain.`,
    };
  }

  const gasCheck = normalizeAccountGasUrl(params.gasUrl);
  if (!gasCheck.ok) {
    return { ok: false, status: 400, message: gasCheck.message };
  }

  const nowIso = new Date().toISOString();
  const created: AdminUserRecord = {
    id: `usr_${crypto.randomUUID()}`,
    mitraId: (params.mitraId || '').trim() || DEFAULT_MITRA_ID,
    email: cleanEmail,
    username: resolvedUsername,
    nama: cleanNama,
    passwordHash: hashPasswordScrypt(params.password),
    role: params.role,
    aktif: true,
    ...(gasCheck.gasUrl ? { gasUrl: gasCheck.gasUrl } : {}),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  userStore.push(created);

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'TAMBAH_PENGGUNA_ADMIN',
    resourceType: 'pengguna_admin',
    resourceId: created.id,
    detail: {
      roleBaru: created.role,
      username: created.username ?? null,
      gasUrlDikonfigurasi: Boolean(created.gasUrl),
    },
  });

  return { ok: true, user: toPublicUser(created) };
}

export function updateAdminUserRoleOrStatus(params: {
  actor: AdminUserPublic;
  targetUserId: string;
  role?: PeranAdmin;
  aktif?: boolean;
}):
  | { ok: true; user: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 404; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak mengubah peran atau status pengguna.',
    };
  }

  const target = userStore.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  if (target.id === params.actor.id && params.aktif === false) {
    return {
      ok: false,
      status: 400,
      message: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = userStore.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  const targetIsActiveSuperAdmin =
    target.role === 'super_admin' && target.aktif;
  if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
    if (params.aktif === false) {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat dinonaktifkan.',
      };
    }
    if (params.role !== undefined && params.role !== 'super_admin') {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat diturunkan perannya.',
      };
    }
  }

  if (params.role !== undefined) {
    if (!isValidAdminRole(params.role)) {
      return { ok: false, status: 400, message: 'Peran target tidak valid.' };
    }
    target.role = params.role;
  }
  if (params.aktif !== undefined) {
    target.aktif = params.aktif;
    if (!params.aktif) {
      // Revoke active sessions immediately on deactivation
      for (const s of sessionStore) {
        if (s.userId === target.id && !s.revokedAtIso) {
          s.revokedAtIso = new Date().toISOString();
          revokedSessionIds.add(s.id);
        }
      }
    }
  }
  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'UBAH_PERAN_PENGGUNA',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
    detail: { role: target.role, aktif: target.aktif },
  });

  return { ok: true, user: toPublicUser(target) };
}

export function updateAdminUserDetails(params: {
  actor: AdminUserPublic;
  targetUserId: string;
  mitraId?: string;
  nama?: string;
  username?: string;
  role?: PeranAdmin;
  aktif?: boolean;
  gasUrl?: string;
  newPassword?: string;
}):
  | { ok: true; user: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 404 | 409; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak mengubah data akun pengguna.',
    };
  }

  const target = userStore.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  if (params.mitraId !== undefined && params.mitraId.trim()) {
    target.mitraId = params.mitraId.trim();
  }

  if (target.id === params.actor.id && params.aktif === false) {
    return {
      ok: false,
      status: 400,
      message: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = userStore.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  const targetIsActiveSuperAdmin =
    target.role === 'super_admin' && target.aktif;
  if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
    if (params.aktif === false) {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat dinonaktifkan.',
      };
    }
    if (params.role !== undefined && params.role !== 'super_admin') {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat diturunkan perannya.',
      };
    }
  }

  if (params.nama !== undefined) {
    const cleanNama = params.nama.trim();
    if (cleanNama.length < 2 || cleanNama.length > 100) {
      return {
        ok: false,
        status: 400,
        message: 'Nama lengkap wajib terdiri dari 2 hingga 100 karakter.',
      };
    }
    target.nama = cleanNama;
  }

  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    const collision = userStore.some(
      (u) =>
        u.id !== target.id &&
        normalizeUsername(u.username || deriveDefaultUsername(u.email, u.role)) ===
          uCheck.username,
    );
    if (collision) {
      return {
        ok: false,
        status: 409,
        message: `Username @${uCheck.username} sudah digunakan oleh akun lain.`,
      };
    }
    target.username = uCheck.username;
  }

  if (params.role !== undefined) {
    if (!isValidAdminRole(params.role)) {
      return { ok: false, status: 400, message: 'Peran target tidak valid.' };
    }
    target.role = params.role;
  }

  if (params.aktif !== undefined) {
    target.aktif = params.aktif;
    if (!params.aktif) {
      for (const s of sessionStore) {
        if (s.userId === target.id && !s.revokedAtIso) {
          s.revokedAtIso = new Date().toISOString();
          revokedSessionIds.add(s.id);
        }
      }
    }
  }

  let gasUrlChanged = false;
  if (params.gasUrl !== undefined) {
    const gasCheck = normalizeAccountGasUrl(params.gasUrl);
    if (!gasCheck.ok) {
      return { ok: false, status: 400, message: gasCheck.message };
    }
    const prevGasUrl = target.gasUrl ?? '';
    if (gasCheck.gasUrl) {
      target.gasUrl = gasCheck.gasUrl;
    } else {
      delete target.gasUrl;
    }
    gasUrlChanged = prevGasUrl !== gasCheck.gasUrl;
  }

  let passwordChanged = false;
  if (params.newPassword && params.newPassword.length > 0) {
    if (params.newPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        status: 400,
        message: `Kata sandi baru minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
      };
    }
    if (params.newPassword.length > 128) {
      return {
        ok: false,
        status: 400,
        message: 'Kata sandi baru maksimal 128 karakter.',
      };
    }
    target.passwordHash = hashPasswordScrypt(params.newPassword);
    passwordChanged = true;
  }

  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'UBAH_PROFIL_PENGGUNA',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
    detail: {
      role: target.role,
      aktif: target.aktif,
      sandiDiubah: passwordChanged,
      gasUrlDiubah: gasUrlChanged,
      gasUrlDikonfigurasi: Boolean(target.gasUrl),
    },
  });

  return { ok: true, user: toPublicUser(target) };
}

export function removeAdminUserFromLocalCache(targetUserId: string): boolean {
  const idx = userStore.findIndex((u) => u.id === targetUserId);
  if (idx === -1) return false;
  const nowIso = new Date().toISOString();
  for (const s of sessionStore) {
    if (s.userId === targetUserId && !s.revokedAtIso) {
      s.revokedAtIso = nowIso;
      revokedSessionIds.add(s.id);
    }
  }
  userStore.splice(idx, 1);
  return true;
}

export function deleteAdminUserBySuperAdmin(params: {
  actor: AdminUserPublic;
  targetUserId: string;
}):
  | { ok: true; deletedUser: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 404; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak menghapus akun pengguna.',
    };
  }

  const target = userStore.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  if (target.id === params.actor.id) {
    return {
      ok: false,
      status: 400,
      message: 'Anda tidak dapat menghapus akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = userStore.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  if (
    target.role === 'super_admin' &&
    target.aktif &&
    activeSuperAdmins.length <= 1
  ) {
    return {
      ok: false,
      status: 400,
      message: 'Super Admin aktif terakhir tidak dapat dihapus.',
    };
  }

  const snapshot = toPublicUser(target);
  removeAdminUserFromLocalCache(target.id);

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'HAPUS_PENGGUNA_ADMIN',
    resourceType: 'pengguna_admin',
    resourceId: snapshot.id,
    detail: { email: snapshot.email, role: snapshot.role },
  });

  return { ok: true, deletedUser: snapshot };
}

export function updateOwnAdminProfile(params: {
  actorUserId: string;
  actorEmail: string;
  nama: string;
  username?: string;
  gasUrl?: string;
}):
  | { ok: true; user: AdminUserPublic; persistedInLocalStore: boolean }
  | { ok: false; status: 400 | 403 | 404 | 409; message: string } {
  const cleanNama = params.nama.trim();
  if (cleanNama.length < 2 || cleanNama.length > 100) {
    return {
      ok: false,
      status: 400,
      message: 'Nama tampilan wajib terdiri dari 2 hingga 100 karakter.',
    };
  }

  const cleanEmail = params.actorEmail.trim().toLowerCase();
  const target = userStore.find(
    (u) => u.id === params.actorUserId || u.email === cleanEmail,
  );
  if (!target) {
    return {
      ok: false,
      status: 404,
      message: 'Data akun lokal tidak ditemukan untuk diperbarui.',
    };
  }
  if (!target.aktif) {
    return {
      ok: false,
      status: 403,
      message: 'Akun sedang nonaktif sehingga profil tidak dapat diubah.',
    };
  }

  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    const collision = userStore.some(
      (u) =>
        u.id !== target.id &&
        normalizeUsername(u.username || deriveDefaultUsername(u.email, u.role)) ===
          uCheck.username,
    );
    if (collision) {
      return {
        ok: false,
        status: 409,
        message: `Username @${uCheck.username} sudah digunakan oleh akun lain.`,
      };
    }
    target.username = uCheck.username;
  }

  let gasUrlChanged = false;
  if (params.gasUrl !== undefined) {
    const gasCheck = normalizeAccountGasUrl(params.gasUrl);
    if (!gasCheck.ok) {
      return { ok: false, status: 400, message: gasCheck.message };
    }
    const prevGasUrl = target.gasUrl ?? '';
    if (gasCheck.gasUrl) {
      target.gasUrl = gasCheck.gasUrl;
    } else {
      delete target.gasUrl;
    }
    gasUrlChanged = prevGasUrl !== gasCheck.gasUrl;
  }

  target.nama = cleanNama;
  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: target.id,
    actorEmail: target.email,
    actorRole: target.role,
    action: 'UBAH_PROFIL_SENDIRI',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
    detail: {
      namaDiperbarui: true,
      username: target.username ?? null,
      gasUrlDiubah: gasUrlChanged,
      gasUrlDikonfigurasi: Boolean(target.gasUrl),
    },
  });

  return {
    ok: true,
    user: toPublicUser(target),
    persistedInLocalStore: true,
  };
}

export function changeOwnAdminPassword(params: {
  actorUserId: string;
  actorEmail: string;
  currentPassword: string;
  newPassword: string;
}):
  | { ok: true; user: AdminUserPublic; updatedAtIso: string }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const current = String(params.currentPassword ?? '');
  const next = String(params.newPassword ?? '');

  if (!current) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi saat ini wajib diisi.',
    };
  }
  if (next.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Kata sandi baru minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
    };
  }
  if (next.length > 128) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi baru maksimal 128 karakter.',
    };
  }
  if (next === current) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
    };
  }

  const cleanEmail = params.actorEmail.trim().toLowerCase();
  const target = userStore.find(
    (u) => u.id === params.actorUserId || u.email === cleanEmail,
  );
  if (!target) {
    return {
      ok: false,
      status: 404,
      message:
        'Akun ini dikelola penuh oleh Cloudflare Worker D1. Endpoint ganti kata sandi Worker belum tersedia.',
    };
  }
  if (!target.aktif) {
    return {
      ok: false,
      status: 403,
      message: 'Akun sedang nonaktif.',
    };
  }

  if (!verifyPasswordHash(current, target.passwordHash)) {
    recordAuditLog({
      actorUserId: target.id,
      actorEmail: target.email,
      actorRole: target.role,
      action: 'GANTI_SANDI_GAGAL',
      resourceType: 'pengguna_admin',
      resourceId: target.id,
      detail: { reason: 'sandi_lama_tidak_cocok' },
    });
    return {
      ok: false,
      status: 401,
      message: 'Kata sandi saat ini tidak cocok.',
    };
  }

  const nowIso = new Date().toISOString();
  target.passwordHash = hashPasswordScrypt(next);
  target.updatedAtIso = nowIso;

  recordAuditLog({
    actorUserId: target.id,
    actorEmail: target.email,
    actorRole: target.role,
    action: 'GANTI_SANDI_BERHASIL',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
  });

  return {
    ok: true,
    user: toPublicUser(target),
    updatedAtIso: nowIso,
  };
}
