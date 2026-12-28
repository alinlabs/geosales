import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGeoSalesDomainHost,
  resolveClientLogoutUrl,
  resolveServerLogoutRedirectUrl,
} from '../../src/lib/keamanan/logout-redirect';

test('isGeoSalesDomainHost is disabled in single-domain slash mode', () => {
  assert.equal(isGeoSalesDomainHost('geosales.my.id'), false);
  assert.equal(isGeoSalesDomainHost('admin.geosales.my.id'), false);
  assert.equal(isGeoSalesDomainHost('localhost:3000'), false);
  assert.equal(isGeoSalesDomainHost('geomitrasales.vercel.app'), false);
});

test('resolveServerLogoutRedirectUrl always returns same-origin /auth slash paths', () => {
  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'geosales.my.id',
      hostRole: 'sales',
      loginHostname: '',
      isConfiguredPortalHost: false,
      userRole: 'sales',
    }),
    '/auth?role=sales',
  );
  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'admin.geosales.my.id',
      hostRole: 'admin',
      loginHostname: '',
      isConfiguredPortalHost: false,
      userRole: 'admin',
    }),
    '/auth?role=admin',
  );
  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'dev.geosales.my.id',
      hostRole: 'developer',
      loginHostname: '',
      isConfiguredPortalHost: false,
      userRole: 'developer',
    }),
    '/auth?role=dev',
  );
  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'localhost:3000',
      loginHostname: '',
      isConfiguredPortalHost: false,
    }),
    '/auth',
  );
});

test('resolveClientLogoutUrl enforces same-origin /auth URLs and rejects open redirects', () => {
  assert.equal(
    resolveClientLogoutUrl('admin.geosales.my.id', '/auth?role=admin'),
    '/auth?role=admin',
  );
  assert.equal(
    resolveClientLogoutUrl('geosales.my.id', '/auth?role=sales'),
    '/auth?role=sales',
  );
  assert.equal(
    resolveClientLogoutUrl('dev.geosales.my.id', '/auth?role=dev'),
    '/auth?role=dev',
  );
  assert.equal(
    resolveClientLogoutUrl('admin.geosales.my.id', 'https://evil.example/auth'),
    '/auth',
  );
  assert.equal(
    resolveClientLogoutUrl('admin.geosales.my.id', 'https://login.geosales.my.id/auth?role=admin'),
    '/auth',
  );
  assert.equal(
    resolveClientLogoutUrl('localhost', '/auth?role=admin'),
    '/auth?role=admin',
  );
  assert.equal(
    resolveClientLogoutUrl('geomitrasales.vercel.app', null),
    '/auth',
  );
});
