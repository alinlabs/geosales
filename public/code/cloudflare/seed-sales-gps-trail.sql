-- ============================================================================
-- SEED DATA: sales-gps-trail
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/sales-gps-trail.json
-- ============================================================================

PRAGMA foreign_keys = ON;
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: sales_gps_trail (18 baris sample rute Jakarta Selatan -> Bekasi Selatan -> Jababeka Cikarang)
INSERT OR IGNORE INTO sales_gps_trail (
  id, mitra_id, user_id, user_nama, tanggal, timestamp_iso,
  latitude, longitude, accuracy_meters, source, is_offline_queued, synced_at_iso
) VALUES
('gps-sample-001', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T01:15:00.000Z', -6.29214, 106.80912, 15, 'presensi', 0, '2026-12-25T01:15:02.000Z'),
('gps-sample-002', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T01:30:00.000Z', -6.2922, 106.80915, 12, 'kunjungan', 0, '2026-12-25T01:30:02.000Z'),
('gps-sample-003', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T02:15:00.000Z', -6.29217, 106.80919, 14, 'session', 0, '2026-12-25T02:15:02.000Z'),
('gps-sample-004', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T02:28:00.000Z', -6.2981, 106.8428, 22, 'session', 0, '2026-12-25T02:28:02.000Z'),
('gps-sample-005', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T02:42:00.000Z', -6.28695, 106.89815, 25, 'session', 0, '2026-12-25T02:42:02.000Z'),
('gps-sample-006', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T02:56:00.000Z', -6.2624, 106.9355, 24, 'session', 0, '2026-12-25T02:56:02.000Z'),
('gps-sample-007', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T03:08:00.000Z', -6.2587, 106.9512, 20, 'session', 0, '2026-12-25T03:08:02.000Z'),
('gps-sample-008', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T03:20:00.000Z', -6.24895, 106.98265, 18, 'session', 0, '2026-12-25T03:20:02.000Z'),
('gps-sample-009', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T03:30:00.000Z', -6.24514, 106.9934, 13, 'kunjungan', 0, '2026-12-25T03:30:02.000Z'),
('gps-sample-010', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T04:15:00.000Z', -6.24518, 106.99344, 14, 'session', 0, '2026-12-25T04:15:02.000Z'),
('gps-sample-011', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T04:30:00.000Z', -6.2591, 107.0188, 22, 'session', 0, '2026-12-25T04:30:02.000Z'),
('gps-sample-012', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T04:44:00.000Z', -6.2654, 107.0498, 23, 'session', 0, '2026-12-25T04:44:02.000Z'),
('gps-sample-013', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T04:58:00.000Z', -6.2816, 107.0985, 24, 'session', 0, '2026-12-25T04:58:02.000Z'),
('gps-sample-014', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T05:12:00.000Z', -6.2962, 107.1319, 19, 'session', 0, '2026-12-25T05:12:02.000Z'),
('gps-sample-015', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T05:18:00.000Z', -6.2968, 107.1452, 15, 'session', 0, '2026-12-25T05:18:02.000Z'),
('gps-sample-016', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T05:38:00.000Z', -6.29684, 107.14525, 14, 'session', 0, '2026-12-25T05:38:02.000Z'),
('gps-sample-017', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T05:48:00.000Z', -6.29944, 107.1563, 12, 'kunjungan', 0, '2026-12-25T05:48:02.000Z'),
('gps-sample-018', 'mitra-gmg', 'usr-temp-dev-sales', 'Sales Preview (Dev)', '2026-12-25', '2026-12-25T06:30:00.000Z', -6.29947, 107.15635, 14, 'session', 0, '2026-12-25T06:30:02.000Z');
