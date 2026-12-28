import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGeoSalesDomainHost,
  resolveClientLogoutUrl,
  resolveServerLogoutRedirectUrl,
} from '../../src/lib/keamanan/logout-redirect';

test('isGeoSalesDomainHost matches root and subdomains of geosales.my.id only', () => {
  assert.equal(isGeoSalesDomainHost('geosales.my.id'), true);
  assert.equal(isGeoSalesDomainHost('admin.geosales.my.id'), true);
  assert.equal(isGeoSalesDomainHost('dev.geosales.my.id'), true);
  assert.equal(isGeoSalesDomainHost('login.geosales.my.id'), true);
  assert.equal(isGeoSalesDomainHost('official.geosales.my.id'), true);
  assert.equal(isGeoSalesDomainHost('localhost:3000'), false);
  assert.equal(isGeoSalesDomainHost('evil-geosales.my.id'), false);
  assert.equal(isGeoSalesDomainHost('geomitrasales.vercel.app'), false);
});

test('resolveServerLogoutRedirectUrl directs each Geo Sales subdomain cleanly to login.geosales.my.id', () => {
  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'geosales.my.id',
      hostRole: 'sales',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: true,
    }),
    'https://login.geosales.my.id/auth?role=sales',
  );

  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'admin.geosales.my.id',
      hostRole: 'admin',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: true,
    }),
    'https://login.geosales.my.id/auth?role=admin',
  );

  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'dev.geosales.my.id',
      hostRole: 'developer',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: true,
    }),
    'https://login.geosales.my.id/auth?role=dev',
  );

  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'official.geosales.my.id',
      hostRole: 'official',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: true,
    }),
    'https://login.geosales.my.id',
  );

  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'login.geosales.my.id',
      hostRole: 'login',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: true,
    }),
    'https://login.geosales.my.id',
  );

  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'localhost:3000',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: false,
      userRole: 'sales',
    }),
    '/auth?role=sales',
  );

  assert.equal(
    resolveServerLogoutRedirectUrl({
      hostname: 'geomitrasales.vercel.app',
      loginHostname: 'login.geosales.my.id',
      isConfiguredPortalHost: false,
    }),
    '/auth',
  );
});

test('resolveClientLogoutUrl validates server redirect URL, preserves portal role query on login.geosales.my.id, and rejects open redirects', () => {
  assert.equal(
    resolveClientLogoutUrl('admin.geosales.my.id', 'https://login.geosales.my.id/auth?role=admin'),
    'https://login.geosales.my.id/auth?role=admin',
  );
  assert.equal(
    resolveClientLogoutUrl('geosales.my.id', 'https://login.geosales.my.id/auth?role=sales'),
    'https://login.geosales.my.id/auth?role=sales',
  );
  assert.equal(
    resolveClientLogoutUrl('dev.geosales.my.id', null),
    'https://login.geosales.my.id/auth?role=dev',
  );
  assert.equal(
    resolveClientLogoutUrl('official.geosales.my.id', 'https://login.geosales.my.id'),
    'https://login.geosales.my.id',
  );
  assert.equal(
    resolveClientLogoutUrl('admin.geosales.my.id', 'https://evil.example/auth'),
    'https://login.geosales.my.id/auth?role=admin',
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
