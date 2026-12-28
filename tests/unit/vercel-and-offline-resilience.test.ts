import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { authenticateWithCloudflareWorker } from '@/lib/cloudflare/worker-client';
import { evaluateAdminHostRequest } from '@/lib/keamanan/admin-host';
import {
  formatRouteErrorDisplay,
  isOfflineError,
} from '@/lib/utilitas/error-boundary';
import {
  fetchWithTimeout,
  isAbortOrTimeoutError,
} from '@/lib/utilitas/fetch-timeout';
import {
  ADMIN_SESSION_COOKIE_NAME,
  createSessionForUser,
  diagnoseAdminSessionFromRequest,
  resetAdminAuthStoreForTest,
} from '@/services/admin-auth';
import { globalAuthStore } from '@/services/admin-auth-store';
import { verifySameOriginRequest } from '@/services/kontak-handler';

const ROOT_DIR = process.cwd();

test('v2 session token stays verifiable across cold-start Lambda instances without SESSION_SECRET', () => {
  const originalSecret = process.env.SESSION_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;
  delete process.env.SESSION_SECRET;
  delete globalAuthStore.__gmgEphemeralSessionSecret;

  try {
    resetAdminAuthStoreForTest();

    const user = {
      id: 'usr-mitra-alpha',
      mitraId: 'mitra-alpha',
      namaMitra: 'PT Alpha Nusantara',
      kodeMitra: 'ALP',
      folderIdManagement: 'folder-mgmt-001',
      folderIdSales: 'folder-sales-001',
      gasUrl: 'https://script.google.com/macros/s/demo-gas-123/exec',
      email: 'alpha@geosales.my.id',
      username: 'alpha@admin',
      nama: 'Admin Alpha',
      passwordHash: 'unused-for-session-test',
      role: 'admin' as const,
      aktif: true,
      createdAtIso: '2026-12-01T00:00:00.000Z',
      updatedAtIso: '2026-12-01T00:00:00.000Z',
    };

    const loginReq = new Request('https://login.geosales.my.id/api/admin/login', {
      method: 'POST',
      headers: { host: 'login.geosales.my.id' },
    });

    const created = createSessionForUser(user, loginReq, {
      workerToken: 'worker_jwt_sample_token_123456',
    });
    assert.ok(created.clientToken.startsWith('v2.'));

    // Simulate a cold start on a completely different Vercel Lambda container:
    // clear ephemeral key cache and all in-memory user/session arrays.
    delete globalAuthStore.__gmgEphemeralSessionSecret;
    resetAdminAuthStoreForTest();

    const verifyReq = new Request('https://admin.geosales.my.id/api/admin/session', {
      method: 'GET',
      headers: {
        host: 'admin.geosales.my.id',
        cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(created.clientToken)}`,
      },
    });

    const diagnosis = diagnoseAdminSessionFromRequest(verifyReq);
    assert.equal(diagnosis.reason, 'ok');
    assert.ok(diagnosis.session);
    assert.equal(diagnosis.session.workerToken, 'worker_jwt_sample_token_123456');
    assert.equal(diagnosis.session.user.id, 'usr-mitra-alpha');
    assert.equal(diagnosis.session.user.mitraId, 'mitra-alpha');
    assert.equal(diagnosis.session.user.namaMitra, 'PT Alpha Nusantara');
    assert.equal(diagnosis.session.user.kodeMitra, 'ALP');
    assert.equal(diagnosis.session.user.folderIdManagement, 'folder-mgmt-001');
    assert.equal(diagnosis.session.user.folderIdSales, 'folder-sales-001');
    assert.equal(
      diagnosis.session.user.gasUrl,
      'https://script.google.com/macros/s/demo-gas-123/exec',
    );
  } finally {
    delete globalAuthStore.__gmgEphemeralSessionSecret;
    if (originalSecret !== undefined) {
      process.env.SESSION_SECRET = originalSecret;
    } else {
      delete process.env.SESSION_SECRET;
    }
    if (originalNodeEnv !== undefined) {
      process.env.NODE_ENV = originalNodeEnv;
    }
  }
});

test('verifySameOriginRequest handles Vercel proxy hosts, www aliases, Sec-Fetch-Site fallback, and blocks external origins', () => {
  const proxyForwardedReq = new Request('http://127.0.0.1:3000/api/kontak', {
    method: 'POST',
    headers: {
      host: 'internal-vercel.local',
      'x-forwarded-host': 'official.geosales.my.id, edge-proxy.internal',
      origin: 'https://official.geosales.my.id',
    },
  });
  assert.equal(verifySameOriginRequest(proxyForwardedReq), true);

  const wwwPairReq = new Request('https://www.geosales.my.id/api/kontak', {
    method: 'POST',
    headers: {
      host: 'geosales.my.id',
      origin: 'https://www.geosales.my.id',
    },
  });
  assert.equal(verifySameOriginRequest(wwwPairReq), true);

  const secFetchSameOriginReq = new Request('https://official.geosales.my.id/api/kontak', {
    method: 'POST',
    headers: {
      host: 'official.geosales.my.id',
      'sec-fetch-site': 'same-origin',
    },
  });
  assert.equal(verifySameOriginRequest(secFetchSameOriginReq), true);

  const externalAttackerReq = new Request('https://official.geosales.my.id/api/kontak', {
    method: 'POST',
    headers: {
      host: 'official.geosales.my.id',
      origin: 'https://attacker.example',
    },
  });
  assert.equal(verifySameOriginRequest(externalAttackerReq), false);

  const missingHeadersReq = new Request('https://official.geosales.my.id/api/kontak', {
    method: 'POST',
    headers: {
      host: 'official.geosales.my.id',
    },
  });
  assert.equal(verifySameOriginRequest(missingHeadersReq), false);
});

test('Vercel static files, SW precache assets, vercel.json rewrites, and host passthroughs are consistent', () => {
  const requiredPublicFiles = [
    '/favicon.ico',
    '/apple-touch-icon.png',
    '/apple-touch-icon-precomposed.png',
    '/offline.html',
    '/code/google.gs',
    '/manifest.webmanifest',
    '/admin/manifest.webmanifest',
    '/sales/manifest.webmanifest',
    '/developer/manifest.webmanifest',
  ];

  for (const rel of requiredPublicFiles) {
    const abs = path.join(ROOT_DIR, 'public', rel.replace(/^\//, ''));
    assert.ok(fs.existsSync(abs), `Missing public static file: ${rel}`);
  }

  const swFiles = [
    'public/sw.js',
    'public/admin/sw.js',
    'public/sales/sw.js',
    'public/developer/sw.js',
  ];

  for (const swPath of swFiles) {
    const src = fs.readFileSync(path.join(ROOT_DIR, swPath), 'utf8');
    assert.match(
      src,
      /Promise\.allSettled/,
      `${swPath} must use Promise.allSettled for resilient precaching`,
    );
    assert.doesNotMatch(
      src,
      /cache\.addAll\(/,
      `${swPath} must not use brittle cache.addAll()`,
    );

    const precacheBlock = src.match(/const PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/);
    assert.ok(precacheBlock?.[1], `${swPath} should declare PRECACHE_URLS`);
    const urlMatches = [...precacheBlock[1].matchAll(/'([^']+)'/g)]
      .map((m) => m[1])
      .filter((u): u is string => typeof u === 'string' && u.length > 0);
    assert.ok(urlMatches.length > 0, `${swPath} PRECACHE_URLS cannot be empty`);
    for (const url of urlMatches) {
      const targetFile = path.join(ROOT_DIR, 'public', url.replace(/^\//, ''));
      assert.ok(
        fs.existsSync(targetFile),
        `${swPath} references missing precache asset: ${url}`,
      );
    }
  }

  const vercelJson = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'),
  ) as { rewrites?: Array<{ source: string; destination: string }> };
  const rewriteSource = vercelJson.rewrites?.[0]?.source ?? '';
  assert.match(rewriteSource, /code\//);
  assert.match(rewriteSource, /apple-touch-icon-precomposed\\\.png/);

  const passthroughPaths = [
    '/robots.txt',
    '/sitemap.xml',
    '/code/google.gs',
    '/.well-known/appspecific/com.chrome.devtools.json',
    '/favicon.ico',
    '/apple-touch-icon-precomposed.png',
  ];
  for (const p of passthroughPaths) {
    const evalSales = evaluateAdminHostRequest({
      hostname: 'geosales.my.id',
      pathname: p,
    });
    assert.equal(evalSales.rewrittenUrl, undefined, `Path ${p} should pass through untouched on sales host`);
    assert.equal(evalSales.redirectUrl, undefined, `Path ${p} should not redirect on sales host`);

    const evalAdmin = evaluateAdminHostRequest({
      hostname: 'admin.geosales.my.id',
      pathname: p,
    });
    assert.equal(evalAdmin.rewrittenUrl, undefined, `Path ${p} should pass through untouched on admin host`);
  }
});

test('authenticateWithCloudflareWorker preserves tenant mitra and folder metadata', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ok: true,
        token: 'worker-jwt-xyz',
        kedaluwarsa_pada: '2027-01-01T00:00:00.000Z',
        pengguna: {
          id: 'usr-worker-1',
          mitra_id: 'mitra-worker-1',
          nama_mitra: 'PT Mitra Worker',
          kode_mitra: 'MWK',
          folder_id_management: 'mgmt-folder-id',
          folder_id_sales: 'sales-folder-id',
          email: 'worker@geosales.my.id',
          username: 'worker@admin',
          nama_lengkap: 'Worker User',
          peran: 'admin_mitra',
          aktif: 1,
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )) as typeof fetch;

  try {
    const result = await authenticateWithCloudflareWorker(
      'worker@geosales.my.id',
      'SecretPassword123',
      2000,
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.user.mitra_id, 'mitra-worker-1');
      assert.equal(result.user.nama_mitra, 'PT Mitra Worker');
      assert.equal(result.user.kode_mitra, 'MWK');
      assert.equal(result.user.folder_id_management, 'mgmt-folder-id');
      assert.equal(result.user.folder_id_sales, 'sales-folder-id');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchWithTimeout aborts slow upstreams cleanly with TimeoutError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener(
        'abort',
        () => {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        },
        { once: true },
      );
    })) as typeof fetch;

  try {
    await assert.rejects(
      () => fetchWithTimeout('https://slow.example/api/test', {}, 35),
      (err: unknown) => isAbortOrTimeoutError(err) && err instanceof Error && err.name === 'TimeoutError',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('formatRouteErrorDisplay presents clean Indonesian offline error state without raw HTML leakage', () => {
  assert.equal(isOfflineError(new Error('Failed to fetch')), true);
  assert.equal(isOfflineError('Perangkat sedang offline.'), true);

  const formatted = formatRouteErrorDisplay({
    isRouteError: false,
    errorMessage: 'TypeError: Failed to fetch',
    pathname: '/layanan',
    hostname: 'official.geosales.my.id',
  });

  assert.equal(formatted.title, 'Perangkat Sedang Offline');
  assert.equal(formatted.statusLabel, 'OFFLINE');
  assert.equal(formatted.isGatewayError, true);
  assert.doesNotMatch(formatted.detail, /<html|nginx/i);
});

test('Vercel SSR runtime dependencies are statically referenced in api/index.ts and server.ts is CJS/error-safe', () => {
  const apiEntry = fs.readFileSync(path.join(ROOT_DIR, 'api/index.ts'), 'utf8');
  for (const requiredPkg of [
    "'react'",
    "'react/jsx-runtime'",
    "'react-dom'",
    "'react-dom/server'",
    "'react-router'",
    "'@react-router/node'",
    "'@react-router/express'",
  ]) {
    assert.ok(
      apiEntry.includes(requiredPkg),
      `api/index.ts must statically import ${requiredPkg} for @vercel/nft`,
    );
  }
  assert.match(apiEntry, /__gmgVercelSsrRuntime/);

  const viteCfg = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
  assert.match(viteCfg, /ssr:\s*\{[\s\S]*noExternal:/);

  const serverSrc = fs.readFileSync(path.join(ROOT_DIR, 'server.ts'), 'utf8');
  assert.match(serverSrc, /typeof import\.meta\?\.url === 'string'/);
  assert.match(serverSrc, /prodBuildPromise\s*=\s*null/);
  assert.match(serverSrc, /INTERNAL_SERVER_ERROR/);

  const serverBundlePath = path.join(ROOT_DIR, 'build/server/index.js');
  if (fs.existsSync(serverBundlePath)) {
    const bundleHead = fs.readFileSync(serverBundlePath, 'utf8').slice(0, 6000);
    const topImports = [...bundleHead.matchAll(/from\s+["']([^"']+)["']/g)].map(
      (m) => m[1] ?? '',
    );
    const allowedPrefixes = [
      'node:',
      './',
      '../',
      'react',
      'react-dom',
      'react-router',
      '@react-router/',
    ];
    for (const spec of topImports) {
      assert.ok(
        allowedPrefixes.some((prefix) => spec === prefix || spec.startsWith(prefix)),
        `build/server/index.js should bundle third-party SSR packages instead of leaving untraced external import "${spec}"`,
      );
    }
  }
});

