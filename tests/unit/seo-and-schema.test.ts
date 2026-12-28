import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPageMeta } from '../../src/lib/seo/metadata.ts';
import { adminNoIndexMeta } from '../../src/lib/keamanan/admin-route-guard.ts';
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
} from '../../src/lib/seo/schema.ts';
import { getRepository } from '../../src/services/repository.ts';
import type { PengaturanSitus } from '../../src/types/domain.ts';

test('buildPageMeta menyusun title, description, canonical, dan og tags dengan benar', () => {
  const tags = buildPageMeta({
    title: 'Beranda — GMG',
    description: 'Deskripsi resmi PT Galaksi Mitra Gemilang.',
    canonicalUrl: 'https://pt-gmg.com/',
  });

  assert.ok(tags.some((t) => t.title === 'Beranda — GMG'));
  assert.ok(
    tags.some(
      (t) =>
        t.name === 'description' &&
        t.content === 'Deskripsi resmi PT Galaksi Mitra Gemilang.',
    ),
  );
  assert.ok(
    tags.some(
      (t) =>
        t.tagName === 'link' &&
        t.rel === 'canonical' &&
        t.href === 'https://pt-gmg.com/',
    ),
  );
  assert.ok(
    tags.some(
      (t) => t.property === 'og:url' && t.content === 'https://pt-gmg.com/',
    ),
  );
  assert.equal(
    tags.some((t) => t.name === 'robots'),
    false,
  );
});

test('buildPageMeta menambahkan og:image & twitter:image default bila siteUrl diberikan', () => {
  const tags = buildPageMeta({
    title: 'Solusi GMG',
    description: 'Solusi IT & RuangKarya.',
    canonicalUrl: 'https://pt-gmg.com/katalog-solusi',
    siteUrl: 'https://pt-gmg.com',
  });

  assert.ok(
    tags.some(
      (t) =>
        t.property === 'og:image' &&
        t.content === 'https://pt-gmg.com/gambar/logo/official-red.webp',
    ),
  );
  assert.ok(
    tags.some(
      (t) =>
        t.name === 'twitter:card' && t.content === 'summary_large_image',
    ),
  );
  assert.ok(
    tags.some(
      (t) =>
        t.name === 'twitter:image' &&
        t.content === 'https://pt-gmg.com/gambar/logo/official-red.webp',
    ),
  );
});

test('adminNoIndexMeta menyertakan deskripsi, OpenGraph, Twitter, serta robots noindex', () => {
  const tags = adminNoIndexMeta('Dashboard Pencapaian', {
    siteUrl: 'https://pt-gmg.com',
    pathname: '/admin',
  });

  assert.ok(
    tags.some((t) => t.title === 'Dashboard Pencapaian — Geo Mitra Sales'),
  );
  assert.ok(
    tags.some(
      (t) =>
        t.name === 'description' &&
        typeof t.content === 'string' &&
        t.content.includes('Dashboard Pencapaian'),
    ),
  );
  assert.ok(
    tags.some(
      (t) =>
        t.property === 'og:image' &&
        t.content === 'https://pt-gmg.com/gambar/logo/official-red.webp',
    ),
  );
  assert.ok(
    tags.some(
      (t) => t.name === 'robots' && t.content === 'noindex, nofollow',
    ),
  );
});

test('buildPageMeta menyertakan robots noindex, nofollow bila diminta', () => {
  const tags = buildPageMeta({
    title: 'Halaman Draft',
    description: 'Tidak diindeks.',
    noindex: true,
  });

  assert.ok(
    tags.some(
      (t) => t.name === 'robots' && t.content === 'noindex, nofollow',
    ),
  );
});

test('Organization & WebSite schema hanya memakai data faktual dan tidak menyertakan kontak kosong atau rating palsu', async () => {
  const repo = getRepository();
  const situs = await repo.getPengaturanSitus();
  const org = buildOrganizationSchema(situs, 'https://pt-gmg.com');
  const webSite = buildWebSiteSchema(situs, 'https://pt-gmg.com');

  assert.equal(org['@type'], 'Organization');
  assert.equal(org.name, 'Geo Mitra Sales');
  assert.equal(org.legalName, 'PT Galaksi Mitra Gemilang');
  assert.equal(org.alternateName, 'GMS');
  assert.equal(org.foundingDate, '2021');
  assert.equal('email' in org, false);
  assert.equal('telephone' in org, false);
  assert.equal('sameAs' in org, false);
  assert.equal('aggregateRating' in org, false);
  assert.equal('review' in org, false);

  assert.equal(webSite['@type'], 'WebSite');
  assert.equal(webSite.inLanguage, 'id-ID');
  assert.equal(webSite.url, 'https://pt-gmg.com');
});

test('Organization schema menyertakan kontak dan tautan sosial hanya bila kontakPublikTersedia aktif dan terisi', () => {
  const situsTerverifikasi: PengaturanSitus = {
    namaResmi: 'PT Galaksi Mitra Gemilang',
    namaSingkat: 'GMG',
    tahunBerdiri: 2021,
    kotaBerdiri: 'Jakarta, Indonesia',
    domainUtama: 'pt-gmg.com',
    ringkasanPerusahaan: 'Ringkasan terverifikasi.',
    kontakPublikTersedia: true,
    emailResmi: 'info@pt-gmg.com',
    teleponResmi: null,
    alamatKantorResmi: null,
    tautanSosial: [
      { platform: 'LinkedIn', url: 'https://www.linkedin.com/company/pt-gmg' },
    ],
  };

  const org = buildOrganizationSchema(situsTerverifikasi, 'https://pt-gmg.com');
  assert.equal(org.email, 'info@pt-gmg.com');
  assert.equal('telephone' in org, false);
  assert.deepEqual(org.sameAs, ['https://www.linkedin.com/company/pt-gmg']);
});
