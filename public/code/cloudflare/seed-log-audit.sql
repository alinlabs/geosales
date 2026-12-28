-- ============================================================================
-- SEED DATA: log-audit
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/log-audit.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: log_audit (1 baris)
INSERT INTO log_audit (id, mitra_id, id_pelaku, email_pelaku, peran_pelaku, aksi, jenis_sumber_daya, id_sumber_daya, detail_json, dibuat_pada)
VALUES ('aud-seed-001', 'mitra-gmg', (SELECT id FROM pengguna WHERE id = 'usr-gmg-direktur' LIMIT 1), 'pt.gmg.id@gmail.com', 'super_admin', 'INISIALISASI_SKEMA_DATABASE', 'sistem', 'schema-v1', '{"keterangan":"Inisialisasi awal database SQL Cloudflare D1 GMG"}', '2026-12-19T06:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelaku = COALESCE(excluded.id_pelaku, log_audit.id_pelaku),
  email_pelaku = excluded.email_pelaku,
  peran_pelaku = excluded.peran_pelaku,
  aksi = excluded.aksi,
  jenis_sumber_daya = excluded.jenis_sumber_daya,
  id_sumber_daya = excluded.id_sumber_daya,
  detail_json = excluded.detail_json;

