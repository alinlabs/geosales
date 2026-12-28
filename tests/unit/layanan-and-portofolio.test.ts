import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBreadcrumbSchema,
  buildServiceSchema,
} from '../../src/lib/seo/schema.ts';
import {
  buildConsultationPath,
  validateConsultationQuery,
} from '../../src/lib/validasi/layanan-query.ts';
import {
  filterPortofolioPublik,
  getRepository,
} from '../../src/services/repository.ts';
import type { Portofolio } from '../../src/types/domain.ts';

test('semua 3 layanan memiliki metadata unik, alur kerja, keluaran realistis, dan batasan OEM/TKDN yang tegas', async () => {
  const repo = getRepository();
  const layanan = await repo.listLayananPublik();
  assert.equal(layanan.length, 3);

  const seoTitles = new Set(layanan.map((item) => item.seoTitle));
  const seoDescriptions = new Set(layanan.map((item) => item.seoDescription));
  assert.equal(seoTitles.size, 3);
  assert.equal(seoDescriptions.size, 3);

  for (const item of layanan) {
    assert.ok(item.konteksKebutuhan.length > 20);
    assert.ok(item.alurKerja.length >= 4);
    assert.ok(item.keluaranRealistis.length >= 3);
    assert.ok(item.sasaranOrganisasi.length >= 2);
    assert.ok(item.prasyaratAtauBatasan.length >= 1);
  }

  const oem = layanan.find((item) => item.slug === 'oem-white-label-tkdn');
  const gabunganBatasan = oem?.prasyaratAtauBatasan.join(' ') ?? '';
  assert.ok(
    gabunganBatasan.includes('bukan lembaga sertifikasi') &&
      gabunganBatasan.includes('otoritas serta lembaga survei yang berwenang'),
  );
});

test('filterPortofolioPublik menolak item draft, arsip, atau yang belum berizin publikasi', () => {
  const sample: Portofolio[] = [
    {
      id: 'p1',
      slug: 'proyek-draft',
      judul: 'Proyek Draft',
      layananSlug: 'sales-marketing',
      kategoriIndustri: 'Distribusi',
      ringkasanKebutuhan: 'Kebutuhan draft.',
      lingkupPekerjaan: 'Lingkup draft.',
      hasilTerverifikasi: 'Hasil draft.',
      periode: null,
      namaKlien: null,
      izinPublikasi: true,
      gambarUtamaUrl: null,
      gambarAlt: null,
      status: 'draft',
      seoTitle: 'Draft',
      seoDescription: 'Draft',
    },
    {
      id: 'p2',
      slug: 'proyek-tanpa-izin',
      judul: 'Proyek Tanpa Izin',
      layananSlug: 'sales-marketing',
      kategoriIndustri: 'Manufaktur',
      ringkasanKebutuhan: 'Kebutuhan tanpa izin.',
      lingkupPekerjaan: 'Lingkup tanpa izin.',
      hasilTerverifikasi: 'Hasil tanpa izin.',
      periode: null,
      namaKlien: null,
      izinPublikasi: false,
      gambarUtamaUrl: null,
      gambarAlt: null,
      status: 'published',
      seoTitle: 'Tanpa Izin',
      seoDescription: 'Tanpa Izin',
    },
    {
      id: 'p3',
      slug: 'proyek-sah',
      judul: 'Proyek Berizin',
      layananSlug: 'software-ai-automation',
      kategoriIndustri: 'Perdagangan',
      ringkasanKebutuhan: 'Kebutuhan sistem.',
      lingkupPekerjaan: 'Pengembangan aplikasi web.',
      hasilTerverifikasi: 'Aplikasi berjalan sesuai alur operasional.',
      periode: '2025',
      namaKlien: null,
      izinPublikasi: true,
      gambarUtamaUrl: null,
      gambarAlt: null,
      status: 'published',
      seoTitle: 'Proyek Berizin',
      seoDescription: 'Deskripsi proyek berizin.',
    },
  ];

  const allPublic = filterPortofolioPublik(sample);
  assert.equal(allPublic.length, 1);
  assert.equal(allPublic[0]?.slug, 'proyek-sah');

  assert.equal(filterPortofolioPublik(sample, 'sales-marketing').length, 0);
  assert.equal(
    filterPortofolioPublik(sample, 'software-ai-automation').length,
    1,
  );
});

test('validateConsultationQuery hanya menerima slug dan fitur layanan yang sah serta mengabaikan input tidak valid', async () => {
  const repo = getRepository();
  const layanan = await repo.listLayananPublik();

  const valid = validateConsultationQuery(
    '?layanan=sales-marketing&fitur=Pengelolaan%20Media%20Sosial',
    layanan,
  );
  assert.deepEqual(valid, {
    layananSlug: 'sales-marketing',
    layananNama: 'Sales & Marketing',
    fiturNama: 'Pengelolaan Media Sosial',
  });

  const invalidFeature = validateConsultationQuery(
    '?layanan=sales-marketing&fitur=<script>alert(1)</script>',
    layanan,
  );
  assert.deepEqual(invalidFeature, {
    layananSlug: 'sales-marketing',
    layananNama: 'Sales & Marketing',
    fiturNama: null,
  });

  const invalidService = validateConsultationQuery(
    '?layanan=layanan-palsu&fitur=Apa%20Saja',
    layanan,
  );
  assert.deepEqual(invalidService, {
    layananSlug: null,
    layananNama: null,
    fiturNama: null,
  });

  assert.equal(
    buildConsultationPath('oem-white-label-tkdn', 'Lini Produk PC All-in-One & IFP'),
    '/hubungi-kami?layanan=oem-white-label-tkdn&fitur=Lini+Produk+PC+All-in-One+%26+IFP',
  );
});

test('buildBreadcrumbSchema dan buildServiceSchema menghasilkan structured data faktual', async () => {
  const repo = getRepository();
  const [situs, layanan] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.getLayananBySlug('oem-white-label-tkdn'),
  ]);
  assert.ok(layanan);

  const breadcrumb = buildBreadcrumbSchema([
    { name: 'Beranda', url: 'https://pt-gmg.com/' },
    { name: 'Layanan Kami', url: 'https://pt-gmg.com/layanan' },
    { name: layanan.nama, url: `https://pt-gmg.com/layanan/${layanan.slug}` },
  ]);
  assert.equal(breadcrumb['@type'], 'BreadcrumbList');
  assert.equal(
    (breadcrumb.itemListElement as Array<unknown>).length,
    3,
  );

  const serviceSchema = buildServiceSchema(
    layanan,
    situs,
    'https://pt-gmg.com',
  );
  assert.equal(serviceSchema['@type'], 'Service');
  assert.equal(serviceSchema.name, 'OEM, White Label & TKDN');
  assert.equal('aggregateRating' in serviceSchema, false);
  assert.equal('offers' in serviceSchema, false);
});
