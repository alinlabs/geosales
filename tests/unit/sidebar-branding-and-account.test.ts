import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  INSTALL_PLATFORM_LABELS,
  detectInstallPlatform,
} from '../../src/components/shared/platform-install-logo';

test('detectInstallPlatform mendeteksi Windows, Android/mobile, iOS, dan iPadOS dengan akurat', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      0,
    ),
    'windows',
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      5,
    ),
    'android',
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      5,
    ),
    'ios',
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      5,
    ),
    'ios',
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      5,
    ),
    'ios',
  );

  assert.equal(INSTALL_PLATFORM_LABELS.windows, 'Windows');
  assert.equal(INSTALL_PLATFORM_LABELS.android, 'Play Store');
  assert.equal(INSTALL_PLATFORM_LABELS.ios, 'Apple');
});

test('sidebar menampilkan Geo Sales, grup Akses Lebih Cepat berisi 1 tombol Instal Aplikasi berlogo platform, dan kartu akun mengarah ke tab Akun tiap role', () => {
  const layoutSrc = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');
  const routesSrc = fs.readFileSync('src/routes.ts', 'utf8');
  const salesSettingsSrc = fs.readFileSync('src/pages/sales/pengaturan/route.tsx', 'utf8');
  const logoSrc = fs.readFileSync('src/components/shared/platform-install-logo.tsx', 'utf8');

  // Propercase Geo Sales tanpa kata "Mitra" + nama perusahaan mitra di bawahnya
  assert.match(layoutSrc, />\s*Geo Sales\s*</);
  assert.doesNotMatch(layoutSrc, /GEO MITRA SALES/i);
  assert.match(layoutSrc, /\{partnerCompanyName\}/);
  assert.match(layoutSrc, /mobileTitle=\{`Geo Sales — \$\{partnerCompanyName\}`\}/);

  // Grup Akses Lebih Cepat dipasang di ketiga portal (developer, sales, admin)
  const quickAccessMatches = layoutSrc.match(/\bquickAccessGroups\b/g) ?? [];
  assert.ok(quickAccessMatches.length >= 4, 'quickAccessGroups harus dideklarasikan dan dipasang di 3 portal');
  assert.match(layoutSrc, /title:\s*'Akses Lebih Cepat'/);
  assert.match(layoutSrc, /label:\s*sidebarAppConfig\.installLabel/);
  assert.match(layoutSrc, /<PlatformInstallLogo/);
  assert.match(logoSrc, /data-platform-logo="windows"/);
  assert.match(logoSrc, /data-platform-logo="android"/);
  assert.match(logoSrc, /data-platform-logo="ios"/);

  // Tidak ada tab switcher lintas portal (Dev/Sales/Manajemen) maupun tautan Portal Manajemen di sidebar
  assert.doesNotMatch(layoutSrc, /portalSwitchTabs/);
  assert.doesNotMatch(layoutSrc, /portal-switch-/);
  assert.doesNotMatch(layoutSrc, /label:\s*'Portal Manajemen'/);
  assert.doesNotMatch(layoutSrc, /title:\s*'Manajemen'/);

  // Akun di bagian bawah sidebar menghubungkan ke tab Akun sesuai role + tombol logout tanpa pembungkus card
  const footerStart = layoutSrc.indexOf('const sidebarFooter =');
  const footerEnd = layoutSrc.indexOf('return (', footerStart);
  const footerBlock = layoutSrc.slice(footerStart, footerEnd);
  assert.doesNotMatch(footerBlock, /rounded-lg border/);
  assert.doesNotMatch(footerBlock, /bg-\[var\(--warna-permukaan-sekunder\)\]/);
  assert.match(layoutSrc, /\/developer\/pengaturan\?tab=akun/);
  assert.match(layoutSrc, /\/sales\/pengaturan\?tab=akun/);
  assert.match(layoutSrc, /\/admin\/pengaturan\?tab=akun/);
  assert.match(layoutSrc, /data-testid="sidebar-account-card"/);
  assert.match(layoutSrc, /data-testid="sidebar-logout-btn"/);
  assert.match(layoutSrc, /user\.avatarUrl/);

  // Route pengaturan sales tersedia dan diproteksi sales:access
  assert.match(routesSrc, /sales\/pengaturan/);
  assert.match(salesSettingsSrc, /requireAdminLoader\(request,\s*'sales:access'\)/);
  assert.match(salesSettingsSrc, /TabAkun/);
});
