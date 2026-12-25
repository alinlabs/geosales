import { useEffect, useRef, useState } from 'react';
import { BRAND_LOGO_ASSETS } from '@/components/shared/brand-logo';
import { useTheme } from '@/components/shared/theme-provider';
import {
  buildSplashInitScriptCode,
  computeFullViewportCircleRadiusPx,
  computeSplashFrame,
  markSplashScreenSeen,
  resolveSplashTargetAppearance,
  shouldShowSplashScreen,
  SPLASH_PENDING_CLASS,
  SPLASH_SLOGAN,
  SPLASH_TEXT,
  SPLASH_TIMELINE,
  type SplashGeometry,
} from '@/lib/utilitas/splash-screen';

const SPLASH_INIT_SCRIPT_CODE = buildSplashInitScriptCode();

/**
 * Skrip ringan di <head> untuk menahan tampilan merah sejenak pada pembukaan awal
 * (sebelum hidrasi React) tanpa memengaruhi refresh halaman.
 */
export function SplashInitScript() {
  return (
    <script dangerouslySetInnerHTML={{ __html: SPLASH_INIT_SCRIPT_CODE }} />
  );
}

export interface SplashScreenProps {
  slogan?: string;
  onComplete?: () => void;
}

const SHIMMER_GRADIENT =
  'linear-gradient(108deg, rgba(255,255,255,0) 30%, rgba(255,255,255,0.45) 42%, rgba(255,255,255,1) 50%, rgba(255,255,255,0.45) 58%, rgba(255,255,255,0) 70%)';

/**
 * Splash screen pembukaan awal aplikasi Geo Sales (hanya muncul sekali per sesi tab/aplikasi):
 * 1. Logo official putih muncul di tengah layar merah penuh (#dc0003).
 * 2. Logo mengecil ke skala inline lalu bergeser ke kanan.
 * 3. Logo meluncur ke kiri perlahan sambil membuka jejak huruf "Geo Sales" putih.
 * 4. Logo bergerak naik ke atas teks menjadi susunan vertikal & horizontal yang seimbang di tengah,
 *    bersamaan dengan munculnya teks slogan tipis ("All In One Sales Solution") di bawah nama.
 * 5. Menahan 2 detik di layar merah penuh disertai 1x efek shimmer siluet elemen dari kiri ke kanan.
 * 6. Lapisan latar merah menyusut membentuk lingkaran raksasa menuju 0 di tengah,
 *    berganti menjadi latar putih penuh bersamaan dengan seluruh elemen berubah mulus menjadi merah.
 * 7. Menahan 1 detik di layar putih lalu memudar halus masuk ke halaman tujuan.
 */
export function SplashScreen({
  slogan = SPLASH_SLOGAN,
  onComplete,
}: SplashScreenProps) {
  const { resolvedTheme } = useTheme();
  const [active, setActive] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState<string>('idle');
  const initializedRef = useRef(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const redLayerRef = useRef<HTMLDivElement>(null);
  const lockupRef = useRef<HTMLDivElement>(null);
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const textWrapRef = useRef<HTMLDivElement>(null);
  const sloganWrapRef = useRef<HTMLDivElement>(null);

  const whiteLogoRef = useRef<HTMLImageElement>(null);
  const whiteTextRef = useRef<HTMLSpanElement>(null);
  const whiteSloganRef = useRef<HTMLSpanElement>(null);
  const logoShimmerRef = useRef<HTMLDivElement>(null);
  const textShimmerRef = useRef<HTMLSpanElement>(null);
  const sloganShimmerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || initializedRef.current) return;
    initializedRef.current = true;

    const root = document.documentElement;
    const hadPendingClass = root.classList.contains(SPLASH_PENDING_CLASS);
    let storage: Storage | null = null;
    try {
      storage = window.sessionStorage;
    } catch {
      storage = null;
    }

    const shouldPlay =
      hadPendingClass ||
      shouldShowSplashScreen({
        storage,
        search: window.location.search,
      });

    if (!shouldPlay) {
      root.classList.remove(SPLASH_PENDING_CLASS);
      setPhaseLabel('skipped');
      return;
    }

    // Baca tema tersimpan (class dari ThemeInitScript + fallback ThemeProvider) agar splash langsung sesuai
    const docIsDark = root.classList.contains('dark') || resolvedTheme === 'dark';
    setIsDarkTheme(docIsDark);

    // Tandai segera di sessionStorage agar jika pengguna me-refresh di tengah animasi,
    // splash screen tidak diputar ulang.
    markSplashScreenSeen(storage);
    setActive(true);
    setPhaseLabel('center_in');

    // Preload varian logo yang diperlukan agar pergantian latar mulus tanpa jeda
    const preloadWhite = new Image();
    preloadWhite.src = BRAND_LOGO_ASSETS.white;
    if (!docIsDark) {
      const preloadRed = new Image();
      preloadRed.src = BRAND_LOGO_ASSETS.light;
    }
  }, [resolvedTheme]);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;

    const root = document.documentElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    root.classList.remove(SPLASH_PENDING_CLASS);

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let cancelled = false;
    let startedAt = 0;
    let lastPhase = 'center_in';
    let fullCircleRadiusPx = computeFullViewportCircleRadiusPx(
      window.innerWidth,
      window.innerHeight,
    );

    const measureGeometry = (): SplashGeometry => {
      const lockupEl = lockupRef.current;
      const logoEl = logoWrapRef.current;
      const textEl = textWrapRef.current;

      const lockupHeight = lockupEl ? lockupEl.offsetHeight : 140;
      const logoWidth = logoEl ? logoEl.offsetWidth : 96;
      const logoHeight = logoEl ? logoEl.offsetHeight : 96;
      const textWidth = textEl ? textEl.offsetWidth : 280;
      const textHeight = textEl ? textEl.offsetHeight : 52;

      const logoTop = logoEl ? logoEl.offsetTop : 0;
      const textTop = textEl ? textEl.offsetTop : logoHeight + 16;

      // Pergeseran vertikal dari posisi tumpuk akhir menuju garis tengah layar
      const logoHorizOffsetY = lockupHeight / 2 - (logoTop + logoHeight / 2);
      const textHorizOffsetY = lockupHeight / 2 - (textTop + textHeight / 2);

      const vw = window.innerWidth;
      const isDesktop = vw >= 1024;
      const isTablet = vw >= 640 && vw < 1024;

      const gap = isDesktop ? 22 : isTablet ? 18 : 12;
      const inlineLogoScale = Math.min(0.84, Math.max(0.56, (textHeight * 0.88) / Math.max(1, logoHeight)));
      const heroScale = isDesktop ? 1.55 : isTablet ? 1.48 : 1.42;

      return {
        logoWidth,
        textWidth,
        gap,
        heroScale,
        inlineLogoScale,
        logoHorizOffsetY,
        textHorizOffsetY,
      };
    };

    const applyFrame = (elapsedMs: number, geometry: SplashGeometry) => {
      const frame = computeSplashFrame(elapsedMs, geometry);

      if (overlayRef.current) {
        overlayRef.current.style.opacity = String(frame.overlayOpacity);
      }

      if (redLayerRef.current) {
        const radiusPx = frame.redCircleScale * fullCircleRadiusPx;
        redLayerRef.current.style.clipPath =
          frame.redCircleScale >= 0.9999
            ? `circle(${fullCircleRadiusPx}px at 50% 50%)`
            : `circle(${Math.max(0, radiusPx)}px at 50% 50%)`;
      }

      if (logoWrapRef.current) {
        logoWrapRef.current.style.opacity = String(frame.logoOpacity);
        logoWrapRef.current.style.transform = `translate3d(${frame.logoTranslateX}px, ${frame.logoTranslateY}px, 0) scale(${frame.logoScale})`;
      }

      if (textWrapRef.current) {
        textWrapRef.current.style.transform = `translate3d(${frame.textTranslateX}px, ${frame.textTranslateY}px, 0)`;
      }

      if (whiteTextRef.current) {
        whiteTextRef.current.style.opacity = String(frame.textOpacity);
        whiteTextRef.current.style.clipPath = `inset(0% 0% 0% ${frame.textClipLeftPct}%)`;
      }

      if (sloganWrapRef.current) {
        sloganWrapRef.current.style.opacity = String(frame.sloganOpacity);
        sloganWrapRef.current.style.transform = `translate3d(0, ${frame.sloganTranslateY}px, 0)`;
      }

      const hasShimmer = frame.shimmerOpacity > 0.001;
      const sweepPct = -22 + frame.shimmerProgress * 144;
      // Redup halus satin-silver hanya pada siluet elemen saat shimmer melintas (tanpa menyentuh latar merah)
      const baseBrightness = hasShimmer ? 1 - 0.26 * frame.shimmerOpacity : 1;
      const filterValue = hasShimmer ? `brightness(${baseBrightness.toFixed(3)})` : '';

      if (whiteLogoRef.current) whiteLogoRef.current.style.filter = filterValue;
      if (whiteTextRef.current) whiteTextRef.current.style.filter = filterValue;
      if (whiteSloganRef.current) whiteSloganRef.current.style.filter = filterValue;

      const lockupEl = lockupRef.current;
      const logoEl = logoWrapRef.current;
      const textEl = textWrapRef.current;
      const sloganEl = sloganWrapRef.current;

      if (lockupEl) {
        const lockupWidth = Math.max(lockupEl.offsetWidth, geometry.textWidth, 240);
        const bgWidth = Math.max(lockupWidth * 1.15, 260);
        const bandCenterX = (sweepPct / 100) * lockupWidth;
        const overlayOpacityStr = String(Math.min(1, frame.shimmerOpacity * 1.2));

        const syncShimmerEl = (
          shimmerEl: HTMLElement | null,
          hostEl: HTMLElement | null,
        ) => {
          if (!shimmerEl) return;
          if (!hasShimmer) {
            shimmerEl.style.opacity = '0';
            return;
          }
          const hostOffsetX = hostEl ? hostEl.offsetLeft : 0;
          const localCenterPx = bandCenterX - hostOffsetX;
          shimmerEl.style.opacity = overlayOpacityStr;
          shimmerEl.style.backgroundSize = `${bgWidth}px 100%`;
          shimmerEl.style.backgroundPosition = `${localCenterPx - bgWidth / 2}px 0px`;
        };

        syncShimmerEl(logoShimmerRef.current, logoEl);
        syncShimmerEl(textShimmerRef.current, textEl);
        syncShimmerEl(sloganShimmerRef.current, sloganEl);
      }

      if (frame.phase !== lastPhase) {
        lastPhase = frame.phase;
        setPhaseLabel(frame.phase);
      }

      return frame.phase;
    };

    let geometry = measureGeometry();
    applyFrame(
      prefersReducedMotion ? SPLASH_TIMELINE.whiteHoldEndMs - 100 : 0,
      geometry,
    );

    const startAnimation = () => {
      if (cancelled) return;
      geometry = measureGeometry();
      fullCircleRadiusPx = computeFullViewportCircleRadiusPx(
        window.innerWidth,
        window.innerHeight,
      );

      if (prefersReducedMotion) {
        const holdTimer = window.setTimeout(() => {
          if (cancelled) return;
          if (overlayRef.current) {
            overlayRef.current.style.transition = 'opacity 320ms ease-out';
            overlayRef.current.style.opacity = '0';
          }
          setPhaseLabel('exit');
          window.setTimeout(() => {
            if (cancelled) return;
            setActive(false);
            setPhaseLabel('done');
            onComplete?.();
          }, SPLASH_TIMELINE.reducedExitEndMs - SPLASH_TIMELINE.reducedHoldMs);
        }, SPLASH_TIMELINE.reducedHoldMs);

        return () => window.clearTimeout(holdTimer);
      }

      const tick = (now: number) => {
        if (cancelled) return;
        if (startedAt === 0) startedAt = now;
        const elapsed = now - startedAt;
        const phase = applyFrame(elapsed, geometry);

        if (phase === 'done') {
          setActive(false);
          onComplete?.();
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    };

    let stopInner: (() => void) | undefined;
    const fontWaitCap = window.setTimeout(() => {
      if (!stopInner && !cancelled) {
        stopInner = startAnimation();
      }
    }, 90);

    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready
        .then(() => {
          window.clearTimeout(fontWaitCap);
          if (!stopInner && !cancelled) {
            stopInner = startAnimation();
          }
        })
        .catch(() => {
          window.clearTimeout(fontWaitCap);
          if (!stopInner && !cancelled) {
            stopInner = startAnimation();
          }
        });
    } else {
      window.clearTimeout(fontWaitCap);
      stopInner = startAnimation();
    }

    const handleResize = () => {
      geometry = measureGeometry();
      fullCircleRadiusPx = computeFullViewportCircleRadiusPx(
        window.innerWidth,
        window.innerHeight,
      );
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelled = true;
      window.clearTimeout(fontWaitCap);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      stopInner?.();
      document.body.style.overflow = prevOverflow;
    };
  }, [active, onComplete]);

  if (!active) {
    return null;
  }

  const targetAppearance = resolveSplashTargetAppearance(isDarkTheme);
  const isDarkTarget = targetAppearance.theme === 'dark';

  return (
    <div
      ref={overlayRef}
      data-testid="gmg-splash-screen"
      data-splash-phase={phaseLabel}
      data-splash-theme={targetAppearance.theme}
      aria-label="Memuat Geo Sales"
      role="status"
      aria-live="polite"
      className={
        isDarkTarget
          ? 'fixed inset-0 z-[9999] overflow-hidden bg-black select-none will-change-[opacity]'
          : 'fixed inset-0 z-[9999] overflow-hidden bg-white select-none will-change-[opacity]'
      }
    >
      {/* Lapisan bawah: putih (logo & teks merah) pada tema light, atau hitam (logo & teks tetap putih) pada tema dark */}
      <div
        className={
          isDarkTarget
            ? 'absolute inset-0 flex items-center justify-center bg-black px-6'
            : 'absolute inset-0 flex items-center justify-center bg-white px-6'
        }
      >
        <div className="flex flex-col items-center text-center">
          <div className="h-16 w-16 shrink-0 sm:h-24 sm:w-24 lg:h-28 lg:w-28">
            <img
              src={BRAND_LOGO_ASSETS[targetAppearance.logoVariant]}
              alt="Logo Geo Sales"
              draggable={false}
              className="block h-full w-full object-contain"
            />
          </div>
          <span
            className={
              isDarkTarget
                ? 'mt-3.5 block whitespace-nowrap font-sans text-[2.125rem] font-bold leading-none tracking-[-0.03em] text-white sm:mt-4 sm:text-[3.5rem] lg:mt-5 lg:text-[4.25rem]'
                : 'mt-3.5 block whitespace-nowrap font-sans text-[2.125rem] font-bold leading-none tracking-[-0.03em] text-[#dc0003] sm:mt-4 sm:text-[3.5rem] lg:mt-5 lg:text-[4.25rem]'
            }
          >
            {SPLASH_TEXT}
          </span>
          <span
            className={
              isDarkTarget
                ? 'mt-2 block whitespace-nowrap font-sans text-[12px] font-light leading-tight tracking-[0.14em] text-white/85 sm:mt-2.5 sm:text-[14px] sm:tracking-[0.18em] lg:mt-3 lg:text-[16px] lg:tracking-[0.2em]'
                : 'mt-2 block whitespace-nowrap font-sans text-[12px] font-light leading-tight tracking-[0.14em] text-[#dc0003]/85 sm:mt-2.5 sm:text-[14px] sm:tracking-[0.18em] lg:mt-3 lg:text-[16px] lg:tracking-[0.2em]'
            }
          >
            {slogan}
          </span>
        </div>
      </div>

      {/* Lapisan atas: latar merah penuh + elemen putih + shimmer siluet, menyusut bulat ke 0 */}
      <div
        ref={redLayerRef}
        className="absolute inset-0 flex items-center justify-center bg-[var(--warna-header-bg,#dc0003)] px-6 will-change-[clip-path]"
        style={{ clipPath: 'circle(150vmax at 50% 50%)' }}
      >
        <div
          ref={lockupRef}
          className="relative flex flex-col items-center text-center"
        >
          {/* Logo putih + lapisan shimmer tepat mengikuti siluet logo */}
          <div
            ref={logoWrapRef}
            className="relative h-16 w-16 shrink-0 will-change-transform sm:h-24 sm:w-24 lg:h-28 lg:w-28"
            style={{
              opacity: 0,
              transformOrigin: 'center center',
            }}
          >
            <img
              ref={whiteLogoRef}
              src={BRAND_LOGO_ASSETS.white}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="block h-full w-full object-contain"
            />
            <div
              ref={logoShimmerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 will-change-[opacity,background-position]"
              style={{
                opacity: 0,
                backgroundImage: SHIMMER_GRADIENT,
                backgroundRepeat: 'no-repeat',
                maskImage: `url(${BRAND_LOGO_ASSETS.white})`,
                maskSize: 'contain',
                maskRepeat: 'no-repeat',
                maskPosition: 'center',
                WebkitMaskImage: `url(${BRAND_LOGO_ASSETS.white})`,
                WebkitMaskSize: 'contain',
                WebkitMaskRepeat: 'no-repeat',
                WebkitMaskPosition: 'center',
              }}
            />
          </div>

          {/* Teks "Geo Sales" putih + lapisan shimmer tepat mengikuti huruf */}
          <div
            ref={textWrapRef}
            className="relative mt-3.5 will-change-transform sm:mt-4 lg:mt-5"
          >
            <span
              ref={whiteTextRef}
              className="block whitespace-nowrap font-sans text-[2.125rem] font-bold leading-none tracking-[-0.03em] text-white will-change-[clip-path,opacity] sm:text-[3.5rem] lg:text-[4.25rem]"
              style={{
                opacity: 0,
                clipPath: 'inset(0% 0% 0% 100%)',
              }}
            >
              {SPLASH_TEXT}
            </span>
            <span
              ref={textShimmerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 block whitespace-nowrap font-sans text-[2.125rem] font-bold leading-none tracking-[-0.03em] text-transparent will-change-[opacity,background-position] sm:text-[3.5rem] lg:text-[4.25rem]"
              style={{
                opacity: 0,
                backgroundImage: SHIMMER_GRADIENT,
                backgroundRepeat: 'no-repeat',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
              }}
            >
              {SPLASH_TEXT}
            </span>
          </div>

          {/* Teks slogan tipis di bawah nama + lapisan shimmer tepat mengikuti huruf */}
          <div
            ref={sloganWrapRef}
            className="relative mt-2 will-change-[transform,opacity] sm:mt-2.5 lg:mt-3"
            style={{ opacity: 0 }}
          >
            <span
              ref={whiteSloganRef}
              className="block whitespace-nowrap font-sans text-[12px] font-light leading-tight tracking-[0.14em] text-white/90 sm:text-[14px] sm:tracking-[0.18em] lg:text-[16px] lg:tracking-[0.2em]"
            >
              {slogan}
            </span>
            <span
              ref={sloganShimmerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 block whitespace-nowrap font-sans text-[12px] font-light leading-tight tracking-[0.14em] text-transparent will-change-[opacity,background-position] sm:text-[14px] sm:tracking-[0.18em] lg:text-[16px] lg:tracking-[0.2em]"
              style={{
                opacity: 0,
                backgroundImage: SHIMMER_GRADIENT,
                backgroundRepeat: 'no-repeat',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
              }}
            >
              {slogan}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
