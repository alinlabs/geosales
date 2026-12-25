import type { DocumentTemplateDefinition } from './types';

export const PROPOSAL_TEMPLATES: readonly DocumentTemplateDefinition[] = [
  {
    id: 'proposal_penawaran',
    category: 'proposal',
    shortCode: 'PROP',
    label: 'Proposal Penawaran Proyek',
    judulResmi: 'PROPOSAL PENAWARAN TEKNIS & KOMERSIAL',
    description:
      'Proposal proyek lengkap berisi ringkasan eksekutif, ruang lingkup pekerjaan, tahapan implementasi, nilai investasi, dan ketentuan layanan.',
    nomorPrefix: 'PROP',
    defaultSertakanHarga: true,
    defaultSertakanPpn: true,
    fields: {
      ruangLingkup: true,
      timeline: true,
      syaratKetentuan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      isiUtama: 'Ringkasan Eksekutif & Latar Belakang',
      ruangLingkup: 'Ruang Lingkup Pekerjaan (1 baris = 1 poin)',
      judulProyek: 'Judul Proposal / Paket Proyek',
    },
    defaults: {
      judulProyek: 'Implementasi Solusi IT & Perangkat Kantor Terintegrasi',
      isiUtama:
        'Seiring meningkatnya kebutuhan efisiensi operasional dan kualitas layanan perusahaan, PT Galaksi Mitra Gemilang mengajukan proposal solusi terintegrasi yang dirancang untuk memberikan keandalan teknis, kemudahan pengelolaan, serta nilai investasi yang terukur.\n\nMelalui kombinasi perangkat berkualitas, dukungan implementasi berpengalaman, dan layanan purna jual yang responsif, kami berkomitmen menjadi mitra strategis dalam mendukung target bisnis Bapak/Ibu.',
      ruangLingkup:
        'Survei kebutuhan teknis dan pemetaan infrastruktur eksisting\nPengadaan perangkat keras / lisensi perangkat lunak sesuai spesifikasi yang disepakati\nInstalasi, konfigurasi sistem, serta uji fungsi (User Acceptance Test)\nPelatihan singkat operasional untuk tim internal pengguna\nDukungan garansi resmi dan pendampingan teknis masa pemeliharaan',
      timeline:
        'Minggu 1: Kick-off proyek, survei lapangan, dan finalisasi spesifikasi teknis.\nMinggu 2–3: Pengadaan barang, persiapan staging, dan konfigurasi awal.\nMinggu 4: Instalasi di lokasi, uji terima (UAT), serah terima (BAST), dan pelatihan tim.',
      syaratKetentuan:
        'Masa berlaku proposal ini adalah 30 (tiga puluh) hari kalender sejak tanggal diterbitkan.\nTermin pembayaran (TOP): DP 50% saat PO diterbitkan dan pelunasan 50% setelah pekerjaan selesai & BAST ditandatangani.\nHarga belum termasuk PPN 11% (kecuali dinyatakan berbeda pada tabel perhitungan).\nGaransi produk & layanan sesuai ketentuan resmi prinsipal/pabrikan serta SLA PT Galaksi Mitra Gemilang.',
      items: [
        {
          id: 'prop-1',
          uraian: 'Paket Pengadaan Perangkat / Lisensi Solusi Utama',
          qty: 1,
          satuan: 'paket',
          hargaSatuanRp: 0,
        },
        {
          id: 'prop-2',
          uraian: 'Jasa Instalasi, Konfigurasi & Uji Terima (UAT)',
          qty: 1,
          satuan: 'lot',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'proposal_kemitraan',
    category: 'proposal',
    shortCode: 'PKM',
    label: 'Proposal Kemitraan / Kerja Sama',
    judulResmi: 'PROPOSAL KERJA SAMA & KEMITRAAN STRATEGIS',
    description:
      'Proposal kolaborasi bisnis, subkontrak, distribusi, atau kemitraan jangka panjang antar perusahaan dan instansi.',
    nomorPrefix: 'PKM',
    defaultSertakanHarga: false,
    defaultSertakanPpn: true,
    fields: {
      ruangLingkup: true,
      timeline: true,
      syaratKetentuan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      isiUtama: 'Latar Belakang & Tujuan Kemitraan',
      ruangLingkup: 'Skema Kolaborasi & Bentuk Sinergi (1 baris = 1 poin)',
      judulProyek: 'Judul Kerja Sama / Program Kemitraan',
    },
    defaults: {
      judulProyek: 'Kemitraan Strategis Penyediaan Solusi IT & Workspace Korporat',
      isiUtama:
        'PT Galaksi Mitra Gemilang membuka peluang sinergi bersama mitra strategis guna memperluas jangkauan layanan dan menghadirkan solusi menyeluruh bagi pelanggan korporasi maupun instansi pemerintah.\n\nKolaborasi ini mengedepankan transparansi komersial, pembagian peran yang jelas, serta standar mutu pelaksanaan proyek yang konsisten.',
      ruangLingkup:
        'Sinergi pemasaran bersama dan pertukaran peluang proyek (cross-selling)\nDukungan penyediaan produk, tenaga teknis, atau pekerjaan pendukung sesuai kompetensi masing-masing pihak\nMekanisme komunikasi, koordinasi SLA, dan pelaporan progres secara berkala\nPenyusunan perjanjian kerja sama (MOU / PKS) dengan ketentuan harga khusus mitra',
      timeline:
        'Tahap 1: Presentasi profil dan penjajakan ruang lingkup kolaborasi.\nTahap 2: Penyepakatan skema komersial dan penandatanganan MOU / PKS.\nTahap 3: Pelaksanaan proyek percontohan (pilot project) dan evaluasi triwulanan.',
      syaratKetentuan:
        'Proposal ini bersifat pengantar kerja sama awal dan dapat disesuaikan melalui diskusi bersama.\nSeluruh informasi bisnis, harga, dan data klien yang dipertukarkan bersifat rahasia (confidential).\nKetentuan hak, kewajiban, dan pembagian hasil akan dituangkan secara resmi dalam Perjanjian Kerja Sama (PKS).',
      items: [
        {
          id: 'pkm-1',
          uraian: 'Estimasi Nilai Program / Paket Kemitraan (Opsional)',
          qty: 1,
          satuan: 'paket',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
];
