import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildVersionMapFromRaw,
  coalesceMutationQueue,
  findStaleModules,
  mergeDeltaRecords,
  parseValidSyncModulesParam,
  shouldCheckRemoteVersions,
} from '../../src/lib/cloudflare/d1-sync';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      all: (...params: unknown[]) => Record<string, unknown>[];
      get: (...params: unknown[]) => Record<string, unknown> | undefined;
      run: (...params: unknown[]) => { changes: number };
    };
    close: () => void;
  };
};

test('buildVersionMapFromRaw menerima versi angka/string serta diperbarui_terakhir', () => {
  const map = buildVersionMapFromRaw({
    catatan: { versi: 4, jumlah: 12, diperbarui_terakhir: '2026-12-19T01:00:00.000Z' },
    keuangan: { versi: 'v9', jumlah: 5, diperbarui_pada: '2026-12-19T02:00:00.000Z' },
    invalid_mod: { versi: '1', jumlah: 1 },
  });

  assert.equal(map.catatan?.versi, '4');
  assert.equal(map.catatan?.diperbaruiPada, '2026-12-19T01:00:00.000Z');
  assert.equal(map.catatan?.jumlah, 12);
  assert.equal(map.keuangan?.versi, 'v9');
  assert.equal((map as Record<string, unknown>).invalid_mod, undefined);
});

test('findStaleModules mendeteksi hanya modul yang versinya berbeda atau belum pernah dimuat', () => {
  const remote = buildVersionMapFromRaw({
    catatan: { versi: '2', jumlah: 3, diperbarui_terakhir: '2026-12-19T01:00:00.000Z' },
    keuangan: { versi: '5', jumlah: 8, diperbarui_terakhir: '2026-12-19T02:00:00.000Z' },
    mitra: { versi: '1', jumlah: 2, diperbarui_terakhir: '2026-12-19T00:00:00.000Z' },
  });
  const stale = findStaleModules(remote, {
    catatan: '2',
    keuangan: '4',
    mitra: null,
  });
  assert.deepEqual(stale, ['keuangan', 'mitra']);
});

test('shouldCheckRemoteVersions hemat kuota saat tab tersembunyi/offline/belum lewat interval', () => {
  assert.equal(
    shouldCheckRemoteVersions({ lastCheckedAtMs: 0, nowMs: 1000, isOnline: false }),
    false,
  );
  assert.equal(
    shouldCheckRemoteVersions({ lastCheckedAtMs: 1000, nowMs: 2000, isDocumentVisible: false }),
    false,
  );
  assert.equal(
    shouldCheckRemoteVersions({ lastCheckedAtMs: 1000, nowMs: 5000, minIntervalMs: 15_000 }),
    false,
  );
  assert.equal(
    shouldCheckRemoteVersions({ lastCheckedAtMs: 1000, nowMs: 20_000, minIntervalMs: 15_000 }),
    true,
  );
});

test('coalesceMutationQueue menggabungkan mutasi berurutan untuk record yang sama', () => {
  const coalesced = coalesceMutationQueue([
    {
      id: '1',
      modul: 'catatan',
      aksi: 'upsert',
      recordId: 'c1',
      payload: { judul: 'Draft 1', isi: 'A' },
      dibuatPadaIso: '2026-12-19T01:00:00Z',
    },
    {
      id: '2',
      modul: 'catatan',
      aksi: 'upsert',
      recordId: 'c1',
      payload: { judul: 'Draft 2', isi: 'B' },
      dibuatPadaIso: '2026-12-19T01:00:01Z',
    },
    {
      id: '3',
      modul: 'keuangan',
      aksi: 'upsert',
      recordId: 'k1',
      payload: { deskripsi: 'Beli ATK', nominal_rp: 50000 },
      dibuatPadaIso: '2026-12-19T01:00:02Z',
    },
  ]);

  assert.equal(coalesced.length, 2);
  const catatanOp = coalesced.find((op) => op.recordId === 'c1');
  assert.equal(catatanOp?.payload?.judul, 'Draft 2');
});

test('mergeDeltaRecords dan parseValidSyncModulesParam bekerja akurat', () => {
  const merged = mergeDeltaRecords(
    [
      { id: '1', nama: 'Lama 1' },
      { id: '2', nama: 'Lama 2' },
    ],
    [
      { id: '2', nama: 'Baru 2' },
      { id: '3', nama: 'Baru 3' },
    ],
  );
  assert.equal(merged.length, 3);
  assert.equal(merged.find((item) => item.id === '2')?.nama, 'Baru 2');

  const valid = parseValidSyncModulesParam('catatan,tidak_valid,keuangan,catatan');
  assert.deepEqual(valid, ['catatan', 'keuangan']);
});

function createD1Shim(sqlite: InstanceType<typeof DatabaseSync>) {
  const makePrepared = (sql: string) => {
    let params: unknown[] = [];
    const stmt = {
      bind(...args: unknown[]) {
        params = args;
        return stmt;
      },
      async first() {
        return sqlite.prepare(sql).get(...params) ?? null;
      },
      async all() {
        return { results: sqlite.prepare(sql).all(...params) };
      },
      async run() {
        const res = sqlite.prepare(sql).run(...params);
        return { success: true, meta: { changes: res.changes } };
      },
    };
    return stmt;
  };
  return {
    prepare: (sql: string) => makePrepared(sql),
    async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      for (const s of stmts) {
        results.push(await s.run());
      }
      return results;
    },
  };
}

test('worker.js mendukung ETag/304, /api/sinkron/versi, ?sejak= delta, dan /api/sinkron/batch', async () => {
  const cfDir = path.join(process.cwd(), 'public/code/cloudflare');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(cfDir, 'schema.sql'), 'utf8'));

    const workerUrl = pathToFileURL(path.join(cfDir, 'worker.js')).href;
    const workerModule = (await import(workerUrl)) as {
      default: { fetch: (req: Request, env: Record<string, unknown>) => Promise<Response> };
    };
    const env = {
      D1: createD1Shim(db),
      SESSION_SECRET: 'test-secret-gmg-sync',
      ADMIN_BOOTSTRAP_TOKEN: 'boot-token',
    };

    // Bootstrap & login super_admin
    const bootRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bootstrap-Token': 'boot-token',
        },
        body: JSON.stringify({
          email: 'dir@pt-gmg.id',
          nama_lengkap: 'Direktur GMG',
          kata_sandi: 'PasswordKuat123!',
        }),
      }),
      env,
    );
    assert.equal(bootRes.status, 201);

    const loginRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'dir@pt-gmg.id',
          kata_sandi: 'PasswordKuat123!',
        }),
      }),
      env,
    );
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as { token: string };
    const authHeaders = { Authorization: `Bearer ${loginJson.token}` };

    // 1. Cek versi & ETag -> 304
    const ver1 = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/versi?modul=catatan,keuangan', {
        headers: authHeaders,
      }),
      env,
    );
    assert.equal(ver1.status, 200);
    const verEtag = ver1.headers.get('ETag');
    assert.ok(verEtag, 'ETag wajib dikembalikan pada /api/sinkron/versi');

    const ver304 = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/versi?modul=catatan,keuangan', {
        headers: { ...authHeaders, 'If-None-Match': verEtag },
      }),
      env,
    );
    assert.equal(ver304.status, 304);

    // 2. Push batch atomik catatan + keuangan
    const tBefore = new Date(Date.now() - 5000).toISOString();
    const batchRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/batch', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operasi: [
            {
              modul: 'catatan',
              aksi: 'upsert',
              id: 'cat_batch_1',
              data: { judul: 'Catatan Batch', isi: 'Isi batch optimal', kategori: 'Umum' },
            },
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'keu_batch_1',
              data: {
                deskripsi: 'Biaya Domain',
                nominal_rp: 250000,
                jenis: 'pengeluaran',
                kategori_pos: 'Biaya Kantor & Digital',
              },
            },
          ],
        }),
      }),
      env,
    );
    assert.equal(batchRes.status, 200);
    const batchJson = (await batchRes.json()) as {
      ok: boolean;
      jumlah_sukses: number;
      versi: Record<string, { versi: number }>;
    };
    assert.equal(batchJson.ok, true);
    assert.equal(batchJson.jumlah_sukses, 2);
    assert.ok((batchJson.versi.catatan?.versi ?? 0) >= 2);

    // 3. GET /api/catatan mengembalikan ETag dan If-None-Match -> 304
    const cat1 = await workerModule.default.fetch(
      new Request('https://worker.test/api/catatan', { headers: authHeaders }),
      env,
    );
    assert.equal(cat1.status, 200);
    const catEtag = cat1.headers.get('ETag');
    assert.ok(catEtag);
    const catBody = (await cat1.json()) as { data: Array<{ id: string }>; versi_modul: number };
    assert.equal(catBody.data.length, 1);
    assert.equal(catBody.data[0]?.id, 'cat_batch_1');
    assert.ok(catBody.versi_modul >= 1);

    const cat304 = await workerModule.default.fetch(
      new Request('https://worker.test/api/catatan', {
        headers: { ...authHeaders, 'If-None-Match': catEtag },
      }),
      env,
    );
    assert.equal(cat304.status, 304);

    // 4. Delta sync ?sejak= mengembalikan hanya data terbaru
    const catDeltaHit = await workerModule.default.fetch(
      new Request(`https://worker.test/api/catatan?sejak=${encodeURIComponent(tBefore)}`, {
        headers: authHeaders,
      }),
      env,
    );
    assert.equal(catDeltaHit.status, 200);
    const deltaHitJson = (await catDeltaHit.json()) as { delta: boolean; data: unknown[] };
    assert.equal(deltaHitJson.delta, true);
    assert.equal(deltaHitJson.data.length, 1);

    const tFuture = new Date(Date.now() + 60_000).toISOString();
    const catDeltaEmpty = await workerModule.default.fetch(
      new Request(`https://worker.test/api/catatan?sejak=${encodeURIComponent(tFuture)}`, {
        headers: authHeaders,
      }),
      env,
    );
    assert.equal(catDeltaEmpty.status, 200);
    const deltaEmptyJson = (await catDeltaEmpty.json()) as { delta: boolean; data: unknown[] };
    assert.equal(deltaEmptyJson.delta, true);
    assert.equal(deltaEmptyJson.data.length, 0);

    // 5. Batch UPSERT seluruh 9 modul (termasuk kategori/rak dinamis & relasi anak)
    const allModulesBatch = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/batch', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operasi: [
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'keu_custom_cat',
              data: {
                deskripsi: 'Kategori Baru User',
                nominal_rp: 100000,
                jenis: 'pengeluaran',
                kategori_pos: 'Kategori Kustom Dinamis',
              },
            },
            {
              modul: 'catatan',
              aksi: 'upsert',
              id: 'cat_custom_kat',
              data: {
                judul: 'Catatan Kustom',
                isi: 'Isi catatan dengan kategori dinamis',
                kategori: 'Topik Bebas Tim',
              },
            },
            {
              modul: 'dokumen_gdrive',
              aksi: 'upsert',
              id: 'doc_custom_rak',
              data: {
                judul: 'Berkas Rak Kustom',
                kategori_rak: 'Rak Kustom 2027',
                sumber: 'google_apps_script',
                google_file_id: 'gf_123',
              },
            },
            {
              modul: 'legalitas',
              aksi: 'upsert',
              id: 'leg_new_1',
              data: {
                komponen: 'NIB OSS',
                kondisi_awal: 'Belum',
                target_tindakan: 'Update KBLI',
                pic: 'Legal',
                kondisi_saat_ini: 'Aktif',
                status: 'selesai',
                catatan: 'Terverifikasi',
              },
            },
            {
              modul: 'klien',
              aksi: 'upsert',
              id: 'kln_batch_1',
              data: {
                nama_lokasi: 'PT Klien Batch',
                kategori: 'calon_pelanggan',
                kota_provinsi: 'Bandung',
                provinsi: 'Jawa Barat',
                kota_kab: 'Kota Bandung',
                kecamatan: 'Coblong',
                estimasi_nilai_juta_rp: 150,
                riwayat_klien: [
                  {
                    id: 'rk_b1',
                    tanggal: '2026-12-19',
                    judul: 'Kunjungan',
                    detail: 'Presentasi solusi',
                    kategori: 'Kunjungan',
                  },
                ],
                dokumen_terkirim_klien: [
                  {
                    id: 'dk_b1',
                    nama_berkas: 'Proposal',
                    kategori_dokumen: 'Penawaran',
                    tanggal_kirim: '2026-12-19',
                    catatan: 'Dikirim via email',
                  },
                ],
              },
            },
            {
              modul: 'layanan_pelanggan',
              aksi: 'upsert',
              id: 'pel_batch_1',
              data: {
                nama_pelanggan: 'PT Klien Batch',
                industri_perusahaan: 'Teknologi',
                kontak: '08123456789',
                layanan: [
                  {
                    kunci_layanan: 'it_produk',
                    status: 'disetujui',
                    estimasi_nilai_rp: 75000000,
                    detail_progres: 'Kontrak signed',
                    riwayat: [
                      {
                        id: 'rl_b1',
                        kegiatan: 'negosiasi',
                        status: 'disetujui',
                        detail: 'Kontrak signed',
                        tanggal_penawaran: '2026-12-19',
                      },
                    ],
                  },
                ],
              },
            },
            {
              modul: 'mitra',
              aksi: 'upsert',
              id: 'mtr_batch_1',
              data: {
                nama_mitra: 'PT Mitra Batch',
                kategori_utama: 'IT & Infrastruktur',
                tingkat_kemitraan: 'distributor_resmi',
                status_kerjasama: 'aktif',
                kota_negara: 'Jakarta Pusat',
                produk_mitra: [
                  {
                    id: 'pm_b1',
                    nama_produk: 'Server Rack',
                    kode_sku: 'SR-01',
                    kategori_produk: 'Infrastruktur',
                    harga_mitra_rp: 20000000,
                    harga_jual_rp: 25000000,
                  },
                ],
                riwayat_mitra: [
                  {
                    id: 'rm_b1',
                    tanggal: '2026-12-19',
                    kategori: 'negosiasi',
                    judul: 'Meeting harga',
                    detail: 'Ok',
                  },
                ],
              },
            },
          ],
        }),
      }),
      env,
    );
    assert.equal(allModulesBatch.status, 200);
    const allBatchJson = (await allModulesBatch.json()) as {
      ok: boolean;
      jumlah_sukses: number;
      hasil: Array<{ ok: boolean; pesan?: string }>;
    };
    assert.equal(allBatchJson.ok, true, JSON.stringify(allBatchJson.hasil));
    assert.equal(allBatchJson.jumlah_sukses, 7);

    // Pastikan GET masing-masing modul mengembalikan data dari SQL D1
    for (const [endpoint, expectedId] of [
      ['/api/keuangan', 'keu_custom_cat'],
      ['/api/dokumen-gdrive', 'doc_custom_rak'],
      ['/api/legalitas', 'leg_new_1'],
      ['/api/klien', 'kln_batch_1'],
      ['/api/layanan-pelanggan', 'pel_batch_1'],
      ['/api/mitra', 'mtr_batch_1'],
    ] as const) {
      const r = await workerModule.default.fetch(
        new Request(`https://worker.test${endpoint}`, { headers: authHeaders }),
        env,
      );
      assert.equal(r.status, 200, `${endpoint} status`);
      const json = (await r.json()) as { data: Array<{ id: string }> };
      assert.ok(
        json.data.some((row) => row.id === expectedId),
        `${endpoint} harus memuat ${expectedId}`,
      );
    }

    // Pastikan hapus dokumen_gdrive bekerja via batch
    const delBatch = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/batch', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operasi: [
            { modul: 'dokumen_gdrive', aksi: 'hapus', id: 'doc_custom_rak' },
            { modul: 'klien', aksi: 'hapus', id: 'kln_batch_1' },
            { modul: 'mitra', aksi: 'hapus', id: 'mtr_batch_1' },
          ],
        }),
      }),
      env,
    );
    assert.equal(delBatch.status, 200);
    const delJson = (await delBatch.json()) as { ok: boolean; jumlah_sukses: number };
    assert.equal(delJson.ok, true);
    assert.equal(delJson.jumlah_sukses, 3);

    // 6. Pastikan Worker mendeteksi halaman HTML login Google Apps Script sebagai HTTP 502 (bukan error diam-diam)
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('<html><title>Sign in - Google Accounts</title><body>accounts.google.com/ServiceLogin</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })) as typeof fetch;
    try {
      const gdriveEnv = {
        ...env,
        GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbTestDeployId123/exec',
        GOOGLE_DRIVE_FOLDER_ID: '1Uq_WcPDDtxH7eZnM-CngHoibY93GpXtd',
      };
      const pingHtmlRes = await workerModule.default.fetch(
        new Request('https://worker.test/api/gdrive/proxy', {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'ping' }),
        }),
        gdriveEnv,
      );
      assert.equal(pingHtmlRes.status, 502);
      const pingHtmlJson = (await pingHtmlRes.json()) as { ok: boolean; pesan: string };
      assert.equal(pingHtmlJson.ok, false);
      assert.match(pingHtmlJson.pesan, /Execute as: Me/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  } finally {
    db.close();
  }
});

test('google.gs mendukung rootFolderId dari Worker di doGet/doPost serta rootFolderUrl di ping', () => {
  const gsPath = path.join(process.cwd(), 'public/code/google.gs');
  const gsSource = fs.readFileSync(gsPath, 'utf8');
  assert.match(gsSource, /rootFolderUrl:\s*root\.getUrl\(\)/);
  assert.match(gsSource, /reqRootFolderId[\s\S]*auth\.config\.rootFolderId\s*=\s*reqRootFolderId/);
});

test('worker.js keuangan tahan terhadap id_rencana menggantung, self-reference, dan jenis/divisi tidak valid', async () => {
  const cfDir = path.join(process.cwd(), 'public/code/cloudflare');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(cfDir, 'schema.sql'), 'utf8'));

    const workerUrl = pathToFileURL(path.join(cfDir, 'worker.js')).href;
    const workerModule = (await import(workerUrl)) as {
      default: { fetch: (req: Request, env: Record<string, unknown>) => Promise<Response> };
    };
    const env = {
      D1: createD1Shim(db),
      SESSION_SECRET: 'test-secret-gmg-keu',
      ADMIN_BOOTSTRAP_TOKEN: 'boot-keu',
    };

    await workerModule.default.fetch(
      new Request('https://worker.test/api/auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bootstrap-Token': 'boot-keu',
        },
        body: JSON.stringify({
          email: 'fin@pt-gmg.id',
          nama_lengkap: 'Finance GMG',
          kata_sandi: 'PasswordKuat123!',
        }),
      }),
      env,
    );
    const loginRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'fin@pt-gmg.id',
          kata_sandi: 'PasswordKuat123!',
        }),
      }),
      env,
    );
    const loginJson = (await loginRes.json()) as { token: string };
    const authHeaders = {
      Authorization: `Bearer ${loginJson.token}`,
      'Content-Type': 'application/json',
    };

    // 1. Batch dengan dangling id_rencana, self-reference, invalid jenis/divisi, dan pasangan rencana->pengeluaran
    const batchRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/batch', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          operasi: [
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_dangling',
              data: {
                deskripsi: 'Pengeluaran dengan rencana terhapus',
                nominal_rp: 100000,
                jenis: 'pengeluaran',
                id_rencana: 'fin_tidak_ada_di_d1',
              },
            },
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_self',
              data: {
                deskripsi: 'Self reference rencana',
                nominal_rp: 150000,
                jenis: 'pengeluaran',
                id_rencana: 'fin_self',
              },
            },
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_bad_enum',
              data: {
                deskripsi: 'Enum tidak baku',
                nominal_rp: 200000,
                jenis: 'tidak_valid',
                divisi: 'divisi_asing',
                id_rencana: 'fin_rencana_baru',
              },
            },
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_rencana_baru',
              data: {
                deskripsi: 'Rencana anggaran server',
                nominal_rp: 5000000,
                jenis: 'rencana',
                divisi: 'gmg_technology',
              },
            },
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_realisasi_valid',
              data: {
                deskripsi: 'Realisasi server',
                nominal_rp: 4500000,
                jenis: 'pengeluaran',
                divisi: 'gmg_technology',
                id_rencana: 'fin_rencana_baru',
              },
            },
          ],
        }),
      }),
      env,
    );
    assert.equal(batchRes.status, 200);

    const rowDangling = db.prepare(`SELECT id_rencana FROM keuangan WHERE id = ?`).get('fin_dangling');
    assert.equal(rowDangling?.id_rencana, null);

    const rowSelf = db.prepare(`SELECT id_rencana FROM keuangan WHERE id = ?`).get('fin_self');
    assert.equal(rowSelf?.id_rencana, null);

    const rowBadEnum = db
      .prepare(`SELECT jenis, divisi FROM keuangan WHERE id = ?`)
      .get('fin_bad_enum');
    assert.equal(rowBadEnum?.jenis, 'pengeluaran');
    assert.equal(rowBadEnum?.divisi, 'korporat');

    const rowRealisasi = db
      .prepare(`SELECT id_rencana FROM keuangan WHERE id = ?`)
      .get('fin_realisasi_valid');
    assert.equal(rowRealisasi?.id_rencana, 'fin_rencana_baru');

    // 2. PUT langsung dengan jenis berubah ke pemasukan -> id_rencana otomatis dikosongkan
    const putRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/keuangan/fin_realisasi_valid', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          jenis: 'pemasukan',
          id_rencana: 'fin_rencana_baru',
        }),
      }),
      env,
    );
    assert.equal(putRes.status, 200);
    const rowAfterPut = db
      .prepare(`SELECT jenis, id_rencana FROM keuangan WHERE id = ?`)
      .get('fin_realisasi_valid');
    assert.equal(rowAfterPut?.jenis, 'pemasukan');
    assert.equal(rowAfterPut?.id_rencana, null);
  } finally {
    db.close();
  }
});

test('worker.js otomatis memigrasi tabel keuangan lama (CHECK kategori_pos kaku & kolom hilang) tanpa kehilangan data', async () => {
  const cfDir = path.join(process.cwd(), 'public/code/cloudflare');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(cfDir, 'schema.sql'), 'utf8'));
    // Simulasikan skema keuangan lama dengan CHECK kategori_pos kaku + data eksisting berelasi
    db.exec('DROP TABLE keuangan;');
    db.exec(`
      CREATE TABLE keuangan (
        id TEXT PRIMARY KEY,
        tanggal TEXT NOT NULL,
        jenis TEXT NOT NULL CHECK (jenis IN ('rencana', 'pemasukan', 'pengeluaran')),
        kategori_pos TEXT NOT NULL CHECK (kategori_pos IN ('Modal', 'Operasional')),
        divisi TEXT NOT NULL DEFAULT 'korporat' CHECK (divisi IN ('korporat', 'gmg_technology', 'ruangkarya')),
        deskripsi TEXT NOT NULL,
        nominal_rp INTEGER NOT NULL CHECK (nominal_rp > 0),
        referensi_dokumen TEXT DEFAULT '',
        id_rencana TEXT REFERENCES keuangan(id) ON DELETE SET NULL,
        url_bukti_imagekit TEXT,
        nama_berkas_bukti TEXT,
        id_berkas_imagekit TEXT,
        dicatat_oleh_nama TEXT NOT NULL,
        dibuat_pada TEXT NOT NULL,
        diperbarui_pada TEXT NOT NULL
      );
      INSERT INTO keuangan (id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, referensi_dokumen, id_rencana, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
      VALUES
        ('fin_lama_rencana', '2026-12-01', 'rencana', 'Modal', 'korporat', 'Rencana lama', 5000000, '', NULL, 'Admin', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
        ('fin_lama_keluar', '2026-12-02', 'pengeluaran', 'Operasional', 'korporat', 'Pengeluaran lama', 1000000, '', 'fin_lama_rencana', 'Admin', '2026-12-02T00:00:00.000Z', '2026-12-02T00:00:00.000Z');
    `);

    const workerUrl = pathToFileURL(path.join(cfDir, 'worker.js')).href;
    const workerModule = (await import(workerUrl)) as {
      default: { fetch: (req: Request, env: Record<string, unknown>) => Promise<Response> };
    };
    const env = {
      D1: createD1Shim(db),
      SESSION_SECRET: 'test-secret-gmg-drift',
      ADMIN_BOOTSTRAP_TOKEN: 'boot-drift',
    };
    await workerModule.default.fetch(
      new Request('https://worker.test/api/auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bootstrap-Token': 'boot-drift',
        },
        body: JSON.stringify({
          email: 'adm@pt-gmg.id',
          nama_lengkap: 'Admin GMG',
          kata_sandi: 'PasswordKuat123!',
        }),
      }),
      env,
    );
    const loginRes = await workerModule.default.fetch(
      new Request('https://worker.test/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'adm@pt-gmg.id',
          kata_sandi: 'PasswordKuat123!',
        }),
      }),
      env,
    );
    const { token } = (await loginRes.json()) as { token: string };

    // 1. Auto-migrasi dari CHECK kategori_pos kaku & simpan kategori baru langsung 200
    const resCheck = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          operasi: [
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_old_check',
              data: {
                deskripsi: 'Kategori baru di skema lama',
                nominal_rp: 50000,
                jenis: 'pengeluaran',
                kategori_pos: 'Biaya Kantor & Digital',
              },
            },
          ],
        }),
      }),
      env,
    );
    assert.equal(resCheck.status, 200);
    const rowsAfterCheck = db.prepare(`SELECT id, kategori_pos, id_rencana FROM keuangan ORDER BY id`).all();
    assert.equal(rowsAfterCheck.length, 3, 'Data lama harus tetap utuh + 1 data baru');
    assert.equal(
      rowsAfterCheck.find((r) => r.id === 'fin_lama_keluar')?.id_rencana,
      'fin_lama_rencana',
    );
    assert.equal(
      rowsAfterCheck.find((r) => r.id === 'fin_old_check')?.kategori_pos,
      'Biaya Kantor & Digital',
    );

    // 2. Auto-migrasi dari skema lama tanpa kolom id_rencana/url_bukti_imagekit
    db.exec('DROP TABLE keuangan;');
    db.exec(`
      CREATE TABLE keuangan (
        id TEXT PRIMARY KEY,
        tanggal TEXT NOT NULL,
        jenis TEXT NOT NULL,
        kategori_pos TEXT NOT NULL,
        divisi TEXT NOT NULL,
        deskripsi TEXT NOT NULL,
        nominal_rp INTEGER NOT NULL,
        dibuat_pada TEXT NOT NULL,
        diperbarui_pada TEXT NOT NULL
      );
      INSERT INTO keuangan (id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, dibuat_pada, diperbarui_pada)
      VALUES ('fin_v1_lama', '2026-11-01', 'pemasukan', 'Modal Awal', 'korporat', 'Setoran awal', 10000000, '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z');
    `);
    const resCol = await workerModule.default.fetch(
      new Request('https://worker.test/api/sinkron/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          operasi: [
            {
              modul: 'keuangan',
              aksi: 'upsert',
              id: 'fin_missing_col',
              data: {
                deskripsi: 'Kolom hilang auto-migrasi',
                nominal_rp: 50000,
                jenis: 'pengeluaran',
                kategori_pos: 'Operasional Kustom',
              },
            },
          ],
        }),
      }),
      env,
    );
    assert.equal(resCol.status, 200);
    const rowsAfterCol = db.prepare(`SELECT id, kategori_pos FROM keuangan ORDER BY id`).all();
    assert.equal(rowsAfterCol.length, 2);
    assert.equal(rowsAfterCol.find((r) => r.id === 'fin_v1_lama')?.kategori_pos, 'Modal Awal');
    assert.equal(rowsAfterCol.find((r) => r.id === 'fin_missing_col')?.kategori_pos, 'Operasional Kustom');

    // 3. Verifikasi schema.sql terpadu (tanpa migrasi-*.sql) mendukung kategori_pos bebas dan kolom mitra_id
    assert.equal(
      fs.existsSync(path.join(cfDir, 'migrasi-keuangan-kategori.sql')),
      false,
      'File migrasi-keuangan-kategori.sql tidak boleh ada lagi',
    );
    const freshDb = new DatabaseSync(':memory:');
    try {
      freshDb.exec('PRAGMA foreign_keys = ON;');
      freshDb.exec(fs.readFileSync(path.join(cfDir, 'schema.sql'), 'utf8'));
      freshDb.exec(fs.readFileSync(path.join(cfDir, 'seed-mitra.sql'), 'utf8'));
      freshDb.prepare(
        `INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES ('fin_sql_1', 'mitra-gmg', '2026-12-01', 'pemasukan', 'Modal', 'korporat', 'Test SQL', 500000, 'Admin', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`,
      ).run();
      freshDb.prepare(
        `INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES ('fin_sql_2', 'mitra-gmg', '2026-12-02', 'pengeluaran', 'Kategori Bebas Baru', 'korporat', 'Test bebas', 100000, 'Admin', '2026-12-02T00:00:00.000Z', '2026-12-02T00:00:00.000Z')`,
      ).run();
      const sqlRows = freshDb.prepare(`SELECT id FROM keuangan ORDER BY id`).all();
      assert.deepEqual(
        sqlRows.map((r) => r.id),
        ['fin_sql_1', 'fin_sql_2'],
      );
    } finally {
      freshDb.close();
    }
  } finally {
    db.close();
  }
});

test('admin-session-client tidak mencatat HTTP 304 sebagai peringatan gagal', () => {
  const clientPath = path.join(process.cwd(), 'src/lib/keamanan/admin-session-client.ts');
  const clientSource = fs.readFileSync(clientPath, 'utf8');
  assert.match(
    clientSource,
    /response\.ok\s*\|\|\s*response\.status === 304\s*\|\|\s*!isObservableApiRequest\(input\)/,
  );
});
