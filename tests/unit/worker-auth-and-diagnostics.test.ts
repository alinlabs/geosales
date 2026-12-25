import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildForwardedWorkerAuthHeaders,
} from '../../src/lib/cloudflare/worker-client';
import {
  classifyTokenFormat,
  diagnoseRequestAuthHeaders,
  redactSensitiveData,
} from '../../src/lib/utilitas/dev-logger';
import {
  normalizeUploadMimeType,
  resolveSafeGDriveUploadMime,
  resolveSafeImageUploadMime,
} from '../../src/lib/utilitas/upload-mime';
import {
  buildRefreshedSessionCredentials,
  createSessionForUser,
  decryptWorkerToken,
  diagnoseAdminSessionFromRequest,
  encryptWorkerToken,
  resetAdminAuthStoreForTest,
  toPublicUser,
  upsertAdminUserFromWorker,
} from '../../src/services/admin-auth';

test('encryptWorkerToken and decryptWorkerToken roundtrip and reject tampering', () => {
  const sampleToken = 'sesi_abc123.deadbeef0123456789.sigpart987654';
  const encrypted = encryptWorkerToken(sampleToken);
  assert.ok(encrypted, 'encrypted token should be produced');
  assert.ok(!encrypted.includes(sampleToken), 'ciphertext must not leak raw token');
  assert.equal(decryptWorkerToken(encrypted), sampleToken);

  const tampered = `${encrypted.slice(0, -2)}AA`;
  assert.equal(decryptWorkerToken(tampered), undefined);
  assert.equal(decryptWorkerToken('not-valid-format'), undefined);
});

test('createSessionForUser embeds encrypted workerToken and preserves it across refresh without leaking in public user', () => {
  resetAdminAuthStoreForTest();
  const user = upsertAdminUserFromWorker({
    id: 'usr_worker_1',
    email: 'admin@gmg.test',
    nama: 'Admin GMG',
    role: 'super_admin',
    aktif: true,
    passwordForLocalCache: 'StrongPass123!',
  });

  const workerToken = 'sesi_111111.2222222222222222.3333333333';
  const loginReq = new Request('https://pt-gmg.vercel.app/api/admin/login', {
    method: 'POST',
  });
  const created = createSessionForUser(user, loginReq, { workerToken });

  assert.equal(created.session.workerToken, workerToken);
  assert.ok(
    !created.clientToken.includes(workerToken),
    'signed client token must never contain plaintext worker token',
  );
  assert.equal('workerToken' in toPublicUser(user), false);

  const verifyReq = new Request('https://pt-gmg.vercel.app/api/admin/session', {
    headers: { 'x-gmg-admin-token': created.clientToken },
  });
  const diag = diagnoseAdminSessionFromRequest(verifyReq);
  assert.equal(diag.reason, 'ok');
  assert.equal(diag.hasWorkerToken, true);
  assert.equal(diag.session?.workerToken, workerToken);

  const refreshed = buildRefreshedSessionCredentials(diag.session!, verifyReq);
  const refreshedReq = new Request('https://pt-gmg.vercel.app/api/admin/session', {
    headers: { 'x-gmg-admin-token': refreshed.clientToken },
  });
  const refreshedDiag = diagnoseAdminSessionFromRequest(refreshedReq);
  assert.equal(refreshedDiag.reason, 'ok');
  assert.equal(refreshedDiag.hasWorkerToken, true);
  assert.equal(refreshedDiag.session?.workerToken, workerToken);
});

test('diagnoseAdminSessionFromRequest reports safe reason codes without leaking raw tokens', () => {
  resetAdminAuthStoreForTest();
  const emptyReq = new Request('https://pt-gmg.vercel.app/api/admin/session');
  const emptyDiag = diagnoseAdminSessionFromRequest(emptyReq);
  assert.equal(emptyDiag.session, null);
  assert.equal(emptyDiag.reason, 'missing_credentials');

  const badReq = new Request('https://pt-gmg.vercel.app/api/admin/session', {
    headers: { cookie: 'gmg_admin_session=v2.invalid.signature' },
  });
  const badDiag = diagnoseAdminSessionFromRequest(badReq);
  assert.equal(badDiag.session, null);
  assert.equal(badDiag.reason, 'invalid_signature');

  const headerInfo = diagnoseRequestAuthHeaders(badReq);
  assert.equal(headerInfo.hasSessionCookie, true);
  assert.equal(headerInfo.cookieTokenFormat, 'v2');
  assert.equal(
    JSON.stringify(headerInfo).includes('invalid.signature'),
    false,
    'header diagnostics must never expose raw cookie tokens',
  );
});

test('buildForwardedWorkerAuthHeaders prioritizes explicit D1 worker token override', () => {
  const req = new Request('https://pt-gmg.vercel.app/api/admin/gdrive-apps-script', {
    headers: {
      cookie: 'gmg_admin_session=v2.localtoken.sig',
      'x-gmg-admin-token': 'v2.localtoken.sig',
    },
  });
  const workerToken = 'sesi_d1.tokenpayload.sigxyz';
  const headers = buildForwardedWorkerAuthHeaders(
    req,
    { 'Content-Type': 'application/json' },
    workerToken,
  );
  assert.equal(headers.get('Authorization'), `Bearer ${workerToken}`);
  assert.equal(headers.get('X-GMG-Admin-Token'), workerToken);
  assert.equal(headers.get('Content-Type'), 'application/json');
});

test('upload MIME helpers infer missing/generic MIME types cleanly from extension', () => {
  assert.equal(
    normalizeUploadMimeType('application/octet-stream', 'laporan.pdf'),
    'application/pdf',
  );
  assert.equal(
    normalizeUploadMimeType('', 'data.xlsx'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  assert.equal(
    normalizeUploadMimeType('application/vnd.ms-excel', 'rekap.csv'),
    'text/csv',
  );
  assert.equal(normalizeUploadMimeType('image/jpg', 'bukti.jpg'), 'image/jpeg');

  assert.equal(resolveSafeGDriveUploadMime('', 'kontrak.docx').allowed, true);
  assert.equal(resolveSafeGDriveUploadMime('application/x-msdownload', 'evil.exe').allowed, false);

  assert.equal(resolveSafeImageUploadMime('', 'nota.webp').allowed, true);
  assert.equal(resolveSafeImageUploadMime('application/pdf', 'nota.pdf').allowed, false);
});

test('redactSensitiveData strips secrets, passwords, tokens, cookies, and base64 payloads', () => {
  const redacted = redactSensitiveData({
    email: 'admin@gmg.test',
    password: 'SuperSecretPassword!',
    workerToken: 'sesi_123.456.789',
    cookie: 'gmg_admin_session=v2.abc.def',
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9',
    contentBase64: 'SGVsbG8gd29ybGQ=',
    nested: {
      privateKey: 'private_abc',
      note: 'Bearer secret1234567890',
      fileName: 'laporan.pdf',
    },
  }) as Record<string, unknown>;

  assert.equal(redacted.email, 'admin@gmg.test');
  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.workerToken, '[REDACTED]');
  assert.equal(redacted.cookie, '[REDACTED]');
  assert.equal(redacted.authorization, '[REDACTED]');
  assert.equal(redacted.contentBase64, '[REDACTED]');
  const nested = redacted.nested as Record<string, unknown>;
  assert.equal(nested.privateKey, '[REDACTED]');
  assert.equal(nested.note, 'Bearer [REDACTED]');
  assert.equal(nested.fileName, 'laporan.pdf');

  assert.equal(classifyTokenFormat('sesi_abc.def.ghi'), 'worker3part');
  assert.equal(classifyTokenFormat('v2.abc.def'), 'v2');
  assert.equal(classifyTokenFormat(''), 'none');
});
