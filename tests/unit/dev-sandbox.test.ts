import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isDevSandboxEnvEnabled,
  isDevSandboxRuntimeAllowed,
  isSafeSandboxRasterDataUrl,
  isTempDevSandboxIdentifier,
  isTempDevSandboxUser,
} from '../../src/lib/dev-sandbox/sandbox-config';
import { sanitizeSafeImageUrl } from '../../src/services/local-portal-db';

test('isTempDevSandboxUser strictly matches only the 3 temporary dev accounts', () => {
  assert.equal(isTempDevSandboxUser({ id: 'usr-temp-dev-sales' }), true);
  assert.equal(isTempDevSandboxUser({ id: 'usr-temp-dev-admin' }), true);
  assert.equal(isTempDevSandboxUser({ id: 'usr-temp-dev-developer' }), true);

  assert.equal(isTempDevSandboxUser({ id: 'usr-admin-gmg' }), false);
  assert.equal(isTempDevSandboxUser({ id: 'usr-sales-1', email: 'sales@geosales.my.id' }), false);
  assert.equal(isTempDevSandboxUser(null), false);
  assert.equal(isTempDevSandboxUser(undefined), false);
});

test('isSafeSandboxRasterDataUrl permits only raster base64 images and rejects SVG/HTML/JS', () => {
  assert.equal(isSafeSandboxRasterDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeSandboxRasterDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
  assert.equal(isSafeSandboxRasterDataUrl('data:image/webp;base64,UklGRh4='), true);
  assert.equal(isSafeSandboxRasterDataUrl('data:image/gif;base64,R0lGODlh'), true);

  assert.equal(isSafeSandboxRasterDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeSandboxRasterDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeSandboxRasterDataUrl('javascript:alert(1)'), false);
  assert.equal(isSafeSandboxRasterDataUrl('https://example.com/a.png'), false);
});

test('sanitizeSafeImageUrl continues blocking data URLs when dev sandbox is inactive (Node/prod)', () => {
  assert.equal(sanitizeSafeImageUrl('data:image/png;base64,iVBORw0KGgo='), '');
  assert.equal(sanitizeSafeImageUrl('https://ik.imagekit.io/gmg/nota.png'), 'https://ik.imagekit.io/gmg/nota.png');
  assert.equal(sanitizeSafeImageUrl('javascript:alert(1)'), '');
});

test('enriched sample JSON files exist, contain realistic rows, and have matching SQL seed files', () => {
  const specs = [
    { json: 'keuangan-invoice.json', sql: 'seed-keuangan-invoice.sql', key: 'keuangan_invoice', minRows: 2 },
    { json: 'sales-kunjungan.json', sql: 'seed-sales-kunjungan.sql', key: 'sales_kunjungan', minRows: 3 },
    { json: 'sales-presensi.json', sql: 'seed-sales-presensi.sql', key: 'sales_presensi', minRows: 2 },
  ];

  for (const spec of specs) {
    const jsonPath = path.resolve('public/code/test', spec.json);
    const sqlPath = path.resolve('public/code/cloudflare', spec.sql);
    const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as Record<string, unknown>;
    const rows = parsed[spec.key];
    assert.ok(Array.isArray(rows) && rows.length >= spec.minRows, `${spec.json} must contain >= ${spec.minRows} rows`);
    for (const row of rows as Array<Record<string, unknown>>) {
      assert.equal(row.mitra_id, 'mitra-gmg', `${spec.json} rows must carry mitra_id = 'mitra-gmg'`);
    }
    const sql = fs.readFileSync(sqlPath, 'utf8');
    for (const row of rows as Array<Record<string, unknown>>) {
      assert.ok(sql.includes(String(row.id)), `${spec.sql} must include row id ${String(row.id)}`);
    }
  }
});

test('isDevSandboxEnvEnabled and isDevSandboxRuntimeAllowed stay off in production by default and allow opt-in via ENABLE_DEV_SANDBOX=true or Vercel preview', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevFlag = process.env.ENABLE_DEV_SANDBOX;
  const prevVercelEnv = process.env.VERCEL_ENV;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.ENABLE_DEV_SANDBOX;
    delete process.env.VERCEL_ENV;
    assert.equal(isDevSandboxEnvEnabled(), false);
    assert.equal(isDevSandboxRuntimeAllowed(), false);

    process.env.VERCEL_ENV = 'production';
    assert.equal(isDevSandboxEnvEnabled(), false);
    assert.equal(isDevSandboxRuntimeAllowed(), false);

    process.env.VERCEL_ENV = 'preview';
    assert.equal(isDevSandboxEnvEnabled(), true);
    assert.equal(isDevSandboxRuntimeAllowed(), true);

    process.env.ENABLE_DEV_SANDBOX = 'false';
    assert.equal(isDevSandboxEnvEnabled(), false);
    assert.equal(isDevSandboxRuntimeAllowed(), false);

    process.env.VERCEL_ENV = 'production';
    process.env.ENABLE_DEV_SANDBOX = 'true';
    assert.equal(isDevSandboxEnvEnabled(), true);
    assert.equal(isDevSandboxRuntimeAllowed(), true);

    process.env.NODE_ENV = 'development';
    delete process.env.ENABLE_DEV_SANDBOX;
    delete process.env.VERCEL_ENV;
    assert.equal(isDevSandboxEnvEnabled(), true);
    assert.equal(isDevSandboxRuntimeAllowed(), true);
  } finally {
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
    if (prevFlag === undefined) {
      delete process.env.ENABLE_DEV_SANDBOX;
    } else {
      process.env.ENABLE_DEV_SANDBOX = prevFlag;
    }
    if (prevVercelEnv === undefined) {
      delete process.env.VERCEL_ENV;
    } else {
      process.env.VERCEL_ENV = prevVercelEnv;
    }
  }
});

test('isTempDevSandboxIdentifier matches only the three temporary dev sandbox emails', () => {
  assert.equal(isTempDevSandboxIdentifier('sales@geosales.my.id'), true);
  assert.equal(isTempDevSandboxIdentifier(' ADMIN@GEOSALES.MY.ID '), true);
  assert.equal(isTempDevSandboxIdentifier('dev@geosales.my.id'), true);
  assert.equal(isTempDevSandboxIdentifier('pt.gmg.id@gmail.com'), false);
  assert.equal(isTempDevSandboxIdentifier(''), false);
  assert.equal(isTempDevSandboxIdentifier(null), false);
});

