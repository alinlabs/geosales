-- ============================================================================
-- SEED DATA: klien
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/klien.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Jaminan idempoten agar tidak error FK mitra_id jika dijalankan terpisah sebelum seed-mitra.sql
INSERT OR IGNORE INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z');

-- Tabel: klien (6 baris)
INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('geo-seed-kantor-gmg', 'mitra-gmg', 'PT Nusantara Logistik Terpadu (Gudang Pusat)', 'klien', 'Logistik & Pergudangan', 'Kota Jakarta Selatan', 'Jl. TB Simatupang No. 18, Blok B, RT 004 / RW 002, Desa/Kel. Cilandak Barat, Kec. Cilandak, Kota Jakarta Selatan, DKI Jakarta 12430', '31', 'DKI Jakarta', '3171', 'Kota Jakarta Selatan', '3171030', 'Cilandak', '3171030003', 'Cilandak Barat', 'Jl. TB Simatupang No. 18, Blok B', '004', '002', '12430', 'Budi Santoso (Head of Operations)', 'https://nusantaralogistik.co.id', '62217894410', '6281284903300', 'procurement@nusantaralogistik.co.id', 'Budi Santoso', 'Head of Operations & IT', '6281284903310', 'budi.santoso@nusantaralogistik.co.id', 'gmg_technology', 'aktif_kerjasama', 245, -6.29214, 106.80912, 'Sudah berjalan implementasi HRIS & pengadaan PC AIO; peluang ekspansi ke sewa MFP.', 'Harry Manaek Gultom', '2026-12-01T08:00:00.000Z', '2026-12-10T09:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_lokasi = excluded.nama_lokasi,
  kategori = excluded.kategori,
  industri = excluded.industri,
  kota_provinsi = excluded.kota_provinsi,
  alamat_singkat = excluded.alamat_singkat,
  provinsi_id = excluded.provinsi_id,
  provinsi = excluded.provinsi,
  kota_kab_id = excluded.kota_kab_id,
  kota_kab = excluded.kota_kab,
  kecamatan_id = excluded.kecamatan_id,
  kecamatan = excluded.kecamatan,
  desa_kelurahan_id = excluded.desa_kelurahan_id,
  desa_kelurahan = excluded.desa_kelurahan,
  detail_jalan = excluded.detail_jalan,
  rt = excluded.rt,
  rw = excluded.rw,
  kode_pos = excluded.kode_pos,
  kontak_pic_ringkas = excluded.kontak_pic_ringkas,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  divisi_minat = excluded.divisi_minat,
  status_pipeline = excluded.status_pipeline,
  estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  catatan_lapangan = excluded.catatan_lapangan,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('geo-seed-surya-cikarang', 'mitra-gmg', 'PT Surya Karya Manufaktur (Plant 1)', 'qualified', 'Manufaktur Komponen Otomotif', 'Kab. Bekasi', 'Jl. Jababeka Raya Blok K No. 12, Kawasan Industri Jababeka Tahap II, RT 002 / RW 005, Desa/Kel. Pasirgombong, Kec. Cikarang Utara, Kab. Bekasi, Jawa Barat 17530', '32', 'Jawa Barat', '3216', 'Kab. Bekasi', '3216061', 'Cikarang Utara', '3216061003', 'Pasirgombong', 'Jl. Jababeka Raya Blok K No. 12, Kawasan Industri Jababeka Tahap II', '002', '005', '17530', 'Hendra Gunawan (Plant & GA Manager)', 'https://suryakarya.co.id', '622189842100', '6281377215400', 'info@suryakarya.co.id', 'Hendra Gunawan', 'Plant & GA Manager', '6281377215409', 'ga.it@suryakarya.co.id', 'gmg_technology', 'negosiasi', 175, -6.29945, 107.15632, 'Kunjungan survei rack server & 16 titik CCTV IP dijadwalkan dengan tim teknik.', 'Harry Manaek Gultom', '2026-12-02T09:30:00.000Z', '2026-12-11T10:15:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_lokasi = excluded.nama_lokasi,
  kategori = excluded.kategori,
  industri = excluded.industri,
  kota_provinsi = excluded.kota_provinsi,
  alamat_singkat = excluded.alamat_singkat,
  provinsi_id = excluded.provinsi_id,
  provinsi = excluded.provinsi,
  kota_kab_id = excluded.kota_kab_id,
  kota_kab = excluded.kota_kab,
  kecamatan_id = excluded.kecamatan_id,
  kecamatan = excluded.kecamatan,
  desa_kelurahan_id = excluded.desa_kelurahan_id,
  desa_kelurahan = excluded.desa_kelurahan,
  detail_jalan = excluded.detail_jalan,
  rt = excluded.rt,
  rw = excluded.rw,
  kode_pos = excluded.kode_pos,
  kontak_pic_ringkas = excluded.kontak_pic_ringkas,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  divisi_minat = excluded.divisi_minat,
  status_pipeline = excluded.status_pipeline,
  estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  catatan_lapangan = excluded.catatan_lapangan,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('geo-seed-pelita-bekasi', 'mitra-gmg', 'Yayasan Pendidikan Pelita Bangsa', 'prospek', 'Pendidikan (Sekolah & Kampus)', 'Kota Bekasi', 'Jl. Ahmad Yani Kav. Pendidikan No. 7, RT 003 / RW 004, Desa/Kel. Marga Jaya, Kec. Bekasi Selatan, Kota Bekasi, Jawa Barat 17141', '32', 'Jawa Barat', '3275', 'Kota Bekasi', '3275050', 'Bekasi Selatan', '3275050004', 'Marga Jaya', 'Jl. Ahmad Yani Kav. Pendidikan No. 7', '003', '004', '17141', 'Ratna Wijaya (Manajer Sarpras)', 'https://pelitabangsa.sch.id', '622188419020', '628119034770', 'sekretariat@pelitabangsa.sch.id', 'Ratna Wijaya', 'Manajer Sarana & Prasarana', '628119034772', 'sarpras@pelitabangsa.sch.id', 'gmg_technology', 'presentasi_penawaran', 210, -6.24518, 106.99341, 'Negosiasi 6 unit Interactive Flat Panel (IFP) 75 inci & signage gerbang utama.', 'Harry Manaek Gultom', '2026-12-03T10:00:00.000Z', '2026-12-09T11:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_lokasi = excluded.nama_lokasi,
  kategori = excluded.kategori,
  industri = excluded.industri,
  kota_provinsi = excluded.kota_provinsi,
  alamat_singkat = excluded.alamat_singkat,
  provinsi_id = excluded.provinsi_id,
  provinsi = excluded.provinsi,
  kota_kab_id = excluded.kota_kab_id,
  kota_kab = excluded.kota_kab,
  kecamatan_id = excluded.kecamatan_id,
  kecamatan = excluded.kecamatan,
  desa_kelurahan_id = excluded.desa_kelurahan_id,
  desa_kelurahan = excluded.desa_kelurahan,
  detail_jalan = excluded.detail_jalan,
  rt = excluded.rt,
  rw = excluded.rw,
  kode_pos = excluded.kode_pos,
  kontak_pic_ringkas = excluded.kontak_pic_ringkas,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  divisi_minat = excluded.divisi_minat,
  status_pipeline = excluded.status_pipeline,
  estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  catatan_lapangan = excluded.catatan_lapangan,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('geo-seed-kopi-bsd', 'mitra-gmg', 'Kopi Ruang & Kuliner Group (Flagship BSD)', 'klien', 'F&B & Ritel Multi-Cabang', 'Kab. Tangerang', 'The Breeze Business District Unit L-22, BSD City, RT 001 / RW 003, Desa/Kel. Sampora, Kec. Cisauk, Kab. Tangerang, Banten 15345', '36', 'Banten', '3603', 'Kab. Tangerang', '3603081', 'Cisauk', '3603081005', 'Sampora', 'The Breeze Business District Unit L-22, BSD City', '001', '003', '15345', 'Dimas Pratama (Director of Expansion)', 'https://kopiruang.id', '622150582211', '6281845102200', 'halo@kopiruang.id', 'Dimas Pratama', 'Director of Expansion', '6281845102299', 'ekspansi@kopiruang.id', 'ruangkarya', 'aktif_kerjasama', 171, -6.30167, 106.65242, 'SPK huruf timbul LED & neon box RuangKarya disetujui; cross-selling Wi-Fi & POS.', 'Harry Manaek Gultom', '2026-12-04T11:00:00.000Z', '2026-12-11T15:10:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_lokasi = excluded.nama_lokasi,
  kategori = excluded.kategori,
  industri = excluded.industri,
  kota_provinsi = excluded.kota_provinsi,
  alamat_singkat = excluded.alamat_singkat,
  provinsi_id = excluded.provinsi_id,
  provinsi = excluded.provinsi,
  kota_kab_id = excluded.kota_kab_id,
  kota_kab = excluded.kota_kab,
  kecamatan_id = excluded.kecamatan_id,
  kecamatan = excluded.kecamatan,
  desa_kelurahan_id = excluded.desa_kelurahan_id,
  desa_kelurahan = excluded.desa_kelurahan,
  detail_jalan = excluded.detail_jalan,
  rt = excluded.rt,
  rw = excluded.rw,
  kode_pos = excluded.kode_pos,
  kontak_pic_ringkas = excluded.kontak_pic_ringkas,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  divisi_minat = excluded.divisi_minat,
  status_pipeline = excluded.status_pipeline,
  estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  catatan_lapangan = excluded.catatan_lapangan,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('geo-seed-klinik-bandung', 'mitra-gmg', 'Jaringan Klinik Medika Sentosa (Regional Barat)', 'lead', 'Kesehatan & Layanan Klinik', 'Kota Bandung', 'Jl. Pelajar Pejuang 45 No. 88, RT 005 / RW 007, Desa/Kel. Turangga, Kec. Lengkong, Kota Bandung, Jawa Barat 40264', '32', 'Jawa Barat', '3273', 'Kota Bandung', '3273070', 'Lengkong', '3273070002', 'Turangga', 'Jl. Pelajar Pejuang 45 No. 88', '005', '007', '40264', 'dr. Amelia Kusuma (Operational Director)', 'https://medikasentosa.co.id', '62227316004', '6281260049100', 'info@medikasentosa.co.id', 'dr. Amelia Kusuma', 'Operational Director', '6281260049188', 'operasional@medikasentosa.co.id', 'gmg_technology', 'presentasi_penawaran', 112, -6.93174, 107.62651, 'Pengadaan PC AIO meja pendaftaran & jaringan SD-WAN antar 5 cabang.', 'Harry Manaek Gultom', '2026-12-05T13:00:00.000Z', '2026-12-10T14:50:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_lokasi = excluded.nama_lokasi,
  kategori = excluded.kategori,
  industri = excluded.industri,
  kota_provinsi = excluded.kota_provinsi,
  alamat_singkat = excluded.alamat_singkat,
  provinsi_id = excluded.provinsi_id,
  provinsi = excluded.provinsi,
  kota_kab_id = excluded.kota_kab_id,
  kota_kab = excluded.kota_kab,
  kecamatan_id = excluded.kecamatan_id,
  kecamatan = excluded.kecamatan,
  desa_kelurahan_id = excluded.desa_kelurahan_id,
  desa_kelurahan = excluded.desa_kelurahan,
  detail_jalan = excluded.detail_jalan,
  rt = excluded.rt,
  rw = excluded.rw,
  kode_pos = excluded.kode_pos,
  kontak_pic_ringkas = excluded.kontak_pic_ringkas,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  divisi_minat = excluded.divisi_minat,
  status_pipeline = excluded.status_pipeline,
  estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  catatan_lapangan = excluded.catatan_lapangan,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO klien (id, mitra_id, nama_lokasi, kategori, industri, kota_provinsi, alamat_singkat, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, kontak_pic_ringkas, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, divisi_minat, status_pipeline, estimasi_nilai_juta_rp, garis_lintang, garis_bujur, catatan_lapangan, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('geo-seed-mitra-surabaya', 'mitra-gmg', 'Distributor Prinsipal Perangkat & Print Jawa Timur', 'mitra_strategis', 'Distribusi IT & Managed Print', 'Kota Surabaya', 'Jl. Rungkut Industri Raya No. 25, Blok C-4, RT 003 / RW 006, Desa/Kel. Kali Rungkut, Kec. Rungkut, Kota Surabaya, Jawa Timur 60293', '35', 'Jawa Timur', '3578', 'Kota Surabaya', '3578070', 'Rungkut', '3578070006', 'Kali Rungkut', 'Jl. Rungkut Industri Raya No. 25, Blok C-4', '003', '006', '60293', 'Irwan Setiawan (Regional Partner Lead)', 'https://printit-jatim.co.id', '62318437720', '6281131842200', 'partner@printit-jatim.co.id', 'Irwan Setiawan', 'Regional Partner Lead', '6281131842299', 'irwan@printit-jatim.co.id', 'gmg_technology', 'mitra_siap', 320, -7.32688, 112.76214, 'Mitra dukungan ketersediaan stok mesin MFP, toner OEM, dan teknisi SLA wilayah Jawa Timur.', 'Harry Manaek Gultom', '2026-12-06T09:00:00.000Z', '2026-12-11T08:45:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  nama_lokasi = excluded.nama_lokasi,
  kategori = excluded.kategori,
  industri = excluded.industri,
  kota_provinsi = excluded.kota_provinsi,
  alamat_singkat = excluded.alamat_singkat,
  provinsi_id = excluded.provinsi_id,
  provinsi = excluded.provinsi,
  kota_kab_id = excluded.kota_kab_id,
  kota_kab = excluded.kota_kab,
  kecamatan_id = excluded.kecamatan_id,
  kecamatan = excluded.kecamatan,
  desa_kelurahan_id = excluded.desa_kelurahan_id,
  desa_kelurahan = excluded.desa_kelurahan,
  detail_jalan = excluded.detail_jalan,
  rt = excluded.rt,
  rw = excluded.rw,
  kode_pos = excluded.kode_pos,
  kontak_pic_ringkas = excluded.kontak_pic_ringkas,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  divisi_minat = excluded.divisi_minat,
  status_pipeline = excluded.status_pipeline,
  estimasi_nilai_juta_rp = excluded.estimasi_nilai_juta_rp,
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  catatan_lapangan = excluded.catatan_lapangan,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;


-- Tabel: riwayat_klien (1 baris)
INSERT OR REPLACE INTO riwayat_klien (id, mitra_id, id_klien, judul, detail, kategori, tanggal, respon, oleh_nama, dibuat_pada) VALUES ('rwk-seed-001', 'mitra-gmg', 'geo-seed-kantor-gmg', 'Follow-up Ekspansi Sewa MFP', 'Penjadwalan presentasi perbandingan biaya sewa mesin MFP A3 untuk gudang pusat.', 'Tindak Lanjut Klien', '2026-12-10', 'Menunggu konfirmasi jadwal dari tim GA.', 'Harry Manaek Gultom', '2026-12-10T09:00:00.000Z');

-- Tabel: dokumen_terkirim_klien (0 baris)
-- (Belum ada data awal default untuk tabel ini; siap diisi langsung di sini.)
