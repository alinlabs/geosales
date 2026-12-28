-- ============================================================================
-- SEED DATA: pengguna
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/pengguna.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: pengguna (2 baris)
INSERT INTO pengguna (id, mitra_id, email, username, nama_lengkap, kata_sandi_hash, peran, aktif, dibuat_pada, diperbarui_pada)
VALUES ('usr-gmg-direktur', 'mitra-gmg', 'pt.gmg.id@gmail.com', 'gmg@admin', 'Harry Manaek Gultom', 'pbkdf2_sha256$100000$bd0b3e358ee774f67ce570c48e265a3e$b64c1db99c3eb464f4df6888a4354126923f74f578d8146b18770cea8088ec32', 'super_admin', 1, '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  email = excluded.email,
  username = excluded.username,
  nama_lengkap = excluded.nama_lengkap,
  kata_sandi_hash = excluded.kata_sandi_hash,
  peran = excluded.peran,
  aktif = excluded.aktif,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pengguna (id, mitra_id, email, username, nama_lengkap, kata_sandi_hash, peran, aktif, dibuat_pada, diperbarui_pada)
VALUES ('usr-gmg-sales', 'mitra-gmg', 'sales.gmg.id@gmail.com', 'gmg@sales', 'Tim Sales & Kemitraan B2B', 'pbkdf2_sha256$100000$b7599535879d5adca3a1946a3f22989f$7bdf0361540eb01dc43c069496556406fd73301cefc8fe217b5b633f298de6ed', 'sales', 1, '2026-12-03T08:00:00.000Z', '2026-12-24T07:26:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  email = excluded.email,
  username = excluded.username,
  nama_lengkap = excluded.nama_lengkap,
  kata_sandi_hash = excluded.kata_sandi_hash,
  peran = excluded.peran,
  aktif = excluded.aktif,
  diperbarui_pada = excluded.diperbarui_pada;

