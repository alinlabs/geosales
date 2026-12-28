-- ============================================================================
-- SEED DATA: dokumen-gdrive
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/dokumen-gdrive.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: dokumen_gdrive (2 baris)
INSERT OR REPLACE INTO dokumen_gdrive (id, mitra_id, judul, kategori_rak, nomor_dokumen, tanggal_dokumen, divisi, ringkasan, tipe_dokumen, nama_berkas, ukuran_byte, tipe_mime, url_berkas, id_berkas_google, url_sematan_google, konten_docs, konten_sheet_json, sumber, status_arsip, diarsipkan_oleh_nama, dibuat_pada, diperbarui_pada) VALUES ('doc-seed-001', 'mitra-gmg', 'Checklist Kelengkapan Legalitas & KBLI PT GMG', 'Legalitas & Akta', 'GMG-LEG-2026-001', '2026-12-15', 'korporat', 'Daftar verifikasi Akta, SK AHU, NIB OSS RBA, NPWP Badan, dan e-Faktur PKP.', 'docs', NULL, NULL, 'application/vnd.google-apps.document', NULL, NULL, NULL, '1. Verifikasi Akta & SK AHU
2. Pemutakhiran 7 kode KBLI OSS RBA
3. Cek status NPWP di Coretax/DJP Online
4. Reaktivasi Sertifikat Elektronik e-Faktur
5. Reaktivasi Rekening Bank PT', NULL, 'lokal', 'aktif', 'Harry Manaek Gultom', '2026-12-15T09:00:00.000Z', '2026-12-15T09:00:00.000Z');
INSERT OR REPLACE INTO dokumen_gdrive (id, mitra_id, judul, kategori_rak, nomor_dokumen, tanggal_dokumen, divisi, ringkasan, tipe_dokumen, nama_berkas, ukuran_byte, tipe_mime, url_berkas, id_berkas_google, url_sematan_google, konten_docs, konten_sheet_json, sumber, status_arsip, diarsipkan_oleh_nama, dibuat_pada, diperbarui_pada) VALUES ('doc-seed-002', 'mitra-gmg', 'Rekap Estimasi Biaya Operasional Awal Q1 2027', 'Keuangan & Bank', 'GMG-FIN-2026-001', '2026-12-16', 'korporat', 'Lembar kerja perhitungan anggaran tetap dan proyeksi kas masuk Q1 2027.', 'sheets', NULL, NULL, 'application/vnd.google-apps.spreadsheet', NULL, NULL, NULL, NULL, '[["Pos Anggaran","Estimasi Rp","Keterangan"],["Biaya Legal & Pajak","15000000","Notaris, AHU, e-Faktur"],["Biaya Kantor & Digital","8000000","Domain, Cloud, VO"],["Pemasaran & Transport","7000000","Pertemuan klien & sampel"]]', 'lokal', 'aktif', 'Tim Keuangan & Administrasi', '2026-12-16T10:30:00.000Z', '2026-12-16T10:30:00.000Z');
