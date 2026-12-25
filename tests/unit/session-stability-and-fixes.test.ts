import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdminLoginRedirectUrl,
  resolveAdminBackTarget,
  sanitizeAdminLoginTarget,
} from '@/lib/keamanan/admin-route-guard';
import {
  buildAuthenticatedRequestArgs,
  isSameOriginAdminRequestUrl,
  storeClientAdminToken,
} from '@/lib/keamanan/admin-session-client';
import { resolveErrorRecoveryTarget } from '@/lib/utilitas/error-boundary';
import { getServerAppVersion } from '@/pages/api/app-version/route';
import {
  buildForwardedWorkerAuthHeaders,
} from '@/lib/cloudflare/worker-client';
import {
  ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS,
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_EXPIRES,
  ADMIN_SESSION_TTL_SECONDS,
  bootstrapFirstSuperAdmin,
  createSessionForUser,
  isHttpsRequest,
  resetAdminAuthStoreForTest,
  revokeAdminSession,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';

test('sesi admin tidak memiliki masa aktif kedaluwarsa sisi server dan menggunakan cookie 400 hari', () => {
  assert.equal(ADMIN_SESSION_EXPIRES, false);
  assert.equal(ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS, 400 * 24 * 60 * 60);
  assert.equal(ADMIN_SESSION_TTL_SECONDS, ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS);
});

test('sesi admin tetap sah melewati waktu jauh di masa depan (10+ tahun) sampai logout eksplisit', async () => {
  resetAdminAuthStoreForTest();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Direktur Non-Expire',
    email: 'forever@pt-gmg.com',
    password: 'SandiPanjangAman!2026',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const created = createSessionForUser(
    boot.user,
    new Request('https://pt-gmg.com/api/admin/login', { method: 'POST' }),
  );
  assert.match(created.signedCookieHeader, /Max-Age=34560000/);

  const cookiePair = created.signedCookieHeader.split(';')[0] ?? '';
  const origDateNow = Date.now;
  try {
    // Lompat 10 tahun ke depan — sesi tetap harus diterima
    Date.now = () => origDateNow() + 10 * 365 * 24 * 60 * 60 * 1000;
    const reqFuture = new Request('https://pt-gmg.com/admin/keuangan', {
      headers: { cookie: cookiePair },
    });
    const verified = verifyAdminSessionFromRequest(reqFuture);
    assert.equal(verified?.user.email, 'forever@pt-gmg.com');

    // Logout eksplisit tetap mencabut sesi seketika
    revokeAdminSession(reqFuture);
    assert.equal(verifyAdminSessionFromRequest(reqFuture), null);
  } finally {
    Date.now = origDateNow;
  }
});

test('isHttpsRequest tidak salah memaksa cookie Secure pada loopback HTTP walau ada referer HTTPS', () => {
  const localReq = new Request('http://localhost:3000/api/admin/login', {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      referer: 'https://external.example/',
    },
  });
  assert.equal(isHttpsRequest(localReq), false);
});

test('buildForwardedWorkerAuthHeaders meneruskan token dari cookie gmg_admin_session bila header kosong', () => {
  const cookieOnlyReq = new Request('https://pt-gmg.com/api/admin/d1-sync', {
    headers: {
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent('v2.abc.def')}`,
    },
  });
  const headers = buildForwardedWorkerAuthHeaders(cookieOnlyReq);
  assert.equal(headers.get('authorization'), 'Bearer v2.abc.def');
  assert.equal(headers.get('x-gmg-admin-token'), 'v2.abc.def');
});

test('sanitizeAdminLoginTarget dan buildAdminLoginRedirectUrl mempertahankan tujuan /admin yang aman saja', () => {
  assert.equal(sanitizeAdminLoginTarget('/admin/keuangan?jenis=rencana'), '/admin/keuangan?jenis=rencana');
  assert.equal(sanitizeAdminLoginTarget('/admin?auth=login'), null);
  assert.equal(sanitizeAdminLoginTarget('/admin?auth=login&target=/admin'), null);
  assert.equal(sanitizeAdminLoginTarget('/admin/login'), null);
  assert.equal(sanitizeAdminLoginTarget('/admin/login?target=/admin'), null);
  assert.equal(sanitizeAdminLoginTarget('//evil.example/admin'), null);
  assert.equal(sanitizeAdminLoginTarget('https://evil.example/admin'), null);
  assert.equal(sanitizeAdminLoginTarget('/layanan'), null);

  assert.equal(
    buildAdminLoginRedirectUrl('https://pt-gmg.com/admin/catatan?kategori=Umum'),
    '/auth?role=admin',
  );
  assert.equal(
    buildAdminLoginRedirectUrl(
      'https://pt-gmg.vercel.app/admin?auth=login&target=%2Fadmin%2Fkeuangan%2Ffin_17b621e5-7d88-48af-aa22-394d7784b026',
    ),
    '/auth?role=admin',
  );
  assert.equal(buildAdminLoginRedirectUrl('https://pt-gmg.com/admin'), '/auth?role=admin');
  assert.equal(buildAdminLoginRedirectUrl('https://pt-gmg.com/admin?auth=login'), '/auth?role=admin');
  assert.equal(buildAdminLoginRedirectUrl('https://admin.geosales.my.id/'), 'https://login.geosales.my.id/auth?role=admin');
  assert.equal(buildAdminLoginRedirectUrl('https://geosales.my.id/'), 'https://login.geosales.my.id/auth?role=sales');
  assert.equal(buildAdminLoginRedirectUrl('https://official.geosales.my.id/'), 'https://login.geosales.my.id');
  assert.equal(buildAdminLoginRedirectUrl('http://localhost:3000/'), '/auth');
});

test('verifySameOriginRequest menormalisasi port default :443 dan :80 di belakang reverse proxy', () => {
  const httpsProxyReq = new Request('http://0.0.0.0:3000/api/admin/login', {
    method: 'POST',
    headers: {
      'x-forwarded-host': 'pt-gmg.com:443',
      origin: 'https://pt-gmg.com',
    },
  });
  assert.equal(verifySameOriginRequest(httpsProxyReq), true);

  const httpProxyReq = new Request('http://0.0.0.0:3000/api/kontak', {
    method: 'POST',
    headers: {
      host: 'pt-gmg.com:80',
      origin: 'http://pt-gmg.com',
    },
  });
  assert.equal(verifySameOriginRequest(httpProxyReq), true);

  const crossOriginReq = new Request('http://0.0.0.0:3000/api/admin/login', {
    method: 'POST',
    headers: {
      'x-forwarded-host': 'pt-gmg.com:443',
      origin: 'https://attacker.example',
    },
  });
  assert.equal(verifySameOriginRequest(crossOriginReq), false);
});

test('verifyAdminSessionFromRequest aman terhadap cookie yang terpotong/URI-encoding rusak', () => {
  const badCookieReq = new Request('http://localhost:3000/admin', {
    headers: {
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=%E0%A4%A; other=%zz`,
    },
  });
  assert.doesNotThrow(() => {
    assert.equal(verifyAdminSessionFromRequest(badCookieReq), null);
  });
});

test('buildAuthenticatedRequestArgs tidak menimpa header x-gmg-admin-token ketika Request dan init.headers keduanya diberikan', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  const storageMap = new Map<string, string>();

  try {
    (globalThis as { window?: unknown }).window = {
      location: { origin: 'https://app.pt-gmg.com' },
      sessionStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
    };

    storeClientAdminToken('v2.test-token.sig');
    const req = new Request('https://app.pt-gmg.com/admin/keuangan.data', {
      headers: { Accept: 'application/json' },
    });
    const [nextInput, nextInit] = buildAuthenticatedRequestArgs(req, {
      method: 'GET',
      headers: { 'X-Custom-Header': 'ok' },
    });

    assert.ok(nextInput instanceof Request);
    assert.equal(nextInput.headers.get('x-gmg-admin-token'), 'v2.test-token.sig');
    assert.equal(nextInput.headers.get('x-custom-header'), 'ok');
    assert.equal(nextInput.headers.get('accept'), 'application/json');
    assert.equal(nextInit?.headers, undefined);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});

test('getServerAppVersion mengembalikan buildId yang stabil saat proses yang sama dipanggil ulang', () => {
  const first = getServerAppVersion();
  const second = getServerAppVersion();
  assert.equal(first.ok, true);
  assert.equal(first.buildId, second.buildId);
  assert.ok(!first.buildId.startsWith('dev-1'));
});

test('URL internal React Router (.data?_routes=...) dibersihkan dari target redirect login', () => {
  assert.equal(
    sanitizeAdminLoginTarget(
      '/admin/keuangan/tambah.data?_routes=pages%2Fadmin%2Fkeuangan%2Ftambah%2Froute',
    ),
    '/admin/keuangan/tambah',
  );
  assert.equal(
    sanitizeAdminLoginTarget(
      '/admin.data?_routes=pages%2Fadmin%2Fdashboard%2Froute',
    ),
    '/admin',
  );
  assert.equal(
    sanitizeAdminLoginTarget(
      '/admin/database.data?tab=mitra&_routes=pages%2Fadmin%2Fdatabase%2Froute&_data=abc',
    ),
    '/admin/database?tab=mitra',
  );
  assert.equal(
    sanitizeAdminLoginTarget('/admin/keuangan/'),
    '/admin/keuangan',
  );
  assert.equal(
    buildAdminLoginRedirectUrl(
      'https://pt-gmg.vercel.app/admin/keuangan/tambah.data?_routes=pages%2Fadmin%2Fkeuangan%2Ftambah%2Froute',
    ),
    '/auth?role=admin',
  );
  assert.equal(
    buildAdminLoginRedirectUrl(
      'https://pt-gmg.vercel.app/admin.data?_routes=pages%2Fadmin%2Fdashboard%2Froute',
    ),
    '/auth?role=admin',
  );
});

test('cookie sesi memakai SameSite=Lax pada domain HTTPS utama dan SameSite=None; Partitioned hanya untuk iframe/preview lintas situs', async () => {
  resetAdminAuthStoreForTest();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Direktur Cookie',
    email: 'cookie-check@pt-gmg.com',
    password: 'SandiPanjangAman!2026',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const firstPartyReq = new Request('https://pt-gmg.vercel.app/api/admin/login', {
    method: 'POST',
    headers: { host: 'pt-gmg.vercel.app', 'x-forwarded-proto': 'https' },
  });
  const firstParty = createSessionForUser(boot.user, firstPartyReq);
  assert.match(firstParty.signedCookieHeader, /Secure; SameSite=Lax/);
  assert.doesNotMatch(firstParty.signedCookieHeader, /Partitioned/);

  const iframeReq = new Request('https://preview.run.app/api/admin/login', {
    method: 'POST',
    headers: { host: 'preview.run.app', 'x-forwarded-proto': 'https' },
  });
  const iframeCookie = createSessionForUser(boot.user, iframeReq);
  assert.match(iframeCookie.signedCookieHeader, /Secure; SameSite=None; Partitioned/);
});

test('evaluateAdminHostRequest tidak menambahkan prefix /admin pada asset atau endpoint internal React Router', async () => {
  const { evaluateAdminHostRequest } = await import('@/lib/keamanan/admin-host');
  const rootData = evaluateAdminHostRequest({
    hostname: 'admin.pt-gmg.com',
    pathname: '/_root.data',
    adminHostname: 'admin.pt-gmg.com',
  });
  assert.equal(rootData.rewrittenUrl, undefined);

  const manifest = evaluateAdminHostRequest({
    hostname: 'admin.pt-gmg.com',
    pathname: '/__manifest',
    adminHostname: 'admin.pt-gmg.com',
  });
  assert.equal(manifest.rewrittenUrl, undefined);

  const logo = evaluateAdminHostRequest({
    hostname: 'admin.pt-gmg.com',
    pathname: '/gambar/logo-gold.webp',
    adminHostname: 'admin.pt-gmg.com',
  });
  assert.equal(logo.rewrittenUrl, undefined);

  const normalSubpage = evaluateAdminHostRequest({
    hostname: 'admin.pt-gmg.com',
    pathname: '/keuangan/tambah',
    adminHostname: 'admin.pt-gmg.com',
  });
  assert.equal(normalSubpage.rewrittenUrl, '/admin/keuangan/tambah');
});

test('seekbar kompresi gambar hanya tampil di /admin/pengaturan dan tidak tampil di form unggah catatan/keuangan', async () => {
  const fs = await import('node:fs');
  const catatanUpload = fs.readFileSync(
    'src/pages/admin/catatan/components/catatan-gambar-upload.tsx',
    'utf8',
  );
  const keuanganUpload = fs.readFileSync(
    'src/pages/admin/keuangan/components/pengeluaran-extras.tsx',
    'utf8',
  );
  const pengaturan = fs.readFileSync(
    'src/pages/admin/pengaturan/route.tsx',
    'utf8',
  );
  const tabUnggahan = fs.readFileSync(
    'src/pages/admin/pengaturan/components/tab-unggahan.tsx',
    'utf8',
  );

  assert.doesNotMatch(catatanUpload, /ImageCompressionControl|settings-upload-quality-slider/);
  assert.match(catatanUpload, /compressImageToOptimalWebp/);
  assert.doesNotMatch(keuanganUpload, /ImageCompressionControl|settings-upload-quality-slider/);
  assert.match(keuanganUpload, /compressImageToOptimalWebp/);
  assert.match(pengaturan, /<TabUnggahan/);
  assert.match(tabUnggahan, /settings-upload-quality-slider/);
  assert.match(tabUnggahan, /saveUploadOptimizationPrefs/);
});

test('semua custom menu popup menyesuaikan lebar dengan isi (w-max) tanpa lebar tetap berlebihan', async () => {
  const fs = await import('node:fs');
  const files = [
    'src/components/ui/action-menu.tsx',
    'src/components/shared/data-io-menu.tsx',
    'src/pages/admin/database/components/klien-services-section.tsx',
    'src/pages/admin/dokumen/components/dokumen-tambah-menu.tsx',
  ];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.match(src, /w-max/, `${file} harus menggunakan w-max`);
    assert.doesNotMatch(src, /minWidth:\s*'160px'/, `${file} tidak boleh memakai minWidth 160px tetap`);
    assert.doesNotMatch(src, /width:\s*'248px'/, `${file} tidak boleh memakai width 248px tetap`);
    assert.doesNotMatch(src, /role="menu"[\s\S]{0,220}\bw-(?:36|40|44|48|56|60|64)\b/, `${file} tidak boleh memakai lebar tetap w-* pada popup menu`);
  }
});

test('popup peta database mitra/klien hanya menampilkan Kategori · Kota, Nama, dan Industri secara aman', async () => {
  const fs = await import('node:fs');
  const mapSrc = fs.readFileSync(
    'src/pages/admin/crm/components/geomarketing-map.tsx',
    'utf8',
  );
  const match = mapSrc.match(/function buildPopupHtml[\s\S]*?\n\}/);
  assert.ok(match, 'buildPopupHtml harus ada');
  const fnBody = match[0];

  assert.match(fnBody, /\$\{escapeHtml\(palette\.label\)\}\s*·\s*\$\{escapeHtml\(kota\)\}/);
  assert.match(fnBody, /escapeHtml\(pin\.namaLokasi\)/);
  assert.match(fnBody, /escapeHtml\(pin\.industri \|\| '-'\)/);
  assert.doesNotMatch(fnBody, /min-width:\s*220px/);
  assert.doesNotMatch(fnBody, /Koordinat:/);
  assert.doesNotMatch(fnBody, /PIC:/);
  assert.doesNotMatch(fnBody, /Potensi:/);
  assert.doesNotMatch(fnBody, /alamatSingkat/);
  assert.doesNotMatch(fnBody, /divLabel/);
});

test('SESSION_SECRET digunakan secara konsisten pada .env.example, admin-auth, dan panduan Cloudflare', async () => {
  const fs = await import('node:fs');
  const envExample = fs.readFileSync('.env.example', 'utf8');
  assert.match(envExample, /^SESSION_SECRET=/m);
  assert.doesNotMatch(envExample, /^SESSION-SECRET=/m);

  const authSrc = fs.readFileSync('src/services/admin-auth.ts', 'utf8');
  assert.match(authSrc, /process\.env\?\.SESSION_SECRET/);
  assert.doesNotMatch(authSrc, /process\.env\?\.\['SESSION-SECRET'\]/);

  const panduSrc = fs.readFileSync(
    'public/code/cloudflare/PANDUAN-ENV-CLOUDFLARE.md',
    'utf8',
  );
  assert.match(panduSrc, /SESSION_SECRET/);
});

test('isSameOriginAdminRequestUrl mengenali rute subdomain admin.pt-gmg.com tanpa prefix /admin dan mengecualikan aset statis', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      location: {
        origin: 'https://admin.pt-gmg.com',
        hostname: 'admin.pt-gmg.com',
      },
    };
    assert.equal(
      isSameOriginAdminRequestUrl('https://admin.pt-gmg.com/keuangan/fin_123.data'),
      true,
    );
    assert.equal(
      isSameOriginAdminRequestUrl('/dokumen/doc-1'),
      true,
    );
    assert.equal(
      isSameOriginAdminRequestUrl('/assets/app.js'),
      false,
    );
    assert.equal(
      isSameOriginAdminRequestUrl('/gambar/logo-gold.webp'),
      false,
    );
    assert.equal(
      isSameOriginAdminRequestUrl('/api/kontak'),
      false,
    );
    assert.equal(
      isSameOriginAdminRequestUrl('https://external.example/admin/keuangan'),
      false,
    );
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});

test('resolveAdminBackTarget memvalidasi state.backTo secara aman dan menolak tujuan luar modul atau auth redirect', () => {
  const fallbackHref = '/admin/keuangan';
  const fallbackLabel = 'Kembali ke Keuangan Umum';

  assert.deepEqual(
    resolveAdminBackTarget({
      state: {
        backTo: '/admin/keuangan/rencana-1',
        backLabel: 'Kembali ke Detail Rencana',
      },
      fallbackHref,
      fallbackLabel,
      allowedPrefix: '/admin/keuangan',
    }),
    {
      href: '/admin/keuangan/rencana-1',
      label: 'Kembali ke Detail Rencana',
    },
  );

  // Tolak auth redirect
  assert.deepEqual(
    resolveAdminBackTarget({
      state: { backTo: '/admin?auth=login&target=%2Fadmin%2Fkeuangan' },
      fallbackHref,
      fallbackLabel,
      allowedPrefix: '/admin/keuangan',
    }),
    { href: fallbackHref, label: fallbackLabel },
  );

  // Tolak open redirect dan lintas domain
  assert.deepEqual(
    resolveAdminBackTarget({
      state: { backTo: '//evil.example/admin/keuangan' },
      fallbackHref,
      fallbackLabel,
      allowedPrefix: '/admin/keuangan',
    }),
    { href: fallbackHref, label: fallbackLabel },
  );

  // Tolak rute publik atau modul berbeda
  assert.deepEqual(
    resolveAdminBackTarget({
      state: { backTo: '/layanan' },
      fallbackHref,
      fallbackLabel,
      allowedPrefix: '/admin/keuangan',
    }),
    { href: fallbackHref, label: fallbackLabel },
  );
  assert.deepEqual(
    resolveAdminBackTarget({
      state: { backTo: '/admin/dokumen/doc-1' },
      fallbackHref,
      fallbackLabel,
      allowedPrefix: '/admin/keuangan',
    }),
    { href: fallbackHref, label: fallbackLabel },
  );
});

test('resolveErrorRecoveryTarget memetakan seluruh modul admin utama termasuk sub-modul baru', () => {
  assert.equal(resolveErrorRecoveryTarget('/admin/rencana-keuangan/tambah')?.href, '/admin/keuangan');
  assert.equal(resolveErrorRecoveryTarget('/admin/pelanggan/tambah')?.href, '/admin/database?tab=klien');
  assert.equal(resolveErrorRecoveryTarget('/admin/crm')?.href, '/admin/database?tab=klien');
  assert.equal(resolveErrorRecoveryTarget('/admin/principal/tambah')?.href, '/admin/database?tab=mitra');
  assert.equal(resolveErrorRecoveryTarget('/developer/legalitas')?.href, '/developer/legalitas');
  assert.equal(resolveErrorRecoveryTarget('/developer/operasional')?.href, '/developer/operasional');
  assert.equal(resolveErrorRecoveryTarget('/admin/produk')?.href, '/admin/produk');
  assert.equal(resolveErrorRecoveryTarget('/admin/penawaran')?.href, '/admin/penawaran');
  assert.equal(resolveErrorRecoveryTarget('/sales/dokumen')?.href, '/sales/dokumen');
  assert.equal(resolveErrorRecoveryTarget('/developer/berita')?.href, '/developer/berita');
  assert.equal(resolveErrorRecoveryTarget('/developer/portofolio')?.href, '/developer/portofolio');
  assert.equal(resolveErrorRecoveryTarget('/developer/media')?.href, '/developer/media');
  assert.equal(resolveErrorRecoveryTarget('/admin/audit-log')?.href, '/admin/audit-log');
});

test('konfigurasi Vercel SSR (vercel.json, api/index.ts, server.ts) lengkap dan optimal tanpa konflik aset', async () => {
  const fs = await import('node:fs');
  const vercelRaw = fs.readFileSync('vercel.json', 'utf8');
  const vercel = JSON.parse(vercelRaw) as {
    version: number;
    framework: null;
    buildCommand: string;
    outputDirectory: string;
    regions: string[];
    functions: Record<string, { includeFiles?: string; memory?: number; maxDuration?: number }>;
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    rewrites: Array<{ source: string; destination: string }>;
  };

  assert.equal(vercel.version, 2);
  assert.equal(vercel.framework, null);
  assert.equal(vercel.buildCommand, 'npm run build');
  assert.equal(vercel.outputDirectory, 'build/client');
  assert.deepEqual(vercel.regions, ['sin1']);
  assert.equal(vercel.functions['api/index.ts']?.includeFiles, 'build/**');
  assert.equal(vercel.rewrites[0]?.destination, '/api/index');
  assert.match(vercel.rewrites[0]?.source ?? '', /\(\?!assets\/\|gambar\/\|icons\//);
  assert.match(vercel.rewrites[0]?.source ?? '', /manifest\\\.webmanifest/);
  assert.match(vercel.rewrites[0]?.source ?? '', /admin\/sw\\\.js/);
  assert.match(vercel.rewrites[0]?.source ?? '', /sales\/sw\\\.js/);

  const apiEntry = fs.readFileSync('api/index.ts', 'utf8');
  assert.match(apiEntry, /import app from '\.\.\/server\.ts'/);
  assert.match(apiEntry, /export default app/);

  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  assert.match(serverSrc, /Boolean\(process\.env\.VERCEL\)/);
  assert.match(serverSrc, /if \(!process\.env\.VERCEL\)/);
  assert.match(serverSrc, /export default app/);
  assert.match(serverSrc, /Strict-Transport-Security/);
  assert.match(serverSrc, /Permissions-Policy/);
  assert.match(serverSrc, /Cross-Origin-Opener-Policy/);
  assert.match(serverSrc, /upgrade-insecure-requests/);
  assert.match(serverSrc, /redirect:\s*false/);
  assert.match(serverSrc, /index:\s*false/);
  assert.match(serverSrc, /cf-visitor/);
  assert.match(
    serverSrc,
    /isProd\s*&&\s*!process\.env\.VERCEL\s*&&\s*!isLocalhost\s*&&\s*!isHttpsVisitor/,
  );

  const globalHeaders = vercel.headers.find((h) => h.source === '/(.*)')?.headers ?? [];
  const headerKeys = new Set(globalHeaders.map((h) => h.key));
  assert.ok(headerKeys.has('Strict-Transport-Security'));
  assert.ok(headerKeys.has('Permissions-Policy'));
  assert.ok(headerKeys.has('Cross-Origin-Opener-Policy'));
  assert.ok(headerKeys.has('Content-Security-Policy'));
  assert.ok(vercel.headers.some((h) => h.source === '/auth(.*)'));
  assert.ok(vercel.headers.some((h) => h.source === '/login(.*)'));
});

test('README.md mutakhir, bebas duplikat public/README.md, dan bebas variabel lama bertanda hubung', async () => {
  const fs = await import('node:fs');
  const rootReadme = fs.readFileSync('README.md', 'utf8');
  assert.equal(fs.existsSync('public/README.md'), false);

  for (const forbidden of [
    'ALLOWED-ORIGINS',
    'SESSION-SECRET',
    'IMAGEKIT-PRIVATE-KEY',
    'IMAGEKIT-PUBLIC-KEY',
    'IMAGEKIT-UPLOAD-FOLDER',
    'IMAGEKIT-URL-ENDPOINT',
    'GOOGLE-APPS-SCRIPT-URL',
    'GOOGLE-DRIVE-FOLDER-ID',
  ]) {
    assert.equal(
      rootReadme.includes(forbidden),
      false,
      `README tidak boleh memuat variabel usang ${forbidden}`,
    );
  }

  for (const required of [
    'ALLOWED_ORIGINS',
    'GOOGLE_APPS_SCRIPT_URL',
    'GOOGLE_DRIVE_FOLDER_ID',
    'IMAGEKIT_PRIVATE_KEY',
    'IMAGEKIT_PUBLIC_KEY',
    'IMAGEKIT_UPLOAD_FOLDER',
    'IMAGEKIT_URL_ENDPOINT',
    'SESSION_SECRET',
    'vercel.json',
    'd1RealtimeCache',
  ]) {
    assert.ok(
      rootReadme.includes(required),
      `README harus mendokumentasikan ${required}`,
    );
  }
});
