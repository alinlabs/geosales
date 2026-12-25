-- ============================================================================
-- SEED DATA: pencapaian
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/pencapaian.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: pencapaian (7 baris)
INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-akta-oss', 'mitra-gmg', 'Legalitas & Pajak', 'Audit Akta, SK AHU, NIB OSS RBA & Pemutakhiran 7 KBLI', 'Pastikan Beneficial Ownership bebas blokir serta KBLI IT (46511, 46512, 62029, 43211) dan Interior/Signage (43304, 41012, 73100/18111) aktif.', 'Notaris / Direktur', '2027-01-01', 'belum', 0, '', 0, 0, NULL, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-pkp-bank', 'mitra-gmg', 'Legalitas & Pajak', 'Reaktivasi Status PKP, e-Faktur, SPT & Rekening Bank PT', 'Aktifkan kembali Sertifikat Elektronik e-Faktur, verifikasi status NPWP DJP/Coretax, dan buka/aktifkan rekening korporat resmi PT GMG.', 'Konsultan Pajak / Direktur', '2027-01-15', 'belum', 0, '', 0, 0, NULL, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-digital-portal', 'mitra-gmg', 'Operasional & Infrastruktur', 'Website Resmi PT GMG, Email Korporat & Portal Tim Internal', 'Peluncuran web profil 2 divisi, kanal email resmi (direktur@, sales@, finance@pt-gmg.com), dan portal internal operasional terpadu.', 'Tim Teknis & Manajemen', '2026-12-20', 'tercapai', 100, 'Aplikasi web publik dan portal internal tim telah aktif dan siap digunakan.', 0, 1, 'Harry Manaek Gultom', '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-sales-kit', 'mitra-gmg', 'Operasional & Infrastruktur', 'Penyusunan Dual Company Profile & Standar Dokumen Bisnis', 'Siapkan Deck Compro terpisah untuk GMG Technology & RuangKarya by GMG beserta template Quotation, PO, Invoice PKP, dan Surat Jalan.', 'Tim Komersial', '2026-12-28', 'tercapai', 100, 'Template Quotation, PO, Invoice PKP, Surat Jalan & Dual-Compro outline tersedia di portal.', 0, 1, 'Harry Manaek Gultom', '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-gtm-bulan1', 'mitra-gmg', 'Komersial & 90 Hari', 'Aktivasi 30 Kontak Jaringan Lama, Prinsipal & 5 Quotation Awal', 'Menghubungi ulang 30 kontak jaringan lama & prinsipal untuk menghasilkan minimal 10 pertemuan bisnis dan 5 pengiriman penawaran resmi.', 'Tim Sales & Direktur', '2027-01-31', 'proses', 15, 'Daftar target jaringan awal disiapkan di modul CRM.', 0, 1, 'Harry Manaek Gultom', '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-gtm-bulan2', 'mitra-gmg', 'Komersial & 90 Hari', 'Pendaftaran Vendor di 5 Perusahaan & Closing 2–3 PO Pertama', 'Lolos verifikasi rekanan korporasi swasta serta menutup 2–3 kontrak/PO perdana lintas GMG Technology dan RuangKarya by GMG.', 'Tim Sales & Manajer', '2027-02-28', 'belum', 0, '', 0, 0, NULL, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pencapaian (id, mitra_id, fase, judul, deskripsi, penanggung_jawab, target_waktu, status, progres_persen, bukti_pencapaian, kustom, pernah_diperbarui, diperbarui_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('ms-gtm-bulan3', 'mitra-gmg', 'Komersial & 90 Hari', 'Arus Kas Operasional Positif & Evaluasi Margin Proyek', 'Memastikan penerimaan kas proyek melampaui biaya tetap bulanan dan meninjau kesiapan penambahan staf admin/operasional.', 'Direktur & Keuangan', '2027-03-31', 'belum', 0, '', 0, 0, NULL, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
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
  diperbarui_pada = excluded.diperbarui_pada;


-- Tabel: riwayat_pencapaian (2 baris)
INSERT OR REPLACE INTO riwayat_pencapaian (id, mitra_id, id_pencapaian, progres_persen, progres_sebelumnya, status, status_sebelumnya, catatan_pencapaian, oleh_nama, dibuat_pada) VALUES ('rwp-seed-digital-portal-1', 'mitra-gmg', 'ms-digital-portal', 100, 60, 'tercapai', 'proses', 'Portal admin internal dan situs publik aktif digunakan untuk operasional awal.', 'Harry Manaek Gultom', '2026-12-18T10:00:00.000Z');
INSERT OR REPLACE INTO riwayat_pencapaian (id, mitra_id, id_pencapaian, progres_persen, progres_sebelumnya, status, status_sebelumnya, catatan_pencapaian, oleh_nama, dibuat_pada) VALUES ('rwp-seed-gtm-bulan1-1', 'mitra-gmg', 'ms-gtm-bulan1', 15, 0, 'proses', 'belum', 'Daftar 30 kontak jaringan awal telah dipetakan ke modul Database Klien.', 'Harry Manaek Gultom', '2026-12-18T14:30:00.000Z');
