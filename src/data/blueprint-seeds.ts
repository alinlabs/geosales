import type {
  BlueprintLegalChecklistSeed,
  BudgetPlanRow,
  GtmMonthPlan,
  LndModule,
  MilestoneChecklistItem,
  SopKpiUnit,
} from '@/types/blueprint';

export const BLUEPRINT_LEGAL_CHECKLIST_SEED: readonly BlueprintLegalChecklistSeed[] = [
  {
    id: 'leg-akta-ahu',
    komponen: 'Akta & SK AHU',
    targetTindakan:
      'Cek pemblokiran Beneficial Ownership & kesesuaian susunan pengurus perusahaan.',
    pic: 'Notaris / Direktur',
    tenggatWaktu: 'Minggu 1',
    kondisiAwal: 'Perlu Verifikasi Ulang',
  },
  {
    id: 'leg-nib-oss',
    komponen: 'NIB & OSS RBA',
    targetTindakan:
      'Migrasi ke OSS RBA & perbarui kode KBLI (IT System Integrator serta Interior/Signage).',
    pic: 'Admin / Konsultan',
    tenggatWaktu: 'Minggu 1',
    kondisiAwal: 'Migrasi & Update KBLI',
  },
  {
    id: 'leg-npwp',
    komponen: 'Status NPWP Badan',
    targetTindakan:
      'Periksa status di DJP Online / Coretax dan lakukan reaktivasi bila berstatus Non-Efektif (NE).',
    pic: 'Konsultan Pajak',
    tenggatWaktu: 'Minggu 1',
    kondisiAwal: 'Cek Status DJP / Coretax',
  },
  {
    id: 'leg-pkp-efaktur',
    komponen: 'Status PKP & e-Faktur',
    targetTindakan:
      'Perbarui Sertifikat Elektronik & pastikan akses aplikasi Faktur Pajak siap menerbitkan invoice resmi.',
    pic: 'Konsultan Pajak',
    tenggatWaktu: 'Minggu 2',
    kondisiAwal: 'Pembaruan Sertifikat Elektronik',
  },
  {
    id: 'leg-spt',
    komponen: 'Tunggakan Lapor SPT',
    targetTindakan:
      'Audit kepatuhan & hitung potensi denda SPT Masa PPN serta SPT Tahunan Badan.',
    pic: 'Konsultan Pajak',
    tenggatWaktu: 'Minggu 2',
    kondisiAwal: 'Audit Pelaporan SPT',
  },
  {
    id: 'leg-bank-pt',
    komponen: 'Rekening Bank PT',
    targetTindakan:
      'Bawa Akta, SK AHU, NIB, NPWP, dan KTP pengurus ke bank untuk reaktivasi rekening korporat.',
    pic: 'Direktur',
    tenggatWaktu: 'Minggu 2',
    kondisiAwal: 'Reaktivasi Rekening Perusahaan',
  },
];

export const BLUEPRINT_GTM_SEED: readonly GtmMonthPlan[] = [
  {
    id: 'bulan_1',
    judul: 'Bulan 1 · Fondasi & Pemanasan Jaringan',
    fokus: 'Aktivasi kembali jejaring mitra lama, prinsipal IT, dan mitra pelaksana konstruksi/signage.',
    targetAktivitas:
      'Menghubungi 30 kontak jaringan lama & prinsipal/supplier untuk menginformasikan bahwa PT Galaksi Mitra Gemilang aktif kembali.',
    targetOutput:
      'Minimal 10 pertemuan/presentasi bisnis dan 5 pengiriman penawaran harga (quotation).',
    status: 'belum_mulai',
    progresPersen: 15,
    catatanLapangan: 'Tahap persiapan Sales Kit Dual-Compro dan audit legalitas minggu 1–2.',
  },
  {
    id: 'bulan_2',
    judul: 'Bulan 2 · Penetrasi Pasar & First Closing',
    fokus: 'Follow-up intensif peluang Bulan 1, pendaftaran rekanan vendor korporasi, dan akuisisi prospek baru.',
    targetAktivitas:
      'Follow-up penawaran Bulan 1, pendaftaran vendor rekanan di minimal 5 perusahaan target, dan cold outreach ke 40 prospek baru.',
    targetOutput:
      'Minimal 2–3 proyek atau Purchase Order (PO) pertama berhasil closing dan mulai ditagihkan.',
    status: 'belum_mulai',
    progresPersen: 0,
    catatanLapangan: 'Prioritaskan penawaran quick wins lintas divisi (IT + Signage/Fit-out).',
  },
  {
    id: 'bulan_3',
    judul: 'Bulan 3 · Stabilisasi Arus Kas & Rekrutmen Awal',
    fokus: 'Evaluasi margin proyek berjalan, kedisiplinan penagihan piutang, dan standarisasi SOP.',
    targetAktivitas:
      'Evaluasi margin proyek pertama, perketat penagihan piutang (collection), dan standarisasi SOP tiap departemen.',
    targetOutput:
      'Arus kas positif (cash-in > biaya operasional bulanan) serta rekrutmen 1 staf admin/operasional jika beban kerja melampaui kapasitas tim inti.',
    status: 'belum_mulai',
    progresPersen: 0,
    catatanLapangan: 'Pastikan seluruh transaksi tercatat sejak hari ke-1 pada modul akuntansi ramping.',
  },
];

export const BLUEPRINT_BUDGET_SEED: readonly BudgetPlanRow[] = [
  {
    id: 'bud-legal',
    pos: 'Biaya Legal & Pajak',
    tipe: 'biaya',
    keterangan: 'Reaktivasi e-Faktur, konsultan pajak/notaris, penyesuaian KBLI OSS RBA.',
    bulan1Rp: 0,
    bulan2Rp: 0,
    bulan3Rp: 0,
  },
  {
    id: 'bud-kantor',
    pos: 'Biaya Kantor & Digital',
    tipe: 'biaya',
    keterangan: 'Sewa ruang komersial / VO zona komersial, domain, hosting, dan sistem internal.',
    bulan1Rp: 0,
    bulan2Rp: 0,
    bulan3Rp: 0,
  },
  {
    id: 'bud-marketing',
    pos: 'Biaya Pemasaran & Transport',
    tipe: 'biaya',
    keterangan: 'Pertemuan klien, sampel cetak/signage, serta mobilisasi survei lapangan.',
    bulan1Rp: 0,
    bulan2Rp: 0,
    bulan3Rp: 0,
  },
  {
    id: 'bud-gaji',
    pos: 'Gaji / Fee Tim Inti',
    tipe: 'biaya',
    keterangan: 'Skema lean operasional (komponen pokok minimal + skema komisi closing).',
    bulan1Rp: 0,
    bulan2Rp: 0,
    bulan3Rp: 0,
  },
  {
    id: 'bud-omzet',
    pos: 'Target Omzet (Revenue)',
    tipe: 'target_omzet',
    keterangan: 'Target penjualan kotor gabungan GMG Technology dan RuangKarya by GMG.',
    bulan1Rp: 0,
    bulan2Rp: 0,
    bulan3Rp: 0,
  },
];

export const BLUEPRINT_SOP_KPI_LIST: readonly SopKpiUnit[] = [
  {
    id: 'sop-direksi',
    departemen: 'Direksi & Tata Kelola (Owner / Direktur)',
    picPeran: 'Harry Manaek Gultom / Super Admin',
    ringkasSop: [
      'Meninjau dan menandatangani kontrak pengadaan, PO besar, dan persetujuan margin penawaran.',
      'Memastikan legalitas (NIB, PKP, SPT, Rekening PT) selalu aktif sebelum penagihan resmi.',
      'Melakukan evaluasi bulanan terhadap arus kas, margin proyek, dan sinergi antar divisi.',
    ],
    kpiUtama: [
      '100% kepatuhan legalitas & perpajakan aktif sebelum re-launching 1 Jan 2027',
      'Arus kas bulanan positif mulai Bulan 3 eksekusi',
      'SLA persetujuan pengajuan harga maksimal 1x24 jam kerja',
    ],
  },
  {
    id: 'sop-sales',
    departemen: 'Sales, Marketing & Kemitraan B2B',
    picPeran: 'Tim Sales (Editor Portal) & Manajer Komersial',
    ringkasSop: [
      'Mencatat setiap calon pelanggan, mitra prinsipal, dan progres tindak lanjut ke CRM Portal Internal.',
      'Melampirkan Account Planning Note (APN) untuk seluruh prospek/pelanggan kategori perusahaan besar.',
      'Mengajukan perhitungan harga & margin melalui menu Pengajuan Harga sebelum mengirim quotation resmi.',
    ],
    kpiUtama: [
      '30 kontak jaringan lama & prinsipal terhubungi pada Bulan 1',
      'Minimal 10 meeting/presentasi & 5 quotation terkirim di Bulan 1',
      'Pendaftaran rekanan vendor minimal di 5 perusahaan target & 2–3 closing pada Bulan 2',
    ],
  },
  {
    id: 'sop-it',
    departemen: 'IT Delivery & Software Engineering (GMG Technology)',
    picPeran: 'Tim Teknis & Developer',
    ringkasSop: [
      'Melakukan survei teknis topologi jaringan/CCTV/ruang server sebelum penyusunan Bill of Quantity (BoQ).',
      'Melakukan uji coba dan serah terima terukur untuk implementasi DMS kustom, sistem online SMS hybrid, dan HRIS khusus SDM.',
      'Menjaga kesiapan dukungan teknis serta purna jual IT Produk (PC All In One, IFP) dan Printing & Toner (baru/bekas & toner).',
    ],
    kpiUtama: [
      'Ketepatan jadwal instalasi & serah terima proyek (On-Time Delivery >= 95%)',
      'Uptime sistem DMS, SMS online & HRIS terjaga sesuai SLA',
      'Zero temuan ketidaksesuaian spesifikasi perangkat pada berita acara serah terima',
    ],
  },
  {
    id: 'sop-interior',
    departemen: 'Project Delivery Sipil, Interior & Signage (RuangKarya by GMG)',
    picPeran: 'Koordinator Proyek & Mitra Sub-Kontraktor',
    ringkasSop: [
      'Melakukan survei ukuran lapangan, desain 3D, dan RAB bersama mitra pelaksana sebelum negosiasi kontrak.',
      'Mengidentifikasi peluang cross-selling infrastruktur IT (LAN, Wi-Fi, CCTV, POS, absensi) sejak tahap survei interior/signage.',
      'Mengawasi kualitas material fabrikasi huruf timbul, booth pameran, dan percetakan sebelum Delivery Order diterbitkan.',
    ],
    kpiUtama: [
      'Akurasi realisasi biaya terhadap RAB proyek dari mitra sub-kontraktor',
      'Konversi peluang cross-selling proyek fisik ke pengadaan IT minimal 30% proyek',
      'Nihil cacat fabrikasi signifikan pada berita acara serah terima pekerjaan',
    ],
  },
  {
    id: 'sop-finance',
    departemen: 'Keuangan, Pajak & Administrasi',
    picPeran: 'Admin Keuangan / Konsultan Pajak',
    ringkasSop: [
      'Mencatat setiap transaksi pemasukan dan pengeluaran harian sejak hari ke-1 pada modul Keuangan Internal.',
      'Menerbitkan Invoice, e-Faktur PPN, dan memantau jadwal penagihan piutang (collection) tepat waktu.',
      'Melakukan rekonsiliasi saldo kas bank PT terhadap anggaran awal 3 bulan setiap akhir pekan.',
    ],
    kpiUtama: [
      '100% transaksi tercatat pada hari kejadian (H+0)',
      'Ketepatan pelaporan SPT Masa PPN & SPT Tahunan nihil keterlambatan',
      'Rasio collection piutang jatuh tempo <= 14 hari dari termin invoice',
    ],
  },
];

export const BLUEPRINT_LND_MODULES: readonly LndModule[] = [
  {
    id: 'lnd-it-solutions',
    judul: 'Pemetaan Solusi Enterprise IT: Hardware, Jaringan & Keamanan Siber',
    divisi: 'gmg_technology',
    durasi: '90 Menit · Modul Sales & Presales',
    ringkas:
      'Bekal konsultasi teknis bagi tim penjualan untuk membedakan kebutuhan Server/HCI, SD-WAN, IFP Smart Board, serta NGFW/EDR.',
    materiInti: [
      'Membaca kebutuhan kapasitas ruang server, UPS, dan penyimpanan SAN/NAS/All-Flash.',
      'Menyusun kombinasi paket IT Produk (PC All In One & Interactive Flat Panel, opsi TKDN/OEM).',
      'Strategi penawaran mesin Printing & Toner (unit baru, rekondisi/bekas, dan pasokan toner rutin).',
    ],
  },
  {
    id: 'lnd-products-internal',
    judul: 'Product Knowledge Produk Internal: DMS, SMS Hybrid & HRIS',
    divisi: 'gmg_technology',
    durasi: '60 Menit · Demo & Implementasi',
    ringkas:
      'Panduan demonstrasi dan pemetaan kebutuhan untuk sistem DMS web custom, SMS hybrid (offline team & online system), dan HRIS khusus SDM.',
    materiInti: [
      'Memetakan modul DMS custom (gabungan CRM, HRIS, Finance, atau alur operasional khusus klien).',
      'Menjelaskan skema hybrid SMS: kombinasi tim sales offline dan sistem digital online terpadu.',
      'Menangani kebutuhan SDM kompleks menggunakan produk HRIS terpisah yang terintegrasi absensi biometrik.',
    ],
  },
  {
    id: 'lnd-cross-selling',
    judul: 'Teknik Cross-Selling Ruang Fisik ke Infrastruktur IT (Sinergi 2 Divisi)',
    divisi: 'lintas_divisi',
    durasi: '60 Menit · Studi Kasus Lapangan',
    ringkas:
      'Cara mengonversi pesanan huruf timbul, booth pameran, atau renovasi interior menjadi pintu masuk proyek IT.',
    materiInti: [
      'Checklist pertanyaan wajib saat klien melakukan rebranding atau pindah kantor baru.',
      'Koordinasi jadwal antara tim mitra kontraktor sipil dan tim cabling LAN/CCTV agar bebas bongkar ulang.',
      'Penyusunan penawaran satu pintu dengan tetap menjaga tampilan profesional masing-masing brand.',
    ],
  },
  {
    id: 'lnd-tender-pkp',
    judul: 'Kepatuhan KBLI OSS RBA, Administrasi PKP & Tata Kelola Dokumen Bisnis',
    divisi: 'ruangkarya',
    durasi: '45 Menit · Operasional & Legal',
    ringkas:
      'Pemahaman batas kewenangan tender swasta vs pemerintah (SBU) serta alur penerbitan Quotation, PO, Invoice, dan Surat Jalan.',
    materiInti: [
      'Menjelaskan nilai tambah vendor PKP & kepastian e-Faktur kepada bagian pengadaan korporasi swasta.',
      'Verifikasi kode KBLI (46511, 46512, 62029, 43211, 43304, 73100/18111) pada dokumen rekanan.',
      'Alur kontrol persetujuan harga dari Sales ke Manajer/Direktur sebelum dokumen resmi dikirim.',
    ],
  },
];

export const BLUEPRINT_COMPRO_TRACKS = [
  {
    id: 'compro-it',
    judul: 'Company Profile Track A · GMG Technology (IT System Integrator)',
    sasaran: 'Divisi IT Korporat, Pengadaan Swasta, Institusi Pendidikan & Pemerintah',
    isiDeck: [
      'Identitas PT Galaksi Mitra Gemilang (berdiri 2021, status PKP & KBLI IT resmi)',
      'Portofolio IT Produk & Printing: PC All In One, IFP (opsi TKDN/OEM), serta Mesin Printing Baru/Bekas & Toner',
      'Portofolio Produk Digital: DMS (Digital Management System), SMS Hybrid (Offline Team & Online System), & HRIS Khusus SDM',
      'Skema Akuisisi Fleksibel: Jual Putus, Kustomisasi Sistem, Pendampingan TKDN/OEM, & Layanan Satu Pintu PKP',
    ],
  },
  {
    id: 'compro-interior',
    judul: 'Company Profile Track B · RuangKarya by GMG (Interior, Signage & Print)',
    sasaran: 'Manajemen Gedung, Pemilik Bisnis Ritel/Kafe, Brand & Event Organizer',
    isiDeck: [
      'Positioning RuangKarya by GMG di bawah payung hukum PT Galaksi Mitra Gemilang',
      'Cakupan Layanan Fisik: Kontraktor Sipil, Interior & Custom Furniture, Huruf Timbul 3D',
      'Kapabilitas Event & Produksi: Booth Exhibition, Pop-Up Store & Commercial Printing',
      'Keunggulan Satu Pintu: Siap terintegrasi langsung dengan instalasi jaringan, audio-visual & keamanan IT',
    ],
  },
] as const;

export const BLUEPRINT_MILESTONE_SEED: readonly Omit<
  MilestoneChecklistItem,
  'updatedAtIso' | 'updatedByNama'
>[] = [
  {
    id: 'ms-akta-oss',
    fase: 'Legalitas & Pajak',
    judul: 'Audit Akta, SK AHU, NIB OSS RBA & Pemutakhiran 7 KBLI',
    deskripsi:
      'Pastikan Beneficial Ownership bebas blokir serta KBLI IT (46511, 46512, 62029, 43211) dan Interior/Signage (43304, 41012, 73100/18111) aktif.',
    pic: 'Notaris / Direktur',
    targetWaktu: '2027-01-01',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
  },
  {
    id: 'ms-pkp-bank',
    fase: 'Legalitas & Pajak',
    judul: 'Reaktivasi Status PKP, e-Faktur, SPT & Rekening Bank PT',
    deskripsi:
      'Aktifkan kembali Sertifikat Elektronik e-Faktur, verifikasi status NPWP DJP/Coretax, dan buka/aktifkan rekening korporat resmi PT GMG.',
    pic: 'Konsultan Pajak / Direktur',
    targetWaktu: '2027-01-15',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
  },
  {
    id: 'ms-digital-portal',
    fase: 'Operasional & Infrastruktur',
    judul: 'Website Resmi PT GMG, Email Korporat & Portal Tim Internal',
    deskripsi:
      'Peluncuran web profil 2 divisi, kanal email resmi (direktur@, sales@, finance@pt-gmg.com), dan portal internal operasional terpadu.',
    pic: 'Tim Teknis & Manajemen',
    targetWaktu: '2026-12-20',
    status: 'tercapai',
    progresPersen: 100,
    buktiPencapaian: 'Aplikasi web publik dan portal internal tim telah aktif dan siap digunakan.',
  },
  {
    id: 'ms-sales-kit',
    fase: 'Operasional & Infrastruktur',
    judul: 'Penyusunan Dual Company Profile & Standar Dokumen Bisnis',
    deskripsi:
      'Siapkan Deck Compro terpisah untuk GMG Technology & RuangKarya by GMG beserta template Quotation, PO, Invoice PKP, dan Surat Jalan.',
    pic: 'Tim Komersial',
    targetWaktu: '2026-12-28',
    status: 'tercapai',
    progresPersen: 100,
    buktiPencapaian: 'Template Quotation, PO, Invoice PKP, Surat Jalan & Dual-Compro outline tersedia di portal.',
  },
  {
    id: 'ms-gtm-bulan1',
    fase: 'Komersial & 90 Hari',
    judul: 'Aktivasi 30 Kontak Jaringan Lama, Prinsipal & 5 Quotation Awal',
    deskripsi:
      'Menghubungi ulang 30 kontak jaringan lama & prinsipal untuk menghasilkan minimal 10 pertemuan bisnis dan 5 pengiriman penawaran resmi.',
    pic: 'Tim Sales & Direktur',
    targetWaktu: '2027-01-31',
    status: 'proses',
    progresPersen: 15,
    buktiPencapaian: 'Daftar target jaringan awal disiapkan di modul CRM.',
  },
  {
    id: 'ms-gtm-bulan2',
    fase: 'Komersial & 90 Hari',
    judul: 'Pendaftaran Vendor di 5 Perusahaan & Closing 2–3 PO Pertama',
    deskripsi:
      'Lolos verifikasi rekanan korporasi swasta serta menutup 2–3 kontrak/PO perdana lintas GMG Technology dan RuangKarya by GMG.',
    pic: 'Tim Sales & Manajer',
    targetWaktu: '2027-02-28',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
  },
  {
    id: 'ms-gtm-bulan3',
    fase: 'Komersial & 90 Hari',
    judul: 'Arus Kas Operasional Positif & Evaluasi Margin Proyek',
    deskripsi:
      'Memastikan penerimaan kas proyek melampaui biaya tetap bulanan dan meninjau kesiapan penambahan staf admin/operasional.',
    pic: 'Direktur & Keuangan',
    targetWaktu: '2027-03-31',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
  },
];
