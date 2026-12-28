import type { DocumentTemplateDefinition } from './types';

export const BERITA_ACARA_TEMPLATES: readonly DocumentTemplateDefinition[] = [
  {
    id: 'bast',
    category: 'berita_acara',
    shortCode: 'BAST',
    label: 'Berita Acara Serah Terima',
    judulResmi: 'BERITA ACARA SERAH TERIMA (BAST)',
    description:
      'Dokumen formal serah terima hasil pekerjaan atau barang yang telah diperiksa dan diterima oleh kedua belah pihak.',
    nomorPrefix: 'BAST',
    defaultSertakanHarga: false,
    defaultSertakanPpn: false,
    fields: {
      referensiDokumen: true,
      ruangLingkup: true,
      pihakKedua: true,
      syaratKetentuan: true,
    },
    labels: {
      klienTujuan: 'Nama Perusahaan / Instansi (Pihak Kedua)',
      judulProyek: 'Nama Paket Pekerjaan / Pengadaan',
      isiUtama: 'Pernyataan Serah Terima',
      ruangLingkup: 'Daftar Kelengkapan / Hasil Pekerjaan (1 baris = 1 poin)',
    },
    defaults: {
      judulProyek: 'Serah Terima Hasil Pekerjaan & Perangkat',
      isiUtama:
        'Pada hari ini, kedua belah pihak yang bertanda tangan di bawah ini menyatakan bahwa Pihak Pertama (PT Galaksi Mitra Gemilang) telah menyerahkan dan Pihak Kedua telah memeriksa serta menerima dengan baik seluruh barang/hasil pekerjaan sesuai spesifikasi dan kuantitas yang tercantum dalam dokumen referensi.',
      ruangLingkup:
        'Seluruh perangkat / material telah diterima dalam kondisi baik dan berfungsi normal\nPekerjaan instalasi dan konfigurasi telah melewati pengujian fungsi bersama\nDokumen panduan/garansi telah diserahkan kepada perwakilan Pihak Kedua',
      syaratKetentuan:
        'Dengan ditandatanganinya Berita Acara Serah Terima ini, tanggung jawab pemakaian harian beralih kepada Pihak Kedua dan masa garansi resmi mulai berlaku sesuai ketentuan kontrak/PO.\nBerita acara ini dibuat dalam 2 (dua) rangkap yang memiliki kekuatan hukum sama.',
      items: [
        {
          id: 'bast-1',
          uraian: 'Item / Hasil Pekerjaan yang Diserahterimakan',
          qty: 1,
          satuan: 'paket',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'bak',
    category: 'berita_acara',
    shortCode: 'BAK',
    label: 'Berita Acara Klarifikasi / Rapat',
    judulResmi: 'BERITA ACARA KLARIFIKASI & KUNJUNGAN',
    description:
      'Notula resmi hasil pertemuan teknis, klarifikasi tender, negosiasi komersial, atau survei lokasi klien.',
    nomorPrefix: 'BAK',
    defaultSertakanHarga: false,
    defaultSertakanPpn: false,
    fields: {
      referensiDokumen: true,
      ruangLingkup: true,
      timeline: true,
      pihakKedua: true,
    },
    labels: {
      judulProyek: 'Agenda Pertemuan / Klarifikasi',
      isiUtama: 'Ringkasan Pembahasan',
      ruangLingkup: 'Kesepakatan & Poin Tindak Lanjut (1 baris = 1 poin)',
    },
    defaults: {
      judulProyek: 'Klarifikasi Teknis & Survei Kebutuhan Lokasi',
      isiUtama:
        'Telah dilaksanakan pertemuan dan peninjauan bersama antara perwakilan PT Galaksi Mitra Gemilang dengan pihak terkait untuk menyelaraskan kebutuhan teknis, batasan pekerjaan, dan rencana jadwal implementasi.',
      ruangLingkup:
        'Konfirmasi spesifikasi teknis perangkat dan kebutuhan integrasi sistem\nPenyesuaian jadwal pengiriman/pekerjaan dengan operasional di lokasi klien\nPenyerahan revisi penawaran harga paling lambat 3 hari kerja setelah pertemuan',
      timeline: 'Tindak Lanjut Berikutnya: Konfirmasi jadwal final & penerbitan PO.',
    },
  },
  {
    id: 'spk',
    category: 'berita_acara',
    shortCode: 'SPK',
    label: 'Surat Perintah Kerja (SPK)',
    judulResmi: 'SURAT PERINTAH KERJA (SPK)',
    description:
      'Instruksi pelaksanaan kerja resmi kepada tim pelaksana, teknisi, atau mitra subkontraktor lengkap dengan target waktu dan nilai kontrak.',
    nomorPrefix: 'SPK',
    defaultSertakanHarga: true,
    defaultSertakanPpn: false,
    fields: {
      referensiDokumen: true,
      ruangLingkup: true,
      timeline: true,
      pihakKedua: true,
      syaratKetentuan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      klienTujuan: 'Pelaksana / Mitra Kerja (Pihak Kedua)',
      judulProyek: 'Pekerjaan yang Diperintahkan',
      isiUtama: 'Dasar & Lingkup Instruksi Kerja',
      ruangLingkup: 'Rincian Deliverables / Output Wajib (1 baris = 1 poin)',
    },
    defaults: {
      judulProyek: 'Pelaksanaan Pekerjaan Instalasi & Integrasi Proyek',
      isiUtama:
        'Berdasarkan kesepakatan teknis dan komersial sebelumnya, PT Galaksi Mitra Gemilang memberikan perintah kerja kepada Pihak Kedua untuk melaksanakan pekerjaan sesuai ruang lingkup, mutu, dan tenggat waktu yang tertera dalam dokumen ini.',
      ruangLingkup:
        'Mobilisasi tim dan perlengkapan kerja sesuai standar K3 di lokasi proyek\nPelaksanaan pekerjaan mengacu pada spesifikasi teknis yang telah disetujui\nDokumentasi progres harian/mingguan dan uji terima akhir sebelum BAST',
      timeline: 'Mulai Kerja: [Isi Tanggal]\nTarget Selesai: [Isi Tanggal]',
      syaratKetentuan:
        'Segala perubahan ruang lingkup pekerjaan wajib mendapat persetujuan tertulis terlebih dahulu.\nPembayaran dilakukan sesuai progres/BAST yang diverifikasi oleh manajemen PT Galaksi Mitra Gemilang.',
      items: [
        {
          id: 'spk-1',
          uraian: 'Paket Pelaksanaan Pekerjaan',
          qty: 1,
          satuan: 'lot',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
];
