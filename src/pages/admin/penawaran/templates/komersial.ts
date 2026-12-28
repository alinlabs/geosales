import type { DocumentTemplateDefinition } from './types';

export const KOMERSIAL_TEMPLATES: readonly DocumentTemplateDefinition[] = [
  {
    id: 'quotation',
    category: 'komersial',
    shortCode: 'QT',
    label: 'Quotation (Penawaran Harga)',
    judulResmi: 'SURAT PENAWARAN HARGA (QUOTATION)',
    description:
      'Daftar harga resmi lengkap dengan rincian kuantitas, satuan, PPN 11% (PKP), terbilang Rupiah, dan syarat TOP.',
    nomorPrefix: 'QT',
    defaultSertakanHarga: true,
    defaultSertakanPpn: true,
    fields: {
      referensiDokumen: true,
      syaratKetentuan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      isiUtama: 'Pengantar Penawaran Harga',
      judulProyek: 'Proyek / Paket Pengadaan',
    },
    defaults: {
      judulProyek: 'Pengadaan Perangkat IT & Jasa Implementasi',
      isiUtama:
        'Dengan hormat, berikut kami sampaikan penawaran harga resmi untuk kebutuhan pengadaan barang/jasa Bapak/Ibu:',
      syaratKetentuan:
        'Masa berlaku harga: 14 hari kalender sejak tanggal quotation.\nTermin pembayaran: DP 50% saat PO, pelunasan 50% setelah serah terima (BAST).\nWaktu pengiriman: dikonfirmasi setelah PO resmi diterima.\nHarga di atas sudah/belum termasuk PPN 11% sesuai status PKP.',
      items: [
        {
          id: 'qt-1',
          uraian: 'Unit Perangkat / Lisensi Produk',
          qty: 1,
          satuan: 'unit',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'purchase_order',
    category: 'komersial',
    shortCode: 'PO',
    label: 'Purchase Order (PO)',
    judulResmi: 'PURCHASE ORDER (PO)',
    description:
      'Dokumen pemesanan resmi PT GMG kepada supplier, principal, vendor, atau subkontraktor.',
    nomorPrefix: 'PO',
    defaultSertakanHarga: true,
    defaultSertakanPpn: true,
    fields: {
      referensiDokumen: true,
      timeline: true,
      syaratKetentuan: true,
      pihakKedua: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      klienTujuan: 'Vendor / Principal / Supplier Tujuan',
      judulProyek: 'Keperluan Pemesanan / Proyek',
      isiUtama: 'Instruksi Pemesanan',
    },
    defaults: {
      judulProyek: 'Pemesanan Barang / Jasa Sesuai Penawaran Vendor',
      isiUtama:
        'Mohon segera memproses pemesanan barang/jasa di bawah ini sesuai spesifikasi, kuantitas, harga, dan jadwal pengiriman yang telah disepakati bersama.',
      timeline: 'Target Pengiriman: [Isi Tanggal]\nAlamat Kirim: [Isi Lokasi Pengiriman / Gudang GMG]',
      syaratKetentuan:
        'Harap cantumkan Nomor PO pada Surat Jalan dan Invoice.\nBarang yang dikirim harus dalam kondisi baik, baru, dan sesuai spesifikasi yang dipesan.\nPembayaran dilakukan sesuai termin (TOP) setelah invoice lengkap dan barang diterima baik.',
      items: [
        {
          id: 'po-1',
          uraian: 'Barang / Jasa yang Dipesan',
          qty: 1,
          satuan: 'unit',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'invoice',
    category: 'komersial',
    shortCode: 'INV',
    label: 'Invoice Resmi (PKP)',
    judulResmi: 'INVOICE / TAGIHAN RESMI (PKP)',
    description:
      'Faktur tagihan komersial lengkap dengan rincian subtotal, PPN 11%, total tagihan, dan terbilang Rupiah.',
    nomorPrefix: 'INV',
    defaultSertakanHarga: true,
    defaultSertakanPpn: true,
    fields: {
      referensiDokumen: true,
      timeline: true,
      syaratKetentuan: true,
      pricingToggle: true,
      ppnToggle: true,
    },
    labels: {
      judulProyek: 'Deskripsi Tagihan / Proyek',
      isiUtama: 'Keterangan Pembayaran',
    },
    defaults: {
      judulProyek: 'Tagihan Pekerjaan / Pengadaan Barang Sesuai PO',
      isiUtama:
        'Terima kasih atas kepercayaan Bapak/Ibu. Berikut kami sampaikan tagihan resmi atas pengadaan/pekerjaan yang telah dilaksanakan sesuai referensi PO/Kontrak:',
      timeline: 'Jatuh Tempo Pembayaran: 14 hari kalender sejak tanggal invoice.',
      syaratKetentuan:
        'Pembayaran dilakukan via transfer bank ke rekening korporat resmi PT Galaksi Mitra Gemilang (detail bank/no. rekening diisi sesuai verifikasi legal final).\nFaktur Pajak (e-Faktur PPN 11%) diterbitkan sesuai ketentuan perpajakan yang berlaku.',
      items: [
        {
          id: 'inv-1',
          uraian: 'Pembayaran Pengadaan / Jasa',
          qty: 1,
          satuan: 'paket',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
  {
    id: 'delivery_order',
    category: 'komersial',
    shortCode: 'DO',
    label: 'Surat Jalan (Delivery Order)',
    judulResmi: 'SURAT JALAN (DELIVERY ORDER)',
    description:
      'Dokumen pengantaran dan penerimaan barang tanpa nominal harga, lengkap dengan kolom tanda tangan penerima.',
    nomorPrefix: 'DO',
    defaultSertakanHarga: false,
    defaultSertakanPpn: false,
    fields: {
      referensiDokumen: true,
      pelaksana: true,
      pihakKedua: true,
      syaratKetentuan: true,
    },
    labels: {
      judulProyek: 'Keterangan Pengiriman',
      isiUtama: 'Catatan Pengantaran',
    },
    defaults: {
      judulProyek: 'Pengiriman Barang Pesanan Sesuai Purchase Order',
      isiUtama:
        'Harap diterima dengan baik dan diperiksa jumlah serta kondisi fisik barang berikut sesuai daftar pengiriman di bawah ini:',
      pelaksana: 'Kurir / Driver : [Isi Nama]\nNo. Kendaraan  : [Isi Plat Nomor]',
      syaratKetentuan:
        'Mohon periksa kelengkapan unit dan kondisi kemasan sebelum menandatangani surat jalan.\nKlaim kekurangan atau kerusakan fisik wajib dicatat pada dokumen ini saat serah terima berlangsung.',
      items: [
        {
          id: 'do-1',
          uraian: 'Nama Barang & Spesifikasi / Serial Number',
          qty: 1,
          satuan: 'unit',
          hargaSatuanRp: 0,
        },
      ],
    },
  },
];
