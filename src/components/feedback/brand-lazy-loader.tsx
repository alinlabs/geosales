import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigation, useRouteLoaderData } from 'react-router';
import type { HostRole } from '@/lib/keamanan/admin-host';
import {
  BRAND_LAZY_SIZES,
  resolveLazyLoaderModeClass,
  resolveRouteTransitionScope,
  type BrandLazyLoaderMode,
  type BrandLazyLoaderSize,
  type RouteTransitionScope,
} from '@/lib/utilitas/lazy-loader';
import { cn } from '@/lib/utilitas/cn';
import {
  resolveBrandLogoSrc,
  type BrandLogoBrand,
} from '../shared/brand-logo';
import { usePWAInstall } from '../shared/pwa-provider';

export interface BrandLazyLoaderProps {
  mode?: BrandLazyLoaderMode;
  size?: BrandLazyLoaderSize;
  brand?: BrandLogoBrand;
  label?: string;
  description?: string;
  transparent?: boolean;
  className?: string;
  labelClassName?: string;
}

export function BrandLazyLoader({
  mode = 'block',
  size = 'md',
  brand,
  label,
  description,
  transparent = false,
  className,
  labelClassName,
}: BrandLazyLoaderProps) {
  const gradId = useId().replace(/:/g, '');
  const { currentApp } = usePWAInstall();
  const resolvedBrand: BrandLogoBrand =
    brand ?? (currentApp.key === 'sales' ? 'sales' : 'official');
  const logoSrc = resolveBrandLogoSrc(resolvedBrand, 'default');
  const spec = BRAND_LAZY_SIZES[size];
  const center = spec.ringPx / 2;
  const arcLength = spec.circumference * 0.68;
  const gapLength = spec.circumference - arcLength;
  const isInline = mode === 'inline';
  const isBackdropMode = mode === 'fullscreen' || mode === 'panel';

  const indicator = (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: spec.ringPx, height: spec.ringPx }}
      aria-hidden="true"
    >
      <svg
        width={spec.ringPx}
        height={spec.ringPx}
        viewBox={`0 0 ${spec.ringPx} ${spec.ringPx}`}
        className="gmg-lazy-ring-spin block overflow-visible"
      >
        <defs>
          <linearGradient id={`gmg-gold-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--warna-aksen-emas)" stopOpacity="1" />
            <stop offset="65%" stopColor="var(--warna-aksen-emas)" stopOpacity="0.6" />
            <stop offset="100%" stopColor="var(--warna-aksen-emas)" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <circle
          cx={center}
          cy={center}
          r={spec.radius}
          fill="none"
          stroke="var(--warna-aksen-emas)"
          strokeOpacity="0.18"
          strokeWidth={spec.strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={spec.radius}
          fill="none"
          stroke={`url(#gmg-gold-${gradId})`}
          strokeWidth={spec.strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${gapLength}`}
        />
      </svg>

      <img
        src={logoSrc}
        alt=""
        width={spec.logoPx}
        height={spec.logoPx}
        decoding="async"
        className="gmg-lazy-logo-pulse pointer-events-none absolute object-contain select-none"
        style={{ width: spec.logoPx, height: spec.logoPx }}
      />
    </div>
  );

  const textContent = (label || description) && (
    <div className={cn(isInline ? 'text-left' : 'text-center')}>
      {label && (
        <p
          className={cn(
            isInline
              ? 'text-xs font-medium text-[var(--warna-teks-sekunder)]'
              : isBackdropMode || size === 'lg' || size === 'xl'
                ? 'text-sm font-medium text-[var(--warna-teks-utama)]'
                : 'text-xs font-medium text-[var(--warna-teks-sekunder)]',
            labelClassName,
          )}
        >
          {label}
        </p>
      )}
      {description && !isInline && (
        <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
          {description}
        </p>
      )}
    </div>
  );

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid={`gmg-lazy-loader-${mode}`}
      className={cn(resolveLazyLoaderModeClass(mode, transparent), className)}
    >
      {indicator}
      {textContent}
      {!label && <span className="sr-only">Memuat...</span>}
    </div>
  );
}

export interface LazyLoaderContainerProps {
  loading: boolean;
  children: ReactNode;
  size?: BrandLazyLoaderSize;
  label?: string;
  description?: string;
  replaceContent?: boolean;
  transparent?: boolean;
  minHeightClassName?: string;
  className?: string;
  overlayClassName?: string;
}

export function LazyLoaderContainer({
  loading,
  children,
  size = 'md',
  label,
  description,
  replaceContent = false,
  transparent = false,
  minHeightClassName,
  className,
  overlayClassName,
}: LazyLoaderContainerProps) {
  if (replaceContent && loading) {
    return (
      <div
        className={cn(
          'flex items-center justify-center',
          minHeightClassName ?? 'min-h-[160px]',
          className,
        )}
        aria-busy="true"
      >
        <BrandLazyLoader
          mode="block"
          size={size}
          label={label}
          description={description}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative',
        loading && minHeightClassName,
        className,
      )}
      aria-busy={loading || undefined}
    >
      <div
        className={cn(
          'transition-opacity duration-200',
          loading && (transparent ? 'pointer-events-none select-none opacity-60' : 'pointer-events-none select-none'),
        )}
      >
        {children}
      </div>
      {loading && (
        <BrandLazyLoader
          mode="overlay"
          size={size}
          label={label}
          description={description}
          transparent={transparent}
          className={overlayClassName}
        />
      )}
    </div>
  );
}

export interface LazyViewportSectionProps {
  children: ReactNode;
  minHeight?: number | string;
  rootMargin?: string;
  once?: boolean;
  size?: BrandLazyLoaderSize;
  label?: string;
  className?: string;
  fallback?: ReactNode;
}

export function LazyViewportSection({
  children,
  minHeight = 160,
  rootMargin = '220px 0px',
  once = true,
  size = 'sm',
  label,
  className,
  fallback,
}: LazyViewportSectionProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(
    () => typeof window === 'undefined' || !('IntersectionObserver' in window),
  );

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setIsVisible(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setIsVisible(false);
        }
      },
      { rootMargin },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [once, rootMargin]);

  return (
    <div
      ref={hostRef}
      style={!isVisible ? { minHeight } : undefined}
      className={cn('relative', className)}
    >
      {isVisible
        ? children
        : (fallback ?? (
            <div className="flex h-full min-h-[inherit] items-center justify-center">
              <BrandLazyLoader mode="block" size={size} label={label} />
            </div>
          ))}
    </div>
  );
}

export interface RouteTransitionLoaderProps {
  delayMs?: number;
  label?: string;
  size?: BrandLazyLoaderSize;
  scope?: RouteTransitionScope;
}

export function RouteTransitionLoader({
  delayMs = 150,
  label = 'Memuat halaman...',
  size = 'md',
  scope = 'fullscreen',
}: RouteTransitionLoaderProps) {
  const location = useLocation();
  const navigation = useNavigation();
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const isRouteLoading = navigation.state === 'loading';
  const activeScope = resolveRouteTransitionScope(
    location.pathname,
    navigation.location?.pathname,
    location.search,
    navigation.location?.search,
    hostRole,
  );
  const shouldShowForScope = isRouteLoading && activeScope === scope;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!shouldShowForScope) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), Math.max(0, delayMs));
    return () => window.clearTimeout(timer);
  }, [delayMs, shouldShowForScope]);

  if (!visible || !shouldShowForScope) return null;

  return (
    <BrandLazyLoader
      mode={scope === 'panel' ? 'panel' : 'fullscreen'}
      size={size}
      label={label}
    />
  );
}
