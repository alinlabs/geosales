import { BeritaSchema } from '@/data/loader';
import type { Berita } from '@/types/domain';
import { z } from 'zod';

/**
 * DATA SEED INTERNAL (DEV / PREVIEW / UNIT TEST ONLY)
 * Dilarang mengimpor atau menampilkan data ini pada route publik produksi (`/berita`, `/sitemap.xml`).
 * Seluruh artikel contoh disusun untuk menguji pagination, filter kategori/tag, redirect slugLama,
 * perbedaan tanggalKejadian vs tanggalPublikasi, serta isolasi status non-published.
 */
const DEV_SEED_BERITA_RAW: Berita[] = [
  {
    id: 'seed-dev-tkdn-permenperin-35-2025',
    slug: 'panduan-kesiapan-dokumen-oem-pc-aio-dan-tkdn',
    slugLama: ['catatan-awal-persiapan-oem-dan-tkdn'],
    judul:
      '[Contoh Seed] Memahami Kesiapan Dokumen Kerja Sama OEM PC All-in-One dan Alur Verifikasi TKDN',
    ringkasan:
      'Ringkasan teknis mengenai pemisahan peran antara fasilitator OEM/White Label dengan verifikator resmi serta kelengkapan dokumen pendukung proses TKDN.',
    isi: `Pengadaan perangkat komputasi seperti PC All-in-One dan Interactive Flat Panel (IFP) bermerek lokal memerlukan persiapan administratif yang tertata sejak tahap perancangan kerja sama pabrikan.\n\n## Pemisahan Peran Fasilitator dan Otoritas Resmi\n\nDalam ekosistem manufaktur OEM maupun White Label, fasilitator membantu menyelaraskan komunikasi spesifikasi antara pemilik merek dan mitra pabrik serta merapikan kesiapan berkas administratif. Penilaian, verifikasi lapangan, perhitungan persentase, hingga penerbitan sertifikat resmi TKDN tetap sepenuhnya menjadi kewenangan Kementerian Perindustrian bersama Lembaga Verifikasi Independen (LVI) yang ditunjuk.\n\n## Kelengkapan Administratif yang Umumnya Disiapkan\n\nOrganisasi pemilik merek umumnya perlu memastikan kejelasan izin usaha (NIB/IUI sesuai bidang), struktur Bill of Materials (BOM), dokumen kepabeanan bila terdapat komponen impor, serta konsistensi spesifikasi teknis perangkat sebelum memasuki tahapan verifikasi formal di portal resmi.`,
    kategori: 'OEM, White Label & TKDN',
    kategoriSlug: 'oem-white-label-tkdn',
    tags: ['pc-all-in-one', 'interactive-flat-panel', 'tkdn', 'pengadaan-b2b'],
    penulis: 'Tim Riset Produk & Kepatuhan GMG (Seed)',
    editor: 'Redaksi Internal GMG (Seed)',
    gambarUtamaUrl: null,
    gambarAlt: null,
    ogImageUrl: null,
    status: 'published',
    tanggalKejadian: '2025-09-12',
    tanggalPublikasi: '2026-01-15',
    tanggalTerjadwal: null,
    tanggalPembaruan: '2026-02-01',
    seoTitle:
      '[Seed] Kesiapan Dokumen OEM PC All-in-One & Alur TKDN — GMG',
    seoDescription:
      'Contoh artikel seed pengembangan tentang persiapan dokumen kerja sama OEM PC All-in-One, IFP, dan alur resmi verifikasi TKDN.',
    canonicalUrl: null,
    referensiSumber: [
      {
        judul: 'Portal Informasi Peningkatan Penggunaan Produk Dalam Negeri (P3DN)',
        url: 'https://tkdn.kemenperin.go.id/',
        penerbit: 'Kementerian Perindustrian Republik Indonesia',
        tanggalPublikasi: '2025-09-12',
      },
    ],
  },
  {
    id: 'seed-dev-sales-marketing-terintegrasi',
    slug: 'menyelaraskan-direct-sales-dan-paid-ads-b2b',
    judul:
      '[Contoh Seed] Menyelaraskan Aktivitas Direct Sales Lapangan dengan Kampanye Digital Paid Ads',
    ringkasan:
      'Bagaimana penyelarasan narasi pada TikTok, Instagram, dan Meta/Google Ads membantu kesiapan tim direct sales saat menindaklanjuti prospek B2B.',
    isi: `Salah satu hambatan umum pada pertumbuhan komersial B2B maupun B2C adalah terputusnya koordinasi antara kampanye iklan digital dengan tindak lanjut tenaga penjualan di lapangan.\n\n## Konsistensi Pesan Antar Kanal\n\nKetika tim pengelola media sosial (TikTok, Instagram, Facebook) dan pengelola iklan (Meta Ads, Google Ads, TikTok Ads) memakai proposisi nilai yang sama dengan panduan tim direct sales, prospek menerima informasi ruang lingkup yang lebih akurat sebelum berdiskusi.\n\n## Evaluasi Berbasis Data Operasional\n\nDaripada menjanjikan angka konversi atau ROAS tetap di awal tanpa data historis, evaluasi berkala difokuskan pada kualitas pertanyaan masuk, rasio respons, dan penyesuaian materi kampanye sesuai masukan tim lapangan.`,
    kategori: 'Sales & Marketing',
    kategoriSlug: 'sales-marketing',
    tags: ['direct-sales', 'social-media', 'paid-ads'],
    penulis: 'Tim Operasional Komersial GMG (Seed)',
    editor: 'Redaksi Internal GMG (Seed)',
    gambarUtamaUrl: null,
    gambarAlt: null,
    ogImageUrl: null,
    status: 'published',
    tanggalKejadian: null,
    tanggalPublikasi: '2026-01-22',
    tanggalTerjadwal: null,
    tanggalPembaruan: null,
    seoTitle:
      '[Seed] Menyelaraskan Direct Sales & Kampanye Paid Ads — GMG',
    seoDescription:
      'Contoh artikel seed tentang koordinasi tenaga penjualan direct sales, media sosial, dan periklanan digital secara terukur.',
    canonicalUrl: null,
    referensiSumber: [],
  },
  {
    id: 'seed-dev-software-automation-audit',
    slug: 'langkah-audit-alur-kerja-sebelum-otomasi-ai',
    judul:
      '[Contoh Seed] Audit Alur Kerja Operasional Sebelum Membangun Website Kustom dan Otomasi AI',
    ringkasan:
      'Alasan pemetaan alur kerja, otorisasi peran, dan kebersihan data harus mendahului implementasi sistem web maupun otomasi AI di perusahaan.',
    isi: `Menerapkan otomasi atau asisten berbasis AI pada proses bisnis yang belum terstruktur justru berisiko mempercepat kesalahan administratif.\n\n## Audit Proses dan Kebutuhan Nyata\n\nSebelum menyusun arsitektur website atau aplikasi web kustom, organisasi perlu memetakan siapa yang memasukkan data, siapa yang meninjau, dan titik mana yang membutuhkan validasi manual.\n\n## Implementasi Bertahap dan Terdokumentasi\n\nPenerapan modul secara bertahap disertai dokumentasi teknis dan kontrol akses berbasis peran (RBAC) memudahkan tim internal beradaptasi sekaligus menjaga keamanan data.`,
    kategori: 'Software & AI Automation',
    kategoriSlug: 'software-ai-automation',
    tags: ['aplikasi-web', 'ai-automation'],
    penulis: 'Tim Rekayasa Perangkat Lunak GMG (Seed)',
    editor: 'Redaksi Internal GMG (Seed)',
    gambarUtamaUrl: null,
    gambarAlt: null,
    ogImageUrl: null,
    status: 'published',
    tanggalKejadian: null,
    tanggalPublikasi: '2026-02-05',
    tanggalTerjadwal: null,
    tanggalPembaruan: null,
    seoTitle:
      '[Seed] Audit Alur Kerja Sebelum Website Kustom & Otomasi AI — GMG',
    seoDescription:
      'Contoh artikel seed tentang audit proses kerja, kontrol akses, dan implementasi bertahap software kustom serta otomasi AI.',
    canonicalUrl: null,
    referensiSumber: [
      {
        judul: 'Structured Data Article Guidelines',
        url: 'https://developers.google.com/search/docs/appearance/structured-data/article',
        penerbit: 'Google Search Central',
        tanggalPublikasi: '2025-11-01',
      },
    ],
  },
  {
    id: 'seed-dev-wawasan-pengadaan-transparan',
    slug: 'tata-kelola-dokumentasi-pengadaan-b2b-bertahap',
    judul:
      '[Contoh Seed] Standar Dokumentasi Pengadaan B2B untuk Kebutuhan Multi-Divisi',
    ringkasan:
      'Pencatatan spesifikasi, izin publikasi portofolio, dan kontrol dokumen non-publik dalam kerja sama pengadaan lintas sektor.',
    isi: `Pengadaan barang dan jasa untuk kebutuhan korporasi maupun institusi menuntut kejelasan spesifikasi teknis dan kepatuhan administrasi sejak diskusi awal.\n\n## Keterlacakan Dokumen dan Ruang Lingkup\n\nSetiap perubahan ruang lingkup kerja sama sebaiknya terdokumentasi dengan baik, termasuk pemisahan antara dokumen informasi umum yang boleh dibagikan dengan dokumen internal perusahaan maupun klien yang bersifat rahasia.`,
    kategori: 'Wawasan Industri & Tata Kelola',
    kategoriSlug: 'wawasan-industri',
    tags: ['pengadaan-b2b'],
    penulis: 'Tim Tata Kelola GMG (Seed)',
    editor: 'Redaksi Internal GMG (Seed)',
    gambarUtamaUrl: null,
    gambarAlt: null,
    ogImageUrl: null,
    status: 'published',
    tanggalKejadian: null,
    tanggalPublikasi: '2026-02-12',
    tanggalTerjadwal: null,
    tanggalPembaruan: null,
    seoTitle:
      '[Seed] Tata Kelola Dokumentasi Pengadaan B2B — GMG',
    seoDescription:
      'Contoh artikel seed mengenai pentingnya kejelasan spesifikasi dan pemisahan dokumen publik vs sensitif dalam pengadaan B2B.',
    canonicalUrl: null,
    referensiSumber: [],
  },
  {
    id: 'seed-dev-draft-belum-tayang',
    slug: 'draf-internal-tidak-boleh-tampil-publik',
    judul: '[Contoh Seed DRAFT] Catatan Internal Belum Ditinjau',
    ringkasan:
      'Artikel berstatus draft ini hanya ada untuk menguji bahwa filter publik dan sitemap tidak pernah membocorkan draf.',
    isi: `Konten ini berstatus draft dan tidak boleh tampil di halaman daftar berita publik, halaman detail, maupun sitemap.xml.`,
    kategori: 'Wawasan Industri & Tata Kelola',
    kategoriSlug: 'wawasan-industri',
    tags: ['pengadaan-b2b'],
    penulis: 'Penulis Internal (Seed)',
    editor: null,
    gambarUtamaUrl: null,
    gambarAlt: null,
    ogImageUrl: null,
    status: 'draft',
    tanggalKejadian: null,
    tanggalPublikasi: null,
    tanggalTerjadwal: null,
    tanggalPembaruan: null,
    seoTitle: '[Seed DRAFT] Tidak Publik',
    seoDescription: 'Tidak boleh terindeks.',
    canonicalUrl: null,
    referensiSumber: [],
  },
];

export function getDevSeedBerita(): Berita[] {
  return z.array(BeritaSchema).parse(DEV_SEED_BERITA_RAW);
}
