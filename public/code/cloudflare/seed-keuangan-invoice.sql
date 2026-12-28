-- ============================================================================
-- SEED DATA: keuangan-invoice
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/keuangan-invoice.json
-- ============================================================================

PRAGMA foreign_keys = ON;
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: keuangan_invoice (2 baris sample)
INSERT OR IGNORE INTO keuangan_invoice (
  id, mitra_id, nomor_invoice, klien_id, klien_nama, klien_alamat, klien_kontak,
  divisi, tanggal_terbit, jatuh_tempo, status, items_json, diskon_persen, ppn_persen,
  catatan, syarat_pembayaran, info_rekening, dibayar_at_iso, recorded_by_nama,
  created_at_iso, updated_at_iso
) VALUES
(
  'inv-sample-001', 'mitra-gmg', 'INV/GMG/2026/12/001', 'geo-seed-kantor-gmg',
  'PT Nusantara Logistik Terpadu (Gudang Pusat)',
  'Jl. TB Simatupang No. 18, Blok B, Cilandak Barat, Kota Jakarta Selatan, DKI Jakarta 12430',
  'Budi Santoso · 0812-8490-3310', 'gmg_technology', '2026-12-10', '2026-12-24', 'lunas',
  '[{"id":"it-1","deskripsi":"Paket Implementasi HRIS & Absensi GPS (1 Tahun)","qty":1,"satuan":"paket","hargaSatuan":45000000},{"id":"it-2","deskripsi":"Pengadaan PC All In One 24 inci","qty":5,"satuan":"unit","hargaSatuan":9500000}]',
  0, 11, 'Pembayaran tahap 1 & 2 telah diterima penuh. Bukti transfer tersimpan pada arsip keuangan.',
  'Termin 14 hari sejak invoice diterbitkan.',
  'BCA Cab. Jakarta Selatan — No. Rek. 000-000-0000 a.n. PT Galaksi Mitra Gemilang',
  '2026-12-18T08:15:00.000Z', 'Admin Preview (Dev)', '2026-12-10T02:00:00.000Z', '2026-12-18T08:15:00.000Z'
),
(
  'inv-sample-002', 'mitra-gmg', 'INV/GMG/2026/12/002', 'geo-seed-surya-cikarang',
  'PT Surya Karya Manufaktur (Plant 1)',
  'Jl. Jababeka Raya Blok K No. 12, Pasirgombong, Cikarang Utara, Kab. Bekasi 17530',
  'Hendra Gunawan · 0813-7721-5409', 'gmg_technology', '2026-12-20', '2027-01-05', 'terkirim',
  '[{"id":"it-3","deskripsi":"Survei & Instalasi CCTV IP 16 Titik","qty":1,"satuan":"paket","hargaSatuan":32000000},{"id":"it-4","deskripsi":"Rack Server 19U + Switch Managed 24-Port","qty":1,"satuan":"set","hargaSatuan":18500000}]',
  5, 11, 'Invoice telah dikirim via email ke bagian GA & Procurement. Menunggu jadwal pembayaran.',
  'Termin 14 hari kerja setelah BAST ditandatangani.',
  'BCA Cab. Jakarta Selatan — No. Rek. 000-000-0000 a.n. PT Galaksi Mitra Gemilang',
  NULL, 'Admin Preview (Dev)', '2026-12-20T03:30:00.000Z', '2026-12-20T03:30:00.000Z'
);
