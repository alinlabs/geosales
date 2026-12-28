import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveSafePostLoginRedirect,
} from '../../src/lib/keamanan/admin-route-guard';
import {
  detectRoleHintFromUsername,
  normalizeLoginIdentifier,
  normalizeUsername,
  suggestUsernameFromNameAndRole,
  validateUsername,
} from '../../src/lib/keamanan/username-helpers';
import {
  authenticateAdminCredentials,
  bootstrapFirstSuperAdmin,
  createAdminUserBySuperAdmin,
  resetAdminAuthStoreForTest,
  toPublicUser,
  updateAdminUserDetails,
  updateOwnAdminProfile,
} from '../../src/services/admin-auth';

test('username helpers normalize, validate, suggest by role, and hint destination portal', () => {
  assert.equal(normalizeUsername('  @Sales.Budi  '), 'sales.budi');
  assert.equal(normalizeLoginIdentifier('  @Sales.Budi '), 'sales.budi');
  assert.equal(normalizeLoginIdentifier('  Budi@PT-GMG.com '), 'budi@pt-gmg.com');

  assert.deepEqual(validateUsername('@sales.budi_01'), {
    ok: true,
    username: 'sales.budi_01',
  });
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('sales..budi').ok, false);
  assert.equal(validateUsername('sales budi').ok, false);

  assert.equal(
    suggestUsernameFromNameAndRole('Budi Santoso', 'sales'),
    'sales.budi.santoso',
  );
  assert.equal(
    suggestUsernameFromNameAndRole('Harry Manaek Gultom', 'super_admin'),
    'dir.harry.manaek',
  );
  assert.equal(
    suggestUsernameFromNameAndRole('Ani Putri', 'admin'),
    'mgr.ani.putri',
  );

  assert.deepEqual(validateUsername('gmg@admin'), {
    ok: true,
    username: 'gmg@admin',
  });
  assert.deepEqual(validateUsername('gmg@sales'), {
    ok: true,
    username: 'gmg@sales',
  });
  assert.equal(validateUsername('gmg@@admin').ok, false);
  assert.equal(detectRoleHintFromUsername('sales.budi')?.portalLabel, 'Portal Sales');
  assert.equal(detectRoleHintFromUsername('sales.budi')?.targetPath, '/sales');
  assert.equal(detectRoleHintFromUsername('gmg@sales')?.portalLabel, 'Portal Sales');
  assert.equal(detectRoleHintFromUsername('gmg@sales')?.targetPath, '/sales');
  assert.equal(detectRoleHintFromUsername('gmg@admin')?.portalLabel, 'Portal Manajemen');
  assert.equal(detectRoleHintFromUsername('gmg@admin')?.targetPath, '/admin');
  assert.equal(detectRoleHintFromUsername('dir.harry')?.portalLabel, 'Portal Manajemen');
  assert.equal(detectRoleHintFromUsername('mgr.ani')?.targetPath, '/admin');
  assert.equal(detectRoleHintFromUsername('budi@pt-gmg.com'), null);
});

test('login matches username or email, enforces unique username, and uses stored role for portal redirect', async () => {
  resetAdminAuthStoreForTest();

  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Direktur Utama',
    email: 'dir@pt-gmg.com',
    username: 'dir.utama',
    password: 'StrongPassword#2026!',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;
  const actor = toPublicUser(boot.user);
  assert.equal(actor.username, 'dir.utama');

  // Create sales user with spoofed prefix "dir.salesbudi" to prove role ALWAYS comes from server record
  const createdSales = createAdminUserBySuperAdmin({
    actor,
    nama: 'Budi Sales',
    email: 'budi.sales@pt-gmg.com',
    username: 'sales.budi',
    password: 'SalesPassword#2026!',
    role: 'sales',
  });
  assert.equal(createdSales.ok, true);
  if (!createdSales.ok) return;
  assert.equal(createdSales.user.username, 'sales.budi');

  // Duplicate username rejected with 409
  const duplicate = createAdminUserBySuperAdmin({
    actor,
    nama: 'Budi Lain',
    email: 'budi2@pt-gmg.com',
    username: '@SALES.BUDI',
    password: 'SalesPassword#2026!',
    role: 'sales',
  });
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) {
    assert.equal(duplicate.status, 409);
  }

  // Login using username (case-insensitive + leading @) resolves to sales role -> /sales
  const loginByUsername = authenticateAdminCredentials({
    email: '@Sales.Budi',
    identifier: '@Sales.Budi',
    password: 'SalesPassword#2026!',
    clientKey: '127.0.0.1:sales.budi',
  });
  assert.equal(loginByUsername.ok, true);
  if (loginByUsername.ok) {
    assert.equal(loginByUsername.user.role, 'sales');
    assert.equal(resolveSafePostLoginRedirect(loginByUsername.user.role, undefined), '/sales');
  }

  // Login using email also resolves properly
  const loginByEmail = authenticateAdminCredentials({
    email: 'dir@pt-gmg.com',
    identifier: 'dir@pt-gmg.com',
    password: 'StrongPassword#2026!',
    clientKey: '127.0.0.1:dir@pt-gmg.com',
  });
  assert.equal(loginByEmail.ok, true);
  if (loginByEmail.ok) {
    assert.equal(loginByEmail.user.role, 'super_admin');
    assert.equal(resolveSafePostLoginRedirect(loginByEmail.user.role, undefined), '/admin');
  }

  // Changing username to "dir.fake" on sales account does NOT escalate privilege
  const updated = updateAdminUserDetails({
    actor,
    targetUserId: createdSales.user.id,
    username: 'dir.fake',
  });
  assert.equal(updated.ok, true);
  if (updated.ok) {
    assert.equal(updated.user.username, 'dir.fake');
    assert.equal(updated.user.role, 'sales');
  }
  const loginAfterRename = authenticateAdminCredentials({
    email: 'dir.fake',
    identifier: 'dir.fake',
    password: 'SalesPassword#2026!',
    clientKey: '127.0.0.1:dir.fake',
  });
  assert.equal(loginAfterRename.ok, true);
  if (loginAfterRename.ok) {
    assert.equal(loginAfterRename.user.role, 'sales');
    assert.equal(resolveSafePostLoginRedirect(loginAfterRename.user.role, undefined), '/sales');
  }

  // Self-profile username update works & blocks collision
  const selfConflict = updateOwnAdminProfile({
    actorUserId: actor.id,
    actorEmail: actor.email,
    nama: 'Direktur Utama',
    username: 'dir.fake',
  });
  assert.equal(selfConflict.ok, false);
  if (!selfConflict.ok) {
    assert.equal(selfConflict.status, 409);
  }
  const selfOk = updateOwnAdminProfile({
    actorUserId: actor.id,
    actorEmail: actor.email,
    nama: 'Direktur GMG',
    username: 'dir.gmg',
  });
  assert.equal(selfOk.ok, true);
  if (selfOk.ok) {
    assert.equal(selfOk.user.username, 'dir.gmg');
  }
});
