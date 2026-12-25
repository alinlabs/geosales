import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  buildAuditLogCsv,
  buildRolePermissionMatrix,
  canMutateTargetUser,
  classifyAuditLogEntry,
  formatAuditActionMeta,
  formatAuditResourceLabel,
  mergeAdminUsers,
  mergeAuditLogs,
  normalizeWorkerAuditLogRow,
  normalizeWorkerUserRow,
  sanitizeAuditDetailRecord,
} from '../../src/lib/keamanan/audit-and-role-helpers';
import {
  bootstrapFirstSuperAdmin,
  createAdminUserBySuperAdmin,
  createSessionForUser,
  deleteAdminUserBySuperAdmin,
  resetAdminAuthStoreForTest,
  updateAdminUserDetails,
  updateAdminUserRoleOrStatus,
  verifyAdminSessionFromRequest,
  verifyPasswordHash,
} from '../../src/services/admin-auth';
import { clearAuditLogsForTest, listAuditLogs } from '../../src/services/audit-log';

test('normalizeWorkerAuditLogRow dan sanitizeAuditDetailRecord menyaring rahasia dan menangani JSON rusak', () => {
  const row = normalizeWorkerAuditLogRow({
    id: 'aud_d1_1',
    id_pelaku: 'usr_1',
    email_pelaku: 'ADMIN@PT-GMG.COM',
    peran_pelaku: 'super_admin',
    aksi: 'ubah',
    jenis_sumber_daya: 'pengguna',
    id_sumber_daya: 'usr_2',
    detail_json: JSON.stringify({
      peran: 'editor',
      kata_sandi: 'RAHASIA',
      passwordHash: 'HASH',
      token: 'TOK',
      modul: ['keuangan', 'catatan'],
    }),
    dibuat_pada: '2026-12-19T10:00:00.000Z',
  });

  assert.ok(row);
  assert.equal(row.actorEmail, 'admin@pt-gmg.com');
  assert.equal(row.actorRole, 'super_admin');
  assert.equal(row.detail.peran, 'editor');
  assert.equal(row.detail.modul, 'keuangan, catatan');
  assert.equal('kata_sandi' in row.detail, false);
  assert.equal('passwordHash' in row.detail, false);
  assert.equal('token' in row.detail, false);

  const malformed = normalizeWorkerAuditLogRow({
    id: 'aud_d1_2',
    aksi: 'masuk',
    detail_json: '{broken json',
    dibuat_pada: '2026-12-19T11:00:00.000Z',
  });
  assert.ok(malformed);
  assert.equal(malformed.detail.ringkasan, '{broken json');

  assert.equal(normalizeWorkerAuditLogRow({ id: '', aksi: 'masuk' }), null);
  assert.equal(sanitizeAuditDetailRecord({ secretKey: 'abc', ok: true }).ok, true);
  assert.equal('secretKey' in sanitizeAuditDetailRecord({ secretKey: 'abc' }), false);
});

test('mergeAuditLogs menduplikasi berdasarkan id dan mengurutkan dari terbaru', () => {
  const merged = mergeAuditLogs(
    [
      {
        id: 'a1',
        actorUserId: null,
        actorEmail: 'a@gmg.id',
        actorRole: 'admin',
        action: 'LOGIN_BERHASIL',
        resourceType: 'sesi_admin',
        resourceId: null,
        detail: {},
        createdAtIso: '2026-12-19T08:00:00.000Z',
        source: 'worker_d1',
      },
      {
        id: 'a2',
        actorUserId: null,
        actorEmail: 'b@gmg.id',
        actorRole: 'super_admin',
        action: 'UBAH_PERAN_PENGGUNA',
        resourceType: 'pengguna_admin',
        resourceId: 'u2',
        detail: { role: 'editor' },
        createdAtIso: '2026-12-19T12:00:00.000Z',
        source: 'worker_d1',
      },
    ],
    [
      {
        id: 'a1',
        actorUserId: null,
        actorEmail: 'lokal-dupe@gmg.id',
        actorRole: 'admin',
        action: 'LOGIN_BERHASIL',
        resourceType: 'sesi_admin',
        resourceId: null,
        detail: {},
        createdAtIso: '2026-12-19T08:00:00.000Z',
        source: 'lokal',
      },
      {
        id: 'a3',
        actorUserId: null,
        actorEmail: 'c@gmg.id',
        actorRole: 'editor',
        action: 'tambah',
        resourceType: 'catatan',
        resourceId: 'c1',
        detail: {},
        createdAtIso: '2026-12-19T10:00:00.000Z',
        source: 'lokal',
      },
    ],
    10,
  );

  assert.deepEqual(
    merged.map((i) => i.id),
    ['a2', 'a3', 'a1'],
  );
  assert.equal(merged.find((i) => i.id === 'a1')?.actorEmail, 'a@gmg.id');
});

test('klasifikasi, label aksi, resource, dan ekspor CSV aman dari formula injection', () => {
  assert.equal(
    classifyAuditLogEntry({ action: 'LOGIN_BERHASIL', resourceType: 'sesi_admin' }),
    'auth',
  );
  assert.equal(
    classifyAuditLogEntry({ action: 'UBAH_PERAN_PENGGUNA', resourceType: 'pengguna_admin' }),
    'akses',
  );
  assert.equal(
    classifyAuditLogEntry({ action: 'sinkron_batch', resourceType: 'd1_sync' }),
    'sistem',
  );
  assert.equal(
    classifyAuditLogEntry({ action: 'tambah', resourceType: 'keuangan' }),
    'data',
  );
  assert.equal(formatAuditActionMeta({ action: 'LOGIN_GAGAL', resourceType: 'sesi_admin' }).tone, 'danger');
  assert.equal(formatAuditResourceLabel('dokumen_gdrive'), 'Dokumen G-Drive');

  const csv = buildAuditLogCsv([
    {
      id: 'aud_1',
      actorUserId: 'u1',
      actorEmail: '=HYPERLINK("http://evil")',
      actorRole: 'admin',
      action: 'ubah',
      resourceType: 'keuangan',
      resourceId: 'k,1',
      detail: { note: 'baris "uji"' },
      createdAtIso: '2026-12-19T10:00:00.000Z',
      source: 'worker_d1',
    },
  ]);

  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'));
  assert.ok(csv.includes('"k,1"'));
});

test('normalizeWorkerUserRow, mergeAdminUsers, dan buildRolePermissionMatrix bekerja akurat', () => {
  const remote = normalizeWorkerUserRow({
    id: 'usr_d1_1',
    email: 'Direktur@PT-GMG.com',
    nama_lengkap: 'Direktur GMG',
    peran: 'super_admin',
    aktif: 1,
    dibuat_pada: '2026-12-01T08:00:00.000Z',
  });
  assert.ok(remote);
  assert.equal(remote.email, 'direktur@pt-gmg.com');
  assert.equal(remote.aktif, true);

  const merged = mergeAdminUsers(
    [remote],
    [
      {
        id: 'usr_local_dupe',
        email: 'direktur@pt-gmg.com',
        nama: 'Versi Lama',
        role: 'super_admin',
        aktif: true,
        createdAtIso: '2026-12-01T08:00:00.000Z',
        source: 'lokal',
      },
      {
        id: 'usr_local_ed',
        email: 'editor@pt-gmg.com',
        nama: 'Editor Tim',
        role: 'editor',
        aktif: true,
        createdAtIso: '2026-12-02T08:00:00.000Z',
        source: 'lokal',
      },
    ],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.nama, 'Direktur GMG');
  assert.equal(merged[0]?.source, 'worker_d1');
  assert.equal(merged[1]?.role, 'editor');

  const matrix = buildRolePermissionMatrix();
  const usersRow = matrix
    .flatMap((g) => g.rows)
    .find((r) => r.action === 'users:manage');
  assert.ok(usersRow);
  assert.deepEqual(usersRow.permissions, {
    sales: false,
    viewer: false,
    editor: false,
    admin: false,
    super_admin: true,
    developer: true,
  });

  const auditRow = matrix
    .flatMap((g) => g.rows)
    .find((r) => r.action === 'audit:read');
  assert.ok(auditRow);
  assert.deepEqual(auditRow.permissions, {
    sales: false,
    viewer: false,
    editor: false,
    admin: true,
    super_admin: true,
    developer: true,
  });
});

test('guard pengguna melindungi akun sendiri & super_admin aktif terakhir, edit profil/sandi & hapus akun mencabut sesi dan tercatat di audit log', async () => {
  resetAdminAuthStoreForTest();
  clearAuditLogsForTest();

  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Super Pertama',
    email: 'root@pt-gmg.com',
    password: 'PasswordSuper#2026',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const actor = {
    id: boot.user.id,
    email: boot.user.email,
    nama: boot.user.nama,
    role: 'super_admin' as const,
    aktif: true,
    createdAtIso: boot.user.createdAtIso,
  };

  // Last active super_admin cannot be demoted, deactivated, or deleted
  assert.equal(
    canMutateTargetUser({
      actor,
      target: actor,
      allUsers: [actor],
      action: 'update',
      nextRole: 'admin',
    }).allowed,
    false,
  );
  assert.equal(
    updateAdminUserRoleOrStatus({
      actor,
      targetUserId: actor.id,
      role: 'admin',
    }).ok,
    false,
  );
  assert.equal(
    deleteAdminUserBySuperAdmin({ actor, targetUserId: actor.id }).ok,
    false,
  );

  // Create editor, edit name + role + password, then delete and verify session revoked
  const created = createAdminUserBySuperAdmin({
    actor,
    nama: 'Staf Editor',
    email: 'staf@pt-gmg.com',
    password: 'PasswordAwal#2026',
    role: 'editor',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const updated = updateAdminUserDetails({
    actor,
    targetUserId: created.user.id,
    nama: 'Staf Admin Senior',
    role: 'admin',
    newPassword: 'PasswordBaru!2027',
  });
  assert.equal(updated.ok, true);
  if (updated.ok) {
    assert.equal(updated.user.nama, 'Staf Admin Senior');
    assert.equal(updated.user.role, 'admin');
  }

  // Create session for updated user then delete user -> session must be invalidated
  const createdSession = createSessionForUser(
    {
      ...created.user,
      passwordHash: 'unused',
      updatedAtIso: new Date().toISOString(),
    },
    new Request('http://localhost:3000/'),
  );
  const cookiePair = createdSession.signedCookieHeader.split(';')[0] ?? '';
  const checkReq = new Request('http://localhost:3000/admin', {
    headers: { cookie: cookiePair },
  });
  assert.equal(verifyAdminSessionFromRequest(checkReq)?.user.email, 'staf@pt-gmg.com');

  const deleted = deleteAdminUserBySuperAdmin({
    actor,
    targetUserId: created.user.id,
  });
  assert.equal(deleted.ok, true);
  assert.equal(verifyAdminSessionFromRequest(checkReq), null);

  const actions = listAuditLogs(10).map((l) => l.action);
  assert.ok(actions.includes('HAPUS_PENGGUNA_ADMIN'));
  assert.ok(actions.includes('UBAH_PROFIL_PENGGUNA'));
  assert.ok(actions.includes('TAMBAH_PENGGUNA_ADMIN'));
  assert.equal(verifyPasswordHash('PasswordBaru!2027', boot.user.passwordHash), false);
});

test('Audit Log dan Pengguna & Peran tidak diblokir placeholder pengembangan di AdminLayout', () => {
  const layoutSrc = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');
  assert.match(layoutSrc, /normalizedAdminPath !== '\/admin\/audit-log'/);
  assert.match(layoutSrc, /normalizedAdminPath !== '\/admin\/pengguna'/);
  assert.match(layoutSrc, /!normalizedAdminPath\.startsWith\('\/admin\/pengguna\/'\)/);

  const auditSrc = fs.readFileSync('src/pages/admin/audit-log/route.tsx', 'utf8');
  const penggunaSrc = fs.readFileSync('src/pages/admin/pengguna/route.tsx', 'utf8');
  const tambahSrc = fs.readFileSync('src/pages/admin/pengguna/tambah/route.tsx', 'utf8');

  for (const [name, src] of [
    ['audit-log', auditSrc],
    ['pengguna', penggunaSrc],
    ['pengguna/tambah', tambahSrc],
  ] as const) {
    assert.doesNotMatch(src, /style=\{\{/, `${name} tidak boleh memakai inline style`);
    assert.doesNotMatch(src, />\s*Batal\s*</, `${name} tidak boleh memakai tombol Batal di modal`);
  }

  assert.match(auditSrc, /fetchLiveAuditLogsForAdmin/);
  assert.match(penggunaSrc, /fetchAdminUsersDirectory/);
  assert.match(penggunaSrc, /buildRolePermissionMatrix/);
  assert.match(tambahSrc, /createAdminUserWithWorkerSync/);
});

test('Daftar Produk dan Dokumen berada di Ruang Internal tepat di bawah Database dan aktif', () => {
  const layoutSrc = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');

  const navMatch = layoutSrc.match(/const ADMIN_NAV_ITEMS[\s\S]*?\];/);
  assert.ok(navMatch, 'ADMIN_NAV_ITEMS harus ditemukan');
  const navBlock = navMatch[0];

  const dbIdx = navBlock.indexOf("href: '/admin/database'");
  const produkIdx = navBlock.indexOf("href: '/admin/produk'");
  const penawaranIdx = navBlock.indexOf("href: '/admin/penawaran'");
  const salesTeamIdx = navBlock.indexOf("href: '/admin/sales'");

  assert.ok(dbIdx >= 0, 'Database harus ada di ADMIN_NAV_ITEMS');
  assert.ok(produkIdx > dbIdx, 'Daftar Produk harus berada tepat setelah Database');
  assert.ok(penawaranIdx > produkIdx, 'Dokumen harus berada setelah Daftar Produk');
  assert.ok(
    salesTeamIdx > penawaranIdx,
    'Dokumen harus muncul sebelum grup Sales Team',
  );
  assert.equal(navBlock.includes('/admin/legalitas'), false, 'Legalitas harus dipindahkan ke Developer');

  const penawaranSnippet = navBlock.slice(Math.max(0, penawaranIdx - 80), penawaranIdx + 140);
  assert.match(penawaranSnippet, /group:\s*'Ruang Internal'/);

  const prefixesMatch = layoutSrc.match(/const RUANG_INTERNAL_PREFIXES[\s\S]*?\] as const;/);
  assert.ok(prefixesMatch, 'RUANG_INTERNAL_PREFIXES harus ditemukan');
  assert.match(prefixesMatch[0], /'\/admin\/produk'/);
  assert.match(prefixesMatch[0], /'\/admin\/penawaran'/);
});

test('Sidebar mempertahankan posisi scroll saat navigasi diklik pada desktop dan mobile', () => {
  const sidebarSrc = fs.readFileSync('src/components/layout/sidebar.tsx', 'utf8');

  assert.match(sidebarSrc, /const sidebarScrollPositions = new Map<string, number>\(\);/);
  assert.match(sidebarSrc, /useLayoutEffect\(/);
  assert.match(sidebarSrc, /desktopNavRef\s*=\s*useRef<HTMLElement>\(null\)/);
  assert.match(sidebarSrc, /mobileNavRef\s*=\s*useRef<HTMLElement>\(null\)/);
  assert.match(sidebarSrc, /\[overflow-anchor:none\]/);
  assert.match(sidebarSrc, /onScroll=\{\(event\)\s*=>\s*\{[\s\S]*?sidebarScrollPositions\.set\(scrollKey,\s*event\.currentTarget\.scrollTop\);/);
  assert.match(sidebarSrc, /onClick=\{\(\)\s*=>\s*\{[\s\S]*?sidebarScrollPositions\.set\(scrollKey,\s*navRef\.current\.scrollTop\);/);
  assert.match(sidebarSrc, /data-testid=\{isMobile \? 'sidebar-nav-mobile' : 'sidebar-nav-desktop'\}/);
});

