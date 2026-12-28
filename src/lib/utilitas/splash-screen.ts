export const SPLASH_STORAGE_KEY = 'gmg_splash_seen_v5';
export const SPLASH_COOKIE_NAME = 'gmg_splash_seen';
export const SPLASH_PENDING_CLASS = 'gmg-splash-pending';
export const SPLASH_TEXT = 'Geo Sales';
export const SPLASH_SLOGAN = 'All In One Sales Solution';

/**
 * Jadwal fase animasi splash screen:
 * 1. Intro logo putih di tengah layar merah penuh (#dc0003)
 * 2. Logo mengecil ke skala inline lalu bergeser ke kanan
 * 3. Logo meluncur ke kiri perlahan sambil membuka jejak teks "Geo Sales" putih
 * 4. Logo naik ke atas teks menjadi susunan vertikal center (logo, "Geo Sales", slogan tipis)
 * 5. Jeda tepat 2 detik disertai 1x efek shimmer siluet elemen dari kiri ke kanan
 * 6. Transisi lingkaran raksasa (oversized circle) menyusut ke 0: merah -> putih, elemen putih -> merah
 * 7. Jeda tepat 1 detik di layar putih sebelum memudar masuk ke halaman tujuan
 */
export const SPLASH_TIMELINE = {
  fadeInEndMs: 360,
  centerHoldEndMs: 680,
  shrinkToRightEndMs: 1260,
  revealLeftEndMs: 2660,
  stackUpEndMs: 3460,
  shimmerStartMs: 3760,
  shimmerEndMs: 4760,
  lockupHoldEndMs: 5460,
  wipeToWhiteEndMs: 6210,
  whiteHoldEndMs: 7210,
  exitEndMs: 7590,
  reducedHoldMs: 1000,
  reducedExitEndMs: 1350,
} as const;

export interface SplashTargetAppearance {
  theme: 'light' | 'dark';
  backgroundHex: '#ffffff' | '#000000';
  foregroundHex: '#dc0003' | '#ffffff';
  logoVariant: 'light' | 'white';
}

export function resolveSplashTargetAppearance(
  isDark: boolean,
): SplashTargetAppearance {
  if (isDark) {
    return {
      theme: 'dark',
      backgroundHex: '#000000',
      foregroundHex: '#ffffff',
      logoVariant: 'white',
    };
  }
  return {
    theme: 'light',
    backgroundHex: '#ffffff',
    foregroundHex: '#dc0003',
    logoVariant: 'light',
  };
}

export type SplashPhase =
  | 'center_in'
  | 'center_hold'
  | 'shrink_right'
  | 'glide_reveal'
  | 'stack_up'
  | 'lockup_hold'
  | 'wipe_white'
  | 'white_hold'
  | 'exit'
  | 'done';

export interface SplashStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function resolveSplashCookieDomain(hostname: string): string | null {
  const clean = (hostname || '').split(':')[0]?.trim().toLowerCase() ?? '';
  if (!clean || clean === 'localhost' || clean.endsWith('.localhost')) {
    return null;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(':')) {
    return null;
  }
  if (clean === 'geosales.my.id' || clean.endsWith('.geosales.my.id')) {
    return '.geosales.my.id';
  }
  return null;
}

export function hasSplashSeenCookie(cookieString?: string): boolean {
  const raw =
    cookieString !== undefined
      ? cookieString
      : typeof document !== 'undefined'
        ? document.cookie
        : '';
  if (!raw) return false;
  const parts = raw.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === SPLASH_COOKIE_NAME && val === '1') {
      return true;
    }
  }
  return false;
}

export function writeSplashSeenCookie(hostname?: string): void {
  if (typeof document === 'undefined') return;
  try {
    const host =
      hostname !== undefined
        ? hostname
        : typeof window !== 'undefined'
          ? window.location.hostname
          : '';
    const domain = resolveSplashCookieDomain(host);
    const domainAttr = domain ? `; Domain=${domain}` : '';
    const isHttps =
      typeof window !== 'undefined' && window.location.protocol === 'https:';
    const secureAttr = isHttps ? '; Secure' : '';
    // Sengaja tanpa Max-Age/Expires agar otomatis hilang ketika browser/aplikasi ditutup
    document.cookie = `${SPLASH_COOKIE_NAME}=1; Path=/${domainAttr}; SameSite=Lax${secureAttr}`;
  } catch {
    // Abaikan jika browser membatasi penulisan cookie
  }
}

export function shouldSkipSplashBySearch(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search);
    return params.get('autostart') === '1';
  } catch {
    return false;
  }
}

export function shouldForceSplashBySearch(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search);
    return params.get('splash') === '1';
  } catch {
    return false;
  }
}

/**
 * Mengembalikan true hanya ketika sesi browser/aplikasi baru dibuka
 * (cookie sesi lintas subdomain & sessionStorage belum berisi flag seen),
 * atau saat ?splash=1 diminta. Refresh atau pindah subdomain tetap mempertahankan
 * flag sesi sehingga splash tidak muncul ulang sampai browser ditutup.
 */
export function shouldShowSplashScreen(options: {
  storage: SplashStorageLike | null;
  search?: string;
  cookie?: string;
}): boolean {
  const search = options.search ?? '';
  if (shouldForceSplashBySearch(search)) {
    return true;
  }
  if (shouldSkipSplashBySearch(search)) {
    return false;
  }
  if (hasSplashSeenCookie(options.cookie)) {
    return false;
  }
  if (!options.storage) {
    return false;
  }
  try {
    return options.storage.getItem(SPLASH_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markSplashScreenSeen(
  storage: SplashStorageLike | null,
  hostname?: string,
): void {
  if (storage) {
    try {
      storage.setItem(SPLASH_STORAGE_KEY, '1');
    } catch {
      // Abaikan jika browser membatasi sessionStorage
    }
  }
  if (typeof document !== 'undefined') {
    writeSplashSeenCookie(hostname);
  }
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeInOutSine(t: number): number {
  const x = clamp01(t);
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

/**
 * Menghitung radius minimum lingkaran yang berpusat di tengah layar agar menutup
 * keempat sudut viewport sepenuhnya (oversized circle) pada rasio layar apa pun.
 */
export function computeFullViewportCircleRadiusPx(
  viewportWidth: number,
  viewportHeight: number,
): number {
  const w = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 1280);
  const h = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : 800);
  return Math.ceil(Math.hypot(w, h) / 2) + 8;
}

export interface SplashFrameMetrics {
  phase: SplashPhase;
  logoTranslateX: number;
  logoTranslateY: number;
  logoScale: number;
  logoOpacity: number;
  textTranslateX: number;
  textTranslateY: number;
  /** Persentase clip-path dari sisi kiri pada teks "Geo Sales" (100 = tersembunyi, 0 = tampil penuh) */
  textClipLeftPct: number;
  textOpacity: number;
  sloganTranslateY: number;
  sloganOpacity: number;
  /** Progres sapuan kilauan kaca sekali dari kiri ke kanan (0 = sebelum mulai, 0..1 = aktif, 1 = selesai) */
  shimmerProgress: number;
  shimmerOpacity: number;
  /** Skala radius lingkaran merah penutup (1 = full oversized menutupi semua sudut, 0 = menyusut hilang di tengah) */
  redCircleScale: number;
  /** Opacity overlay keseluruhan (1 -> 0 saat fase exit) */
  overlayOpacity: number;
}

export interface SplashGeometry {
  logoWidth: number;
  textWidth: number;
  gap: number;
  heroScale: number;
  /** Skala logo saat sejajar horizontal di samping teks "Geo Sales" */
  inlineLogoScale: number;
  /** Pergeseran vertikal agar logo dari posisi tumpuk atas turun ke garis tengah horizontal */
  logoHorizOffsetY: number;
  /** Pergeseran vertikal agar teks dari posisi tumpuk bawah naik ke garis tengah horizontal */
  textHorizOffsetY: number;
}

/**
 * Menghitung posisi X, Y, skala, shimmer, dan lingkaran transisi secara deterministik dari `elapsedMs`.
 */
export function computeSplashFrame(
  elapsedMs: number,
  geometry: SplashGeometry,
): SplashFrameMetrics {
  const t = Math.max(0, elapsedMs);
  const {
    logoWidth,
    textWidth,
    gap,
    heroScale,
    inlineLogoScale,
    logoHorizOffsetY,
    textHorizOffsetY,
  } = geometry;

  const inlineLogoWidth = logoWidth * inlineLogoScale;
  // Posisi horizontal saat [logo] [gap] [Geo Sales] berada tepat di tengah layar
  const textHorizX = (inlineLogoWidth + gap) / 2;
  const logoLeftEndX = -(gap + textWidth) / 2;
  const logoRightStartX = (gap + textWidth) / 2;

  if (t < SPLASH_TIMELINE.fadeInEndMs) {
    const p = easeOutCubic(t / SPLASH_TIMELINE.fadeInEndMs);
    return {
      phase: 'center_in',
      logoTranslateX: 0,
      logoTranslateY: logoHorizOffsetY,
      logoScale: heroScale * lerp(0.84, 1, p),
      logoOpacity: p,
      textTranslateX: textHorizX,
      textTranslateY: textHorizOffsetY,
      textClipLeftPct: 100,
      textOpacity: 0,
      sloganTranslateY: 12,
      sloganOpacity: 0,
      shimmerProgress: 0,
      shimmerOpacity: 0,
      redCircleScale: 1,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.centerHoldEndMs) {
    return {
      phase: 'center_hold',
      logoTranslateX: 0,
      logoTranslateY: logoHorizOffsetY,
      logoScale: heroScale,
      logoOpacity: 1,
      textTranslateX: textHorizX,
      textTranslateY: textHorizOffsetY,
      textClipLeftPct: 100,
      textOpacity: 0,
      sloganTranslateY: 12,
      sloganOpacity: 0,
      shimmerProgress: 0,
      shimmerOpacity: 0,
      redCircleScale: 1,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.shrinkToRightEndMs) {
    const p = easeInOutCubic(
      (t - SPLASH_TIMELINE.centerHoldEndMs) /
        (SPLASH_TIMELINE.shrinkToRightEndMs - SPLASH_TIMELINE.centerHoldEndMs),
    );
    return {
      phase: 'shrink_right',
      logoTranslateX: lerp(0, logoRightStartX, p),
      logoTranslateY: logoHorizOffsetY,
      logoScale: lerp(heroScale, inlineLogoScale, p),
      logoOpacity: 1,
      textTranslateX: textHorizX,
      textTranslateY: textHorizOffsetY,
      textClipLeftPct: 100,
      textOpacity: 0,
      sloganTranslateY: 12,
      sloganOpacity: 0,
      shimmerProgress: 0,
      shimmerOpacity: 0,
      redCircleScale: 1,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.revealLeftEndMs) {
    const p = easeInOutSine(
      (t - SPLASH_TIMELINE.shrinkToRightEndMs) /
        (SPLASH_TIMELINE.revealLeftEndMs - SPLASH_TIMELINE.shrinkToRightEndMs),
    );
    return {
      phase: 'glide_reveal',
      logoTranslateX: lerp(logoRightStartX, logoLeftEndX, p),
      logoTranslateY: logoHorizOffsetY,
      logoScale: inlineLogoScale,
      logoOpacity: 1,
      textTranslateX: textHorizX,
      textTranslateY: textHorizOffsetY,
      textClipLeftPct: (1 - p) * 100,
      textOpacity: 1,
      sloganTranslateY: 12,
      sloganOpacity: 0,
      shimmerProgress: 0,
      shimmerOpacity: 0,
      redCircleScale: 1,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.stackUpEndMs) {
    const raw =
      (t - SPLASH_TIMELINE.revealLeftEndMs) /
      (SPLASH_TIMELINE.stackUpEndMs - SPLASH_TIMELINE.revealLeftEndMs);
    const p = easeInOutCubic(raw);
    // Slogan mulai muncul mulus begitu logo terangkat ke atas teks
    const sloganP = easeOutCubic(clamp01((raw - 0.38) / 0.62));
    return {
      phase: 'stack_up',
      logoTranslateX: lerp(logoLeftEndX, 0, p),
      logoTranslateY: lerp(logoHorizOffsetY, 0, p),
      logoScale: lerp(inlineLogoScale, 1, p),
      logoOpacity: 1,
      textTranslateX: lerp(textHorizX, 0, p),
      textTranslateY: lerp(textHorizOffsetY, 0, p),
      textClipLeftPct: 0,
      textOpacity: 1,
      sloganTranslateY: lerp(12, 0, sloganP),
      sloganOpacity: sloganP,
      shimmerProgress: 0,
      shimmerOpacity: 0,
      redCircleScale: 1,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.lockupHoldEndMs) {
    const inShimmerWindow =
      t >= SPLASH_TIMELINE.shimmerStartMs && t <= SPLASH_TIMELINE.shimmerEndMs;
    const rawShimmer = inShimmerWindow
      ? (t - SPLASH_TIMELINE.shimmerStartMs) /
        (SPLASH_TIMELINE.shimmerEndMs - SPLASH_TIMELINE.shimmerStartMs)
      : t > SPLASH_TIMELINE.shimmerEndMs
        ? 1
        : 0;
    const shimmerProgress = inShimmerWindow
      ? easeInOutSine(rawShimmer)
      : rawShimmer;
    const shimmerOpacity = inShimmerWindow
      ? Math.sin(clamp01(rawShimmer) * Math.PI)
      : 0;

    return {
      phase: 'lockup_hold',
      logoTranslateX: 0,
      logoTranslateY: 0,
      logoScale: 1,
      logoOpacity: 1,
      textTranslateX: 0,
      textTranslateY: 0,
      textClipLeftPct: 0,
      textOpacity: 1,
      sloganTranslateY: 0,
      sloganOpacity: 1,
      shimmerProgress,
      shimmerOpacity,
      redCircleScale: 1,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.wipeToWhiteEndMs) {
    const p = easeInOutCubic(
      (t - SPLASH_TIMELINE.lockupHoldEndMs) /
        (SPLASH_TIMELINE.wipeToWhiteEndMs - SPLASH_TIMELINE.lockupHoldEndMs),
    );
    return {
      phase: 'wipe_white',
      logoTranslateX: 0,
      logoTranslateY: 0,
      logoScale: 1,
      logoOpacity: 1,
      textTranslateX: 0,
      textTranslateY: 0,
      textClipLeftPct: 0,
      textOpacity: 1,
      sloganTranslateY: 0,
      sloganOpacity: 1,
      shimmerProgress: 1,
      shimmerOpacity: 0,
      redCircleScale: 1 - p,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.whiteHoldEndMs) {
    return {
      phase: 'white_hold',
      logoTranslateX: 0,
      logoTranslateY: 0,
      logoScale: 1,
      logoOpacity: 1,
      textTranslateX: 0,
      textTranslateY: 0,
      textClipLeftPct: 0,
      textOpacity: 1,
      sloganTranslateY: 0,
      sloganOpacity: 1,
      shimmerProgress: 1,
      shimmerOpacity: 0,
      redCircleScale: 0,
      overlayOpacity: 1,
    };
  }

  if (t < SPLASH_TIMELINE.exitEndMs) {
    const p = easeOutCubic(
      (t - SPLASH_TIMELINE.whiteHoldEndMs) /
        (SPLASH_TIMELINE.exitEndMs - SPLASH_TIMELINE.whiteHoldEndMs),
    );
    return {
      phase: 'exit',
      logoTranslateX: 0,
      logoTranslateY: 0,
      logoScale: 1,
      logoOpacity: 1,
      textTranslateX: 0,
      textTranslateY: 0,
      textClipLeftPct: 0,
      textOpacity: 1,
      sloganTranslateY: 0,
      sloganOpacity: 1,
      shimmerProgress: 1,
      shimmerOpacity: 0,
      redCircleScale: 0,
      overlayOpacity: 1 - p,
    };
  }

  return {
    phase: 'done',
    logoTranslateX: 0,
    logoTranslateY: 0,
    logoScale: 1,
    logoOpacity: 1,
    textTranslateX: 0,
    textTranslateY: 0,
    textClipLeftPct: 0,
    textOpacity: 1,
    sloganTranslateY: 0,
    sloganOpacity: 1,
    shimmerProgress: 1,
    shimmerOpacity: 0,
    redCircleScale: 0,
    overlayOpacity: 0,
  };
}

/**
 * Skrip inline sinkron di <head> untuk mencegah flash halaman utama sebelum
 * komponen SplashScreen ter-mount saat tab/aplikasi pertama kali dibuka.
 * Tidak aktif saat halaman di-refresh atau diberi ?autostart=1.
 */
export function buildSplashInitScriptCode(): string {
  return `(function(){try{var s=new URLSearchParams(window.location.search||'');if(s.get('splash')==='1'){document.documentElement.classList.add(${JSON.stringify(SPLASH_PENDING_CLASS)});return;}if(s.get('autostart')==='1')return;var c=document.cookie||'';if(new RegExp('(?:^|;\\s*)${SPLASH_COOKIE_NAME}=1(?:;|$)').test(c))return;if(window.sessionStorage&&window.sessionStorage.getItem(${JSON.stringify(SPLASH_STORAGE_KEY)})==='1')return;document.documentElement.classList.add(${JSON.stringify(SPLASH_PENDING_CLASS)});}catch(e){}})();`;
}
