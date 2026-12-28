-- ============================================================================
-- SEED DATA: sales-presensi
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/sales-presensi.json
-- ============================================================================

PRAGMA foreign_keys = ON;
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: sales_presensi (2 baris sample selaras dengan rute hari ini)
INSERT OR IGNORE INTO sales_presensi (
  id, mitra_id, user_id, user_nama, user_email, tipe, tanggal, timestamp_iso,
  latitude, longitude, accuracy_meters, alamat_ringkas, status_kerja,
  foto_url, foto_file_id, foto_file_name, catatan, created_at_iso
) VALUES
(
  'pres-sample-001', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', 'sales@geosales.my.id',
  'masuk', '2026-12-25', '2026-12-25T01:15:00.000Z',
  -6.29214, 106.80912, 15, 'Cilandak Barat, Jakarta Selatan', 'kunjungan',
  '/gambar/logo/sales-red.webp', 'sample-pres-001', 'sample-absen-masuk.png',
  'Berangkat kunjungan klien PT Nusantara Logistik Terpadu.', '2026-12-25T01:15:00.000Z'
),
(
  'pres-sample-002', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', 'sales@geosales.my.id',
  'pulang', '2026-12-25', '2026-12-25T06:35:00.000Z',
  -6.29945, 107.15632, 16, 'Jababeka, Cikarang Utara, Kab. Bekasi', 'kunjungan',
  '/gambar/logo/sales-red.webp', 'sample-pres-002', 'sample-absen-pulang.png',
  'Selesai rangkaian kunjungan Jakarta Selatan, Bekasi Selatan, dan Cikarang.', '2026-12-25T06:35:00.000Z'
);
