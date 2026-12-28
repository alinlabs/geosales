import type {
  BlueprintDivisi,
  BlueprintKbliItem,
  BlueprintSinergiCrossSelling,
  BlueprintSkemaKomersial,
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

export {
  BLUEPRINT_LEGAL_CHECKLIST_SEED,
  BLUEPRINT_GTM_SEED,
  BLUEPRINT_BUDGET_SEED,
  BLUEPRINT_SOP_KPI_LIST,
  BLUEPRINT_LND_MODULES,
  BLUEPRINT_COMPRO_TRACKS,
  BLUEPRINT_MILESTONE_SEED,
} from './blueprint-seeds.ts';
