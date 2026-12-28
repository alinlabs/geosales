import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergeAdminUsers,
  normalizeWorkerUserRow,
} from '@/lib/keamanan/audit-and-role-helpers';
import { normalizeAccountGasUrl } from '@/lib/utilitas/google-workspace';
import {
  bootstrapFirstSuperAdmin,
  createAdminUserBySuperAdmin,
  listAdminUsersForSuperAdmin,
  toPublicUser,
  updateAdminUserDetails,
  updateOwnAdminProfile,
  upsertAdminUserFromWorker,
} from '@/services/admin-auth';

const VALID_GAS_URL =
  'https://script.google.com/macros/s/AKfycbxTestEndpoint123456789/exec';
const VALID_GAS_URL_ALT =
  'https://script.googleusercontent.com/macros/echo?user_content_key=abc123&lib=xyz';

test('normalizeAccountGasUrl menerima kosong dan domain Google Apps Script resmi', () => {
  assert.deepEqual(normalizeAccountGasUrl(undefined), { ok: true, gasUrl: '' });
  assert.deepEqual(normalizeAccountGasUrl(null), { ok: true, gasUrl: '' });
  assert.deepEqual(normalizeAccountGasUrl('   '), { ok: true, gasUrl: '' });

  const res1 = normalizeAccountGasUrl(`  ${VALID_GAS_URL}  `);
  assert.equal(res1.ok, true);
  if (res1.ok) {
    assert.equal(res1.gasUrl, VALID_GAS_URL);
  }

  const res2 = normalizeAccountGasUrl(VALID_GAS_URL_ALT);
  assert.equal(res2.ok, true);
  if (res2.ok) {
    assert.equal(res2.gasUrl, VALID_GAS_URL_ALT);
  }
});

test('normalizeAccountGasUrl menolak protokol dan host berbahaya', () => {
  const invalidValues = [
    'http://script.google.com/macros/s/abc/exec',
    'javascript:alert(1)',
    'https://evil.example.com/macros/s/abc/exec',
    'https://script.google.com.evil.com/exec',
    'bukan-url',
    12345,
  ];
  for (const val of invalidValues) {
    const res = normalizeAccountGasUrl(val);
    assert.equal(res.ok, false, `Harusnya ditolak: ${String(val)}`);
  }
});

test('normalizeWorkerUserRow memetakan gas_url valid dan membuang URL tidak sah', () => {
  const validRow = normalizeWorkerUserRow({
    id: 'usr_w1',
    email: 'sales.uji@example.com',
    nama_lengkap: 'Sales Uji',
    peran: 'sales',
    aktif: 1,
    gas_url: VALID_GAS_URL,
  });
  assert.ok(validRow);
  assert.equal(validRow.gasUrl, VALID_GAS_URL);

  const badRow = normalizeWorkerUserRow({
    id: 'usr_w2',
    email: 'sales.bad@example.com',
    nama_lengkap: 'Sales Bad',
    peran: 'sales',
    aktif: 1,
    gas_url: 'https://evil.example.com/hook',
  });
  assert.ok(badRow);
  assert.equal(badRow.gasUrl, undefined);

  const merged = mergeAdminUsers(
    [
      {
        id: 'usr_w3',
        email: 'merge.user@example.com',
        nama: 'Merge Remote',
        role: 'sales',
        aktif: true,
        createdAtIso: '2026-01-01T00:00:00.000Z',
        source: 'worker_d1',
      },
    ],
    [
      {
        id: 'usr_w3',
        email: 'merge.user@example.com',
        nama: 'Merge Local',
        role: 'sales',
        aktif: true,
        gasUrl: VALID_GAS_URL,
        createdAtIso: '2026-01-01T00:00:00.000Z',
        source: 'lokal',
      },
    ],
  );
  assert.equal(merged[0]?.gasUrl, VALID_GAS_URL);
});

test('create, update, preserve, clear, dan self-profile update gasUrl di admin-auth', async () => {
  const existing = listAdminUsersForSuperAdmin();
  let actor = existing.find((u) => u.role === 'super_admin');
  if (!actor) {
    const boot = await bootstrapFirstSuperAdmin({
      nama: 'Super Uji GAS',
      email: 'super.gas@example.com',
      username: 'dir.supergas',
      password: 'PasswordKuat#2026!',
    });
    assert.equal(boot.ok, true);
    if (!boot.ok) return;
    actor = toPublicUser(boot.user);
  }

  // Tolak gasUrl invalid saat create
  const badCreate = createAdminUserBySuperAdmin({
    actor,
    nama: 'Akun Invalid',
    email: `bad.gas.${Date.now()}@example.com`,
    username: `sales.badgas${Date.now().toString().slice(-4)}`,
    password: 'PasswordKuat#2026!',
    role: 'sales',
    gasUrl: 'https://evil.example.com/steal',
  });
  assert.equal(badCreate.ok, false);
  if (!badCreate.ok) assert.equal(badCreate.status, 400);

  // Create dengan gasUrl valid
  const suffix = Date.now().toString().slice(-6);
  const createdRes = createAdminUserBySuperAdmin({
    actor,
    nama: 'Akun Uji GAS',
    email: `uji.gas.${suffix}@example.com`,
    username: `sales.ujigas${suffix}`,
    password: 'PasswordKuat#2026!',
    role: 'sales',
    gasUrl: VALID_GAS_URL,
  });
  assert.equal(createdRes.ok, true);
  if (!createdRes.ok) return;
  assert.equal(createdRes.user.gasUrl, VALID_GAS_URL);

  // Preserve saat gasUrl === undefined
  const preserved = updateAdminUserDetails({
    actor,
    targetUserId: createdRes.user.id,
    nama: 'Akun Uji GAS Diubah',
  });
  assert.equal(preserved.ok, true);
  if (preserved.ok) assert.equal(preserved.user.gasUrl, VALID_GAS_URL);

  // Update via self profile
  const selfUpdated = updateOwnAdminProfile({
    actorUserId: createdRes.user.id,
    actorEmail: createdRes.user.email,
    nama: 'Akun Uji GAS Mandiri',
    gasUrl: VALID_GAS_URL_ALT,
  });
  assert.equal(selfUpdated.ok, true);
  if (selfUpdated.ok) assert.equal(selfUpdated.user.gasUrl, VALID_GAS_URL_ALT);

  // Tolak invalid via self profile
  const selfBad = updateOwnAdminProfile({
    actorUserId: createdRes.user.id,
    actorEmail: createdRes.user.email,
    nama: 'Akun Uji GAS Mandiri',
    gasUrl: 'http://script.google.com/macros/s/bad/exec',
  });
  assert.equal(selfBad.ok, false);
  if (!selfBad.ok) assert.equal(selfBad.status, 400);

  // Clear saat gasUrl === ''
  const cleared = updateAdminUserDetails({
    actor,
    targetUserId: createdRes.user.id,
    gasUrl: '',
  });
  assert.equal(cleared.ok, true);
  if (cleared.ok) assert.equal(cleared.user.gasUrl, undefined);

  // upsertAdminUserFromWorker set lalu clear
  const upsertedSet = upsertAdminUserFromWorker({
    id: createdRes.user.id,
    email: createdRes.user.email,
    nama: 'Akun Worker GAS',
    role: 'sales',
    aktif: true,
    gasUrl: VALID_GAS_URL,
  });
  assert.equal(toPublicUser(upsertedSet).gasUrl, VALID_GAS_URL);

  const upsertedKeep = upsertAdminUserFromWorker({
    id: createdRes.user.id,
    email: createdRes.user.email,
    nama: 'Akun Worker GAS',
    role: 'sales',
    aktif: true,
  });
  assert.equal(toPublicUser(upsertedKeep).gasUrl, VALID_GAS_URL);

  const upsertedClear = upsertAdminUserFromWorker({
    id: createdRes.user.id,
    email: createdRes.user.email,
    nama: 'Akun Worker GAS',
    role: 'sales',
    aktif: true,
    gasUrl: '',
  });
  assert.equal(toPublicUser(upsertedClear).gasUrl, undefined);
});
