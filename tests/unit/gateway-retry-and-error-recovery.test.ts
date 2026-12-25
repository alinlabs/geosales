import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  fetchWithGatewayRetry,
  isRetryableGatewayStatus,
  isSafeIdempotentMethod,
} from '@/lib/keamanan/admin-session-client';
import {
  formatRouteErrorDisplay,
  resolveErrorRecoveryTarget,
  sanitizeRouteErrorMessage,
} from '@/lib/utilitas/error-boundary';

test('isRetryableGatewayStatus dan isSafeIdempotentMethod mengidentifikasi kondisi retry yang aman', () => {
  assert.equal(isRetryableGatewayStatus(502), true);
  assert.equal(isRetryableGatewayStatus(503), true);
  assert.equal(isRetryableGatewayStatus(504), true);
  assert.equal(isRetryableGatewayStatus(200), false);
  assert.equal(isRetryableGatewayStatus(401), false);
  assert.equal(isRetryableGatewayStatus(404), false);
  assert.equal(isRetryableGatewayStatus(500), false);

  assert.equal(isSafeIdempotentMethod(undefined), true);
  assert.equal(isSafeIdempotentMethod('GET'), true);
  assert.equal(isSafeIdempotentMethod('head'), true);
  assert.equal(isSafeIdempotentMethod('POST'), false);
  assert.equal(isSafeIdempotentMethod('PUT'), false);
  assert.equal(isSafeIdempotentMethod('DELETE'), false);
  assert.equal(isSafeIdempotentMethod('PATCH'), false);
});

test('fetchWithGatewayRetry mencoba ulang GET (.data) saat 502/503/504 atau gangguan jaringan dan mengembalikan sukses', async () => {
  let calls = 0;
  const mockFetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response('<html><title>502 Bad Gateway</title>nginx/1.22.1</html>', {
        status: 502,
      });
    }
    if (calls === 2) {
      throw new TypeError('network connection reset');
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as unknown as typeof fetch;

  const res = await fetchWithGatewayRetry(
    mockFetch,
    new Request('https://pt-gmg.local/admin/database.data?tab=klien'),
    undefined,
    { retryDelaysMs: [1, 1] },
  );

  assert.equal(calls, 3);
  assert.equal(res.status, 200);
});

test('fetchWithGatewayRetry tidak mengulang mutasi POST maupun error otorisasi 401/404', async () => {
  let postCalls = 0;
  const postFetch = (async () => {
    postCalls += 1;
    return new Response('502', { status: 502 });
  }) as unknown as typeof fetch;

  const postRes = await fetchWithGatewayRetry(
    postFetch,
    'https://pt-gmg.local/api/admin/login',
    { method: 'POST', body: '{}' },
    { retryDelaysMs: [1, 1] },
  );
  assert.equal(postCalls, 1);
  assert.equal(postRes.status, 502);

  let getCalls = 0;
  const authFetch = (async () => {
    getCalls += 1;
    return new Response('Unauthorized', { status: 401 });
  }) as unknown as typeof fetch;

  const authRes = await fetchWithGatewayRetry(
    authFetch,
    'https://pt-gmg.local/admin/dokumen.data',
    undefined,
    { retryDelaysMs: [1, 1] },
  );
  assert.equal(getCalls, 1);
  assert.equal(authRes.status, 401);
});

test('formatRouteErrorDisplay membersihkan HTML mentah 502 Bad Gateway nginx', () => {
  const rawNginxHtml =
    '<html> <head><title>502 Bad Gateway</title></head> <body> <center><h1>502 Bad Gateway</h1></center> <hr><center>nginx/1.22.1</center> </body> </html>';
  assert.equal(sanitizeRouteErrorMessage(rawNginxHtml), '');
  assert.equal(sanitizeRouteErrorMessage('Data tidak tersedia.'), 'Data tidak tersedia.');

  const formatted502 = formatRouteErrorDisplay({
    isRouteError: true,
    status: 502,
    statusText: 'Bad Gateway',
    data: rawNginxHtml,
  });
  assert.equal(formatted502.title, 'Koneksi Server Terganggu (502)');
  assert.equal(formatted502.isGatewayError, true);
  assert.doesNotMatch(formatted502.detail, /<html|<title|nginx\/1\.22\.1/i);
  assert.doesNotMatch(formatted502.cause, /<html|<title|nginx\/1\.22\.1/i);
  assert.equal(formatted502.cause, 'Bad Gateway');

  const formatted502Fallback = formatRouteErrorDisplay({
    isRouteError: true,
    status: 502,
    data: rawNginxHtml,
    pathname: '/admin/database',
  });
  assert.match(formatted502Fallback.cause, /kode 502/);

  const formatted404 = formatRouteErrorDisplay({
    isRouteError: true,
    status: 404,
  });
  assert.equal(formatted404.title, 'Halaman Tidak Ditemukan (404)');
  assert.equal(formatted404.isGatewayError, false);
});

test('resolveErrorRecoveryTarget mengarahkan kembali tepat ke routing data masing-masing halaman detail', () => {
  assert.deepEqual(resolveErrorRecoveryTarget('/admin/database/klien/klien-01'), {
    href: '/admin/database?tab=klien',
    label: 'Kembali ke Database Klien',
  });
  assert.deepEqual(resolveErrorRecoveryTarget('/admin/database/mitra/princ-01'), {
    href: '/admin/database?tab=mitra',
    label: 'Kembali ke Database Mitra',
  });
  assert.deepEqual(resolveErrorRecoveryTarget('/admin/dokumen/doc-123'), {
    href: '/admin/dokumen',
    label: 'Kembali ke G-Drive',
  });
  assert.deepEqual(resolveErrorRecoveryTarget('/admin/catatan/note-1'), {
    href: '/admin/catatan',
    label: 'Kembali ke Catatan Umum',
  });
  assert.deepEqual(resolveErrorRecoveryTarget('/admin/milestone/ms-1'), {
    href: '/admin/milestone',
    label: 'Kembali ke Target & Milestone',
  });
  assert.deepEqual(resolveErrorRecoveryTarget('/admin/keuangan/tx-1'), {
    href: '/admin/keuangan',
    label: 'Kembali ke Keuangan Umum',
  });
  assert.deepEqual(resolveErrorRecoveryTarget('/admin'), {
    href: '/admin',
    label: 'Kembali ke Panel Manajemen',
  });
  assert.equal(resolveErrorRecoveryTarget('/layanan'), null);
});

test('server.ts mengatur keepAliveTimeout > 60 detik dan root ErrorBoundary memakai pemulihan kontekstual', () => {
  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  assert.match(serverSrc, /server\.keepAliveTimeout\s*=\s*65_000/);
  assert.match(serverSrc, /server\.headersTimeout\s*=\s*66_000/);

  const rootSrc = fs.readFileSync('src/root.tsx', 'utf8');
  const errorPageSrc = fs.readFileSync('src/pages/error/error-page.tsx', 'utf8');
  assert.match(rootSrc, /formatRouteErrorDisplay/);
  assert.match(rootSrc, /<ErrorPage/);
  assert.match(errorPageSrc, /resolveErrorRecoveryTarget/);
  assert.match(errorPageSrc, /Muat Ulang Halaman/);

  const clientSrc = fs.readFileSync('src/lib/keamanan/admin-session-client.ts', 'utf8');
  assert.match(clientSrc, /fetchWithGatewayRetry/);
});
