import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatTanggalAngkaWib,
  formatTanggalSingkatWib,
  formatTanggalWaktuWib,
} from '../../src/lib/utilitas/tanggal.ts';
import { buildPageMeta } from '../../src/lib/seo/metadata.ts';
import { readThemeCookie } from '../../src/components/shared/theme-provider.tsx';

test('formatTanggalWaktuWib, formatTanggalSingkatWib, dan formatTanggalAngkaWib mengonversi UTC ke WIB secara deterministik', () => {
  const iso = '2026-12-13T08:52:30.000Z';
  assert.equal(formatTanggalAngkaWib(iso), '13/12/2026');
  assert.equal(formatTanggalSingkatWib(iso), '13 Des 2026');
  assert.equal(
    formatTanggalWaktuWib(iso, { includeSeconds: true }),
    '13/12/2026, 15.52.30 WIB',
  );
  assert.equal(
    formatTanggalWaktuWib(iso, { shortMonth: true }),
    '13 Des 2026, 15.52 WIB',
  );

  // Pergantian hari menuju tanggal berikutnya pada UTC 20:15 -> 03:15 WIB hari +1
  const rolloverIso = '2026-12-13T20:15:00.000Z';
  assert.equal(formatTanggalAngkaWib(rolloverIso), '14/12/2026');
  assert.equal(formatTanggalWaktuWib(rolloverIso), '14/12/2026, 03.15 WIB');
});

test('readThemeCookie mem-parsing preferensi tema dari cookie header secara aman', () => {
  assert.equal(readThemeCookie(null), null);
  assert.equal(readThemeCookie(''), null);
  assert.equal(readThemeCookie('other=1; gmg-theme=light; foo=bar'), 'light');
  assert.equal(readThemeCookie('gmg-theme=dark'), 'dark');
  assert.equal(readThemeCookie('gmg-theme=system'), null);
  assert.equal(readThemeCookie('gmg-theme=invalid'), null);
});

test('buildPageMeta menyertakan descriptor script:ld+json bila jsonLd diberikan', () => {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'PT Galaksi Mitra Gemilang',
  };
  const tags = buildPageMeta({
    title: 'Beranda — GMG',
    description: 'Profil resmi PT Galaksi Mitra Gemilang.',
    jsonLd: [schema, null],
  });

  const ldEntries = tags.filter((t) => 'script:ld+json' in t);
  assert.equal(ldEntries.length, 1);
  assert.deepEqual(ldEntries[0]?.['script:ld+json'], schema);
});
