import type { Route } from './+types/route';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  D1_SYNC_MODULES,
  parseValidSyncModulesParam,
  type D1SyncModule,
} from '@/lib/cloudflare/d1-sync';
import { logDiagError, logDiagWarn } from '@/lib/utilitas/dev-logger';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import {
  assertAdminPermission,
  diagnoseAdminSessionFromRequest,
  type AdminPermissionAction,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';

const WORKER_SESSION_REQUIRED_MSG =
  'Sesi cloud (Cloudflare Worker) belum aktif atau sudah berakhir. Silakan keluar lalu masuk kembali agar sinkronisasi D1 berjalan.';

const MODULE_READ_PERMISSION: Record<D1SyncModule, AdminPermissionAction> = {
  pencapaian: 'operations:read',
  keuangan: 'finance:read',
  rencana_anggaran: 'finance:read',
  catatan: 'notes:read',
  dokumen_gdrive: 'filing:read',
  legalitas: 'dashboard:view',
  klien: 'crm:read_own',
  layanan_pelanggan: 'crm:read_own',
  mitra: 'crm:read_own',
};

const MODULE_WRITE_PERMISSION: Record<D1SyncModule, AdminPermissionAction> = {
  pencapaian: 'operations:write',
  keuangan: 'finance:write',
  rencana_anggaran: 'finance:write',
  catatan: 'notes:write',
  dokumen_gdrive: 'filing:write',
  legalitas: 'operations:write',
  klien: 'crm:write',
  layanan_pelanggan: 'crm:write',
  mitra: 'crm:write',
};

const MODULE_WORKER_PATH: Record<D1SyncModule, string> = {
  pencapaian: '/api/pencapaian',
  keuangan: '/api/keuangan',
  rencana_anggaran: '/api/rencana-anggaran',
  catatan: '/api/catatan',
  dokumen_gdrive: '/api/dokumen-gdrive',
  legalitas: '/api/legalitas',
  klien: '/api/klien',
  layanan_pelanggan: '/api/layanan-pelanggan',
  mitra: '/api/mitra',
};

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function isValidSyncModule(raw: string): raw is D1SyncModule {
  return (D1_SYNC_MODULES as readonly string[]).includes(raw);
}

export async function loader({ request }: Route.LoaderArgs) {
  const diagnosis = diagnoseAdminSessionFromRequest(request);
  const session = diagnosis.session;
  if (!session) {
    logDiagWarn({
      scope: 'api/admin/d1-sync',
      event: 'loader_auth_denied',
      status: 401,
      code: diagnosis.reason,
    });
    return jsonResponse(401, {
      ok: false,
      code: diagnosis.reason,
      message: 'Autentikasi diperlukan untuk sinkronisasi D1.',
    });
  }

  const workerBase = getCloudflareWorkerUrl();
  if (!workerBase) {
    return jsonResponse(503, {
      ok: false,
      code: 'WORKER_NOT_CONFIGURED',
      message: 'Cloudflare Worker belum dikonfigurasi.',
    });
  }

  if (!session.workerToken) {
    logDiagWarn({
      scope: 'api/admin/d1-sync',
      event: 'loader_worker_session_missing',
      status: 401,
      code: 'WORKER_SESSION_REQUIRED',
      meta: { email: session.user.email },
    });
    return jsonResponse(401, {
      ok: false,
      code: 'WORKER_SESSION_REQUIRED',
      message: WORKER_SESSION_REQUIRED_MSG,
    });
  }

  const url = new URL(request.url);
  const cekVersi = url.searchParams.get('versi') === '1';
  const ifNoneMatch = request.headers.get('If-None-Match');

  if (cekVersi) {
    const requestedModules = parseValidSyncModulesParam(
      url.searchParams.get('modul'),
    );
    const allowedModules = requestedModules.filter(
      (m) => assertAdminPermission(session, MODULE_READ_PERMISSION[m]).ok,
    );
    if (allowedModules.length === 0) {
      return jsonResponse(403, {
        ok: false,
        message: 'Tidak ada modul yang dapat diakses oleh peran Anda.',
      });
    }

    const endpoint = buildWorkerEndpointUrl(
      `/api/sinkron/versi?modul=${encodeURIComponent(allowedModules.join(','))}`,
      workerBase,
    );
    if (!endpoint) {
      return jsonResponse(503, { ok: false, message: 'URL Worker tidak valid.' });
    }

    try {
      const headers = buildForwardedWorkerAuthHeaders(
        request,
        {
          Accept: 'application/json',
          ...(ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : {}),
        },
        session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        { method: 'GET', headers },
        8_000,
      );
      if (resp.status === 304) {
        return new Response(null, {
          status: 304,
          headers: {
            'Cache-Control': 'no-store, private',
            ...(resp.headers.get('ETag')
              ? { ETag: resp.headers.get('ETag')! }
              : {}),
          },
        });
      }
      const text = await resp.text();
      return new Response(text, {
        status: resp.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store, private',
          'X-Robots-Tag': 'noindex, nofollow',
          ...(resp.headers.get('ETag')
            ? { ETag: resp.headers.get('ETag')! }
            : {}),
        },
      });
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      const status = isTimeout ? 504 : 502;
      logDiagError({
        scope: 'api/admin/d1-sync',
        event: isTimeout ? 'versi_timeout' : 'versi_network_error',
        status,
        message: err instanceof Error ? err.message : String(err),
      });
      return jsonResponse(status, {
        ok: false,
        message: isTimeout
          ? 'Pengecekan versi sinkronisasi Cloudflare D1 melewati batas waktu.'
          : 'Gagal mengecek versi sinkronisasi Cloudflare D1.',
      });
    }
  }

  const modulRaw = (url.searchParams.get('modul') ?? '').trim();
  if (!isValidSyncModule(modulRaw)) {
    return jsonResponse(400, {
      ok: false,
      message: 'Parameter modul tidak valid.',
    });
  }

  const gate = assertAdminPermission(session, MODULE_READ_PERMISSION[modulRaw]);
  if (!gate.ok) {
    return jsonResponse(gate.status, { ok: false, message: gate.message });
  }

  const sejak = (url.searchParams.get('sejak') ?? '').trim();
  const basePath = MODULE_WORKER_PATH[modulRaw];
  const workerPath = sejak
    ? `${basePath}?sejak=${encodeURIComponent(sejak)}`
    : basePath;
  const endpoint = buildWorkerEndpointUrl(workerPath, workerBase);
  if (!endpoint) {
    return jsonResponse(503, { ok: false, message: 'URL Worker tidak valid.' });
  }

  try {
    const headers = buildForwardedWorkerAuthHeaders(
      request,
      {
        Accept: 'application/json',
        ...(ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : {}),
      },
      session.workerToken,
    );
    const resp = await fetchWithTimeout(
      endpoint,
      { method: 'GET', headers },
      12_000,
    );
    const etag = resp.headers.get('ETag');
    const syncVersion = resp.headers.get('X-GMG-Sync-Version');
    const cacheState = resp.headers.get('X-GMG-Cache-State');

    if (resp.status === 304) {
      return new Response(null, {
        status: 304,
        headers: {
          'Cache-Control': 'no-store, private',
          ...(etag ? { ETag: etag } : {}),
          ...(syncVersion ? { 'X-GMG-Sync-Version': syncVersion } : {}),
          'X-GMG-Cache-State': cacheState || 'not-modified',
        },
      });
    }

    const bodyText = await resp.text();
    return new Response(bodyText, {
      status: resp.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        'X-Robots-Tag': 'noindex, nofollow',
        ...(etag ? { ETag: etag } : {}),
        ...(syncVersion ? { 'X-GMG-Sync-Version': syncVersion } : {}),
        ...(cacheState ? { 'X-GMG-Cache-State': cacheState } : {}),
      },
    });
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return jsonResponse(isTimeout ? 504 : 502, {
      ok: false,
      message: isTimeout
        ? `Permintaan modul "${modulRaw}" ke Cloudflare D1 melewati batas waktu.`
        : `Gagal memuat modul "${modulRaw}" dari Cloudflare D1.`,
    });
  }
}

export async function action({ request }: Route.ActionArgs) {
  if (!verifySameOriginRequest(request)) {
    return jsonResponse(403, {
      ok: false,
      message: 'Permintaan ditolak karena asal permintaan tidak sah.',
    });
  }

  const diagnosis = diagnoseAdminSessionFromRequest(request);
  const session = diagnosis.session;
  if (!session) {
    logDiagWarn({
      scope: 'api/admin/d1-sync',
      event: 'action_auth_denied',
      status: 401,
      code: diagnosis.reason,
    });
    return jsonResponse(401, {
      ok: false,
      code: diagnosis.reason,
      message: 'Autentikasi diperlukan untuk mendorong perubahan ke D1.',
    });
  }

  const workerBase = getCloudflareWorkerUrl();
  if (!workerBase) {
    return jsonResponse(503, {
      ok: false,
      code: 'WORKER_NOT_CONFIGURED',
      message: 'Cloudflare Worker belum dikonfigurasi.',
    });
  }

  if (!session.workerToken) {
    logDiagWarn({
      scope: 'api/admin/d1-sync',
      event: 'action_worker_session_missing',
      status: 401,
      code: 'WORKER_SESSION_REQUIRED',
      meta: { email: session.user.email },
    });
    return jsonResponse(401, {
      ok: false,
      code: 'WORKER_SESSION_REQUIRED',
      message: WORKER_SESSION_REQUIRED_MSG,
    });
  }

  const body = (await request.json().catch(() => null)) as {
    operasi?: Array<{
      modul?: unknown;
      aksi?: unknown;
      id?: unknown;
      data?: Record<string, unknown>;
    }>;
  } | null;

  if (!body || !Array.isArray(body.operasi) || body.operasi.length === 0) {
    return jsonResponse(400, {
      ok: false,
      message: 'Daftar operasi batch tidak valid atau kosong.',
    });
  }

  const validatedOps: Array<{
    modul: D1SyncModule;
    aksi: 'upsert' | 'hapus';
    id: string;
    data?: Record<string, unknown>;
  }> = [];

  for (const op of body.operasi.slice(0, 50)) {
    const modulStr = typeof op?.modul === 'string' ? op.modul.trim() : '';
    const aksiStr = op?.aksi === 'hapus' ? 'hapus' : op?.aksi === 'upsert' ? 'upsert' : '';
    const idStr = typeof op?.id === 'string' ? op.id.trim() : '';
    if (!isValidSyncModule(modulStr) || !aksiStr || !idStr) {
      continue;
    }
    const perm = assertAdminPermission(session, MODULE_WRITE_PERMISSION[modulStr]);
    if (!perm.ok) {
      return jsonResponse(perm.status, {
        ok: false,
        message: perm.message,
      });
    }
    validatedOps.push({
      modul: modulStr,
      aksi: aksiStr,
      id: idStr,
      ...(op?.data && typeof op.data === 'object' ? { data: op.data } : {}),
    });
  }

  if (validatedOps.length === 0) {
    return jsonResponse(400, {
      ok: false,
      message: 'Tidak ada operasi valid untuk dikirim ke D1.',
    });
  }

  const endpoint = buildWorkerEndpointUrl('/api/sinkron/batch', workerBase);
  if (!endpoint) {
    return jsonResponse(503, { ok: false, message: 'URL Worker tidak valid.' });
  }

  try {
    const headers = buildForwardedWorkerAuthHeaders(
      request,
      {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      },
      session.workerToken,
    );
    const resp = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ operasi: validatedOps }),
      },
      18_000,
    );
    const bodyText = await resp.text();
    return new Response(bodyText, {
      status: resp.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return jsonResponse(isTimeout ? 504 : 502, {
      ok: false,
      message: isTimeout
        ? 'Pengiriman batch sinkronisasi ke Cloudflare D1 melewati batas waktu.'
        : 'Gagal mengirim batch sinkronisasi ke Cloudflare D1.',
    });
  }
}
