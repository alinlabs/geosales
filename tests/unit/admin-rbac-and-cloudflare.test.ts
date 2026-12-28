import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertParameterizedSql,
  CloudflareD1HttpClient,
  D1_STATEMENTS,
} from '@/lib/cloudflare/d1';
import {
  buildR2PresignedGetUrl,
  canRoleAccessR2Scope,
  detectBinaryMimeFromSignature,
  generateRandomR2ObjectKey,
  validateR2UploadCandidate,
} from '@/lib/cloudflare/r2';
import { evaluateAdminHostRequest } from '@/lib/keamanan/admin-host';
import {
  ADMIN_SESSION_TOKEN_HEADER,
  assertAdminPermission,
  authenticateAdminCredentials,
  bootstrapFirstSuperAdmin,
  buildSessionSetCookieHeader,
  createAdminUserBySuperAdmin,
  createSessionForUser,
  isHttpsRequest,
  needsBootstrapAdmin,
  resetAdminAuthStoreForTest,
  revokeAdminSession,
  updateAdminUserRoleOrStatus,
  verifyAdminSessionFromRequest,
  type VerifiedAdminSession,
} from '@/services/admin-auth';
import {
  clearAuditLogsForTest,
  listAuditLogs,
  recordAuditLog,
} from '@/services/audit-log';
import {
  listMediaForAdmin,
  readBeritaFromCmsStore,
  resetCmsStoreForTest,
  resolveMediaAccessForAdmin,
  uploadMediaFromAdmin,
  upsertBeritaFromAdmin,
  upsertPortofolioFromAdmin,
} from '@/services/cms-store';
import { filterBeritaPublik } from '@/services/repository';
import { buildSitemapEntries } from '@/lib/seo/sitemap';
import { loadLayananJson, loadPortofolioJson } from '@/data/loader';

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

function resetAllStores() {
  resetAdminAuthStoreForTest();
  resetCmsStoreForTest();
  clearAuditLogsForTest();
}

test('bootstrap Super Admin pertama terkunci permanen setelah aktivasi & tidak menerima password lemah', async () => {
  resetAllStores();
  assert.equal(needsBootstrapAdmin(), true);

  const weak = await bootstrapFirstSuperAdmin({
    nama: 'Admin Utama',
    email: 'super@pt-gmg.com',
    password: 'pendek',
  });
  assert.equal(weak.ok, false);
  if (!weak.ok) assert.equal(weak.status, 400);

  const first = await bootstrapFirstSuperAdmin({
    nama: 'Direktur Operasional GMG',
    email: 'super@pt-gmg.com',
    password: 'SandiSuperKuat!2026GMG',
  });
  assert.equal(first.ok, true);
  assert.equal(needsBootstrapAdmin(), false);

  const second = await bootstrapFirstSuperAdmin({
    nama: 'Penyerang',
    email: 'attacker@example.com',
    password: 'SandiSuperKuat!2026GMG',
  });
  assert.equal(second.ok, false);
  if (!second.ok) assert.equal(second.status, 409);
});

test('cookie sesi adaptif HttpOnly + SameSite=None;Partitioned di HTTPS iframe & verifikasi pencabutan sesi', async () => {
  resetAllStores();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Super Admin',
    email: 'root@pt-gmg.com',
    password: 'KunciSesiAman!2026',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const httpsReq = new Request('https://admin.pt-gmg.com/api/admin/login', {
    method: 'POST',
    headers: { 'x-forwarded-proto': 'https', 'sec-fetch-dest': 'iframe' },
  });
  const created = createSessionForUser(boot.user, httpsReq);
  assert.match(created.signedCookieHeader, /HttpOnly/);
  assert.match(created.signedCookieHeader, /Secure; SameSite=None; Partitioned/);

  const rawCookiePair = created.signedCookieHeader.split(';')[0] ?? '';
  const authedReq = new Request('https://admin.pt-gmg.com/admin', {
    headers: { cookie: rawCookiePair },
  });
  const verified = verifyAdminSessionFromRequest(authedReq);
  assert.equal(verified?.user.email, 'root@pt-gmg.com');
  assert.equal(verified?.user.role, 'super_admin');

  // Tampered cookie rejected
  const tamperedReq = new Request('https://admin.pt-gmg.com/admin', {
    headers: { cookie: `${rawCookiePair}tamper` },
  });
  assert.equal(verifyAdminSessionFromRequest(tamperedReq), null);

  // Revoke session invalidates subsequent checks
  revokeAdminSession(authedReq);
  assert.equal(verifyAdminSessionFromRequest(authedReq), null);

  // HTTP localhost fallback uses SameSite=Lax without Secure flag so localhost cookies persist
  const httpCookie = buildSessionSetCookieHeader(
    'tok.sig',
    new Request('http://localhost:3000/api/admin/login'),
  );
  assert.match(httpCookie, /HttpOnly; Max-Age=\d+; SameSite=Lax$/);
});

test('sesi v2 bertanda tangan tetap sah saat in-memory store di-reset (restart server) & mendukung header X-GMG-Admin-Token', async () => {
  resetAllStores();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Direktur Persisten',
    email: 'direktur@pt-gmg.com',
    password: 'KunciPersisten!2027',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const cloudRunReq = new Request('http://0.0.0.0:3000/api/admin/login', {
    method: 'POST',
    headers: {
      host: 'ais-dev-demo-123.asia-southeast1.run.app',
    },
  });
  assert.equal(isHttpsRequest(cloudRunReq), true);
  assert.equal(
    isHttpsRequest(new Request('http://localhost:3000/api/admin/login')),
    false,
  );

  const created = createSessionForUser(boot.user, cloudRunReq);
  assert.match(created.signedCookieHeader, /SameSite=None; Partitioned/);
  assert.ok(created.clientToken.startsWith('v2.'));

  const cookiePair = created.signedCookieHeader.split(';')[0] ?? '';

  // Simulasikan restart / worker switch (in-memory store kosong)
  resetAdminAuthStoreForTest();

  // Cookie masih terverifikasi walau in-memory sessionStore kosong
  const afterRestartCookieReq = new Request('https://ais-dev-demo-123.asia-southeast1.run.app/admin/crm', {
    headers: { cookie: cookiePair },
  });
  const verifiedFromCookie = verifyAdminSessionFromRequest(afterRestartCookieReq);
  assert.equal(verifiedFromCookie?.user.email, 'direktur@pt-gmg.com');
  assert.equal(verifiedFromCookie?.user.role, 'super_admin');

  // Header X-GMG-Admin-Token bekerja saat browser memblokir cookie di iframe
  const headerOnlyReq = new Request('https://ais-dev-demo-123.asia-southeast1.run.app/admin/pelanggan.data', {
    headers: { [ADMIN_SESSION_TOKEN_HEADER]: created.clientToken },
  });
  const verifiedFromHeader = verifyAdminSessionFromRequest(headerOnlyReq);
  assert.equal(verifiedFromHeader?.user.email, 'direktur@pt-gmg.com');

  // Revoke melalui header langsung memblokir token & cookie
  revokeAdminSession(headerOnlyReq);
  assert.equal(verifyAdminSessionFromRequest(headerOnlyReq), null);
  assert.equal(verifyAdminSessionFromRequest(afterRestartCookieReq), null);
});

test('matriks otorisasi default-deny: anonymous, tanpa role, viewer, editor, admin, super_admin', async () => {
  resetAllStores();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Root GMG',
    email: 'root@pt-gmg.com',
    password: 'SandiRootPanjang!2026',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;
  const superUser = {
    id: boot.user.id,
    email: boot.user.email,
    nama: boot.user.nama,
    role: boot.user.role,
    aktif: true,
    createdAtIso: boot.user.createdAtIso,
  };

  const expectDenied = (
    res: ReturnType<typeof assertAdminPermission>,
    code: 401 | 403,
  ) => {
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.status, code);
  };

  // Anonymous -> 401
  expectDenied(assertAdminPermission(null, 'dashboard:view'), 401);
  expectDenied(assertAdminPermission(null, 'users:manage'), 401);

  // Authenticated without valid role or inactive -> 403
  const invalidRoleSession = {
    sessionId: 'ses_invalid',
    user: { ...superUser, role: 'unknown_role' as unknown as 'viewer' },
  } satisfies VerifiedAdminSession;
  expectDenied(assertAdminPermission(invalidRoleSession, 'dashboard:view'), 403);

  const inactiveSession = {
    sessionId: 'ses_inactive',
    user: { ...superUser, aktif: false },
  } satisfies VerifiedAdminSession;
  expectDenied(assertAdminPermission(inactiveSession, 'berita:read'), 403);

  // Create editor & admin via super_admin
  const edRes = createAdminUserBySuperAdmin({
    actor: superUser,
    nama: 'Editor GMG',
    email: 'editor@pt-gmg.com',
    password: 'SandiEditor!2026GMG',
    role: 'editor',
  });
  const admRes = createAdminUserBySuperAdmin({
    actor: superUser,
    nama: 'Admin GMG',
    email: 'admin@pt-gmg.com',
    password: 'SandiAdmin!2026GMG',
    role: 'admin',
  });
  assert.equal(edRes.ok && admRes.ok, true);
  if (!edRes.ok || !admRes.ok) return;

  // Editor cannot create users
  const forbiddenCreate = createAdminUserBySuperAdmin({
    actor: edRes.user,
    nama: 'Ilegal',
    email: 'ilegal@pt-gmg.com',
    password: 'SandiPanjang!2026',
    role: 'admin',
  });
  assert.equal(forbiddenCreate.ok, false);
  if (!forbiddenCreate.ok) assert.equal(forbiddenCreate.status, 403);

  // Admin cannot manage users
  const admSess: VerifiedAdminSession = { sessionId: 'ses_adm', user: admRes.user };
  const edSess: VerifiedAdminSession = { sessionId: 'ses_ed', user: edRes.user };
  expectDenied(assertAdminPermission(admSess, 'users:manage'), 403);
  assert.equal(assertAdminPermission(admSess, 'berita:publish').ok, true);
  assert.equal(assertAdminPermission(edSess, 'berita:write_draft').ok, true);
  expectDenied(assertAdminPermission(edSess, 'berita:publish'), 403);
  expectDenied(assertAdminPermission(edSess, 'media:access_private'), 403);
});

test('alur editorial berita & portofolio di CMS store membatasi editor dan menyinkronkan ke daftar publik hanya saat published', async () => {
  resetAllStores();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Root',
    email: 'root@pt-gmg.com',
    password: 'SandiSuper!2026GMG',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const edAuth = createAdminUserBySuperAdmin({
    actor: { ...boot.user, role: 'super_admin' },
    nama: 'Penulis Tim',
    email: 'penulis@pt-gmg.com',
    password: 'SandiEditor!2026GMG',
    role: 'editor',
  });
  assert.equal(edAuth.ok, true);
  if (!edAuth.ok) return;

  const editorSession: VerifiedAdminSession = { sessionId: 's1', user: edAuth.user };
  const superSession: VerifiedAdminSession = {
    sessionId: 's2',
    user: {
      id: boot.user.id,
      email: boot.user.email,
      nama: boot.user.nama,
      role: 'super_admin',
      aktif: true,
      createdAtIso: boot.user.createdAtIso,
    },
  };

  // Editor creates draft
  const draftRes = await upsertBeritaFromAdmin(editorSession, {
    judul: 'Kesiapan Ekosistem ERP B2B 2026',
    ringkasan: 'Ringkasan strategi implementasi ERP dan otomasi penjualan terukur.',
    isi: 'Implementasi arsitektur ERP dan sales pipeline terintegrasi membantu perusahaan distribusi memonitor kinerja lapangan secara akurat dari hulu ke hilir sepanjang siklus operasional kuartalan.',
    kategoriSlug: 'software-ai-automation',
    tags: ['erp', 'otomatisasi'],
    penulis: 'Penulis Tim',
    status: 'draft',
    seoTitle: 'Kesiapan ERP B2B 2026',
    seoDescription: 'Ringkasan implementasi ERP dan otomasi penjualan.',
  });
  assert.equal(draftRes.ok, true);
  if (!draftRes.ok) return;

  // Draft must NOT be visible on public feed or sitemap
  assert.equal(
    filterBeritaPublik(readBeritaFromCmsStore()).some(
      (b) => b.slug === draftRes.artikel.slug,
    ),
    false,
  );

  // Editor blocked when attempting direct publish
  const editorPublish = await upsertBeritaFromAdmin(editorSession, {
    id: draftRes.artikel.id,
    judul: draftRes.artikel.judul,
    slug: draftRes.artikel.slug,
    ringkasan: draftRes.artikel.ringkasan,
    isi: draftRes.artikel.isi,
    kategoriSlug: draftRes.artikel.kategoriSlug,
    tags: draftRes.artikel.tags,
    penulis: draftRes.artikel.penulis,
    status: 'published',
    seoTitle: draftRes.artikel.seoTitle,
    seoDescription: draftRes.artikel.seoDescription,
  });
  assert.equal(editorPublish.ok, false);
  if (!editorPublish.ok) assert.equal(editorPublish.status, 403);

  // Editor submits in_review, then Super Admin approves and publishes
  const reviewRes = await upsertBeritaFromAdmin(editorSession, {
    id: draftRes.artikel.id,
    judul: draftRes.artikel.judul,
    slug: draftRes.artikel.slug,
    ringkasan: draftRes.artikel.ringkasan,
    isi: draftRes.artikel.isi,
    kategoriSlug: draftRes.artikel.kategoriSlug,
    tags: draftRes.artikel.tags,
    penulis: draftRes.artikel.penulis,
    status: 'in_review',
    seoTitle: draftRes.artikel.seoTitle,
    seoDescription: draftRes.artikel.seoDescription,
  });
  assert.equal(reviewRes.ok, true);

  const approvedRes = await upsertBeritaFromAdmin(superSession, {
    id: draftRes.artikel.id,
    judul: draftRes.artikel.judul,
    slug: draftRes.artikel.slug,
    ringkasan: draftRes.artikel.ringkasan,
    isi: draftRes.artikel.isi,
    kategoriSlug: draftRes.artikel.kategoriSlug,
    tags: draftRes.artikel.tags,
    penulis: draftRes.artikel.penulis,
    status: 'approved',
    seoTitle: draftRes.artikel.seoTitle,
    seoDescription: draftRes.artikel.seoDescription,
  });
  assert.equal(approvedRes.ok, true);

  const pubRes = await upsertBeritaFromAdmin(superSession, {
    id: draftRes.artikel.id,
    judul: draftRes.artikel.judul,
    slug: draftRes.artikel.slug,
    ringkasan: draftRes.artikel.ringkasan,
    isi: draftRes.artikel.isi,
    kategoriSlug: draftRes.artikel.kategoriSlug,
    tags: draftRes.artikel.tags,
    penulis: draftRes.artikel.penulis,
    status: 'published',
    seoTitle: draftRes.artikel.seoTitle,
    seoDescription: draftRes.artikel.seoDescription,
  });
  assert.equal(pubRes.ok, true);
  assert.equal(
    filterBeritaPublik(readBeritaFromCmsStore()).some(
      (b) => b.slug === draftRes.artikel.slug,
    ),
    true,
  );

  // Editor cannot set izinPublikasi on portofolio
  const portForbidden = await upsertPortofolioFromAdmin(editorSession, {
    judul: 'Sistem Tracking OEM',
    layananSlug: 'oem-white-label-tkdn',
    kategoriIndustri: 'Manufaktur',
    ringkasanKebutuhan: 'Otomatisasi QA lini produksi OEM.',
    lingkupPekerjaan: 'Pengembangan perangkat lunak kontrol kualitas.',
    hasilTerverifikasi: 'Proses dokumentasi lebih terstruktur.',
    izinPublikasi: true,
    status: 'published',
    seoTitle: 'Sistem Tracking OEM',
    seoDescription: 'Otomatisasi QA OEM.',
  });
  assert.equal(portForbidden.ok, false);
  if (!portForbidden.ok) assert.equal(portForbidden.status, 403);
});

test('Cloudflare D1 parameterized guard & Cloudflare R2 private bucket isolation', async () => {
  resetAllStores();

  // D1 guard must reject mismatched placeholder count
  assert.throws(() =>
    assertParameterizedSql('SELECT * FROM berita WHERE id = ? AND status = ?', [
      'only_one',
    ]),
  );

  // D1 HTTP client binds params cleanly
  let capturedBody = '';
  const mockD1 = new CloudflareD1HttpClient(
    { accountId: 'acc', databaseId: 'db', apiToken: 'tok' },
    async (_url, init) => {
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({ success: true, result: [{ results: [], success: true }] }),
        { status: 200 },
      );
    },
  );
  await mockD1.execute(D1_STATEMENTS.deleteBerita, ['brt_123']);
  assert.deepEqual(JSON.parse(capturedBody), {
    sql: D1_STATEMENTS.deleteBerita,
    params: ['brt_123'],
  });

  // R2 rejects SVG, HTML, and spoofed MIME signatures
  assert.equal(
    validateR2UploadCandidate({
      scope: 'public',
      declaredMime: 'image/svg+xml',
      bytes: new TextEncoder().encode('<svg onload="alert(1)"></svg>'),
    }).ok,
    false,
  );
  assert.equal(
    detectBinaryMimeFromSignature(PDF_BYTES),
    'application/pdf',
  );
  assert.equal(
    validateR2UploadCandidate({
      scope: 'public',
      declaredMime: 'image/jpeg',
      bytes: PDF_BYTES, // spoofed JPEG header with PDF body
    }).ok,
    false,
  );

  const key = generateRandomR2ObjectKey('private', 'pdf');
  assert.match(key, /^dokumen\/\d{4}\/\d{2}\/[0-9a-f-]+\.pdf$/);

  const signed = buildR2PresignedGetUrl({
    config: {
      accountId: 'acc123',
      publicBucket: 'gmg-pub',
      privateBucket: 'gmg-priv',
      accessKeyId: 'AKIAEXAMPLE',
      secretAccessKey: 'SECRETEXAMPLEKEY123456',
      publicBaseUrl: null,
    },
    bucketName: 'gmg-priv',
    objectKey: key,
    expiresInSeconds: 120,
  });
  assert.match(signed, /X-Amz-Algorithm=AWS4-HMAC-SHA256/);
  assert.match(signed, /X-Amz-Signature=[0-9a-f]{64}$/);

  assert.equal(canRoleAccessR2Scope('editor', 'private', 'read'), false);
  assert.equal(canRoleAccessR2Scope('admin', 'private', 'read'), true);

  // Private upload & download isolation check
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Root',
    email: 'root@pt-gmg.com',
    password: 'SandiRoot!2026GMG',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;
  const adminSess: VerifiedAdminSession = {
    sessionId: 'sa1',
    user: {
      id: boot.user.id,
      email: boot.user.email,
      nama: boot.user.nama,
      role: 'super_admin',
      aktif: true,
      createdAtIso: boot.user.createdAtIso,
    },
  };
  const editorCreate = createAdminUserBySuperAdmin({
    actor: adminSess.user,
    nama: 'Editor',
    email: 'ed@pt-gmg.com',
    password: 'SandiEditor!2026GMG',
    role: 'editor',
  });
  assert.equal(editorCreate.ok, true);
  if (!editorCreate.ok) return;
  const editorSess: VerifiedAdminSession = { sessionId: 'ed1', user: editorCreate.user };

  const privUpload = await uploadMediaFromAdmin({
    session: adminSess,
    scope: 'private',
    originalName: '../../rahasia-akta.pdf',
    declaredMime: 'application/pdf',
    altText: 'Akta rahasia',
    bytes: PDF_BYTES,
  });
  assert.equal(privUpload.ok, true);
  if (!privUpload.ok) return;

  const pubUpload = await uploadMediaFromAdmin({
    session: editorSess,
    scope: 'public',
    originalName: 'foto.jpg',
    declaredMime: 'image/jpeg',
    altText: 'Foto acara GMG',
    bytes: JPEG_BYTES,
  });
  assert.equal(pubUpload.ok, true);

  // Editor cannot list or resolve private document
  const listEd = await listMediaForAdmin(editorSess);
  assert.equal(listEd.ok, true);
  if (listEd.ok) {
    assert.equal(
      listEd.items.some((m) => m.id === privUpload.media.id),
      false,
    );
  }
  const resolvedEd = await resolveMediaAccessForAdmin(
    editorSess,
    privUpload.media.id,
  );
  assert.equal(resolvedEd.ok, false);
  if (!resolvedEd.ok) assert.equal(resolvedEd.status, 403);

  // Anonymous cannot resolve private OR proxy media endpoint
  const resolvedAnon = await resolveMediaAccessForAdmin(null, privUpload.media.id);
  assert.equal(resolvedAnon.ok, false);
  if (!resolvedAnon.ok) assert.equal(resolvedAnon.status, 401);

  // Admin can resolve private document
  const resolvedAdm = await resolveMediaAccessForAdmin(
    adminSess,
    privUpload.media.id,
  );
  assert.equal(resolvedAdm.ok, true);
});

test('host-aware admin routing, penonaktifan akun mencabut sesi, audit log bersih dari sandi/token, dan sitemap tetap bersih dari /admin', async () => {
  resetAllStores();
  assert.deepEqual(
    evaluateAdminHostRequest({
      hostname: 'admin.geosales.my.id',
      pathname: '/',
      adminHostname: 'admin.geosales.my.id',
      salesHostname: 'geosales.my.id',
      officialHostname: 'official.geosales.my.id',
      strictHostEnforced: true,
    }),
    {
      hostRole: 'admin',
      isAdminHost: true,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: false,
      isLoginHost: false,
      rewrittenUrl: '/admin',
    },
  );
  assert.deepEqual(
    evaluateAdminHostRequest({
      hostname: 'admin.geosales.my.id',
      pathname: '/berita',
      adminHostname: 'admin.geosales.my.id',
      salesHostname: 'geosales.my.id',
      officialHostname: 'official.geosales.my.id',
      strictHostEnforced: true,
    }),
    {
      hostRole: 'admin',
      isAdminHost: true,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: false,
      isLoginHost: false,
      rewrittenUrl: '/admin/berita',
    },
  );
  assert.deepEqual(
    evaluateAdminHostRequest({
      hostname: 'official.geosales.my.id',
      pathname: '/admin',
      adminHostname: 'admin.geosales.my.id',
      salesHostname: 'geosales.my.id',
      officialHostname: 'official.geosales.my.id',
      strictHostEnforced: true,
    }),
    {
      hostRole: 'official',
      isAdminHost: false,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: true,
      isLoginHost: false,
      blockReasonStatus: 404,
    },
  );

  // Audit log strips sensitive keys
  recordAuditLog({
    action: 'TEST_AUDIT',
    resourceType: 'pengguna_admin',
    detail: {
      password: 'SHOULD_NOT_APPEAR',
      token: 'SECRET_TOKEN',
      roleBaru: 'editor',
    },
  });
  const logs = listAuditLogs(5);
  assert.ok(logs[0]);
  assert.equal('password' in logs[0].detail, false);
  assert.equal('token' in logs[0].detail, false);
  assert.equal(logs[0].detail.roleBaru, 'editor');

  // Deactivating a user revokes active sessions immediately
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Root',
    email: 'root@pt-gmg.com',
    password: 'SandiRoot!2026GMG',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const superUser = {
    id: boot.user.id,
    email: boot.user.email,
    nama: boot.user.nama,
    role: 'super_admin' as const,
    aktif: true,
    createdAtIso: boot.user.createdAtIso,
  };

  const ed = createAdminUserBySuperAdmin({
    actor: superUser,
    nama: 'Editor 2',
    email: 'ed2@pt-gmg.com',
    password: 'SandiEditor2!2026',
    role: 'editor',
  });
  assert.equal(ed.ok, true);
  if (!ed.ok) return;

  const auth = authenticateAdminCredentials({
    email: 'ed2@pt-gmg.com',
    password: 'SandiEditor2!2026',
    clientKey: '127.0.0.1:ed2',
  });
  assert.equal(auth.ok, true);
  if (!auth.ok) return;

  const sessCookie = createSessionForUser(auth.user, new Request('http://localhost:3000/'))
    .signedCookieHeader.split(';')[0] ?? '';
  const checkReq = new Request('http://localhost:3000/admin', {
    headers: { cookie: sessCookie },
  });
  assert.equal(verifyAdminSessionFromRequest(checkReq)?.user.email, 'ed2@pt-gmg.com');

  updateAdminUserRoleOrStatus({
    actor: superUser,
    targetUserId: ed.user.id,
    aktif: false,
  });
  assert.equal(verifyAdminSessionFromRequest(checkReq), null);

  // Sitemap never exposes /admin
  const entries = buildSitemapEntries({
    siteUrl: 'https://pt-gmg.com',
    layanan: loadLayananJson(),
    portofolio: loadPortofolioJson(),
    berita: readBeritaFromCmsStore(),
  });
  assert.equal(
    entries.some((e) => e.loc.includes('/admin')),
    false,
  );
});
