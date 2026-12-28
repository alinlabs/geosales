-- ============================================================================
-- SEED DATA: keuangan-akun-neraca
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/keuangan-akun-neraca.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: keuangan_akun_neraca (1 baris)
INSERT INTO keuangan_akun_neraca (id, mitra_id, kas_bank_awal_rp, persediaan_rp, piutang_lain_rp, aset_tetap_rp, akumulasi_penyusutan_rp, hutang_usaha_rp, liabilitas_jangka_panjang_rp, modal_disetor_rp, laba_ditahan_rp, updated_at_iso, updated_by_nama)
VALUES ('neraca-mitra-gmg', 'mitra-gmg', 0, 0, 0, 0, 0, 0, 0, 0, 0, '2026-12-24T07:26:00.000Z', 'Sistem GMG')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  kas_bank_awal_rp = excluded.kas_bank_awal_rp,
  persediaan_rp = excluded.persediaan_rp,
  piutang_lain_rp = excluded.piutang_lain_rp,
  aset_tetap_rp = excluded.aset_tetap_rp,
  akumulasi_penyusutan_rp = excluded.akumulasi_penyusutan_rp,
  hutang_usaha_rp = excluded.hutang_usaha_rp,
  liabilitas_jangka_panjang_rp = excluded.liabilitas_jangka_panjang_rp,
  modal_disetor_rp = excluded.modal_disetor_rp,
  laba_ditahan_rp = excluded.laba_ditahan_rp,
  updated_at_iso = excluded.updated_at_iso,
  updated_by_nama = excluded.updated_by_nama;

