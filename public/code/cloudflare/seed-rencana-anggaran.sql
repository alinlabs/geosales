-- ============================================================================
-- SEED DATA: rencana-anggaran
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/rencana-anggaran.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: rencana_anggaran (5 baris)
INSERT OR REPLACE INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada) VALUES ('bud-legal', 'mitra-gmg', 'Biaya Legal & Pajak', 'biaya', 'Reaktivasi e-Faktur, konsultan pajak/notaris, penyesuaian KBLI OSS RBA.', 0, 0, 0, 0, 0, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z');
INSERT OR REPLACE INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada) VALUES ('bud-kantor', 'mitra-gmg', 'Biaya Kantor & Digital', 'biaya', 'Sewa ruang komersial / VO zona komersial, domain, hosting, dan sistem internal.', 0, 0, 0, 0, 0, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z');
INSERT OR REPLACE INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada) VALUES ('bud-marketing', 'mitra-gmg', 'Biaya Pemasaran & Transport', 'biaya', 'Pertemuan klien, sampel cetak/signage, serta mobilisasi survei lapangan.', 0, 0, 0, 0, 0, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z');
INSERT OR REPLACE INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada) VALUES ('bud-gaji', 'mitra-gmg', 'Gaji / Fee Tim Inti', 'biaya', 'Skema lean operasional (komponen pokok minimal + skema komisi closing).', 0, 0, 0, 0, 0, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z');
INSERT OR REPLACE INTO rencana_anggaran (id, mitra_id, pos_anggaran, tipe, keterangan, anggaran_rp, bulan_1_rp, bulan_2_rp, bulan_3_rp, kustom, dibuat_pada, diperbarui_pada) VALUES ('bud-omzet', 'mitra-gmg', 'Target Omzet (Revenue)', 'target_omzet', 'Target penjualan kotor gabungan GMG Technology dan RuangKarya by GMG.', 0, 0, 0, 0, 0, '2026-12-01T08:00:00.000Z', '2026-12-19T06:00:00.000Z');
