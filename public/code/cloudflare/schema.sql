-- ============================================================================
-- SKEMA UTAMA DATABASE SQL MULTI-TENANT (Cloudflare D1 / SQLite)
-- PT Galaksi Mitra Gemilang (GMG) — Ekosistem Portal Manajemen & Sales
-- Seluruh nama tabel dan kolom menggunakan Bahasa Indonesia (snake_case).
-- Seluruh tabel operasional memiliki kolom mitra_id untuk isolasi data antar
-- perusahaan klien (tenant) dalam 1 database D1 yang sama.
-- Tidak ada file migrasi terpisah: file ini adalah sumber kebenaran tunggal.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ----------------------------------------------------------------------------
-- 1. MITRA (PERUSAHAAN KLIEN / TENANT & PRINSIPAL / VENDOR)
--    - jenis_mitra = 'perusahaan_klien' : perusahaan tenant pengguna platform
--      (memiliki folder_id_management & folder_id_sales untuk Google Drive)
--    - jenis_mitra = 'prinsipal'        : supplier/OEM milik suatu tenant
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mitra (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  jenis_mitra TEXT NOT NULL DEFAULT 'prinsipal' CHECK (
    jenis_mitra IN ('perusahaan_klien', 'prinsipal')
  ),
  kode_mitra TEXT,
  folder_id_management TEXT,
  folder_id_sales TEXT,
  nama_mitra TEXT NOT NULL,
  kategori_utama TEXT NOT NULL,
  tingkat_kemitraan TEXT NOT NULL CHECK (
    tingkat_kemitraan IN (
      'perusahaan_induk',
      'tenant_klien',
      'distributor_resmi',
      'authorized_partner',
      'oem_factory',
      'supplier_langsung'
    )
  ),
  status_kerjasama TEXT NOT NULL DEFAULT 'lead' CHECK (
    status_kerjasama IN ('lead', 'aktif', 'prioritas')
  ),
  kota_negara TEXT NOT NULL,
  provinsi_id TEXT,
  provinsi TEXT,
  kota_kab_id TEXT,
  kota_kab TEXT,
  kecamatan_id TEXT,
  kecamatan TEXT,
  desa_kelurahan_id TEXT,
  desa_kelurahan TEXT,
  detail_jalan TEXT,
  rt TEXT,
  rw TEXT,
  kode_pos TEXT,
  garis_lintang REAL,
  garis_bujur REAL,
  situs_web TEXT,
  telepon_perusahaan TEXT,
  whatsapp_perusahaan TEXT,
  email_perusahaan TEXT,
  nama_pic TEXT,
  jabatan_pic TEXT,
  whatsapp_pic TEXT,
  email_pic TEXT,
  kontak_ringkas TEXT NOT NULL DEFAULT '',
  catatan_umum TEXT NOT NULL DEFAULT '',
  dibuat_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS indeks_mitra_tenant_jenis
  ON mitra (mitra_id, jenis_mitra, status_kerjasama);

CREATE INDEX IF NOT EXISTS indeks_mitra_status_tingkat
  ON mitra (status_kerjasama, tingkat_kemitraan);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mitra_kode_unique
  ON mitra (LOWER(kode_mitra))
  WHERE kode_mitra IS NOT NULL AND kode_mitra != '';

CREATE TABLE IF NOT EXISTS produk_mitra (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_mitra TEXT NOT NULL,
  nama_produk TEXT NOT NULL,
  kode_sku TEXT NOT NULL,
  spesialisasi TEXT CHECK (
    spesialisasi IS NULL OR spesialisasi IN (
      'dms', 'sms', 'hris', 'it_produk', 'cetakan', 'printing_toner'
    )
  ),
  kategori_produk TEXT NOT NULL,
  satuan TEXT NOT NULL,
  minimal_order INTEGER NOT NULL DEFAULT 1 CHECK (minimal_order >= 1),
  harga_mitra_rp INTEGER NOT NULL DEFAULT 0 CHECK (harga_mitra_rp >= 0),
  harga_jual_rp INTEGER NOT NULL DEFAULT 0 CHECK (harga_jual_rp >= 0),
  garansi_sla TEXT NOT NULL DEFAULT '',
  spesifikasi TEXT NOT NULL DEFAULT '',
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  diperbarui_oleh_nama TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_mitra) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_produk_mitra_induk
  ON produk_mitra (mitra_id, id_mitra, aktif);

CREATE TABLE IF NOT EXISTS riwayat_mitra (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_mitra TEXT NOT NULL,
  kategori TEXT NOT NULL CHECK (
    kategori IN (
      'pendaftaran',
      'status_kemitraan',
      'produk_baru',
      'pembaruan_harga',
      'negosiasi',
      'pembelian_po'
    )
  ),
  tanggal TEXT,
  judul TEXT NOT NULL,
  detail TEXT NOT NULL,
  respon TEXT,
  id_produk TEXT,
  nama_produk TEXT,
  harga_lama_rp INTEGER,
  harga_baru_rp INTEGER,
  status_lama TEXT CHECK (status_lama IS NULL OR status_lama IN ('lead', 'aktif', 'prioritas')),
  status_baru TEXT CHECK (status_baru IS NULL OR status_baru IN ('lead', 'aktif', 'prioritas')),
  oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_mitra) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_produk) REFERENCES produk_mitra(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS indeks_riwayat_mitra_induk
  ON riwayat_mitra (mitra_id, id_mitra, dibuat_pada DESC);

CREATE TABLE IF NOT EXISTS dokumen_terkirim_mitra (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_mitra TEXT NOT NULL,
  nama_berkas TEXT NOT NULL,
  kategori_dokumen TEXT NOT NULL CHECK (
    kategori_dokumen IN (
      'Penawaran',
      'MOU / Kontrak',
      'Purchase Order',
      'Invoice / Tagihan',
      'Katalog / Brosur',
      'Lainnya'
    )
  ),
  tanggal_kirim TEXT NOT NULL,
  catatan TEXT NOT NULL DEFAULT '',
  tautan_eksternal TEXT,
  nama_berkas_lampiran TEXT,
  tipe_mime TEXT,
  ukuran_byte INTEGER,
  dikirim_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_mitra) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_dokumen_terkirim_mitra_tenant
  ON dokumen_terkirim_mitra (mitra_id, id_mitra, tanggal_kirim DESC);

-- ----------------------------------------------------------------------------
-- 2. PENGGUNA ADMIN & LOGIN (TERIKAT KE MITRA / TENANT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pengguna (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  email TEXT NOT NULL UNIQUE,
  username TEXT,
  nama_lengkap TEXT NOT NULL,
  kata_sandi_hash TEXT NOT NULL,
  peran TEXT NOT NULL CHECK (peran IN ('sales', 'viewer', 'editor', 'admin', 'super_admin')),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS indeks_pengguna_peran_aktif
  ON pengguna (mitra_id, peran, aktif);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pengguna_username_unique
  ON pengguna (LOWER(username))
  WHERE username IS NOT NULL AND username != '';

-- ----------------------------------------------------------------------------
-- 3. SESI LOGIN PENGGUNA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sesi_pengguna (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_pengguna TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  kedaluwarsa_pada TEXT NOT NULL,
  dicabut_pada TEXT,
  petunjuk_ip TEXT,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_pengguna) REFERENCES pengguna(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_sesi_pengguna_aktif
  ON sesi_pengguna (mitra_id, id_pengguna, kedaluwarsa_pada);

-- ----------------------------------------------------------------------------
-- 4. LOG AUDIT AKTIVITAS ADMIN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS log_audit (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_pelaku TEXT,
  email_pelaku TEXT,
  peran_pelaku TEXT,
  aksi TEXT NOT NULL,
  jenis_sumber_daya TEXT NOT NULL,
  id_sumber_daya TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_pelaku) REFERENCES pengguna(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS indeks_log_audit_waktu
  ON log_audit (mitra_id, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS indeks_log_audit_sumber
  ON log_audit (mitra_id, jenis_sumber_daya, id_sumber_daya);

-- ----------------------------------------------------------------------------
-- 5. PENCAPAIAN (MILESTONE) & RIWAYAT PROGRES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pencapaian (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  fase TEXT NOT NULL CHECK (
    fase IN (
      'Legalitas & Pajak',
      'Operasional & Infrastruktur',
      'Komersial & 90 Hari',
      'Target Internal'
    )
  ),
  judul TEXT NOT NULL,
  deskripsi TEXT NOT NULL DEFAULT '',
  penanggung_jawab TEXT NOT NULL,
  target_waktu TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'belum' CHECK (status IN ('belum', 'proses', 'tercapai')),
  progres_persen INTEGER NOT NULL DEFAULT 0 CHECK (progres_persen BETWEEN 0 AND 100),
  bukti_pencapaian TEXT NOT NULL DEFAULT '',
  kustom INTEGER NOT NULL DEFAULT 0 CHECK (kustom IN (0, 1)),
  pernah_diperbarui INTEGER NOT NULL DEFAULT 0 CHECK (pernah_diperbarui IN (0, 1)),
  diperbarui_oleh_nama TEXT,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_pencapaian_status_fase
  ON pencapaian (mitra_id, status, fase, target_waktu);

CREATE TABLE IF NOT EXISTS riwayat_pencapaian (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_pencapaian TEXT NOT NULL,
  progres_persen INTEGER NOT NULL CHECK (progres_persen BETWEEN 0 AND 100),
  progres_sebelumnya INTEGER CHECK (progres_sebelumnya IS NULL OR (progres_sebelumnya BETWEEN 0 AND 100)),
  status TEXT NOT NULL CHECK (status IN ('belum', 'proses', 'tercapai')),
  status_sebelumnya TEXT CHECK (status_sebelumnya IS NULL OR status_sebelumnya IN ('belum', 'proses', 'tercapai')),
  catatan_pencapaian TEXT NOT NULL DEFAULT '',
  oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_pencapaian) REFERENCES pencapaian(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_riwayat_pencapaian_induk
  ON riwayat_pencapaian (mitra_id, id_pencapaian, dibuat_pada DESC);

-- ----------------------------------------------------------------------------
-- 6. KEUANGAN UMUM (RENCANA, PENGELUARAN, PEMASUKAN) + BUKTI IMAGEKIT.IO
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS keuangan (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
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
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_rencana) REFERENCES keuangan(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS indeks_keuangan_jenis_tanggal
  ON keuangan (mitra_id, jenis, tanggal DESC);
CREATE INDEX IF NOT EXISTS indeks_keuangan_rencana
  ON keuangan (mitra_id, id_rencana);

-- ----------------------------------------------------------------------------
-- 7. RENCANA ANGGARAN 3 BULAN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rencana_anggaran (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  pos_anggaran TEXT NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe IN ('biaya', 'target_omzet')),
  keterangan TEXT NOT NULL DEFAULT '',
  anggaran_rp INTEGER NOT NULL DEFAULT 0 CHECK (anggaran_rp >= 0),
  bulan_1_rp INTEGER NOT NULL DEFAULT 0 CHECK (bulan_1_rp >= 0),
  bulan_2_rp INTEGER NOT NULL DEFAULT 0 CHECK (bulan_2_rp >= 0),
  bulan_3_rp INTEGER NOT NULL DEFAULT 0 CHECK (bulan_3_rp >= 0),
  kustom INTEGER NOT NULL DEFAULT 0 CHECK (kustom IN (0, 1)),
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_rencana_anggaran_tipe
  ON rencana_anggaran (mitra_id, tipe);

-- ----------------------------------------------------------------------------
-- 8. CATATAN UMUM TIM & LAMPIRAN GAMBAR (SIAP IMAGEKIT.IO REALTIME)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS catatan (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  judul TEXT NOT NULL,
  kategori TEXT NOT NULL CHECK (length(trim(kategori)) > 0),
  isi TEXT NOT NULL,
  disematkan INTEGER NOT NULL DEFAULT 0 CHECK (disematkan IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'terbuka' CHECK (status IN ('terbuka', 'selesai', 'arsip')),
  id_penulis TEXT,
  nama_penulis TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_penulis) REFERENCES pengguna(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS indeks_catatan_status_waktu
  ON catatan (mitra_id, disematkan DESC, diperbarui_pada DESC);

CREATE TABLE IF NOT EXISTS lampiran_gambar_catatan (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_catatan TEXT NOT NULL,
  nama_berkas TEXT NOT NULL,
  tipe_mime TEXT NOT NULL,
  ukuran_byte INTEGER NOT NULL CHECK (ukuran_byte >= 0),
  url_imagekit TEXT,
  id_berkas_imagekit TEXT,
  id_media_lokal TEXT,
  diunggah_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_catatan) REFERENCES catatan(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_lampiran_gambar_catatan_induk
  ON lampiran_gambar_catatan (mitra_id, id_catatan, diunggah_pada ASC);

-- ----------------------------------------------------------------------------
-- 9. DOKUMEN G-DRIVE (FILE, GOOGLE DOCS & GOOGLE SHEETS CRUD)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dokumen_gdrive (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  judul TEXT NOT NULL,
  kategori_rak TEXT NOT NULL CHECK (length(trim(kategori_rak)) > 0),
  nomor_dokumen TEXT NOT NULL DEFAULT '-',
  tanggal_dokumen TEXT NOT NULL,
  divisi TEXT NOT NULL DEFAULT 'korporat' CHECK (divisi IN ('korporat', 'gmg_technology', 'ruangkarya')),
  ringkasan TEXT NOT NULL DEFAULT '',
  tipe_dokumen TEXT NOT NULL DEFAULT 'file' CHECK (tipe_dokumen IN ('file', 'docs', 'sheets')),
  nama_berkas TEXT,
  ukuran_byte INTEGER,
  tipe_mime TEXT,
  url_berkas TEXT,
  id_berkas_google TEXT,
  url_sematan_google TEXT,
  konten_docs TEXT,
  konten_sheet_json TEXT,
  sumber TEXT NOT NULL DEFAULT 'google_apps_script' CHECK (sumber IN ('lokal', 'google_apps_script')),
  status_arsip TEXT NOT NULL DEFAULT 'aktif' CHECK (status_arsip IN ('aktif', 'verifikasi', 'arsip')),
  diarsipkan_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_dokumen_gdrive_rak_tipe
  ON dokumen_gdrive (mitra_id, kategori_rak, tipe_dokumen, diperbarui_pada DESC);
CREATE INDEX IF NOT EXISTS indeks_dokumen_gdrive_id_google
  ON dokumen_gdrive (mitra_id, id_berkas_google);

-- ----------------------------------------------------------------------------
-- 10. DAFTAR PERIKSA LEGALITAS, PAJAK & PERBANKAN PT
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daftar_periksa_legalitas (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  komponen TEXT NOT NULL,
  target_tindakan TEXT NOT NULL,
  penanggung_jawab TEXT NOT NULL,
  tenggat_waktu TEXT NOT NULL,
  kondisi_awal TEXT NOT NULL,
  kondisi_saat_ini TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'belum' CHECK (status IN ('belum', 'proses', 'selesai')),
  catatan TEXT NOT NULL DEFAULT '',
  diperbarui_oleh_email TEXT,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_legalitas_mitra_status
  ON daftar_periksa_legalitas (mitra_id, status);

-- ----------------------------------------------------------------------------
-- 11. DATABASE KLIEN (LOKASI, KONTAK, RIWAYAT & DOKUMEN TERKIRIM)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS klien (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  nama_lokasi TEXT NOT NULL,
  kategori TEXT NOT NULL CHECK (
    kategori IN (
      'lead',
      'prospek',
      'qualified',
      'klien',
      'dormant',
      'calon_pelanggan',
      'pelanggan',
      'mitra_strategis'
    )
  ),
  industri TEXT NOT NULL,
  kota_provinsi TEXT NOT NULL,
  alamat_singkat TEXT NOT NULL DEFAULT '',
  provinsi_id TEXT,
  provinsi TEXT,
  kota_kab_id TEXT,
  kota_kab TEXT,
  kecamatan_id TEXT,
  kecamatan TEXT,
  desa_kelurahan_id TEXT,
  desa_kelurahan TEXT,
  detail_jalan TEXT,
  rt TEXT,
  rw TEXT,
  kode_pos TEXT,
  kontak_pic_ringkas TEXT NOT NULL DEFAULT '',
  situs_web TEXT,
  telepon_perusahaan TEXT,
  whatsapp_perusahaan TEXT,
  email_perusahaan TEXT,
  nama_pic TEXT,
  jabatan_pic TEXT,
  whatsapp_pic TEXT,
  email_pic TEXT,
  divisi_minat TEXT NOT NULL DEFAULT 'gmg_technology' CHECK (divisi_minat IN ('gmg_technology', 'ruangkarya')),
  status_pipeline TEXT NOT NULL DEFAULT 'prospek_baru' CHECK (
    status_pipeline IN (
      'prospek_baru',
      'presentasi_penawaran',
      'negosiasi',
      'aktif_kerjasama',
      'mitra_siap'
    )
  ),
  estimasi_nilai_juta_rp INTEGER NOT NULL DEFAULT 0 CHECK (estimasi_nilai_juta_rp >= 0),
  garis_lintang REAL,
  garis_bujur REAL,
  catatan_lapangan TEXT NOT NULL DEFAULT '',
  dibuat_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_klien_kategori_kota
  ON klien (mitra_id, kategori, kota_provinsi);

CREATE TABLE IF NOT EXISTS riwayat_klien (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_klien TEXT NOT NULL,
  judul TEXT NOT NULL,
  detail TEXT NOT NULL,
  kategori TEXT NOT NULL DEFAULT 'Catatan Aktivitas',
  tanggal TEXT,
  respon TEXT,
  oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_klien) REFERENCES klien(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_riwayat_klien_induk
  ON riwayat_klien (mitra_id, id_klien, dibuat_pada DESC);

CREATE TABLE IF NOT EXISTS dokumen_terkirim_klien (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_klien TEXT NOT NULL,
  nama_berkas TEXT NOT NULL,
  kategori_dokumen TEXT NOT NULL CHECK (
    kategori_dokumen IN (
      'Penawaran',
      'MOU / Kontrak',
      'Purchase Order',
      'Invoice / Tagihan',
      'Katalog / Brosur',
      'Lainnya'
    )
  ),
  tanggal_kirim TEXT NOT NULL,
  catatan TEXT NOT NULL DEFAULT '',
  tautan_eksternal TEXT,
  nama_berkas_lampiran TEXT,
  tipe_mime TEXT,
  ukuran_byte INTEGER,
  dikirim_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_klien) REFERENCES klien(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_dokumen_terkirim_klien_tenant
  ON dokumen_terkirim_klien (mitra_id, id_klien, tanggal_kirim DESC);

-- ----------------------------------------------------------------------------
-- 12. DATABASE LAYANAN PELANGGAN (MATRIKS 6 LINI SOLUSI PER PERUSAHAAN)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pelanggan_solusi (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  nama_pelanggan TEXT NOT NULL,
  industri_perusahaan TEXT NOT NULL,
  kontak TEXT NOT NULL DEFAULT '',
  nama_pic TEXT NOT NULL DEFAULT '',
  jabatan_pic TEXT NOT NULL DEFAULT '',
  catatan_umum TEXT NOT NULL DEFAULT '',
  dibuat_oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_pelanggan_solusi_mitra
  ON pelanggan_solusi (mitra_id, diperbarui_pada DESC);

CREATE TABLE IF NOT EXISTS layanan_pelanggan (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_pelanggan TEXT NOT NULL,
  kunci_layanan TEXT NOT NULL CHECK (
    kunci_layanan IN ('crm', 'hris', 'finance', 'it_produk', 'cetakan', 'printing_mesin')
  ),
  status TEXT NOT NULL DEFAULT 'belum' CHECK (
    status IN ('belum', 'ditawarkan', 'proses', 'disetujui', 'ditolak')
  ),
  detail_progres TEXT NOT NULL DEFAULT '',
  estimasi_nilai_rp INTEGER,
  kompetitor_nama_produk TEXT,
  kompetitor_penyedia TEXT,
  kompetitor_lama_kontrak TEXT,
  kompetitor_estimasi_harga_rp INTEGER,
  diperbarui_oleh_nama TEXT,
  diperbarui_pada TEXT NOT NULL,
  UNIQUE (id_pelanggan, kunci_layanan),
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_pelanggan) REFERENCES pelanggan_solusi(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_layanan_pelanggan_mitra
  ON layanan_pelanggan (mitra_id, id_pelanggan);

CREATE TABLE IF NOT EXISTS riwayat_layanan_pelanggan (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  id_layanan_pelanggan TEXT NOT NULL,
  kegiatan TEXT CHECK (
    kegiatan IS NULL OR kegiatan IN (
      'penawaran', 'meeting', 'demo', 'follow_up', 'kunjungan', 'negosiasi', 'lainnya'
    )
  ),
  status TEXT NOT NULL CHECK (
    status IN ('belum', 'ditawarkan', 'proses', 'disetujui', 'ditolak')
  ),
  status_sebelumnya TEXT CHECK (
    status_sebelumnya IS NULL OR status_sebelumnya IN ('belum', 'ditawarkan', 'proses', 'disetujui', 'ditolak')
  ),
  detail TEXT NOT NULL,
  tanggal_penawaran TEXT,
  respon TEXT,
  estimasi_nilai_rp INTEGER,
  estimasi_nilai_sebelumnya_rp INTEGER,
  oleh_nama TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE,
  FOREIGN KEY (id_layanan_pelanggan) REFERENCES layanan_pelanggan(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indeks_riwayat_layanan_induk
  ON riwayat_layanan_pelanggan (mitra_id, id_layanan_pelanggan, dibuat_pada DESC);

-- ----------------------------------------------------------------------------
-- 13. MODUL SALES (PRESENSI & KUNJUNGAN LAPANGAN)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sales_presensi (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  user_id TEXT NOT NULL,
  user_nama TEXT NOT NULL,
  user_email TEXT NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe IN ('masuk', 'pulang')),
  tanggal TEXT NOT NULL,
  timestamp_iso TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_meters REAL,
  alamat_ringkas TEXT NOT NULL DEFAULT '',
  status_kerja TEXT NOT NULL CHECK (status_kerja IN ('kunjungan', 'wfo', 'wfh', 'izin')),
  foto_url TEXT NOT NULL,
  foto_file_id TEXT,
  foto_file_name TEXT,
  catatan TEXT NOT NULL DEFAULT '',
  created_at_iso TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sales_presensi_tanggal
  ON sales_presensi (mitra_id, tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_sales_presensi_user
  ON sales_presensi (mitra_id, user_id, tanggal DESC);

CREATE TABLE IF NOT EXISTS sales_kunjungan (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  user_id TEXT NOT NULL,
  user_nama TEXT NOT NULL,
  klien_id TEXT,
  klien_nama TEXT NOT NULL,
  alamat TEXT NOT NULL DEFAULT '',
  latitude REAL,
  longitude REAL,
  urutan INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('direncanakan', 'check_in', 'selesai', 'batal')),
  jadwal_tanggal TEXT NOT NULL,
  jam_rencana TEXT NOT NULL DEFAULT '09:00',
  check_in_at_iso TEXT,
  check_in_latitude REAL,
  check_in_longitude REAL,
  check_out_at_iso TEXT,
  hasil_kunjungan TEXT NOT NULL DEFAULT '',
  foto_url TEXT,
  foto_file_id TEXT,
  created_at_iso TEXT NOT NULL,
  updated_at_iso TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sales_kunjungan_jadwal
  ON sales_kunjungan (mitra_id, jadwal_tanggal DESC, urutan ASC);
CREATE INDEX IF NOT EXISTS idx_sales_kunjungan_user
  ON sales_kunjungan (mitra_id, user_id, jadwal_tanggal DESC);

CREATE TABLE IF NOT EXISTS sales_gps_trail (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  user_id TEXT NOT NULL,
  user_nama TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  timestamp_iso TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_meters REAL,
  source TEXT NOT NULL DEFAULT 'session' CHECK (source IN ('presensi', 'kunjungan', 'session')),
  is_offline_queued INTEGER NOT NULL DEFAULT 0 CHECK (is_offline_queued IN (0, 1)),
  synced_at_iso TEXT,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sales_gps_trail_tanggal
  ON sales_gps_trail (mitra_id, tanggal DESC, timestamp_iso ASC);
CREATE INDEX IF NOT EXISTS idx_sales_gps_trail_user
  ON sales_gps_trail (mitra_id, user_id, tanggal DESC, timestamp_iso ASC);

-- ----------------------------------------------------------------------------
-- 14. MODUL KEUANGAN LANJUTAN (INVOICE & AKUN NERACA)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS keuangan_invoice (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  nomor_invoice TEXT NOT NULL,
  klien_id TEXT,
  klien_nama TEXT NOT NULL,
  klien_alamat TEXT NOT NULL DEFAULT '',
  klien_kontak TEXT NOT NULL DEFAULT '',
  divisi TEXT NOT NULL DEFAULT 'korporat',
  tanggal_terbit TEXT NOT NULL,
  jatuh_tempo TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'terkirim', 'lunas', 'jatuh_tempo', 'batal')),
  items_json TEXT NOT NULL,
  diskon_persen REAL NOT NULL DEFAULT 0,
  ppn_persen REAL NOT NULL DEFAULT 11,
  catatan TEXT NOT NULL DEFAULT '',
  syarat_pembayaran TEXT NOT NULL DEFAULT '',
  info_rekening TEXT NOT NULL DEFAULT '',
  dibayar_at_iso TEXT,
  recorded_by_nama TEXT NOT NULL,
  created_at_iso TEXT NOT NULL,
  updated_at_iso TEXT NOT NULL,
  UNIQUE (mitra_id, nomor_invoice),
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_keuangan_invoice_tanggal
  ON keuangan_invoice (mitra_id, tanggal_terbit DESC);
CREATE INDEX IF NOT EXISTS idx_keuangan_invoice_status
  ON keuangan_invoice (mitra_id, status, jatuh_tempo ASC);

CREATE TABLE IF NOT EXISTS keuangan_akun_neraca (
  id TEXT PRIMARY KEY,
  mitra_id TEXT NOT NULL DEFAULT 'mitra-gmg',
  kas_bank_awal_rp INTEGER NOT NULL DEFAULT 0,
  persediaan_rp INTEGER NOT NULL DEFAULT 0,
  piutang_lain_rp INTEGER NOT NULL DEFAULT 0,
  aset_tetap_rp INTEGER NOT NULL DEFAULT 0,
  akumulasi_penyusutan_rp INTEGER NOT NULL DEFAULT 0,
  hutang_usaha_rp INTEGER NOT NULL DEFAULT 0,
  liabilitas_jangka_panjang_rp INTEGER NOT NULL DEFAULT 0,
  modal_disetor_rp INTEGER NOT NULL DEFAULT 0,
  laba_ditahan_rp INTEGER NOT NULL DEFAULT 0,
  updated_at_iso TEXT NOT NULL,
  updated_by_nama TEXT NOT NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_keuangan_akun_neraca_mitra
  ON keuangan_akun_neraca (mitra_id);
