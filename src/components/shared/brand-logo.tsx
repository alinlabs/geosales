import { cn } from '@/lib/utilitas/cn';

export const BRAND_LOGO_ASSETS = {
  light: '/gambar/logo/official-red.webp',
  dark: '/gambar/logo/official-red.webp',
  white: '/gambar/logo/official-light.webp',
  favicon: '/gambar/logo/official.ico',
  salesLight: '/gambar/logo/sales-red.webp',
  salesDark: '/gambar/logo/sales-red.webp',
  salesWhite: '/gambar/logo/sales-light.webp',
  salesFavicon: '/gambar/logo/sales.ico',
} as const;

export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type BrandLogoVariant = 'default' | 'white';
export type BrandLogoBrand = 'official' | 'sales';

export function resolveBrandLogoSrc(
  brand: BrandLogoBrand = 'official',
  variant: BrandLogoVariant = 'default',
): string {
  if (brand === 'sales') {
    return variant === 'white'
      ? BRAND_LOGO_ASSETS.salesWhite
      : BRAND_LOGO_ASSETS.salesLight;
  }
  return variant === 'white' ? BRAND_LOGO_ASSETS.white : BRAND_LOGO_ASSETS.light;
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
  xl: 'h-14 w-14',
};

export interface BrandLogoProps {
  size?: BrandLogoSize;
  variant?: BrandLogoVariant;
  brand?: BrandLogoBrand;
  alt?: string;
  decorative?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 'md',
  variant = 'default',
  brand = 'official',
  alt = 'Logo Geo Mitra Sales oleh PT Galaksi Mitra Gemilang (GMG)',
  decorative = true,
  className,
}: BrandLogoProps) {
  const sizeClass = SIZE_CLASSES[size];
  const resolvedAlt = decorative ? '' : alt;
  const src = resolveBrandLogoSrc(brand, variant);

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center select-none',
        sizeClass,
        className,
      )}
      aria-hidden={decorative ? 'true' : undefined}
      data-testid="gmg-brand-logo"
    >
      <img
        src={src}
        alt={resolvedAlt}
        width={40}
        height={40}
        decoding="async"
        className="block h-full w-full object-contain"
        data-theme-variant={variant}
        data-brand={brand}
      />
    </span>
  );
}
