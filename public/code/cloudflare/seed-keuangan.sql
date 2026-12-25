-- ============================================================================
-- SEED DATA: keuangan
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/keuangan.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: keuangan (3 baris)
INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, referensi_dokumen, id_rencana, url_bukti_imagekit, nama_berkas_bukti, id_berkas_imagekit, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('fin-seed-rencana-legal', 'mitra-gmg', '2026-12-15', 'rencana', 'Biaya Legal & Pajak', 'korporat', 'Alokasi Reaktivasi PKP, e-Faktur & Penyesuaian KBLI OSS RBA', 15000000, 'BUD-2027-LEG-01', NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-15T08:00:00.000Z', '2026-12-15T08:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  tanggal = excluded.tanggal,
  jenis = excluded.jenis,
  kategori_pos = excluded.kategori_pos,
  divisi = excluded.divisi,
  deskripsi = excluded.deskripsi,
  nominal_rp = excluded.nominal_rp,
  referensi_dokumen = excluded.referensi_dokumen,
  id_rencana = COALESCE(excluded.id_rencana, keuangan.id_rencana),
  url_bukti_imagekit = excluded.url_bukti_imagekit,
  nama_berkas_bukti = excluded.nama_berkas_bukti,
  id_berkas_imagekit = excluded.id_berkas_imagekit,
  dicatat_oleh_nama = excluded.dicatat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, referensi_dokumen, id_rencana, url_bukti_imagekit, nama_berkas_bukti, id_berkas_imagekit, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('fin-seed-keluar-notaris', 'mitra-gmg', '2026-12-17', 'pengeluaran', 'Biaya Legal & Pajak', 'korporat', 'DP Jasa Notaris & Pengecekan Beneficial Ownership AHU', 3500000, 'INV-NOT-2026-014', (SELECT id FROM keuangan WHERE id = 'fin-seed-rencana-legal' LIMIT 1), NULL, NULL, NULL, 'Tim Keuangan & Administrasi', '2026-12-17T10:15:00.000Z', '2026-12-17T10:15:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  tanggal = excluded.tanggal,
  jenis = excluded.jenis,
  kategori_pos = excluded.kategori_pos,
  divisi = excluded.divisi,
  deskripsi = excluded.deskripsi,
  nominal_rp = excluded.nominal_rp,
  referensi_dokumen = excluded.referensi_dokumen,
  id_rencana = COALESCE(excluded.id_rencana, keuangan.id_rencana),
  url_bukti_imagekit = excluded.url_bukti_imagekit,
  nama_berkas_bukti = excluded.nama_berkas_bukti,
  id_berkas_imagekit = excluded.id_berkas_imagekit,
  dicatat_oleh_nama = excluded.dicatat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO keuangan (id, mitra_id, tanggal, jenis, kategori_pos, divisi, deskripsi, nominal_rp, referensi_dokumen, id_rencana, url_bukti_imagekit, nama_berkas_bukti, id_berkas_imagekit, dicatat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('fin-seed-masuk-dp-ruangkarya', 'mitra-gmg', '2026-12-18', 'pemasukan', 'Proyek / PO Klien', 'ruangkarya', 'DP 50% SPK Signage & Huruf Timbul Outlet BSD — Kopi Ruang Group', 47500000, 'INV-GMG-2026-001', NULL, NULL, NULL, NULL, 'Tim Keuangan & Administrasi', '2026-12-18T13:40:00.000Z', '2026-12-18T13:40:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  tanggal = excluded.tanggal,
  jenis = excluded.jenis,
  kategori_pos = excluded.kategori_pos,
  divisi = excluded.divisi,
  deskripsi = excluded.deskripsi,
  nominal_rp = excluded.nominal_rp,
  referensi_dokumen = excluded.referensi_dokumen,
  id_rencana = COALESCE(excluded.id_rencana, keuangan.id_rencana),
  url_bukti_imagekit = excluded.url_bukti_imagekit,
  nama_berkas_bukti = excluded.nama_berkas_bukti,
  id_berkas_imagekit = excluded.id_berkas_imagekit,
  dicatat_oleh_nama = excluded.dicatat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

