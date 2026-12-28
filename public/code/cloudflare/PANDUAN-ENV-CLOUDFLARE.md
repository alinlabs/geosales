# Panduan Deployment & Env Cloudflare Worker (`web`)

Seluruh secret, koneksi database D1, ImageKit.io, dan Google Apps Script disimpan di **Cloudflare**. **Vercel hanya digunakan untuk hosting frontend** tanpa menyimpan secret apa pun.

## Ringkasan Konfigurasi Cloudflare Anda

- **Endpoint Worker**: `https://web.pt-gmg-id.workers.dev`
- **Nama Database D1**: `database-gmg`
- **Database ID**: `d8b2e011-e16e-4c31-a43f-0dfabb3c9598`
- **Nama Variabel Binding D1**: `D1` (Production & Previews)

---

## 1. Jalankan Schema & Seed SQL ke `database-gmg`

Seluruh skema (termasuk arsitektur multi-tenant `mitra_id`, kolom `folder_id_management` & `folder_id_sales` pada tabel `mitra`, kolom `username` pada `pengguna`, tabel modul sales, invoice, dan neraca) sudah disatukan langsung di `schema.sql` dan masing-masing file `seed-[nama-tabel].sql` tanpa file migrasi terpisah.

Masuk ke folder `public/code/cloudflare`, lalu jalankan secara berurutan (mulai dari `schema.sql` dan `seed-mitra.sql`):

```bash
npx wrangler d1 execute database-gmg --remote --file=schema.sql
npx wrangler d1 execute database-gmg --remote --file=seed-mitra.sql
npx wrangler d1 execute database-gmg --remote --file=seed-pengguna.sql
npx wrangler d1 execute database-gmg --remote --file=seed-pencapaian.sql
npx wrangler d1 execute database-gmg --remote --file=seed-keuangan.sql
npx wrangler d1 execute database-gmg --remote --file=seed-rencana-anggaran.sql
npx wrangler d1 execute database-gmg --remote --file=seed-catatan.sql
npx wrangler d1 execute database-gmg --remote --file=seed-dokumen-gdrive.sql
npx wrangler d1 execute database-gmg --remote --file=seed-legalitas.sql
npx wrangler d1 execute database-gmg --remote --file=seed-klien.sql
npx wrangler d1 execute database-gmg --remote --file=seed-layanan-pelanggan.sql
npx wrangler d1 execute database-gmg --remote --file=seed-log-audit.sql
npx wrangler d1 execute database-gmg --remote --file=seed-sales-presensi.sql
npx wrangler d1 execute database-gmg --remote --file=seed-sales-kunjungan.sql
npx wrangler d1 execute database-gmg --remote --file=seed-keuangan-invoice.sql
npx wrangler d1 execute database-gmg --remote --file=seed-keuangan-akun-neraca.sql
```

*(Anda juga bisa menempelkan isi `schema.sql` dan `seed-*.sql` satu per satu melalui tab **Console** di Cloudflare D1 Dashboard.)*

---

## 2. Simpan Secret di Cloudflare Worker

Melalui Cloudflare Dashboard → Workers → **web** → **Settings → Variables and Secrets**, atau lewat CLI:

```bash
npx wrangler secret put GOOGLE_APPS_SCRIPT_URL
npx wrangler secret put IMAGEKIT_PRIVATE_KEY
npx wrangler secret put SESSION_SECRET
```

Pastikan variabel non-secret di Cloudflare Dashboard / `wrangler.toml` (`[vars]`) sudah terisi: `ALLOWED_ORIGINS`, `GOOGLE_DRIVE_FOLDER_ID`, `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_UPLOAD_FOLDER`, dan `IMAGEKIT_URL_ENDPOINT`. Subfolder `/keuangan` dan `/catatan` akan dibuat otomatis di dalam `IMAGEKIT_UPLOAD_FOLDER`.

---

## 3. Deploy Worker

```bash
npx wrangler deploy
```

Setelah deploy, uji kesehatan endpoint di browser:
`https://web.pt-gmg-id.workers.dev/api/kesehatan`

Respons akan menampilkan status boolean untuk `database_siap`, `allowed_origins_siap`, `gdrive_siap`, `gdrive_folder_id_siap`, `imagekit_siap`, `imagekit_public_key_siap`, `imagekit_upload_folder_siap`, `imagekit_url_endpoint_siap`, dan `session_secret_siap` tanpa membuka nilai secret apa pun.

---

## 4. Arsitektur Multi-Tenant (`mitra_id`) & Akun Login Utama

Setiap tabel operasional memiliki kolom `mitra_id` yang mengarah ke tabel `mitra` (dengan `jenis_mitra = 'perusahaan_klien'` untuk perusahaan klien/tenant dan `'prinsipal'` untuk vendor/OEM). Setiap perusahaan klien menyimpan dua ID folder Google Drive:
- `folder_id_management` — hanya dapat diakses peran manajemen (`viewer`, `editor`, `admin`, `super_admin`).
- `folder_id_sales` — dapat diakses peran `sales` maupun manajemen (`admin`, `super_admin`).

`seed-pengguna.sql` dan `public/code/test/pengguna.json` memuat tepat **2 akun login utama** untuk tenant `mitra-gmg` dengan hash `PBKDF2-SHA256` (tanpa kata sandi teks biasa):
- **Manajemen (`super_admin`)**: username `gmg@admin` · email `pt.gmg.id@gmail.com` · `mitra_id`: `mitra-gmg`
- **Sales (`sales`)**: username `gmg@sales` · email `sales.gmg.id@gmail.com` · `mitra_id`: `mitra-gmg`

Seluruh halaman `/management`, `/sales`, dan endpoint API terproteksi mewajibkan login (tanpa bypass). Untuk mengelola perusahaan klien, folder Google Drive per mitra, atau mengganti kata sandi, gunakan menu **Pengguna & Peran** di portal.
