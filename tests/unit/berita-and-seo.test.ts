import assert from 'node:assert/strict';
import test from 'node:test';
import { getDevSeedBerita } from '../../src/data/berita.seed.dev.ts';
import {
  loadBeritaJson,
  loadLayananJson,
  loadPengaturanSitusJson,
  loadPortofolioJson,
  loadTaksonomiBeritaJson,
} from '../../src/data/loader.ts';
import { buildPageMeta } from '../../src/lib/seo/metadata.ts';
import { buildArticleSchema } from '../../src/lib/seo/schema.ts';
import {
  buildRobotsTxt,
  buildSitemapEntries,
  renderSitemapXml,
} from '../../src/lib/seo/sitemap.ts';
import {
  canTransitionBeritaStatus,
  validatePublishReadiness,
} from '../../src/services/editorial-workflow.ts';
import {
  filterBeritaPublik,
  paginateBerita,
  resolveBeritaBySlug,
} from '../../src/services/repository.ts';

test('Taksonomi berita valid dan selaras dengan 3 pilar layanan aktif GMG', () => {
  const taksonomi = loadTaksonomiBeritaJson();
  const layanan = loadLayananJson();
  const layananSlugs = new Set(layanan.map((item) => item.slug));

  assert.equal(taksonomi.kategori.length >= 3, true);
  for (const kat of taksonomi.kategori) {
    if (kat.layananSlugTerkait) {
      assert.equal(
        layananSlugs.has(kat.layananSlugTerkait),
        true,
        `Kategori ${kat.slug} harus terhubung ke slug layanan yang valid`,
      );
    }
  }
});

test('Data berita produksi awal tetap kosong agar tidak menayangkan berita contoh ke publik', () => {
  const prodBerita = loadBeritaJson();
  assert.deepEqual(prodBerita, []);
});

test('filterBeritaPublik menyembunyikan draft/in_review/archived serta memfilter kategori dan tag secara akurat', () => {
  const seeds = getDevSeedBerita();
  const publik = filterBeritaPublik(seeds);

  assert.equal(publik.length, 4);
  assert.equal(
    publik.some((item) => item.status !== 'published'),
    false,
  );
  // Diurutkan terbaru ke terlama berdasarkan tanggalPublikasi
  assert.equal(publik[0]?.tanggalPublikasi, '2026-02-12');
  assert.equal(publik[publik.length - 1]?.tanggalPublikasi, '2026-01-15');

  const oemOnly = filterBeritaPublik(seeds, {
    kategoriSlug: 'oem-white-label-tkdn',
  });
  assert.equal(oemOnly.length, 1);
  assert.equal(oemOnly[0]?.slug, 'panduan-kesiapan-dokumen-oem-pc-aio-dan-tkdn');

  const tagAds = filterBeritaPublik(seeds, { tag: 'paid-ads' });
  assert.equal(tagAds.length, 1);
  assert.equal(tagAds[0]?.kategoriSlug, 'sales-marketing');
});

test('paginateBerita menghitung halaman dan melakukan clamp halaman di luar batas', () => {
  const publik = filterBeritaPublik(getDevSeedBerita());
  const page1 = paginateBerita(publik, 1, 2);
  const page2 = paginateBerita(publik, 2, 2);
  const outOfRange = paginateBerita(publik, 99, 2);

  assert.equal(page1.totalItems, 4);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.items.length, 2);
  assert.equal(page2.page, 2);
  assert.equal(page2.items.length, 2);
  assert.equal(outOfRange.page, 2);
});

test('resolveBeritaBySlug mengembalikan found, redirect untuk slugLama artikel published, dan not_found untuk draft atau slug fiktif', () => {
  const seeds = getDevSeedBerita();

  const exact = resolveBeritaBySlug(
    seeds,
    'panduan-kesiapan-dokumen-oem-pc-aio-dan-tkdn',
  );
  assert.equal(exact.status, 'found');

  const redirected = resolveBeritaBySlug(
    seeds,
    'catatan-awal-persiapan-oem-dan-tkdn',
  );
  assert.deepEqual(redirected, {
    status: 'redirect',
    targetSlug: 'panduan-kesiapan-dokumen-oem-pc-aio-dan-tkdn',
  });

  const draftLookup = resolveBeritaBySlug(
    seeds,
    'draf-internal-tidak-boleh-tampil-publik',
  );
  assert.deepEqual(draftLookup, { status: 'not_found' });

  const missing = resolveBeritaBySlug(seeds, 'tidak-pernah-ada');
  assert.deepEqual(missing, { status: 'not_found' });
});

test('Editorial workflow membatasi mutasi berdasar role RBAC dan kesiapan field wajib', () => {
  const sampleValid = getDevSeedBerita()[0];

  const viewerAttempt = canTransitionBeritaStatus({
    peran: 'viewer',
    dari: 'draft',
    ke: 'in_review',
    artikel: sampleValid,
  });
  assert.equal(viewerAttempt.diizinkan, false);

  const editorSkipReview = canTransitionBeritaStatus({
    peran: 'editor',
    dari: 'draft',
    ke: 'published',
    artikel: sampleValid,
  });
  assert.equal(editorSkipReview.diizinkan, false);

  const editorApproveDenied = canTransitionBeritaStatus({
    peran: 'editor',
    dari: 'in_review',
    ke: 'approved',
    artikel: sampleValid,
  });
  assert.equal(editorApproveDenied.diizinkan, false);

  const editorSubmitReview = canTransitionBeritaStatus({
    peran: 'editor',
    dari: 'draft',
    ke: 'in_review',
    artikel: sampleValid,
  });
  assert.equal(editorSubmitReview.diizinkan, true);

  const adminPublishMissingEditor = canTransitionBeritaStatus({
    peran: 'admin',
    dari: 'approved',
    ke: 'published',
    artikel: { ...sampleValid, editor: null },
  });
  assert.equal(adminPublishMissingEditor.diizinkan, false);

  const adminPublishValid = canTransitionBeritaStatus({
    peran: 'admin',
    dari: 'approved',
    ke: 'published',
    artikel: sampleValid,
  });
  assert.equal(adminPublishValid.diizinkan, true);

  const readinessProblems = validatePublishReadiness(
    { judul: 'Pendek', isi: 'Terlalu singkat' },
    'published',
  );
  assert.equal(readinessProblems.length > 0, true);
});

test('buildArticleSchema hanya memakai data artikel visible tanpa rating/review atau image palsu', () => {
  const situs = loadPengaturanSitusJson();
  const artikel = getDevSeedBerita()[0];
  assert.ok(artikel);

  const schema = buildArticleSchema(artikel, situs, 'https://pt-gmg.com');
  assert.equal(schema['@type'], 'BlogPosting');
  assert.equal(schema.headline, artikel.judul);
  assert.equal(schema.datePublished, artikel.tanggalPublikasi);
  assert.equal(schema.dateModified, artikel.tanggalPembaruan);
  assert.equal('aggregateRating' in schema, false);
  assert.equal('review' in schema, false);
  assert.equal('image' in schema, false);
});

test('buildSitemapXml hanya menyertakan URL publik published dan mengecualikan admin, dev, legal noindex, serta draft', () => {
  const layanan = loadLayananJson();
  const portofolio = loadPortofolioJson();
  const seeds = getDevSeedBerita();

  const entries = buildSitemapEntries({
    siteUrl: 'https://pt-gmg.com/',
    layanan,
    portofolio,
    berita: seeds,
  });

  const locs = entries.map((item) => item.loc);
  assert.ok(locs.includes('https://pt-gmg.com/'));
  assert.ok(locs.includes('https://pt-gmg.com/layanan'));
  assert.ok(locs.includes('https://pt-gmg.com/layanan/sales-marketing'));
  assert.ok(locs.includes('https://pt-gmg.com/layanan/software-ai-automation'));
  assert.ok(locs.includes('https://pt-gmg.com/layanan/oem-white-label-tkdn'));
  assert.ok(locs.includes('https://pt-gmg.com/tentang'));
  assert.ok(locs.includes('https://pt-gmg.com/berita'));
  assert.ok(locs.includes('https://pt-gmg.com/hubungi-kami'));
  assert.ok(
    locs.includes(
      'https://pt-gmg.com/berita/panduan-kesiapan-dokumen-oem-pc-aio-dan-tkdn',
    ),
  );

  // Draft, dev, admin, legal noindex, dan query filter dilarang muncul di sitemap
  assert.equal(
    locs.some((url) => url.includes('draf-internal-tidak-boleh-tampil-publik')),
    false,
  );
  assert.equal(locs.some((url) => url.includes('/_dev')), false);
  assert.equal(locs.some((url) => url.includes('/admin')), false);
  assert.equal(locs.some((url) => url.includes('/kebijakan-privasi')), false);
  assert.equal(locs.some((url) => url.includes('/syarat-ketentuan')), false);
  assert.equal(locs.some((url) => url.includes('?')), false);

  const xml = renderSitemapXml(entries);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
});

test('buildRobotsTxt memblokir jalur non-publik serta menunjuk ke sitemap.xml', () => {
  const txt = buildRobotsTxt('https://pt-gmg.com/');
  assert.ok(txt.includes('Disallow: /admin'));
  assert.ok(txt.includes('Disallow: /_dev'));
  assert.ok(txt.includes('Disallow: /api/'));
  assert.ok(txt.includes('Sitemap: https://pt-gmg.com/sitemap.xml'));
});

test('buildPageMeta mendukung og:type article dan twitter summary_large_image bila ogImageUrl tersedia', () => {
  const tags = buildPageMeta({
    title: 'Artikel Uji',
    description: 'Ringkasan artikel uji.',
    canonicalUrl: 'https://pt-gmg.com/berita/artikel-uji',
    ogType: 'article',
    ogImageUrl: 'https://pt-gmg.com/media/cover.webp',
    ogImageAlt: 'Ilustrasi perangkat keras',
  });

  assert.ok(tags.some((t) => t.property === 'og:type' && t.content === 'article'));
  assert.ok(
    tags.some(
      (t) => t.name === 'twitter:card' && t.content === 'summary_large_image',
    ),
  );
  assert.ok(
    tags.some(
      (t) =>
        t.property === 'og:image' &&
        t.content === 'https://pt-gmg.com/media/cover.webp',
    ),
  );
});
