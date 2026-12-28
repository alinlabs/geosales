import test from 'node:test';
import assert from 'node:assert/strict';
import * as GlobalComponents from '../../src/components';
import * as FeedbackComponents from '../../src/components/feedback';
import * as LayoutComponents from '../../src/components/layout';
import * as SharedComponents from '../../src/components/shared';
import * as UiComponents from '../../src/components/ui';

test('root barrel @/components exports layout, modal, sidebar, header, and UI primitives', () => {
  const expectedNames = [
    // Layout
    'Header',
    'Footer',
    'Sidebar',
    'PublicLayout',
    'AdminLayout',
    'AuthLayout',
    'PageHeader',
    'PUBLIC_NAV_ITEMS',
    // UI & Modal
    'Modal',
    'ModalHeader',
    'ModalBody',
    'ModalFooter',
    'Dialog',
    'Alert',
    'Badge',
    'Breadcrumb',
    'Button',
    'buttonVariants',
    'Card',
    'CardHeader',
    'CardTitle',
    'CardDescription',
    'CardContent',
    'CardFooter',
    'Checkbox',
    'Container',
    'DisclosurePanel',
    'ExpandableText',
    'CurrencyInput',
    'DateInput',
    'Input',
    'StepperInput',
    'Pagination',
    'buildPaginationHref',
    'SectionHeading',
    'SegmentedTabs',
    'Select',
    'Textarea',
    // Feedback
    'EmptyState',
    'ErrorState',
    'Skeleton',
    'ToastProvider',
    'useToast',
    // Shared
    'BrandLogo',
    'BRAND_LOGO_ASSETS',
    'ThemeProvider',
    'ThemeInitScript',
    'ThemeToggle',
    'useTheme',
  ] as const;

  for (const name of expectedNames) {
    assert.ok(
      name in GlobalComponents && GlobalComponents[name] !== undefined,
      `Komponen global "${name}" harus diekspor dari src/components/index.ts`,
    );
  }
});

test('sub-barrel exports match root exports cleanly', () => {
  assert.equal(GlobalComponents.Modal, UiComponents.Modal);
  assert.equal(GlobalComponents.Dialog, UiComponents.Modal);
  assert.equal(GlobalComponents.Sidebar, LayoutComponents.Sidebar);
  assert.equal(GlobalComponents.Header, LayoutComponents.Header);
  assert.equal(GlobalComponents.AdminLayout, LayoutComponents.AdminLayout);
  assert.equal(GlobalComponents.PublicLayout, LayoutComponents.PublicLayout);
  assert.equal(GlobalComponents.AuthLayout, LayoutComponents.AuthLayout);
  assert.equal(GlobalComponents.ToastProvider, FeedbackComponents.ToastProvider);
  assert.equal(GlobalComponents.ThemeProvider, SharedComponents.ThemeProvider);
  assert.equal(GlobalComponents.BrandLogo, SharedComponents.BrandLogo);
  assert.equal(GlobalComponents.resolveBrandLogoSrc, SharedComponents.resolveBrandLogoSrc);
  assert.deepEqual(GlobalComponents.BRAND_LOGO_ASSETS, {
    light: '/gambar/logo/official-red.webp',
    dark: '/gambar/logo/official-red.webp',
    white: '/gambar/logo/official-light.webp',
    favicon: '/gambar/logo/official.ico',
    salesLight: '/gambar/logo/sales-red.webp',
    salesDark: '/gambar/logo/sales-red.webp',
    salesWhite: '/gambar/logo/sales-light.webp',
    salesFavicon: '/gambar/logo/sales.ico',
  });
  assert.equal(
    GlobalComponents.resolveBrandLogoSrc('official', 'white'),
    '/gambar/logo/official-light.webp',
  );
  assert.equal(
    GlobalComponents.resolveBrandLogoSrc('official', 'default'),
    '/gambar/logo/official-red.webp',
  );
  assert.equal(
    GlobalComponents.resolveBrandLogoSrc('sales', 'white'),
    '/gambar/logo/sales-light.webp',
  );
  assert.equal(
    GlobalComponents.resolveBrandLogoSrc('sales', 'default'),
    '/gambar/logo/sales-red.webp',
  );
});
