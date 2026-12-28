import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadBeritaJson,
  loadLayananJson,
  loadPengaturanSitusJson,
  loadPortofolioJson,
} from '../../src/data/loader';
import { getDataSourceMode, getRepository } from '../../src/services/repository';

test('pengaturan situs JSON memenuhi skema dan tidak mengandung kontak fiktif', async () => {
  const situs = loadPengaturanSitusJson();
  assert.equal(situs.namaResmi, 'Geo Mitra Sales');
  assert.equal(situs.namaSingkat, 'GMS');
  assert.equal(situs.namaPerusahaan, 'PT Galaksi Mitra Gemilang');
  assert.equal(situs.tahunBerdiri, 2021);
  assert.equal(situs.kotaBerdiri, 'Jakarta, Indonesia');
  assert.equal(situs.domainUtama, 'official.geosales.my.id');
  assert.equal(situs.kontakPublikTersedia, false);
  assert.equal(situs.emailResmi, null);
  assert.equal(situs.teleponResmi, null);
  assert.equal(situs.alamatKantorResmi, null);
});

test('layanan JSON memuat tepat tiga pilar layanan utama terurut dengan fitur spesifik', () => {
  const layanan = loadLayananJson();
  assert.equal(layanan.length, 3);
  assert.deepEqual(
    layanan.map((item) => item.slug),
    [
      'sales-marketing',
      'software-ai-automation',
      'oem-white-label-tkdn',
    ],
  );

  const salesMarketing = layanan.find((item) => item.slug === 'sales-marketing');
  assert.equal(salesMarketing?.nama, 'Sales & Marketing');
  assert.ok((salesMarketing?.fiturSpesifik?.length ?? 0) >= 3);

  const oem = layanan.find((item) => item.slug === 'oem-white-label-tkdn');
  assert.ok(oem?.catatanLingkup?.includes('fasilitator'));
});

test('portofolio dan berita JSON sementara tidak mempublikasikan data rekaan', () => {
  assert.deepEqual(loadPortofolioJson(), []);
  assert.deepEqual(loadBeritaJson(), []);
});

test('repository abstraksi berjalan pada mode json default dan mengembalikan data valid', async () => {
  assert.equal(getDataSourceMode(), 'json');
  const repo = getRepository();
  assert.equal(repo.getMode(), 'json');

  const [situs, layanan, portofolio, berita] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listLayananPublik(),
    repo.listPortofolioPublik(),
    repo.listBeritaPublik(),
  ]);

  assert.equal(situs.namaSingkat, 'GMS');
  assert.equal(layanan.length, 3);
  assert.equal(portofolio.length, 0);
  assert.equal(berita.length, 0);

  const detail = await repo.getLayananBySlug('sales-marketing');
  assert.equal(detail?.nama, 'Sales & Marketing');
  assert.equal(await repo.getLayananBySlug('tidak-ada'), null);
});
