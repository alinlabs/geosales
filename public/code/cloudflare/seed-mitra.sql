-- ============================================================================
-- SEED DATA: mitra
-- PT Galaksi Mitra Gemilang (GMG) — Cloudflare D1 / SQLite (Multi-Tenant)
-- Berkas pasangan JSON: public/code/test/mitra.json
-- Langsung siap pakai tanpa file migrasi terpisah (seluruh kolom terbaru
-- termasuk mitra_id sudah langsung ada di file seed ini).
-- ============================================================================

PRAGMA foreign_keys = ON;
-- Tabel: mitra (5 baris)
INSERT INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, folder_id_management, folder_id_sales, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, garis_lintang, garis_bujur, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('mitra-gmg', 'mitra-gmg', 'perusahaan_klien', 'GMG', NULL, NULL, 'PT Galaksi Mitra Gemilang (GMG)', 'Perusahaan Induk Ekosistem Platform', 'perusahaan_induk', 'prioritas', 'Kota Jakarta Selatan', '31', 'DKI Jakarta', '3171', 'Kota Jakarta Selatan', NULL, NULL, NULL, NULL, 'Jakarta Selatan, DKI Jakarta', NULL, NULL, NULL, -6.2615, 106.8106, 'https://official.geosales.my.id', '622100000000', '6281100000000', 'pt.gmg.id@gmail.com', 'Harry Manaek Gultom', 'Direktur Utama', '6281100000000', 'pt.gmg.id@gmail.com', '6281100000000 / pt.gmg.id@gmail.com', 'Tenant induk PT Galaksi Mitra Gemilang. Atur folder_id_management dan folder_id_sales pada tab Mitra Perusahaan untuk mengisolasi Google Drive.', 'Sistem GMG', '2026-12-01T08:00:00.000Z', '2026-12-24T07:26:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  jenis_mitra = excluded.jenis_mitra,
  kode_mitra = excluded.kode_mitra,
  folder_id_management = excluded.folder_id_management,
  folder_id_sales = excluded.folder_id_sales,
  nama_mitra = excluded.nama_mitra,
  kategori_utama = excluded.kategori_utama,
  tingkat_kemitraan = excluded.tingkat_kemitraan,
  status_kerjasama = excluded.status_kerjasama,
  kota_negara = excluded.kota_negara,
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
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  kontak_ringkas = excluded.kontak_ringkas,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, folder_id_management, folder_id_sales, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, garis_lintang, garis_bujur, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('prc-seed-indocore-display', 'mitra-gmg', 'prinsipal', NULL, NULL, NULL, 'PT IndoCore Display & OEM Factory', 'Manufaktur Perangkat Elektronik & OEM', 'oem_factory', 'prioritas', 'Kota Bekasi', '32', 'Jawa Barat', '3275', 'Kota Bekasi', '3275030', 'Bantargebang', '3275030004', 'Bantargebang', 'Jl. Raya Narogong Km. 11, Kawasan Perakitan SKD Blok D No. 5', '002', '006', '17151', -6.3112, 106.9885, 'https://indocore-oem.example.co.id', '622182403310', '6281190247700', 'sales@indocore-oem.co.id', 'Hendra Wijaya', 'Key Account Director OEM', '6281190247711', 'hendra@indocore-oem.co.id', '6281190247711 / hendra@indocore-oem.co.id', 'Mitra manufaktur utama untuk Interactive Flat Panel (IFP) dan PC All-in-One dukungan TKDN & White Label merek GMG.', 'Harry Manaek Gultom', '2026-11-12T08:00:00.000Z', '2026-12-10T14:30:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  jenis_mitra = excluded.jenis_mitra,
  kode_mitra = excluded.kode_mitra,
  folder_id_management = excluded.folder_id_management,
  folder_id_sales = excluded.folder_id_sales,
  nama_mitra = excluded.nama_mitra,
  kategori_utama = excluded.kategori_utama,
  tingkat_kemitraan = excluded.tingkat_kemitraan,
  status_kerjasama = excluded.status_kerjasama,
  kota_negara = excluded.kota_negara,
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
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  kontak_ringkas = excluded.kontak_ringkas,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, folder_id_management, folder_id_sales, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, garis_lintang, garis_bujur, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('prc-seed-netsphere-dist', 'mitra-gmg', 'prinsipal', NULL, NULL, NULL, 'PT NetSphere Teknologi Indonesia', 'Teknologi Informasi & Infrastruktur Jaringan', 'distributor_resmi', 'aktif', 'Kota Jakarta Selatan', '31', 'DKI Jakarta', '3171', 'Kota Jakarta Selatan', '3171060', 'Kebayoran Baru', '3171060010', 'Senayan', 'Jl. Jend. Sudirman Kav. 52-53, Equity Tower Lt. 14', '005', '003', '12190', -6.2249, 106.8087, 'https://netsphere.example.co.id', '622151509800', '6281377215500', 'partner@netsphere-id.co.id', 'Ratna Kusuma', 'Channel Sales Manager', '6281377215509', 'ratna.k@netsphere-id.co.id', '6281377215509 / ratna.k@netsphere-id.co.id', 'Distributor resmi perangkat jaringan enterprise, firewall UTM, dan rack server dengan dukungan registrasi deal (deal-reg).', 'Harry Manaek Gultom', '2026-11-18T09:15:00.000Z', '2026-12-09T11:20:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  jenis_mitra = excluded.jenis_mitra,
  kode_mitra = excluded.kode_mitra,
  folder_id_management = excluded.folder_id_management,
  folder_id_sales = excluded.folder_id_sales,
  nama_mitra = excluded.nama_mitra,
  kategori_utama = excluded.kategori_utama,
  tingkat_kemitraan = excluded.tingkat_kemitraan,
  status_kerjasama = excluded.status_kerjasama,
  kota_negara = excluded.kota_negara,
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
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  kontak_ringkas = excluded.kontak_ringkas,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, folder_id_management, folder_id_sales, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, garis_lintang, garis_bujur, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('prc-seed-printpro-mps', 'mitra-gmg', 'prinsipal', NULL, NULL, NULL, 'PT PrintPro Mesinindo Utama', 'Perangkat Cetak & Managed Print', 'authorized_partner', 'aktif', 'Kota Tangerang', '36', 'Banten', '3671', 'Kota Tangerang', '3671031', 'Karawaci', '3671031001', 'Karawaci Baru', 'Jl. Imam Bonjol No. 102, Ruko Pinangsia Blok A-3', '004', '001', '15116', -6.2089, 106.6176, 'https://printpro-mps.example.co.id', '622155764410', '6281566401180', 'info@printpro.co.id', 'Darmawan Halim', 'B2B Fleet Manager', '6281566401182', 'darmawan@printpro.co.id', '6281566401182 / darmawan@printpro.co.id', 'Penyedia unit mesin cetak korporat A3 berwarna, kontrak sewa per klik (click-charge), serta suku cadang & toner resmi.', 'Harry Manaek Gultom', '2026-11-24T10:00:00.000Z', '2026-12-08T16:10:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  jenis_mitra = excluded.jenis_mitra,
  kode_mitra = excluded.kode_mitra,
  folder_id_management = excluded.folder_id_management,
  folder_id_sales = excluded.folder_id_sales,
  nama_mitra = excluded.nama_mitra,
  kategori_utama = excluded.kategori_utama,
  tingkat_kemitraan = excluded.tingkat_kemitraan,
  status_kerjasama = excluded.status_kerjasama,
  kota_negara = excluded.kota_negara,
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
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  kontak_ringkas = excluded.kontak_ringkas,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;

INSERT INTO mitra (id, mitra_id, jenis_mitra, kode_mitra, folder_id_management, folder_id_sales, nama_mitra, kategori_utama, tingkat_kemitraan, status_kerjasama, kota_negara, provinsi_id, provinsi, kota_kab_id, kota_kab, kecamatan_id, kecamatan, desa_kelurahan_id, desa_kelurahan, detail_jalan, rt, rw, kode_pos, garis_lintang, garis_bujur, situs_web, telepon_perusahaan, whatsapp_perusahaan, email_perusahaan, nama_pic, jabatan_pic, whatsapp_pic, email_pic, kontak_ringkas, catatan_umum, dibuat_oleh_nama, dibuat_pada, diperbarui_pada)
VALUES ('prc-seed-karya-cetak', 'mitra-gmg', 'prinsipal', NULL, NULL, NULL, 'CV Graha Grafika & Packaging Presisi', 'Percetakan & Kemasan Komersial', 'supplier_langsung', 'lead', 'Kota Jakarta Barat', '31', 'DKI Jakarta', '3174', 'Kota Jakarta Barat', '3174020', 'Kebon Jeruk', '3174020004', 'Kebon Jeruk', 'Jl. Panjang Arteri Kelapa Dua No. 41, Gudang Percetakan Unit 2', '006', '004', '11530', -6.2073, 106.7689, NULL, '622153652219', '6281733908840', 'order@grahagrafika.id', 'Yohanes Prasetyo', 'Kepala Produksi', '6281733908840', 'produksi@grahagrafika.id', '6281733908840 / produksi@grahagrafika.id', 'Vendor produksi cetak offset, kemasan dus custom, dan material akrilik laser-cut untuk proyek RuangKarya by GMG.', 'Harry Manaek Gultom', '2026-12-01T13:00:00.000Z', '2026-12-06T15:00:00.000Z')
ON CONFLICT(id) DO UPDATE SET
  mitra_id = excluded.mitra_id,
  jenis_mitra = excluded.jenis_mitra,
  kode_mitra = excluded.kode_mitra,
  folder_id_management = excluded.folder_id_management,
  folder_id_sales = excluded.folder_id_sales,
  nama_mitra = excluded.nama_mitra,
  kategori_utama = excluded.kategori_utama,
  tingkat_kemitraan = excluded.tingkat_kemitraan,
  status_kerjasama = excluded.status_kerjasama,
  kota_negara = excluded.kota_negara,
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
  garis_lintang = excluded.garis_lintang,
  garis_bujur = excluded.garis_bujur,
  situs_web = excluded.situs_web,
  telepon_perusahaan = excluded.telepon_perusahaan,
  whatsapp_perusahaan = excluded.whatsapp_perusahaan,
  email_perusahaan = excluded.email_perusahaan,
  nama_pic = excluded.nama_pic,
  jabatan_pic = excluded.jabatan_pic,
  whatsapp_pic = excluded.whatsapp_pic,
  email_pic = excluded.email_pic,
  kontak_ringkas = excluded.kontak_ringkas,
  catatan_umum = excluded.catatan_umum,
  dibuat_oleh_nama = excluded.dibuat_oleh_nama,
  diperbarui_pada = excluded.diperbarui_pada;


-- Tabel: produk_mitra (7 baris)
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-indocore-ifp75', 'mitra-gmg', 'prc-seed-indocore-display', 'IFP Smart Board 75" 4K Android + OPS i5', 'IC-IFP75-PRO', 'it_produk', 'IT Produk (PC AIO & IFP)', 'Unit', 1, 24500000, 32500000, 'Garansi 3 Tahun On-Site Jabodetabek', 'Panel 4K Anti-Glare
Toughened Glass 4mm
RAM 8GB / 128GB
Kamera & Mic Array terintegrasi', 1, 'Harry Manaek Gultom', '2026-12-10T14:30:00.000Z');
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-indocore-aio24', 'mitra-gmg', 'prc-seed-indocore-display', 'PC All-in-One 23.8" Core i5 Gen-13 / 16GB / 512GB NVMe', 'IC-AIO24-I5', 'it_produk', 'Perangkat Kerja Korporat', 'Unit', 5, 7450000, 9800000, 'Garansi 2 Tahun Sparepart & Service', 'Layar IPS FHD 23.8"
Dual LAN / Wi-Fi 6
Dukungan sertifikasi TKDN >40% via perakitan lokal', 1, 'Harry Manaek Gultom', '2026-12-03T10:00:00.000Z');
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-netsphere-rack2u', 'mitra-gmg', 'prc-seed-netsphere-dist', 'Rack Server 2U Xeon Silver 64GB ECC + 4x 1.92TB SSD', 'NS-SRV-2U64', 'it_produk', 'Server & Data Center', 'Unit', 1, 42000000, 53500000, 'Garansi 3 Tahun Next Business Day', 'Dual PSU Redundant 800W
Hardware RAID Controller
Rail Kit termasuk', 1, 'Harry Manaek Gultom', '2026-12-09T11:20:00.000Z');
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-netsphere-sdwan', 'mitra-gmg', 'prc-seed-netsphere-dist', 'Gateway Firewall & SD-WAN Multi-Branch (Lisensi 1 Thn)', 'NS-FW-SDWAN100', 'it_produk', 'Jaringan & Keamanan Siber', 'Paket', 2, 11200000, 14900000, 'Support NOC 24/7 + Replace Unit 1x24 Jam', 'Throughput IPS 2.4 Gbps
Dukungan Dual ISP Failover
VPN IPsec 100 tunnels', 1, 'Harry Manaek Gultom', '2026-11-28T13:00:00.000Z');
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-printpro-a3mfp', 'mitra-gmg', 'prc-seed-printpro-mps', 'Mesin Printing A3 Color Baru 35 ppm (Plus Garansi)', 'PP-A3C-3500', 'printing_toner', 'Printing & Toner', 'Unit', 1, 29500000, 37000000, 'Kontrak Teknisi & Consumable 12 Bulan', 'Print/Copy/Scan Duplex A3, 2 Paper Tray, Network + Mobile Print ready.', 1, 'Harry Manaek Gultom', '2026-12-08T16:10:00.000Z');
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-printpro-sewa', 'mitra-gmg', 'prc-seed-printpro-mps', 'Mesin Printing A3 Rekondisi/Bekas + Paket Toner Awal', 'PP-USED-A3M', 'printing_toner', 'Printing & Toner', 'Unit', 1, 12500000, 16800000, 'Garansi Servis 6 Bulan + Pasokan Toner Siap Pakai', 'Unit rekondisi teruji, sudah termasuk 1 set toner hitam/warna siap pakai.', 1, 'Harry Manaek Gultom', '2026-11-24T10:00:00.000Z');
INSERT OR REPLACE INTO produk_mitra (id, mitra_id, id_mitra, nama_produk, kode_sku, spesialisasi, kategori_produk, satuan, minimal_order, harga_mitra_rp, harga_jual_rp, garansi_sla, spesifikasi, aktif, diperbarui_oleh_nama, diperbarui_pada) VALUES ('prd-grafika-box', 'mitra-gmg', 'prc-seed-karya-cetak', 'Cetak Kemasan Ivory 350gr Laminasi Doff (Min 1.000 Pcs)', 'GG-BOX-1K', 'cetakan', 'Cetakan & Packaging', 'Paket (1.000 pcs)', 1, 3600000, 4950000, 'Lead Time Produksi 7 Hari Kerja', 'Cetak full color 4/0, pond custom, termasuk biaya cetak proof warna 1x.', 1, 'Harry Manaek Gultom', '2026-12-06T15:00:00.000Z');

-- Tabel: riwayat_mitra (9 baris)
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-indocore-3', 'mitra-gmg', 'prc-seed-indocore-display', 'pembaruan_harga', '2026-12-10', 'Pembaruan harga batch Q1 2027: IFP 75"', 'Diskon tier mitra OEM untuk komitmen minimum 10 unit/kuartal: harga modal turun dari Rp 25.800.000 menjadi Rp 24.500.000.', 'Disetujui berlaku mulai PO Januari 2027.', NULL, 'IFP Smart Board 75" 4K Android + OPS i5', 25800000, 24500000, NULL, NULL, 'Harry Manaek Gultom', '2026-12-10T14:30:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-indocore-2', 'mitra-gmg', 'prc-seed-indocore-display', 'status_kemitraan', '2026-12-03', 'Penandatanganan MOU White Label & TKDN', 'MOU kerja sama pengadaan OEM dan hak pencantuman merek lokal pada unit IFP serta PC AIO resmi berlaku hingga Desember 2027.', 'Dokumen final sudah ditandatangani kedua pihak.', NULL, NULL, NULL, NULL, 'aktif', 'prioritas', 'Harry Manaek Gultom', '2026-12-03T10:00:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-indocore-1', 'mitra-gmg', 'prc-seed-indocore-display', 'pendaftaran', '2026-11-12', 'Onboarding Principal & Audit Pabrik Bekasi', 'Verifikasi lini perakitan SKD di Bekasi dan uji sampel unit demo IFP 75" selesai dilakukan tim teknis GMG.', 'Layak masuk sebagai mitra OEM utama.', NULL, NULL, NULL, NULL, NULL, 'aktif', 'Harry Manaek Gultom', '2026-11-12T08:00:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-netsphere-2', 'mitra-gmg', 'prc-seed-netsphere-dist', 'pembelian_po', '2026-12-09', 'Deal Registration & Quote Server Proyek Logistik', 'Registrasi proyek disetujui NetSphere dengan proteksi harga partner khusus untuk kebutuhan 2 unit Rack Server 2U.', 'Deal-reg aktif 90 hari, stok siap kirim.', NULL, 'Rack Server 2U Xeon Silver 64GB ECC + 4x 1.92TB SSD', NULL, 42000000, NULL, NULL, 'Harry Manaek Gultom', '2026-12-09T11:20:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-netsphere-1', 'mitra-gmg', 'prc-seed-netsphere-dist', 'pendaftaran', '2026-11-18', 'Registrasi Authorized Reseller GMG', 'Kelengkapan NPWP & akta perusahaan disetujui; GMG memperoleh akses portal harga partner & TOP 14 hari untuk proyek korporat.', 'Akun partner resmi sudah aktif.', NULL, NULL, NULL, NULL, NULL, 'aktif', 'Harry Manaek Gultom', '2026-11-18T09:15:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-printpro-2', 'mitra-gmg', 'prc-seed-printpro-mps', 'negosiasi', '2026-12-08', 'Skema Harga Mesin Printing Bekas & Toner Korporat', 'Disepakati pasokan unit printing rekondisi/bekas serta suplai toner rutin dengan harga modal kompetitif untuk klien GMG.', 'Kirim price list toner kompatibel per kuartal.', NULL, 'Mesin Printing A3 Rekondisi/Bekas + Paket Toner Awal', NULL, 12500000, NULL, NULL, 'Harry Manaek Gultom', '2026-12-08T16:10:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-printpro-1', 'mitra-gmg', 'prc-seed-printpro-mps', 'pendaftaran', '2026-11-24', 'Kemitraan Authorized Partner Printing & Toner', 'Kerjasama pasokan unit mesin printing baru/bekas serta toner untuk klien GMG Technology & RuangKarya.', 'Menyediakan garansi servis on-site Jabodetabek.', NULL, NULL, NULL, NULL, NULL, 'aktif', 'Harry Manaek Gultom', '2026-11-24T10:00:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-grafika-2', 'mitra-gmg', 'prc-seed-karya-cetak', 'negosiasi', '2026-12-06', 'Uji Sampel Warna & Ketebalan Kemasan F&B', 'Sampel cetak kemasan telah diterima; hasil laminasi doff sesuai standar dan siap diuji pada batch penawaran klien F&B.', 'Tunggu evaluasi harga untuk volume 3.000 pcs.', NULL, 'Cetak Kemasan Ivory 350gr Laminasi Doff (Min 1.000 Pcs)', NULL, 3600000, NULL, NULL, 'Harry Manaek Gultom', '2026-12-06T15:00:00.000Z');
INSERT OR REPLACE INTO riwayat_mitra (id, mitra_id, id_mitra, kategori, tanggal, judul, detail, respon, id_produk, nama_produk, harga_lama_rp, harga_baru_rp, status_lama, status_baru, oleh_nama, dibuat_pada) VALUES ('his-grafika-1', 'mitra-gmg', 'prc-seed-karya-cetak', 'pendaftaran', '2026-12-01', 'Pendaftaran Vendor Produksi Cetakan', 'Dimasukkan ke daftar evaluasi kapasitas mesin offset dan kesiapan pengiriman cepat area Jabodetabek.', 'Masih tahap kurasi kualitas & harga.', NULL, NULL, NULL, NULL, NULL, 'lead', 'Harry Manaek Gultom', '2026-12-01T13:00:00.000Z');

-- Tabel: dokumen_terkirim_mitra (0 baris)
-- (Belum ada data awal default untuk tabel ini; siap diisi langsung di sini.)
