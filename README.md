# PT Galaksi Mitra Gemilang (GMG) — Dokumentasi Teknis Lengkap

[![React](https://img.shields.io/badge/React-19.0.1-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![React Router](https://img.shields.io/badge/React_Router-8.5.3_SSR-CA4245?logo=reactrouter&logoColor=white)](https://reactrouter.com/)
[![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite_Strict-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)
[![Vercel](https://img.shields.io/badge/Vercel-SSR_Ready-000000?logo=vercel&logoColor=white)](https://vercel.com/)

> Dokumentasi teknis mutakhir untuk situs publik dan portal admin internal **PT Galaksi Mitra Gemilang (GMG)** (`pt-gmg`). Seluruh isi dokumen disusun langsung dari kode sumber aktif, tanpa data dummy atau simulasi lokal pada portal internal.

---

## Daftar Isi

1. [Ringkasan Sistem](#1-ringkasan-sistem)
2. [Arsitektur Aplikasi & Sumber Data Tunggal SQL](#2-arsitektur-aplikasi--sumber-data-tunggal-sql)
3. [Stack Teknologi](#3-stack-teknologi)
4. [Struktur Direktori](#4-struktur-direktori)
5. [Peta Routing Aplikasi](#5-peta-routing-aplikasi)
6. [Skema Database Cloudflare D1](#6-skema-database-cloudflare-d1)
7. [API Cloudflare Worker (`worker.js`)](#7-api-cloudflare-worker-workerjs)
8. [Cache Sementara RAM & Sinkronisasi Realtime SQL (`d1RealtimeCache`)](#8-cache-sementara-ram--sinkronisasi-realtime-sql-d1realtimecache)
9. [Integrasi Google Apps Script & Google Drive Live](#9-integrasi-google-apps-script--google-drive-live)
10. [Integrasi ImageKit.io & Kompresi Gambar WebP](#10-integrasi-imagekitio--kompresi-gambar-webp)
11. [Deteksi Pembaruan UI Otomatis](#11-deteksi-pembaruan-ui-otomatis)
12. [Keamanan, Sesi Online, Host-Aware Routing & RBAC](#12-keamanan-sesi-online-host-aware-routing--rbac)
13. [Konfigurasi Environment Variables & Secrets](#13-konfigurasi-environment-variables--secrets)
14. [Deployment Vercel (`vercel.json` + Serverless SSR)](#14-deployment-vercel-verceljson--serverless-ssr)
15. [Pengembangan, Build & Pengujian (41 File Test)](#15-pengembangan-build--pengujian-41-file-test)
16. [Panduan Deployment Produksi End-to-End](#16-panduan-deployment-produksi-end-to-end)
17. [Pemecahan Masalah (Troubleshooting)](#17-pemecahan-masalah-troubleshooting)

---

## 1. Ringkasan Sistem

Aplikasi **`gmg-website`** (`v0.1.0`) menyatukan situs web perusahaan publik dan portal admin internal 100% online dalam satu aplikasi **React Router 8 SSR** berbasis Express + Vite:

- **Situs Web Publik**: Beranda perusahaan, katalog solusi, layanan & detail layanan, portofolio, tentang perusahaan, berita & artikel SEO, formulir kontak live, kebijakan privasi, syarat & ketentuan, serta endpoint SEO dinamis (`/sitemap.xml`, `/robots.txt`).
- **Portal Admin Internal (100% Online SQL + Cloud Drive)**: Dashboard eksekutif agregasi live SQL, manajemen milestone/pencapaian, keuangan umum (rencana, pemasukan, pengeluaran dengan kategori transaksi dinamis & bukti ImageKit), rencana anggaran 3 bulan, catatan tim (+ lampiran gambar ImageKit), arsip dokumen Google Drive nyata (unggah berkas, Google Docs, Google Sheets, serta rak folder dinamis dari Drive), daftar periksa legalitas & pajak, database klien & geomarketing Leaflet, matriks layanan pelanggan (6 lini solusi), database mitra/prinsipal & produk, CMS berita/portofolio/media, manajemen pengguna D1, log audit D1, serta pengaturan & diagnostik konektivitas live.

| Atribut Proyek | Nilai Aktual di Kode |
| :--- | :--- |
| Nama paket (`package.json`) | `gmg-website` (`private: true`, `type: "module"`) |
| Versi | `0.1.0` |
| Nama metadata (`metadata.json`) | `pt-gmg` |
| Runtime lokal / standalone | Node.js + Express (`server.ts`) port default `3000` (`0.0.0.0`) |
| Runtime produksi Vercel | Serverless Function `/api/index` (`api/index.ts` -> `server.ts`) + Edge CDN `build/client` |
| Mode rendering | SSR aktif (`ssr: true` di `react-router.config.ts`) |
| Bahasa antarmuka | Bahasa Indonesia (`lang="id"`) |
| Tema bawaan | Dark mode (`initialTheme = 'dark'`, cookie-backed via `ThemeProvider`) |
| Endpoint Worker | `https://web.pt-gmg-id.workers.dev` |
| Database D1 | `database-gmg` (binding: `D1`, ID: `d8b2e011-e16e-4c31-a43f-0dfabb3c9598`) |
| Host publik / admin | `pt-gmg.com` / `pt-gmg.vercel.app` / `admin.pt-gmg.com` |

---

## 2. Arsitektur Aplikasi & Sumber Data Tunggal SQL

Seluruh data operasional portal admin menggunakan **Cloudflare D1 SQL sebagai satu-satunya sumber kebenaran (*Single Source of Truth*)**. Tidak ada pembacaan JSON lokal, IndexedDB persisten, atau array data dummy/simulasi untuk modul operasional portal.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           Browser / Klien Web                              │
│  • React 19 + React Router 8 SPA/SSR + Tailwind CSS 4                      │
│  • d1RealtimeCache (RAM temp cache TTL 15 dtk, poll 20 dtk,                │
│    BroadcastChannel antar-tab, mutasi POST/PUT/DELETE langsung ke D1 SQL)  │
│  • ImageCompressionControl (Canvas -> WebP maks 1080px, rasio tetap)       │
│  • AppUpdateGuard (cek buildId baru via /api/app-version + auto-recovery)  │
└───────────────────┬────────────────────────────────────┬───────────────────┘
                    │ HTTPS (Same-Origin + Cookie HttpOnly / X-GMG-Admin-Token)
                    ▼                                    ▼
┌─────────────────────────────────────────┐  ┌───────────────────────────────┐
│  Server Frontend (Express + SSR)        │  │  Preferensi UI Ringan (Browser)│
│  vercel.json -> api/index.ts ->         │  │  • Cookie tema (dark/light)   │
│  server.ts + build/server/index.js      │  │  • localStorage prefs WebP    │
│  • evaluateAdminHostRequest()           │  │  • localStorage draft non-bisnis│
│  • Cache-Control: no-store HTML & API   │  │  • sessionStorage UI reload   │
│  • Proxy /api/admin/* & /api/kontak     │  └───────────────────────────────┘
└───────────────────┬─────────────────────┘
                    │ HTTPS (Bearer Worker Token terverifikasi + JSON)
                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│            Cloudflare Worker `web` (public/code/cloudflare/worker.js)      │
│                     https://web.pt-gmg-id.workers.dev                      │
│  • CORS ketat berbasis env.ALLOWED_ORIGINS (UPPER_SNAKE_CASE)              │
│  • Autentikasi online sesi HMAC-SHA256 + PBKDF2-SHA256 (100.000 iterasi)   │
│  • Sinkronisasi D1: /api/sinkron/versi, /api/sinkron/batch, ETag, ?sejak=  │
│  • REST & proxy terautentikasi untuk D1, ImageKit.io, dan Apps Script      │
└──────────┬─────────────────────────┬──────────────────────────┬────────────┘
           │ Binding `env.D1`        │ HTTPS Basic Auth         │ HTTPS POST
           ▼                         ▼                          ▼
┌─────────────────────┐  ┌────────────────────────┐  ┌───────────────────────┐
│   Cloudflare D1     │  │      ImageKit.io       │  │  Google Apps Script   │
│   database-gmg      │  │  Folder induk default: │  │  public/code/google.gs│
│   21 tabel · 19 idx │  │  /gmg-image-drive      │  │  • Drive CRUD +       │
│   11 seed-*.sql     │  │  • /keuangan           │  │    list_folders       │
│   SQLite + FK ON    │  │  • /catatan            │  │  • Docs & Sheets CRUD │
└─────────────────────┘  └────────────────────────┘  │  • Backup Spreadsheet │
                                                     └───────────────────────┘
```

### Alur Middleware `server.ts`

1. `trust proxy` disetel ke `1` dan header `X-Powered-By` dinonaktifkan.
2. Deteksi mode produksi menggunakan `process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)` agar Vercel Serverless tidak pernah memuat `vite` dev middleware.
3. Evaluasi host-aware admin melalui `evaluateAdminHostRequest()` (`src/lib/keamanan/admin-host.ts`):
   - Membaca `x-forwarded-host` (elemen pertama) atau `host`.
   - Jika hostname cocok dengan `ADMIN_SITE_URL` (`admin.pt-gmg.com`), path `/` di-rewrite ke `/admin`, `/login` ke `/admin/login`, dan path portal lain diprefiks dengan `/admin` tanpa menyentuh `/assets/*`, `/gambar/*`, `/api/*`, `/_root.data`, atau `/__manifest`.
   - Jika `NODE_ENV=production` dan `REQUIRE_ADMIN_HOST_IN_PROD=true`, permintaan `/admin*` di luar host admin ditolak dengan `404`, `X-Robots-Tag: noindex, nofollow`, dan `Cache-Control: no-store, private`.
4. Penyajian aset statis produksi (`build/client/assets` immutable `1y`; `build/client` max-age `1h`, HTML `no-store`) dan pencegahan cache dokumen HTML untuk permintaan non-aset.
5. `app.listen(...)` dengan `keepAliveTimeout = 65_000` dan `headersTimeout = 66_000` hanya berjalan ketika `!process.env.VERCEL`; di Vercel fungsi serverless menggunakan `export default app` melalui `api/index.ts`.

---

## 3. Stack Teknologi

Diambil langsung dari `package.json`:

### Dependensi Runtime (`dependencies`)

| Paket | Versi | Fungsi Utama |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.1` | Pustaka UI utama (React 19) |
| `react-router` / `@react-router/dev` / `express` / `node` | `^8.5.3` | Routing SSR, loaders/actions, resource API routes |
| `express` | `^4.21.2` | HTTP server & adapter serverless Vercel (`api/index.ts`) |
| `vite` / `@vitejs/plugin-react` | `^8.3.0` / `^6.1.1` | Bundler klien & server, asset hashing |
| `@tailwindcss/vite` | `^4.3.3` | Integrasi Tailwind CSS v4 |
| `@fontsource-variable/inter` | `^5.3.1` | Font variabel Inter |
| `lucide-react` | `^0.546.0` | Ikon antarmuka |
| `motion` | `^12.23.24` | Animasi UI |
| `leaflet` / `@types/leaflet` | `^1.9.4` / `^1.9.23` | Peta interaktif geomarketing klien & mitra |
| `zod` | `^4.6.7` | Validasi skema payload & input |
| `dotenv` | `^17.2.3` | Pemuatan variabel lingkungan `.env` |
| `isbot` | `^5.2.5` | Deteksi bot untuk streaming SSR |
| `@google/genai` | `^2.4.0` | SDK Google GenAI |

### Dependensi Pengembangan (`devDependencies`)

| Paket | Versi | Fungsi Utama |
| :--- | :--- | :--- |
| `typescript` | `^7.0.2` | Pemeriksaan tipe statis (`tsc --noEmit`) |
| `tsx` | `^4.21.0` | Runner `server.ts` lokal & test runner `node:test` |
| `esbuild` | `^0.25.0` | Transpilasi cepat |
| `tailwindcss` / `autoprefixer` | `^4.3.3` / `^10.4.21` | Pipeline CSS |
| `@types/node` / `@types/react` / `@types/react-dom` / `@types/express` | `^22` / `^19.3` / `^19.3` / `^4.17` | Definisi tipe TypeScript |

---

## 4. Struktur Direktori

```text
.
├── README.md                             # Dokumentasi utama repositori (tersinkron dgn public/README.md)
├── .env.example                          # Contoh env server lokal/Vercel (tanpa secret)
├── vercel.json                           # Konfigurasi optimal Vercel SSR + Edge CDN (region sin1)
├── api/
│   └── index.ts                          # Entrypoint Vercel Serverless Function (export default app)
├── metadata.json                         # Nama, deskripsi, permission & capability aplikasi
├── package.json                          # Skrip & dependensi gmg-website
├── react-router.config.ts                # Konfigurasi appDirectory: 'src', buildDirectory: 'build', ssr: true
├── tsconfig.json                         # Konfigurasi TypeScript mencakup src, api, tests, server.ts
├── server.ts                             # Express SSR server, host-aware guard, HTML no-cache & Vercel export
├── vite.config.ts                        # Konfigurasi Vite 8 + alias `@` -> `src/`
├── public/
│   ├── gambar/                           # Logo resmi aktif (official-*, sales-*)
│   └── code/
│       ├── google.gs                     # Bundle tunggal Google Apps Script (1.121 baris)
│       └── cloudflare/
│           ├── PANDUAN-ENV-CLOUDFLARE.md # Panduan ringkas deployment Worker & D1
│           ├── schema.sql                # Skema SQL D1/SQLite (21 tabel, 19 indeks, 543 baris)
│           ├── worker.js                 # Cloudflare Worker REST API (3.717 baris)
│           ├── wrangler.toml             # Konfigurasi Worker `web` & binding `D1` (tanpa secret)
│           └── seed-*.sql                # 11 file seed FK-safe & idempotent
├── src/
│   ├── root.tsx                          # Root layout, ThemeProvider, ToastProvider, AppUpdateGuard
│   ├── routes.ts                         # Definisi seluruh route publik, API, admin & _dev
│   ├── config/
│   │   └── env.server.ts                 # Helper getPublicSiteUrl()
│   ├── components/                       # Komponen UI, feedback, layout & shared (ThemeProvider, AppUpdateGuard)
│   ├── data/                             # Katalog statis situs publik (layanan, portofolio, berita, wilayah, dll.)
│   ├── lib/
│   │   ├── cloudflare/                   # d1-realtime-cache.ts, d1-sql-mapper.ts, d1-sync.ts, worker-client.ts, d1.ts, r2.ts
│   │   ├── keamanan/                     # admin-host.ts, admin-permissions.ts, admin-route-guard.ts, admin-session-client.ts
│   │   ├── peta/                         # map-bounds.ts, map-gesture.ts, map-rotation.ts
│   │   ├── seo/                          # metadata.ts, schema.ts, sitemap.ts
│   │   ├── storage/                      # Helper storage lokal non-bisnis
│   │   ├── tema/                         # theme-logic.ts
│   │   └── utilitas/                     # app-version-check.ts, image-compression.ts, google-workspace.ts, dokumen-rak.ts, dll.
│   ├── pages/
│   │   ├── public/                       # Halaman publik & SEO
│   │   ├── api/                          # API routes server Express/React Router
│   │   ├── admin/                        # Seluruh modul portal admin internal (100% SQL + Cloud)
│   │   └── dev/                          # Halaman pratinjau komponen & berita dev
│   ├── services/                         # blueprint-portal-store.ts, admin-auth.ts, audit-log.ts, kontak-handler.ts, dll.
│   ├── styles/                           # global.css, tokens.css
│   └── types/                            # Definisi tipe TypeScript domain & blueprint
└── tests/
    └── unit/                             # 41 file pengujian unit & integrasi (node:test via tsx)
```

---

## 5. Peta Routing Aplikasi

Sumber: `src/routes.ts`

### 5.1 Halaman Publik & SEO

| Path | Modul | Keterangan |
| :--- | :--- | :--- |
| `/` | `pages/public/beranda/route.tsx` | Beranda resmi perusahaan |
| `/katalog-solusi` | `pages/public/katalog-solusi/route.tsx` | Katalog solusi bisnis |
| `/layanan` | `pages/public/layanan/route.tsx` | Daftar layanan GMG |
| `/layanan/:slug` | `pages/public/layanan/detail/route.tsx` | Detail layanan |
| `/portofolio/:slug` | `pages/public/portofolio/detail/route.tsx` | Detail portofolio/proyek |
| `/tentang` | `pages/public/tentang/route.tsx` | Profil perusahaan |
| `/berita` | `pages/public/berita/daftar/route.tsx` | Indeks berita & artikel |
| `/berita/:slug` | `pages/public/berita/detail/route.tsx` | Detail artikel berita |
| `/hubungi-kami` | `pages/public/hubungi-kami/route.tsx` | Halaman & formulir kontak |
| `/kebijakan-privasi` | `pages/public/kebijakan-privasi/route.tsx` | Kebijakan privasi |
| `/syarat-ketentuan` | `pages/public/syarat-ketentuan/route.tsx` | Syarat & ketentuan |
| `/sitemap.xml` | `pages/public/seo/sitemap.route.ts` | Peta situs XML dinamis |
| `/robots.txt` | `pages/public/seo/robots.route.ts` | Direktif perayap mesin pencari |

### 5.2 API Server Internal (React Router Resource Routes)

| Path | Method | Modul | Fungsi |
| :--- | :--- | :--- | :--- |
| `/api/app-version` | `GET` | `pages/api/app-version/route.ts` | Versi build UI aktif (`buildId`, `startedAtIso`), mendukung `ETag`/`304` & env Vercel |
| `/api/kontak` | `GET`, `POST` | `pages/api/kontak/route.ts` | Penerima & validasi form kontak publik |
| `/api/admin/login` | `GET`, `POST` | `pages/api/admin/login/route.ts` | Login admin online terhadap Cloudflare Worker D1, cookie bertanda tangan & token |
| `/api/admin/logout` | `POST` | `pages/api/admin/logout/route.ts` | Pencabutan sesi server & Worker D1 |
| `/api/admin/session` | `GET` | `pages/api/admin/session/route.ts` | Verifikasi sesi lokal + pemeriksaan online ke Worker `/api/auth/sesi` |
| `/api/admin/d1-sync` | `GET`, `POST` | `pages/api/admin/d1-sync/route.ts` | Proxy sinkronisasi D1 (versi, snapshot modul, batch upsert/hapus) |
| `/api/admin/media/:id` | `GET` | `pages/api/admin/media-file/route.ts` | Akses file media privat admin |
| `/api/admin/dokumen/:id` | `GET` | `pages/api/admin/dokumen-file/route.ts` | Akses file dokumen admin |
| `/api/admin/keuangan-bukti` | `GET`, `POST` | `pages/api/admin/keuangan-bukti/route.ts` | Proxy unggah/hapus bukti transaksi keuangan ke ImageKit |
| `/api/admin/catatan-gambar` | `GET`, `POST` | `pages/api/admin/catatan-gambar/route.ts` | Proxy unggah/hapus lampiran gambar catatan ke ImageKit |
| `/api/admin/gdrive-apps-script` | `GET`, `POST` | `pages/api/admin/gdrive-apps-script/route.ts` | Proxy terautentikasi ke Google Apps Script (folder, upload, Docs, Sheets, Backup) |

### 5.3 Portal Admin Internal

| Kelompok | Path | Catatan Perilaku Terbaru |
| :--- | :--- | :--- |
| Autentikasi | `/admin?auth=login` | Login online terhadap Worker D1 (tidak ada login demo/offline saat Worker aktif) |
| Dashboard | `/admin` | Agregasi live dari `d1RealtimeCache` + `GET /api/admin/d1-sync` |
| Milestone / Pencapaian | `/admin/milestone`, `.../tambah`, `.../ubah/:id`, `.../:id` | Sinkron SQL realtime |
| Keuangan Umum | `/admin/keuangan`, `.../tambah`, `.../ubah/:id`, `.../:id` | Kategori transaksi dinamis dari data tersimpan + input kategori kustom bebas; detail view khusus jenis `rencana`; bukti ImageKit |
| Rencana Anggaran | `/admin/rencana-keuangan`, `.../tambah`, `.../ubah/:id` | Proyeksi biaya & target omzet 3 bulan |
| Catatan Tim | `/admin/catatan`, `.../tambah`, `.../ubah/:id`, `.../:id` | Lampiran gambar ImageKit (kompresi WebP otomatis, kontrol kompresi di Pengaturan) |
| Dokumen G-Drive | `/admin/dokumen`, `.../tambah`, `.../ubah/:id`, `.../:id` | Rak folder dinamis (`list_folders`) + rekonsiliasi 1:1 dengan Google Drive asli |
| Legalitas & Pajak | `/admin/legalitas` | Checklist progres & audit compliance |
| Database Klien & Mitra | `/admin/database`, `.../klien/tambah`, `.../klien/:id`, `.../mitra/tambah`, `.../mitra/:id` | Peta Leaflet geomarketing & CRUD SQL |
| Pelanggan & Prinsipal | `/admin/pelanggan`, `.../tambah`, `/admin/principal`, `.../tambah` | Matriks 6 lini solusi & katalog prinsipal |
| CRM & Operasional | `/admin/crm`, `/admin/penawaran`, `/admin/operasional` | Tampilan CRM, penawaran & kontrol operasional |
| CMS & Media | `/admin/berita`, `/admin/portofolio`, `/admin/media` | Manajemen konten publik |
| Sistem & Keamanan | `/admin/pengguna`, `.../tambah`, `/admin/audit-log`, `/admin/pengaturan` | Manajemen pengguna D1, audit log D1, tema, kontrol kompresi WebP & diagnostik koneksi live |

---

## 6. Skema Database Cloudflare D1

Sumber: `public/code/cloudflare/schema.sql` (`PRAGMA foreign_keys = ON;`, **543 baris**, **21 tabel**, **19 indeks**). Seluruh tabel & kolom memakai Bahasa Indonesia (`snake_case`).

| # | Tabel | Relasi FK Utama | Keterangan & Constraint Penting |
| :---: | :--- | :--- | :--- |
| 1 | `pengguna` | — | Akun admin; `email UNIQUE`; `peran IN ('viewer','editor','admin','super_admin')`; `aktif IN (0,1)` |
| 2 | `sesi_pengguna` | `id_pengguna -> pengguna(id) CASCADE` | Token hash `UNIQUE`, `kedaluwarsa_pada`, `dicabut_pada`, `petunjuk_ip` |
| 3 | `log_audit` | `id_pelaku -> pengguna(id) SET NULL` | Audit trail aksi admin dengan `detail_json` |
| 4 | `pencapaian` | — | Milestone 4 fase; `status IN ('belum','proses','tercapai')`; `progres_persen` 0–100 |
| 5 | `riwayat_pencapaian` | `id_pencapaian -> pencapaian(id) CASCADE` | Log perubahan status & persentase milestone |
| 6 | `keuangan` | `id_rencana -> keuangan(id) SET NULL` | `jenis IN ('rencana','pemasukan','pengeluaran')`; kategori dinamis (`kategori_pos TEXT`); 3 divisi; kolom bukti ImageKit |
| 7 | `rencana_anggaran` | — | Proyeksi 3 bulan (`tipe IN ('biaya','target_omzet')`; `bulan_1_rp`..`bulan_3_rp`) |
| 8 | `catatan` | `id_penulis -> pengguna(id) SET NULL` | 5 kategori, `disematkan IN (0,1)`, `status IN ('terbuka','selesai','arsip')` |
| 9 | `lampiran_gambar_catatan` | `id_catatan -> catatan(id) CASCADE` | Metadata gambar ImageKit (`url_imagekit`, `id_berkas_imagekit`, `id_media_lokal`) |
| 10 | `dokumen_gdrive` | — | Rak arsip dinamis; `tipe_dokumen IN ('file','docs','sheets')`; `sumber IN ('lokal','google_apps_script')`; `status_arsip IN ('aktif','verifikasi','arsip')` |
| 11 | `daftar_periksa_legalitas` | — | Checklist legalitas, pajak & perbankan (`status IN ('belum','proses','selesai')`) |
| 12 | `klien` | — | Geomarketing (lat/lng + wilayah ID–desa), 8 kategori, 5 tahap pipeline, kontak perusahaan & PIC |
| 13 | `riwayat_klien` | `id_klien -> klien(id) CASCADE` | Riwayat aktivitas & follow-up klien |
| 14 | `dokumen_terkirim_klien` | `id_klien -> klien(id) CASCADE` | Arsip penawaran/MOU/PO/invoice yang dikirim ke klien |
| 15 | `pelanggan_solusi` | — | Perusahaan pelanggan untuk matriks 6 lini solusi |
| 16 | `layanan_pelanggan` | `id_pelanggan -> pelanggan_solusi(id) CASCADE` | `UNIQUE(id_pelanggan, kunci_layanan)`; 6 lini: `crm`, `hris`, `finance`, `it_produk`, `cetakan`, `printing_mesin` |
| 17 | `riwayat_layanan_pelanggan` | `id_layanan_pelanggan -> layanan_pelanggan(id) CASCADE` | Riwayat kegiatan (`penawaran`, `meeting`, `demo`, `follow_up`, `kunjungan`, `negosiasi`, `lainnya`) & perubahan nilai |
| 18 | `mitra` | — | Prinsipal/vendor; 4 tingkat kemitraan; `status_kerjasama IN ('lead','aktif','prioritas')`; wilayah & koordinat |
| 19 | `produk_mitra` | `id_mitra -> mitra(id) CASCADE` | SKU, spesialisasi (`dms`, `sms`, `hris`, `it_produk`, `cetakan`, `printing_toner`), harga mitra/jual, SLA |
| 20 | `riwayat_mitra` | `id_mitra -> mitra(id) CASCADE`, `id_produk -> produk_mitra(id) SET NULL` | Log pendaftaran, status, produk baru, pembaruan harga, negosiasi, pembelian PO |
| 21 | `dokumen_terkirim_mitra` | `id_mitra -> mitra(id) CASCADE` | Arsip dokumen yang dikirim ke mitra/prinsipal |

### Seed SQL Awal (`public/code/cloudflare/seed-*.sql`)

Terdapat **11 file seed FK-safe & idempotent** yang hanya dijalankan saat inisialisasi D1 (tidak dibundel ke client sebagai fallback):
`seed-pengguna.sql`, `seed-pencapaian.sql`, `seed-keuangan.sql`, `seed-rencana-anggaran.sql`, `seed-catatan.sql`, `seed-dokumen-gdrive.sql`, `seed-legalitas.sql`, `seed-klien.sql`, `seed-layanan-pelanggan.sql`, `seed-mitra.sql`, `seed-log-audit.sql`.

---

## 7. API Cloudflare Worker (`worker.js`)

Sumber: `public/code/cloudflare/worker.js` (**3.717 baris**). Base URL produksi: `https://web.pt-gmg-id.workers.dev`.

### 7.1 Endpoint Publik, Diagnostik & Autentikasi

| Method | Path | Keterangan |
| :--- | :--- | :--- |
| `OPTIONS` | `*` | Preflight CORS berbasis `env.ALLOWED_ORIGINS` |
| `GET` | `/` | Halaman status binding `D1`, daftar tabel + jumlah baris, dan status kesiapan variabel (tanpa membocorkan secret) |
| `GET` | `/api/kesehatan` | Status boolean `database_siap`, `allowed_origins_siap`, `gdrive_siap`, `gdrive_folder_id_siap`, `imagekit_siap`, `imagekit_public_key_siap`, `imagekit_upload_folder_siap`, `imagekit_url_endpoint_siap`, `session_secret_siap` |
| `POST` | `/api/kontak` | Endpoint formulir kontak publik |
| `POST` | `/api/auth/bootstrap` | Aktivasi `super_admin` pertama (otomatis terkunci permanen setelah aktif) |
| `POST` | `/api/auth/login` | Login pengguna D1 (`PBKDF2-SHA256`, 100.000 iterasi), cookie `gmg_sesi_admin` (400 hari, HttpOnly, Secure, SameSite=Lax) |
| `POST` | `/api/auth/logout` | Mencabut sesi aktif di tabel `sesi_pengguna` |
| `GET` | `/api/auth/sesi` | Verifikasi online keaktifan pengguna & sesi di D1 |
| `GET` | `/api/status-integrasi` | Status detail kesiapan D1, ImageKit & G-Drive untuk admin terautentikasi |

### 7.2 Endpoint Sinkronisasi & CRUD Modul SQL

- **Versi & Batch Atomik**:
  - `GET /api/sinkron/versi?modul=...` — Mengembalikan versi ringan & jumlah baris tiap modul (`ETag` / `304 Not Modified`).
  - `POST /api/sinkron/batch` — Menjalankan batch `upsert` / `hapus` via `env.D1.batch` secara atomik dan mengembalikan peta `versi` terbaru.
- **9 Modul Sinkronisasi (`D1_SYNC_MODULES`)**: `pencapaian`, `keuangan`, `rencana_anggaran`, `catatan`, `dokumen_gdrive`, `legalitas`, `klien`, `layanan_pelanggan`, `mitra` (semua mendukung `GET`, `POST`, `PUT`/`PATCH`, `DELETE`, `ETag`/`304`, dan `?sejak=ISO`).
- **Endpoint Manajemen & Media**:
  - `/api/pengguna` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) & `/api/log-audit` (`GET`, `POST`).
  - `/api/media/imagekit/upload` (`POST`, maks 5 MB) & `/api/media/imagekit/hapus` (`DELETE`).
  - `/api/gdrive` (`POST`) — Meneruskan aksi Google Drive ke `env.GOOGLE_APPS_SCRIPT_URL`, menyisipkan `rootFolderId` dari `env.GOOGLE_DRIVE_FOLDER_ID`, serta mendeteksi respons HTML/halaman login Google Apps Script sebagai error `502` yang jelas.

---

## 8. Cache Sementara RAM & Sinkronisasi Realtime SQL (`d1RealtimeCache`)

Sumber: `src/lib/cloudflare/d1-realtime-cache.ts`, `src/lib/cloudflare/d1-sql-mapper.ts`, `src/lib/cloudflare/d1-sync.ts`, dan `src/services/blueprint-portal-store.ts`.

| Mekanisme | Implementasi | Perilaku |
| :--- | :--- | :--- |
| **Sumber Data Tunggal** | `GET /api/admin/d1-sync` -> Worker D1 | Seluruh 9 modul admin mengambil data 100% dari D1 SQL. Jika kosong di SQL, UI menampilkan kosong (bukan seed lokal). |
| **Cache Sementara RAM** | `D1RealtimeCacheStore` (`TEMP_CACHE_TTL_MS = 15_000`) | Data disimpan hanya sementara di memori browser selama tab berjalan untuk perpindahan rute instan (*stale-while-revalidate*). |
| **Mutasi Langsung ke SQL** | `upsertRecord()` / `deleteRecord()` | Menulis langsung ke D1 SQL melalui `/api/admin/d1-sync`, memperbarui versi & cache sementara, broadcast ke tab lain (`BroadcastChannel('gmg_d1_realtime_cache_v1')`), dan merevalidasi state server di latar belakang. |
| **Polling Realtime Ringan** | `REALTIME_POLL_INTERVAL_MS = 20_000` | Mengecek `/api/admin/d1-sync?versi=1` setiap 20 detik (hanya saat tab aktif & online) serta saat `focus`, `online`, dan `visibilitychange`. Bila versi berubah atau baris berkurang (`DELETE`), modul terkait ditarik ulang otomatis. |
| **Konversi Tipe 1:1** | `d1-sql-mapper.ts` | Memetakan kolom `snake_case` SQL D1 ↔ model TypeScript portal secara terstruktur dan teruji unit test. |

---

## 9. Integrasi Google Apps Script & Google Drive Live

Sumber: `public/code/google.gs` (**1.121 baris**) dan `src/pages/api/admin/gdrive-apps-script/route.ts`.

- **Deployment Apps Script**: Salin `public/code/google.gs` ke Apps Script, deploy sebagai **Web App** (`Execute as: Me`, `Who has access: Anyone`).
- **Prioritas Folder Induk**: Jika Worker mengirim `rootFolderId` (dari `GOOGLE_DRIVE_FOLDER_ID`) atau `rootFolderUrl`, atau properti `GOOGLE_DRIVE_FOLDER_ID` diisi di Script Properties, semua operasi berada di folder tersebut. Jika kosong, Apps Script memakai folder `GMG Portal G-Drive`.
- **Aksi yang Didukung**:
  - `GET`: `ping`, `list`, `list_folders`, `imagekit_status`.
  - `POST`: `ping`, `list`, `list_folders`, `get`, `create_folder`, `upload` (maks 10 MB), `rename`, `move`, `delete`, `create_doc`, `read_doc`, `update_doc`, `create_sheet`, `read_sheet`, `update_sheet`, `imagekit_status`, `imagekit_auth`, `imagekit_delete`, `backup_list`, `backup_replace`.
- **Sinkronisasi Nyata Drive ↔ D1 (`admin/dokumen`)**:
  - Perubahan (`rename`, `move`, `delete`) pada dokumen Drive asli wajib berhasil di Google Drive terlebih dahulu sebelum diperbarui/dihapus di D1 SQL.
  - Rekonsiliasi live (`list` & `list_folders`) mendeteksi file baru yang ditambahkan langsung dari Google Drive maupun file yang dihapus langsung dari Google Drive agar tampilan arsip dan rak folder selalu identik dengan Drive asli.

---

## 10. Integrasi ImageKit.io & Kompresi Gambar WebP

Sumber: `src/lib/utilitas/image-compression.ts` & `src/components/ui/image-compression-control.tsx`.

- **Kompresi Otomatis Sisi Klien**: Gambar JPEG/PNG/WebP otomatis dikonversi ke WebP (`max 1080px`, rasio aspek terjaga, tanpa upscale, membaca orientasi EXIF `from-image`). Kontrol seekbar kualitas (`50%`–`95%`, default `82%`) tersedia di halaman `/admin/pengaturan` (`localStorage` key `gmg_imagekit_compression_prefs_v1`).
- **Unggah & Hapus Aman**: Proxy `/api/admin/keuangan-bukti` dan `/api/admin/catatan-gambar` meneruskan berkas ke Cloudflare Worker `/api/media/imagekit/*` (batas `5 MB`) dan menyimpan ke subfolder `/keuangan` dan `/catatan` di dalam `IMAGEKIT_UPLOAD_FOLDER`.

---

## 11. Deteksi Pembaruan UI Otomatis

Sumber: `src/components/shared/app-update-guard.tsx`, `src/lib/utilitas/app-version-check.ts`, dan `src/pages/api/app-version/route.ts`.

- `/api/app-version` membaca `APP_BUILD_ID` → `VERCEL_GIT_COMMIT_SHA` → `VERCEL_DEPLOYMENT_ID` → `CF_PAGES_COMMIT_SHA` → `K_REVISION` → hash SHA-1 aset `build/client/assets`, dan mengirim `Cache-Control: no-store` + `ETag`.
- `AppUpdateGuard` memeriksa versi secara berkala (90 dtk saat aktif, perpindahan rute ter-throttle 25 dtk, `focus`, `online`) dan otomatis melakukan pemulihan aman (`cooldown` 15 dtk) jika terjadi preload/chunk error pasca-deploy baru.

---

## 12. Keamanan, Sesi Online, Host-Aware Routing & RBAC

- **Autentikasi Sesi Online Wajib (Saat Worker Aktif)**:
  - `POST /api/admin/login` melakukan autentikasi langsung ke Cloudflare Worker `/api/auth/login` (PBKDF2-SHA256 100.000 iterasi di D1).
  - `GET /api/admin/session` dan guard halaman admin memverifikasi `workerToken` dengan Worker `/api/auth/sesi`. Jika sesi D1 dicabut atau pengguna dinonaktifkan, sesi browser otomatis dibersihkan dan diminta login ulang.
- **Umur Cookie Sesi**: Cookie `gmg_admin_session` (`HttpOnly`, `SameSite=Lax` di domain utama atau `SameSite=None; Partitioned` di iframe preview, `Secure` pada HTTPS) berumur `400 hari` dan berlaku sampai pengguna klik Keluar/Logout eksplisit atau sesi dicabut di D1.
- **Tanda Tangan Konsisten (`SESSION_SECRET`)**: Pada produksi/Vercel, wajib mengisi `SESSION_SECRET` (min. 16 karakter) di Vercel Environment Variables **dan** Cloudflare Worker Secrets agar sesi konsisten di semua serverless instance.
- **Matriks RBAC**: `viewer`, `editor`, `admin`, `super_admin` divalidasi baik di server Express (`src/lib/keamanan/admin-permissions.ts`) maupun di Cloudflare Worker (`HAK_AKSES`).

---

## 13. Konfigurasi Environment Variables & Secrets

> **Seluruh variabel menggunakan `UPPER_SNAKE_CASE` (underscore `_`, BUKAN tanda hubung `-`).** Jangan menaruh secret di dalam `wrangler.toml`, `vercel.json`, atau repositori Git.

### 13.1 Cloudflare Worker (`web`) — Sesuai Dashboard Cloudflare Anda

| Tipe | Nama Variabel | Isi / Sumber Nilai |
| :--- | :--- | :--- |
| **D1 Binding** | `D1` | Database `database-gmg` (`d8b2e011-e16e-4c31-a43f-0dfabb3c9598`) |
| **Variable (Text)** | `ALLOWED_ORIGINS` | `https://pt-gmg.vercel.app,https://pt-gmg.com,https://admin.pt-gmg.com,https://web.pt-gmg-id.workers.dev,http://localhost:3000` |
| **Secret** | `GOOGLE_APPS_SCRIPT_URL` | URL Web App Google Apps Script (`https://script.google.com/macros/s/.../exec`) |
| **Variable (Text)** | `GOOGLE_DRIVE_FOLDER_ID` | ID folder induk Google Drive utama (contoh: `1Uq_...`) |
| **Secret** | `IMAGEKIT_PRIVATE_KEY` | Private key dari Dashboard ImageKit.io |
| **Variable (Text)** | `IMAGEKIT_PUBLIC_KEY` | Public key dari Dashboard ImageKit.io |
| **Variable (Text)** | `IMAGEKIT_UPLOAD_FOLDER` | Folder induk unggah ImageKit (mis. `/gmg-image-drive`) |
| **Variable (Text)** | `IMAGEKIT_URL_ENDPOINT` | Endpoint URL ImageKit.io (mis. `https://ik.imagekit.io/gmg`) |
| **Secret** | `SESSION_SECRET` | Teks acak panjang (min. 32 karakter) untuk tanda tangan HMAC sesi |

*(Opsional di Worker: `GOOGLE_APPS_SCRIPT_TOKEN`, `ADMIN_BOOTSTRAP_TOKEN`, dan variabel notifikasi email `EMAIL_PROVIDER_*`.)*

### 13.2 Vercel / Server Frontend (Node.js + Express SSR)

Atur melalui **Vercel Project Settings → Environment Variables** (untuk *Production*, *Preview*, dan *Development*):

| Tipe | Nama Variabel | Nilai yang Disarankan | Wajib? |
| :--- | :--- | :--- | :---: |
| **Secret** | `SESSION_SECRET` | String acak min. 32 karakter (penting agar cookie sesi valid di semua Serverless Lambda) | **Wajib** |
| **Variable** | `CLOUDFLARE_WORKER_URL` | `https://web.pt-gmg-id.workers.dev` | Disarankan |
| **Variable** | `SITE_URL` | `https://pt-gmg.com` (atau domain utama) | Disarankan |
| **Variable** | `ADMIN_SITE_URL` | `admin.pt-gmg.com` | Disarankan |
| **Variable** | `REQUIRE_ADMIN_HOST_IN_PROD` | `false` (ubah ke `true` hanya jika `/admin` wajib tertutup dari domain selain `admin.pt-gmg.com`) | Opsional |
| **Variable** | `ENABLE_DEV_SANDBOX` | `true` sementara jika ingin menguji akun dev (`sales@geosales.my.id`, `admin@geosales.my.id`, `dev@geosales.my.id`) di Vercel Production; otomatis aktif di Vercel Preview | Opsional |

*(Catatan: Vercel tidak perlu menyimpan `IMAGEKIT_PRIVATE_KEY` maupun `GOOGLE_APPS_SCRIPT_URL` selama `CLOUDFLARE_WORKER_URL` aktif karena seluruh operasi Drive, ImageKit, dan D1 diproxy melalui Worker.)*

### 13.3 Google Apps Script — Script Properties

| Properti | Keterangan |
| :--- | :--- |
| `GOOGLE_DRIVE_FOLDER_ID` | ID folder induk Google Drive cadangan jika Worker tidak mengirim `rootFolderId` |
| `GMG_SHARED_TOKEN` | Opsional: token pengaman tambahan bila Worker mengirim token |
| `GMG_EMBED_ACCESS` | `PRIVATE` (default), `ANYONE_VIEW`, atau `ANYONE_EDIT` |
| `GMG_MIRROR_SHEET_ID` | Opsional: ID Spreadsheet untuk aksi `backup_list` / `backup_replace` |

---

## 14. Deployment Vercel (`vercel.json` + Serverless SSR)

Konfigurasi Vercel di root repositori sudah disiapkan secara optimal untuk **React Router v8 SSR + Express**:

- **`vercel.json`**:
  - `"framework": null`, `"buildCommand": "npm run build"`, `"outputDirectory": "build/client"`, `"regions": ["sin1"]` (Singapura — latensi terendah ke Indonesia & Cloudflare Edge Asia).
  - `"functions": { "api/index.ts": { "memory": 1024, "maxDuration": 30, "includeFiles": "build/**" } }` memastikan seluruh bundel SSR `build/server/index.js` dan manifest aset tersedia di Serverless Function.
  - **`rewrites`**: `"/((?!assets/|gambar/).*)" -> "/api/index"` melayani `/assets/*` dan `/gambar/*` langsung dari Vercel Edge CDN, sementara seluruh halaman SSR, `/api/*`, `/admin/*`, `/sitemap.xml`, dan `/robots.txt` diproses oleh Express SSR.
  - **`headers`**:
    - `/assets/(.*)` → `public, max-age=31536000, immutable`
    - `/gambar/(.*)` → `public, max-age=86400, stale-while-revalidate=604800`
    - `/api/(.*)` & `/admin(.*)` → `no-store, no-cache, must-revalidate, max-age=0, private` + `X-Robots-Tag: noindex, nofollow`
    - `/(.*)` → `X-Content-Type-Options: nosniff` + `Referrer-Policy: strict-origin-when-cross-origin`
- **`api/index.ts`**: Mengekspor `app` dari `../server.ts` sebagai handler Node.js Vercel tanpa memanggil `app.listen()`.

---

## 15. Pengembangan, Build & Pengujian (41 File Test)

### Perintah `package.json`

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run dev` | Server pengembangan SSR (`tsx server.ts`) di `http://localhost:3000` |
| `npm run build` | Membangun output produksi `build/client` dan `build/server` (`react-router build`) |
| `npm start` | Menjalankan server produksi standalone (`NODE_ENV=production node server.ts`) |
| `npm run typecheck` | Menjalankan `react-router typegen && tsc --noEmit` |
| `npm run lint` | Menjalankan validasi tipe penuh (`react-router typegen && tsc --noEmit`) |
| `npm test` | Menjalankan seluruh **41 file pengujian unit** (`tsx --test tests/unit/*.test.ts`) |
| `npm run clean` | Membersihkan artefak `build`, `dist`, `.react-router`, `server.js` |

### Cakupan 41 File Uji (`tests/unit/`)

Mencakup sinkronisasi SQL (`d1-sync.test.ts`, `d1-sql-mapper.test.ts`, `migrasi-sql-dan-integrasi.test.ts`), auth & diagnostik (`worker-auth-and-diagnostics.test.ts`, `session-stability-and-fixes.test.ts`, `admin-rbac-and-cloudflare.test.ts`, `kontak-and-security.test.ts`, `gateway-retry-and-error-recovery.test.ts`), modul portal (`blueprint-portal.test.ts`, `local-portal-db.test.ts`, `pelanggan-and-bypass.test.ts`, `principal-logic.test.ts`, `database-*.test.ts`), integrasi Workspace & gambar (`google-workspace.test.ts`, `dokumen-rak-and-lazy-loader.test.ts`, `image-compression.test.ts`, `catatan-gambar.test.ts`), peta Leaflet (`geomarketing.test.ts`, `map-*.test.ts`, `address-helpers.test.ts`), SEO & publik (`seo-and-schema.test.ts`, `berita-and-seo.test.ts`, `layanan-and-portofolio.test.ts`, `tentang-and-legal.test.ts`), serta seluruh komponen UI & tema (`app-version-check.test.ts`, `hydration-safety.test.ts`, `theme-sync.test.ts`, `components-exports.test.ts`, `combobox.test.ts`, `date-input.test.ts`, `number-input.test.ts`, `phone-input.test.ts`, `ringkasan-ui.test.ts`, `silent-select.test.ts`, `textarea-height.test.ts`, `data-layer.test.ts`).

---

## 16. Panduan Deployment Produksi End-to-End

1. **Siapkan Skema Cloudflare D1 (`database-gmg`)**:
   - Jalankan `public/code/cloudflare/schema.sql` dan file `seed-*.sql` yang dibutuhkan via `npx wrangler d1 execute database-gmg --remote --file=...` atau Console Cloudflare D1.
2. **Deploy Google Apps Script (`public/code/google.gs`)**:
   - Tempel kode ke Google Apps Script → **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`) → salin URL `.../exec`.
3. **Konfigurasi & Deploy Cloudflare Worker (`web`)**:
   - Pastikan binding `D1` terhubung ke `database-gmg` dan seluruh variabel `UPPER_SNAKE_CASE` pada Bagian 13.1 terisi.
   - Jalankan `npx wrangler deploy` dari `public/code/cloudflare/` lalu verifikasi `https://web.pt-gmg-id.workers.dev/api/kesehatan` mengembalikan `database_siap: true`, `imagekit_siap: true`, dan `gdrive_siap: true`.
4. **Aktivasi Super Admin (Jika Tabel `pengguna` Kosong)**:
   - Panggil `POST https://web.pt-gmg-id.workers.dev/api/auth/bootstrap` sekali dengan `{ "email", "nama_lengkap", "kata_sandi" }`.
5. **Deploy ke Vercel**:
   - Pastikan `SESSION_SECRET` (dan opsional `CLOUDFLARE_WORKER_URL`, `SITE_URL`, `ADMIN_SITE_URL`) disetel di Vercel Environment Variables, lalu push ke Git atau jalankan `vercel --prod`. `vercel.json` otomatis membangun `npm run build`, mempublikasikan `build/client`, dan men-deploy `/api/index` ke region `sin1`.

---

## 17. Pemecahan Masalah (Troubleshooting)

| Gejala | Penyebab Umum | Solusi |
| :--- | :--- | :--- |
| `Sesi admin tidak valid` terus berulang di Vercel | `SESSION_SECRET` kosong di Environment Variables Vercel | Setel `SESSION_SECRET` (min. 32 karakter) di Vercel Settings dan redeploy agar semua serverless container memakai kunci HMAC yang sama. |
| Aset JS/CSS `404` atau SSR error di Vercel | File `build/` tidak terinklusi atau route tidak diteruskan | Pastikan `vercel.json` memakai `outputDirectory: "build/client"`, `functions["api/index.ts"].includeFiles: "build/**"`, dan `rewrites` tidak menangkap `/assets/`. |
| Login ditolak dengan error koneksi Worker | `ALLOWED_ORIGINS` di Worker belum memuat domain Vercel/custom | Tambahkan origin persis tanpa slash akhir ke `ALLOWED_ORIGINS` di Cloudflare Worker (`https://pt-gmg.vercel.app,https://pt-gmg.com,https://admin.pt-gmg.com`). |
| Dokumen/folder Drive gagal atau mengembalikan HTML login Google | URL `/exec` bukan deployment publik `Anyone` atau salah salin URL | Deploy ulang Google Apps Script sebagai **Web App** (`Execute as: Me`, `Who has access: Anyone`) dan perbarui `GOOGLE_APPS_SCRIPT_URL` di Worker Secrets. |
| Akun uji (`sales@geosales.my.id`, `admin@geosales.my.id`, `dev@geosales.my.id`) gagal login di Vercel | `ENABLE_DEV_SANDBOX` nonaktif secara default saat `NODE_ENV=production` / `VERCEL_ENV=production` | Tambahkan `ENABLE_DEV_SANDBOX=true` di Vercel Environment Variables lalu redeploy (atau gunakan Vercel Preview / akun resmi Cloudflare D1). |
| Data antar-tab atau pasca-edit belum tampak di perangkat lain | Cache sementara TTL 15 dtk / tab tidak aktif | Klik Muat Ulang di halaman atau tunggu siklus polling realtime (`20 dtk`); setiap mutasi lokal juga langsung memicu revalidasi dan sinkron `BroadcastChannel`. |
