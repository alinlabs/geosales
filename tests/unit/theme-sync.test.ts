import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  buildThemeCookieString,
  buildThemeInitScriptCode,
  DEFAULT_RESOLVED_THEME,
  parseThemePreference,
  readThemeCookie,
  resolveInitialThemeFromSources,
  resolveThemePreference,
} from '../../src/lib/tema/theme-logic.ts';

test('default awal tema adalah light dan fallback bekerja deterministik', () => {
  assert.equal(DEFAULT_RESOLVED_THEME, 'light');
  assert.deepEqual(resolveInitialThemeFromSources({}), {
    preference: 'light',
    resolvedTheme: 'light',
  });
});

test('resolveInitialThemeFromSources memprioritaskan localStorage lalu cookie dan mengikuti preferensi system', () => {
  assert.deepEqual(
    resolveInitialThemeFromSources({
      storedPreference: 'light',
      cookieHeader: 'gmg-theme=dark',
    }),
    { preference: 'light', resolvedTheme: 'light' },
  );

  assert.deepEqual(
    resolveInitialThemeFromSources({
      storedPreference: 'system',
      cookieHeader: 'gmg-theme=dark',
      systemTheme: 'light',
    }),
    { preference: 'system', resolvedTheme: 'light' },
  );

  assert.deepEqual(
    resolveInitialThemeFromSources({
      storedPreference: null,
      cookieHeader: 'foo=1; gmg-theme=light',
    }),
    { preference: 'light', resolvedTheme: 'light' },
  );
});

test('parseThemePreference & resolveThemePreference memvalidasi nilai input', () => {
  assert.equal(parseThemePreference('dark'), 'dark');
  assert.equal(parseThemePreference('light'), 'light');
  assert.equal(parseThemePreference('system'), 'system');
  assert.equal(parseThemePreference('sepia'), null);

  assert.equal(resolveThemePreference('light', 'dark'), 'light');
  assert.equal(resolveThemePreference('dark', 'light'), 'dark');
  assert.equal(resolveThemePreference('system', 'light'), 'light');
  assert.equal(resolveThemePreference(null, 'dark'), 'light');
});

test('buildThemeCookieString menyesuaikan atribut iframe HTTPS vs HTTP lokal', () => {
  const httpCookie = buildThemeCookieString('light', { isHttps: false });
  assert.match(httpCookie, /^gmg-theme=light; Path=\/; Max-Age=31536000; SameSite=Lax$/);
  assert.equal(readThemeCookie(httpCookie), 'light');

  const httpsCookie = buildThemeCookieString('dark', { isHttps: true });
  assert.match(
    httpsCookie,
    /^gmg-theme=dark; Path=\/; Max-Age=31536000; Secure; SameSite=None; Partitioned$/,
  );
  assert.equal(readThemeCookie(httpsCookie), 'dark');
});

test('buildThemeInitScriptCode menghasilkan script pre-paint yang menerapkan light/dark sebelum render', () => {
  const code = buildThemeInitScriptCode();
  assert.ok(code.includes('gmg-theme'));
  assert.ok(code.includes("root.classList.remove('light', 'dark')"));
  assert.ok(code.includes('root.classList.add(resolved)'));
  assert.ok(code.includes('Partitioned'));
});

test('ikon tema terang/gelap hanya ada di halaman Pengaturan admin dan tidak ada di header admin manapun', () => {
  const adminLayoutSrc = readFileSync(
    resolve(process.cwd(), 'src/components/layout/admin-layout.tsx'),
    'utf8',
  );
  const authLayoutSrc = readFileSync(
    resolve(process.cwd(), 'src/components/layout/auth-layout.tsx'),
    'utf8',
  );
  const pengaturanSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/pengaturan/route.tsx'),
    'utf8',
  );
  const tabTampilanSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/pengaturan/components/tab-tampilan.tsx'),
    'utf8',
  );

  assert.equal(adminLayoutSrc.includes('ThemeToggle'), false);
  assert.equal(authLayoutSrc.includes('ThemeToggle'), false);
  assert.ok(pengaturanSrc.includes('<TabTampilan'));
  assert.ok(tabTampilanSrc.includes('theme-option-${item.id}'));
  assert.ok(tabTampilanSrc.includes("id: 'dark'"));
  assert.ok(tabTampilanSrc.includes("id: 'light'"));
  assert.ok(tabTampilanSrc.includes("id: 'system'"));
});
