import assert from 'node:assert/strict';
import test from 'node:test';
import { loadLayananJson } from '../../src/data/loader.ts';
import { validateKontakSubmission } from '../../src/lib/validasi/kontak.ts';
import {
  kirimNotifikasiProspekServer,
} from '../../src/services/email-notifier.ts';
import {
  processKontakSubmission,
  resetKontakGuardsForTest,
  type KontakHandlerDependencies,
} from '../../src/services/kontak-handler.ts';
import {
  DuplicateSubmissionGuard,
  SlidingWindowRateLimiter,
} from '../../src/services/rate-limit.ts';
import type { ProspekKontak } from '../../src/types/domain.ts';

function buildJsonRequest(
  payload: Record<string, unknown>,
  options?: {
    method?: string;
    origin?: string | null;
    host?: string;
    ip?: string;
  },
): Request {
  const headers = new Headers();
  const method = options?.method ?? 'POST';
  const host = options?.host ?? 'localhost:3000';
  headers.set('host', host);

  if (options?.origin !== null) {
    headers.set('origin', options?.origin ?? `http://${host}`);
  }
  if (options?.ip) {
    headers.set('x-forwarded-for', options.ip);
  }
  if (method === 'POST') {
    headers.set('content-type', 'application/json');
  }

  return new Request(`http://${host}/api/kontak`, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(payload) : undefined,
  });
}

const VALID_PAYLOAD = {
  nama: 'Rina Kusuma',
  organisasi: 'PT Nusantara Digital',
  email: 'rina@nusantara.co.id',
  telepon: '+62 812 3456 7890',
  layananSlug: 'sales-marketing',
  fiturSpesifik: 'Digital Paid Ads',
  ringkasanKebutuhan:
    'Kami membutuhkan pengelolaan Meta Ads dan Google Ads untuk peluncuran produk B2B selama Q1.',
  persetujuanPrivasi: true,
  website: '',
};

test('validateKontakSubmission menerima input sah dengan minimal email atau telepon serta menolak fitur tidak cocok', () => {
  const layanan = loadLayananJson();

  const emailOnly = validateKontakSubmission(
    { ...VALID_PAYLOAD, fiturSpesifik: '', telepon: '' },
    layanan,
  );
  assert.equal(emailOnly.valid, true);
  assert.equal(emailOnly.data?.email, 'rina@nusantara.co.id');
  assert.equal(emailOnly.data?.telepon, null);

  const phoneOnly = validateKontakSubmission(
    {
      ...VALID_PAYLOAD,
      fiturSpesifik: 'Kampanye Periklanan Digital',
      email: '',
    },
    layanan,
  );
  assert.equal(phoneOnly.valid, true);
  assert.equal(phoneOnly.data?.fiturSpesifik, 'Kampanye Periklanan Digital');

  const missingBothContact = validateKontakSubmission(
    { ...VALID_PAYLOAD, email: '', telepon: '' },
    layanan,
  );
  assert.equal(missingBothContact.valid, false);
  assert.ok(missingBothContact.fieldErrors.email);
  assert.ok(missingBothContact.fieldErrors.telepon);

  const invalidService = validateKontakSubmission(
    { ...VALID_PAYLOAD, layananSlug: 'layanan-palsu' },
    layanan,
  );
  assert.equal(invalidService.valid, false);
  assert.ok(invalidService.fieldErrors.layananSlug);
});

test('processKontakSubmission menangani valid submit, metode GET ditolak, dan honeypot spam terdeteksi', async () => {
  resetKontakGuardsForTest();

  const getRes = await processKontakSubmission(
    buildJsonRequest({}, { method: 'GET' }),
  );
  assert.equal(getRes.status, 405);
  assert.equal(getRes.body.code, 'METODE_TIDAK_DIIZINKAN');

  const spamRes = await processKontakSubmission(
    buildJsonRequest({
      ...VALID_PAYLOAD,
      fiturSpesifik: 'Kampanye Periklanan Digital',
      website: 'https://spam-link.example',
    }),
  );
  assert.equal(spamRes.status, 400);
  assert.equal(spamRes.body.code, 'SPAM_TERDETEKSI');

  const okRes = await processKontakSubmission(
    buildJsonRequest({
      ...VALID_PAYLOAD,
      fiturSpesifik: 'Kampanye Periklanan Digital',
    }),
  );
  assert.equal(okRes.status, 201);
  assert.equal(okRes.body.ok, true);
  assert.equal(okRes.body.code, 'TERKIRIM');
  assert.equal(okRes.body.modePenyimpanan, 'development_memory');
  assert.equal(okRes.body.notifikasiEmail, 'kredensial_belum_dikonfigurasi');
});

test('processKontakSubmission menolak permintaan lintas origin (CSRF), duplikat beruntun, dan rate limit', async () => {
  const rateLimiter = new SlidingWindowRateLimiter(2, 60_000);
  const duplicateGuard = new DuplicateSubmissionGuard(60_000);
  const deps: Partial<KontakHandlerDependencies> = {
    rateLimiter,
    duplicateGuard,
  };

  const csrfRes = await processKontakSubmission(
    buildJsonRequest(VALID_PAYLOAD, {
      origin: 'https://attacker.example',
      host: 'pt-gmg.com',
    }),
    deps,
  );
  assert.equal(csrfRes.status, 403);
  assert.equal(csrfRes.body.code, 'ORIGIN_DITOLAK');

  const noOriginRes = await processKontakSubmission(
    buildJsonRequest(VALID_PAYLOAD, {
      origin: null,
      host: 'pt-gmg.com',
    }),
    deps,
  );
  assert.equal(noOriginRes.status, 403);

  const validBody = {
    ...VALID_PAYLOAD,
    fiturSpesifik: 'Kampanye Periklanan Digital',
  };

  const first = await processKontakSubmission(
    buildJsonRequest(validBody, { ip: '203.0.113.10' }),
    deps,
  );
  assert.equal(first.status, 201);

  const duplicate = await processKontakSubmission(
    buildJsonRequest(validBody, { ip: '203.0.113.10' }),
    deps,
  );
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, 'DUPLIKAT');

  const thirdHit = await processKontakSubmission(
    buildJsonRequest(
      {
        ...validBody,
        ringkasanKebutuhan:
          'Permintaan baru ketiga dari IP sama untuk menguji batas laju pengiriman.',
      },
      { ip: '203.0.113.10' },
    ),
    deps,
  );
  assert.equal(thirdHit.status, 429);
  assert.equal(thirdHit.body.code, 'TERLALU_BANYAK_PERMINTAAN');
  assert.ok(thirdHit.headers?.['Retry-After']);
});

test('processKontakSubmission menangani kegagalan penyimpanan server tanpa membocorkan detail internal', async () => {
  const deps: Partial<KontakHandlerDependencies> = {
    rateLimiter: new SlidingWindowRateLimiter(10, 60_000),
    duplicateGuard: new DuplicateSubmissionGuard(60_000),
    prospekRepo: {
      getStorageMode: () => 'development_memory',
      createProspek: async () => {
        throw new Error('SECRET_DB_CONNECTION_STRING_INTERNAL');
      },
      listProspekForAdmin: async () => [],
      updateProspekStatus: async () => null,
    },
  };

  const res = await processKontakSubmission(
    buildJsonRequest({
      ...VALID_PAYLOAD,
      fiturSpesifik: 'Kampanye Periklanan Digital',
    }),
    deps,
  );
  assert.equal(res.status, 500);
  assert.equal(res.body.code, 'KESALAHAN_SERVER');
  assert.equal(res.body.message.includes('SECRET_DB'), false);
});

test('kirimNotifikasiProspekServer melaporkan kredensial_belum_dikonfigurasi secara jujur jika env kosong', async () => {
  const sampleProspek: ProspekKontak = {
    id: 'inq_test_1',
    nama: 'Budi Santoso',
    organisasi: null,
    email: 'budi@contoh.co.id',
    telepon: null,
    layananSlug: 'software-ai-automation',
    layananNama: 'Software & AI Automation',
    fiturSpesifik: null,
    ringkasanKebutuhan: 'Pengembangan aplikasi internal manajemen aset.',
    persetujuanPrivasi: true,
    status: 'baru',
    waktuMasukIso: '2026-12-06T12:00:00.000Z',
    catatanInternal: null,
    modePenyimpanan: 'development_memory',
  };

  const result = await kirimNotifikasiProspekServer(sampleProspek, {});
  assert.deepEqual(result, {
    terkirim: false,
    alasan: 'kredensial_belum_dikonfigurasi',
  });
});
