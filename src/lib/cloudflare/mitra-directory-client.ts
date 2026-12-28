import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import {
  DEFAULT_MITRA_ID,
  listAdminUsersForSuperAdmin,
  type VerifiedAdminSession,
} from '@/services/admin-auth';

export interface MitraPerusahaanEntry {
  id: string;
  mitraId: string;
  kodeMitra: string;
  namaMitra: string;
  kategoriUtama: string;
  tingkatKemitraan: string;
  statusKerjasama: string;
  kotaNegara: string;
  emailPerusahaan: string;
  namaPic: string;
  whatsappPic: string;
  folderIdManagement: string;
  folderIdSales: string;
  catatanUmum: string;
  jumlahPengguna: number;
  dibuatPada: string;
  diperbaruiPada: string;
  source: 'worker_d1' | 'lokal';
}

const globalMitraStore = globalThis as unknown as {
  __gmgLocalMitraPerusahaan?: MitraPerusahaanEntry[];
};

function getLocalMitraStore(): MitraPerusahaanEntry[] {
  if (!globalMitraStore.__gmgLocalMitraPerusahaan) {
    globalMitraStore.__gmgLocalMitraPerusahaan = [
      {
        id: DEFAULT_MITRA_ID,
        mitraId: DEFAULT_MITRA_ID,
        kodeMitra: 'GMG',
        namaMitra: 'PT Galaksi Mitra Gemilang (GMG)',
        kategoriUtama: 'Perusahaan Induk Platform',
        tingkatKemitraan: 'perusahaan_induk',
        statusKerjasama: 'aktif',
        kotaNegara: 'Indonesia',
        emailPerusahaan: 'pt.gmg.id@gmail.com',
        namaPic: 'Harry Manaek Gultom',
        whatsappPic: '',
        folderIdManagement: '',
        folderIdSales: '',
        catatanUmum: 'Tenant induk ekosistem internal & multi-mitra.',
        jumlahPengguna: 2,
        dibuatPada: '2026-12-01T08:00:00.000Z',
        diperbaruiPada: '2026-12-24T07:26:00.000Z',
        source: 'lokal',
      },
    ];
  }
  return globalMitraStore.__gmgLocalMitraPerusahaan;
}

export function extractGoogleFolderIdClient(raw: string | null | undefined): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  const match = val.match(/\/folders\/([a-zA-Z0-9_-]{10,})/) || val.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (match?.[1]) return match[1];
  return val;
}

function normalizeMitraRow(raw: unknown, source: 'worker_d1' | 'lokal'): MitraPerusahaanEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const nama = typeof r.nama_mitra === 'string' && r.nama_mitra.trim() ? r.nama_mitra.trim() : '';
  if (!id || !nama) return null;
  const nowIso = new Date().toISOString();
  return {
    id,
    mitraId: typeof r.mitra_id === 'string' && r.mitra_id.trim() ? r.mitra_id.trim() : id,
    kodeMitra: typeof r.kode_mitra === 'string' ? r.kode_mitra.trim() : '',
    namaMitra: nama,
    kategoriUtama: typeof r.kategori_utama === 'string' ? r.kategori_utama.trim() : 'Perusahaan Klien Platform',
    tingkatKemitraan: typeof r.tingkat_kemitraan === 'string' ? r.tingkat_kemitraan.trim() : 'tenant_klien',
    statusKerjasama: typeof r.status_kerjasama === 'string' ? r.status_kerjasama.trim() : 'aktif',
    kotaNegara: typeof r.kota_negara === 'string' ? r.kota_negara.trim() : 'Indonesia',
    emailPerusahaan: typeof r.email_perusahaan === 'string' ? r.email_perusahaan.trim() : '',
    namaPic: typeof r.nama_pic === 'string' ? r.nama_pic.trim() : '',
    whatsappPic: typeof r.whatsapp_pic === 'string' ? r.whatsapp_pic.trim() : '',
    folderIdManagement: typeof r.folder_id_management === 'string' ? r.folder_id_management.trim() : '',
    folderIdSales: typeof r.folder_id_sales === 'string' ? r.folder_id_sales.trim() : '',
    catatanUmum: typeof r.catatan_umum === 'string' ? r.catatan_umum.trim() : '',
    jumlahPengguna: Number.isFinite(Number(r.jumlah_pengguna)) ? Number(r.jumlah_pengguna) : 0,
    dibuatPada: typeof r.dibuat_pada === 'string' && r.dibuat_pada ? r.dibuat_pada : nowIso,
    diperbaruiPada: typeof r.diperbarui_pada === 'string' && r.diperbarui_pada ? r.diperbarui_pada : nowIso,
    source,
  };
}

export async function fetchMitraPerusahaanList(params: {
  request: Request;
  session: VerifiedAdminSession;
  timeoutMs?: number;
}): Promise<{
  mitraList: MitraPerusahaanEntry[];
  source: 'worker_d1' | 'lokal';
  workerError: string | null;
}> {
  const localUsers = listAdminUsersForSuperAdmin();
  const countByMitra = new Map<string, number>();
  for (const u of localUsers) {
    const mid = u.mitraId || DEFAULT_MITRA_ID;
    countByMitra.set(mid, (countByMitra.get(mid) ?? 0) + 1);
  }
  const localList = getLocalMitraStore().map((item) => ({
    ...item,
    jumlahPengguna: countByMitra.get(item.id) ?? item.jumlahPengguna,
  }));

  const workerBase = getCloudflareWorkerUrl();
  if (!workerBase || !params.session.workerToken) {
    return { mitraList: localList, source: 'lokal', workerError: null };
  }
  const endpoint = buildWorkerEndpointUrl('/api/mitra-perusahaan', workerBase);
  if (!endpoint) {
    return { mitraList: localList, source: 'lokal', workerError: 'URL Cloudflare Worker tidak valid.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 6000);
  try {
    const headers = buildForwardedWorkerAuthHeaders(
      params.request,
      { Accept: 'application/json' },
      params.session.workerToken,
    );
    const resp = await fetch(endpoint, { method: 'GET', headers, signal: controller.signal });
    const body = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      data?: unknown[];
      pesan?: string;
      message?: string;
    } | null;
    if (!resp.ok || !body?.ok || !Array.isArray(body.data)) {
      const msg =
        resp.status === 404
          ? 'Endpoint /api/mitra-perusahaan belum aktif pada Cloudflare Worker yang ter-deploy. Deploy public/code/cloudflare/worker.js terbaru untuk sinkronisasi cloud; saat ini menampilkan data lokal.'
          : body?.pesan || body?.message || `Gagal memuat mitra perusahaan dari D1 (HTTP ${resp.status}).`;
      return {
        mitraList: localList,
        source: 'lokal',
        workerError: msg,
      };
    }
    const remote = body.data
      .map((row) => normalizeMitraRow(row, 'worker_d1'))
      .filter((x): x is MitraPerusahaanEntry => Boolean(x));
    return {
      mitraList: remote.length > 0 ? remote : localList,
      source: remote.length > 0 ? 'worker_d1' : 'lokal',
      workerError: null,
    };
  } catch {
    return {
      mitraList: localList,
      source: 'lokal',
      workerError: 'Gagal terhubung ke Cloudflare D1 untuk memuat mitra perusahaan.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function createMitraPerusahaanWithWorkerSync(params: {
  request: Request;
  session: VerifiedAdminSession;
  id?: string;
  kodeMitra: string;
  namaMitra: string;
  folderIdManagement?: string;
  folderIdSales?: string;
  kotaNegara?: string;
  emailPerusahaan?: string;
  namaPic?: string;
  whatsappPic?: string;
  catatanUmum?: string;
}): Promise<{ ok: true; message: string; id: string } | { ok: false; status: number; message: string }> {
  if (params.session.user.role !== 'super_admin') {
    return { ok: false, status: 403, message: 'Hanya super_admin yang berhak menambah mitra perusahaan.' };
  }
  const namaMitra = params.namaMitra.trim();
  if (namaMitra.length < 2) {
    return { ok: false, status: 400, message: 'Nama perusahaan mitra minimal 2 karakter.' };
  }
  const kodeMitra = params.kodeMitra.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanId = (params.id ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const folderIdManagement = extractGoogleFolderIdClient(params.folderIdManagement);
  const folderIdSales = extractGoogleFolderIdClient(params.folderIdSales);

  const workerBase = getCloudflareWorkerUrl();
  if (workerBase && params.session.workerToken) {
    const endpoint = buildWorkerEndpointUrl('/api/mitra-perusahaan', workerBase);
    if (!endpoint) return { ok: false, status: 503, message: 'URL Cloudflare Worker tidak valid.' };
    try {
      const headers = buildForwardedWorkerAuthHeaders(
        params.request,
        { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json' },
        params.session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ...(cleanId ? { id: cleanId } : {}),
            kode_mitra: kodeMitra || null,
            nama_mitra: namaMitra,
            folder_id_management: folderIdManagement || null,
            folder_id_sales: folderIdSales || null,
            kota_negara: params.kotaNegara?.trim() || 'Indonesia',
            email_perusahaan: params.emailPerusahaan?.trim() || null,
            nama_pic: params.namaPic?.trim() || null,
            whatsapp_pic: params.whatsappPic?.trim() || null,
            catatan_umum: params.catatanUmum?.trim() || '',
          }),
        },
        12_000,
      );
      const body = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        data?: { id?: string };
        pesan?: string;
        message?: string;
      } | null;
      if (!resp.ok || !body?.ok) {
        return {
          ok: false,
          status: resp.status >= 400 ? resp.status : 502,
          message: body?.pesan || body?.message || `Gagal menyimpan mitra ke D1 (HTTP ${resp.status}).`,
        };
      }
      const createdId = body.data?.id || cleanId || `mitra-${Date.now()}`;
      return { ok: true, id: createdId, message: `Mitra perusahaan "${namaMitra}" berhasil ditambahkan.` };
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        message: isTimeout
          ? 'Koneksi ke Cloudflare Worker D1 melewati batas waktu.'
          : 'Gagal terhubung ke Cloudflare Worker D1.',
      };
    }
  }

  const store = getLocalMitraStore();
  const idBaru = cleanId || `mitra-${kodeMitra ? kodeMitra.toLowerCase() : Date.now()}`;
  if (store.some((m) => m.id === idBaru)) {
    return { ok: false, status: 409, message: `ID mitra "${idBaru}" sudah terdaftar.` };
  }
  const nowIso = new Date().toISOString();
  store.push({
    id: idBaru,
    mitraId: idBaru,
    kodeMitra,
    namaMitra,
    kategoriUtama: 'Perusahaan Klien Platform',
    tingkatKemitraan: 'tenant_klien',
    statusKerjasama: 'aktif',
    kotaNegara: params.kotaNegara?.trim() || 'Indonesia',
    emailPerusahaan: params.emailPerusahaan?.trim() || '',
    namaPic: params.namaPic?.trim() || '',
    whatsappPic: params.whatsappPic?.trim() || '',
    folderIdManagement,
    folderIdSales,
    catatanUmum: params.catatanUmum?.trim() || '',
    jumlahPengguna: 0,
    dibuatPada: nowIso,
    diperbaruiPada: nowIso,
    source: 'lokal',
  });
  return { ok: true, id: idBaru, message: `Mitra perusahaan "${namaMitra}" berhasil ditambahkan (lokal).` };
}

export async function updateMitraPerusahaanWithWorkerSync(params: {
  request: Request;
  session: VerifiedAdminSession;
  id: string;
  kodeMitra?: string;
  namaMitra?: string;
  statusKerjasama?: string;
  folderIdManagement?: string;
  folderIdSales?: string;
  kotaNegara?: string;
  emailPerusahaan?: string;
  namaPic?: string;
  whatsappPic?: string;
  catatanUmum?: string;
}): Promise<{ ok: true; message: string } | { ok: false; status: number; message: string }> {
  if (params.session.user.role !== 'super_admin') {
    return { ok: false, status: 403, message: 'Hanya super_admin yang berhak mengubah mitra perusahaan.' };
  }
  const targetId = params.id.trim();
  if (!targetId) {
    return { ok: false, status: 400, message: 'ID mitra perusahaan wajib diisi.' };
  }
  const folderIdManagement =
    params.folderIdManagement !== undefined ? extractGoogleFolderIdClient(params.folderIdManagement) : undefined;
  const folderIdSales =
    params.folderIdSales !== undefined ? extractGoogleFolderIdClient(params.folderIdSales) : undefined;

  const workerBase = getCloudflareWorkerUrl();
  if (workerBase && params.session.workerToken) {
    const endpoint = buildWorkerEndpointUrl(`/api/mitra-perusahaan/${encodeURIComponent(targetId)}`, workerBase);
    if (!endpoint) return { ok: false, status: 503, message: 'URL Cloudflare Worker tidak valid.' };
    const payload: Record<string, unknown> = {};
    if (params.namaMitra !== undefined) payload.nama_mitra = params.namaMitra.trim();
    if (params.kodeMitra !== undefined) payload.kode_mitra = params.kodeMitra.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (params.statusKerjasama !== undefined) payload.status_kerjasama = params.statusKerjasama.trim();
    if (folderIdManagement !== undefined) payload.folder_id_management = folderIdManagement || null;
    if (folderIdSales !== undefined) payload.folder_id_sales = folderIdSales || null;
    if (params.kotaNegara !== undefined) payload.kota_negara = params.kotaNegara.trim();
    if (params.emailPerusahaan !== undefined) payload.email_perusahaan = params.emailPerusahaan.trim() || null;
    if (params.namaPic !== undefined) payload.nama_pic = params.namaPic.trim() || null;
    if (params.whatsappPic !== undefined) payload.whatsapp_pic = params.whatsappPic.trim() || null;
    if (params.catatanUmum !== undefined) payload.catatan_umum = params.catatanUmum.trim();
    try {
      const headers = buildForwardedWorkerAuthHeaders(
        params.request,
        { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json' },
        params.session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        { method: 'PATCH', headers, body: JSON.stringify(payload) },
        12_000,
      );
      const body = (await resp.json().catch(() => null)) as { ok?: boolean; pesan?: string; message?: string } | null;
      if (!resp.ok || !body?.ok) {
        return {
          ok: false,
          status: resp.status >= 400 ? resp.status : 502,
          message: body?.pesan || body?.message || `Gagal memperbarui mitra di D1 (HTTP ${resp.status}).`,
        };
      }
      return { ok: true, message: `Data & Folder G-Drive mitra "${params.namaMitra || targetId}" berhasil diperbarui.` };
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        message: isTimeout
          ? 'Koneksi ke Cloudflare Worker D1 melewati batas waktu.'
          : 'Gagal terhubung ke Cloudflare Worker D1.',
      };
    }
  }

  const store = getLocalMitraStore();
  const target = store.find((m) => m.id === targetId);
  if (!target) {
    return { ok: false, status: 404, message: 'Mitra perusahaan tidak ditemukan.' };
  }
  if (params.namaMitra !== undefined && params.namaMitra.trim()) target.namaMitra = params.namaMitra.trim();
  if (params.kodeMitra !== undefined) target.kodeMitra = params.kodeMitra.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (params.statusKerjasama !== undefined) target.statusKerjasama = params.statusKerjasama.trim();
  if (folderIdManagement !== undefined) target.folderIdManagement = folderIdManagement;
  if (folderIdSales !== undefined) target.folderIdSales = folderIdSales;
  if (params.kotaNegara !== undefined) target.kotaNegara = params.kotaNegara.trim();
  if (params.emailPerusahaan !== undefined) target.emailPerusahaan = params.emailPerusahaan.trim();
  if (params.namaPic !== undefined) target.namaPic = params.namaPic.trim();
  if (params.whatsappPic !== undefined) target.whatsappPic = params.whatsappPic.trim();
  if (params.catatanUmum !== undefined) target.catatanUmum = params.catatanUmum.trim();
  target.diperbaruiPada = new Date().toISOString();
  return { ok: true, message: `Data & Folder G-Drive mitra "${target.namaMitra}" berhasil diperbarui (lokal).` };
}

export async function deleteMitraPerusahaanWithWorkerSync(params: {
  request: Request;
  session: VerifiedAdminSession;
  id: string;
}): Promise<{ ok: true; message: string } | { ok: false; status: number; message: string }> {
  if (params.session.user.role !== 'super_admin') {
    return { ok: false, status: 403, message: 'Hanya super_admin yang berhak menghapus mitra perusahaan.' };
  }
  const targetId = params.id.trim();
  if (!targetId || targetId === DEFAULT_MITRA_ID) {
    return { ok: false, status: 400, message: 'Tenant induk mitra-gmg tidak dapat dihapus.' };
  }

  const workerBase = getCloudflareWorkerUrl();
  if (workerBase && params.session.workerToken) {
    const endpoint = buildWorkerEndpointUrl(`/api/mitra-perusahaan/${encodeURIComponent(targetId)}`, workerBase);
    if (!endpoint) return { ok: false, status: 503, message: 'URL Cloudflare Worker tidak valid.' };
    try {
      const headers = buildForwardedWorkerAuthHeaders(
        params.request,
        { Accept: 'application/json' },
        params.session.workerToken,
      );
      const resp = await fetchWithTimeout(
        endpoint,
        { method: 'DELETE', headers },
        12_000,
      );
      const body = (await resp.json().catch(() => null)) as { ok?: boolean; pesan?: string; message?: string } | null;
      if (!resp.ok || !body?.ok) {
        return {
          ok: false,
          status: resp.status >= 400 ? resp.status : 502,
          message: body?.pesan || body?.message || `Gagal menghapus mitra dari D1 (HTTP ${resp.status}).`,
        };
      }
      return { ok: true, message: `Mitra perusahaan "${targetId}" berhasil dihapus.` };
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        message: isTimeout
          ? 'Koneksi ke Cloudflare Worker D1 melewati batas waktu.'
          : 'Gagal terhubung ke Cloudflare Worker D1.',
      };
    }
  }

  const store = getLocalMitraStore();
  const idx = store.findIndex((m) => m.id === targetId);
  if (idx < 0) return { ok: false, status: 404, message: 'Mitra perusahaan tidak ditemukan.' };
  const removed = store[idx]!;
  store.splice(idx, 1);
  return { ok: true, message: `Mitra perusahaan "${removed.namaMitra}" berhasil dihapus (lokal).` };
}
