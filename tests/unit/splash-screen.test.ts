import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSplashInitScriptCode,
  computeFullViewportCircleRadiusPx,
  computeSplashFrame,
  hasSplashSeenCookie,
  markSplashScreenSeen,
  resolveSplashCookieDomain,
  resolveSplashTargetAppearance,
  shouldShowSplashScreen,
  SPLASH_COOKIE_NAME,
  SPLASH_PENDING_CLASS,
  SPLASH_SLOGAN,
  SPLASH_STORAGE_KEY,
  SPLASH_TIMELINE,
  type SplashStorageLike,
} from '../../src/lib/utilitas/splash-screen';

function createMemoryStorage(initial: Record<string, string> = {}): SplashStorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('splash screen shows on fresh open and skips on refresh within the same session', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldShowSplashScreen({ storage, search: '' }), true);

  markSplashScreenSeen(storage);
  assert.equal(storage.getItem(SPLASH_STORAGE_KEY), '1');
  assert.equal(shouldShowSplashScreen({ storage, search: '' }), false);
});

test('splash screen skips when ?autostart=1 is present or storage is unavailable/blocked', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldShowSplashScreen({ storage, search: '?autostart=1' }), false);
  assert.equal(shouldShowSplashScreen({ storage: null, search: '' }), false);

  const throwingStorage: SplashStorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('SecurityError');
    },
  };
  assert.equal(shouldShowSplashScreen({ storage: throwingStorage, search: '' }), false);
  assert.doesNotThrow(() => markSplashScreenSeen(throwingStorage));
});

test('inline splash init script checks sessionStorage, shared cookie, and autostart safely', () => {
  const code = buildSplashInitScriptCode();
  assert.match(code, new RegExp(SPLASH_STORAGE_KEY));
  assert.match(code, new RegExp(SPLASH_COOKIE_NAME));
  assert.match(code, new RegExp(SPLASH_PENDING_CLASS));
  assert.match(code, /autostart/);
  assert.match(code, /sessionStorage/);
  assert.match(code, /document\.cookie/);
});

test('splash screen skips across subdomains when shared session cookie is already set', () => {
  assert.equal(resolveSplashCookieDomain('geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSplashCookieDomain('admin.geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSplashCookieDomain('sales.geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSplashCookieDomain('login.geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSplashCookieDomain('localhost'), null);
  assert.equal(resolveSplashCookieDomain('127.0.0.1'), null);

  assert.equal(hasSplashSeenCookie(`${SPLASH_COOKIE_NAME}=1`), true);
  assert.equal(hasSplashSeenCookie(`foo=bar; ${SPLASH_COOKIE_NAME}=1; baz=1`), true);
  assert.equal(hasSplashSeenCookie(`${SPLASH_COOKIE_NAME}=0`), false);
  assert.equal(hasSplashSeenCookie(''), false);

  const emptyStorage = createMemoryStorage();
  assert.equal(
    shouldShowSplashScreen({
      storage: emptyStorage,
      cookie: `${SPLASH_COOKIE_NAME}=1`,
      search: '',
    }),
    false,
  );
  assert.equal(
    shouldShowSplashScreen({
      storage: emptyStorage,
      cookie: '',
      search: '',
    }),
    true,
  );
});

test('splash timeline uses All In One Sales Solution, stacks logo above text, waits 2s with shimmer, and holds 1s on white', () => {
  assert.equal(SPLASH_SLOGAN, 'All In One Sales Solution');
  assert.ok(SPLASH_TIMELINE.stackUpEndMs > SPLASH_TIMELINE.revealLeftEndMs);

  const lockupWaitDuration =
    SPLASH_TIMELINE.lockupHoldEndMs - SPLASH_TIMELINE.stackUpEndMs;
  assert.equal(lockupWaitDuration, 2000);

  assert.ok(SPLASH_TIMELINE.shimmerStartMs >= SPLASH_TIMELINE.stackUpEndMs);
  assert.ok(SPLASH_TIMELINE.shimmerEndMs <= SPLASH_TIMELINE.lockupHoldEndMs);
  assert.ok(SPLASH_TIMELINE.shimmerEndMs > SPLASH_TIMELINE.shimmerStartMs);

  const whiteHoldDuration =
    SPLASH_TIMELINE.whiteHoldEndMs - SPLASH_TIMELINE.wipeToWhiteEndMs;
  assert.equal(whiteHoldDuration, 1000);
  assert.ok(SPLASH_TIMELINE.exitEndMs > SPLASH_TIMELINE.whiteHoldEndMs);
});

test('full viewport circle radius covers every corner on desktop, ultrawide, and mobile', () => {
  for (const [w, h] of [
    [1280, 800],
    [2560, 1080],
    [390, 844],
  ] as const) {
    const r = computeFullViewportCircleRadiusPx(w, h);
    const cornerDist = Math.hypot(w / 2, h / 2);
    assert.ok(r > cornerDist, `radius ${r} must exceed corner dist ${cornerDist} for ${w}x${h}`);
  }
});

test('splash frame math handles glide reveal without overlap, stack_up with slogan, shimmer, oversized circle wipe, and white hold', () => {
  const geometry = {
    logoWidth: 112,
    textWidth: 280,
    gap: 22,
    heroScale: 1.55,
    inlineLogoScale: 0.65,
    logoHorizOffsetY: 56,
    textHorizOffsetY: -36,
  };
  const inlineLogoWidth = geometry.logoWidth * geometry.inlineLogoScale;
  const textHorizX = (inlineLogoWidth + geometry.gap) / 2;
  const textLeft = textHorizX - geometry.textWidth / 2;

  // Center start on full red circle
  const start = computeSplashFrame(0, geometry);
  assert.equal(start.phase, 'center_in');
  assert.equal(start.logoTranslateX, 0);
  assert.equal(start.logoTranslateY, geometry.logoHorizOffsetY);
  assert.equal(start.textClipLeftPct, 100);
  assert.equal(start.sloganOpacity, 0);
  assert.equal(start.redCircleScale, 1);

  // Mid center hold
  const centerHold = computeSplashFrame(520, geometry);
  assert.equal(centerHold.phase, 'center_hold');
  assert.equal(centerHold.logoScale, geometry.heroScale);
  assert.equal(centerHold.logoOpacity, 1);

  // During horizontal glide left: logo right edge never overlaps revealed letters
  for (
    let t = SPLASH_TIMELINE.shrinkToRightEndMs;
    t <= SPLASH_TIMELINE.revealLeftEndMs;
    t += 70
  ) {
    const f = computeSplashFrame(t, geometry);
    const logoRight = f.logoTranslateX + inlineLogoWidth / 2;
    const textRevealX = textLeft + (f.textClipLeftPct / 100) * geometry.textWidth;
    assert.ok(
      textRevealX - logoRight >= -0.001,
      `at t=${t}ms textRevealX (${textRevealX}) should stay >= logoRight (${logoRight})`,
    );
    assert.equal(f.sloganOpacity, 0);
  }

  // During stack_up: logo rises toward Y=0, text glides toward X=0/Y=0, slogan fades in
  const stackMid = computeSplashFrame(
    (SPLASH_TIMELINE.revealLeftEndMs + SPLASH_TIMELINE.stackUpEndMs) / 2,
    geometry,
  );
  assert.equal(stackMid.phase, 'stack_up');
  assert.ok(stackMid.logoTranslateY < geometry.logoHorizOffsetY && stackMid.logoTranslateY > 0);
  assert.ok(stackMid.textTranslateX < textHorizX && stackMid.textTranslateX > 0);
  assert.ok(stackMid.sloganOpacity > 0 && stackMid.sloganOpacity < 1);

  // Stacked centered hold with single left-to-right shimmer sweep during the 2-second wait
  const shimmerMid = computeSplashFrame(
    (SPLASH_TIMELINE.shimmerStartMs + SPLASH_TIMELINE.shimmerEndMs) / 2,
    geometry,
  );
  assert.equal(shimmerMid.phase, 'lockup_hold');
  assert.equal(shimmerMid.logoTranslateX, 0);
  assert.equal(shimmerMid.logoTranslateY, 0);
  assert.equal(shimmerMid.textTranslateX, 0);
  assert.equal(shimmerMid.textTranslateY, 0);
  assert.equal(shimmerMid.logoScale, 1);
  assert.equal(shimmerMid.sloganOpacity, 1);
  assert.equal(shimmerMid.redCircleScale, 1);
  assert.ok(shimmerMid.shimmerOpacity > 0.9);
  assert.ok(shimmerMid.shimmerProgress > 0.4 && shimmerMid.shimmerProgress < 0.6);

  // Circular wipe shrinks red circle from 1 to 0
  const wipeMid = computeSplashFrame(
    (SPLASH_TIMELINE.lockupHoldEndMs + SPLASH_TIMELINE.wipeToWhiteEndMs) / 2,
    geometry,
  );
  assert.equal(wipeMid.phase, 'wipe_white');
  assert.ok(wipeMid.redCircleScale > 0 && wipeMid.redCircleScale < 1);

  // Full 1-second hold on white background with stacked red lockup
  const whiteHold = computeSplashFrame(SPLASH_TIMELINE.wipeToWhiteEndMs + 200, geometry);
  assert.equal(whiteHold.phase, 'white_hold');
  assert.equal(whiteHold.redCircleScale, 0);
  assert.equal(whiteHold.overlayOpacity, 1);
  assert.equal(whiteHold.logoTranslateX, 0);
  assert.equal(whiteHold.logoTranslateY, 0);
  assert.equal(whiteHold.textTranslateX, 0);
  assert.equal(whiteHold.textTranslateY, 0);
  assert.equal(whiteHold.sloganOpacity, 1);

  // Done state
  const done = computeSplashFrame(SPLASH_TIMELINE.exitEndMs + 50, geometry);
  assert.equal(done.phase, 'done');
  assert.equal(done.overlayOpacity, 0);
});

test('splash target appearance flips to red-on-white in light mode and stays white-on-black in dark mode', () => {
  const light = resolveSplashTargetAppearance(false);
  assert.equal(light.theme, 'light');
  assert.equal(light.backgroundHex, '#ffffff');
  assert.equal(light.foregroundHex, '#dc0003');
  assert.equal(light.logoVariant, 'light');

  const dark = resolveSplashTargetAppearance(true);
  assert.equal(dark.theme, 'dark');
  assert.equal(dark.backgroundHex, '#000000');
  assert.equal(dark.foregroundHex, '#ffffff');
  assert.equal(dark.logoVariant, 'white');
});
