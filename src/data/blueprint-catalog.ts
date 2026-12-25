import type {
  BlueprintDivisi,
  BlueprintKbliItem,
  BlueprintLegalChecklistSeed,
  BlueprintSinergiCrossSelling,
  BlueprintSkemaKomersial,
  BudgetPlanRow,
  GtmMonthPlan,
  LndModule,
  MilestoneChecklistItem,
  SopKpiUnit,
} from '@/types/blueprint';

export const BLUEPRINT_COMPANY_PROFILE = {
  namaResmi: 'PT Galaksi Mitra Gemilang',
  namaSingkat: 'GMG',
  tahunBerdiri: 2021,
  targetReLaunching: '1 Januari 2027',
  penanggungJawabUtama: 'Harry Manaek Gultom',
  jabatanPicUtama: 'Direktur / Penanggung Jawab Utama',
  modelOrganisasi: '1 PT, 2 Divisi Strategis (House of Brands)',
  posisiUvpTemplate:
    'Kami menghadirkan solusi DMS (Digital Management System), SMS (Sales Management System) hybrid (tim offline & sistem online), HRIS khusus SDM, IT Produk (PC All In One & IFP opsi TKDN/OEM), layanan Cetakan custom, serta Printing & Toner (baru maupun bekas) dalam satu entitas PT berstatus PKP.',
  catatanAlamatOperasional:
    'Memerlukan kantor fisik atau virtual office di zona komersial resmi sesuai ketentuan OSS RBA & verifikasi PKP.',
  rencanaKanalEmail: [
    'direktur@pt-gmg.com',
    'sales@pt-gmg.com',
    'finance@pt-gmg.com',
  ],
  catatanKanalStatus:
    'Alamat email departemen disiapkan sebagai standar tata kelola komunikasi resmi pada fase re-launching 1 Januari 2027.',
} as const;

export const BLUEPRINT_DIVISIONS: readonly BlueprintDivisi[] = [
  {
    id: 'gmg_technology',
    namaBrand: 'GMG Technology',
    subjudul: 'Divisi 1 · IT System Integrator & Solusi Perangkat Lunak',
    tagline:
      'Infrastruktur pusat data, jaringan korporat, perangkat kantor pintar, keamanan siber, dan pengembangan aplikasi bisnis.',
    positioning:
      'Penyedia DMS (Digital Management System), SMS (Sales Management System) hybrid, HRIS khusus SDM, IT Produk (PC All In One & IFP opsi TKDN/OEM), serta penjualan mesin Printing & Toner (baru maupun bekas).',
    comproFokus:
      'Company Profile Track IT: ekosistem prinsipal/merek infrastruktur IT, topologi solusi jaringan & keamanan, serta produk perangkat lunak internal.',
    dokumenResmiCatatan:
      'Menggunakan kop surat, rekening, NIB, dan Faktur Pajak resmi PT Galaksi Mitra Gemilang dengan judul divisi GMG Technology.',
    kelompok: [
      {
        id: 'it-datacenter',
        kode: 'HW-01',
        kategori: 'hardware',
        judul: 'Data Center & Server Infrastructure',
        ringkas:
          'Komputasi utama, penyimpanan skala besar, HCI, dan fasilitas ruang server terproteksi.',
        items: [
          {
            nama: 'Enterprise Servers',
            ringkas: 'Rackmount, blade, dan tower server untuk beban kerja korporat.',
            detail:
              'Penyediaan server komputasi utama beserta konfigurasi redundansi dan instalasi di lokasi klien.',
            contohVendor: ['Dell', 'HPE', 'Lenovo', 'IBM'],
          },
          {
            nama: 'Enterprise Storage',
            ringkas: 'SAN, NAS, dan All-Flash Storage untuk penyimpanan & backup.',
            detail:
              'Arsitektur penyimpanan berkapasitas besar yang mendukung kebutuhan akses cepat dan pencadangan data institusi.',
          },
          {
            nama: 'Hyper-Converged Infrastructure (HCI)',
            ringkas: 'Komputasi, penyimpanan, dan jaringan terintegrasi dalam satu klaster.',
            detail:
              'Memudahkan manajemen sumber daya virtual dan skalabilitas pusat data modern.',
            contohVendor: ['Nutanix', 'VMware vSAN', 'Dell VxRail'],
          },
          {
            nama: 'Data Center Facilities',
            ringkas: 'Server rack, UPS, precision AC (PAC), dan fire suppression.',
            detail:
              'Penyiapan fasilitas pendukung ruang server agar perangkat beroperasi stabil dan aman.',
          },
        ],
      },
      {
        id: 'it-networking',
        kode: 'HW-02',
        kategori: 'hardware',
        judul: 'Enterprise Networking & Connectivity',
        ringkas:
          'Jaringan antar lantai, konektivitas cabang SD-WAN, Wi-Fi densitas tinggi, dan instalasi kabel terstruktur.',
        items: [
          {
            nama: 'Core & Distribution Switches',
            ringkas: 'Managed switch berkecepatan tinggi penghubung antar lantai dan gedung.',
            detail:
              'Perancangan topologi switching, segmentasi VLAN, dan keamanan port tingkat korporat.',
            contohVendor: ['Cisco', 'Aruba', 'Juniper', 'Huawei'],
          },
          {
            nama: 'Enterprise Routers & SD-WAN',
            ringkas: 'Pengatur lalu lintas data antar kantor cabang (branch connectivity).',
            detail:
              'Optimalisasi konektivitas multi-cabang dengan failover dan pengelolaan terpusat.',
          },
          {
            nama: 'Enterprise Wireless (Wi-Fi)',
            ringkas: 'Access Point kapasitas tinggi dengan wireless controller.',
            detail:
              'Cakupan nirkabel stabil untuk area perkantoran, pabrik, kampus, dan ruang publik.',
          },
          {
            nama: 'Structured Cabling',
            ringkas: 'Instalasi fiber optik dan kabel UTP Cat6/Cat6A beserta patch panel.',
            detail:
              'Penarikan jalur kabel rapi, pelabelan port, dan pengujian konektivitas titik jaringan.',
          },
        ],
      },
      {
        id: 'it-smart-office',
        kode: 'HW-03',
        kategori: 'hardware',
        judul: 'End-User Computing & Smart Office',
        ringkas:
          'IT Produk unggulan: PC All In One, Interactive Flat Panel (IFP) opsi TKDN/OEM, serta Printing & Toner (baru maupun bekas).',
        items: [
          {
            nama: 'PC All In One (TKDN & OEM)',
            ringkas: 'Penjualan PC All In One (AIO) siap pakai termasuk opsi TKDN maupun skema OEM/White Label.',
            detail:
              'Unit komputasi PC All In One untuk kebutuhan kantor, kampus, maupun pengadaan institusi dengan dukungan opsi TKDN dan kustomisasi merek OEM.',
          },
          {
            nama: 'Interactive Flat Panel / IFP (TKDN & OEM)',
            ringkas: 'Layar pintar interaktif (IFP) untuk ruang rapat modern dan ruang belajar digital.',
            detail:
              'Penjualan Interactive Flat Panel (IFP) dengan dukungan opsi TKDN maupun skema OEM/White Label serta instalasi ruang rapat/kelas.',
            contohVendor: ['Logitech', 'Poly', 'Yealink'],
          },
          {
            nama: 'Printing & Toner (Baru & Bekas)',
            ringkas: 'Penjualan mesin printing baru maupun bekas serta pasokan toner.',
            detail:
              'Menyediakan unit mesin printing kondisi baru maupun rekondisi/bekas teruji lengkap dengan suplai toner untuk kebutuhan cetak operasional kantor dan bisnis.',
          },
        ],
      },
      {
        id: 'it-physical-security',
        kode: 'HW-04',
        kategori: 'hardware',
        judul: 'Physical Security & IoT',
        ringkas:
          'Kamera pengawas analitik (CCTV), kontrol akses pintu, turnstile, dan mesin absensi biometrik.',
        items: [
          {
            nama: 'Enterprise Surveillance (CCTV Analitik)',
            ringkas: 'IP Camera pengenal wajah/plat nomor beserta NVR berkapasitas besar.',
            detail:
              'Pengawasan area kantor, gudang, dan ritel yang terhubung dengan jaringan NVR internal.',
          },
          {
            nama: 'Access Control, Turnstile & Biometrik',
            ringkas: 'Akses pintu RFID/face recognition, gerbang lobi, dan absensi terintegrasi.',
            detail:
              'Terhubung langsung dengan alur pencatatan kehadiran ke sistem kepegawaian atau HRIS.',
          },
        ],
      },
      {
        id: 'sw-cybersecurity',
        kode: 'SW-01',
        kategori: 'software',
        judul: 'Cybersecurity & Data Protection',
        ringkas:
          'Firewall generasi lanjut (NGFW), keamanan endpoint berbasis EDR, dan sistem backup otomatis.',
        items: [
          {
            nama: 'Network Security (NGFW)',
            ringkas: 'Perlindungan perimeter jaringan dan inspeksi lalu lintas terenkripsi.',
            detail:
              'Implementasi kebijakan firewall dan segmentasi keamanan jaringan korporat.',
            contohVendor: ['Fortinet', 'Palo Alto', 'Sophos'],
          },
          {
            nama: 'Endpoint Security (EDR)',
            ringkas: 'Antivirus korporat berbasis AI dan respons insiden perangkat pengguna.',
            detail:
              'Deteksi ancaman proaktif pada laptop, server, dan workstation perusahaan.',
            contohVendor: ['CrowdStrike', 'SentinelOne', 'Trend Micro'],
          },
          {
            nama: 'Backup & Disaster Recovery',
            ringkas: 'Pencadangan otomatis dan pemulihan bencana sistem bisnis.',
            detail:
              'Menjaga kontinuitas operasional dan pemulihan cepat atas gangguan data.',
            contohVendor: ['Veeam', 'Veritas'],
          },
        ],
      },
      {
        id: 'sw-virtualization-cloud',
        kode: 'SW-02',
        kategori: 'software',
        judul: 'Virtualization & Cloud Solutions',
        ringkas:
          'Platform hypervisor untuk konsolidasi server dan manajemen infrastruktur hybrid cloud.',
        items: [
          {
            nama: 'Virtualization Platform',
            ringkas: 'Hypervisor untuk membagi satu server fisik menjadi banyak mesin virtual.',
            detail:
              'Efisiensi utilisasi perangkat keras dan manajemen beban kerja virtual.',
            contohVendor: ['VMware vSphere', 'Proxmox', 'Red Hat'],
          },
          {
            nama: 'Cloud Migration & Hybrid Cloud',
            ringkas: 'Lisensi dan pengelolaan infrastruktur cloud publik maupun privat.',
            detail:
              'Perencanaan migrasi sistem bertahap sesuai kebijakan keamanan data klien.',
            contohVendor: ['AWS', 'Microsoft Azure', 'Google Cloud'],
          },
        ],
      },
      {
        id: 'sw-enterprise-apps',
        kode: 'SW-03',
        kategori: 'software',
        judul: 'DMS, SMS Hybrid & HRIS (Produk Sistem GMG)',
        ringkas:
          'Sistem internal web kustom lintas modul (DMS), sistem direct sales hybrid offline & online (SMS), serta HRIS terpisah khusus SDM.',
        items: [
          {
            nama: 'DMS (Digital Management System)',
            ringkas: 'Sistem internal web custom dengan lingkup luas: gabungan CRM, HRIS, Finance, dan modul operasional.',
            detail:
              'Produk sistem internal web fleksibel yang dirancang dan dikustomisasi sesuai alur kerja perusahaan, mampu menggabungkan berbagai kebutuhan seperti CRM, HRIS, Finance, manajemen aset, dan laporan operasional.',
            unggulanProdukGmg: true,
          },
          {
            nama: 'SMS (Sales Management System — Hybrid)',
            ringkas: 'Solusi direct sales & marketing terintegrasi digital dengan tim sales offline & sistem online.',
            detail:
              'Berfokus penuh mendukung penjualan klien secara hybrid: memadukan tim direct sales lapangan (offline team) dengan sistem penjualan & pemasaran digital (online system) yang disediakan GMG.',
            unggulanProdukGmg: true,
          },
          {
            nama: 'HRIS (Produk Khusus SDM / HR)',
            ringkas: 'Sistem HRIS terpisah yang fokus menangani kompleksitas pengelolaan SDM/HR.',
            detail:
              'Produk tersendiri khusus bidang kepegawaian dengan cakupan lengkap dan kompleks—mulai dari absensi terintegrasi, manajemen shift, cuti, lembur, hingga administrasi SDM.',
            unggulanProdukGmg: true,
          },
          {
            nama: 'Otomasi Alur Kerja & Integrasi Sistem',
            ringkas: 'Integrasi antar-modul operasional, API pihak ketiga, serta lisensi kolaborasi kerja.',
            detail:
              'Mendukung integrasi DMS, SMS, dan HRIS ke ekosistem kerja perusahaan seperti Microsoft 365, Google Workspace, maupun perangkat biometrik.',
            contohVendor: [
              'Microsoft 365',
              'Google Workspace',
              'Odoo',
              'SAP',
            ],
          },
        ],
      },
      {
        id: 'sw-nms-itsm',
        kode: 'SW-04',
        kategori: 'software',
        judul: 'IT Service & Network Management (NMS & ITSM)',
        ringkas:
          'Pemantauan kesehatan server secara real-time dan sistem ticketing layanan IT internal.',
        items: [
          {
            nama: 'Network Monitoring System (NMS)',
            ringkas: 'Monitoring performa jaringan, server, dan peringatan dini gangguan.',
            detail:
              'Menampilkan metrik utilitas perangkat dan notifikasi status infrastruktur secara terpusat.',
            contohVendor: ['SolarWinds', 'PRTG', 'Zabbix'],
          },
          {
            nama: 'IT Service Management (ITSM)',
            ringkas: 'Sistem ticketing gangguan dan inventarisasi aset perangkat IT perusahaan.',
            detail:
              'Menjaga SLA penanganan insiden dan riwayat pemeliharaan aset IT.',
          },
        ],
      },
    ],
  },
  {
    id: 'ruangkarya',
    namaBrand: 'RuangKarya by GMG',
    subjudul: 'Divisi 2 · General Contractor, Workspace, Interior & Print Production',
    tagline:
      'Konstruksi sipil ringan, interior & custom furniture, huruf timbul 3D, booth pameran, dan percetakan komersial.',
    positioning:
      'Spesialis desain & fit-out interior kantor/ritel, pekerjaan sipil gedung/gudang, fabrikasi huruf timbul (architectural signage), booth pameran, serta percetakan skala besar.',
    comproFokus:
      'Company Profile Track Interior & Signage: dokumentasi visual hasil renovasi, gambar konsep tata ruang, fabrikasi huruf timbul, serta booth & branding komersial.',
    dokumenResmiCatatan:
      'Tetap menggunakan legalitas, rekening, dan Faktur Pajak resmi PT Galaksi Mitra Gemilang dengan keterangan unit proyek RuangKarya by GMG.',
    kelompok: [
      {
        id: 'rk-sipil',
        kode: 'RK-01',
        kategori: 'konstruksi_interior',
        judul: 'Kontraktor Sipil (Civil & Structural Works)',
        ringkas: 'Pembangunan gedung, renovasi struktur, ruko, kafe, kantor, dan gudang.',
        items: [
          {
            nama: 'Pembangunan & Renovasi Struktur',
            ringkas: 'Pekerjaan sipil umum untuk fasilitas komersial dan perkantoran.',
            detail:
              'Dijalankan dengan skema main contractor oleh PT GMG bersama jaringan mitra kontraktor pelaksana terverifikasi.',
          },
        ],
      },
      {
        id: 'rk-interior',
        kode: 'RK-02',
        kategori: 'konstruksi_interior',
        judul: 'Kontraktor Interior (Interior Design & Fit-Out)',
        ringkas: 'Custom furniture, partisi ruang kerja, plafon, pencahayaan, dan tata ruang kantor/ritel.',
        items: [
          {
            nama: 'Interior Design & Workspace Fit-Out',
            ringkas: 'Penataan ruang kantor, ruang rapat pintar, dan gerai ritel.',
            detail:
              'Terintegrasi dengan kesiapan jalur listrik, jaringan kabel LAN, dan dudukan perangkat audio-visual.',
          },
        ],
      },
      {
        id: 'rk-signage',
        kode: 'RK-03',
        kategori: 'konstruksi_interior',
        judul: 'Huruf Timbul (Architectural Signage & 3D Lettering)',
        ringkas: 'Fabrikasi signage, signboard eksterior/interior, wayfinding, dan media periklanan.',
        items: [
          {
            nama: '3D Lettering & Signage Eksterior/Interior',
            ringkas: 'Huruf timbul akrilik, stainless, LED neon box, dan papan petunjuk arah.',
            detail:
              'Sering menjadi pintu masuk kolaborasi saat klien sedang rebranding, pindah kantor, atau pembukaan cabang baru.',
          },
        ],
      },
      {
        id: 'rk-booth',
        kode: 'RK-04',
        kategori: 'konstruksi_interior',
        judul: 'Booth Exhibition & Pop-Up Retail Display',
        ringkas: 'Fabrikasi booth pameran, pop-up store, dan display produk ritel.',
        items: [
          {
            nama: 'Exhibition Booth & Event Fabrication',
            ringkas: 'Produksi struktur booth siap pasang untuk pameran dan aktivasi ritel.',
            detail:
              'Dapat dipadukan dengan penyewaan Videotron/Digital Signage untuk kebutuhan visual acara.',
          },
        ],
      },
      {
        id: 'rk-print',
        kode: 'RK-05',
        kategori: 'konstruksi_interior',
        judul: 'Cetakan Custom (Commercial Printing)',
        ringkas: 'Layanan percetakan custom satu pintu: kemasan, brosur, katalog, stiker branding, dan cetak format besar.',
        items: [
          {
            nama: 'Cetakan Custom, Packaging & Format Besar',
            ringkas: 'Backdrop, banner, stiker vinyl, brosur, katalog, poster, kartu nama, hingga kemasan custom.',
            detail:
              'Layanan produksi cetakan custom terpadu oleh RuangKarya by GMG untuk mendukung kebutuhan promosi, kemasan, dan identitas merek klien secara konsisten dari desain hingga siap pakai.',
          },
        ],
      },
    ],
  },
];

export const BLUEPRINT_SKEMA_KOMERSIAL: readonly BlueprintSkemaKomersial[] = [
  {
    id: 'jual_putus_tender',
    judul: 'Pengadaan & Tender (Jual Putus)',
    badge: 'Cash-Cow · Swasta & Pemerintah',
    ringkas:
      'Pengadaan perangkat keras IT, lisensi perangkat lunak, hingga paket renovasi & signage secara resmi.',
    detail:
      'Melayani pengadaan korporasi swasta maupun instansi dengan dukungan entitas PT berstatus PKP (e-Faktur resmi), penawaran terstruktur, dan jaringan prinsipal/distributor.',
    targetSegmen: 'Korporasi B2B, Manufaktur, Pendidikan, & Instansi Pemerintah',
  },
  {
    id: 'sewa_rental',
    judul: 'Penjualan Printing & Toner (Baru & Bekas)',
    badge: 'Unit Baru, Rekondisi & Toner',
    ringkas:
      'Penyediaan mesin printing baru maupun bekas teruji serta pasokan toner rutin untuk operasional kantor dan bisnis.',
    detail:
      'Memberikan fleksibilitas pilihan anggaran pengadaan cetak—unit baru bergaransi maupun bekas siap pakai lengkap dengan suplai toner.',
    targetSegmen: 'Perusahaan Berkembang, Kantor Operasional, Sekolah, & Percetakan',
  },
  {
    id: 'software_custom',
    judul: 'Implementasi DMS, SMS Hybrid & HRIS',
    badge: 'Produk & Kustomisasi Digital',
    ringkas:
      'DMS web kustom (gabungan CRM, HRIS, Finance, dll.), SMS hybrid (tim offline + sistem online), serta HRIS khusus SDM kompleks.',
    detail:
      'Dapat digunakan terpisah sesuai kebutuhan prioritas perusahaan maupun diintegrasikan bersama IT Produk (PC All In One & IFP).',
    targetSegmen: 'UMKM, Startup, Distributor, Manufaktur, & Perusahaan Multi-Cabang',
  },
  {
    id: 'kemitraan_subkon',
    judul: 'Kemitraan Main Contractor & Sub-Kontraktor',
    badge: 'Model Operasional Ramping (Lean)',
    ringkas:
      'PT GMG bertindak sebagai penanggung jawab utama kontrak bersama jaringan mitra kontraktor dan spesialis signage.',
    detail:
      'Menjaga efisiensi biaya tetap perusahaan di tahap akselerasi tanpa mengorbankan kapasitas eksekusi proyek sipil, interior, dan huruf timbul.',
    targetSegmen: 'Pemilik Gedung, Kafe/Ritel, Kantor Baru, & Mitra Kontraktor',
  },
];

export const BLUEPRINT_SINERGI_CROSS_SELLING: readonly BlueprintSinergiCrossSelling[] = [
  {
    id: 'sinergi-renovasi-ke-it',
    pintuMasuk: 'Proyek Renovasi Kantor, Ruko, Kafe, atau Gudang Baru',
    divisiAsal: 'ruangkarya',
    peluangLanjutan:
      'Setiap klien yang membangun atau merenovasi ruang fisik pasti membutuhkan infrastruktur digital di dalam gedung tersebut.',
    daftarProdukItTerkait: [
      'Penarikan kabel LAN Cat6/Fiber & Enterprise Wi-Fi',
      'Sistem CCTV Analitik & NVR',
      'Mesin Absensi Biometrik & Access Control Lobi',
      'Komputer Kasir (POS), PC AIO & Server Lokal',
    ],
    skemaKemitraan:
      'GMG bertindak sebagai Main Contractor satu pintu dengan mitra pelaksana sipil/interior, sekaligus memasok seluruh paket IT.',
  },
  {
    id: 'sinergi-signage-ke-it',
    pintuMasuk: 'Pemesanan Huruf Timbul (3D Signage) & Commercial Printing',
    divisiAsal: 'ruangkarya',
    peluangLanjutan:
      'Perusahaan yang memesan huruf timbul umumnya sedang melakukan rebranding, pembukaan cabang baru, atau pindah kantor.',
    daftarProdukItTerkait: [
      'Pengadaan PC All In One & IFP (opsi TKDN/OEM) serta mesin Printing & Toner (baru/bekas)',
      'Implementasi SMS Hybrid (tim sales offline + sistem online)',
      'Implementasi DMS web custom & HRIS khusus SDM',
      'Paket Cetakan custom untuk materi promosi & branding kantor baru',
    ],
    skemaKemitraan:
      'Menjadikan pesanan signage dengan nilai masuk terjangkau sebagai pintu pembuka relasi jangka panjang dengan pengambil keputusan.',
  },
];

export const BLUEPRINT_KBLI_LIST: readonly BlueprintKbliItem[] = [
  {
    kode: '46511',
    nama: 'Perdagangan Besar Komputer dan Perlengkapan Komputer',
    divisi: 'gmg_technology',
    catatan: 'Mencakup server, storage, PC AIO, laptop, dan perangkat jaringan.',
  },
  {
    kode: '46512',
    nama: 'Perdagangan Besar Piranti Lunak',
    divisi: 'gmg_technology',
    catatan: 'Lisensi Microsoft 365, Google Workspace, antivirus EDR, dan software bisnis.',
  },
  {
    kode: '62029',
    nama: 'Aktivitas Konsultasi Komputer & Manajemen Fasilitas Komputer Lainnya',
    divisi: 'gmg_technology',
    catatan: 'Jasa system integrator, implementasi ERP, dan pengembangan aplikasi kustom.',
  },
  {
    kode: '43211',
    nama: 'Instalasi Listrik & Jaringan Kabel Terstruktur',
    divisi: 'gmg_technology',
    catatan: 'Pekerjaan structured cabling fiber optik/UTP, CCTV, dan akses pintu.',
  },
  {
    kode: '43304',
    nama: 'Dekorasi Interior',
    divisi: 'ruangkarya',
    catatan: 'Pekerjaan interior design & fit-out, partisi, plafon, dan custom furniture.',
  },
  {
    kode: '41012',
    nama: 'Konstruksi Gedung Perkantoran',
    divisi: 'ruangkarya',
    catatan: 'Untuk tender konstruksi sipil pemerintah wajib memenuhi syarat SBU Konstruksi.',
  },
  {
    kode: '73100 / 18111',
    nama: 'Periklanan / Industri Pencetakan Umum',
    divisi: 'ruangkarya',
    catatan: 'Pembuatan signage, huruf timbul, booth pameran, dan percetakan komersial.',
  },
];

export const BLUEPRINT_CATATAN_RISIKO_TENDER = {
  swastaB2B:
    'Pasar korporasi swasta sangat fleksibel dan menghargai vendor berstatus PKP yang sanggup menangani renovasi ruang sekaligus instalasi jaringan, server, CCTV, dan access control dalam satu pintu.',
  pemerintahBumn:
    'Untuk proyek konstruksi sipil pemerintah/BUMN terdapat persyaratan khusus Sertifikat Badan Usaha (SBU) konstruksi, sedangkan untuk segmen komersial swasta kelengkapan NIB OSS RBA dan status PKP sudah memadai.',
} as const;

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
