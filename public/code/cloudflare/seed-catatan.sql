-- ============================================================================
-- SEED DATA: catatan
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/catatan.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: catatan (2 baris)
INSERT INTO catatan (id, mitra_id, judul, kategori, isi, disematkan, status, id_penulis, nama_penulis, dibuat_pada, diperbarui_pada)
VALUES ('cat-seed-001', 'mitra-gmg', 'Koordinasi Reaktivasi Rekening PT & Persiapan e-Faktur', 'Rapat & Koordinasi', 'Pastikan seluruh salinan Akta Pendirian, SK AHU terbaru, NIB OSS RBA, NPWP Badan, dan KTP pengurus sudah diarsipkan di G-Drive sebelum jadwal kunjungan bank dan konsultan pajak.', 1, 'terbuka', (SELECT id FROM pengguna WHERE id = 'usr-gmg-direktur' LIMIT 1), 'Harry Manaek Gultom', '2026-12-16T09:00:00.000Z', '2026-12-16T09:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  judul = excluded.judul,
  kategori = excluded.kategori,
  isi = excluded.isi,
  disematkan = excluded.disematkan,
  status = excluded.status,
  id_penulis = COALESCE(excluded.id_penulis, catatan.id_penulis),
  nama_penulis = excluded.nama_penulis,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO catatan (id, mitra_id, judul, kategori, isi, disematkan, status, id_penulis, nama_penulis, dibuat_pada, diperbarui_pada)
VALUES ('cat-seed-002', 'mitra-gmg', 'Tindak Lanjut Penawaran IFP 75" Yayasan Pelita Bangsa', 'Tindak Lanjut Klien', 'Kirim revisi quotation bundel bracket & instalasi 6 unit IFP 75 inci paling lambat minggu ini dengan opsi termin pembayaran 2 tahap.', 0, 'terbuka', (SELECT id FROM pengguna WHERE id = 'usr-gmg-sales' LIMIT 1), 'Tim Sales & Kemitraan B2B', '2026-12-18T11:20:00.000Z', '2026-12-18T11:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  judul = excluded.judul,
  kategori = excluded.kategori,
  isi = excluded.isi,
  disematkan = excluded.disematkan,
  status = excluded.status,
  id_penulis = COALESCE(excluded.id_penulis, catatan.id_penulis),
  nama_penulis = excluded.nama_penulis,
  diperbarui_pada = excluded.diperbarui_pada;


-- Tabel: lampiran_gambar_catatan (0 baris)
-- (Belum ada data awal default untuk tabel ini; siap diisi langsung di sini.)
