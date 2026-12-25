-- ============================================================================
-- SEED DATA: layanan-pelanggan
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/layanan-pelanggan.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: pelanggan_solusi (5 baris)
INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik', 'mitra-gmg', 'PT Nusantara Logistik Terpadu', 'Logistik & Pergudangan', '0812-8490-3310 / procurement@nusantaralogistik.co.id', 'Budi Santoso', 'Head of Operations & IT', 'Memiliki 3 gudang distribusi di Jabodetabek & Karawang. Siklus pengadaan tahunan dibuka Q1.', 'Harry Manaek Gultom', '2026-12-01T08:00:00.000Z', '2026-12-10T09:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_pelanggan = excluded.nama_pelanggan,
  industri_perusahaan = excluded.industri_perusahaan,
  kontak = excluded.kontak,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita', 'mitra-gmg', 'Yayasan Pendidikan Pelita Bangsa', 'Pendidikan (Sekolah & Kampus)', '0811-9034-772 / sarpras@pelitabangsa.sch.id', 'Ratna Wijaya', 'Manajer Sarana & Prasarana', 'Mengelola 2 gedung sekolah terpadu di Bekasi. Fokus modernisasi ruang kelas digital.', 'Harry Manaek Gultom', '2026-11-26T09:00:00.000Z', '2026-12-09T11:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_pelanggan = excluded.nama_pelanggan,
  industri_perusahaan = excluded.industri_perusahaan,
  kontak = excluded.kontak,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur', 'mitra-gmg', 'PT Surya Karya Manufaktur', 'Manufaktur Komponen Otomotif', '0813-7721-5409 / ga.it@suryakarya.co.id', 'Hendra Gunawan', 'Plant & GA Manager', 'Pabrik di Cikarang dengan 280 karyawan. Membutuhkan kepatuhan faktur pajak PKP dan dukungan SLA onsite.', 'Harry Manaek Gultom', '2026-11-28T07:30:00.000Z', '2026-12-11T10:05:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_pelanggan = excluded.nama_pelanggan,
  industri_perusahaan = excluded.industri_perusahaan,
  kontak = excluded.kontak,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang', 'mitra-gmg', 'Kopi Ruang & Kuliner Group', 'F&B & Ritel Multi-Cabang', '0818-4510-2299 / ekspansi@kopiruang.id', 'Dimas Pratama', 'Director of Expansion', 'Membuka 4 outlet baru di Jakarta Selatan & Tangerang pada Q1 2027. Pintu masuk melalui RuangKarya.', 'Harry Manaek Gultom', '2026-12-01T11:00:00.000Z', '2026-12-11T15:10:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_pelanggan = excluded.nama_pelanggan,
  industri_perusahaan = excluded.industri_perusahaan,
  kontak = excluded.kontak,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO pelanggan_solusi (id, mitra_id, nama_pelanggan, industri_perusahaan, kontak, nama_pic, jabatan_pic, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('plg-seed-klinik-medika', 'mitra-gmg', 'Jaringan Klinik Medika Sentosa', 'Kesehatan & Layanan Klinik', '0812-6004-9188 / operasional@medikasentosa.co.id', 'dr. Amelia Kusuma', 'Operational Director', 'Memiliki 5 cabang klinik pratama. Memprioritaskan integrasi rekam administrasi dan kerapian cabang.', 'Harry Manaek Gultom', '2026-12-03T09:00:00.000Z', '2026-12-11T09:15:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_pelanggan = excluded.nama_pelanggan,
  industri_perusahaan = excluded.industri_perusahaan,
  kontak = excluded.kontak,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;


-- Tabel: layanan_pelanggan (30 baris)
INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik__crm', 'mitra-gmg', 'plg-seed-nusantara-logistik', 'crm', 'proses', 'Demo SMS (Sales Management System) hybrid selesai pada 8 Des. Tim operasional meminta penyesuaian integrasi tim sales offline dengan dashboard tracking armada online.', 48000000, 'Salesforce Essentials (Legacy)', 'PT Cloud Mitra Asia', '12 bulan (berakhir Jun 2027)', 54000000, 'Harry Manaek Gultom', '2026-12-10T09:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik__hris', 'mitra-gmg', 'plg-seed-nusantara-logistik', 'hris', 'disetujui', 'PO ditandatangani untuk 120 karyawan shift gudang termasuk integrasi 3 mesin absensi biometrik.', 62000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-09T14:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik__finance', 'mitra-gmg', 'plg-seed-nusantara-logistik', 'finance', 'ditawarkan', 'Quotation DMS (Digital Management System) kustom mencakup modul CRM, Finance & operasional gudang dikirim; menunggu review Direktur Keuangan.', 38000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-07T11:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik__it_produk', 'mitra-gmg', 'plg-seed-nusantara-logistik', 'it_produk', 'disetujui', 'Pengadaan 12 unit PC All In One (opsi TKDN) untuk admin gudang dan 2 unit Interactive Flat Panel (IFP) ruang kontrol selesai disepakati.', 145000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-08T16:45:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik__cetakan', 'mitra-gmg', 'plg-seed-nusantara-logistik', 'cetakan', 'ditolak', 'Kebutuhan stiker barcode & label gudang saat ini masih diikat kontrak vendor cetak lokal hingga pertengahan 2027.', NULL, 'Stiker Barcode Thermal & Label Gudang', 'CV Sinar Grafika Bekasi', '12 bulan (hingga Jul 2027)', 24000000, 'Harry Manaek Gultom', '2026-12-05T13:10:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-nusantara-logistik__printing_mesin', 'mitra-gmg', 'plg-seed-nusantara-logistik', 'printing_mesin', 'proses', 'Survei volume cetak surat jalan selesai (rata-rata 8.500 lembar/bulan). Sedang finalisasi penawaran 2 unit mesin printing rekondisi/bekas plus suplai toner rutin.', 36000000, '2x Mesin MFP A3 Monochrome + Toner', 'PT Mitra Print Nusantara', '24 bulan', 42000000, 'Harry Manaek Gultom', '2026-12-10T08:15:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita__crm', 'mitra-gmg', 'plg-seed-yayasan-pelita', 'crm', 'ditawarkan', 'Penawaran SMS hybrid (tim sales/promosi penerimaan siswa + sistem follow-up online orang tua) dikirimkan via email resmi yayasan.', 32000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-04T10:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita__hris', 'mitra-gmg', 'plg-seed-yayasan-pelita', 'hris', 'belum', '', NULL, NULL, NULL, NULL, NULL, NULL, '2026-11-26T09:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita__finance', 'mitra-gmg', 'plg-seed-yayasan-pelita', 'finance', 'ditolak', 'Yayasan sudah menggunakan sistem SPP terintegrasi bank daerah dan belum berencana mengganti dalam waktu dekat.', NULL, 'SIM Keuangan Sekolah & SPP', 'PT EduTek Nusantara', '36 bulan (berjalan)', 45000000, 'Harry Manaek Gultom', '2026-12-03T15:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita__it_produk', 'mitra-gmg', 'plg-seed-yayasan-pelita', 'it_produk', 'proses', 'Pengadaan 6 unit Interactive Flat Panel (IFP) 75 inci (opsi TKDN) + 8 unit PC All In One ruang lab tahap negosiasi termin pembayaran 2 tahap.', 210000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-09T11:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita__cetakan', 'mitra-gmg', 'plg-seed-yayasan-pelita', 'cetakan', 'disetujui', 'Order cetak buku tahunan, brosur PPDB, dan huruf timbul akrilik gerbang utama sudah masuk jadwal produksi RuangKarya.', 42000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-06T14:15:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-yayasan-pelita__printing_mesin', 'mitra-gmg', 'plg-seed-yayasan-pelita', 'printing_mesin', 'ditawarkan', 'Penawaran 2 unit mesin printing baru & bekas plus paket toner ruang tata usaha dan penggandaan soal ujian sudah dikirim ke Ibu Ratna.', 28000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-08T09:40:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur__crm', 'mitra-gmg', 'plg-seed-surya-manufaktur', 'crm', 'belum', '', NULL, NULL, NULL, NULL, NULL, NULL, '2026-11-28T07:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur__hris', 'mitra-gmg', 'plg-seed-surya-manufaktur', 'hris', 'proses', 'Uji coba perhitungan lembur 3 shift pabrik & ekspor slip gaji sedang dievaluasi tim HR pabrik.', 85000000, 'Talenta Enterprise', 'Mekari', '12 bulan', 108000000, 'Harry Manaek Gultom', '2026-12-11T10:05:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur__finance', 'mitra-gmg', 'plg-seed-surya-manufaktur', 'finance', 'proses', 'Diskusi kebutuhan DMS (Digital Management System) kustom mencakup pelaporan produksi, kontrol kas kecil, dan modul operasional antar divisi.', 55000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-09T13:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur__it_produk', 'mitra-gmg', 'plg-seed-surya-manufaktur', 'it_produk', 'ditawarkan', 'Proposal pengadaan 1 unit rack server + firewall NGFW + 16 titik CCTV IP area produksi sudah dikirim.', 175000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-10T15:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur__cetakan', 'mitra-gmg', 'plg-seed-surya-manufaktur', 'cetakan', 'belum', '', NULL, NULL, NULL, NULL, NULL, NULL, '2026-11-28T07:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-surya-manufaktur__printing_mesin', 'mitra-gmg', 'plg-seed-surya-manufaktur', 'printing_mesin', 'disetujui', 'Pembelian 3 unit mesin printing baru + 1 paket suplai toner tahunan untuk departemen QC disetujui.', 64000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-07T16:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang__crm', 'mitra-gmg', 'plg-seed-kopi-ruang', 'crm', 'ditawarkan', 'Penawaran SMS hybrid (tim sales promo outlet + sistem online loyalitas member & pelacakan komplain) dikirimkan untuk pertimbangan Q1.', 29000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-08T10:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang__hris', 'mitra-gmg', 'plg-seed-kopi-ruang', 'hris', 'ditawarkan', 'Proposal HRIS jadwal shift barista & absensi geolokasi dikirim bersama paket pembukaan cabang baru.', 24000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-08T10:45:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang__finance', 'mitra-gmg', 'plg-seed-kopi-ruang', 'finance', 'belum', '', NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-01T11:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang__it_produk', 'mitra-gmg', 'plg-seed-kopi-ruang', 'it_produk', 'proses', 'Cross-selling dari pekerjaan interior: survei titik Wi-Fi, CCTV 4 kamera/outlet, dan perangkat POS selesai dilakukan.', 76000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-11T15:10:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang__cetakan', 'mitra-gmg', 'plg-seed-kopi-ruang', 'cetakan', 'disetujui', 'SPK disetujui untuk produksi huruf timbul LED neon box 4 outlet, menu board akrilik, dan packaging sleeve cup.', 95000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-10T16:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-kopi-ruang__printing_mesin', 'mitra-gmg', 'plg-seed-kopi-ruang', 'printing_mesin', 'ditolak', 'Outlet tidak membutuhkan mesin cetak perkantoran; kebutuhan cetak di kantor pusat sudah tercukupi.', NULL, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-06T12:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-klinik-medika__crm', 'mitra-gmg', 'plg-seed-klinik-medika', 'crm', 'belum', '', NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-03T09:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-klinik-medika__hris', 'mitra-gmg', 'plg-seed-klinik-medika', 'hris', 'ditawarkan', 'Presentasi jadwal jaga dokter, perawat, dan absensi biometrik 5 cabang dikirim melalui email dr. Amelia.', 44000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-11T09:15:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-klinik-medika__finance', 'mitra-gmg', 'plg-seed-klinik-medika', 'finance', 'proses', 'Tim manajemen klinik meninjau DMS (Digital Management System) untuk konsolidasi operasional, administrasi cabang, dan rekap keuangan harian.', 48000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-10T14:50:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-klinik-medika__it_produk', 'mitra-gmg', 'plg-seed-klinik-medika', 'it_produk', 'ditawarkan', 'Penawaran pengadaan 10 unit PC All In One meja registrasi (opsi TKDN/OEM) + 2 unit Interactive Flat Panel (IFP) ruang edukasi pasien dikirim.', 112000000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-09T11:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-klinik-medika__cetakan', 'mitra-gmg', 'plg-seed-klinik-medika', 'cetakan', 'proses', 'Finalisasi desain signage ruang poli, kartu pasien, dan stiker branding kaca depan untuk 2 cabang baru.', 27500000, NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-10T17:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO layanan_pelanggan (id, mitra_id, id_pelanggan, kunci_layanan, status, detail_progres, estimasi_nilai_rp, kompetitor_nama_produk, kompetitor_penyedia, kompetitor_lama_kontrak, kompetitor_estimasi_harga_rp, diperbarui_oleh_nama, diperbarui_pada)
VALUES ('plg-seed-klinik-medika__printing_mesin', 'mitra-gmg', 'plg-seed-klinik-medika', 'printing_mesin', 'belum', '', NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-03T09:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  id_pelanggan = excluded.id_pelanggan,
  kunci_layanan = excluded.kunci_layanan,
  status = excluded.status,
  detail_progres = excluded.detail_progres,
  estimasi_nilai_rp = excluded.estimasi_nilai_rp,
  kompetitor_nama_produk = excluded.kompetitor_nama_produk,
  kompetitor_penyedia = excluded.kompetitor_penyedia,
  kompetitor_lama_kontrak = excluded.kompetitor_lama_kontrak,
  kompetitor_estimasi_harga_rp = excluded.kompetitor_estimasi_harga_rp,
  diperbarui_oleh_nama = excluded.diperbarui_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;


-- Tabel: riwayat_layanan_pelanggan (28 baris)
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-crm-2', 'mitra-gmg', 'plg-seed-nusantara-logistik__crm', 'demo', 'proses', 'ditawarkan', 'Demo SMS (Sales Management System) hybrid selesai pada 8 Des. Tim operasional meminta penyesuaian integrasi tim sales offline dengan dashboard tracking armada online.', '2026-12-10', 'Tertarik lanjut uji coba; minta jadwal kunjungan sebelum negosiasi.', 48000000, 45000000, 'Harry Manaek Gultom', '2026-12-10T09:30:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-crm-1', 'mitra-gmg', 'plg-seed-nusantara-logistik__crm', 'meeting', 'ditawarkan', 'belum', 'Presentasi awal solusi SMS hybrid (tim sales offline + sistem online) & laporan harian ke Bapak Budi Santoso.', '2026-12-02', 'Minta jadwal demo bersama tim gudang.', 45000000, NULL, 'Harry Manaek Gultom', '2026-12-02T10:15:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-hris-2', 'mitra-gmg', 'plg-seed-nusantara-logistik__hris', NULL, 'disetujui', 'proses', 'PO ditandatangani untuk 120 karyawan shift gudang termasuk integrasi 3 mesin absensi biometrik.', NULL, NULL, 62000000, 64000000, 'Harry Manaek Gultom', '2026-12-09T14:20:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-hris-1', 'mitra-gmg', 'plg-seed-nusantara-logistik__hris', NULL, 'proses', 'ditawarkan', 'Uji coba format absensi 3 shift & perhitungan lembur disetujui HRD; masuk tahap finalisasi harga tahunan.', NULL, NULL, 64000000, NULL, 'Harry Manaek Gultom', '2026-12-04T11:10:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-fin-1', 'mitra-gmg', 'plg-seed-nusantara-logistik__finance', 'penawaran', 'ditawarkan', NULL, 'Quotation DMS (Digital Management System) kustom mencakup modul CRM, Finance & operasional gudang dikirim; menunggu review Direktur Keuangan.', '2026-12-07', 'Menunggu review Direktur Keuangan.', 38000000, NULL, 'Harry Manaek Gultom', '2026-12-07T11:00:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-it-1', 'mitra-gmg', 'plg-seed-nusantara-logistik__it_produk', NULL, 'disetujui', NULL, 'Pengadaan 12 unit PC All In One (opsi TKDN) untuk admin gudang dan 2 unit Interactive Flat Panel (IFP) ruang kontrol selesai disepakati.', NULL, NULL, 145000000, NULL, 'Harry Manaek Gultom', '2026-12-08T16:45:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-cet-1', 'mitra-gmg', 'plg-seed-nusantara-logistik__cetakan', 'follow_up', 'ditolak', NULL, 'Kebutuhan stiker barcode & label gudang saat ini masih diikat kontrak vendor cetak lokal hingga pertengahan 2027.', '2026-12-05', 'Kontrak vendor berjalan s/d Jul 2027.', NULL, NULL, 'Harry Manaek Gultom', '2026-12-05T13:10:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg1-pm-1', 'mitra-gmg', 'plg-seed-nusantara-logistik__printing_mesin', NULL, 'proses', NULL, 'Survei volume cetak surat jalan selesai (rata-rata 8.500 lembar/bulan). Sedang finalisasi penawaran 2 unit mesin printing rekondisi/bekas plus suplai toner rutin.', '2026-12-10', 'Positif — sedang membandingkan harga unit baru vs bekas dan paket toner bulanan.', 36000000, NULL, 'Harry Manaek Gultom', '2026-12-10T08:15:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg2-crm-1', 'mitra-gmg', 'plg-seed-yayasan-pelita__crm', NULL, 'ditawarkan', NULL, 'Penawaran SMS hybrid (tim sales/promosi penerimaan siswa + sistem follow-up online orang tua) dikirimkan via email resmi yayasan.', NULL, NULL, 32000000, NULL, 'Harry Manaek Gultom', '2026-12-04T10:00:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg2-fin-1', 'mitra-gmg', 'plg-seed-yayasan-pelita__finance', NULL, 'ditolak', NULL, 'Yayasan sudah menggunakan sistem SPP terintegrasi bank daerah dan belum berencana mengganti dalam waktu dekat.', '2026-12-03', 'Ditolak sementara karena masih terintegrasi dengan bank daerah dan belum ada rencana migrasi.', NULL, NULL, 'Harry Manaek Gultom', '2026-12-03T15:00:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg2-it-2', 'mitra-gmg', 'plg-seed-yayasan-pelita__it_produk', NULL, 'proses', 'ditawarkan', 'Pengadaan 6 unit Interactive Flat Panel (IFP) 75 inci (opsi TKDN) + 8 unit PC All In One ruang lab tahap negosiasi termin pembayaran 2 tahap.', NULL, NULL, 210000000, 225000000, 'Harry Manaek Gultom', '2026-12-09T11:20:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg2-it-1', 'mitra-gmg', 'plg-seed-yayasan-pelita__it_produk', NULL, 'ditawarkan', 'belum', 'Presentasi demo unit IFP 75 inci di ruang rapat yayasan; tim sarpras meminta penawaran bundel bracket & instalasi.', NULL, NULL, 225000000, NULL, 'Harry Manaek Gultom', '2026-12-01T14:00:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg2-cet-1', 'mitra-gmg', 'plg-seed-yayasan-pelita__cetakan', NULL, 'disetujui', NULL, 'Order cetak buku tahunan, brosur PPDB, dan huruf timbul akrilik gerbang utama sudah masuk jadwal produksi RuangKarya.', NULL, NULL, 42000000, NULL, 'Harry Manaek Gultom', '2026-12-06T14:15:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg2-pm-1', 'mitra-gmg', 'plg-seed-yayasan-pelita__printing_mesin', NULL, 'ditawarkan', NULL, 'Penawaran 2 unit mesin printing baru & bekas plus paket toner ruang tata usaha dan penggandaan soal ujian sudah dikirim ke Ibu Ratna.', NULL, NULL, 28000000, NULL, 'Harry Manaek Gultom', '2026-12-08T09:40:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg3-hris-1', 'mitra-gmg', 'plg-seed-surya-manufaktur__hris', NULL, 'proses', NULL, 'Uji coba perhitungan lembur 3 shift pabrik & ekspor slip gaji sedang dievaluasi tim HR pabrik.', '2026-12-11', 'Sedang evaluasi kecocokan formula lembur shift malam dibandingkan sistem lama.', 85000000, NULL, 'Harry Manaek Gultom', '2026-12-11T10:05:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg3-fin-1', 'mitra-gmg', 'plg-seed-surya-manufaktur__finance', NULL, 'proses', NULL, 'Diskusi kebutuhan DMS (Digital Management System) kustom mencakup pelaporan produksi, kontrol kas kecil, dan modul operasional antar divisi.', NULL, NULL, 55000000, NULL, 'Harry Manaek Gultom', '2026-12-09T13:30:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg3-it-1', 'mitra-gmg', 'plg-seed-surya-manufaktur__it_produk', NULL, 'ditawarkan', NULL, 'Proposal pengadaan 1 unit rack server + firewall NGFW + 16 titik CCTV IP area produksi sudah dikirim.', NULL, NULL, 175000000, NULL, 'Harry Manaek Gultom', '2026-12-10T15:20:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg3-pm-1', 'mitra-gmg', 'plg-seed-surya-manufaktur__printing_mesin', NULL, 'disetujui', NULL, 'Pembelian 3 unit mesin printing baru + 1 paket suplai toner tahunan untuk departemen QC disetujui.', NULL, NULL, 64000000, NULL, 'Harry Manaek Gultom', '2026-12-07T16:00:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg4-crm-1', 'mitra-gmg', 'plg-seed-kopi-ruang__crm', NULL, 'ditawarkan', NULL, 'Penawaran SMS hybrid (tim sales promo outlet + sistem online loyalitas member & pelacakan komplain) dikirimkan untuk pertimbangan Q1.', NULL, NULL, 29000000, NULL, 'Harry Manaek Gultom', '2026-12-08T10:30:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg4-hris-1', 'mitra-gmg', 'plg-seed-kopi-ruang__hris', NULL, 'ditawarkan', NULL, 'Proposal HRIS jadwal shift barista & absensi geolokasi dikirim bersama paket pembukaan cabang baru.', NULL, NULL, 24000000, NULL, 'Harry Manaek Gultom', '2026-12-08T10:45:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg4-it-1', 'mitra-gmg', 'plg-seed-kopi-ruang__it_produk', NULL, 'proses', NULL, 'Cross-selling dari pekerjaan interior: survei titik Wi-Fi, CCTV 4 kamera/outlet, dan perangkat POS selesai dilakukan.', NULL, NULL, 76000000, NULL, 'Harry Manaek Gultom', '2026-12-11T15:10:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg4-cet-2', 'mitra-gmg', 'plg-seed-kopi-ruang__cetakan', NULL, 'disetujui', 'proses', 'SPK disetujui untuk produksi huruf timbul LED neon box 4 outlet, menu board akrilik, dan packaging sleeve cup.', NULL, NULL, 95000000, 98000000, 'Harry Manaek Gultom', '2026-12-10T16:20:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg4-cet-1', 'mitra-gmg', 'plg-seed-kopi-ruang__cetakan', NULL, 'proses', 'ditawarkan', 'Revisi mock-up warna lampu neon box & sampel bahan kertas packaging cup dikirim ke tim brand Kopi Ruang.', NULL, NULL, 98000000, NULL, 'Harry Manaek Gultom', '2026-12-05T10:15:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg4-pm-1', 'mitra-gmg', 'plg-seed-kopi-ruang__printing_mesin', NULL, 'ditolak', NULL, 'Outlet tidak membutuhkan mesin cetak perkantoran; kebutuhan cetak di kantor pusat sudah tercukupi.', NULL, NULL, NULL, NULL, 'Harry Manaek Gultom', '2026-12-06T12:00:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg5-hris-1', 'mitra-gmg', 'plg-seed-klinik-medika__hris', NULL, 'ditawarkan', NULL, 'Presentasi jadwal jaga dokter, perawat, dan absensi biometrik 5 cabang dikirim melalui email dr. Amelia.', NULL, NULL, 44000000, NULL, 'Harry Manaek Gultom', '2026-12-11T09:15:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg5-fin-1', 'mitra-gmg', 'plg-seed-klinik-medika__finance', NULL, 'proses', NULL, 'Tim manajemen klinik meninjau DMS (Digital Management System) untuk konsolidasi operasional, administrasi cabang, dan rekap keuangan harian.', NULL, NULL, 48000000, NULL, 'Harry Manaek Gultom', '2026-12-10T14:50:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg5-it-1', 'mitra-gmg', 'plg-seed-klinik-medika__it_produk', NULL, 'ditawarkan', NULL, 'Penawaran pengadaan 10 unit PC All In One meja registrasi (opsi TKDN/OEM) + 2 unit Interactive Flat Panel (IFP) ruang edukasi pasien dikirim.', NULL, NULL, 112000000, NULL, 'Harry Manaek Gultom', '2026-12-09T11:30:00.000Z');
INSERT OR REPLACE INTO riwayat_layanan_pelanggan (id, mitra_id, id_layanan_pelanggan, kegiatan, status, status_sebelumnya, detail, tanggal_penawaran, respon, estimasi_nilai_rp, estimasi_nilai_sebelumnya_rp, oleh_nama, dibuat_pada) VALUES ('log-plg5-cet-1', 'mitra-gmg', 'plg-seed-klinik-medika__cetakan', NULL, 'proses', NULL, 'Finalisasi desain signage ruang poli, kartu pasien, dan stiker branding kaca depan untuk 2 cabang baru.', NULL, NULL, 27500000, NULL, 'Harry Manaek Gultom', '2026-12-10T17:00:00.000Z');
