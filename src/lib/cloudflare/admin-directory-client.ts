import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
} from '@/lib/keamanan/admin-permissions';
import {
  deriveDefaultUsername,
  validateUsername,
} from '@/lib/keamanan/username-helpers';
import { normalizeAccountGasUrl } from '@/lib/utilitas/google-workspace';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import {
  canMutateTargetUser,
  mergeAdminUsers,
  normalizeWorkerUserRow,
  type AdminUserDirectoryEntry,
} from '@/lib/keamanan/audit-and-role-helpers';
import {
  createAdminUserBySuperAdmin,
  DEFAULT_MITRA_ID,
  deleteAdminUserBySuperAdmin,
  listAdminUsersForSuperAdmin,
  removeAdminUserFromLocalCache,
  updateAdminUserDetails,
  upsertAdminUserFromWorker,
  type VerifiedAdminSession,
} from '@/services/admin-auth';
import { recordAuditLog } from '@/services/audit-log';
import type { PeranAdmin } from '@/types/domain';

export {
  createMitraPerusahaanWithWorkerSync,
  deleteMitraPerusahaanWithWorkerSync,
  extractGoogleFolderIdClient,
  fetchMitraPerusahaanList,
  updateMitraPerusahaanWithWorkerSync,
  type MitraPerusahaanEntry,
} from '@/lib/cloudflare/mitra-directory-client';

function localDirectoryEntries(): AdminUserDirectoryEntry[] {
  return listAdminUsersForSuperAdmin().map((u) => ({
    ...u,
    source: 'lokal' as const,
  }));
}

export async function fetchAdminUsersDirectory(params: {
  request: Request;
  session: VerifiedAdminSession;
  timeoutMs?: number;
}): Promise<{
  users: AdminUserDirectoryEntry[];
  source: 'worker_d1' | 'gabungan' | 'lokal';
  workerError: string | null;
}> {
  const localUsers = localDirectoryEntries();
  const workerBase = getCloudflareWorkerUrl();
  if (!workerBase || !params.session.workerToken) {
    return { users: localUsers, source: 'lokal', workerError: null };
  }

  const endpoint = buildWorkerEndpointUrl('/api/pengguna', workerBase);
  if (!endpoint) {
    return {
      users: localUsers,
      source: 'lokal',
      workerError: 'URL Cloudflare Worker tidak valid.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 6000);
  try {
    const headers = buildForwardedWorkerAuthHeaders(
      params.request,
      { Accept: 'application/json' },
      params.session.workerToken,
    );
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const body = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      data?: unknown[];
      pesan?: string;
      message?: string;
    } | null;

    if (!resp.ok || !body?.ok || !Array.isArray(body.data)) {
      return {
        users: localUsers,
        source: 'lokal',
        workerError:
          body?.pesan ||
          body?.message ||
          `Gagal memuat daftar pengguna dari Cloudflare D1 (HTTP ${resp.status}).`,
      };
    }

    const remoteUsers: AdminUserDirectoryEntry[] = [];
    for (const raw of body.data) {
      const normalized = normalizeWorkerUserRow(raw);
      if (!normalized) continue;
      remoteUsers.push(normalized);
      upsertAdminUserFromWorker({
        id: normalized.id,
        mitraId: normalized.mitraId,
        namaMitra: normalized.namaMitra,
        kodeMitra: normalized.kodeMitra,
        folderIdManagement: normalized.folderIdManagement,
        folderIdSales: normalized.folderIdSales,
        email: normalized.email,
        username: normalized.username,
        nama: normalized.nama,
        role: normalized.role,
        aktif: normalized.aktif,
      });
    }

    const merged = mergeAdminUsers(remoteUsers, localUsers);
    return {
      users: merged,
      source:
        remoteUsers.length > 0 && localUsers.some((l) => !remoteUsers.some((r) => r.email === l.email))
          ? 'gabungan'
          : remoteUsers.length > 0
            ? 'worker_d1'
            : 'lokal',
      workerError: null,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      users: localUsers,
      source: 'lokal',
      workerError: isAbort
        ? 'Koneksi daftar pengguna ke Cloudflare D1 melewati batas waktu.'
        : 'Gagal terhubung ke Cloudflare D1 untuk memuat daftar pengguna.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function createAdminUserWithWorkerSync(params: {
  request: Request;
  session: VerifiedAdminSession;
  mitraId?: string;
  nama: string;
  email: string;
  username?: string;
  password: string;
  role: PeranAdmin;
  gasUrl?: string;
}): Promise<
  | { ok: true; user: AdminUserDirectoryEntry; syncedToWorker: boolean }
  | { ok: false; status: number; message: string }
> {
  if (params.session.user.role !== 'super_admin') {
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
      message: 'Nama lengkap dan format email resmi wajib valid.',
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

  let resolvedUsername = deriveDefaultUsername(cleanEmail, params.role);
  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    resolvedUsername = uCheck.username;
  }

  const gasCheck = normalizeAccountGasUrl(params.gasUrl);
  if (!gasCheck.ok) {
    return { ok: false, status: 400, message: gasCheck.message };
  }
  const cleanGasUrl = gasCheck.gasUrl;

  const workerBase = getCloudflareWorkerUrl();
  if (workerBase && params.session.workerToken) {
    const endpoint = buildWorkerEndpointUrl('/api/pengguna', workerBase);
    if (!endpoint) {
      return {
        ok: false,
        status: 503,
        message: 'URL Cloudflare Worker tidak valid.',
      };
    }

    try {
      const headers = buildForwardedWorkerAuthHeaders(
        params.request,
        {
          'Content-Type': 'application/json; charset=utf-8',
          Accept: 'application/json',
        },
        params.session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            mitra_id: (params.mitraId || params.session.user.mitraId || DEFAULT_MITRA_ID).trim(),
            nama_lengkap: cleanNama,
            email: cleanEmail,
            username: resolvedUsername,
            peran: params.role,
            kata_sandi: params.password,
            ...(cleanGasUrl ? { gas_url: cleanGasUrl } : {}),
          }),
        },
        12_000,
      );
      const body = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        data?: Record<string, unknown>;
        pesan?: string;
        message?: string;
      } | null;

      if (!resp.ok || !body?.ok) {
        return {
          ok: false,
          status: resp.status >= 400 ? resp.status : 502,
          message:
            body?.pesan ||
            body?.message ||
            `Gagal menyimpan pengguna ke Cloudflare D1 (HTTP ${resp.status}).`,
        };
      }

      const normalized = normalizeWorkerUserRow(body.data) ?? {
        id: `usr_${Date.now()}`,
        email: cleanEmail,
        username: resolvedUsername,
        nama: cleanNama,
        role: params.role,
        aktif: true,
        createdAtIso: new Date().toISOString(),
        source: 'worker_d1' as const,
      };
      if (!normalized.username) {
        normalized.username = resolvedUsername;
      }

      if (!normalized.gasUrl && cleanGasUrl) {
        normalized.gasUrl = cleanGasUrl;
      }

      const cleanMitraId =
        normalized.mitraId ||
        (params.mitraId || params.session.user.mitraId || DEFAULT_MITRA_ID).trim();
      normalized.mitraId = cleanMitraId;

      upsertAdminUserFromWorker({
        id: normalized.id,
        mitraId: cleanMitraId,
        namaMitra: normalized.namaMitra,
        kodeMitra: normalized.kodeMitra,
        folderIdManagement: normalized.folderIdManagement,
        folderIdSales: normalized.folderIdSales,
        email: normalized.email,
        username: normalized.username,
        nama: normalized.nama,
        role: normalized.role,
        aktif: normalized.aktif,
        gasUrl: cleanGasUrl,
        passwordForLocalCache: params.password,
      });

      recordAuditLog({
        actorUserId: params.session.user.id,
        actorEmail: params.session.user.email,
        actorRole: params.session.user.role,
        action: 'TAMBAH_PENGGUNA_ADMIN',
        resourceType: 'pengguna_admin',
        resourceId: normalized.id,
        detail: { email: normalized.email, roleBaru: normalized.role, d1: true },
      });

      return { ok: true, user: normalized, syncedToWorker: true };
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        message: isTimeout
          ? 'Koneksi ke Cloudflare Worker D1 melewati batas waktu saat membuat akun.'
          : 'Gagal terhubung ke Cloudflare Worker D1 saat membuat akun.',
      };
    }
  }

  const localRes = createAdminUserBySuperAdmin({
    actor: params.session.user,
    mitraId: (params.mitraId || params.session.user.mitraId || DEFAULT_MITRA_ID).trim(),
    nama: cleanNama,
    email: cleanEmail,
    username: resolvedUsername,
    password: params.password,
    role: params.role,
    gasUrl: cleanGasUrl,
  });
  if (!localRes.ok) {
    return localRes;
  }
  return {
    ok: true,
    user: { ...localRes.user, source: 'lokal' },
    syncedToWorker: false,
  };
}

export async function updateAdminUserWithWorkerSync(params: {
  request: Request;
  session: VerifiedAdminSession;
  targetUserId: string;
  mitraId?: string;
  nama?: string;
  username?: string;
  role?: PeranAdmin;
  aktif?: boolean;
  gasUrl?: string;
  newPassword?: string;
}): Promise<
  | { ok: true; message: string; syncedToWorker: boolean }
  | { ok: false; status: number; message: string }
> {
  if (params.session.user.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak mengubah akun atau peran pengguna.',
    };
  }

  if (params.role !== undefined && !isValidAdminRole(params.role)) {
    return { ok: false, status: 400, message: 'Peran target tidak valid.' };
  }
  if (params.nama !== undefined) {
    const clean = params.nama.trim();
    if (clean.length < 2 || clean.length > 100) {
      return {
        ok: false,
        status: 400,
        message: 'Nama lengkap wajib terdiri dari 2 hingga 100 karakter.',
      };
    }
  }
  let cleanUsernameUpdate: string | undefined;
  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    cleanUsernameUpdate = uCheck.username;
  }
  let cleanGasUrlUpdate: string | undefined;
  if (params.gasUrl !== undefined) {
    const gasCheck = normalizeAccountGasUrl(params.gasUrl);
    if (!gasCheck.ok) {
      return { ok: false, status: 400, message: gasCheck.message };
    }
    cleanGasUrlUpdate = gasCheck.gasUrl;
  }
  if (params.newPassword && params.newPassword.length > 0) {
    if (params.newPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        status: 400,
        message: `Kata sandi baru minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
      };
    }
  }

  const dir = await fetchAdminUsersDirectory({
    request: params.request,
    session: params.session,
  });
  const target = dir.users.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  const guard = canMutateTargetUser({
    actor: params.session.user,
    target,
    allUsers: dir.users,
    action: 'update',
    nextRole: params.role,
    nextAktif: params.aktif,
  });
  if (!guard.allowed) {
    return { ok: false, status: 400, message: guard.reason };
  }

  const workerBase = getCloudflareWorkerUrl();
  if (workerBase && params.session.workerToken && target.source === 'worker_d1') {
    const endpoint = buildWorkerEndpointUrl(
      `/api/pengguna/${encodeURIComponent(params.targetUserId)}`,
      workerBase,
    );
    if (!endpoint) {
      return { ok: false, status: 503, message: 'URL Worker tidak valid.' };
    }

    const payload: Record<string, unknown> = {};
    if (params.mitraId !== undefined && params.mitraId.trim()) {
      payload.mitra_id = params.mitraId.trim();
    }
    if (params.nama !== undefined) payload.nama_lengkap = params.nama.trim();
    if (cleanUsernameUpdate !== undefined) payload.username = cleanUsernameUpdate;
    if (params.role !== undefined) payload.peran = params.role;
    if (params.aktif !== undefined) payload.aktif = params.aktif ? 1 : 0;
    if (cleanGasUrlUpdate !== undefined) payload.gas_url = cleanGasUrlUpdate;
    if (params.newPassword && params.newPassword.length >= MIN_ADMIN_PASSWORD_LENGTH) {
      payload.kata_sandi = params.newPassword;
    }

    try {
      const headers = buildForwardedWorkerAuthHeaders(
        params.request,
        {
          'Content-Type': 'application/json; charset=utf-8',
          Accept: 'application/json',
        },
        params.session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify(payload),
        },
        12_000,
      );
      const body = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        pesan?: string;
        message?: string;
      } | null;

      if (!resp.ok || !body?.ok) {
        return {
          ok: false,
          status: resp.status >= 400 ? resp.status : 502,
          message:
            body?.pesan ||
            body?.message ||
            `Gagal memperbarui akun di Cloudflare D1 (HTTP ${resp.status}).`,
        };
      }

      upsertAdminUserFromWorker({
        id: target.id,
        mitraId: (params.mitraId && params.mitraId.trim()) || target.mitraId || DEFAULT_MITRA_ID,
        namaMitra: target.namaMitra,
        kodeMitra: target.kodeMitra,
        folderIdManagement: target.folderIdManagement,
        folderIdSales: target.folderIdSales,
        email: target.email,
        username: cleanUsernameUpdate ?? target.username,
        nama: params.nama !== undefined ? params.nama.trim() : target.nama,
        role: params.role ?? target.role,
        aktif: params.aktif ?? target.aktif,
        gasUrl: cleanGasUrlUpdate,
        passwordForLocalCache:
          params.newPassword && params.newPassword.length >= MIN_ADMIN_PASSWORD_LENGTH
            ? params.newPassword
            : undefined,
      });

      if (params.aktif === false) {
        updateAdminUserDetails({
          actor: params.session.user,
          targetUserId: target.id,
          aktif: false,
        });
      } else {
        recordAuditLog({
          actorUserId: params.session.user.id,
          actorEmail: params.session.user.email,
          actorRole: params.session.user.role,
          action:
            params.nama !== undefined || params.newPassword
              ? 'UBAH_PROFIL_PENGGUNA'
              : 'UBAH_PERAN_PENGGUNA',
          resourceType: 'pengguna_admin',
          resourceId: target.id,
          detail: {
            email: target.email,
            role: params.role ?? target.role,
            aktif: params.aktif ?? target.aktif,
            sandiDiubah: Boolean(params.newPassword),
            d1: true,
          },
        });
      }

      return {
        ok: true,
        message: `Akun ${target.email} berhasil diperbarui di database cloud.`,
        syncedToWorker: true,
      };
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        message: isTimeout
          ? 'Koneksi ke Cloudflare Worker D1 melewati batas waktu saat memperbarui akun.'
          : 'Gagal terhubung ke Cloudflare Worker D1 saat memperbarui akun.',
      };
    }
  }

  const localTargetId = target.id.endsWith('__lokal')
    ? target.id.slice(0, -7)
    : params.targetUserId;
  const localRes = updateAdminUserDetails({
    actor: params.session.user,
    targetUserId: localTargetId,
    mitraId: params.mitraId?.trim() || undefined,
    nama: params.nama,
    username: cleanUsernameUpdate,
    role: params.role,
    aktif: params.aktif,
    gasUrl: cleanGasUrlUpdate,
    newPassword: params.newPassword,
  });
  if (!localRes.ok) {
    return localRes;
  }

  return {
    ok: true,
    message: `Status/peran akun ${localRes.user.email} diperbarui.`,
    syncedToWorker: false,
  };
}

export async function deleteAdminUserWithWorkerSync(params: {
  request: Request;
  session: VerifiedAdminSession;
  targetUserId: string;
}): Promise<
  | { ok: true; message: string; syncedToWorker: boolean }
  | { ok: false; status: number; message: string }
> {
  if (params.session.user.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak menghapus akun pengguna.',
    };
  }

  const dir = await fetchAdminUsersDirectory({
    request: params.request,
    session: params.session,
  });
  const target = dir.users.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  const guard = canMutateTargetUser({
    actor: params.session.user,
    target,
    allUsers: dir.users,
    action: 'delete',
  });
  if (!guard.allowed) {
    return { ok: false, status: 400, message: guard.reason };
  }

  const workerBase = getCloudflareWorkerUrl();
  if (workerBase && params.session.workerToken && target.source === 'worker_d1') {
    const endpoint = buildWorkerEndpointUrl(
      `/api/pengguna/${encodeURIComponent(params.targetUserId)}`,
      workerBase,
    );
    if (!endpoint) {
      return { ok: false, status: 503, message: 'URL Worker tidak valid.' };
    }

    try {
      const headers = buildForwardedWorkerAuthHeaders(
        params.request,
        { Accept: 'application/json' },
        params.session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'DELETE',
          headers,
        },
        12_000,
      );
      const body = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        pesan?: string;
        message?: string;
      } | null;

      if (!resp.ok || !body?.ok) {
        return {
          ok: false,
          status: resp.status >= 400 ? resp.status : 502,
          message:
            body?.pesan ||
            body?.message ||
            `Gagal menghapus pengguna dari Cloudflare D1 (HTTP ${resp.status}).`,
        };
      }

      removeAdminUserFromLocalCache(target.id);
      recordAuditLog({
        actorUserId: params.session.user.id,
        actorEmail: params.session.user.email,
        actorRole: params.session.user.role,
        action: 'HAPUS_PENGGUNA_ADMIN',
        resourceType: 'pengguna_admin',
        resourceId: target.id,
        detail: { email: target.email, role: target.role, d1: true },
      });

      return {
        ok: true,
        message: `Akun ${target.email} berhasil dihapus dari database cloud.`,
        syncedToWorker: true,
      };
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        message: isTimeout
          ? 'Koneksi ke Cloudflare Worker D1 melewati batas waktu saat menghapus akun.'
          : 'Gagal terhubung ke Cloudflare Worker D1 saat menghapus akun.',
      };
    }
  }

  const localTargetId = target.id.endsWith('__lokal')
    ? target.id.slice(0, -7)
    : params.targetUserId;
  const localRes = deleteAdminUserBySuperAdmin({
    actor: params.session.user,
    targetUserId: localTargetId,
  });
  if (!localRes.ok) {
    return localRes;
  }

  return {
    ok: true,
    message: `Akun ${localRes.deletedUser.email} berhasil dihapus.`,
    syncedToWorker: false,
  };
}


