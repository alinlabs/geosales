import type { PelangganRecord } from '@/types/blueprint';

export const BLUEPRINT_PELANGGAN_SEED: readonly PelangganRecord[] = [
  {
    id: 'plg-seed-nusantara-logistik',
    namaPelanggan: 'PT Nusantara Logistik Terpadu',
    industriPerusahaan: 'Logistik & Pergudangan',
    kontak: '0812-8490-3310 / procurement@nusantaralogistik.co.id',
    namaPic: 'Budi Santoso',
    jabatanPic: 'Head of Operations & IT',
    catatanUmum:
      'Memiliki 3 gudang distribusi di Jabodetabek & Karawang. Siklus pengadaan tahunan dibuka Q1.',
    createdByNama: 'Harry Manaek Gultom',
    createdAtIso: '2026-12-01T08:00:00.000Z',
    updatedAtIso: '2026-12-10T09:30:00.000Z',
    projects: {
      crm: {
        key: 'crm',
        status: 'proses',
        detailProgress:
          'Demo SMS (Sales Management System) hybrid selesai pada 8 Des. Tim operasional meminta penyesuaian integrasi tim sales offline dengan dashboard tracking armada online.',
        estimasiNilaiRp: 48_000_000,
        informasiPengguna: {
          namaProduk: 'Salesforce Essentials (Legacy)',
          provider: 'PT Cloud Mitra Asia',
          lamaKontrak: '12 bulan (berakhir Jun 2027)',
          estHargaRp: 54_000_000,
          updatedAtIso: '2026-12-08T10:00:00.000Z',
          updatedByNama: 'Harry Manaek Gultom',
        },
        updatedAtIso: '2026-12-10T09:30:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg1-crm-2',
            kegiatan: 'demo',
            status: 'proses',
            previousStatus: 'ditawarkan',
            detail:
              'Demo SMS (Sales Management System) hybrid selesai pada 8 Des. Tim operasional meminta penyesuaian integrasi tim sales offline dengan dashboard tracking armada online.',
            tanggalPenawaran: '2026-12-10',
            respon:
              'Tertarik lanjut uji coba; minta jadwal kunjungan sebelum negosiasi.',
            estimasiNilaiRp: 48_000_000,
            previousEstimasiNilaiRp: 45_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-10T09:30:00.000Z',
          },
          {
            id: 'log-plg1-crm-1',
            kegiatan: 'meeting',
            status: 'ditawarkan',
            previousStatus: 'belum',
            detail:
              'Presentasi awal solusi SMS hybrid (tim sales offline + sistem online) & laporan harian ke Bapak Budi Santoso.',
            tanggalPenawaran: '2026-12-02',
            respon:
              'Minta jadwal demo bersama tim gudang.',
            estimasiNilaiRp: 45_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-02T10:15:00.000Z',
          },
        ],
      },
      hris: {
        key: 'hris',
        status: 'disetujui',
        detailProgress:
          'PO ditandatangani untuk 120 karyawan shift gudang termasuk integrasi 3 mesin absensi biometrik.',
        estimasiNilaiRp: 62_000_000,
        updatedAtIso: '2026-12-09T14:20:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg1-hris-2',
            status: 'disetujui',
            previousStatus: 'proses',
            detail:
              'PO ditandatangani untuk 120 karyawan shift gudang termasuk integrasi 3 mesin absensi biometrik.',
            estimasiNilaiRp: 62_000_000,
            previousEstimasiNilaiRp: 64_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-09T14:20:00.000Z',
          },
          {
            id: 'log-plg1-hris-1',
            status: 'proses',
            previousStatus: 'ditawarkan',
            detail:
              'Uji coba format absensi 3 shift & perhitungan lembur disetujui HRD; masuk tahap finalisasi harga tahunan.',
            estimasiNilaiRp: 64_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-04T11:10:00.000Z',
          },
        ],
      },
      finance: {
        key: 'finance',
        status: 'ditawarkan',
        detailProgress:
          'Quotation DMS (Digital Management System) kustom mencakup modul CRM, Finance & operasional gudang dikirim; menunggu review Direktur Keuangan.',
        estimasiNilaiRp: 38_000_000,
        updatedAtIso: '2026-12-07T11:00:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg1-fin-1',
            kegiatan: 'penawaran',
            status: 'ditawarkan',
            detail:
              'Quotation DMS (Digital Management System) kustom mencakup modul CRM, Finance & operasional gudang dikirim; menunggu review Direktur Keuangan.',
            tanggalPenawaran: '2026-12-07',
            respon: 'Menunggu review Direktur Keuangan.',
            estimasiNilaiRp: 38_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-07T11:00:00.000Z',
          },
        ],
      },
      it_produk: {
        key: 'it_produk',
        status: 'disetujui',
        detailProgress:
          'Pengadaan 12 unit PC All In One (opsi TKDN) untuk admin gudang dan 2 unit Interactive Flat Panel (IFP) ruang kontrol selesai disepakati.',
        estimasiNilaiRp: 145_000_000,
        updatedAtIso: '2026-12-08T16:45:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg1-it-1',
            status: 'disetujui',
            detail:
              'Pengadaan 12 unit PC All In One (opsi TKDN) untuk admin gudang dan 2 unit Interactive Flat Panel (IFP) ruang kontrol selesai disepakati.',
            estimasiNilaiRp: 145_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-08T16:45:00.000Z',
          },
        ],
      },
      cetakan: {
        key: 'cetakan',
        status: 'ditolak',
        detailProgress:
          'Kebutuhan stiker barcode & label gudang saat ini masih diikat kontrak vendor cetak lokal hingga pertengahan 2027.',
        informasiPengguna: {
          namaProduk: 'Stiker Barcode Thermal & Label Gudang',
          provider: 'CV Sinar Grafika Bekasi',
          lamaKontrak: '12 bulan (hingga Jul 2027)',
          estHargaRp: 24_000_000,
          updatedAtIso: '2026-12-05T13:10:00.000Z',
          updatedByNama: 'Harry Manaek Gultom',
        },
        updatedAtIso: '2026-12-05T13:10:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg1-cet-1',
            kegiatan: 'follow_up',
            status: 'ditolak',
            detail:
              'Kebutuhan stiker barcode & label gudang saat ini masih diikat kontrak vendor cetak lokal hingga pertengahan 2027.',
            tanggalPenawaran: '2026-12-05',
            respon:
              'Kontrak vendor berjalan s/d Jul 2027.',
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-05T13:10:00.000Z',
          },
        ],
      },
      printing_mesin: {
        key: 'printing_mesin',
        status: 'proses',
        detailProgress:
          'Survei volume cetak surat jalan selesai (rata-rata 8.500 lembar/bulan). Sedang finalisasi penawaran 2 unit mesin printing rekondisi/bekas plus suplai toner rutin.',
        estimasiNilaiRp: 36_000_000,
        informasiPengguna: {
          namaProduk: '2x Mesin MFP A3 Monochrome + Toner',
          provider: 'PT Mitra Print Nusantara',
          lamaKontrak: '24 bulan',
          estHargaRp: 42_000_000,
          updatedAtIso: '2026-12-10T08:15:00.000Z',
          updatedByNama: 'Harry Manaek Gultom',
        },
        updatedAtIso: '2026-12-10T08:15:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg1-pm-1',
            status: 'proses',
            detail:
              'Survei volume cetak surat jalan selesai (rata-rata 8.500 lembar/bulan). Sedang finalisasi penawaran 2 unit mesin printing rekondisi/bekas plus suplai toner rutin.',
            tanggalPenawaran: '2026-12-10',
            respon:
              'Positif — sedang membandingkan harga unit baru vs bekas dan paket toner bulanan.',
            estimasiNilaiRp: 36_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-10T08:15:00.000Z',
          },
        ],
      },
    },
  },
  {
    id: 'plg-seed-yayasan-pelita',
    namaPelanggan: 'Yayasan Pendidikan Pelita Bangsa',
    industriPerusahaan: 'Pendidikan (Sekolah & Kampus)',
    kontak: '0811-9034-772 / sarpras@pelitabangsa.sch.id',
    namaPic: 'Ratna Wijaya',
    jabatanPic: 'Manajer Sarana & Prasarana',
    catatanUmum:
      'Mengelola 2 gedung sekolah terpadu di Bekasi. Fokus modernisasi ruang kelas digital.',
    createdByNama: 'Harry Manaek Gultom',
    createdAtIso: '2026-11-26T09:00:00.000Z',
    updatedAtIso: '2026-12-09T11:20:00.000Z',
    projects: {
      crm: {
        key: 'crm',
        status: 'ditawarkan',
        detailProgress:
          'Penawaran SMS hybrid (tim sales/promosi penerimaan siswa + sistem follow-up online orang tua) dikirimkan via email resmi yayasan.',
        estimasiNilaiRp: 32_000_000,
        updatedAtIso: '2026-12-04T10:00:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg2-crm-1',
            status: 'ditawarkan',
            detail:
              'Penawaran SMS hybrid (tim sales/promosi penerimaan siswa + sistem follow-up online orang tua) dikirimkan via email resmi yayasan.',
            estimasiNilaiRp: 32_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-04T10:00:00.000Z',
          },
        ],
      },
      hris: {
        key: 'hris',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: '2026-11-26T09:00:00.000Z',
        updatedByNama: null,
        riwayat: [],
      },
      finance: {
        key: 'finance',
        status: 'ditolak',
        detailProgress:
          'Yayasan sudah menggunakan sistem SPP terintegrasi bank daerah dan belum berencana mengganti dalam waktu dekat.',
        informasiPengguna: {
          namaProduk: 'SIM Keuangan Sekolah & SPP',
          provider: 'PT EduTek Nusantara',
          lamaKontrak: '36 bulan (berjalan)',
          estHargaRp: 45_000_000,
          updatedAtIso: '2026-12-03T15:00:00.000Z',
          updatedByNama: 'Harry Manaek Gultom',
        },
        updatedAtIso: '2026-12-03T15:00:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg2-fin-1',
            status: 'ditolak',
            detail:
              'Yayasan sudah menggunakan sistem SPP terintegrasi bank daerah dan belum berencana mengganti dalam waktu dekat.',
            tanggalPenawaran: '2026-12-03',
            respon:
              'Ditolak sementara karena masih terintegrasi dengan bank daerah dan belum ada rencana migrasi.',
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-03T15:00:00.000Z',
          },
        ],
      },
      it_produk: {
        key: 'it_produk',
        status: 'proses',
        detailProgress:
          'Pengadaan 6 unit Interactive Flat Panel (IFP) 75 inci (opsi TKDN) + 8 unit PC All In One ruang lab tahap negosiasi termin pembayaran 2 tahap.',
        estimasiNilaiRp: 210_000_000,
        updatedAtIso: '2026-12-09T11:20:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg2-it-2',
            status: 'proses',
            previousStatus: 'ditawarkan',
            detail:
              'Pengadaan 6 unit Interactive Flat Panel (IFP) 75 inci (opsi TKDN) + 8 unit PC All In One ruang lab tahap negosiasi termin pembayaran 2 tahap.',
            estimasiNilaiRp: 210_000_000,
            previousEstimasiNilaiRp: 225_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-09T11:20:00.000Z',
          },
          {
            id: 'log-plg2-it-1',
            status: 'ditawarkan',
            previousStatus: 'belum',
            detail:
              'Presentasi demo unit IFP 75 inci di ruang rapat yayasan; tim sarpras meminta penawaran bundel bracket & instalasi.',
            estimasiNilaiRp: 225_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-01T14:00:00.000Z',
          },
        ],
      },
      cetakan: {
        key: 'cetakan',
        status: 'disetujui',
        detailProgress:
          'Order cetak buku tahunan, brosur PPDB, dan huruf timbul akrilik gerbang utama sudah masuk jadwal produksi RuangKarya.',
        estimasiNilaiRp: 42_000_000,
        updatedAtIso: '2026-12-06T14:15:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg2-cet-1',
            status: 'disetujui',
            detail:
              'Order cetak buku tahunan, brosur PPDB, dan huruf timbul akrilik gerbang utama sudah masuk jadwal produksi RuangKarya.',
            estimasiNilaiRp: 42_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-06T14:15:00.000Z',
          },
        ],
      },
      printing_mesin: {
        key: 'printing_mesin',
        status: 'ditawarkan',
        detailProgress:
          'Penawaran 2 unit mesin printing baru & bekas plus paket toner ruang tata usaha dan penggandaan soal ujian sudah dikirim ke Ibu Ratna.',
        estimasiNilaiRp: 28_000_000,
        updatedAtIso: '2026-12-08T09:40:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg2-pm-1',
            status: 'ditawarkan',
            detail:
              'Penawaran 2 unit mesin printing baru & bekas plus paket toner ruang tata usaha dan penggandaan soal ujian sudah dikirim ke Ibu Ratna.',
            estimasiNilaiRp: 28_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-08T09:40:00.000Z',
          },
        ],
      },
    },
  },
  {
    id: 'plg-seed-surya-manufaktur',
    namaPelanggan: 'PT Surya Karya Manufaktur',
    industriPerusahaan: 'Manufaktur Komponen Otomotif',
    kontak: '0813-7721-5409 / ga.it@suryakarya.co.id',
    namaPic: 'Hendra Gunawan',
    jabatanPic: 'Plant & GA Manager',
    catatanUmum:
      'Pabrik di Cikarang dengan 280 karyawan. Membutuhkan kepatuhan faktur pajak PKP dan dukungan SLA onsite.',
    createdByNama: 'Harry Manaek Gultom',
    createdAtIso: '2026-11-28T07:30:00.000Z',
    updatedAtIso: '2026-12-11T10:05:00.000Z',
    projects: {
      crm: {
        key: 'crm',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: '2026-11-28T07:30:00.000Z',
        updatedByNama: null,
        riwayat: [],
      },
      hris: {
        key: 'hris',
        status: 'proses',
        detailProgress:
          'Uji coba perhitungan lembur 3 shift pabrik & ekspor slip gaji sedang dievaluasi tim HR pabrik.',
        estimasiNilaiRp: 85_000_000,
        informasiPengguna: {
          namaProduk: 'Talenta Enterprise',
          provider: 'Mekari',
          lamaKontrak: '12 bulan',
          estHargaRp: 108_000_000,
          updatedAtIso: '2026-12-11T10:05:00.000Z',
          updatedByNama: 'Harry Manaek Gultom',
        },
        updatedAtIso: '2026-12-11T10:05:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg3-hris-1',
            status: 'proses',
            detail:
              'Uji coba perhitungan lembur 3 shift pabrik & ekspor slip gaji sedang dievaluasi tim HR pabrik.',
            tanggalPenawaran: '2026-12-11',
            respon:
              'Sedang evaluasi kecocokan formula lembur shift malam dibandingkan sistem lama.',
            estimasiNilaiRp: 85_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-11T10:05:00.000Z',
          },
        ],
      },
      finance: {
        key: 'finance',
        status: 'proses',
        detailProgress:
          'Diskusi kebutuhan DMS (Digital Management System) kustom mencakup pelaporan produksi, kontrol kas kecil, dan modul operasional antar divisi.',
        estimasiNilaiRp: 55_000_000,
        updatedAtIso: '2026-12-09T13:30:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg3-fin-1',
            status: 'proses',
            detail:
              'Diskusi kebutuhan DMS (Digital Management System) kustom mencakup pelaporan produksi, kontrol kas kecil, dan modul operasional antar divisi.',
            estimasiNilaiRp: 55_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-09T13:30:00.000Z',
          },
        ],
      },
      it_produk: {
        key: 'it_produk',
        status: 'ditawarkan',
        detailProgress:
          'Proposal pengadaan 1 unit rack server + firewall NGFW + 16 titik CCTV IP area produksi sudah dikirim.',
        estimasiNilaiRp: 175_000_000,
        updatedAtIso: '2026-12-10T15:20:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg3-it-1',
            status: 'ditawarkan',
            detail:
              'Proposal pengadaan 1 unit rack server + firewall NGFW + 16 titik CCTV IP area produksi sudah dikirim.',
            estimasiNilaiRp: 175_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-10T15:20:00.000Z',
          },
        ],
      },
      cetakan: {
        key: 'cetakan',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: '2026-11-28T07:30:00.000Z',
        updatedByNama: null,
        riwayat: [],
      },
      printing_mesin: {
        key: 'printing_mesin',
        status: 'disetujui',
        detailProgress:
          'Pembelian 3 unit mesin printing baru + 1 paket suplai toner tahunan untuk departemen QC disetujui.',
        estimasiNilaiRp: 64_000_000,
        updatedAtIso: '2026-12-07T16:00:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg3-pm-1',
            status: 'disetujui',
            detail:
              'Pembelian 3 unit mesin printing baru + 1 paket suplai toner tahunan untuk departemen QC disetujui.',
            estimasiNilaiRp: 64_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-07T16:00:00.000Z',
          },
        ],
      },
    },
  },
  {
    id: 'plg-seed-kopi-ruang',
    namaPelanggan: 'Kopi Ruang & Kuliner Group',
    industriPerusahaan: 'F&B & Ritel Multi-Cabang',
    kontak: '0818-4510-2299 / ekspansi@kopiruang.id',
    namaPic: 'Dimas Pratama',
    jabatanPic: 'Director of Expansion',
    catatanUmum:
      'Membuka 4 outlet baru di Jakarta Selatan & Tangerang pada Q1 2027. Pintu masuk melalui RuangKarya.',
    createdByNama: 'Harry Manaek Gultom',
    createdAtIso: '2026-12-01T11:00:00.000Z',
    updatedAtIso: '2026-12-11T15:10:00.000Z',
    projects: {
      crm: {
        key: 'crm',
        status: 'ditawarkan',
        detailProgress:
          'Penawaran SMS hybrid (tim sales promo outlet + sistem online loyalitas member & pelacakan komplain) dikirimkan untuk pertimbangan Q1.',
        estimasiNilaiRp: 29_000_000,
        updatedAtIso: '2026-12-08T10:30:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg4-crm-1',
            status: 'ditawarkan',
            detail:
              'Penawaran SMS hybrid (tim sales promo outlet + sistem online loyalitas member & pelacakan komplain) dikirimkan untuk pertimbangan Q1.',
            estimasiNilaiRp: 29_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-08T10:30:00.000Z',
          },
        ],
      },
      hris: {
        key: 'hris',
        status: 'ditawarkan',
        detailProgress:
          'Proposal HRIS jadwal shift barista & absensi geolokasi dikirim bersama paket pembukaan cabang baru.',
        estimasiNilaiRp: 24_000_000,
        updatedAtIso: '2026-12-08T10:45:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg4-hris-1',
            status: 'ditawarkan',
            detail:
              'Proposal HRIS jadwal shift barista & absensi geolokasi dikirim bersama paket pembukaan cabang baru.',
            estimasiNilaiRp: 24_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-08T10:45:00.000Z',
          },
        ],
      },
      finance: {
        key: 'finance',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: '2026-12-01T11:00:00.000Z',
        updatedByNama: null,
        riwayat: [],
      },
      it_produk: {
        key: 'it_produk',
        status: 'proses',
        detailProgress:
          'Cross-selling dari pekerjaan interior: survei titik Wi-Fi, CCTV 4 kamera/outlet, dan perangkat POS selesai dilakukan.',
        estimasiNilaiRp: 76_000_000,
        updatedAtIso: '2026-12-11T15:10:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg4-it-1',
            status: 'proses',
            detail:
              'Cross-selling dari pekerjaan interior: survei titik Wi-Fi, CCTV 4 kamera/outlet, dan perangkat POS selesai dilakukan.',
            estimasiNilaiRp: 76_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-11T15:10:00.000Z',
          },
        ],
      },
      cetakan: {
        key: 'cetakan',
        status: 'disetujui',
        detailProgress:
          'SPK disetujui untuk produksi huruf timbul LED neon box 4 outlet, menu board akrilik, dan packaging sleeve cup.',
        estimasiNilaiRp: 95_000_000,
        updatedAtIso: '2026-12-10T16:20:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg4-cet-2',
            status: 'disetujui',
            previousStatus: 'proses',
            detail:
              'SPK disetujui untuk produksi huruf timbul LED neon box 4 outlet, menu board akrilik, dan packaging sleeve cup.',
            estimasiNilaiRp: 95_000_000,
            previousEstimasiNilaiRp: 98_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-10T16:20:00.000Z',
          },
          {
            id: 'log-plg4-cet-1',
            status: 'proses',
            previousStatus: 'ditawarkan',
            detail:
              'Revisi mock-up warna lampu neon box & sampel bahan kertas packaging cup dikirim ke tim brand Kopi Ruang.',
            estimasiNilaiRp: 98_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-05T10:15:00.000Z',
          },
        ],
      },
      printing_mesin: {
        key: 'printing_mesin',
        status: 'ditolak',
        detailProgress:
          'Outlet tidak membutuhkan mesin cetak perkantoran; kebutuhan cetak di kantor pusat sudah tercukupi.',
        updatedAtIso: '2026-12-06T12:00:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg4-pm-1',
            status: 'ditolak',
            detail:
              'Outlet tidak membutuhkan mesin cetak perkantoran; kebutuhan cetak di kantor pusat sudah tercukupi.',
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-06T12:00:00.000Z',
          },
        ],
      },
    },
  },
  {
    id: 'plg-seed-klinik-medika',
    namaPelanggan: 'Jaringan Klinik Medika Sentosa',
    industriPerusahaan: 'Kesehatan & Layanan Klinik',
    kontak: '0812-6004-9188 / operasional@medikasentosa.co.id',
    namaPic: 'dr. Amelia Kusuma',
    jabatanPic: 'Operational Director',
    catatanUmum:
      'Memiliki 5 cabang klinik pratama. Memprioritaskan integrasi rekam administrasi dan kerapian cabang.',
    createdByNama: 'Harry Manaek Gultom',
    createdAtIso: '2026-12-03T09:00:00.000Z',
    updatedAtIso: '2026-12-11T09:15:00.000Z',
    projects: {
      crm: {
        key: 'crm',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: '2026-12-03T09:00:00.000Z',
        updatedByNama: null,
        riwayat: [],
      },
      hris: {
        key: 'hris',
        status: 'ditawarkan',
        detailProgress:
          'Presentasi jadwal jaga dokter, perawat, dan absensi biometrik 5 cabang dikirim melalui email dr. Amelia.',
        estimasiNilaiRp: 44_000_000,
        updatedAtIso: '2026-12-11T09:15:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg5-hris-1',
            status: 'ditawarkan',
            detail:
              'Presentasi jadwal jaga dokter, perawat, dan absensi biometrik 5 cabang dikirim melalui email dr. Amelia.',
            estimasiNilaiRp: 44_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-11T09:15:00.000Z',
          },
        ],
      },
      finance: {
        key: 'finance',
        status: 'proses',
        detailProgress:
          'Tim manajemen klinik meninjau DMS (Digital Management System) untuk konsolidasi operasional, administrasi cabang, dan rekap keuangan harian.',
        estimasiNilaiRp: 48_000_000,
        updatedAtIso: '2026-12-10T14:50:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg5-fin-1',
            status: 'proses',
            detail:
              'Tim manajemen klinik meninjau DMS (Digital Management System) untuk konsolidasi operasional, administrasi cabang, dan rekap keuangan harian.',
            estimasiNilaiRp: 48_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-10T14:50:00.000Z',
          },
        ],
      },
      it_produk: {
        key: 'it_produk',
        status: 'ditawarkan',
        detailProgress:
          'Penawaran pengadaan 10 unit PC All In One meja registrasi (opsi TKDN/OEM) + 2 unit Interactive Flat Panel (IFP) ruang edukasi pasien dikirim.',
        estimasiNilaiRp: 112_000_000,
        updatedAtIso: '2026-12-09T11:30:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg5-it-1',
            status: 'ditawarkan',
            detail:
              'Penawaran pengadaan 10 unit PC All In One meja registrasi (opsi TKDN/OEM) + 2 unit Interactive Flat Panel (IFP) ruang edukasi pasien dikirim.',
            estimasiNilaiRp: 112_000_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-09T11:30:00.000Z',
          },
        ],
      },
      cetakan: {
        key: 'cetakan',
        status: 'proses',
        detailProgress:
          'Finalisasi desain signage ruang poli, kartu pasien, dan stiker branding kaca depan untuk 2 cabang baru.',
        estimasiNilaiRp: 27_500_000,
        updatedAtIso: '2026-12-10T17:00:00.000Z',
        updatedByNama: 'Harry Manaek Gultom',
        riwayat: [
          {
            id: 'log-plg5-cet-1',
            status: 'proses',
            detail:
              'Finalisasi desain signage ruang poli, kartu pasien, dan stiker branding kaca depan untuk 2 cabang baru.',
            estimasiNilaiRp: 27_500_000,
            olehNama: 'Harry Manaek Gultom',
            createdAtIso: '2026-12-10T17:00:00.000Z',
          },
        ],
      },
      printing_mesin: {
        key: 'printing_mesin',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: '2026-12-03T09:00:00.000Z',
        updatedByNama: null,
        riwayat: [],
      },
    },
  },
];
