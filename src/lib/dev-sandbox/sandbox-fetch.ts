/**
 * Router intersepsi lokal untuk mode Dev Sandbox (IndexedDB).
 * Dipanggil dari `adminFetch()` / fetch bridge hanya ketika `isDevSandboxActive()`
 * bernilai `true` (akun sementara dev/admin/sales non-produksi).
 */

import { D1_SYNC_MODULES, type D1SyncModule } from '@/lib/cloudflare/d1-sync';
import {
  deleteSandboxMediaFile,
  deleteSandboxModuleRow,
  getSandboxMediaFile,
  getSandboxModuleRows,
  getSandboxVersionMap,
  listSandboxMediaFiles,
  saveSandboxMediaFile,
  upsertSandboxModuleRow,
} from '@/lib/dev-sandbox/idb-store';
import {
  getDevSandboxUser,
  isDevSandboxActive,
} from '@/lib/dev-sandbox/sandbox-config';

function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-GMG-Sandbox': 'indexeddb-local',
    },
  });
}

function isValidSyncModule(raw: string | null | undefined): raw is D1SyncModule {
  return Boolean(raw && (D1_SYNC_MODULES as readonly string[]).includes(raw));
}

async function handleImageUploadEndpoint(
  ruang: 'presensi' | 'catatan' | 'keuangan',
  method: string,
  url: URL,
  init?: RequestInit,
): Promise<Response> {
  if (method === 'GET') {
    const fileId = url.searchParams.get('fileId')?.trim();
    if (fileId) {
      const item = await getSandboxMediaFile(fileId);
      if (!item) {
        return jsonRes(404, { ok: false, message: 'Berkas tidak ditemukan di IndexedDB sandbox.' });
      }
      return jsonRes(200, {
        ok: true,
        fileId: item.id,
        url: item.dataUrl,
        name: item.fileName,
        fileName: item.fileName,
        mimeType: item.mimeType,
        size: item.sizeBytes,
        sizeBytes: item.sizeBytes,
        provider: 'indexeddb-sandbox',
      });
    }
    if (url.searchParams.get('list') === '1') {
      const items = await listSandboxMediaFiles(ruang);
      return jsonRes(200, {
        ok: true,
        configured: true,
        provider: 'indexeddb-sandbox',
        files: items.map((m) => ({
          fileId: m.id,
          url: m.dataUrl,
          name: m.fileName,
          fileName: m.fileName,
          mimeType: m.mimeType,
          size: m.sizeBytes,
          sizeBytes: m.sizeBytes,
          createdAt: m.createdAtIso,
        })),
      });
    }
    return jsonRes(200, {
      ok: true,
      configured: true,
      folder: `/sandbox/${ruang}`,
      provider: 'indexeddb-sandbox',
    });
  }

  if (method === 'DELETE') {
    let body: Record<string, unknown> = {};
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        body = {};
      }
    }
    const targetIds: string[] = [];
    if (typeof body.fileId === 'string' && body.fileId.trim()) {
      targetIds.push(body.fileId.trim());
    }
    if (Array.isArray(body.targets)) {
      for (const t of body.targets) {
        if (t && typeof t === 'object' && typeof (t as { fileId?: unknown }).fileId === 'string') {
          targetIds.push(((t as { fileId: string }).fileId).trim());
        }
      }
    }
    for (const id of targetIds) {
      await deleteSandboxMediaFile(id);
    }
    return jsonRes(200, {
      ok: true,
      deletedCount: targetIds.length,
      provider: 'indexeddb-sandbox',
    });
  }

  if (method === 'POST') {
    const body = init?.body;
    if (body instanceof FormData) {
      const file = body.get('file');
      if (!(file instanceof Blob)) {
        return jsonRes(400, { ok: false, message: 'Pilih berkas gambar terlebih dahulu.' });
      }
      const replaceFileId = body.get('replaceFileId');
      if (typeof replaceFileId === 'string' && replaceFileId.startsWith('idb-')) {
        await deleteSandboxMediaFile(replaceFileId);
      }
      const fileName =
        file instanceof File && file.name ? file.name : `${ruang}-${Date.now()}.png`;
      const saved = await saveSandboxMediaFile({
        ruang,
        file,
        fileName,
        mimeType: file.type || 'image/png',
      });
      return jsonRes(200, {
        ok: true,
        url: saved.dataUrl,
        fileId: saved.id,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        provider: 'indexeddb-sandbox',
        message: 'Disimpan secara lokal di IndexedDB sandbox.',
      });
    }
    return jsonRes(400, { ok: false, message: 'Format upload tidak didukung di sandbox.' });
  }

  return jsonRes(405, { ok: false, message: 'Metode tidak didukung.' });
}

async function handleD1SyncRequest(
  method: string,
  url: URL,
  init?: RequestInit,
): Promise<Response> {
  if (method === 'GET') {
    if (url.searchParams.get('versi') === '1') {
      const versi = await getSandboxVersionMap();
      return jsonRes(200, { ok: true, versi, sandbox: true });
    }
    const modul = url.searchParams.get('modul');
    if (!isValidSyncModule(modul)) {
      return jsonRes(400, { ok: false, pesan: 'Parameter modul tidak valid.' });
    }
    const rows = await getSandboxModuleRows(modul);
    const verMap = await getSandboxVersionMap();
    const stamp = verMap[modul];
    return jsonRes(200, {
      ok: true,
      modul,
      data: rows,
      jumlah: rows.length,
      versi: stamp?.versi ?? '1',
      diperbarui_pada: stamp?.diperbarui_pada ?? new Date().toISOString(),
      sandbox: true,
    });
  }

  if (method === 'POST') {
    let payload: Record<string, unknown> = {};
    if (typeof init?.body === 'string') {
      payload = JSON.parse(init.body) as Record<string, unknown>;
    }
    const operasiList = Array.isArray(payload.operasi)
      ? (payload.operasi as Array<Record<string, unknown>>)
      : [payload];

    const hasil: Array<{
      modul: string;
      aksi: string;
      id: string;
      ok: boolean;
      diperbarui_pada?: string;
      pesan?: string;
    }> = [];

    for (const op of operasiList) {
      const modul = String(op.modul ?? '');
      const aksi = String(op.aksi ?? 'upsert').toLowerCase();
      const id = String(op.id ?? (op.data as Record<string, unknown> | undefined)?.id ?? '');
      if (!isValidSyncModule(modul) || !id) {
        hasil.push({
          modul,
          aksi,
          id,
          ok: false,
          pesan: 'Operasi sandbox tidak valid (modul/id kosong).',
        });
        continue;
      }
      if (aksi === 'hapus' || aksi === 'delete') {
        const res = await deleteSandboxModuleRow(modul, id);
        hasil.push({ modul, aksi: 'hapus', id, ok: true, diperbarui_pada: res.diperbarui_pada });
      } else {
        const data = (op.data as Record<string, unknown> | undefined) ?? {};
        const res = await upsertSandboxModuleRow(modul, id, data);
        hasil.push({ modul, aksi: 'upsert', id, ok: true, diperbarui_pada: res.diperbarui_pada });
      }
    }

    const versi = await getSandboxVersionMap();
    return jsonRes(200, { ok: true, hasil, versi, sandbox: true });
  }

  return jsonRes(405, { ok: false, pesan: 'Metode tidak didukung.' });
}

async function handleGDriveSandboxRequest(init?: RequestInit): Promise<Response> {
  let body: Record<string, unknown> = {};
  if (typeof init?.body === 'string') {
    try {
      body = JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }
  const action = String(body.action ?? 'list').trim().toLowerCase();
  const folderScope = String(body.folderScope ?? 'management').toLowerCase();
  const docs = await getSandboxModuleRows('dokumen_gdrive');

  if (action === 'ping' || action === 'health' || action === 'status') {
    return jsonRes(200, {
      ok: true,
      configured: true,
      sandbox: true,
      rootFolderName: 'Google Drive Sandbox (IndexedDB Lokal)',
      message: 'Mode sandbox lokal (IndexedDB) aktif.',
    });
  }

  if (action === 'folders' || action === 'listfolders') {
    const rakSet = new Set<string>();
    for (const d of docs) {
      const rak = String(d.rak ?? '').trim();
      if (rak) rakSet.add(rak);
    }
    return jsonRes(200, {
      ok: true,
      folderScope,
      folders: Array.from(rakSet).map((name) => ({ id: name, name })),
    });
  }

  if (action === 'upload') {
    const title = String(body.title ?? body.fileName ?? 'Dokumen Sample');
    const id = `doc-idb-${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    await upsertSandboxModuleRow('dokumen_gdrive', id, {
      id,
      judul: title,
      kategori: String(body.category ?? 'Umum'),
      rak: String(body.folderName ?? body.rak ?? '01_Umum'),
      nama_berkas: String(body.fileName ?? title),
      mime_type: String(body.mimeType ?? 'application/octet-stream'),
      tautan_drive: `#sandbox-local-${id}`,
      status: 'aktif',
      dibuat_pada: nowIso,
      diperbarui_pada: nowIso,
    });
    return jsonRes(200, {
      ok: true,
      id,
      fileId: id,
      fileName: title,
      url: `#sandbox-local-${id}`,
      sandbox: true,
    });
  }

  if (action === 'delete') {
    const targetId = String(body.id ?? body.fileId ?? '');
    if (targetId) {
      await deleteSandboxModuleRow('dokumen_gdrive', targetId);
    }
    return jsonRes(200, { ok: true, sandbox: true });
  }

  return jsonRes(200, {
    ok: true,
    sandbox: true,
    folderScope,
    files: docs,
    folders: [],
  });
}

export async function tryHandleDevSandboxFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response | null> {
  if (typeof window === 'undefined' || !isDevSandboxActive()) {
    return null;
  }

  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl, window.location.origin);
  } catch {
    return null;
  }

  if (parsed.origin !== window.location.origin) return null;
  const pathname = parsed.pathname;
  const method = (
    init?.method ||
    (input instanceof Request ? input.method : 'GET')
  ).toUpperCase();

  if (pathname === '/api/admin/session' && method === 'GET') {
    const user = getDevSandboxUser();
    if (!user) return null;
    return jsonRes(200, {
      ok: true,
      expires: false,
      sandbox: true,
      workerLinked: false,
      workerConfigured: false,
      user,
    });
  }

  if (pathname === '/api/admin/d1-sync') {
    return handleD1SyncRequest(method, parsed, init);
  }

  if (pathname === '/api/admin/presensi-foto') {
    return handleImageUploadEndpoint('presensi', method, parsed, init);
  }

  if (pathname === '/api/admin/catatan-gambar') {
    return handleImageUploadEndpoint('catatan', method, parsed, init);
  }

  if (pathname === '/api/admin/keuangan-bukti') {
    return handleImageUploadEndpoint('keuangan', method, parsed, init);
  }

  if (pathname === '/api/admin/gdrive-apps-script' && method === 'POST') {
    return handleGDriveSandboxRequest(init);
  }

  return null;
}
