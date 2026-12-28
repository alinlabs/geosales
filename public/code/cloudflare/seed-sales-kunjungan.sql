-- ============================================================================
-- SEED DATA: sales-kunjungan
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/sales-kunjungan.json
-- ============================================================================

PRAGMA foreign_keys = ON;
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: sales_kunjungan (3 baris sample searah rute Cilandak -> Bekasi Selatan -> Cikarang Utara)
INSERT OR IGNORE INTO sales_kunjungan (
  id, mitra_id, user_id, user_nama, klien_id, klien_nama, alamat, latitude, longitude,
  urutan, status, jadwal_tanggal, jam_rencana, check_in_at_iso, check_in_latitude,
  check_in_longitude, check_out_at_iso, hasil_kunjungan, foto_url, foto_file_id,
  created_at_iso, updated_at_iso
) VALUES
(
  'visit-sample-001', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)',
  'geo-seed-kantor-gmg', 'PT Nusantara Logistik Terpadu (Gudang Pusat)',
  'Jl. TB Simatupang No. 18, Blok B, Cilandak Barat, Kota Jakarta Selatan',
  -6.29214, 106.80912, 1, 'selesai', '2026-12-25', '08:30',
  '2026-12-25T01:30:00.000Z', -6.2922, 106.80915, '2026-12-25T02:15:00.000Z',
  'Follow-up ekspansi sewa MFP lantai 2. PIC menyetujui pengiriman penawaran resmi minggu ini.',
  NULL, NULL, '2026-12-24T12:00:00.000Z', '2026-12-25T02:15:00.000Z'
),
(
  'visit-sample-002', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)',
  'geo-seed-pelita-bekasi', 'Yayasan Pendidikan Pelita Bangsa',
  'Jl. Ahmad Yani Kav. Pendidikan No. 7, Marga Jaya, Bekasi Selatan, Kota Bekasi',
  -6.24512, 106.99341, 2, 'selesai', '2026-12-25', '10:30',
  '2026-12-25T03:30:00.000Z', -6.24514, 106.9934, '2026-12-25T04:15:00.000Z',
  'Presentasi 6 unit IFP 75 inci & signage gerbang utama bersama tim sarana prasarana.',
  NULL, NULL, '2026-12-24T12:05:00.000Z', '2026-12-25T04:15:00.000Z'
),
(
  'visit-sample-003', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)',
  'geo-seed-surya-cikarang', 'PT Surya Karya Manufaktur (Plant 1)',
  'Jl. Jababeka Raya Blok K No. 12, Pasirgombong, Cikarang Utara, Kab. Bekasi',
  -6.29945, 107.15632, 3, 'check_in', '2026-12-25', '12:45',
  '2026-12-25T05:48:00.000Z', -6.29944, 107.1563, NULL,
  'Sedang survei lokasi rack server & 16 titik CCTV IP bersama manajer GA.',
  NULL, NULL, '2026-12-24T12:10:00.000Z', '2026-12-25T05:48:00.000Z'
);
