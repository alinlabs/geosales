import type { DocumentTemplateDefinition } from './types';

export const SURAT_TEMPLATES: readonly DocumentTemplateDefinition[] = [
  {
    id: 'surat_penawaran',
    category: 'surat',
    shortCode: 'SPH',
    label: 'Surat Pengantar Penawaran',
    judulResmi: 'SURAT PENGANTAR PENAWARAN',
    description:
      'Surat resmi pengantar proposal atau penawaran harga kepada klien, instansi pemerintah, maupun perusahaan swasta.',
    nomorPrefix: 'SPH',
    defaultSertakanHarga: true,
    defaultSertakanPpn: true,
    fields: {
      lampiran: true,
      syaratKetentuan: true,
      tembusan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      isiUtama: 'Isi Surat Pengantar',
      judulProyek: 'Perihal Surat',
    },
    defaults: {
      lampiran: '1 (satu) berkas Proposal / Rincian Harga',
      judulProyek: 'Penawaran Harga Pengadaan & Implementasi Solusi',
      isiUtama:
        'Sehubungan dengan kebutuhan Bapak/Ibu akan solusi yang handal dan efisien, bersama surat ini kami dari PT Galaksi Mitra Gemilang bermaksud mengajukan penawaran harga atas pekerjaan/pengadaan sebagaimana tercantum pada rincian di bawah ini.\n\nKami siap melakukan presentasi produk, demo solusi, atau pembahasan teknis lebih lanjut sesuai waktu yang berkenan bagi Bapak/Ibu.',
      syaratKetentuan:
        'Harga penawaran berlaku selama 14–30 hari kalender sejak tanggal surat ini.\nJadwal pengiriman/pelaksanaan dikonfirmasi setelah penerbitan Purchase Order (PO) resmi.\nPembayaran dilakukan melalui transfer ke rekening korporat resmi PT Galaksi Mitra Gemilang.',
      tembusan: 'Arsip Manajemen PT Galaksi Mitra Gemilang',
      items: [
        {
          id: 'sph-1',
          uraian: 'Item / Layanan yang Ditawarkan',
          qty: 1,
          satuan: 'paket',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'surat_tugas',
    category: 'surat',
    shortCode: 'STG',
    label: 'Surat Tugas Tim / Teknisi',
    judulResmi: 'SURAT TUGAS',
    description:
      'Surat penugasan resmi untuk tim sales, teknisi lapangan, survei lokasi, instalasi, atau pengambilan/pengantaran barang.',
    nomorPrefix: 'STG',
    defaultSertakanHarga: false,
    defaultSertakanPpn: false,
    fields: {
      pelaksana: true,
      timeline: true,
      referensiDokumen: true,
      tembusan: true,
    },
    labels: {
      klienTujuan: 'Lokasi / Instansi Tujuan Tugas',
      judulProyek: 'Perihal Penugasan',
      isiUtama: 'Maksud & Tujuan Penugasan',
    },
    defaults: {
      judulProyek: 'Penugasan Survei Teknis & Instalasi di Lokasi Klien',
      pelaksana:
        '1. Nama Lengkap — Jabatan / Teknisi Lapangan\n2. Nama Lengkap — Jabatan / Koordinator Proyek',
      isiUtama:
        'Yang bertanda tangan di bawah ini menugaskan kepada personil yang tercantum di atas untuk melaksanakan kegiatan survei teknis, instalasi, konfigurasi, serta koordinasi langsung di lokasi tujuan dengan penuh tanggung jawab sesuai SOP perusahaan.',
      timeline: 'Tanggal Pelaksanaan: [Isi Tanggal Mulai s.d. Selesai]\nJam Operasional: 09.00 – 17.00 WIB',
      tembusan: 'Divisi Operasional & SDM\nArsip Perusahaan',
    },
  },
  {
    id: 'surat_kuasa',
    category: 'surat',
    shortCode: 'SKS',
    label: 'Surat Kuasa Resmi',
    judulResmi: 'SURAT KUASA',
    description:
      'Surat pelimpahan wewenang terbatas untuk pengurusan administrasi, perbankan, pajak, pengambilan dokumen, atau serah terima barang.',
    nomorPrefix: 'SKS',
    defaultSertakanHarga: false,
    defaultSertakanPpn: false,
    fields: {
      pelaksana: true,
      ruangLingkup: true,
      syaratKetentuan: true,
    },
    labels: {
      klienTujuan: 'Instansi / Pihak Tujuan Penggunaan Kuasa',
      judulProyek: 'Perihal Pemberian Kuasa',
      isiUtama: 'Dasar & Keterangan Pemberian Kuasa',
      ruangLingkup: 'Tindakan yang Dikuasakan (1 baris = 1 poin)',
    },
    defaults: {
      judulProyek: 'Kuasa Pengurusan Dokumen / Pengambilan Barang',
      pelaksana:
        'Nama Penerima Kuasa : [Isi Nama Lengkap]\nNIK / No. Identitas : [Isi NIK]\nJabatan / Divisi    : [Isi Jabatan]',
      isiUtama:
        'Dengan ini Pemberi Kuasa memberikan kuasa penuh dengan hak terbatas kepada Penerima Kuasa yang identitasnya tersebut di atas untuk bertindak atas nama PT Galaksi Mitra Gemilang dalam pelaksanaan keperluan berikut:',
      ruangLingkup:
        'Mengurus dan menyerahkan dokumen resmi yang diperlukan kepada pihak terkait\nMenandatangani tanda terima dokumen/barang sesuai daftar yang disetujui\nMelaporkan seluruh hasil pelaksanaan kuasa kepada manajemen segera setelah selesai',
      syaratKetentuan:
        'Surat kuasa ini berlaku sejak tanggal ditandatangani hingga selesainya urusan tersebut di atas.\nSegala penyalahgunaan wewenang di luar lingkup yang tertera bukan merupakan tanggung jawab Pemberi Kuasa.',
    },
  },
  {
    id: 'surat_tagihan',
    category: 'surat',
    shortCode: 'SPT',
    label: 'Surat Pengingat Tagihan',
    judulResmi: 'SURAT PEMBERITAHUAN & PENGINGAT TAGIHAN',
    description:
      'Surat profesional dan sopan untuk mengingatkan pembayaran invoice yang mendekati atau melewati tanggal jatuh tempo.',
    nomorPrefix: 'SPT',
    defaultSertakanHarga: true,
    defaultSertakanPpn: true,
    fields: {
      lampiran: true,
      referensiDokumen: true,
      syaratKetentuan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      judulProyek: 'Perihal Tagihan',
      isiUtama: 'Isi Pemberitahuan Tagihan',
    },
    defaults: {
      lampiran: 'Salinan Invoice & Berita Acara Serah Terima',
      judulProyek: 'Pengingat Pembayaran Invoice Jatuh Tempo',
      isiUtama:
        'Melalui surat ini, kami menyampaikan pengingat dengan hormat bahwa berdasarkan catatan administrasi keuangan PT Galaksi Mitra Gemilang, masih terdapat tagihan yang telah mendekati/melewati tanggal jatuh tempo pembayaran.\n\nApabila pembayaran telah dilakukan sebelum surat ini diterima, mohon abaikan surat ini dan berkenan mengirimkan bukti transfer kepada tim keuangan kami untuk proses rekonsiliasi.',
      syaratKetentuan:
        'Pembayaran dilakukan melalui transfer ke rekening resmi atas nama PT Galaksi Mitra Gemilang.\nMohon cantumkan nomor invoice pada berita transfer untuk mempermudah verifikasi.',
      items: [
        {
          id: 'spt-1',
          uraian: 'Tagihan Sesuai Nomor Invoice Referensi',
          qty: 1,
          satuan: 'tagihan',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'surat_pernyataan',
    category: 'surat',
    shortCode: 'SPN',
    label: 'Surat Pernyataan / Keterangan',
    judulResmi: 'SURAT PERNYATAAN RESMI',
    description:
      'Surat pernyataan atau surat keterangan perusahaan untuk keperluan tender, dukungan prinsipal, garansi, atau verifikasi legal.',
    nomorPrefix: 'SPN',
    defaultSertakanHarga: false,
    defaultSertakanPpn: false,
    fields: {
      ruangLingkup: true,
      referensiDokumen: true,
      syaratKetentuan: true,
    },
    labels: {
      judulProyek: 'Perihal Pernyataan',
      isiUtama: 'Isi Pernyataan Utama',
      ruangLingkup: 'Poin-Poin Pernyataan (1 baris = 1 poin)',
    },
    defaults: {
      judulProyek: 'Surat Pernyataan Kesanggupan & Keaslian Produk',
      isiUtama:
        'Yang bertanda tangan di bawah ini, bertindak untuk dan atas nama PT Galaksi Mitra Gemilang, dengan ini menyatakan dengan sesungguhnya bahwa:',
      ruangLingkup:
        'Seluruh produk/perangkat yang ditawarkan merupakan barang resmi, baru, dan sesuai spesifikasi yang disepakati\nPerusahaan sanggup melaksanakan pengiriman dan instalasi sesuai jadwal kerja dalam PO/Kontrak\nPerusahaan memberikan jaminan dukungan purna jual dan garansi sesuai ketentuan pabrikan',
      syaratKetentuan:
        'Demikian surat pernyataan ini dibuat dengan sebenar-benarnya tanpa paksaan dari pihak mana pun untuk dapat dipergunakan sebagaimana mestinya.',
    },
  },
];
