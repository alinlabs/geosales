/**
 * ============================================================================
 * Cloudflare Worker REST API — Portal Admin PT Galaksi Mitra Gemilang (GMG)
 * ============================================================================
 *
 * Endpoint Worker : https://web.pt-gmg-id.workers.dev
 * Binding Database: D1 -> database-gmg (ID: d8b2e011-e16e-4c31-a43f-0dfabb3c9598)
 *
 * Binding & Environment Variables/Secrets (sesuai Cloudflare Dashboard):
 * - D1 (D1 Database binding)           : database-gmg dengan schema.sql Bahasa Indonesia
 * - ALLOWED_ORIGINS                    : Daftar origin dipisah koma, mis. https://pt-gmg.vercel.app
 * - GOOGLE_APPS_SCRIPT_URL             : URL Web App Apps Script (https://script.google.com/macros/s/.../exec)
 * - GOOGLE_DRIVE_FOLDER_ID             : ID folder induk Google Drive (diteruskan ke Apps Script)
 * - IMAGEKIT_PRIVATE_KEY               : Private key ImageKit.io (server-only)
 * - IMAGEKIT_PUBLIC_KEY                : Public key ImageKit.io (non-secret)
 * - IMAGEKIT_UPLOAD_FOLDER             : Folder utama upload ImageKit (subfolder /keuangan & /catatan otomatis)
 * - IMAGEKIT_URL_ENDPOINT              : Endpoint ImageKit.io, mis. https://ik.imagekit.io/gmg
 * - SESSION_SECRET                     : Secret acak panjang untuk tanda tangan HMAC sesi
 *
 * Seluruh endpoint, parameter kueri, respons JSON, dan nama tabel/kolom SQL
 * menggunakan Bahasa Indonesia (snake_case).
 */

const NAMA_COOKIE_SESI = 'gmg_sesi_admin';
const DURASI_SESI_JAM = 12;
const ITERASI_PBKDF2 = 100000;
const BATAS_UNGGAH_GAMBAR_BYTE = 5 * 1024 * 1024;
const BATAS_UNGGAH_GDRIVE_BYTE = 10 * 1024 * 1024;
const HASH_NONAKTIF_SEED = '$NONAKTIF_ATUR_VIA_API_BOOTSTRAP$';

const MIME_GAMBAR_DIIZINKAN = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const REGEX_ID_BERKAS_IMAGEKIT = /^[a-zA-Z0-9_-]{6,120}$/;
const REGEX_ID_BERKAS_GOOGLE = /^[a-zA-Z0-9_-]{10,120}$/;
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_USERNAME = /^[a-z0-9][a-z0-9._@-]{1,38}[a-z0-9]$/;

const PERAN_VALID = new Set(['sales', 'viewer', 'editor', 'admin', 'super_admin']);

const HAK_AKSES = {
  sales: new Set([
    'baca:pencapaian',
    'baca:catatan',
    'baca:dokumen_gdrive',
    'baca:klien',
    'tulis:klien',
    'baca:layanan_pelanggan',
    'tulis:layanan_pelanggan',
    'baca:mitra',
  ]),
  viewer: new Set([
    'baca:pencapaian',
    'baca:keuangan',
    'baca:rencana_anggaran',
    'baca:catatan',
    'baca:dokumen_gdrive',
    'baca:legalitas',
    'baca:klien',
    'baca:layanan_pelanggan',
    'baca:mitra',
  ]),
  editor: new Set([
    'baca:pencapaian',
    'tulis:pencapaian',
    'baca:keuangan',
    'baca:rencana_anggaran',
    'baca:catatan',
    'tulis:catatan',
    'baca:dokumen_gdrive',
    'tulis:dokumen_gdrive',
    'baca:legalitas',
    'baca:klien',
    'tulis:klien',
    'baca:layanan_pelanggan',
    'tulis:layanan_pelanggan',
    'baca:mitra',
    'tulis:mitra',
  ]),
  admin: new Set([
    'baca:log_audit',
    'baca:pencapaian',
    'tulis:pencapaian',
    'baca:keuangan',
    'tulis:keuangan',
    'baca:rencana_anggaran',
    'tulis:rencana_anggaran',
    'baca:catatan',
    'tulis:catatan',
    'baca:dokumen_gdrive',
    'tulis:dokumen_gdrive',
    'baca:legalitas',
    'tulis:legalitas',
    'baca:klien',
    'tulis:klien',
    'baca:layanan_pelanggan',
    'tulis:layanan_pelanggan',
    'baca:mitra',
    'tulis:mitra',
  ]),
  super_admin: new Set(['*']),
};

function memilikiIzin(peran, izin) {
  const daftar = HAK_AKSES[peran];
  if (!daftar) return false;
  return daftar.has('*') || daftar.has(izin);
}

const DEFAULT_MITRA_ID = 'mitra-gmg';

function ambilMitraIdPelaku(pelaku) {
  const raw = String(pelaku?.mitra_id || '').trim();
  return raw || DEFAULT_MITRA_ID;
}

function normalisasiFolderIdGoogle(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  // Support pasting full Google Drive folder URL
  const match = clean.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
  const candidate = match ? match[1] : clean;
  if (!REGEX_ID_BERKAS_GOOGLE.test(candidate)) return null;
  return candidate;
}

async function ambilInfoMitraTenant(env, mitraId) {
  const id = String(mitraId || DEFAULT_MITRA_ID).trim() || DEFAULT_MITRA_ID;
  try {
    return await env.D1.prepare(
      `SELECT id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, folder_id_management, folder_id_sales, status_kerjasama
         FROM mitra
        WHERE id = ?
        LIMIT 1`,
    )
      .bind(id)
      .first();
  } catch {
    return null;
  }
}

async function selesaikanRootFolderGdrive(env, pelaku, rawScope) {
  const scopeDiminta = String(rawScope || '').trim().toLowerCase();
  const adalahSales = pelaku?.peran === 'sales';

  if (adalahSales && scopeDiminta === 'management') {
    return {
      ok: false,
      status: 403,
      pesan: 'Akun sales hanya memiliki akses ke folder Google Drive Sales.',
    };
  }

  const scope = adalahSales
    ? 'sales'
    : scopeDiminta === 'sales'
      ? 'sales'
      : 'management';

  const tenant = await ambilInfoMitraTenant(env, ambilMitraIdPelaku(pelaku));
  const folderMgmt = normalisasiFolderIdGoogle(tenant?.folder_id_management);
  const folderSales = normalisasiFolderIdGoogle(tenant?.folder_id_sales);
  const envFallback = normalisasiFolderIdGoogle(bacaEnv(env, 'GOOGLE_DRIVE_FOLDER_ID'));

  const rootFolderId =
    scope === 'sales'
      ? folderSales || envFallback
      : folderMgmt || envFallback;

  return {
    ok: true,
    scope,
    rootFolderId,
    sumberFolder:
      scope === 'sales'
        ? folderSales
          ? 'mitra_sales'
          : 'env_default'
        : folderMgmt
          ? 'mitra_management'
          : 'env_default',
    mitra_id: ambilMitraIdPelaku(pelaku),
  };
}

// ----------------------------------------------------------------------------
// Utilitas Header, CORS & Respons JSON
// ----------------------------------------------------------------------------

function bersihkanNilaiEnv(nilai) {
  let teks = String(nilai ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
  if (
    teks.length >= 2 &&
    ((teks.startsWith('"') && teks.endsWith('"')) ||
      (teks.startsWith("'") && teks.endsWith("'")))
  ) {
    teks = teks.slice(1, -1).trim();
  }
  return teks;
}

function bacaEnv(env, nama) {
  return bersihkanNilaiEnv(env?.[nama]);
}

function validasiUrlEndpointImageKit(raw) {
  const url = validasiUrlHttps(raw);
  if (!url) return null;
  if (/GANTI_ID_IMAGEKIT_ANDA/i.test(url)) return null;
  return url;
}

function inferMimeGambarDariNama(namaBerkas, tipeAwal) {
  const bersih = String(tipeAwal || '').trim().toLowerCase().split(';')[0];
  if (MIME_GAMBAR_DIIZINKAN.has(bersih)) return bersih;
  const nama = String(namaBerkas || '').trim().toLowerCase();
  if (nama.endsWith('.jpg') || nama.endsWith('.jpeg')) return 'image/jpeg';
  if (nama.endsWith('.png')) return 'image/png';
  if (nama.endsWith('.webp')) return 'image/webp';
  if (nama.endsWith('.gif')) return 'image/gif';
  return bersih;
}

function parseOriginDiizinkan(env) {
  const mentah = bacaEnv(env, 'ALLOWED_ORIGINS');
  if (!mentah) return [];
  return mentah
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
}

function bangunHeaderCors(request, env) {
  const origin = (request.headers.get('Origin') || '').replace(/\/+$/, '');
  const diizinkan = parseOriginDiizinkan(env);
  if (!origin) return {};
  if (diizinkan.includes(origin.toLowerCase())) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers':
        'Content-Type, Authorization, X-GMG-Admin-Token, X-Bootstrap-Token, If-None-Match, X-GMG-Sync-Version',
      'Access-Control-Expose-Headers':
        'ETag, X-GMG-Sync-Version, X-GMG-Delta-Count, X-GMG-Cache-State',
      Vary: 'Origin',
    };
  }
  return {};
}

// ----------------------------------------------------------------------------
// Mesin Sinkronisasi Optimal D1 (Versi Ringan, ETag/304, Delta & Batch)
// ----------------------------------------------------------------------------
// Menggunakan metadata dalam memori isolate + fallback COUNT/MAX pada tabel
// eksisting tanpa mengubah skema SQL (tetap 1:1 dengan schema.sql & seed).

const MODUL_SINKRON_TABEL = {
  pencapaian: { tabel: 'pencapaian', kolomWaktu: 'diperbarui_pada' },
  keuangan: { tabel: 'keuangan', kolomWaktu: 'diperbarui_pada' },
  rencana_anggaran: { tabel: 'rencana_anggaran', kolomWaktu: 'diperbarui_pada' },
  catatan: { tabel: 'catatan', kolomWaktu: 'diperbarui_pada' },
  dokumen_gdrive: { tabel: 'dokumen_gdrive', kolomWaktu: 'diperbarui_pada' },
  legalitas: { tabel: 'daftar_periksa_legalitas', kolomWaktu: 'diperbarui_pada' },
  klien: { tabel: 'klien', kolomWaktu: 'diperbarui_pada' },
  layanan_pelanggan: { tabel: 'pelanggan_solusi', kolomWaktu: 'diperbarui_pada' },
  mitra: { tabel: 'mitra', kolomWaktu: 'diperbarui_pada' },
};

const DAFTAR_MODUL_SINKRON = Object.keys(MODUL_SINKRON_TABEL);
const petaVersiModul = new Map();
const TTL_CACHE_VERSI_MS = 10000;

function bersihkanParameterSejak(mentah) {
  const teks = String(mentah || '').trim();
  if (!teks) return '';
  const ts = Date.parse(teks);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toISOString();
}

function cocokEtag(request, etag) {
  if (!etag) return false;
  const header = String(request.headers.get('If-None-Match') || '').trim();
  if (!header) return false;
  if (header === '*') return true;
  const bagian = header.split(',').map((s) => s.trim());
  const normal = etag.replace(/^W\//, '');
  return bagian.some((b) => b === etag || b.replace(/^W\//, '') === normal);
}

function kunciVersiModul(modul, tenantId = DEFAULT_MITRA_ID) {
  return `${tenantId || DEFAULT_MITRA_ID}::${modul}`;
}

function bangunEtagDariInfo(modul, info, tenantId = DEFAULT_MITRA_ID) {
  const raw = `${tenantId || DEFAULT_MITRA_ID}:${modul}:${info.jumlah}:${info.versi}:${info.diperbarui_terakhir || ''}`;
  return `W/"gmg-${encodeURIComponent(raw)}"`;
}

function catatPerubahanModul(modul, waktuIso = sekarangIso(), tenantId = DEFAULT_MITRA_ID) {
  if (!MODUL_SINKRON_TABEL[modul]) return 1;
  const key = kunciVersiModul(modul, tenantId);
  const lama = petaVersiModul.get(key);
  const versiBaru = (lama?.versi || 0) + 1;
  const jumlah = lama ? Math.max(0, lama.jumlah) : -1;
  petaVersiModul.set(key, {
    versi: versiBaru,
    jumlah,
    diperbarui_terakhir: waktuIso,
    dicek_pada_ms: 0, // Paksa COUNT segar saat GET versi berikutnya jika jumlah belum pasti
  });
  return versiBaru;
}

async function ambilInfoVersiModul(env, modul, paksaSegar = false, tenantId = DEFAULT_MITRA_ID) {
  const meta = MODUL_SINKRON_TABEL[modul];
  if (!meta) return null;
  const tenant = tenantId || DEFAULT_MITRA_ID;
  const key = kunciVersiModul(modul, tenant);
  const sekarang = Date.now();
  const cached = petaVersiModul.get(key);
  if (
    !paksaSegar &&
    cached &&
    cached.jumlah >= 0 &&
    cached.dicek_pada_ms > 0 &&
    sekarang - cached.dicek_pada_ms < TTL_CACHE_VERSI_MS
  ) {
    return {
      modul,
      mitra_id: tenant,
      versi: cached.versi,
      jumlah: cached.jumlah,
      diperbarui_terakhir: cached.diperbarui_terakhir,
      etag: bangunEtagDariInfo(modul, cached, tenant),
      dari_cache: true,
    };
  }

  const sql =
    modul === 'mitra'
      ? `SELECT COUNT(*) AS jumlah, MAX("${meta.kolomWaktu}") AS terakhir FROM "${meta.tabel}" WHERE mitra_id = ? AND jenis_mitra = 'prinsipal'`
      : `SELECT COUNT(*) AS jumlah, MAX("${meta.kolomWaktu}") AS terakhir FROM "${meta.tabel}" WHERE mitra_id = ?`;
  const row = await env.D1.prepare(sql).bind(tenant).first();
  const jumlah = Number(row?.jumlah ?? 0);
  const terakhir = row?.terakhir ? String(row.terakhir) : '';
  const versi = cached
    ? cached.jumlah !== jumlah || cached.diperbarui_terakhir !== terakhir
      ? Math.max(cached.versi + 1, 1)
      : Math.max(cached.versi, 1)
    : 1;
  const next = {
    versi,
    jumlah,
    diperbarui_terakhir: terakhir,
    dicek_pada_ms: sekarang,
  };
  petaVersiModul.set(key, next);
  return {
    modul,
    mitra_id: tenant,
    versi: next.versi,
    jumlah: next.jumlah,
    diperbarui_terakhir: next.diperbarui_terakhir,
    etag: bangunEtagDariInfo(modul, next, tenant),
    dari_cache: false,
  };
}

function responsNotModified(request, env, etag, headerTambahan = {}) {
  return new Response(null, {
    status: 304,
    headers: {
      ETag: etag,
      'Cache-Control': 'no-store, private',
      'X-GMG-Cache-State': 'not-modified',
      ...bangunHeaderCors(request, env),
      ...headerTambahan,
    },
  });
}

async function responsKoleksiOptimal(
  request,
  env,
  modul,
  daftarData,
  sejakIso = '',
  infoVersiSudahAda = null,
  tenantId = DEFAULT_MITRA_ID,
) {
  const tenant = tenantId || DEFAULT_MITRA_ID;
  const info = infoVersiSudahAda || (await ambilInfoVersiModul(env, modul, false, tenant));
  const etag = sejakIso
    ? `W/"gmg-${tenant}:${modul}:delta:${encodeURIComponent(sejakIso)}:${daftarData.length}:${info?.versi || 1}"`
    : info?.etag || `W/"gmg-${tenant}:${modul}:${daftarData.length}:1"`;
  if (!sejakIso && cocokEtag(request, etag)) {
    return responsNotModified(request, env, etag, {
      'X-GMG-Sync-Version': String(info?.versi || 1),
    });
  }
  return responsJson(
    200,
    {
      ok: true,
      mitra_id: tenant,
      data: daftarData,
      delta: Boolean(sejakIso),
      sejak: sejakIso || null,
      versi_modul: info?.versi || 1,
      diperbarui_terakhir: info?.diperbarui_terakhir || null,
      jumlah_total: info?.jumlah ?? daftarData.length,
    },
    request,
    env,
    {
      ETag: etag,
      'X-GMG-Sync-Version': String(info?.versi || 1),
      'X-GMG-Delta-Count': String(daftarData.length),
      'X-GMG-Cache-State': sejakIso ? 'delta' : 'fresh',
    },
  );
}

function responsMutasiOptimal(status, modul, id, request, env, waktu = sekarangIso(), extra = {}, tenantId = DEFAULT_MITRA_ID) {
  const versi = catatPerubahanModul(modul, waktu, tenantId);
  return responsJson(
    status,
    { ok: true, id, mitra_id: tenantId || DEFAULT_MITRA_ID, versi_modul: versi, diperbarui_pada: waktu, ...extra },
    request,
    env,
    { 'X-GMG-Sync-Version': String(versi) },
  );
}

async function bangunStatementBatchItem(env, pelaku, op, waktu) {
  const modul = bersihkanTeks(op?.modul, 40);
  const aksi = op?.aksi === 'hapus' ? 'hapus' : op?.aksi === 'upsert' ? 'upsert' : '';
  const id = bersihkanTeks(op?.id, 100);
  const d = op?.data && typeof op.data === 'object' ? op.data : {};
  const tenantId = ambilMitraIdPelaku(pelaku);
  if (!modul || !aksi || !id || !MODUL_SINKRON_TABEL[modul]) {
    return { ok: false, modul, id, alasan: 'Operasi atau modul tidak valid.' };
  }

  const izinTulis = `tulis:${modul}`;
  if (!memilikiIzin(pelaku.peran, izinTulis)) {
    return { ok: false, modul, id, status: 403, alasan: 'Tidak memiliki izin tulis.' };
  }

  if (aksi === 'hapus') {
    const namaTabel = MODUL_SINKRON_TABEL[modul].tabel;
    const stmt =
      modul === 'mitra'
        ? env.D1.prepare(`DELETE FROM "mitra" WHERE id = ? AND mitra_id = ? AND jenis_mitra = 'prinsipal'`).bind(id, tenantId)
        : env.D1.prepare(`DELETE FROM "${namaTabel}" WHERE id = ? AND mitra_id = ?`).bind(id, tenantId);
    return { ok: true, modul, aksi, id, stmt };
  }

  // Upsert per modul dengan skema Bahasa Indonesia eksisting (dukung batch multi-statement atomik)
  if (modul === 'pencapaian') {
    const judul = bersihkanTeks(d.judul, 200);
    if (!judul) return { ok: false, modul, id, alasan: 'judul wajib diisi.' };
    const stmts = [
      env.D1.prepare(
        `INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           fase = excluded.fase,
           judul = excluded.judul,
           deskripsi = excluded.deskripsi,
           penanggung_jawab = excluded.penanggung_jawab,
           target_waktu = excluded.target_waktu,
           status = excluded.status,
           progres_persen = excluded.progres_persen,
           bukti_pencapaian = excluded.bukti_pencapaian,
           kustom = excluded.kustom,
           pernah_diperbarui = excluded.pernah_diperbarui,
           diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE pencapaian.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        bersihkanTeks(d.fase || 'Target Internal', 80),
        judul,
        bersihkanTeks(d.deskripsi, 2000),
        bersihkanTeks(d.penanggung_jawab || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.target_waktu || waktu.slice(0, 10), 40),
        bersihkanTeks(d.status || 'belum', 20),
        Math.min(100, validasiAngkaBulat(d.progres_persen || 0, 0) || 0),
        bersihkanTeks(d.bukti_pencapaian, 500),
        d.kustom === 0 || d.kustom === false ? 0 : 1,
        d.pernah_diperbarui === 0 || d.pernah_diperbarui === false ? 0 : 1,
        bersihkanTeks(d.diperbarui_oleh_nama || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        waktu,
      ),
    ];
    if (Array.isArray(d.riwayat_pencapaian)) {
      stmts.push(
        env.D1.prepare(`DELETE FROM riwayat_pencapaian WHERE id_pencapaian = ? AND mitra_id = ?`).bind(id, tenantId),
      );
      for (const r of d.riwayat_pencapaian.slice(0, 100)) {
        const progres = Math.min(100, validasiAngkaBulat(r?.progres_persen ?? 0, 0) ?? 0);
        const status = bersihkanTeks(
          r?.status || (progres >= 100 ? 'tercapai' : progres > 0 ? 'proses' : 'belum'),
          20,
        );
        stmts.push(
          env.D1.prepare(
            `INSERT INTO riwayat_pencapaian (id, mitra_id, id_pencapaian, progres_persen, progres_sebelumnya, status, status_sebelumnya, catatan_pencapaian, oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            r?.id ? bersihkanTeks(r.id, 100) : buatId('rwyp'),
            tenantId,
            id,
            progres,
            r?.progres_sebelumnya !== null && r?.progres_sebelumnya !== undefined
              ? Math.min(100, validasiAngkaBulat(r.progres_sebelumnya, 0) ?? 0)
              : null,
            status,
            r?.status_sebelumnya ? bersihkanTeks(r.status_sebelumnya, 20) : null,
            bersihkanTeks(r?.catatan_pencapaian, 1000),
            bersihkanTeks(r?.oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(r?.dibuat_pada || waktu, 40),
          ),
        );
      }
    }
    return { ok: true, modul, aksi, id, stmts };
  }

  if (modul === 'keuangan') {
    const deskripsi = bersihkanTeks(d.deskripsi, 400);
    const nominal = validasiAngkaBulat(d.nominal_rp, 1);
    if (!deskripsi || !nominal) {
      return { ok: false, modul, id, alasan: 'deskripsi dan nominal_rp (> 0) wajib.' };
    }
    const jenisValid = normalisasiJenisKeuangan(d.jenis);
    const divisiValid = normalisasiDivisiKeuangan(d.divisi);
    const kategoriPos = bersihkanTeks(d.kategori_pos || 'Umum', 80) || 'Umum';
    const idRencanaMentah = d.id_rencana ? bersihkanTeks(d.id_rencana, 80) : null;
    const idRencanaParam =
      jenisValid === 'pengeluaran' && idRencanaMentah && idRencanaMentah !== id
        ? idRencanaMentah
        : null;
    const tanggalValid = bersihkanTeks(d.tanggal || waktu.slice(0, 10), 20) || waktu.slice(0, 10);
    return {
      ok: true,
      modul,
      aksi,
      id,
      stmt: env.D1.prepare(
        `INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, referensi_dokumen, id_rencana, url_bukti_imagekit, nama_berkas_bukti, id_berkas_imagekit, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM keuangan WHERE id = ? AND mitra_id = ? LIMIT 1), ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           tanggal = excluded.tanggal,
           jenis = excluded.jenis,
           kategori_pos = excluded.kategori_pos,
           divisi = excluded.divisi,
           deskripsi = excluded.deskripsi,
           nominal_rp = excluded.nominal_rp,
           referensi_dokumen = excluded.referensi_dokumen,
           id_rencana = excluded.id_rencana,
           url_bukti_imagekit = excluded.url_bukti_imagekit,
           nama_berkas_bukti = excluded.nama_berkas_bukti,
           id_berkas_imagekit = excluded.id_berkas_imagekit,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE keuangan.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        tanggalValid,
        jenisValid,
        kategoriPos,
        divisiValid,
        deskripsi,
        nominal,
        bersihkanTeks(d.referensi_dokumen, 120),
        idRencanaParam,
        tenantId,
        validasiUrlHttps(d.url_bukti_imagekit),
        d.nama_berkas_bukti ? bersihkanTeks(d.nama_berkas_bukti, 140) : null,
        d.id_berkas_imagekit ? bersihkanTeks(d.id_berkas_imagekit, 120) : null,
        bersihkanTeks(d.dicatat_oleh_nama || pelaku.nama_lengkap, 120) || 'Admin GMG',
        bersihkanTeks(d.dibuat_pada || waktu, 40) || waktu,
        waktu,
      ),
    };
  }

  if (modul === 'rencana_anggaran') {
    const pos = bersihkanTeks(d.pos_anggaran, 160);
    if (!pos) return { ok: false, modul, id, alasan: 'pos_anggaran wajib.' };
    return {
      ok: true,
      modul,
      aksi,
      id,
      stmt: env.D1.prepare(
        `INSERT INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           pos_anggaran = excluded.pos_anggaran,
           tipe = excluded.tipe,
           keterangan = excluded.keterangan,
           anggaran_rp = excluded.anggaran_rp,
           bulan_1_rp = excluded.bulan_1_rp,
           bulan_2_rp = excluded.bulan_2_rp,
           bulan_3_rp = excluded.bulan_3_rp,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE rencana_anggaran.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        pos,
        bersihkanTeks(d.tipe || 'biaya', 20),
        bersihkanTeks(d.keterangan, 500),
        validasiAngkaBulat(d.anggaran_rp || 0, 0) || 0,
        validasiAngkaBulat(d.bulan_1_rp || 0, 0) || 0,
        validasiAngkaBulat(d.bulan_2_rp || 0, 0) || 0,
        validasiAngkaBulat(d.bulan_3_rp || 0, 0) || 0,
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        waktu,
      ),
    };
  }

  if (modul === 'catatan') {
    const judul = bersihkanTeks(d.judul, 200);
    const isi = String(d.isi ?? '').trim().slice(0, 20000);
    if (!judul || !isi) {
      return { ok: false, modul, id, alasan: 'judul dan isi wajib diisi.' };
    }
    const stmts = [
      env.D1.prepare(
        `INSERT INTO catatan (id, mitra_id, judul, kategori, isi, disematkan, status, id_penulis, nama_penulis, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           judul = excluded.judul,
           kategori = excluded.kategori,
           isi = excluded.isi,
           disematkan = excluded.disematkan,
           status = excluded.status,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE catatan.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        judul,
        bersihkanTeks(d.kategori || 'Umum', 80),
        isi,
        d.disematkan ? 1 : 0,
        bersihkanTeks(d.status || 'terbuka', 20),
        bersihkanTeks(d.id_penulis || pelaku.id, 100),
        bersihkanTeks(d.nama_penulis || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        waktu,
      ),
    ];
    if (Array.isArray(d.lampiran_gambar)) {
      stmts.push(
        env.D1.prepare(`DELETE FROM lampiran_gambar_catatan WHERE id_catatan = ? AND mitra_id = ?`).bind(id, tenantId),
      );
      for (const g of d.lampiran_gambar.slice(0, 20)) {
        stmts.push(
          env.D1.prepare(
            `INSERT INTO lampiran_gambar_catatan (id, mitra_id, id_catatan, nama_berkas, tipe_mime, ukuran_byte, url_imagekit, id_berkas_imagekit, id_media_lokal, diunggah_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            g?.id ? bersihkanTeks(g.id, 100) : buatId('lmp'),
            tenantId,
            id,
            bersihkanTeks(g?.nama_berkas || 'lampiran.jpg', 140),
            bersihkanTeks(g?.tipe_mime || 'image/jpeg', 60),
            validasiAngkaBulat(g?.ukuran_byte || 0, 0) || 0,
            validasiUrlHttps(g?.url_imagekit),
            g?.id_berkas_imagekit ? bersihkanTeks(g.id_berkas_imagekit, 120) : null,
            g?.id_media_lokal ? bersihkanTeks(g.id_media_lokal, 120) : null,
            bersihkanTeks(g?.diunggah_pada || waktu, 40),
          ),
        );
      }
    }
    return { ok: true, modul, aksi, id, stmts };
  }

  if (modul === 'dokumen_gdrive') {
    const judul = bersihkanTeks(d.judul, 160);
    if (!judul) return { ok: false, modul, id, alasan: 'judul dokumen wajib diisi.' };
    return {
      ok: true,
      modul,
      aksi,
      id,
      stmt: env.D1.prepare(
        `INSERT INTO dokumen_gdrive (id, mitra_id, judul, kategori_rak, nomor_dokumen, tanggal_dokumen, divisi, ringkasan, tipe_dokumen, nama_berkas, ukuran_byte, tipe_mime, url_berkas, id_berkas_google, url_sematan_google, konten_docs, konten_sheet_json, sumber, status_arsip, diarsipkan_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           judul = excluded.judul,
           kategori_rak = excluded.kategori_rak,
           nomor_dokumen = excluded.nomor_dokumen,
           tanggal_dokumen = excluded.tanggal_dokumen,
           divisi = excluded.divisi,
           ringkasan = excluded.ringkasan,
           tipe_dokumen = excluded.tipe_dokumen,
           nama_berkas = excluded.nama_berkas,
           ukuran_byte = excluded.ukuran_byte,
           tipe_mime = excluded.tipe_mime,
           url_berkas = excluded.url_berkas,
           id_berkas_google = excluded.id_berkas_google,
           url_sematan_google = excluded.url_sematan_google,
           konten_docs = excluded.konten_docs,
           konten_sheet_json = excluded.konten_sheet_json,
           sumber = excluded.sumber,
           status_arsip = excluded.status_arsip,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE dokumen_gdrive.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        judul,
        bersihkanTeks(d.kategori_rak || 'Umum', 80) || 'Umum',
        bersihkanTeks(d.nomor_dokumen || '-', 100),
        bersihkanTeks(d.tanggal_dokumen || waktu.slice(0, 10), 20),
        bersihkanTeks(d.divisi || 'korporat', 30),
        bersihkanTeks(d.ringkasan, 1000),
        bersihkanTeks(d.tipe_dokumen || 'file', 20),
        d.nama_berkas ? bersihkanTeks(d.nama_berkas, 140) : null,
        d.ukuran_byte ? validasiAngkaBulat(d.ukuran_byte, 0) : null,
        d.tipe_mime ? bersihkanTeks(d.tipe_mime, 120) : null,
        validasiUrlHttps(d.url_berkas, ['docs.google.com', 'drive.google.com']),
        d.id_berkas_google ? bersihkanTeks(d.id_berkas_google, 120) : null,
        validasiUrlHttps(d.url_sematan_google, ['docs.google.com', 'drive.google.com']),
        d.konten_docs ?? null,
        d.konten_sheet_json
          ? (typeof d.konten_sheet_json === 'string'
              ? d.konten_sheet_json
              : JSON.stringify(d.konten_sheet_json))
          : null,
        bersihkanTeks(d.sumber || 'google_apps_script', 30),
        bersihkanTeks(d.status_arsip || 'aktif', 20),
        bersihkanTeks(d.diarsipkan_oleh_nama || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        waktu,
      ),
    };
  }

  if (modul === 'legalitas') {
    const komponen = bersihkanTeks(d.komponen || id, 200);
    return {
      ok: true,
      modul,
      aksi,
      id,
      stmt: env.D1.prepare(
        `INSERT INTO daftar_periksa_legalitas (id, mitra_id, komponen, target_tindakan, penanggung_jawab, tenggat_waktu, kondisi_awal, kondisi_saat_ini, status, catatan, diperbarui_oleh_email, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           komponen = COALESCE(NULLIF(excluded.komponen, ''), daftar_periksa_legalitas.komponen),
           target_tindakan = COALESCE(NULLIF(excluded.target_tindakan, ''), daftar_periksa_legalitas.target_tindakan),
           penanggung_jawab = COALESCE(NULLIF(excluded.penanggung_jawab, ''), daftar_periksa_legalitas.penanggung_jawab),
           tenggat_waktu = COALESCE(NULLIF(excluded.tenggat_waktu, ''), daftar_periksa_legalitas.tenggat_waktu),
           kondisi_saat_ini = excluded.kondisi_saat_ini,
           status = excluded.status,
           catatan = excluded.catatan,
           diperbarui_oleh_email = excluded.diperbarui_oleh_email,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE daftar_periksa_legalitas.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        komponen,
        bersihkanTeks(d.target_tindakan || '-', 500),
        bersihkanTeks(d.penanggung_jawab || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.tenggat_waktu || waktu.slice(0, 10), 40),
        bersihkanTeks(d.kondisi_awal || d.kondisi_saat_ini || '-', 500),
        bersihkanTeks(d.kondisi_saat_ini || '-', 500),
        bersihkanTeks(d.status || 'belum', 20),
        bersihkanTeks(d.catatan, 1000),
        pelaku.email,
        waktu,
      ),
    };
  }

  if (modul === 'klien') {
    const namaLokasi = bersihkanTeks(d.nama_lokasi, 160);
    if (!namaLokasi) return { ok: false, modul, id, alasan: 'nama_lokasi wajib diisi.' };
    const stmts = [
      env.D1.prepare(
        `INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           nama_lokasi = excluded.nama_lokasi,
           kategori = excluded.kategori,
           industri = excluded.industri,
           kota_provinsi = excluded.kota_provinsi,
           alamat_singkat = excluded.alamat_singkat,
           provinsi_id = excluded.provinsi_id,
           provinsi = excluded.provinsi,
           kota_kab_id = excluded.kota_kab_id,
           kota_kab = excluded.kota_kab,
           kecamatan_id = excluded.kecamatan_id,
           kecamatan = excluded.kecamatan,
           desa_kelurahan_id = excluded.desa_kelurahan_id,
           desa_kelurahan = excluded.desa_kelurahan,
           detail_jalan = excluded.detail_jalan,
           rt = excluded.rt,
           rw = excluded.rw,
           kode_pos = excluded.kode_pos,
           kontak_pic_ringkas = excluded.kontak_pic_ringkas,
           situs_web = excluded.situs_web,
           telepon_perusahaan = excluded.telepon_perusahaan,
           whatsapp_perusahaan = excluded.whatsapp_perusahaan,
           email_perusahaan = excluded.email_perusahaan,
           nama_pic = excluded.nama_pic,
           jabatan_pic = excluded.jabatan_pic,
           whatsapp_pic = excluded.whatsapp_pic,
           email_pic = excluded.email_pic,
           divisi_minat = excluded.divisi_minat,
           status_pipeline = excluded.status_pipeline,
           estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
           garis_lintang = excluded.garis_lintang,
           garis_bujur = excluded.garis_bujur,
           catatan_lapangan = excluded.catatan_lapangan,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE klien.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        namaLokasi,
        bersihkanTeks(d.kategori || 'lead', 40),
        bersihkanTeks(d.industri || 'Umum', 100),
        bersihkanTeks(d.kota_provinsi || '-', 120),
        bersihkanTeks(d.alamat_singkat, 300),
        d.provinsi_id ? bersihkanTeks(d.provinsi_id, 40) : null,
        d.provinsi ? bersihkanTeks(d.provinsi, 120) : null,
        d.kota_kab_id ? bersihkanTeks(d.kota_kab_id, 40) : null,
        d.kota_kab ? bersihkanTeks(d.kota_kab, 120) : null,
        d.kecamatan_id ? bersihkanTeks(d.kecamatan_id, 40) : null,
        d.kecamatan ? bersihkanTeks(d.kecamatan, 120) : null,
        d.desa_kelurahan_id ? bersihkanTeks(d.desa_kelurahan_id, 40) : null,
        d.desa_kelurahan ? bersihkanTeks(d.desa_kelurahan, 120) : null,
        d.detail_jalan ? bersihkanTeks(d.detail_jalan, 250) : null,
        d.rt ? bersihkanTeks(d.rt, 12) : null,
        d.rw ? bersihkanTeks(d.rw, 12) : null,
        d.kode_pos ? bersihkanTeks(d.kode_pos, 16) : null,
        bersihkanTeks(d.kontak_pic_ringkas, 200),
        validasiUrlHttps(d.situs_web),
        d.telepon_perusahaan ? bersihkanTeks(d.telepon_perusahaan, 40) : null,
        d.whatsapp_perusahaan ? bersihkanTeks(d.whatsapp_perusahaan, 40) : null,
        d.email_perusahaan ? bersihkanTeks(d.email_perusahaan, 120) : null,
        d.nama_pic ? bersihkanTeks(d.nama_pic, 120) : null,
        d.jabatan_pic ? bersihkanTeks(d.jabatan_pic, 120) : null,
        d.whatsapp_pic ? bersihkanTeks(d.whatsapp_pic, 40) : null,
        d.email_pic ? bersihkanTeks(d.email_pic, 120) : null,
        bersihkanTeks(d.divisi_minat || 'gmg_technology', 30),
        bersihkanTeks(d.status_pipeline || 'prospek_baru', 40),
        validasiAngkaBulat(d.estimasi_nilai_juta_rp || 0, 0) || 0,
        Number.isFinite(Number(d.garis_lintang)) ? Number(d.garis_lintang) : null,
        Number.isFinite(Number(d.garis_bujur)) ? Number(d.garis_bujur) : null,
        bersihkanTeks(d.catatan_lapangan, 2000),
        bersihkanTeks(d.dibuat_oleh_nama || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        bersihkanTeks(d.diperbarui_pada || waktu, 40),
      ),
    ];
    if (Array.isArray(d.riwayat_klien)) {
      stmts.push(env.D1.prepare(`DELETE FROM riwayat_klien WHERE id_klien = ? AND mitra_id = ?`).bind(id, tenantId));
      for (const r of d.riwayat_klien.slice(0, 150)) {
        stmts.push(
          env.D1.prepare(
            `INSERT INTO riwayat_klien (id, mitra_id, id_klien, judul, detail, kategori, tanggal, respon, oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            r?.id ? bersihkanTeks(r.id, 100) : buatId('rkl'),
            tenantId,
            id,
            bersihkanTeks(r?.judul || 'Aktivitas', 160),
            bersihkanTeks(r?.detail, 2000),
            bersihkanTeks(r?.kategori || 'Catatan Aktivitas', 80),
            r?.tanggal ? bersihkanTeks(r.tanggal, 20) : waktu.slice(0, 10),
            r?.respon ? bersihkanTeks(r.respon, 500) : null,
            bersihkanTeks(r?.oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(r?.dibuat_pada || waktu, 40),
          ),
        );
      }
    }
    if (Array.isArray(d.dokumen_terkirim_klien)) {
      stmts.push(env.D1.prepare(`DELETE FROM dokumen_terkirim_klien WHERE id_klien = ? AND mitra_id = ?`).bind(id, tenantId));
      for (const doc of d.dokumen_terkirim_klien.slice(0, 100)) {
        stmts.push(
          env.D1.prepare(
            `INSERT INTO dokumen_terkirim_klien (id, mitra_id, id_klien, nama_berkas, kategori_dokumen, tanggal_kirim, catatan, tautan_eksternal, nama_berkas_lampiran, tipe_mime, ukuran_byte, dikirim_oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            doc?.id ? bersihkanTeks(doc.id, 100) : buatId('dkl'),
            tenantId,
            id,
            bersihkanTeks(doc?.nama_berkas || 'Dokumen', 160),
            bersihkanTeks(doc?.kategori_dokumen || 'Lainnya', 60),
            bersihkanTeks(doc?.tanggal_kirim || waktu.slice(0, 10), 20),
            bersihkanTeks(doc?.catatan, 1000),
            validasiUrlHttps(doc?.tautan_eksternal),
            doc?.nama_berkas_lampiran ? bersihkanTeks(doc.nama_berkas_lampiran, 140) : null,
            doc?.tipe_mime ? bersihkanTeks(doc.tipe_mime, 100) : null,
            doc?.ukuran_byte ? validasiAngkaBulat(doc.ukuran_byte, 0) : null,
            bersihkanTeks(doc?.dikirim_oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(doc?.dibuat_pada || waktu, 40),
          ),
        );
      }
    }
    return { ok: true, modul, aksi, id, stmts };
  }

  if (modul === 'layanan_pelanggan') {
    const nama = bersihkanTeks(d.nama_pelanggan, 160);
    if (!nama) return { ok: false, modul, id, alasan: 'nama_pelanggan wajib diisi.' };
    const stmts = [
      env.D1.prepare(
        `INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           nama_pelanggan = excluded.nama_pelanggan,
           industri_perusahaan = excluded.industri_perusahaan,
           kontak = excluded.kontak,
           nama_pic = excluded.nama_pic,
           jabatan_pic = excluded.jabatan_pic,
           catatan_umum = excluded.catatan_umum,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE pelanggan_solusi.mitra_id = excluded.mitra_id`,
      ).bind(
        id,
        tenantId,
        nama,
        bersihkanTeks(d.industri_perusahaan || 'Umum', 100),
        bersihkanTeks(d.kontak, 160),
        bersihkanTeks(d.nama_pic, 120),
        bersihkanTeks(d.jabatan_pic, 120),
        bersihkanTeks(d.catatan_umum, 1500),
        bersihkanTeks(d.dibuat_oleh_nama || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        waktu,
      ),
    ];
    if (Array.isArray(d.layanan)) {
      const validKeys = new Set(['crm', 'hris', 'finance', 'it_produk', 'cetakan', 'printing_mesin']);
      for (const l of d.layanan) {
        const kunci = bersihkanTeks(l?.kunci_layanan, 40);
        if (!validKeys.has(kunci)) continue;
        const idLay = l?.id ? bersihkanTeks(l.id, 100) : `${id}__${kunci}`;
        stmts.push(
          env.D1.prepare(
            `INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id_pelanggan, kunci_layanan) DO UPDATE SET
               status = excluded.status,
               detail_progres = excluded.detail_progres,
               estimasi_nilai_rp = excluded.estimasi_nilai_rp,
               kompetitor_nama_produk = excluded.kompetitor_nama_produk,
               kompetitor_penyedia = excluded.kompetitor_penyedia,
               kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
               kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
               diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
               diperbarui_pada = excluded.diperbarui_pada
             WHERE layanan_pelanggan.mitra_id = excluded.mitra_id`,
          ).bind(
            idLay,
            tenantId,
            id,
            kunci,
            bersihkanTeks(l?.status || 'belum', 20),
            bersihkanTeks(l?.detail_progres, 1000),
            l?.estimasi_nilai_rp !== null && l?.estimasi_nilai_rp !== undefined
              ? validasiAngkaBulat(l.estimasi_nilai_rp, 0)
              : null,
            l?.kompetitor_nama_produk ? bersihkanTeks(l.kompetitor_nama_produk, 160) : null,
            l?.kompetitor_penyedia ? bersihkanTeks(l.kompetitor_penyedia, 160) : null,
            l?.kompetitor_lama_kontrak ? bersihkanTeks(l.kompetitor_lama_kontrak, 100) : null,
            l?.kompetitor_estimasi_harga_rp !== null && l?.kompetitor_estimasi_harga_rp !== undefined
              ? validasiAngkaBulat(l.kompetitor_estimasi_harga_rp, 0)
              : null,
            bersihkanTeks(l?.diperbarui_oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(l?.diperbarui_pada || waktu, 40),
          ),
        );
        if (Array.isArray(l?.riwayat)) {
          stmts.push(
            env.D1.prepare(
              `DELETE FROM riwayat_layanan_pelanggan WHERE mitra_id = ? AND id_layanan_pelanggan = (SELECT id FROM layanan_pelanggan WHERE id_pelanggan = ? AND kunci_layanan = ? AND mitra_id = ? LIMIT 1)`,
            ).bind(tenantId, id, kunci, tenantId),
          );
          for (const r of l.riwayat.slice(0, 100)) {
            stmts.push(
              env.D1.prepare(
                `INSERT INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada)
                 VALUES (?, ?, (SELECT id FROM layanan_pelanggan WHERE id_pelanggan = ? AND kunci_layanan = ? AND mitra_id = ? LIMIT 1), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ).bind(
                r?.id ? bersihkanTeks(r.id, 100) : buatId('rlp'),
                tenantId,
                id,
                kunci,
                tenantId,
                r?.kegiatan ? bersihkanTeks(r.kegiatan, 40) : null,
                bersihkanTeks(r?.status || 'belum', 20),
                r?.status_sebelumnya ? bersihkanTeks(r.status_sebelumnya, 20) : null,
                bersihkanTeks(r?.detail || '-', 1500),
                r?.tanggal_penawaran ? bersihkanTeks(r.tanggal_penawaran, 20) : null,
                r?.respon ? bersihkanTeks(r.respon, 500) : null,
                r?.estimasi_nilai_rp !== null && r?.estimasi_nilai_rp !== undefined
                  ? validasiAngkaBulat(r.estimasi_nilai_rp, 0)
                  : null,
                r?.estimasi_nilai_sebelumnya_rp !== null && r?.estimasi_nilai_sebelumnya_rp !== undefined
                  ? validasiAngkaBulat(r.estimasi_nilai_sebelumnya_rp, 0)
                  : null,
                bersihkanTeks(r?.oleh_nama || pelaku.nama_lengkap, 120),
                bersihkanTeks(r?.dibuat_pada || waktu, 40),
              ),
            );
          }
        }
      }
    }
    return { ok: true, modul, aksi, id, stmts };
  }

  if (modul === 'mitra') {
    const nama = bersihkanTeks(d.nama_mitra, 160);
    if (!nama) return { ok: false, modul, id, alasan: 'nama_mitra wajib diisi.' };
    const stmts = [
      env.D1.prepare(
        `INSERT INTO mitra (id, mitra_id, jenis_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, garis_lintang, garis_bujur, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, 'prinsipal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           nama_mitra = excluded.nama_mitra,
           kategori_utama = excluded.kategori_utama,
           tingkat_kemitraan = excluded.tingkat_kemitraan,
           status_kerjasama = excluded.status_kerjasama,
           kota_negara = excluded.kota_negara,
           provinsi_id = excluded.provinsi_id,
           provinsi = excluded.provinsi,
           kota_kab_id = excluded.kota_kab_id,
           kota_kab = excluded.kota_kab,
           kecamatan_id = excluded.kecamatan_id,
           kecamatan = excluded.kecamatan,
           desa_kelurahan_id = excluded.desa_kelurahan_id,
           desa_kelurahan = excluded.desa_kelurahan,
           detail_jalan = excluded.detail_jalan,
           rt = excluded.rt,
           rw = excluded.rw,
           kode_pos = excluded.kode_pos,
           garis_lintang = excluded.garis_lintang,
           garis_bujur = excluded.garis_bujur,
           situs_web = excluded.situs_web,
           telepon_perusahaan = excluded.telepon_perusahaan,
           whatsapp_perusahaan = excluded.whatsapp_perusahaan,
           email_perusahaan = excluded.email_perusahaan,
           nama_pic = excluded.nama_pic,
           jabatan_pic = excluded.jabatan_pic,
           whatsapp_pic = excluded.whatsapp_pic,
           email_pic = excluded.email_pic,
           kontak_ringkas = excluded.kontak_ringkas,
           catatan_umum = excluded.catatan_umum,
           diperbarui_pada = excluded.diperbarui_pada
         WHERE mitra.mitra_id = excluded.mitra_id AND mitra.jenis_mitra = 'prinsipal'`,
      ).bind(
        id,
        tenantId,
        nama,
        bersihkanTeks(d.kategori_utama || 'IT & Infrastruktur', 100),
        bersihkanTeks(d.tingkat_kemitraan || 'supplier_langsung', 40),
        bersihkanTeks(d.status_kerjasama || 'lead', 20),
        bersihkanTeks(d.kota_negara || '-', 120),
        d.provinsi_id ? bersihkanTeks(d.provinsi_id, 40) : null,
        d.provinsi ? bersihkanTeks(d.provinsi, 120) : null,
        d.kota_kab_id ? bersihkanTeks(d.kota_kab_id, 40) : null,
        d.kota_kab ? bersihkanTeks(d.kota_kab, 120) : null,
        d.kecamatan_id ? bersihkanTeks(d.kecamatan_id, 40) : null,
        d.kecamatan ? bersihkanTeks(d.kecamatan, 120) : null,
        d.desa_kelurahan_id ? bersihkanTeks(d.desa_kelurahan_id, 40) : null,
        d.desa_kelurahan ? bersihkanTeks(d.desa_kelurahan, 120) : null,
        d.detail_jalan ? bersihkanTeks(d.detail_jalan, 250) : null,
        d.rt ? bersihkanTeks(d.rt, 12) : null,
        d.rw ? bersihkanTeks(d.rw, 12) : null,
        d.kode_pos ? bersihkanTeks(d.kode_pos, 16) : null,
        Number.isFinite(Number(d.garis_lintang)) ? Number(d.garis_lintang) : null,
        Number.isFinite(Number(d.garis_bujur)) ? Number(d.garis_bujur) : null,
        validasiUrlHttps(d.situs_web),
        d.telepon_perusahaan ? bersihkanTeks(d.telepon_perusahaan, 40) : null,
        d.whatsapp_perusahaan ? bersihkanTeks(d.whatsapp_perusahaan, 40) : null,
        d.email_perusahaan ? bersihkanTeks(d.email_perusahaan, 120) : null,
        d.nama_pic ? bersihkanTeks(d.nama_pic, 120) : null,
        d.jabatan_pic ? bersihkanTeks(d.jabatan_pic, 120) : null,
        d.whatsapp_pic ? bersihkanTeks(d.whatsapp_pic, 40) : null,
        d.email_pic ? bersihkanTeks(d.email_pic, 120) : null,
        bersihkanTeks(d.kontak_ringkas, 200),
        bersihkanTeks(d.catatan_umum, 2000),
        bersihkanTeks(d.dibuat_oleh_nama || pelaku.nama_lengkap, 120),
        bersihkanTeks(d.dibuat_pada || waktu, 40),
        bersihkanTeks(d.diperbarui_pada || waktu, 40),
      ),
    ];
    const validProdukIds = new Set();
    if (Array.isArray(d.produk_mitra)) {
      stmts.push(env.D1.prepare(`DELETE FROM produk_mitra WHERE id_mitra = ? AND mitra_id = ?`).bind(id, tenantId));
      for (const p of d.produk_mitra.slice(0, 200)) {
        const namaProduk = bersihkanTeks(p?.nama_produk, 160);
        if (!namaProduk) continue;
        const produkRowId = p?.id ? bersihkanTeks(p.id, 100) : buatId('prd');
        validProdukIds.add(produkRowId);
        stmts.push(
          env.D1.prepare(
            `INSERT INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            produkRowId,
            tenantId,
            id,
            namaProduk,
            bersihkanTeks(p?.kode_sku || '-', 80),
            p?.spesialisasi ? bersihkanTeks(p.spesialisasi, 40) : null,
            bersihkanTeks(p?.kategori_produk || 'Umum', 80),
            bersihkanTeks(p?.satuan || 'unit', 40),
            Math.max(1, validasiAngkaBulat(p?.minimal_order ?? 1, 1) ?? 1),
            validasiAngkaBulat(p?.harga_mitra_rp ?? 0, 0) ?? 0,
            validasiAngkaBulat(p?.harga_jual_rp ?? 0, 0) ?? 0,
            bersihkanTeks(p?.garansi_sla, 160),
            bersihkanTeks(p?.spesifikasi, 1000),
            p?.aktif === 0 || p?.aktif === false ? 0 : 1,
            bersihkanTeks(p?.diperbarui_oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(p?.diperbarui_pada || waktu, 40),
          ),
        );
      }
    }
    if (Array.isArray(d.riwayat_mitra)) {
      stmts.push(env.D1.prepare(`DELETE FROM riwayat_mitra WHERE id_mitra = ? AND mitra_id = ?`).bind(id, tenantId));
      for (const r of d.riwayat_mitra.slice(0, 150)) {
        stmts.push(
          env.D1.prepare(
            `INSERT INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            r?.id ? bersihkanTeks(r.id, 100) : buatId('rmt'),
            tenantId,
            id,
            bersihkanTeks(r?.kategori || 'pendaftaran', 40),
            r?.tanggal ? bersihkanTeks(r.tanggal, 20) : waktu.slice(0, 10),
            bersihkanTeks(r?.judul || 'Aktivitas', 160),
            bersihkanTeks(r?.detail, 2000),
            r?.respon ? bersihkanTeks(r.respon, 500) : null,
            r?.id_produk && validProdukIds.has(bersihkanTeks(r.id_produk, 100))
              ? bersihkanTeks(r.id_produk, 100)
              : null,
            r?.nama_produk ? bersihkanTeks(r.nama_produk, 160) : null,
            r?.harga_lama_rp !== null && r?.harga_lama_rp !== undefined ? validasiAngkaBulat(r.harga_lama_rp, 0) : null,
            r?.harga_baru_rp !== null && r?.harga_baru_rp !== undefined ? validasiAngkaBulat(r.harga_baru_rp, 0) : null,
            r?.status_lama ? bersihkanTeks(r.status_lama, 20) : null,
            r?.status_baru ? bersihkanTeks(r.status_baru, 20) : null,
            bersihkanTeks(r?.oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(r?.dibuat_pada || waktu, 40),
          ),
        );
      }
    }
    if (Array.isArray(d.dokumen_terkirim_mitra)) {
      stmts.push(env.D1.prepare(`DELETE FROM dokumen_terkirim_mitra WHERE id_mitra = ? AND mitra_id = ?`).bind(id, tenantId));
      for (const doc of d.dokumen_terkirim_mitra.slice(0, 100)) {
        stmts.push(
          env.D1.prepare(
            `INSERT INTO dokumen_terkirim_mitra (id, mitra_id, id_mitra, nama_berkas, kategori_dokumen, tanggal_kirim, catatan, tautan_eksternal, nama_berkas_lampiran, tipe_mime, ukuran_byte, dikirim_oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            doc?.id ? bersihkanTeks(doc.id, 100) : buatId('dmt'),
            tenantId,
            id,
            bersihkanTeks(doc?.nama_berkas || 'Dokumen', 160),
            bersihkanTeks(doc?.kategori_dokumen || 'Lainnya', 60),
            bersihkanTeks(doc?.tanggal_kirim || waktu.slice(0, 10), 20),
            bersihkanTeks(doc?.catatan, 1000),
            validasiUrlHttps(doc?.tautan_eksternal),
            doc?.nama_berkas_lampiran ? bersihkanTeks(doc.nama_berkas_lampiran, 140) : null,
            doc?.tipe_mime ? bersihkanTeks(doc.tipe_mime, 100) : null,
            doc?.ukuran_byte ? validasiAngkaBulat(doc.ukuran_byte, 0) : null,
            bersihkanTeks(doc?.dikirim_oleh_nama || pelaku.nama_lengkap, 120),
            bersihkanTeks(doc?.dibuat_pada || waktu, 40),
          ),
        );
      }
    }
    return { ok: true, modul, aksi, id, stmts };
  }

  return {
    ok: false,
    modul,
    id,
    alasan: `Upsert batch belum didukung untuk modul "${modul}". Gunakan endpoint modul langsung.`,
  };
}

function responsJson(status, isi, request, env, headerTambahan = {}) {
  return new Response(JSON.stringify(isi), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...bangunHeaderCors(request, env),
      ...headerTambahan,
    },
  });
}

function sekarangIso() {
  return new Date().toISOString();
}

function buatId(awalan) {
  return `${awalan}_${crypto.randomUUID()}`;
}

function bersihkanTeks(nilai, maks = 250) {
  return String(nilai ?? '').trim().slice(0, maks);
}

function validasiAngkaBulat(nilai, minimal = 0) {
  const n = Number(nilai);
  if (!Number.isFinite(n)) return null;
  const bulat = Math.round(n);
  if (bulat < minimal) return null;
  return bulat;
}

function validasiUrlHttps(mentah, hostDiizinkan = null) {
  const teks = String(mentah ?? '').trim();
  if (!teks) return null;
  try {
    const parsed = new URL(teks);
    if (parsed.protocol !== 'https:') return null;
    if (hostDiizinkan) {
      const host = parsed.hostname.toLowerCase();
      if (!hostDiizinkan.includes(host)) return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const DAFTAR_JENIS_KEUANGAN_VALID = new Set(['rencana', 'pemasukan', 'pengeluaran']);
const DAFTAR_DIVISI_KEUANGAN_VALID = new Set(['korporat', 'gmg_technology', 'ruangkarya']);

function normalisasiJenisKeuangan(nilai, cadangan = 'pengeluaran') {
  const bersih = String(nilai ?? '').trim().toLowerCase();
  if (DAFTAR_JENIS_KEUANGAN_VALID.has(bersih)) return bersih;
  return DAFTAR_JENIS_KEUANGAN_VALID.has(cadangan) ? cadangan : 'pengeluaran';
}

function normalisasiDivisiKeuangan(nilai, cadangan = 'korporat') {
  const bersih = String(nilai ?? '').trim().toLowerCase();
  if (DAFTAR_DIVISI_KEUANGAN_VALID.has(bersih)) return bersih;
  return DAFTAR_DIVISI_KEUANGAN_VALID.has(cadangan) ? cadangan : 'korporat';
}

function klasifikasiErrorD1(err) {
  const pesanAsli = String(err?.message || err || '');
  const pesanLower = pesanAsli.toLowerCase();

  if (pesanLower.includes('foreign key constraint failed')) {
    return {
      status: 409,
      kode: 'D1_FK_CONSTRAINT',
      pesan: 'Data referensi terkait tidak ditemukan di basis data D1.',
    };
  }

  if (pesanLower.includes('check constraint failed')) {
    const cocokKolom = pesanAsli.match(/check constraint failed:\s*([a-zA-Z0-9_]+)/i);
    const namaKolom = cocokKolom?.[1] ? ` (${cocokKolom[1]})` : '';
    return {
      status: 400,
      kode: 'D1_CHECK_CONSTRAINT',
      pesan: `Nilai data tidak memenuhi aturan skema D1${namaKolom}. Pastikan skema schema.sql terbaru sudah diterapkan.`,
    };
  }

  if (
    pesanLower.includes('no such column') ||
    pesanLower.includes('has no column named')
  ) {
    return {
      status: 500,
      kode: 'D1_SCHEMA_MISMATCH',
      pesan: 'Skema tabel D1 belum sesuai versi terbaru. Jalankan pembaruan schema.sql pada basis data D1.',
    };
  }

  if (pesanLower.includes('no such table')) {
    return {
      status: 500,
      kode: 'D1_TABLE_MISSING',
      pesan: 'Tabel basis data D1 belum dibuat. Jalankan schema.sql terlebih dahulu.',
    };
  }

  if (pesanLower.includes('not null constraint failed')) {
    const cocokKolom = pesanAsli.match(/not null constraint failed:\s*([a-zA-Z0-9_.]+)/i);
    const namaKolom = cocokKolom?.[1] ? ` (${cocokKolom[1]})` : '';
    return {
      status: 400,
      kode: 'D1_NOT_NULL',
      pesan: `Ada kolom wajib yang kosong pada basis data D1${namaKolom}.`,
    };
  }

  if (pesanLower.includes('unique constraint failed')) {
    return {
      status: 409,
      kode: 'D1_UNIQUE_CONSTRAINT',
      pesan: 'Data duplikat bentrok dengan aturan unik pada basis data D1.',
    };
  }

  return {
    status: 500,
    kode: 'INTERNAL_ERROR',
    pesan: 'Terjadi kesalahan internal pada server Worker.',
  };
}

function adalahErrorSkemaKeuangan(err) {
  const info = klasifikasiErrorD1(err);
  if (info.kode === 'D1_SCHEMA_MISMATCH' || info.kode === 'D1_TABLE_MISSING') {
    return true;
  }
  if (info.kode === 'D1_CHECK_CONSTRAINT') {
    const pesanLower = String(err?.message || err || '').toLowerCase();
    return (
      pesanLower.includes('kategori_pos') ||
      pesanLower.includes('keuangan') ||
      pesanLower.includes('check constraint failed')
    );
  }
  return false;
}

const DDL_TABEL_KEUANGAN_TERBARU = (namaTabel) => `
CREATE TABLE ${namaTabel} (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT '${DEFAULT_MITRA_ID}',
  tanggal TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('rencana', 'pemasukan', 'pengeluaran')),
  kategori_pos TEXT NOT NULL CHECK (length(trim(kategori_pos)) > 0),
  divisi TEXT NOT NULL DEFAULT 'korporat' CHECK (divisi IN ('korporat', 'gmg_technology', 'ruangkarya')),
  deskripsi TEXT NOT NULL,
  nominal_rp INTEGER NOT NULL CHECK (nominal_rp > 0),
  referensi_dokumen TEXT NOT NULL DEFAULT '',
  id_rencana TEXT,
  url_bukti_imagekit TEXT,
  nama_berkas_bukti TEXT,
  id_berkas_imagekit TEXT,
  dicatat_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (id_rencana) REFERENCES keuangan(id) ON DELETE SET NULL
)`;

async function pastikanSkemaKeuanganTerbaru(env) {
  const definisi = await env.D1.prepare(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'keuangan' LIMIT 1`,
  ).first();

  if (!definisi?.sql) {
    await env.D1.batch([
      env.D1.prepare(DDL_TABEL_KEUANGAN_TERBARU('keuangan')),
      env.D1.prepare(
        `CREATE INDEX IF NOT EXISTS indeks_keuangan_jenis_tanggal ON keuangan (jenis, tanggal DESC)`,
      ),
      env.D1.prepare(
        `CREATE INDEX IF NOT EXISTS indeks_keuangan_rencana ON keuangan (id_rencana)`,
      ),
    ]);
    return { dimigrasi: true, dibuatBaru: true };
  }

  const sqlAsli = String(definisi.sql);
  const infoKolom = await env.D1.prepare(`PRAGMA table_info(keuangan)`).all();
  const kolomAda = new Set(
    (infoKolom?.results || []).map((k) => String(k?.name || '').trim()),
  );
  const kolomWajib = [
    'id',
    'mitra_id',
    'tanggal',
    'jenis',
    'kategori_pos',
    'divisi',
    'deskripsi',
    'nominal_rp',
    'referensi_dokumen',
    'id_rencana',
    'url_bukti_imagekit',
    'nama_berkas_bukti',
    'id_berkas_imagekit',
    'dicatat_oleh_nama',
    'dibuat_pada',
    'diperbarui_pada',
  ];
  const adaKolomHilang = kolomWajib.some((k) => !kolomAda.has(k));
  const adaCheckKategoriLama =
    /kategori_pos[\s\S]{0,160}CHECK\s*\([\s\S]{0,400}\bIN\s*\(/i.test(sqlAsli) ||
    /CHECK\s*\(\s*kategori_pos\s+IN\s*\(/i.test(sqlAsli);

  if (!adaKolomHilang && !adaCheckKategoriLama) {
    return { dimigrasi: false };
  }

  const selReferensi = kolomAda.has('referensi_dokumen')
    ? `COALESCE(referensi_dokumen, '')`
    : `''`;
  const selIdRencana = kolomAda.has('id_rencana')
    ? `CASE WHEN lower(trim(jenis)) = 'pengeluaran' AND id_rencana IS NOT NULL AND id_rencana != id AND EXISTS (SELECT 1 FROM keuangan p WHERE p.id = keuangan.id_rencana) THEN id_rencana ELSE NULL END`
    : `NULL`;
  const selUrlBukti = kolomAda.has('url_bukti_imagekit')
    ? `url_bukti_imagekit`
    : `NULL`;
  const selNamaBukti = kolomAda.has('nama_berkas_bukti')
    ? `nama_berkas_bukti`
    : `NULL`;
  const selIdBukti = kolomAda.has('id_berkas_imagekit')
    ? `id_berkas_imagekit`
    : `NULL`;
  const selDicatatOleh = kolomAda.has('dicatat_oleh_nama')
    ? `COALESCE(NULLIF(trim(dicatat_oleh_nama), ''), 'Admin GMG')`
    : `'Admin GMG'`;
  const selDibuat = kolomAda.has('dibuat_pada')
    ? `COALESCE(NULLIF(trim(dibuat_pada), ''), CURRENT_TIMESTAMP)`
    : `CURRENT_TIMESTAMP`;
  const selDiperbarui = kolomAda.has('diperbarui_pada')
    ? `COALESCE(NULLIF(trim(diperbarui_pada), ''), CURRENT_TIMESTAMP)`
    : `CURRENT_TIMESTAMP`;

  const selMitraId = kolomAda.has('mitra_id')
    ? `COALESCE(NULLIF(trim(mitra_id), ''), '${DEFAULT_MITRA_ID}')`
    : `'${DEFAULT_MITRA_ID}'`;
  const sqlSalin = `
INSERT INTO keuangan_migrasi_tmp (
  id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp,
  referensi_dokumen, id_rencana, url_bukti_imagekit, nama_berkas_bukti,
  id_berkas_imagekit, dicatat_oleh_nama, dibuat_pada, diperbarui_pada
)
SELECT
  id,
  ${selMitraId},
  COALESCE(NULLIF(trim(tanggal), ''), substr(CURRENT_TIMESTAMP, 1, 10)),
  CASE WHEN lower(trim(jenis)) IN ('rencana', 'pemasukan', 'pengeluaran') THEN lower(trim(jenis)) ELSE 'pengeluaran' END,
  COALESCE(NULLIF(trim(kategori_pos), ''), 'Umum'),
  CASE WHEN lower(trim(divisi)) IN ('korporat', 'gmg_technology', 'ruangkarya') THEN lower(trim(divisi)) ELSE 'korporat' END,
  COALESCE(NULLIF(trim(deskripsi), ''), 'Tanpa deskripsi'),
  CASE WHEN CAST(nominal_rp AS INTEGER) > 0 THEN CAST(nominal_rp AS INTEGER) ELSE 1 END,
  ${selReferensi},
  ${selIdRencana},
  ${selUrlBukti},
  ${selNamaBukti},
  ${selIdBukti},
  ${selDicatatOleh},
  ${selDibuat},
  ${selDiperbarui}
FROM keuangan`;

  try {
    await env.D1.prepare('PRAGMA foreign_keys = OFF').run();
  } catch {
    // Abaikan jika runtime D1 melarang PRAGMA langsung di luar transaksi
  }
  try {
    await env.D1.batch([
      env.D1.prepare('DROP TABLE IF EXISTS keuangan_migrasi_tmp'),
      env.D1.prepare(DDL_TABEL_KEUANGAN_TERBARU('keuangan_migrasi_tmp')),
      env.D1.prepare(sqlSalin),
      env.D1.prepare('DROP TABLE keuangan'),
      env.D1.prepare('ALTER TABLE keuangan_migrasi_tmp RENAME TO keuangan'),
      env.D1.prepare(
        `CREATE INDEX IF NOT EXISTS indeks_keuangan_jenis_tanggal ON keuangan (jenis, tanggal DESC)`,
      ),
      env.D1.prepare(
        `CREATE INDEX IF NOT EXISTS indeks_keuangan_rencana ON keuangan (id_rencana)`,
      ),
    ]);
  } finally {
    try {
      await env.D1.prepare('PRAGMA foreign_keys = ON').run();
    } catch {
      // Abaikan jika runtime D1 melarang PRAGMA langsung
    }
  }
  return { dimigrasi: true, dibuatBaru: false };
}

function diagnosaUrlAppsScript(mentah) {
  const teks = bersihkanNilaiEnv(mentah);
  if (!teks) {
    return { valid: false, url: null, alasan: null };
  }
  let parsed;
  try {
    parsed = new URL(teks);
  } catch {
    return {
      valid: false,
      url: null,
      alasan: 'Format URL tidak valid (wajib diawali https://).',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      url: null,
      alasan: 'URL wajib menggunakan protokol https://.',
    };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'script.googleusercontent.com') {
    return {
      valid: false,
      url: null,
      alasan:
        'Gunakan URL script.google.com/.../exec, bukan URL redirect googleusercontent.',
    };
  }
  if (host !== 'script.google.com') {
    return {
      valid: false,
      url: null,
      alasan: 'Domain URL wajib script.google.com.',
    };
  }
  const pathname = parsed.pathname.replace(/\/+$/, '');
  if (/\/dev$/i.test(pathname)) {
    return {
      valid: false,
      url: null,
      alasan:
        'Gunakan URL deployment Web App berakhiran /exec (bukan /dev).',
    };
  }
  const polaStandar = /^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/;
  const polaWorkspace =
    /^\/a\/macros\/[a-zA-Z0-9.-]+\/s\/[a-zA-Z0-9_-]+\/exec$/;
  if (!polaStandar.test(pathname) && !polaWorkspace.test(pathname)) {
    return {
      valid: false,
      url: null,
      alasan:
        'Path wajib berformat /macros/s/.../exec atau /a/macros/<domain>/s/.../exec.',
    };
  }
  parsed.pathname = pathname;
  return { valid: true, url: parsed.toString(), alasan: null };
}

function validasiUrlAppsScript(mentah) {
  return diagnosaUrlAppsScript(mentah).url;
}

async function bacaJsonAman(request) {
  try {
    const hasil = await request.json();
    if (!hasil || typeof hasil !== 'object' || Array.isArray(hasil)) {
      return null;
    }
    return hasil;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// Kriptografi Web Crypto (PBKDF2-SHA256, SHA-256, HMAC, Timing-Safe Compare)
// ----------------------------------------------------------------------------

function bytesKeHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexKeBytes(hex) {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const hasil = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hasil.length; i++) {
    hasil[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return hasil;
}

function bandingKonstan(a, b) {
  const teksA = String(a || '');
  const teksB = String(b || '');
  if (!teksA || !teksB || teksA.length !== teksB.length) return false;
  let beda = 0;
  for (let i = 0; i < teksA.length; i++) {
    beda |= teksA.charCodeAt(i) ^ teksB.charCodeAt(i);
  }
  return beda === 0;
}

async function sha256Hex(teks) {
  const enc = new TextEncoder().encode(String(teks));
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return bytesKeHex(new Uint8Array(digest));
}

async function hashKataSandi(kataSandi) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(kataSandi),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: ITERASI_PBKDF2,
      hash: 'SHA-256',
    },
    key,
    256,
  );
  return `pbkdf2_sha256$${ITERASI_PBKDF2}$${bytesKeHex(salt)}$${bytesKeHex(new Uint8Array(bits))}`;
}

async function verifikasiKataSandi(kataSandi, hashTersimpan) {
  if (!hashTersimpan || hashTersimpan === HASH_NONAKTIF_SEED) return false;
  const bagian = String(hashTersimpan).split('$');
  if (bagian.length !== 4 || bagian[0] !== 'pbkdf2_sha256') return false;
  const iterasi = Number(bagian[1]);
  const salt = hexKeBytes(bagian[2]);
  const hashHexAsli = bagian[3];
  if (!Number.isInteger(iterasi) || iterasi < 10000 || !salt || !hashHexAsli) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(kataSandi),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: iterasi,
      hash: 'SHA-256',
    },
    key,
    256,
  );
  return bandingKonstan(bytesKeHex(new Uint8Array(bits)), hashHexAsli);
}

async function hmacSha256Hex(pesan, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(pesan),
  );
  return bytesKeHex(new Uint8Array(sig));
}

function bacaTokenDariRequest(request) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const custom = (request.headers.get('X-GMG-Admin-Token') || '').trim();
  if (custom) return custom;

  const cookie = request.headers.get('Cookie') || '';
  const pasangan = cookie.split(';');
  for (const bagian of pasangan) {
    const idx = bagian.indexOf('=');
    if (idx === -1) continue;
    const nama = bagian.slice(0, idx).trim();
    if (nama === NAMA_COOKIE_SESI) {
      return decodeURIComponent(bagian.slice(idx + 1).trim());
    }
  }
  return '';
}

function buatHeaderCookieSesi(token, hapus = false) {
  if (hapus) {
    return `${NAMA_COOKIE_SESI}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  }
  const maxAge = DURASI_SESI_JAM * 3600;
  return `${NAMA_COOKIE_SESI}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function buatSesiPengguna(env, pengguna, request) {
  const tokenAcak = bytesKeHex(crypto.getRandomValues(new Uint8Array(32)));
  const idSesi = buatId('sesi');
  const waktuBuat = sekarangIso();
  const waktuKedaluwarsa = new Date(
    Date.now() + DURASI_SESI_JAM * 3600 * 1000,
  ).toISOString();
  const sessionSecret = bacaEnv(env, 'SESSION_SECRET');
  const tandaTangan = sessionSecret
    ? await hmacSha256Hex(`${idSesi}.${tokenAcak}`, sessionSecret)
    : await sha256Hex(`${idSesi}.${tokenAcak}`);
  const tokenLengkap = `${idSesi}.${tokenAcak}.${tandaTangan.slice(0, 32)}`;
  const tokenHash = await sha256Hex(tokenLengkap);
  const petunjukIp = (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    ''
  )
    .split(',')[0]
    .trim()
    .slice(0, 64);

  const mitraIdPengguna = ambilMitraIdPelaku(pengguna);
  await env.D1.prepare(
    `INSERT INTO sesi_pengguna (id, mitra_id, id_pengguna, token_hash, kedaluwarsa_pada, dicabut_pada, petunjuk_ip, dibuat_pada)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
  )
    .bind(
      idSesi,
      mitraIdPengguna,
      pengguna.id,
      tokenHash,
      waktuKedaluwarsa,
      petunjukIp || null,
      waktuBuat,
    )
    .run();

  return { token: tokenLengkap, kedaluwarsa_pada: waktuKedaluwarsa };
}

async function verifikasiSesi(request, env) {
  const token = bacaTokenDariRequest(request);
  if (!token) return null;

  const bagian = token.split('.');
  if (bagian.length !== 3) return null;
  const [idSesi, tokenAcak, sigPotong] = bagian;
  if (!idSesi || !tokenAcak || !sigPotong) return null;

  const sessionSecret = bacaEnv(env, 'SESSION_SECRET');
  const diharapkan = sessionSecret
    ? await hmacSha256Hex(`${idSesi}.${tokenAcak}`, sessionSecret)
    : await sha256Hex(`${idSesi}.${tokenAcak}`);
  if (!bandingKonstan(sigPotong, diharapkan.slice(0, 32))) {
    return null;
  }

  const tokenHash = await sha256Hex(token);
  const baris = await env.D1.prepare(
    `SELECT s.id AS id_sesi, s.kedaluwarsa_pada, s.dicabut_pada,
            p.id, p.mitra_id, p.email, p.username, p.nama_lengkap, p.peran, p.aktif,
            m.nama_mitra, m.kode_mitra, m.folder_id_management, m.folder_id_sales
       FROM sesi_pengguna s
       JOIN pengguna p ON p.id = s.id_pengguna
       LEFT JOIN mitra m ON m.id = p.mitra_id
      WHERE s.id = ? AND s.token_hash = ?
      LIMIT 1`,
  )
    .bind(idSesi, tokenHash)
    .first();

  if (!baris || baris.dicabut_pada || Number(baris.aktif) !== 1) return null;
  if (Date.parse(baris.kedaluwarsa_pada) <= Date.now()) return null;

  return {
    id_sesi: baris.id_sesi,
    token_hash: tokenHash,
    pengguna: {
      id: baris.id,
      mitra_id: baris.mitra_id || DEFAULT_MITRA_ID,
      nama_mitra: baris.nama_mitra || null,
      kode_mitra: baris.kode_mitra || null,
      folder_id_management: baris.folder_id_management || null,
      folder_id_sales: baris.folder_id_sales || null,
      email: baris.email,
      username: baris.username || null,
      nama_lengkap: baris.nama_lengkap,
      peran: baris.peran,
      aktif: Number(baris.aktif),
    },
  };
}

async function catatLogAudit(
  env,
  pelaku,
  aksi,
  jenisSumberDaya,
  idSumberDaya = null,
  detail = {},
) {
  try {
    await env.D1.prepare(
      `INSERT INTO log_audit (id, mitra_id, id_pelaku, email_pelaku, peran_pelaku, aksi, jenis_sumber_daya, id_sumber_daya, detail_json, dibuat_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        buatId('audit'),
        ambilMitraIdPelaku(pelaku),
        pelaku?.id || null,
        pelaku?.email || null,
        pelaku?.peran || null,
        aksi,
        jenisSumberDaya,
        idSumberDaya || null,
        JSON.stringify(detail || {}),
        sekarangIso(),
      )
      .run();
  } catch {
    // Jangan gagalkan operasi utama jika penulisan log audit terkendala
  }
}

// ----------------------------------------------------------------------------
// Helper ImageKit.io & Google Apps Script
// ----------------------------------------------------------------------------

function cekMagicBytesGambar(bytes, mimeType) {
  if (!bytes || bytes.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === 'image/gif') {
    return (
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38
    );
  }
  if (mimeType === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function bersihkanNamaBerkas(namaAsli, mimeType) {
  const dasar = String(namaAsli || '')
    .split(/[\\/]/)
    .pop()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  if (dasar && dasar.length >= 3) return dasar;
  const ekstensi =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : mimeType === 'image/gif'
          ? 'gif'
          : 'jpg';
  return `lampiran_${Date.now()}.${ekstensi}`;
}

function slugifySegmenImageKit(raw, maxLen = 40) {
  const norm = String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  if (norm.length <= maxLen) return norm;
  return norm.slice(0, maxLen).replace(/-+$/g, '');
}

function bangunNamaBerkasImageKit(ruang, konteks, namaAsli, mimeType) {
  const prefixMap = {
    keuangan: 'bukti-keuangan',
    catatan: 'lampiran-catatan',
    media: 'gambar-media',
  };
  const ruangKunci = String(ruang || '').trim().toLowerCase();
  const basePrefix = prefixMap[ruangKunci] || slugifySegmenImageKit(ruangKunci, 24) || 'gambar-media';
  const konteksSlug = slugifySegmenImageKit(konteks, 40);
  let stem = basePrefix;
  if (konteksSlug) {
    stem =
      konteksSlug === basePrefix || konteksSlug.startsWith(`${basePrefix}-`)
        ? konteksSlug
        : `${basePrefix}-${konteksSlug}`;
  }
  stem = slugifySegmenImageKit(stem, 60) || basePrefix;

  const now = new Date();
  const tgl = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;
  const alf = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const acakBytes = new Uint8Array(6);
  crypto.getRandomValues(acakBytes);
  let acak = '';
  for (let i = 0; i < acakBytes.length; i += 1) acak += alf[acakBytes[i] % alf.length];

  const lowerMime = String(mimeType || '').trim().toLowerCase();
  let ext = 'jpg';
  if (lowerMime === 'image/webp') ext = 'webp';
  else if (lowerMime === 'image/png') ext = 'png';
  else if (lowerMime === 'image/gif') ext = 'gif';
  else {
    const extAsli = String(namaAsli || '').toLowerCase().split('.').pop();
    if (extAsli === 'png' || extAsli === 'webp' || extAsli === 'gif') ext = extAsli;
  }

  return `${stem}-${tgl}-${acak}.${ext}`;
}

function ekstrakFolderDanNamaImageKit(rawUrl, endpointCfg) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    const host = parsed.hostname.toLowerCase();
    let sesuaiEndpoint = host === 'ik.imagekit.io' || host.endsWith('.imagekit.io');
    if (!sesuaiEndpoint && endpointCfg) {
      try {
        const ep = new URL(String(endpointCfg).trim());
        sesuaiEndpoint = parsed.origin.toLowerCase() === ep.origin.toLowerCase();
      } catch {
        // abaikan endpoint tidak valid
      }
    }
    if (!sesuaiEndpoint) return null;

    let pathName = decodeURIComponent(parsed.pathname);
    if (endpointCfg) {
      try {
        const ep = new URL(String(endpointCfg).trim());
        const epPath = ep.pathname.replace(/\/+$/, '');
        if (epPath && pathName.startsWith(`${epPath}/`)) {
          pathName = pathName.slice(epPath.length);
        }
      } catch {
        // abaikan
      }
    }
    const segs = pathName.split('/').filter((s) => s && !s.startsWith('tr:'));
    if (host === 'ik.imagekit.io' && !endpointCfg && segs.length >= 2) {
      segs.shift();
    }
    if (segs.length === 0) return null;
    const fileName = segs[segs.length - 1];
    const folderSegs = segs.slice(0, -1);
    const folder = folderSegs.length > 0 ? `/${folderSegs.join('/')}` : '/';
    return { folder, fileName };
  } catch {
    return null;
  }
}

async function cariFileIdImageKitDariUrl(env, rawUrl) {
  const privateKey = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
  const endpointCfg = bacaEnv(env, 'IMAGEKIT_URL_ENDPOINT');
  if (!privateKey || !rawUrl) return null;
  const info = ekstrakFolderDanNamaImageKit(rawUrl, endpointCfg);
  if (!info) return null;
  const authHeader = `Basic ${btoa(`${privateKey}:`)}`;
  const safeName = info.fileName.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const safeFolder = info.folder.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const queries = [
    info.folder !== '/' ? `name = "${safeName}" AND path = "${safeFolder}"` : `name = "${safeName}"`,
    `name = "${safeName}"`,
  ];
  const canonicalTarget = (() => {
    try {
      const p = new URL(String(rawUrl).trim());
      return `/${decodeURIComponent(p.pathname).split('/').filter((s) => s && !s.startsWith('tr:')).join('/')}`.toLowerCase();
    } catch {
      return '';
    }
  })();

  for (const q of queries) {
    try {
      const qs = new URLSearchParams({ type: 'file', limit: '10', searchQuery: q });
      const resp = await fetch(`https://api.imagekit.io/v1/files?${qs.toString()}`, {
        method: 'GET',
        headers: { Authorization: authHeader },
      });
      if (!resp.ok) continue;
      const list = await resp.json().catch(() => null);
      if (!Array.isArray(list) || list.length === 0) continue;
      const exact = list.find((f) => {
        try {
          const p = new URL(String(f.url || '').trim());
          return `/${decodeURIComponent(p.pathname).split('/').filter((s) => s && !s.startsWith('tr:')).join('/')}`.toLowerCase() === canonicalTarget;
        } catch {
          return false;
        }
      });
      if (exact && REGEX_ID_BERKAS_IMAGEKIT.test(String(exact.fileId || ''))) {
        return String(exact.fileId);
      }
      if (list.length === 1 && REGEX_ID_BERKAS_IMAGEKIT.test(String(list[0].fileId || ''))) {
        return String(list[0].fileId);
      }
    } catch {
      // lanjutkan fallback
    }
  }
  return null;
}

async function hapusBerkasImageKit(env, idBerkas, urlFallback = '') {
  const privateKey = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
  if (!privateKey) {
    return { ok: false, dilewati: true, status: 503 };
  }
  let idBersih = String(idBerkas || '').trim();
  if (!REGEX_ID_BERKAS_IMAGEKIT.test(idBersih) && urlFallback) {
    idBersih = (await cariFileIdImageKitDariUrl(env, urlFallback)) || '';
  }
  if (!REGEX_ID_BERKAS_IMAGEKIT.test(idBersih)) {
    if (urlFallback && ekstrakFolderDanNamaImageKit(urlFallback, bacaEnv(env, 'IMAGEKIT_URL_ENDPOINT'))) {
      return { ok: true, status: 200, tidakDitemukan: true };
    }
    return { ok: false, dilewati: true, status: 400 };
  }
  const authHeader = `Basic ${btoa(`${privateKey}:`)}`;
  try {
    const resp = await fetch(
      `https://api.imagekit.io/v1/files/${encodeURIComponent(idBersih)}`,
      {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      },
    );
    return {
      ok: resp.ok || resp.status === 404,
      status: resp.status,
      id_berkas_imagekit: idBersih,
      tidakDitemukan: resp.status === 404,
    };
  } catch {
    return { ok: false, status: 502, id_berkas_imagekit: idBersih };
  }
}

async function kirimKeAppsScript(env, payload) {
  const diagUrl = diagnosaUrlAppsScript(bacaEnv(env, 'GOOGLE_APPS_SCRIPT_URL'));
  const url = diagUrl.url;
  const rootFolderId = bacaEnv(env, 'GOOGLE_DRIVE_FOLDER_ID');
  if (!url) {
    return {
      ok: false,
      status: 503,
      pesan: diagUrl.alasan
        ? `Format GOOGLE_APPS_SCRIPT_URL pada Worker tidak valid: ${diagUrl.alasan}`
        : 'GOOGLE_APPS_SCRIPT_URL belum dikonfigurasi pada Worker.',
    };
  }
  const bodyKirim = { ...payload };
  if (rootFolderId && !bodyKirim.rootFolderId && REGEX_ID_BERKAS_GOOGLE.test(rootFolderId)) {
    bodyKirim.rootFolderId = rootFolderId;
  }
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify(bodyKirim),
    });
    const rawText = await resp.text().catch(() => '');
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }

    if (!resp.ok || !data || typeof data !== 'object') {
      const looksLikeLogin =
        /accounts\.google\.com|ServiceLogin|Sign in|Masuk ke Akun Google/i.test(rawText) ||
        /accounts\.google\.com/i.test(resp.url || '');
      const looksLikeHtml = /^\s*</.test(rawText);
      const pesanDiag = looksLikeLogin
        ? 'Google Apps Script meminta login Google. Pastikan Web App di-deploy dengan Execute as: Me, Who has access: Anyone, serta Deploy -> New version.'
        : looksLikeHtml
          ? `Google Apps Script mengembalikan halaman HTML (HTTP ${resp.status}). Pastikan akses Web App "Anyone" dan izin Google Drive sudah disetujui pemilik akun.`
          : `Respons Google Apps Script tidak dapat dibaca (HTTP ${resp.status}).`;
      return {
        ok: false,
        status: 502,
        pesan: pesanDiag,
      };
    }

    if (!data.ok) {
      return {
        ok: false,
        status: 400,
        pesan: String(data.message || data.pesan || 'Operasi G-Drive ditolak oleh Google Apps Script.'),
        data,
      };
    }

    return { ok: true, status: 200, data };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      pesan: `Gagal terhubung ke Web App Google Apps Script: ${err instanceof Error ? err.message : 'kesalahan jaringan'}.`,
    };
  }
}

// ----------------------------------------------------------------------------
// Handler Autentikasi (/api/auth/*)
// ----------------------------------------------------------------------------

async function tanganiBootstrapAdmin(request, env) {
  const body = await bacaJsonAman(request);
  if (!body) {
    return responsJson(
      400,
      { ok: false, pesan: 'Format JSON tidak valid.' },
      request,
      env,
    );
  }

  const email = bersihkanTeks(body.email, 160).toLowerCase();
  const rawUsername = bersihkanTeks(body.username, 60).replace(/^@+/, '').toLowerCase();
  const username =
    rawUsername &&
    !rawUsername.includes('..') &&
    !rawUsername.includes('@@') &&
    REGEX_USERNAME.test(rawUsername)
      ? rawUsername
      : null;
  const namaLengkap = bersihkanTeks(body.nama_lengkap, 120);
  const kataSandi = String(body.kata_sandi || '');

  if (!REGEX_EMAIL.test(email) || namaLengkap.length < 2 || kataSandi.length < 10) {
    return responsJson(
      400,
      {
        ok: false,
        pesan:
          'Email valid, nama lengkap (min. 2 karakter), dan kata sandi (min. 10 karakter) wajib diisi.',
      },
      request,
      env,
    );
  }

  const aktifSudahAda = await env.D1.prepare(
    `SELECT id FROM pengguna WHERE peran = 'super_admin' AND aktif = 1 AND kata_sandi_hash != ? LIMIT 1`,
  )
    .bind(HASH_NONAKTIF_SEED)
    .first();

  if (aktifSudahAda) {
    return responsJson(
      409,
      {
        ok: false,
        pesan:
          'Bootstrap ditolak karena akun super_admin aktif sudah dikonfigurasi.',
      },
      request,
      env,
    );
  }

  const hashBaru = await hashKataSandi(kataSandi);
  const waktu = sekarangIso();
  await env.D1.prepare(
    `INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
     VALUES (?, ?, 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', ?, ?)`,
  )
    .bind(DEFAULT_MITRA_ID, DEFAULT_MITRA_ID, waktu, waktu)
    .run();

  const sudahAdaEmail = await env.D1.prepare(
    `SELECT id, username, mitra_id FROM pengguna WHERE email = ? LIMIT 1`,
  )
    .bind(email)
    .first();

  let idPengguna;
  const finalUsername = username || sudahAdaEmail?.username || null;
  const finalMitraId = sudahAdaEmail?.mitra_id || DEFAULT_MITRA_ID;
  if (sudahAdaEmail) {
    idPengguna = sudahAdaEmail.id;
    await env.D1.prepare(
      `UPDATE pengguna SET mitra_id = ?, nama_lengkap = ?, username = ?, kata_sandi_hash = ?, peran = 'super_admin', aktif = 1, diperbarui_pada = ? WHERE id = ?`,
    )
      .bind(finalMitraId, namaLengkap, finalUsername, hashBaru, waktu, idPengguna)
      .run();
  } else {
    idPengguna = buatId('usr');
    await env.D1.prepare(
      `INSERT INTO pengguna (id, mitra_id, email, username, nama_lengkap, kata_sandi_hash, peran, aktif, dibuat_pada, diperbarui_pada)
       VALUES (?, ?, ?, ?, ?, ?, 'super_admin', 1, ?, ?)`,
    )
      .bind(idPengguna, finalMitraId, email, finalUsername, namaLengkap, hashBaru, waktu, waktu)
      .run();
  }

  const pengguna = {
    id: idPengguna,
    mitra_id: finalMitraId,
    email,
    username: finalUsername,
    nama_lengkap: namaLengkap,
    peran: 'super_admin',
    aktif: 1,
  };
  await catatLogAudit(env, pengguna, 'bootstrap_super_admin', 'pengguna', idPengguna);
  return responsJson(
    201,
    { ok: true, pesan: 'Akun super_admin berhasil diaktifkan.', pengguna },
    request,
    env,
  );
}

async function tanganiLogin(request, env) {
  const body = await bacaJsonAman(request);
  if (!body) {
    return responsJson(
      400,
      { ok: false, pesan: 'Format JSON tidak valid.' },
      request,
      env,
    );
  }

  const rawIdentifier = bersihkanTeks(
    body.identifier ?? body.username ?? body.email,
    160,
  ).toLowerCase();
  const normalizedIdentifier =
    rawIdentifier.includes('@') && !rawIdentifier.startsWith('@')
      ? rawIdentifier
      : rawIdentifier.replace(/^@+/, '');
  const kataSandi = String(body.kata_sandi || '');
  if (!normalizedIdentifier || !kataSandi) {
    return responsJson(
      400,
      { ok: false, pesan: 'Username atau email dan kata sandi wajib diisi.' },
      request,
      env,
    );
  }

  const baris = await env.D1.prepare(
    `SELECT p.id, p.mitra_id, p.email, p.username, p.nama_lengkap, p.kata_sandi_hash, p.peran, p.aktif,
            m.nama_mitra, m.kode_mitra, m.folder_id_management, m.folder_id_sales
       FROM pengguna p
       LEFT JOIN mitra m ON m.id = p.mitra_id
      WHERE LOWER(p.email) = ?
         OR (p.username IS NOT NULL AND LOWER(p.username) = ?)
      LIMIT 1`,
  )
    .bind(normalizedIdentifier, normalizedIdentifier)
    .first();

  const cocok =
    baris &&
    Number(baris.aktif) === 1 &&
    (await verifikasiKataSandi(kataSandi, baris.kata_sandi_hash));

  if (!cocok) {
    return responsJson(
      401,
      { ok: false, pesan: 'Username/email atau kata sandi tidak sesuai.' },
      request,
      env,
    );
  }

  const pengguna = {
    id: baris.id,
    mitra_id: baris.mitra_id || DEFAULT_MITRA_ID,
    nama_mitra: baris.nama_mitra || null,
    kode_mitra: baris.kode_mitra || null,
    folder_id_management: baris.folder_id_management || null,
    folder_id_sales: baris.folder_id_sales || null,
    email: baris.email,
    username: baris.username || null,
    nama_lengkap: baris.nama_lengkap,
    peran: baris.peran,
    aktif: Number(baris.aktif),
  };
  const sesi = await buatSesiPengguna(env, pengguna, request);
  await catatLogAudit(env, pengguna, 'login', 'sesi_pengguna', null);

  return responsJson(
    200,
    {
      ok: true,
      pengguna,
      token: sesi.token,
      kedaluwarsa_pada: sesi.kedaluwarsa_pada,
    },
    request,
    env,
    { 'Set-Cookie': buatHeaderCookieSesi(sesi.token, false) },
  );
}

async function tanganiLogout(request, env, sesi) {
  if (sesi) {
    await env.D1.prepare(
      `UPDATE sesi_pengguna SET dicabut_pada = ? WHERE id = ?`,
    )
      .bind(sekarangIso(), sesi.id_sesi)
      .run();
    await catatLogAudit(env, sesi.pengguna, 'logout', 'sesi_pengguna', sesi.id_sesi);
  }
  return responsJson(
    200,
    { ok: true, pesan: 'Sesi berhasil diakhiri.' },
    request,
    env,
    { 'Set-Cookie': buatHeaderCookieSesi('', true) },
  );
}

// ----------------------------------------------------------------------------
// Router Utama Cloudflare Worker
// ----------------------------------------------------------------------------
// Preview Status Worker (GET /) — Deteksi D1 & Daftar Tabel
// ----------------------------------------------------------------------------

function escapeHtml(nilai) {
  return String(nilai ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function kumpulkanInfoD1(env) {
  const hasil = {
    binding_ada: Boolean(env && env.D1),
    nama_binding: 'D1',
    nama_database: 'database-gmg',
    id_database: 'd8b2e011-e16e-4c31-a43f-0dfabb3c9598',
    terhubung: false,
    pesan_error: null,
    daftar_tabel: [],
    total_baris: 0,
  };

  if (!env || !env.D1) {
    hasil.pesan_error =
      'Binding database D1 (variabel D1 -> database-gmg) belum terhubung.';
    return hasil;
  }

  try {
    const cek = await env.D1.prepare('SELECT 1 AS aktif').first();
    hasil.terhubung = Boolean(cek && cek.aktif === 1);

    const kueriTabel = await env.D1.prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%'
         AND name NOT LIKE '_cf_%'
       ORDER BY name ASC`,
    ).all();

    const barisTabel = kueriTabel?.results || [];
    for (const item of barisTabel) {
      const nama = String(item?.name || '');
      if (!/^[a-zA-Z0-9_]+$/.test(nama)) continue;
      let jumlah = 0;
      try {
        const hitung = await env.D1.prepare(
          `SELECT COUNT(*) AS jumlah FROM "${nama}"`,
        ).first();
        jumlah = Number(hitung?.jumlah ?? 0);
      } catch {
        jumlah = -1;
      }
      hasil.daftar_tabel.push({ nama, jumlah });
      if (jumlah > 0) hasil.total_baris += jumlah;
    }
  } catch (err) {
    hasil.terhubung = false;
    hasil.pesan_error =
      err instanceof Error ? err.message : 'Gagal membaca metadata D1.';
  }

  return hasil;
}

function kumpulkanStatusIntegrasi(env) {
  const allowedOrigins = bacaEnv(env, 'ALLOWED_ORIGINS');
  const appsScript = bacaEnv(env, 'GOOGLE_APPS_SCRIPT_URL');
  const diagAppsScript = diagnosaUrlAppsScript(appsScript);
  const gdriveFolder = bacaEnv(env, 'GOOGLE_DRIVE_FOLDER_ID');
  const imagekitPrivate = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
  const imagekitPublic = bacaEnv(env, 'IMAGEKIT_PUBLIC_KEY');
  const imagekitFolder = bacaEnv(env, 'IMAGEKIT_UPLOAD_FOLDER');
  const imagekitEndpoint = bacaEnv(env, 'IMAGEKIT_URL_ENDPOINT');
  const sessionSecret = bacaEnv(env, 'SESSION_SECRET');

  const allowedOriginsSiap = parseOriginDiizinkan(env).length > 0;
  const gdriveFolderSiap = REGEX_ID_BERKAS_GOOGLE.test(gdriveFolder);
  const imagekitEndpointSiap = Boolean(
    validasiUrlEndpointImageKit(imagekitEndpoint),
  );
  const sessionSecretSiap = sessionSecret.length >= 16;

  return [
    {
      nama: 'ALLOWED_ORIGINS',
      siap: allowedOriginsSiap,
      terisi: Boolean(allowedOrigins),
      alasan:
        allowedOrigins && !allowedOriginsSiap
          ? 'Daftar origin belum valid.'
          : null,
    },
    {
      nama: 'GOOGLE_APPS_SCRIPT_URL',
      siap: diagAppsScript.valid,
      terisi: Boolean(appsScript),
      alasan: appsScript && !diagAppsScript.valid ? diagAppsScript.alasan : null,
    },
    {
      nama: 'GOOGLE_DRIVE_FOLDER_ID',
      siap: gdriveFolderSiap,
      terisi: Boolean(gdriveFolder),
      alasan:
        gdriveFolder && !gdriveFolderSiap
          ? 'ID folder harus 10–120 karakter huruf, angka, _ atau -.'
          : null,
    },
    {
      nama: 'IMAGEKIT_PRIVATE_KEY',
      siap: Boolean(imagekitPrivate),
      terisi: Boolean(imagekitPrivate),
      alasan: null,
    },
    {
      nama: 'IMAGEKIT_PUBLIC_KEY',
      siap: Boolean(imagekitPublic),
      terisi: Boolean(imagekitPublic),
      alasan: null,
    },
    {
      nama: 'IMAGEKIT_UPLOAD_FOLDER',
      siap: Boolean(imagekitFolder),
      terisi: Boolean(imagekitFolder),
      alasan: null,
    },
    {
      nama: 'IMAGEKIT_URL_ENDPOINT',
      siap: imagekitEndpointSiap,
      terisi: Boolean(imagekitEndpoint),
      alasan:
        imagekitEndpoint && !imagekitEndpointSiap
          ? /GANTI_ID_IMAGEKIT_ANDA/i.test(imagekitEndpoint)
            ? 'Masih menggunakan placeholder GANTI_ID_IMAGEKIT_ANDA.'
            : 'URL wajib berawalan https://.'
          : null,
    },
    {
      nama: 'SESSION_SECRET',
      siap: sessionSecretSiap,
      terisi: Boolean(sessionSecret),
      alasan:
        sessionSecret && !sessionSecretSiap ? 'Minimal 16 karakter.' : null,
    },
  ];
}

function bangunHalamanPreview(infoD1, integrasi, waktuIso) {
  const statusTeks = infoD1.terhubung
    ? 'Terhubung'
    : infoD1.binding_ada
      ? 'Gagal Terhubung'
      : 'Belum Terhubung';
  const statusKelas = infoD1.terhubung ? 'ok' : 'err';

  const barisTabelHtml =
    infoD1.daftar_tabel.length > 0
      ? infoD1.daftar_tabel
          .map(
            (t, idx) => `
            <tr>
              <td class="num">${idx + 1}</td>
              <td class="mono">${escapeHtml(t.nama)}</td>
              <td class="num">${t.jumlah >= 0 ? t.jumlah.toLocaleString('id-ID') : '—'}</td>
            </tr>`,
          )
          .join('')
      : `<tr><td colspan="3" class="empty">${escapeHtml(
          infoD1.pesan_error ||
            'Belum ada tabel di database. Jalankan schema.sql terlebih dahulu.',
        )}</td></tr>`;

  const barisIntegrasiHtml = integrasi
    .map((item) => {
      const labelState = item.siap
        ? 'Terisi'
        : item.terisi
          ? 'Format tidak valid'
          : 'Kosong';
      const kelasState = item.siap ? 'ok' : item.terisi ? 'warn' : 'muted';
      return `
        <li>
          <div class="kv-key">
            <span class="mono">${escapeHtml(item.nama)}</span>
            ${item.alasan ? `<span class="kv-note">${escapeHtml(item.alasan)}</span>` : ''}
          </div>
          <span class="state ${kelasState}">${labelState}</span>
        </li>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>GMG Worker API — Status D1</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f4f5f7;
      --card: #ffffff;
      --border: #dfe3e8;
      --text: #16191d;
      --muted: #626b75;
      --ok: #15803d;
      --ok-bg: #ecfdf3;
      --err: #b91c1c;
      --err-bg: #fef2f2;
      --warn: #b45309;
      --row: #f9fafb;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111316;
        --card: #181b20;
        --border: #2a3038;
        --text: #f1f3f5;
        --muted: #98a2ad;
        --ok: #4ade80;
        --ok-bg: rgba(34, 197, 94, 0.14);
        --err: #f87171;
        --err-bg: rgba(239, 68, 68, 0.14);
        --warn: #fbbf24;
        --row: #1d2128;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 16px 48px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    .wrap { max-width: 760px; margin: 0 auto; }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 20px;
    }
    h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.01em; }
    .sub { margin: 2px 0 0; font-size: 13px; color: var(--muted); }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge.ok { color: var(--ok); background: var(--ok-bg); }
    .badge.err { color: var(--err); background: var(--err-bg); }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 18px 20px;
      margin-bottom: 16px;
    }
    h2 {
      margin: 0 0 12px;
      font-size: 14px;
      font-weight: 600;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px 16px;
      margin: 0;
    }
    .grid dt { font-size: 12px; color: var(--muted); margin-bottom: 2px; }
    .grid dd { margin: 0; font-weight: 500; word-break: break-all; }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      text-align: left;
      padding: 9px 10px;
      border-top: 1px solid var(--border);
    }
    th {
      border-top: 0;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
    }
    tbody tr:nth-child(even) { background: var(--row); }
    .num { text-align: right; font-variant-numeric: tabular-nums; width: 90px; }
    th.num { text-align: right; }
    td.num:first-child, th.num:first-child { text-align: left; width: 48px; }
    .empty { text-align: center; color: var(--muted); padding: 18px 10px; }
    ul.kv { list-style: none; margin: 0; padding: 0; }
    ul.kv li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 0;
      border-top: 1px solid var(--border);
      gap: 12px;
    }
    ul.kv li:first-child { border-top: 0; padding-top: 0; }
    ul.kv li:last-child { padding-bottom: 0; }
    .kv-key {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .kv-note {
      font-size: 12px;
      color: var(--muted);
    }
    .state { font-size: 12px; font-weight: 600; white-space: nowrap; }
    .state.ok { color: var(--ok); }
    .state.warn { color: var(--warn); }
    .state.muted { color: var(--muted); }
    footer {
      margin-top: 8px;
      font-size: 12px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>GMG Cloudflare Worker API</h1>
        <p class="sub">PT Galaksi Mitra Gemilang · https://web.pt-gmg-id.workers.dev</p>
      </div>
      <span class="badge ${statusKelas}">D1: ${escapeHtml(statusTeks)}</span>
    </header>

    <section class="card">
      <h2>Informasi Database D1</h2>
      <dl class="grid">
        <div>
          <dt>Binding</dt>
          <dd class="mono">env.${escapeHtml(infoD1.nama_binding)}</dd>
        </div>
        <div>
          <dt>Nama Database</dt>
          <dd class="mono">${escapeHtml(infoD1.nama_database)}</dd>
        </div>
        <div>
          <dt>Jumlah Tabel</dt>
          <dd>${infoD1.daftar_tabel.length.toLocaleString('id-ID')} tabel</dd>
        </div>
        <div>
          <dt>Total Baris Data</dt>
          <dd>${infoD1.total_baris.toLocaleString('id-ID')} baris</dd>
        </div>
        <div style="grid-column: 1 / -1;">
          <dt>Database ID</dt>
          <dd class="mono">${escapeHtml(infoD1.id_database)}</dd>
        </div>
      </dl>
    </section>

    <section class="card">
      <h2>Daftar Tabel Terdeteksi (${infoD1.daftar_tabel.length})</h2>
      <table>
        <thead>
          <tr>
            <th class="num">#</th>
            <th>Nama Tabel</th>
            <th class="num">Baris</th>
          </tr>
        </thead>
        <tbody>
          ${barisTabelHtml}
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>Status Variabel Lingkungan</h2>
      <ul class="kv">
        ${barisIntegrasiHtml}
      </ul>
    </section>

    <footer>
      <span>Endpoint cek JSON: <span class="mono">/api/kesehatan</span> · <span class="mono">/?format=json</span></span>
      <span>Diperiksa: <span class="mono">${escapeHtml(waktuIso)}</span></span>
    </footer>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: infoD1.terhubung ? 200 : 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const metode = request.method.toUpperCase();

    if (metode === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...bangunHeaderCors(request, env),
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    // Preview status Worker & deteksi tabel D1 pada root "/"
    if (path === '/' && metode === 'GET') {
      const infoD1 = await kumpulkanInfoD1(env);
      const integrasi = kumpulkanStatusIntegrasi(env);
      const waktuIso = sekarangIso();
      const mintaJson =
        url.searchParams.get('format') === 'json' ||
        (request.headers.get('Accept') || '').includes('application/json');

      if (mintaJson) {
        return responsJson(
          infoD1.terhubung ? 200 : 503,
          {
            ok: infoD1.terhubung,
            layanan: 'portal-admin-gmg',
            d1: {
              binding: infoD1.nama_binding,
              nama_database: infoD1.nama_database,
              id_database: infoD1.id_database,
              terhubung: infoD1.terhubung,
              jumlah_tabel: infoD1.daftar_tabel.length,
              total_baris: infoD1.total_baris,
              tabel: infoD1.daftar_tabel,
              ...(infoD1.pesan_error ? { pesan_error: infoD1.pesan_error } : {}),
            },
            integrasi: Object.fromEntries(
              integrasi.map((item) => [item.nama, item.siap]),
            ),
            detail_integrasi: Object.fromEntries(
              integrasi.map((item) => [
                item.nama,
                {
                  siap: item.siap,
                  terisi: item.terisi,
                  ...(item.alasan ? { alasan: item.alasan } : {}),
                },
              ]),
            ),
            waktu: waktuIso,
          },
          request,
          env,
        );
      }

      return bangunHalamanPreview(infoD1, integrasi, waktuIso);
    }

    if (!env.D1) {
      return responsJson(
        500,
        {
          ok: false,
          pesan:
            'Binding database D1 (variabel D1 -> database-gmg) belum dikonfigurasi.',
        },
        request,
        env,
      );
    }

    try {
      // 1. Pemeriksaan kesehatan layanan (tanpa membuka kredensial)
      if (path === '/api/kesehatan' && metode === 'GET') {
        const cek = await env.D1.prepare('SELECT 1 AS aktif').first();
        const integrasi = kumpulkanStatusIntegrasi(env);
        const infoAppsScript = integrasi.find(
          (item) => item.nama === 'GOOGLE_APPS_SCRIPT_URL',
        );
        return responsJson(
          200,
          {
            ok: true,
            layanan: 'portal-admin-gmg',
            database_siap: Boolean(cek && cek.aktif === 1),
            allowed_origins_siap: parseOriginDiizinkan(env).length > 0,
            gdrive_siap: Boolean(infoAppsScript?.siap),
            gdrive_terisi: Boolean(infoAppsScript?.terisi),
            ...(infoAppsScript?.alasan
              ? { gdrive_alasan: infoAppsScript.alasan }
              : {}),
            gdrive_folder_id_siap: REGEX_ID_BERKAS_GOOGLE.test(
              bacaEnv(env, 'GOOGLE_DRIVE_FOLDER_ID'),
            ),
            imagekit_siap: Boolean(bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY')),
            imagekit_public_key_siap: Boolean(bacaEnv(env, 'IMAGEKIT_PUBLIC_KEY')),
            imagekit_upload_folder_siap: Boolean(
              bacaEnv(env, 'IMAGEKIT_UPLOAD_FOLDER'),
            ),
            imagekit_url_endpoint_siap: Boolean(
              validasiUrlEndpointImageKit(bacaEnv(env, 'IMAGEKIT_URL_ENDPOINT')),
            ),
            session_secret_siap: bacaEnv(env, 'SESSION_SECRET').length >= 16,
            waktu: sekarangIso(),
          },
          request,
          env,
        );
      }

      // 2. Formulir kontak publik (seluruh secret email tersimpan di Cloudflare)
      if (path === '/api/kontak' && metode === 'POST') {
        const body = await bacaJsonAman(request);
        const nama = bersihkanTeks(body?.nama, 120);
        const email = bersihkanTeks(body?.email, 160).toLowerCase();
        const pesan = bersihkanTeks(body?.pesan, 3000);
        if (nama.length < 2 || !REGEX_EMAIL.test(email) || pesan.length < 10) {
          return responsJson(
            400,
            {
              ok: false,
              pesan: 'Nama, email valid, dan pesan (min. 10 karakter) wajib diisi.',
            },
            request,
            env,
          );
        }
        const idProspek = buatId('prk');
        await catatLogAudit(env, null, 'prospek_masuk', 'kontak_publik', idProspek, {
          nama,
          email,
          perusahaan: bersihkanTeks(body?.perusahaan, 140),
          telepon: bersihkanTeks(body?.telepon, 40),
          divisi: bersihkanTeks(body?.divisi, 40),
          pesan,
        });

        return responsJson(
          201,
          {
            ok: true,
            id: idProspek,
            pesan: 'Pesan Anda berhasil diterima oleh tim GMG.',
          },
          request,
          env,
        );
      }

      // 3. Autentikasi publik
      if (path === '/api/auth/bootstrap' && metode === 'POST') {
        return await tanganiBootstrapAdmin(request, env);
      }
      if (path === '/api/auth/login' && metode === 'POST') {
        return await tanganiLogin(request, env);
      }

      const sesi = await verifikasiSesi(request, env);
      if (path === '/api/auth/logout' && metode === 'POST') {
        return await tanganiLogout(request, env, sesi);
      }
      if (path === '/api/auth/sesi' && metode === 'GET') {
        if (!sesi) {
          return responsJson(
            401,
            { ok: false, pesan: 'Sesi tidak valid atau sudah kedaluwarsa.' },
            request,
            env,
          );
        }
        return responsJson(
          200,
          { ok: true, pengguna: sesi.pengguna },
          request,
          env,
        );
      }

      // Seluruh endpoint di bawah ini wajib login
      if (!sesi) {
        return responsJson(
          401,
          { ok: false, pesan: 'Autentikasi admin diperlukan.' },
          request,
          env,
        );
      }

      if (path === '/api/status-integrasi' && metode === 'GET') {
        return responsJson(
          200,
          {
            ok: true,
            database_siap: true,
            allowed_origins_siap: parseOriginDiizinkan(env).length > 0,
            gdrive_siap: Boolean(
              validasiUrlAppsScript(bacaEnv(env, 'GOOGLE_APPS_SCRIPT_URL')),
            ),
            gdrive_folder_id_siap: REGEX_ID_BERKAS_GOOGLE.test(
              bacaEnv(env, 'GOOGLE_DRIVE_FOLDER_ID'),
            ),
            imagekit_siap: Boolean(bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY')),
            imagekit_public_key_siap: Boolean(bacaEnv(env, 'IMAGEKIT_PUBLIC_KEY')),
            imagekit_upload_folder:
              bacaEnv(env, 'IMAGEKIT_UPLOAD_FOLDER') || '/gmg-portal',
            imagekit_url_endpoint:
              validasiUrlEndpointImageKit(bacaEnv(env, 'IMAGEKIT_URL_ENDPOINT')) || null,
            session_secret_siap: bacaEnv(env, 'SESSION_SECRET').length >= 16,
          },
          request,
          env,
        );
      }
      const pelaku = sesi.pengguna;

      // Helper cek izin cepat
      const tolakJikaTidakBerizin = (izin) => {
        if (!memilikiIzin(pelaku.peran, izin)) {
          return responsJson(
            403,
            { ok: false, pesan: 'Anda tidak memiliki hak akses untuk aksi ini.' },
            request,
            env,
          );
        }
        return null;
      };

      const segmen = path.split('/').filter(Boolean); // ['api', modul, id?, sub?]

      // 2b. Sinkronisasi Optimal D1 (/api/sinkron/versi & /api/sinkron/batch)
      if (segmen[0] === 'api' && segmen[1] === 'sinkron') {
        if (segmen[2] === 'versi' && metode === 'GET') {
          const mentah = String(url.searchParams.get('modul') || '').trim();
          const diminta = mentah
            ? mentah
                .split(',')
                .map((m) => m.trim())
                .filter((m) => Boolean(MODUL_SINKRON_TABEL[m]))
            : DAFTAR_MODUL_SINKRON;
          const diizinkan = diminta.filter((m) =>
            memilikiIzin(pelaku.peran, `baca:${m}`),
          );
          if (diizinkan.length === 0) {
            return responsJson(
              403,
              { ok: false, pesan: 'Tidak ada modul sinkronisasi yang dapat diakses.' },
              request,
              env,
            );
          }

          const tenantId = ambilMitraIdPelaku(pelaku);
          const paksaSegar = url.searchParams.get('segar') === '1';
          const petaVersi = {};
          const sidik = [];
          for (const m of diizinkan) {
            const info = await ambilInfoVersiModul(env, m, paksaSegar, tenantId);
            if (info) {
              petaVersi[m] = info;
              sidik.push(`${m}:${info.versi}:${info.jumlah}:${info.diperbarui_terakhir}`);
            }
          }
          const etagGabungan = `W/"gmg-ver-${tenantId}-${await sha256Hex(sidik.join('|')).then((h) => h.slice(0, 20))}"`;
          if (cocokEtag(request, etagGabungan)) {
            return responsNotModified(request, env, etagGabungan);
          }
          return responsJson(
            200,
            {
              ok: true,
              mitra_id: tenantId,
              versi: petaVersi,
              diperiksa_pada: sekarangIso(),
            },
            request,
            env,
            {
              ETag: etagGabungan,
              'X-GMG-Cache-State': 'version-map',
            },
          );
        }

        if (segmen[2] === 'batch' && metode === 'POST') {
          const body = await bacaJsonAman(request);
          const operasi = Array.isArray(body?.operasi) ? body.operasi.slice(0, 50) : [];
          if (operasi.length === 0) {
            return responsJson(
              400,
              { ok: false, pesan: 'Daftar operasi batch wajib diisi.' },
              request,
              env,
            );
          }
          const waktu = sekarangIso();
          const hasil = [];
          const disiapkan = [];
          const modulTerdampak = new Set();

          for (const op of operasi) {
            const item = await bangunStatementBatchItem(env, pelaku, op, waktu);
            if (!item.ok) {
              hasil.push({
                ok: false,
                modul: item.modul,
                id: item.id,
                pesan: item.alasan,
              });
              continue;
            }
            disiapkan.push(item);
          }

          if (disiapkan.length > 0) {
            const allStmts = disiapkan.flatMap((i) =>
              Array.isArray(i.stmts) ? i.stmts : i.stmt ? [i.stmt] : [],
            );
            if (allStmts.length > 0) {
              try {
                await env.D1.batch(allStmts);
              } catch (errBatch) {
                const adaOperasiKeuangan = disiapkan.some((i) => i.modul === 'keuangan');
                if (adaOperasiKeuangan && adalahErrorSkemaKeuangan(errBatch)) {
                  const hasilMigrasi = await pastikanSkemaKeuanganTerbaru(env);
                  if (hasilMigrasi.dimigrasi) {
                    const ulangStmts = [];
                    for (const op of operasi) {
                      const itemUlang = await bangunStatementBatchItem(env, pelaku, op, waktu);
                      if (itemUlang.ok) {
                        if (Array.isArray(itemUlang.stmts)) {
                          ulangStmts.push(...itemUlang.stmts);
                        } else if (itemUlang.stmt) {
                          ulangStmts.push(itemUlang.stmt);
                        }
                      }
                    }
                    if (ulangStmts.length > 0) {
                      await env.D1.batch(ulangStmts);
                    }
                  } else {
                    throw errBatch;
                  }
                } else {
                  throw errBatch;
                }
              }
            }
            for (const i of disiapkan) {
              modulTerdampak.add(i.modul);
              hasil.push({
                ok: true,
                modul: i.modul,
                aksi: i.aksi,
                id: i.id,
                diperbarui_pada: waktu,
              });
            }
          }

          const tenantIdBatch = ambilMitraIdPelaku(pelaku);
          const versiTerbaru = {};
          for (const modul of modulTerdampak) {
            const v = catatPerubahanModul(modul, waktu, tenantIdBatch);
            const info = await ambilInfoVersiModul(env, modul, true, tenantIdBatch);
            versiTerbaru[modul] = info || { modul, mitra_id: tenantIdBatch, versi: v, diperbarui_terakhir: waktu };
          }
          if (modulTerdampak.size > 0) {
            await catatLogAudit(env, pelaku, 'sinkron_batch', 'd1_sync', null, {
              jumlah_sukses: disiapkan.length,
              modul: [...modulTerdampak],
            });
          }

          return responsJson(
            200,
            {
              ok: true,
              jumlah_sukses: disiapkan.length,
              jumlah_gagal: hasil.length - disiapkan.length,
              hasil,
              versi: versiTerbaru,
              waktu,
            },
            request,
            env,
          );
        }
      }

      // 3. Pengguna (/api/pengguna) — khusus super_admin
      if (segmen[0] === 'api' && segmen[1] === 'pengguna') {
        if (pelaku.peran !== 'super_admin') {
          return responsJson(
            403,
            { ok: false, pesan: 'Hanya super_admin yang dapat mengelola pengguna.' },
            request,
            env,
          );
        }
        const idTarget = segmen[2];
        if (!idTarget && metode === 'GET') {
          const filterMitra = bersihkanTeks(url.searchParams.get('mitra_id'), 80);
          const { results } = filterMitra
            ? await env.D1.prepare(
                `SELECT p.id, p.mitra_id, p.email, p.username, p.nama_lengkap, p.peran, p.aktif, p.dibuat_pada, p.diperbarui_pada,
                        m.nama_mitra, m.kode_mitra, m.folder_id_management, m.folder_id_sales
                   FROM pengguna p
                   LEFT JOIN mitra m ON m.id = p.mitra_id
                  WHERE p.mitra_id = ?
                  ORDER BY p.dibuat_pada DESC`,
              )
                .bind(filterMitra)
                .all()
            : await env.D1.prepare(
                `SELECT p.id, p.mitra_id, p.email, p.username, p.nama_lengkap, p.peran, p.aktif, p.dibuat_pada, p.diperbarui_pada,
                        m.nama_mitra, m.kode_mitra, m.folder_id_management, m.folder_id_sales
                   FROM pengguna p
                   LEFT JOIN mitra m ON m.id = p.mitra_id
                  ORDER BY p.dibuat_pada DESC`,
              ).all();
          return responsJson(200, { ok: true, data: results || [] }, request, env);
        }
        if (!idTarget && metode === 'POST') {
          const body = await bacaJsonAman(request);
          const email = bersihkanTeks(body?.email, 160).toLowerCase();
          const rawUsername = bersihkanTeks(body?.username, 60).replace(/^@+/, '').toLowerCase();
          const namaLengkap = bersihkanTeks(body?.nama_lengkap, 120);
          const peran = bersihkanTeks(body?.peran, 30);
          const mitraId = bersihkanTeks(body?.mitra_id, 80) || ambilMitraIdPelaku(pelaku);
          const kataSandi = String(body?.kata_sandi || '');
          if (
            !REGEX_EMAIL.test(email) ||
            namaLengkap.length < 2 ||
            !PERAN_VALID.has(peran) ||
            kataSandi.length < 10
          ) {
            return responsJson(
              400,
              {
                ok: false,
                pesan:
                  'Email valid, nama lengkap, peran sah, dan kata sandi min. 10 karakter wajib diisi.',
              },
              request,
              env,
            );
          }
          if (
            rawUsername &&
            (rawUsername.includes('..') ||
              rawUsername.includes('@@') ||
              !REGEX_USERNAME.test(rawUsername))
          ) {
            return responsJson(
              400,
              { ok: false, pesan: 'Format username tidak valid.' },
              request,
              env,
            );
          }
          const tenantCheck = await env.D1.prepare(
            `SELECT id, nama_mitra FROM mitra WHERE id = ? LIMIT 1`,
          )
            .bind(mitraId)
            .first();
          if (!tenantCheck) {
            return responsJson(
              400,
              { ok: false, pesan: `Mitra perusahaan "${mitraId}" tidak ditemukan.` },
              request,
              env,
            );
          }
          const username = rawUsername || null;
          if (username) {
            const duplikat = await env.D1.prepare(
              `SELECT id FROM pengguna WHERE LOWER(username) = ? LIMIT 1`,
            )
              .bind(username)
              .first();
            if (duplikat) {
              return responsJson(
                409,
                { ok: false, pesan: `Username @${username} sudah digunakan.` },
                request,
                env,
              );
            }
          }
          const idBaru = buatId('usr');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO pengguna (id, mitra_id, email, username, nama_lengkap, kata_sandi_hash, peran, aktif, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          )
            .bind(
              idBaru,
              mitraId,
              email,
              username,
              namaLengkap,
              await hashKataSandi(kataSandi),
              peran,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'pengguna', idBaru, { email, username, peran, mitra_id: mitraId });
          return responsJson(
            201,
            {
              ok: true,
              data: {
                id: idBaru,
                mitra_id: mitraId,
                nama_mitra: tenantCheck.nama_mitra || null,
                email,
                username,
                nama_lengkap: namaLengkap,
                peran,
                aktif: 1,
              },
            },
            request,
            env,
          );
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(
            `SELECT id, mitra_id, email, username, nama_lengkap, peran, aktif, kata_sandi_hash FROM pengguna WHERE id = ? LIMIT 1`,
          )
            .bind(idTarget)
            .first();
          if (!lama) {
            return responsJson(404, { ok: false, pesan: 'Pengguna tidak ditemukan.' }, request, env);
          }
          const namaLengkap = body?.nama_lengkap
            ? bersihkanTeks(body.nama_lengkap, 120)
            : lama.nama_lengkap;
          const mitraId = bersihkanTeks(body?.mitra_id, 80) || lama.mitra_id || DEFAULT_MITRA_ID;
          let username = lama.username || null;
          if (typeof body?.username === 'string' && body.username.trim()) {
            const cleanU = bersihkanTeks(body.username, 60).replace(/^@+/, '').toLowerCase();
            if (cleanU.includes('..') || cleanU.includes('@@') || !REGEX_USERNAME.test(cleanU)) {
              return responsJson(
                400,
                { ok: false, pesan: 'Format username tidak valid.' },
                request,
                env,
              );
            }
            const duplikat = await env.D1.prepare(
              `SELECT id FROM pengguna WHERE LOWER(username) = ? AND id != ? LIMIT 1`,
            )
              .bind(cleanU, idTarget)
              .first();
            if (duplikat) {
              return responsJson(
                409,
                { ok: false, pesan: `Username @${cleanU} sudah digunakan.` },
                request,
                env,
              );
            }
            username = cleanU;
          }
          const peran =
            body?.peran && PERAN_VALID.has(String(body.peran))
              ? String(body.peran)
              : lama.peran;
          const aktif =
            typeof body?.aktif === 'number' || typeof body?.aktif === 'boolean'
              ? body.aktif
                ? 1
                : 0
              : Number(lama.aktif);
          const kataSandiBaru = String(body?.kata_sandi || '');
          const hashBaru =
            kataSandiBaru.length >= 10
              ? await hashKataSandi(kataSandiBaru)
              : lama.kata_sandi_hash;
          await env.D1.prepare(
            `UPDATE pengguna SET mitra_id = ?, username = ?, nama_lengkap = ?, peran = ?, aktif = ?, kata_sandi_hash = ?, diperbarui_pada = ? WHERE id = ?`,
          )
            .bind(mitraId, username, namaLengkap, peran, aktif, hashBaru, sekarangIso(), idTarget)
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'pengguna', idTarget, { mitra_id: mitraId, username, peran, aktif });
          return responsJson(200, { ok: true, id: idTarget, mitra_id: mitraId }, request, env);
        }
        if (idTarget && metode === 'DELETE') {
          if (idTarget === pelaku.id) {
            return responsJson(
              400,
              { ok: false, pesan: 'Tidak dapat menghapus akun yang sedang digunakan.' },
              request,
              env,
            );
          }
          await env.D1.prepare(`DELETE FROM pengguna WHERE id = ?`).bind(idTarget).run();
          await catatLogAudit(env, pelaku, 'hapus', 'pengguna', idTarget);
          return responsJson(200, { ok: true, id: idTarget }, request, env);
        }
      }

      // 4. Log Audit (/api/log-audit) — terisolasi per mitra_id (super_admin boleh filter ?mitra_id=)
      if (segmen[0] === 'api' && segmen[1] === 'log-audit' && metode === 'GET') {
        const err = tolakJikaTidakBerizin('baca:log_audit');
        if (err) return err;
        const batas = Math.min(200, validasiAngkaBulat(url.searchParams.get('batas') || 100, 1) || 100);
        const tenantFilter =
          pelaku.peran === 'super_admin'
            ? bersihkanTeks(url.searchParams.get('mitra_id'), 80)
            : ambilMitraIdPelaku(pelaku);
        const { results } = tenantFilter
          ? await env.D1.prepare(
              `SELECT id, mitra_id, id_pelaku, email_pelaku, peran_pelaku, aksi, jenis_sumber_daya, id_sumber_daya, detail_json, dibuat_pada
                 FROM log_audit WHERE mitra_id = ? ORDER BY dibuat_pada DESC LIMIT ?`,
            )
              .bind(tenantFilter, batas)
              .all()
          : await env.D1.prepare(
              `SELECT id, mitra_id, id_pelaku, email_pelaku, peran_pelaku, aksi, jenis_sumber_daya, id_sumber_daya, detail_json, dibuat_pada
                 FROM log_audit ORDER BY dibuat_pada DESC LIMIT ?`,
            )
              .bind(batas)
              .all();
        return responsJson(200, { ok: true, data: results || [] }, request, env);
      }

      // 5. Pencapaian / Milestone (/api/pencapaian)
      if (segmen[0] === 'api' && segmen[1] === 'pencapaian') {
        const idTarget = segmen[2];
        const sub = segmen[3];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:pencapaian');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'pencapaian', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results } = sejakIso
            ? await env.D1.prepare(
                `SELECT * FROM pencapaian WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY target_waktu ASC, dibuat_pada DESC`,
              )
                .bind(tenantId, sejakIso)
                .all()
            : await env.D1.prepare(
                `SELECT * FROM pencapaian WHERE mitra_id = ? ORDER BY target_waktu ASC, dibuat_pada DESC`,
              )
                .bind(tenantId)
                .all();
          const { results: riwayat } = sejakIso && (results || []).length === 0
            ? { results: [] }
            : await env.D1.prepare(
                `SELECT * FROM riwayat_pencapaian WHERE mitra_id = ? ORDER BY dibuat_pada DESC`,
              )
                .bind(tenantId)
                .all();
          const petaRiwayat = new Map();
          for (const r of riwayat || []) {
            if (!petaRiwayat.has(r.id_pencapaian)) petaRiwayat.set(r.id_pencapaian, []);
            petaRiwayat.get(r.id_pencapaian).push(r);
          }
          const gabungan = (results || []).map((p) => ({
            ...p,
            riwayat_pencapaian: petaRiwayat.get(p.id) || [],
          }));
          return await responsKoleksiOptimal(
            request,
            env,
            'pencapaian',
            gabungan,
            sejakIso,
            infoVersi,
            tenantId,
          );
        }
        if (idTarget && sub === 'riwayat' && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:pencapaian');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const induk = await env.D1.prepare(`SELECT * FROM pencapaian WHERE id = ? AND mitra_id = ? LIMIT 1`)
            .bind(idTarget, tenantId)
            .first();
          if (!induk) {
            return responsJson(404, { ok: false, pesan: 'Pencapaian tidak ditemukan.' }, request, env);
          }
          const progres = validasiAngkaBulat(body?.progres_persen, 0);
          if (progres === null || progres > 100) {
            return responsJson(400, { ok: false, pesan: 'Progres harus 0–100.' }, request, env);
          }
          const status = bersihkanTeks(body?.status || (progres >= 100 ? 'tercapai' : progres > 0 ? 'proses' : 'belum'), 20);
          const waktu = sekarangIso();
          const idRiwayat = buatId('rwyp');
          await env.D1.batch([
            env.D1.prepare(
              `INSERT INTO riwayat_pencapaian (id, mitra_id, id_pencapaian, progres_persen, progres_sebelumnya, status, status_sebelumnya, catatan_pencapaian, oleh_nama, dibuat_pada)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(
              idRiwayat,
              tenantId,
              idTarget,
              progres,
              induk.progres_persen,
              status,
              induk.status,
              bersihkanTeks(body?.catatan_pencapaian, 1000),
              pelaku.nama_lengkap,
              waktu,
            ),
            env.D1.prepare(
              `UPDATE pencapaian SET progres_persen = ?, status = ?, pernah_diperbarui = 1, diperbarui_oleh_nama = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
            ).bind(progres, status, pelaku.nama_lengkap, waktu, idTarget, tenantId),
          ]);
          await catatLogAudit(env, pelaku, 'perbarui_progres', 'pencapaian', idTarget, { progres, status });
          return responsMutasiOptimal(201, 'pencapaian', idRiwayat, request, env, waktu, {}, tenantId);
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:pencapaian');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const judul = bersihkanTeks(body?.judul, 200);
          if (!judul) {
            return responsJson(400, { ok: false, pesan: 'Judul pencapaian wajib diisi.' }, request, env);
          }
          const idBaru = buatId('ms');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)`,
          )
            .bind(
              idBaru,
              tenantId,
              bersihkanTeks(body?.fase || 'Target Internal', 80),
              judul,
              bersihkanTeks(body?.deskripsi, 2000),
              bersihkanTeks(body?.penanggung_jawab || pelaku.nama_lengkap, 120),
              bersihkanTeks(body?.target_waktu || waktu.slice(0, 10), 40),
              bersihkanTeks(body?.status || 'belum', 20),
              Math.min(100, validasiAngkaBulat(body?.progres_persen || 0, 0) || 0),
              bersihkanTeks(body?.bukti_pencapaian, 500),
              pelaku.nama_lengkap,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'pencapaian', idBaru, { judul });
          return responsMutasiOptimal(201, 'pencapaian', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:pencapaian');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM pencapaian WHERE id = ? AND mitra_id = ? LIMIT 1`)
            .bind(idTarget, tenantId)
            .first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Pencapaian tidak ditemukan.' }, request, env);
          await env.D1.prepare(
            `UPDATE pencapaian SET fase = ?, judul = ?, deskripsi = ?, penanggung_jawab = ?, target_waktu = ?, status = ?, progres_persen = ?, bukti_pencapaian = ?, pernah_diperbarui = 1, diperbarui_oleh_nama = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
          )
            .bind(
              bersihkanTeks(body?.fase ?? lama.fase, 80),
              bersihkanTeks(body?.judul ?? lama.judul, 200),
              bersihkanTeks(body?.deskripsi ?? lama.deskripsi, 2000),
              bersihkanTeks(body?.penanggung_jawab ?? lama.penanggung_jawab, 120),
              bersihkanTeks(body?.target_waktu ?? lama.target_waktu, 40),
              bersihkanTeks(body?.status ?? lama.status, 20),
              Math.min(100, validasiAngkaBulat(body?.progres_persen ?? lama.progres_persen, 0) ?? lama.progres_persen),
              bersihkanTeks(body?.bukti_pencapaian ?? lama.bukti_pencapaian, 500),
              pelaku.nama_lengkap,
              sekarangIso(),
              idTarget,
              tenantId,
            )
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'pencapaian', idTarget);
          return responsMutasiOptimal(200, 'pencapaian', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:pencapaian');
          if (err) return err;
          await env.D1.prepare(`DELETE FROM pencapaian WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          await catatLogAudit(env, pelaku, 'hapus', 'pencapaian', idTarget);
          return responsMutasiOptimal(200, 'pencapaian', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 6. Keuangan Umum (/api/keuangan) — dengan pembersihan ImageKit otomatis saat hapus
      if (segmen[0] === 'api' && segmen[1] === 'keuangan') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:keuangan');
          if (err) return err;
          const jenis = bersihkanTeks(url.searchParams.get('jenis') || '', 20);
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = !jenis ? await ambilInfoVersiModul(env, 'keuangan', false, tenantId) : null;
          if (!jenis && !sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results } = jenis
            ? sejakIso
              ? await env.D1.prepare(`SELECT * FROM keuangan WHERE mitra_id = ? AND jenis = ? AND diperbarui_pada > ? ORDER BY tanggal DESC, dibuat_pada DESC`).bind(tenantId, jenis, sejakIso).all()
              : await env.D1.prepare(`SELECT * FROM keuangan WHERE mitra_id = ? AND jenis = ? ORDER BY tanggal DESC, dibuat_pada DESC`).bind(tenantId, jenis).all()
            : sejakIso
              ? await env.D1.prepare(`SELECT * FROM keuangan WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY tanggal DESC, dibuat_pada DESC`).bind(tenantId, sejakIso).all()
              : await env.D1.prepare(`SELECT * FROM keuangan WHERE mitra_id = ? ORDER BY tanggal DESC, dibuat_pada DESC`).bind(tenantId).all();
          return await responsKoleksiOptimal(request, env, 'keuangan', results || [], sejakIso, infoVersi, tenantId);
        }
        if (idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:keuangan');
          if (err) return err;
          const item = await env.D1.prepare(`SELECT * FROM keuangan WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!item) return responsJson(404, { ok: false, pesan: 'Transaksi tidak ditemukan.' }, request, env);
          return responsJson(200, { ok: true, data: item }, request, env);
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:keuangan');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const nominal = validasiAngkaBulat(body?.nominal_rp, 1);
          const deskripsi = bersihkanTeks(body?.deskripsi, 400);
          if (!nominal || !deskripsi) {
            return responsJson(400, { ok: false, pesan: 'Deskripsi dan nominal_rp (> 0) wajib diisi.' }, request, env);
          }
          const idBaru = buatId('keu');
          const waktu = sekarangIso();
          const jenisValid = normalisasiJenisKeuangan(body?.jenis);
          const divisiValid = normalisasiDivisiKeuangan(body?.divisi);
          const idRencanaParam =
            jenisValid === 'pengeluaran' && body?.id_rencana
              ? bersihkanTeks(body.id_rencana, 80)
              : null;
          const urlBukti = validasiUrlHttps(body?.url_bukti_imagekit);
          const jalankanInsertKeuangan = () =>
            env.D1.prepare(
              `INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, referensi_dokumen, id_rencana, url_bukti_imagekit, nama_berkas_bukti, id_berkas_imagekit, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM keuangan WHERE id = ? AND mitra_id = ? LIMIT 1), ?, ?, ?, ?, ?, ?)`,
            )
              .bind(
                idBaru,
                tenantId,
                bersihkanTeks(body?.tanggal || waktu.slice(0, 10), 20) || waktu.slice(0, 10),
                jenisValid,
                bersihkanTeks(body?.kategori_pos || 'Biaya Kantor & Digital', 80) || 'Umum',
                divisiValid,
                deskripsi,
                nominal,
                bersihkanTeks(body?.referensi_dokumen, 120),
                idRencanaParam,
                tenantId,
                urlBukti,
                body?.nama_berkas_bukti ? bersihkanTeks(body.nama_berkas_bukti, 140) : null,
                body?.id_berkas_imagekit ? bersihkanTeks(body.id_berkas_imagekit, 120) : null,
                pelaku.nama_lengkap,
                waktu,
                waktu,
              )
              .run();
          try {
            await jalankanInsertKeuangan();
          } catch (errInsert) {
            if (adalahErrorSkemaKeuangan(errInsert)) {
              const m = await pastikanSkemaKeuanganTerbaru(env);
              if (m.dimigrasi) {
                await jalankanInsertKeuangan();
              } else {
                throw errInsert;
              }
            } else {
              throw errInsert;
            }
          }
          await catatLogAudit(env, pelaku, 'tambah', 'keuangan', idBaru, { nominal_rp: nominal });
          return responsMutasiOptimal(201, 'keuangan', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:keuangan');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM keuangan WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Transaksi tidak ditemukan.' }, request, env);
          const jenisBaru = normalisasiJenisKeuangan(body?.jenis ?? lama.jenis, lama.jenis);
          const divisiBaru = normalisasiDivisiKeuangan(body?.divisi ?? lama.divisi, lama.divisi);
          const kandidatRencana =
            body?.id_rencana !== undefined
              ? (body.id_rencana ? bersihkanTeks(body.id_rencana, 80) : null)
              : lama.id_rencana;
          const idRencanaBaru =
            jenisBaru === 'pengeluaran' && kandidatRencana && kandidatRencana !== idTarget
              ? kandidatRencana
              : null;
          const idBerkasBaru = body?.id_berkas_imagekit !== undefined
            ? (body.id_berkas_imagekit ? bersihkanTeks(body.id_berkas_imagekit, 120) : null)
            : lama.id_berkas_imagekit;
          const urlBuktiBaru = body?.url_bukti_imagekit !== undefined
            ? validasiUrlHttps(body.url_bukti_imagekit)
            : lama.url_bukti_imagekit;
          const jalankanUpdateKeuangan = () =>
            env.D1.prepare(
              `UPDATE keuangan SET tanggal = ?, jenis = ?, kategori_pos = ?, divisi = ?, deskripsi = ?, nominal_rp = ?, referensi_dokumen = ?, id_rencana = (SELECT id FROM keuangan WHERE id = ? AND mitra_id = ? LIMIT 1), url_bukti_imagekit = ?, nama_berkas_bukti = ?, id_berkas_imagekit = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
            )
              .bind(
                bersihkanTeks(body?.tanggal ?? lama.tanggal, 20) || lama.tanggal,
                jenisBaru,
                bersihkanTeks(body?.kategori_pos ?? lama.kategori_pos, 80) || 'Umum',
                divisiBaru,
                bersihkanTeks(body?.deskripsi ?? lama.deskripsi, 400) || lama.deskripsi,
                validasiAngkaBulat(body?.nominal_rp ?? lama.nominal_rp, 1) || lama.nominal_rp,
                bersihkanTeks(body?.referensi_dokumen ?? lama.referensi_dokumen, 120),
                idRencanaBaru,
                tenantId,
                urlBuktiBaru,
                body?.nama_berkas_bukti !== undefined ? (body.nama_berkas_bukti ? bersihkanTeks(body.nama_berkas_bukti, 140) : null) : lama.nama_berkas_bukti,
                idBerkasBaru,
                sekarangIso(),
                idTarget,
                tenantId,
              )
              .run();
          try {
            await jalankanUpdateKeuangan();
          } catch (errUpdate) {
            if (adalahErrorSkemaKeuangan(errUpdate)) {
              const m = await pastikanSkemaKeuanganTerbaru(env);
              if (m.dimigrasi) {
                await jalankanUpdateKeuangan();
              } else {
                throw errUpdate;
              }
            } else {
              throw errUpdate;
            }
          }
          if (
            (lama.id_berkas_imagekit && lama.id_berkas_imagekit !== idBerkasBaru) ||
            (lama.url_bukti_imagekit && lama.url_bukti_imagekit !== urlBuktiBaru)
          ) {
            await hapusBerkasImageKit(env, lama.id_berkas_imagekit, lama.url_bukti_imagekit);
          }
          await catatLogAudit(env, pelaku, 'ubah', 'keuangan', idTarget);
          return responsMutasiOptimal(200, 'keuangan', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:keuangan');
          if (err) return err;
          const lama = await env.D1.prepare(`SELECT id_berkas_imagekit, url_bukti_imagekit FROM keuangan WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          await env.D1.prepare(`DELETE FROM keuangan WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          if (lama?.id_berkas_imagekit || lama?.url_bukti_imagekit) {
            await hapusBerkasImageKit(env, lama.id_berkas_imagekit, lama.url_bukti_imagekit);
          }
          await catatLogAudit(env, pelaku, 'hapus', 'keuangan', idTarget);
          return responsMutasiOptimal(200, 'keuangan', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 7. Rencana Anggaran (/api/rencana-anggaran)
      if (segmen[0] === 'api' && segmen[1] === 'rencana-anggaran') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:rencana_anggaran');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'rencana_anggaran', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results } = sejakIso
            ? await env.D1.prepare(`SELECT * FROM rencana_anggaran WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY tipe ASC, pos_anggaran ASC`).bind(tenantId, sejakIso).all()
            : await env.D1.prepare(`SELECT * FROM rencana_anggaran WHERE mitra_id = ? ORDER BY tipe ASC, pos_anggaran ASC`).bind(tenantId).all();
          return await responsKoleksiOptimal(request, env, 'rencana_anggaran', results || [], sejakIso, infoVersi, tenantId);
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:rencana_anggaran');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const pos = bersihkanTeks(body?.pos_anggaran, 160);
          if (!pos) return responsJson(400, { ok: false, pesan: 'pos_anggaran wajib diisi.' }, request, env);
          const idBaru = buatId('ra');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          )
            .bind(
              idBaru,
              tenantId,
              pos,
              bersihkanTeks(body?.tipe || 'biaya', 20),
              bersihkanTeks(body?.keterangan, 500),
              validasiAngkaBulat(body?.anggaran_rp || 0, 0) || 0,
              validasiAngkaBulat(body?.bulan_1_rp || 0, 0) || 0,
              validasiAngkaBulat(body?.bulan_2_rp || 0, 0) || 0,
              validasiAngkaBulat(body?.bulan_3_rp || 0, 0) || 0,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'rencana_anggaran', idBaru);
          return responsMutasiOptimal(201, 'rencana_anggaran', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:rencana_anggaran');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM rencana_anggaran WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Pos anggaran tidak ditemukan.' }, request, env);
          await env.D1.prepare(
            `UPDATE rencana_anggaran SET pos_anggaran = ?, tipe = ?, keterangan = ?, anggaran_rp = ?, bulan_1_rp = ?, bulan_2_rp = ?, bulan_3_rp = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
          )
            .bind(
              bersihkanTeks(body?.pos_anggaran ?? lama.pos_anggaran, 160),
              bersihkanTeks(body?.tipe ?? lama.tipe, 20),
              bersihkanTeks(body?.keterangan ?? lama.keterangan, 500),
              validasiAngkaBulat(body?.anggaran_rp ?? lama.anggaran_rp, 0) ?? lama.anggaran_rp,
              validasiAngkaBulat(body?.bulan_1_rp ?? lama.bulan_1_rp, 0) ?? lama.bulan_1_rp,
              validasiAngkaBulat(body?.bulan_2_rp ?? lama.bulan_2_rp, 0) ?? lama.bulan_2_rp,
              validasiAngkaBulat(body?.bulan_3_rp ?? lama.bulan_3_rp, 0) ?? lama.bulan_3_rp,
              sekarangIso(),
              idTarget,
              tenantId,
            )
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'rencana_anggaran', idTarget);
          return responsMutasiOptimal(200, 'rencana_anggaran', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:rencana_anggaran');
          if (err) return err;
          await env.D1.prepare(`DELETE FROM rencana_anggaran WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          await catatLogAudit(env, pelaku, 'hapus', 'rencana_anggaran', idTarget);
          return responsMutasiOptimal(200, 'rencana_anggaran', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 8. Catatan & Lampiran Gambar ImageKit (/api/catatan)
      if (segmen[0] === 'api' && segmen[1] === 'catatan') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:catatan');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'catatan', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results } = sejakIso
            ? await env.D1.prepare(
                `SELECT * FROM catatan WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY disematkan DESC, diperbarui_pada DESC`,
              )
                .bind(tenantId, sejakIso)
                .all()
            : await env.D1.prepare(
                `SELECT * FROM catatan WHERE mitra_id = ? ORDER BY disematkan DESC, diperbarui_pada DESC`,
              )
                .bind(tenantId)
                .all();
          const { results: gambar } = sejakIso && (results || []).length === 0
            ? { results: [] }
            : await env.D1.prepare(
                `SELECT * FROM lampiran_gambar_catatan WHERE mitra_id = ? ORDER BY diunggah_pada ASC`,
              )
                .bind(tenantId)
                .all();
          const petaGambar = new Map();
          for (const g of gambar || []) {
            if (!petaGambar.has(g.id_catatan)) petaGambar.set(g.id_catatan, []);
            petaGambar.get(g.id_catatan).push(g);
          }
          const gabungan = (results || []).map((c) => ({
            ...c,
            lampiran_gambar: petaGambar.get(c.id) || [],
          }));
          return await responsKoleksiOptimal(request, env, 'catatan', gabungan, sejakIso, infoVersi, tenantId);
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:catatan');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const judul = bersihkanTeks(body?.judul, 200);
          const isi = String(body?.isi ?? '').trim().slice(0, 20000);
          if (!judul || !isi) {
            return responsJson(400, { ok: false, pesan: 'Judul dan isi catatan wajib diisi.' }, request, env);
          }
          const idBaru = buatId('cat');
          const waktu = sekarangIso();
          const daftarStmt = [
            env.D1.prepare(
              `INSERT INTO catatan (id, mitra_id, judul, kategori, isi, disematkan, status, id_penulis, nama_penulis, dibuat_pada, diperbarui_pada)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(
              idBaru,
              tenantId,
              judul,
              bersihkanTeks(body?.kategori || 'Umum', 80),
              isi,
              body?.disematkan ? 1 : 0,
              bersihkanTeks(body?.status || 'terbuka', 20),
              pelaku.id,
              pelaku.nama_lengkap,
              waktu,
              waktu,
            ),
          ];
          const lampiran = Array.isArray(body?.lampiran_gambar) ? body.lampiran_gambar.slice(0, 10) : [];
          for (const g of lampiran) {
            daftarStmt.push(
              env.D1.prepare(
                `INSERT INTO lampiran_gambar_catatan (id, mitra_id, id_catatan, nama_berkas, tipe_mime, ukuran_byte, url_imagekit, id_berkas_imagekit, id_media_lokal, diunggah_pada)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ).bind(
                buatId('lmp'),
                tenantId,
                idBaru,
                bersihkanTeks(g?.nama_berkas || 'lampiran.jpg', 140),
                bersihkanTeks(g?.tipe_mime || 'image/jpeg', 60),
                validasiAngkaBulat(g?.ukuran_byte || 0, 0) || 0,
                validasiUrlHttps(g?.url_imagekit),
                g?.id_berkas_imagekit ? bersihkanTeks(g.id_berkas_imagekit, 120) : null,
                g?.id_media_lokal ? bersihkanTeks(g.id_media_lokal, 120) : null,
                waktu,
              ),
            );
          }
          await env.D1.batch(daftarStmt);
          await catatLogAudit(env, pelaku, 'tambah', 'catatan', idBaru, { judul });
          return responsMutasiOptimal(201, 'catatan', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:catatan');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM catatan WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Catatan tidak ditemukan.' }, request, env);
          const waktu = sekarangIso();
          const stmts = [
            env.D1.prepare(
              `UPDATE catatan SET judul = ?, kategori = ?, isi = ?, disematkan = ?, status = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
            ).bind(
              bersihkanTeks(body?.judul ?? lama.judul, 200),
              bersihkanTeks(body?.kategori ?? lama.kategori, 80),
              body?.isi !== undefined ? String(body.isi).trim().slice(0, 20000) : lama.isi,
              body?.disematkan !== undefined ? (body.disematkan ? 1 : 0) : lama.disematkan,
              bersihkanTeks(body?.status ?? lama.status, 20),
              waktu,
              idTarget,
              tenantId,
            ),
          ];
          const gambarDihapus = [];
          if (Array.isArray(body?.lampiran_gambar)) {
            const { results: gambarLama } = await env.D1.prepare(
              `SELECT id_berkas_imagekit, url_imagekit FROM lampiran_gambar_catatan WHERE id_catatan = ? AND mitra_id = ?`,
            ).bind(idTarget, tenantId).all();
            const idBaruSet = new Set(
              body.lampiran_gambar
                .map((g) => String(g?.id_berkas_imagekit || '').trim())
                .filter(Boolean),
            );
            const urlBaruSet = new Set(
              body.lampiran_gambar
                .map((g) => String(g?.url_imagekit || '').trim())
                .filter(Boolean),
            );
            for (const gl of gambarLama || []) {
              const idHilang = gl.id_berkas_imagekit && !idBaruSet.has(gl.id_berkas_imagekit);
              const urlHilang = !gl.id_berkas_imagekit && gl.url_imagekit && !urlBaruSet.has(gl.url_imagekit);
              if (idHilang || urlHilang) {
                gambarDihapus.push({ id: gl.id_berkas_imagekit || '', url: gl.url_imagekit || '' });
              }
            }
            stmts.push(
              env.D1.prepare(`DELETE FROM lampiran_gambar_catatan WHERE id_catatan = ? AND mitra_id = ?`).bind(idTarget, tenantId),
            );
            for (const g of body.lampiran_gambar.slice(0, 10)) {
              stmts.push(
                env.D1.prepare(
                  `INSERT INTO lampiran_gambar_catatan (id, mitra_id, id_catatan, nama_berkas, tipe_mime, ukuran_byte, url_imagekit, id_berkas_imagekit, id_media_lokal, diunggah_pada)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                ).bind(
                  g?.id ? bersihkanTeks(g.id, 80) : buatId('lmp'),
                  tenantId,
                  idTarget,
                  bersihkanTeks(g?.nama_berkas || 'lampiran.jpg', 140),
                  bersihkanTeks(g?.tipe_mime || 'image/jpeg', 60),
                  validasiAngkaBulat(g?.ukuran_byte || 0, 0) || 0,
                  validasiUrlHttps(g?.url_imagekit),
                  g?.id_berkas_imagekit ? bersihkanTeks(g.id_berkas_imagekit, 120) : null,
                  g?.id_media_lokal ? bersihkanTeks(g.id_media_lokal, 120) : null,
                  g?.diunggah_pada ? bersihkanTeks(g.diunggah_pada, 40) : waktu,
                ),
              );
            }
          }
          await env.D1.batch(stmts);
          for (const itemHapus of gambarDihapus) {
            await hapusBerkasImageKit(env, itemHapus.id, itemHapus.url);
          }
          await catatLogAudit(env, pelaku, 'ubah', 'catatan', idTarget);
          return responsMutasiOptimal(200, 'catatan', idTarget, request, env, waktu, {}, tenantId);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:catatan');
          if (err) return err;
          const { results: gambarLama } = await env.D1.prepare(
            `SELECT id_berkas_imagekit, url_imagekit FROM lampiran_gambar_catatan WHERE id_catatan = ? AND mitra_id = ?`,
          ).bind(idTarget, tenantId).all();
          await env.D1.prepare(`DELETE FROM catatan WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          for (const g of gambarLama || []) {
            if (g.id_berkas_imagekit || g.url_imagekit) {
              await hapusBerkasImageKit(env, g.id_berkas_imagekit, g.url_imagekit);
            }
          }
          await catatLogAudit(env, pelaku, 'hapus', 'catatan', idTarget);
          return responsMutasiOptimal(200, 'catatan', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 9. Upload / Hapus Media ImageKit.io Realtime (/api/media/imagekit/*)
      if (segmen[0] === 'api' && segmen[1] === 'media' && segmen[2] === 'imagekit') {
        if (segmen[3] === 'upload' && metode === 'POST') {
          const ruang = url.searchParams.get('ruang') === 'catatan' ? 'catatan' : 'keuangan';
          const err = tolakJikaTidakBerizin(ruang === 'catatan' ? 'tulis:catatan' : 'tulis:keuangan');
          if (err) return err;

          const privateKey = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
          if (!privateKey) {
            return responsJson(
              503,
              { ok: false, pesan: 'IMAGEKIT_PRIVATE_KEY belum dikonfigurasi pada Worker.' },
              request,
              env,
            );
          }
          const formData = await request.formData();
          const berkas = formData.get('file');
          if (!(berkas instanceof File)) {
            return responsJson(400, { ok: false, pesan: 'Pilih berkas gambar terlebih dahulu.' }, request, env);
          }
          if (berkas.size <= 0 || berkas.size > BATAS_UNGGAH_GAMBAR_BYTE) {
            return responsJson(400, { ok: false, pesan: 'Ukuran gambar maksimal 5 MB.' }, request, env);
          }
          const tipeMime = inferMimeGambarDariNama(berkas.name, berkas.type);
          if (!MIME_GAMBAR_DIIZINKAN.has(tipeMime)) {
            return responsJson(400, { ok: false, pesan: 'Format wajib JPG, PNG, WebP, atau GIF.' }, request, env);
          }
          const bytes = new Uint8Array(await berkas.arrayBuffer());
          if (!cekMagicBytesGambar(bytes, tipeMime)) {
            return responsJson(400, { ok: false, pesan: 'Isi berkas tidak sesuai dengan format gambar.' }, request, env);
          }
          const konteksUnggah = String(
            formData.get('context') || formData.get('konteks') || url.searchParams.get('konteks') || '',
          ).trim();
          const namaAman = bangunNamaBerkasImageKit(ruang, konteksUnggah, berkas.name, tipeMime);
          const baseFolderRaw = (
            bacaEnv(env, 'IMAGEKIT_UPLOAD_FOLDER') || '/gmg-portal'
          )
            .replace(/\/+$/, '');
          const baseFolder = baseFolderRaw.startsWith('/')
            ? baseFolderRaw
            : `/${baseFolderRaw}`;
          const folder = `${baseFolder}/${ruang === 'catatan' ? 'catatan' : 'keuangan'}`;

          const unggahForm = new FormData();
          unggahForm.append('file', new Blob([bytes], { type: tipeMime }), namaAman);
          unggahForm.append('fileName', namaAman);
          unggahForm.append('folder', folder);
          unggahForm.append('useUniqueFileName', 'false');

          const resp = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
            method: 'POST',
            headers: { Authorization: `Basic ${btoa(`${privateKey}:`)}` },
            body: unggahForm,
          });
          const data = await resp.json().catch(() => null);
          const urlAman = validasiUrlHttps(data?.url);
          if (!resp.ok || !urlAman) {
            return responsJson(
              502,
              { ok: false, pesan: data?.message || 'Gagal mengunggah ke ImageKit.io.' },
              request,
              env,
            );
          }
          return responsJson(
            200,
            {
              ok: true,
              url_imagekit: urlAman,
              id_berkas_imagekit: String(data?.fileId || ''),
              nama_berkas: String(data?.name || namaAman),
              tipe_mime: tipeMime,
              ukuran_byte: berkas.size,
            },
            request,
            env,
          );
        }

        if (segmen[3] === 'daftar' && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:keuangan') && tolakJikaTidakBerizin('baca:catatan');
          if (err) return err;
          const privateKey = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
          if (!privateKey) {
            return responsJson(503, { ok: false, files: [], pesan: 'IMAGEKIT_PRIVATE_KEY belum dikonfigurasi pada Worker.' }, request, env);
          }
          const ruang = url.searchParams.get('ruang') === 'catatan' ? 'catatan' : 'keuangan';
          const baseFolderRaw = (bacaEnv(env, 'IMAGEKIT_UPLOAD_FOLDER') || '/gmg-portal').replace(/\/+$/, '');
          const baseFolder = baseFolderRaw.startsWith('/') ? baseFolderRaw : `/${baseFolderRaw}`;
          const folder = `${baseFolder}/${ruang}`;
          const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)));
          const skip = Math.max(0, Math.floor(Number(url.searchParams.get('skip') || 0)));
          const search = bersihkanTeks(url.searchParams.get('search'), 120);
          const qs = new URLSearchParams({ type: 'file', limit: String(limit), path: folder });
          if (skip > 0) qs.set('skip', String(skip));
          if (search) qs.set('searchQuery', `name : "${search.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
          const resp = await fetch(`https://api.imagekit.io/v1/files?${qs.toString()}`, {
            method: 'GET',
            headers: { Authorization: `Basic ${btoa(`${privateKey}:`)}` },
          });
          const data = await resp.json().catch(() => null);
          if (!resp.ok || !Array.isArray(data)) {
            return responsJson(resp.status || 502, { ok: false, files: [], pesan: 'Gagal membaca daftar berkas dari ImageKit.io.' }, request, env);
          }
          return responsJson(200, { ok: true, files: data }, request, env);
        }

        if (segmen[3] === 'detail' && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:keuangan') && tolakJikaTidakBerizin('baca:catatan');
          if (err) return err;
          const privateKey = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
          if (!privateKey) {
            return responsJson(503, { ok: false, pesan: 'IMAGEKIT_PRIVATE_KEY belum dikonfigurasi pada Worker.' }, request, env);
          }
          const idBerkas = bersihkanTeks(url.searchParams.get('id_berkas_imagekit') || url.searchParams.get('fileId'), 120);
          if (!REGEX_ID_BERKAS_IMAGEKIT.test(idBerkas)) {
            return responsJson(400, { ok: false, pesan: 'id_berkas_imagekit tidak valid.' }, request, env);
          }
          const resp = await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(idBerkas)}/details`, {
            method: 'GET',
            headers: { Authorization: `Basic ${btoa(`${privateKey}:`)}` },
          });
          const data = await resp.json().catch(() => null);
          if (!resp.ok || !data?.fileId) {
            return responsJson(resp.status || 404, { ok: false, pesan: data?.message || 'Berkas tidak ditemukan di ImageKit.io.' }, request, env);
          }
          return responsJson(200, { ok: true, file: data }, request, env);
        }

        if (segmen[3] === 'ubah' && (metode === 'PATCH' || metode === 'PUT')) {
          const err = tolakJikaTidakBerizin('tulis:keuangan') && tolakJikaTidakBerizin('tulis:catatan');
          if (err) return err;
          const privateKey = bacaEnv(env, 'IMAGEKIT_PRIVATE_KEY');
          if (!privateKey) {
            return responsJson(503, { ok: false, pesan: 'IMAGEKIT_PRIVATE_KEY belum dikonfigurasi pada Worker.' }, request, env);
          }
          const body = await bacaJsonAman(request);
          const idBerkas = bersihkanTeks(body?.id_berkas_imagekit || body?.fileId, 120);
          if (!REGEX_ID_BERKAS_IMAGEKIT.test(idBerkas)) {
            return responsJson(400, { ok: false, pesan: 'id_berkas_imagekit tidak valid.' }, request, env);
          }
          const patchBody = {};
          if (body?.tags !== undefined) {
            patchBody.tags = Array.isArray(body.tags)
              ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
              : null;
          }
          if (body?.customCoordinates !== undefined) {
            patchBody.customCoordinates = body.customCoordinates === null ? null : String(body.customCoordinates);
          }
          if (body?.customMetadata && typeof body.customMetadata === 'object' && !Array.isArray(body.customMetadata)) {
            patchBody.customMetadata = body.customMetadata;
          }
          const resp = await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(idBerkas)}/details`, {
            method: 'PATCH',
            headers: {
              Authorization: `Basic ${btoa(`${privateKey}:`)}`,
              'Content-Type': 'application/json; charset=utf-8',
            },
            body: JSON.stringify(patchBody),
          });
          const data = await resp.json().catch(() => null);
          if (!resp.ok || !data?.fileId) {
            return responsJson(resp.status || 502, { ok: false, pesan: data?.message || 'Gagal memperbarui metadata ImageKit.io.' }, request, env);
          }
          return responsJson(200, { ok: true, file: data }, request, env);
        }

        if (segmen[3] === 'hapus' && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:keuangan') && tolakJikaTidakBerizin('tulis:catatan');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const idBerkas = bersihkanTeks(body?.id_berkas_imagekit || body?.fileId, 120);
          const urlFallback = bersihkanTeks(body?.url_imagekit || body?.url, 500);
          if (!REGEX_ID_BERKAS_IMAGEKIT.test(idBerkas) && !urlFallback) {
            return responsJson(400, { ok: false, pesan: 'id_berkas_imagekit atau url_imagekit wajib diisi.' }, request, env);
          }
          const hasil = await hapusBerkasImageKit(env, idBerkas, urlFallback);
          if (!hasil.ok) {
            return responsJson(hasil.status || 502, { ok: false, pesan: 'Gagal menghapus berkas dari ImageKit.io.' }, request, env);
          }
          return responsJson(200, {
            ok: true,
            id_berkas_imagekit: hasil.id_berkas_imagekit || idBerkas,
            tidak_ditemukan: Boolean(hasil.tidakDitemukan),
          }, request, env);
        }
      }

      // 10. Dokumen G-Drive & Proxy Apps Script (/api/dokumen-gdrive & /api/gdrive)
      if (segmen[0] === 'api' && segmen[1] === 'dokumen-gdrive') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:dokumen_gdrive');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'dokumen_gdrive', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results } = sejakIso
            ? await env.D1.prepare(
                `SELECT * FROM dokumen_gdrive WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY diperbarui_pada DESC`,
              )
                .bind(tenantId, sejakIso)
                .all()
            : await env.D1.prepare(
                `SELECT * FROM dokumen_gdrive WHERE mitra_id = ? ORDER BY diperbarui_pada DESC`,
              )
                .bind(tenantId)
                .all();
          return await responsKoleksiOptimal(request, env, 'dokumen_gdrive', results || [], sejakIso, infoVersi, tenantId);
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:dokumen_gdrive');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const judul = bersihkanTeks(body?.judul, 160);
          if (!judul) return responsJson(400, { ok: false, pesan: 'Judul dokumen wajib diisi.' }, request, env);
          const idBaru = buatId('dok');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO dokumen_gdrive (id, mitra_id, judul, kategori_rak, nomor_dokumen, tanggal_dokumen, divisi, ringkasan, tipe_dokumen, nama_berkas, ukuran_byte, tipe_mime, url_berkas, id_berkas_google, url_sematan_google, konten_docs, konten_sheet_json, sumber, status_arsip, diarsipkan_oleh_nama, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idBaru,
              tenantId,
              judul,
              bersihkanTeks(body?.kategori_rak || 'Umum', 80),
              bersihkanTeks(body?.nomor_dokumen || '-', 100),
              bersihkanTeks(body?.tanggal_dokumen || waktu.slice(0, 10), 20),
              bersihkanTeks(body?.divisi || 'korporat', 30),
              bersihkanTeks(body?.ringkasan, 1000),
              bersihkanTeks(body?.tipe_dokumen || 'file', 20),
              body?.nama_berkas ? bersihkanTeks(body.nama_berkas, 140) : null,
              body?.ukuran_byte ? validasiAngkaBulat(body.ukuran_byte, 0) : null,
              body?.tipe_mime ? bersihkanTeks(body.tipe_mime, 120) : null,
              validasiUrlHttps(body?.url_berkas, ['docs.google.com', 'drive.google.com']),
              body?.id_berkas_google ? bersihkanTeks(body.id_berkas_google, 120) : null,
              validasiUrlHttps(body?.url_sematan_google, ['docs.google.com', 'drive.google.com']),
              body?.konten_docs ?? null,
              body?.konten_sheet_json ? (typeof body.konten_sheet_json === 'string' ? body.konten_sheet_json : JSON.stringify(body.konten_sheet_json)) : null,
              bersihkanTeks(body?.sumber || 'google_apps_script', 30),
              bersihkanTeks(body?.status_arsip || 'aktif', 20),
              pelaku.nama_lengkap,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'dokumen_gdrive', idBaru, { judul });
          return responsMutasiOptimal(201, 'dokumen_gdrive', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:dokumen_gdrive');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM dokumen_gdrive WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Dokumen tidak ditemukan.' }, request, env);
          const judulBaru = bersihkanTeks(body?.judul ?? lama.judul, 160);
          const rakBaru = bersihkanTeks(body?.kategori_rak ?? lama.kategori_rak, 80);
          if (
            lama.id_berkas_google &&
            REGEX_ID_BERKAS_GOOGLE.test(lama.id_berkas_google) &&
            (judulBaru !== lama.judul || rakBaru !== lama.kategori_rak)
          ) {
            const hasilRemote = await kirimKeAppsScript(env, {
              action: 'rename',
              fileId: lama.id_berkas_google,
              title: judulBaru,
              category: rakBaru,
            });
            if (!hasilRemote.ok) {
              return responsJson(
                hasilRemote.status || 502,
                { ok: false, pesan: hasilRemote.pesan || 'Gagal memperbarui berkas di Google Drive.' },
                request,
                env,
              );
            }
          }
          await env.D1.prepare(
            `UPDATE dokumen_gdrive SET judul = ?, kategori_rak = ?, nomor_dokumen = ?, tanggal_dokumen = ?, divisi = ?, ringkasan = ?, konten_docs = ?, konten_sheet_json = ?, status_arsip = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
          )
            .bind(
              judulBaru,
              rakBaru,
              bersihkanTeks(body?.nomor_dokumen ?? lama.nomor_dokumen, 100),
              bersihkanTeks(body?.tanggal_dokumen ?? lama.tanggal_dokumen, 20),
              bersihkanTeks(body?.divisi ?? lama.divisi, 30),
              bersihkanTeks(body?.ringkasan ?? lama.ringkasan, 1000),
              body?.konten_docs !== undefined ? body.konten_docs : lama.konten_docs,
              body?.konten_sheet_json !== undefined
                ? (typeof body.konten_sheet_json === 'string' ? body.konten_sheet_json : JSON.stringify(body.konten_sheet_json))
                : lama.konten_sheet_json,
              bersihkanTeks(body?.status_arsip ?? lama.status_arsip, 20),
              sekarangIso(),
              idTarget,
              tenantId,
            )
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'dokumen_gdrive', idTarget);
          return responsMutasiOptimal(200, 'dokumen_gdrive', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:dokumen_gdrive');
          if (err) return err;
          const lama = await env.D1.prepare(`SELECT id_berkas_google FROM dokumen_gdrive WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Dokumen tidak ditemukan.' }, request, env);
          if (lama?.id_berkas_google && REGEX_ID_BERKAS_GOOGLE.test(lama.id_berkas_google)) {
            const hasilRemote = await kirimKeAppsScript(env, { action: 'delete', fileId: lama.id_berkas_google });
            const msg = String(hasilRemote.pesan || '');
            const sudahHilangDiDrive = /not found|tidak ditemukan|tidak berada dalam folder|no item with the given id/i.test(msg);
            if (!hasilRemote.ok && !sudahHilangDiDrive) {
              return responsJson(
                hasilRemote.status || 502,
                { ok: false, pesan: msg || 'Gagal menghapus berkas dari Google Drive.' },
                request,
                env,
              );
            }
          }
          await env.D1.prepare(`DELETE FROM dokumen_gdrive WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          await catatLogAudit(env, pelaku, 'hapus', 'dokumen_gdrive', idTarget);
          return responsMutasiOptimal(200, 'dokumen_gdrive', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      if (segmen[0] === 'api' && segmen[1] === 'gdrive' && metode === 'POST') {
        const body = await bacaJsonAman(request);
        const aksi = bersihkanTeks(body?.action, 40).toLowerCase();
        const aksiBaca = new Set(['ping', 'list', 'list_folders', 'get', 'thumbnail', 'read_doc', 'read_sheet']);
        const izin = aksiBaca.has(aksi) ? 'baca:dokumen_gdrive' : 'tulis:dokumen_gdrive';
        const err = tolakJikaTidakBerizin(izin);
        if (err) return err;
        const folderRes = await selesaikanRootFolderGdrive(env, pelaku, body?.folderScope || body?.scope);
        if (!folderRes.ok) {
          return responsJson(folderRes.status, { ok: false, pesan: folderRes.pesan }, request, env);
        }
        if (aksi === 'upload' && typeof body?.contentBase64 === 'string') {
          const maksBase64 = Math.ceil((BATAS_UNGGAH_GDRIVE_BYTE * 4) / 3) + 64;
          if (body.contentBase64.length > maksBase64) {
            return responsJson(400, { ok: false, pesan: 'Ukuran berkas melebihi 10 MB.' }, request, env);
          }
        }
        const payloadAppsScript = {
          ...(body || {}),
          ...(folderRes.rootFolderId ? { rootFolderId: folderRes.rootFolderId } : {}),
        };
        const hasil = await kirimKeAppsScript(env, payloadAppsScript);
        if (!hasil.ok) {
          return responsJson(
            hasil.status,
            { ok: false, pesan: hasil.pesan || hasil.data?.message || 'Operasi G-Drive gagal.' },
            request,
            env,
          );
        }
        return responsJson(
          200,
          {
            ...hasil.data,
            folderScope: folderRes.scope,
            rootFolderSource: folderRes.sumberFolder,
            mitra_id: folderRes.mitra_id,
          },
          request,
          env,
        );
      }

      // 11. Daftar Periksa Legalitas (/api/legalitas)
      if (segmen[0] === 'api' && segmen[1] === 'legalitas') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:legalitas');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'legalitas', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results } = sejakIso
            ? await env.D1.prepare(`SELECT * FROM daftar_periksa_legalitas WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY tenggat_waktu ASC`).bind(tenantId, sejakIso).all()
            : await env.D1.prepare(`SELECT * FROM daftar_periksa_legalitas WHERE mitra_id = ? ORDER BY tenggat_waktu ASC`).bind(tenantId).all();
          return await responsKoleksiOptimal(request, env, 'legalitas', results || [], sejakIso, infoVersi, tenantId);
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:legalitas');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM daftar_periksa_legalitas WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Item legalitas tidak ditemukan.' }, request, env);
          await env.D1.prepare(
            `UPDATE daftar_periksa_legalitas SET kondisi_saat_ini = ?, status = ?, catatan = ?, diperbarui_oleh_email = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
          )
            .bind(
              bersihkanTeks(body?.kondisi_saat_ini ?? lama.kondisi_saat_ini, 500),
              bersihkanTeks(body?.status ?? lama.status, 20),
              bersihkanTeks(body?.catatan ?? lama.catatan, 1000),
              pelaku.email,
              sekarangIso(),
              idTarget,
              tenantId,
            )
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'daftar_periksa_legalitas', idTarget);
          return responsMutasiOptimal(200, 'legalitas', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 12. Database Klien (/api/klien)
      if (segmen[0] === 'api' && segmen[1] === 'klien') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:klien');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'klien', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results: daftarKlien } = sejakIso
            ? await env.D1.prepare(`SELECT * FROM klien WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY diperbarui_pada DESC`).bind(tenantId, sejakIso).all()
            : await env.D1.prepare(`SELECT * FROM klien WHERE mitra_id = ? ORDER BY diperbarui_pada DESC`).bind(tenantId).all();
          const kosongDelta = sejakIso && (daftarKlien || []).length === 0;
          const { results: daftarRiwayat } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM riwayat_klien WHERE mitra_id = ? ORDER BY dibuat_pada DESC`).bind(tenantId).all();
          const { results: daftarDok } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM dokumen_terkirim_klien WHERE mitra_id = ? ORDER BY tanggal_kirim DESC`).bind(tenantId).all();
          const petaR = new Map();
          const petaD = new Map();
          for (const r of daftarRiwayat || []) {
            if (!petaR.has(r.id_klien)) petaR.set(r.id_klien, []);
            petaR.get(r.id_klien).push(r);
          }
          for (const d of daftarDok || []) {
            if (!petaD.has(d.id_klien)) petaD.set(d.id_klien, []);
            petaD.get(d.id_klien).push(d);
          }
          return await responsKoleksiOptimal(
            request,
            env,
            'klien',
            (daftarKlien || []).map((k) => ({
              ...k,
              riwayat_klien: petaR.get(k.id) || [],
              dokumen_terkirim_klien: petaD.get(k.id) || [],
            })),
            sejakIso,
            infoVersi,
            tenantId,
          );
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:klien');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const namaLokasi = bersihkanTeks(body?.nama_lokasi, 160);
          if (!namaLokasi) return responsJson(400, { ok: false, pesan: 'nama_lokasi wajib diisi.' }, request, env);
          const idBaru = buatId('kli');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idBaru,
              tenantId,
              namaLokasi,
              bersihkanTeks(body?.kategori || 'lead', 40),
              bersihkanTeks(body?.industri || 'Umum', 100),
              bersihkanTeks(body?.kota_provinsi || '-', 120),
              bersihkanTeks(body?.alamat_singkat, 300),
              bersihkanTeks(body?.kontak_pic_ringkas, 200),
              validasiUrlHttps(body?.situs_web),
              bersihkanTeks(body?.telepon_perusahaan, 40) || null,
              bersihkanTeks(body?.whatsapp_perusahaan, 40) || null,
              bersihkanTeks(body?.email_perusahaan, 120) || null,
              bersihkanTeks(body?.nama_pic, 120) || null,
              bersihkanTeks(body?.jabatan_pic, 120) || null,
              bersihkanTeks(body?.whatsapp_pic, 40) || null,
              bersihkanTeks(body?.email_pic, 120) || null,
              bersihkanTeks(body?.divisi_minat || 'gmg_technology', 30),
              bersihkanTeks(body?.status_pipeline || 'prospek_baru', 40),
              validasiAngkaBulat(body?.estimasi_nilai_juta_rp || 0, 0) || 0,
              Number.isFinite(Number(body?.garis_lintang)) ? Number(body.garis_lintang) : null,
              Number.isFinite(Number(body?.garis_bujur)) ? Number(body.garis_bujur) : null,
              bersihkanTeks(body?.catatan_lapangan, 2000),
              pelaku.nama_lengkap,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'klien', idBaru, { nama_lokasi: namaLokasi });
          return responsMutasiOptimal(201, 'klien', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && segmen[3] === 'riwayat' && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:klien');
          if (err) return err;
          const induk = await env.D1.prepare(`SELECT id FROM klien WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!induk) return responsJson(404, { ok: false, pesan: 'Klien tidak ditemukan.' }, request, env);
          const body = await bacaJsonAman(request);
          const idRiwayat = buatId('rkl');
          await env.D1.prepare(
            `INSERT INTO riwayat_klien (id, mitra_id, id_klien, judul, detail, kategori, tanggal, respon, oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idRiwayat,
              tenantId,
              idTarget,
              bersihkanTeks(body?.judul || 'Aktivitas', 160),
              bersihkanTeks(body?.detail, 2000),
              bersihkanTeks(body?.kategori || 'Catatan Aktivitas', 80),
              bersihkanTeks(body?.tanggal || sekarangIso().slice(0, 10), 20),
              body?.respon ? bersihkanTeks(body.respon, 500) : null,
              pelaku.nama_lengkap,
              sekarangIso(),
            )
            .run();
          return responsMutasiOptimal(201, 'klien', idRiwayat, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && segmen[3] === 'dokumen' && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:klien');
          if (err) return err;
          const induk = await env.D1.prepare(`SELECT id FROM klien WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!induk) return responsJson(404, { ok: false, pesan: 'Klien tidak ditemukan.' }, request, env);
          const body = await bacaJsonAman(request);
          const idDok = buatId('dkl');
          await env.D1.prepare(
            `INSERT INTO dokumen_terkirim_klien (id, mitra_id, id_klien, nama_berkas, kategori_dokumen, tanggal_kirim, catatan, tautan_eksternal, nama_berkas_lampiran, tipe_mime, ukuran_byte, dikirim_oleh_nama, dibuat_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idDok,
              tenantId,
              idTarget,
              bersihkanTeks(body?.nama_berkas || 'Dokumen', 160),
              bersihkanTeks(body?.kategori_dokumen || 'Lainnya', 60),
              bersihkanTeks(body?.tanggal_kirim || sekarangIso().slice(0, 10), 20),
              bersihkanTeks(body?.catatan, 1000),
              validasiUrlHttps(body?.tautan_eksternal),
              body?.nama_berkas_lampiran ? bersihkanTeks(body.nama_berkas_lampiran, 140) : null,
              body?.tipe_mime ? bersihkanTeks(body.tipe_mime, 100) : null,
              body?.ukuran_byte ? validasiAngkaBulat(body.ukuran_byte, 0) : null,
              pelaku.nama_lengkap,
              sekarangIso(),
            )
            .run();
          return responsMutasiOptimal(201, 'klien', idDok, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && !segmen[3] && (metode === 'PUT' || metode === 'PATCH')) {
          const err = tolakJikaTidakBerizin('tulis:klien');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(`SELECT * FROM klien WHERE id = ? AND mitra_id = ? LIMIT 1`).bind(idTarget, tenantId).first();
          if (!lama) return responsJson(404, { ok: false, pesan: 'Klien tidak ditemukan.' }, request, env);
          await env.D1.prepare(
            `UPDATE klien SET nama_lokasi = ?, kategori = ?, industri = ?, kota_provinsi = ?, status_pipeline = ?, estimasi_nilai_juta_rp = ?, catatan_lapangan = ?, diperbarui_pada = ? WHERE id = ? AND mitra_id = ?`,
          )
            .bind(
              bersihkanTeks(body?.nama_lokasi ?? lama.nama_lokasi, 160),
              bersihkanTeks(body?.kategori ?? lama.kategori, 40),
              bersihkanTeks(body?.industri ?? lama.industri, 100),
              bersihkanTeks(body?.kota_provinsi ?? lama.kota_provinsi, 120),
              bersihkanTeks(body?.status_pipeline ?? lama.status_pipeline, 40),
              validasiAngkaBulat(body?.estimasi_nilai_juta_rp ?? lama.estimasi_nilai_juta_rp, 0) ?? lama.estimasi_nilai_juta_rp,
              bersihkanTeks(body?.catatan_lapangan ?? lama.catatan_lapangan, 2000),
              sekarangIso(),
              idTarget,
              tenantId,
            )
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'klien', idTarget);
          return responsMutasiOptimal(200, 'klien', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
        if (idTarget && !segmen[3] && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:klien');
          if (err) return err;
          await env.D1.prepare(`DELETE FROM klien WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          await catatLogAudit(env, pelaku, 'hapus', 'klien', idTarget);
          return responsMutasiOptimal(200, 'klien', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 13. Database Layanan Pelanggan (/api/layanan-pelanggan)
      if (segmen[0] === 'api' && segmen[1] === 'layanan-pelanggan') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:layanan_pelanggan');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'layanan_pelanggan', false, tenantId);
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results: pelanggan } = sejakIso
            ? await env.D1.prepare(`SELECT * FROM pelanggan_solusi WHERE mitra_id = ? AND diperbarui_pada > ? ORDER BY diperbarui_pada DESC`).bind(tenantId, sejakIso).all()
            : await env.D1.prepare(`SELECT * FROM pelanggan_solusi WHERE mitra_id = ? ORDER BY diperbarui_pada DESC`).bind(tenantId).all();
          const kosongDelta = sejakIso && (pelanggan || []).length === 0;
          const { results: layanan } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM layanan_pelanggan WHERE mitra_id = ?`).bind(tenantId).all();
          const { results: riwayat } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM riwayat_layanan_pelanggan WHERE mitra_id = ? ORDER BY dibuat_pada DESC`).bind(tenantId).all();
          const petaR = new Map();
          for (const r of riwayat || []) {
            if (!petaR.has(r.id_layanan_pelanggan)) petaR.set(r.id_layanan_pelanggan, []);
            petaR.get(r.id_layanan_pelanggan).push(r);
          }
          const petaL = new Map();
          for (const l of layanan || []) {
            if (!petaL.has(l.id_pelanggan)) petaL.set(l.id_pelanggan, []);
            petaL.get(l.id_pelanggan).push({ ...l, riwayat: petaR.get(l.id) || [] });
          }
          return await responsKoleksiOptimal(
            request,
            env,
            'layanan_pelanggan',
            (pelanggan || []).map((p) => ({ ...p, layanan: petaL.get(p.id) || [] })),
            sejakIso,
            infoVersi,
            tenantId,
          );
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:layanan_pelanggan');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const nama = bersihkanTeks(body?.nama_pelanggan, 160);
          if (!nama) return responsJson(400, { ok: false, pesan: 'nama_pelanggan wajib diisi.' }, request, env);
          const idBaru = buatId('plg');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idBaru,
              tenantId,
              nama,
              bersihkanTeks(body?.industri_perusahaan || 'Umum', 100),
              bersihkanTeks(body?.kontak, 160),
              bersihkanTeks(body?.nama_pic, 120),
              bersihkanTeks(body?.jabatan_pic, 120),
              bersihkanTeks(body?.catatan_umum, 1500),
              pelaku.nama_lengkap,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'pelanggan_solusi', idBaru, { nama_pelanggan: nama });
          return responsMutasiOptimal(201, 'layanan_pelanggan', idBaru, request, env, waktu, {}, tenantId);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:layanan_pelanggan');
          if (err) return err;
          await env.D1.prepare(`DELETE FROM pelanggan_solusi WHERE id = ? AND mitra_id = ?`).bind(idTarget, tenantId).run();
          await catatLogAudit(env, pelaku, 'hapus', 'pelanggan_solusi', idTarget);
          return responsMutasiOptimal(200, 'layanan_pelanggan', idTarget, request, env, sekarangIso(), {}, tenantId);
        }
      }

      // 13B. Mitra Perusahaan / Tenant Multi-Tenant (/api/mitra-perusahaan)
      if (segmen[0] === 'api' && segmen[1] === 'mitra-perusahaan') {
        const idTarget = segmen[2];
        if (!idTarget && metode === 'GET') {
          const isSuper = pelaku.peran === 'super_admin';
          const { results } = isSuper
            ? await env.D1.prepare(
                `SELECT id, mitra_id, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan,
                        status_kerjasama, kota_negara, email_perusahaan, nama_pic, whatsapp_pic,
                        folder_id_management, folder_id_sales, catatan_umum, dibuat_pada, diperbarui_pada,
                        (SELECT COUNT(*) FROM pengguna u WHERE u.mitra_id = mitra.id) AS jumlah_pengguna
                   FROM mitra
                  WHERE jenis_mitra = 'perusahaan_klien'
                  ORDER BY dibuat_pada ASC`,
              ).all()
            : await env.D1.prepare(
                `SELECT id, mitra_id, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan,
                        status_kerjasama, kota_negara, email_perusahaan, nama_pic, whatsapp_pic,
                        folder_id_management, folder_id_sales, catatan_umum, dibuat_pada, diperbarui_pada,
                        (SELECT COUNT(*) FROM pengguna u WHERE u.mitra_id = mitra.id) AS jumlah_pengguna
                   FROM mitra
                  WHERE jenis_mitra = 'perusahaan_klien' AND id = ?
                  LIMIT 1`,
              )
                .bind(ambilMitraIdPelaku(pelaku))
                .all();
          return responsJson(200, { ok: true, data: results || [] }, request, env);
        }
        if (pelaku.peran !== 'super_admin') {
          return responsJson(
            403,
            { ok: false, pesan: 'Hanya super_admin yang dapat mengelola daftar mitra perusahaan.' },
            request,
            env,
          );
        }
        if (!idTarget && metode === 'POST') {
          const body = await bacaJsonAman(request);
          const nama = bersihkanTeks(body?.nama_mitra, 160);
          if (!nama) {
            return responsJson(400, { ok: false, pesan: 'Nama perusahaan mitra wajib diisi.' }, request, env);
          }
          const kodeRaw = bersihkanTeks(body?.kode_mitra, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
          const idRaw = bersihkanTeks(body?.id, 64).toLowerCase().replace(/[^a-z0-9_-]/g, '');
          const idBaru = idRaw || buatId('mitra');
          const folderMgmt = normalisasiFolderIdGoogle(body?.folder_id_management);
          const folderSales = normalisasiFolderIdGoogle(body?.folder_id_sales);
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO mitra (
               id, mitra_id, jenis_mitra, kode_mitra, folder_id_management, folder_id_sales,
               nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara,
               email_perusahaan, nama_pic, whatsapp_pic, kontak_ringkas, catatan_umum,
               dibuat_oleh_nama, dibuat_pada, diperbarui_pada
             ) VALUES (?, ?, 'perusahaan_klien', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idBaru,
              idBaru,
              kodeRaw || null,
              folderMgmt,
              folderSales,
              nama,
              bersihkanTeks(body?.kategori_utama || 'Perusahaan Klien Platform', 100),
              bersihkanTeks(body?.tingkat_kemitraan || 'tenant_klien', 40),
              bersihkanTeks(body?.status_kerjasama || 'aktif', 20),
              bersihkanTeks(body?.kota_negara || 'Indonesia', 120),
              bersihkanTeks(body?.email_perusahaan, 160) || null,
              bersihkanTeks(body?.nama_pic, 120) || null,
              bersihkanTeks(body?.whatsapp_pic, 40) || null,
              bersihkanTeks(body?.kontak_ringkas || body?.whatsapp_pic || body?.email_perusahaan, 200),
              bersihkanTeks(body?.catatan_umum, 2000),
              pelaku.nama_lengkap,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'mitra_perusahaan', idBaru, {
            nama_mitra: nama,
            kode_mitra: kodeRaw || null,
          });
          return responsJson(
            201,
            {
              ok: true,
              data: {
                id: idBaru,
                mitra_id: idBaru,
                kode_mitra: kodeRaw || null,
                nama_mitra: nama,
                folder_id_management: folderMgmt,
                folder_id_sales: folderSales,
                status_kerjasama: bersihkanTeks(body?.status_kerjasama || 'aktif', 20),
              },
            },
            request,
            env,
          );
        }
        if (idTarget && (metode === 'PUT' || metode === 'PATCH')) {
          const body = await bacaJsonAman(request);
          const lama = await env.D1.prepare(
            `SELECT * FROM mitra WHERE id = ? AND jenis_mitra = 'perusahaan_klien' LIMIT 1`,
          )
            .bind(idTarget)
            .first();
          if (!lama) {
            return responsJson(404, { ok: false, pesan: 'Mitra perusahaan tidak ditemukan.' }, request, env);
          }
          const nama = body?.nama_mitra ? bersihkanTeks(body.nama_mitra, 160) : lama.nama_mitra;
          const kodeRaw =
            body?.kode_mitra !== undefined
              ? bersihkanTeks(body.kode_mitra, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || null
              : lama.kode_mitra;
          const folderMgmt =
            body?.folder_id_management !== undefined
              ? normalisasiFolderIdGoogle(body.folder_id_management)
              : lama.folder_id_management;
          const folderSales =
            body?.folder_id_sales !== undefined
              ? normalisasiFolderIdGoogle(body.folder_id_sales)
              : lama.folder_id_sales;
          const status = body?.status_kerjasama
            ? bersihkanTeks(body.status_kerjasama, 20)
            : lama.status_kerjasama;
          const kota = body?.kota_negara ? bersihkanTeks(body.kota_negara, 120) : lama.kota_negara;
          const email = body?.email_perusahaan !== undefined ? bersihkanTeks(body.email_perusahaan, 160) || null : lama.email_perusahaan;
          const pic = body?.nama_pic !== undefined ? bersihkanTeks(body.nama_pic, 120) || null : lama.nama_pic;
          const wa = body?.whatsapp_pic !== undefined ? bersihkanTeks(body.whatsapp_pic, 40) || null : lama.whatsapp_pic;
          const catatan = body?.catatan_umum !== undefined ? bersihkanTeks(body.catatan_umum, 2000) : lama.catatan_umum;
          await env.D1.prepare(
            `UPDATE mitra
                SET kode_mitra = ?, nama_mitra = ?, folder_id_management = ?, folder_id_sales = ?,
                    status_kerjasama = ?, kota_negara = ?, email_perusahaan = ?, nama_pic = ?,
                    whatsapp_pic = ?, catatan_umum = ?, diperbarui_pada = ?
              WHERE id = ? AND jenis_mitra = 'perusahaan_klien'`,
          )
            .bind(kodeRaw, nama, folderMgmt, folderSales, status, kota, email, pic, wa, catatan, sekarangIso(), idTarget)
            .run();
          await catatLogAudit(env, pelaku, 'ubah', 'mitra_perusahaan', idTarget, {
            nama_mitra: nama,
            folder_id_management_diisi: Boolean(folderMgmt),
            folder_id_sales_diisi: Boolean(folderSales),
          });
          return responsJson(
            200,
            { ok: true, id: idTarget, folder_id_management: folderMgmt, folder_id_sales: folderSales },
            request,
            env,
          );
        }
        if (idTarget && metode === 'DELETE') {
          if (idTarget === DEFAULT_MITRA_ID) {
            return responsJson(
              400,
              { ok: false, pesan: 'Tenant induk mitra-gmg tidak dapat dihapus.' },
              request,
              env,
            );
          }
          const adaUser = await env.D1.prepare(
            `SELECT COUNT(*) AS c FROM pengguna WHERE mitra_id = ?`,
          )
            .bind(idTarget)
            .first();
          if (Number(adaUser?.c ?? 0) > 0) {
            return responsJson(
              409,
              { ok: false, pesan: 'Tidak dapat menghapus mitra yang masih memiliki akun pengguna aktif.' },
              request,
              env,
            );
          }
          await env.D1.prepare(
            `DELETE FROM mitra WHERE id = ? AND jenis_mitra = 'perusahaan_klien'`,
          )
            .bind(idTarget)
            .run();
          await catatLogAudit(env, pelaku, 'hapus', 'mitra_perusahaan', idTarget);
          return responsJson(200, { ok: true, id: idTarget }, request, env);
        }
      }

      // 14. Database Mitra / Prinsipal (/api/mitra) — terisolasi per mitra_id pelaku
      if (segmen[0] === 'api' && segmen[1] === 'mitra') {
        const idTarget = segmen[2];
        const tenantId = ambilMitraIdPelaku(pelaku);
        if (!idTarget && metode === 'GET') {
          const err = tolakJikaTidakBerizin('baca:mitra');
          if (err) return err;
          const sejakIso = bersihkanParameterSejak(url.searchParams.get('sejak'));
          const infoVersi = await ambilInfoVersiModul(env, 'mitra');
          if (!sejakIso && infoVersi && cocokEtag(request, infoVersi.etag)) {
            return responsNotModified(request, env, infoVersi.etag, {
              'X-GMG-Sync-Version': String(infoVersi.versi),
            });
          }
          const { results: mitra } = sejakIso
            ? await env.D1.prepare(`SELECT * FROM mitra WHERE mitra_id = ? AND jenis_mitra = 'prinsipal' AND diperbarui_pada > ? ORDER BY diperbarui_pada DESC`).bind(tenantId, sejakIso).all()
            : await env.D1.prepare(`SELECT * FROM mitra WHERE mitra_id = ? AND jenis_mitra = 'prinsipal' ORDER BY diperbarui_pada DESC`).bind(tenantId).all();
          const kosongDelta = sejakIso && (mitra || []).length === 0;
          const { results: produk } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM produk_mitra WHERE mitra_id = ? ORDER BY diperbarui_pada DESC`).bind(tenantId).all();
          const { results: riwayat } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM riwayat_mitra WHERE mitra_id = ? ORDER BY dibuat_pada DESC`).bind(tenantId).all();
          const { results: dok } = kosongDelta
            ? { results: [] }
            : await env.D1.prepare(`SELECT * FROM dokumen_terkirim_mitra WHERE mitra_id = ? ORDER BY tanggal_kirim DESC`).bind(tenantId).all();
          const petaP = new Map();
          const petaR = new Map();
          const petaD = new Map();
          for (const p of produk || []) {
            if (!petaP.has(p.id_mitra)) petaP.set(p.id_mitra, []);
            petaP.get(p.id_mitra).push(p);
          }
          for (const r of riwayat || []) {
            if (!petaR.has(r.id_mitra)) petaR.set(r.id_mitra, []);
            petaR.get(r.id_mitra).push(r);
          }
          for (const d of dok || []) {
            if (!petaD.has(d.id_mitra)) petaD.set(d.id_mitra, []);
            petaD.get(d.id_mitra).push(d);
          }
          return await responsKoleksiOptimal(
            request,
            env,
            'mitra',
            (mitra || []).map((m) => ({
              ...m,
              produk_mitra: petaP.get(m.id) || [],
              riwayat_mitra: petaR.get(m.id) || [],
              dokumen_terkirim_mitra: petaD.get(m.id) || [],
            })),
            sejakIso,
            infoVersi,
          );
        }
        if (!idTarget && metode === 'POST') {
          const err = tolakJikaTidakBerizin('tulis:mitra');
          if (err) return err;
          const body = await bacaJsonAman(request);
          const nama = bersihkanTeks(body?.nama_mitra, 160);
          if (!nama) return responsJson(400, { ok: false, pesan: 'nama_mitra wajib diisi.' }, request, env);
          const idBaru = buatId('mtr');
          const waktu = sekarangIso();
          await env.D1.prepare(
            `INSERT INTO mitra (id, mitra_id, jenis_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
             VALUES (?, ?, 'prinsipal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              idBaru,
              tenantId,
              nama,
              bersihkanTeks(body?.kategori_utama || 'IT & Infrastruktur', 100),
              bersihkanTeks(body?.tingkat_kemitraan || 'supplier_langsung', 40),
              bersihkanTeks(body?.status_kerjasama || 'lead', 20),
              bersihkanTeks(body?.kota_negara || '-', 120),
              bersihkanTeks(body?.kontak_ringkas, 200),
              bersihkanTeks(body?.catatan_umum, 2000),
              pelaku.nama_lengkap,
              waktu,
              waktu,
            )
            .run();
          await catatLogAudit(env, pelaku, 'tambah', 'mitra', idBaru, { nama_mitra: nama, mitra_id: tenantId });
          return responsMutasiOptimal(201, 'mitra', idBaru, request, env, waktu);
        }
        if (idTarget && metode === 'DELETE') {
          const err = tolakJikaTidakBerizin('tulis:mitra');
          if (err) return err;
          await env.D1.prepare(`DELETE FROM mitra WHERE id = ? AND mitra_id = ? AND jenis_mitra = 'prinsipal'`).bind(idTarget, tenantId).run();
          await catatLogAudit(env, pelaku, 'hapus', 'mitra', idTarget, { mitra_id: tenantId });
          return responsMutasiOptimal(200, 'mitra', idTarget, request, env);
        }
      }

      return responsJson(
        404,
        { ok: false, pesan: 'Endpoint tidak ditemukan.' },
        request,
        env,
      );
    } catch (err) {
      const info = klasifikasiErrorD1(err);
      let pathAman = '';
      try {
        pathAman = new URL(request.url).pathname;
      } catch {
        pathAman = '';
      }
      console.error(
        '[GMG-WORKER-ERROR]',
        request.method,
        pathAman,
        info.kode,
        String(err?.message || err || '').slice(0, 240),
      );
      return responsJson(
        info.status,
        { ok: false, kode: info.kode, pesan: info.pesan },
        request,
        env,
      );
    }
  },
};
