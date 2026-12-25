export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'gmg-theme';
export const THEME_COOKIE_MAX_AGE_SECONDS = 31536000;
export const DEFAULT_RESOLVED_THEME: ResolvedTheme = 'light';

export function parseThemePreference(raw: unknown): ThemePreference | null {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return null;
}

export function readThemeCookie(
  cookieHeader: string | null | undefined,
): ResolvedTheme | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) continue;
    const name = pair.slice(0, eqIndex).trim();
    if (name !== THEME_STORAGE_KEY) continue;
    const rawValue = pair.slice(eqIndex + 1).trim();
    if (rawValue === 'light' || rawValue === 'dark') {
      return rawValue;
    }
  }
  return null;
}

export function resolveThemePreference(
  preference: ThemePreference | null | undefined,
  systemTheme: ResolvedTheme = DEFAULT_RESOLVED_THEME,
): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  if (preference === 'system') {
    return systemTheme;
  }
  return DEFAULT_RESOLVED_THEME;
}

export function resolveInitialThemeFromSources(sources: {
  storedPreference?: string | null;
  cookieHeader?: string | null;
  systemTheme?: ResolvedTheme;
  fallback?: ResolvedTheme;
}): { preference: ThemePreference; resolvedTheme: ResolvedTheme } {
  const systemTheme = sources.systemTheme ?? DEFAULT_RESOLVED_THEME;
  const fallback = sources.fallback ?? DEFAULT_RESOLVED_THEME;
  const stored = parseThemePreference(sources.storedPreference);
  if (stored) {
    return {
      preference: stored,
      resolvedTheme: resolveThemePreference(stored, systemTheme),
    };
  }

  const fromCookie = readThemeCookie(sources.cookieHeader);
  if (fromCookie) {
    return {
      preference: fromCookie,
      resolvedTheme: fromCookie,
    };
  }

  return {
    preference: fallback,
    resolvedTheme: fallback,
  };
}

export function buildThemeCookieString(
  resolved: ResolvedTheme,
  options?: { isHttps?: boolean; maxAgeSeconds?: number },
): string {
  const maxAge = options?.maxAgeSeconds ?? THEME_COOKIE_MAX_AGE_SECONDS;
  const base = `${THEME_STORAGE_KEY}=${resolved}; Path=/; Max-Age=${maxAge}`;
  return options?.isHttps
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
}

export function buildThemeInitScriptCode(): string {
  return `(() => {
  try {
    var key = '${THEME_STORAGE_KEY}';
    var stored = null;
    try {
      stored = window.localStorage.getItem(key);
    } catch (e) {}
    var cookieVal = null;
    try {
      var pairs = (document.cookie || '').split(';');
      for (var i = 0; i < pairs.length; i++) {
        var pair = pairs[i];
        var eq = pair.indexOf('=');
        if (eq < 0) continue;
        if (pair.slice(0, eq).trim() === key) {
          var v = pair.slice(eq + 1).trim();
          if (v === 'light' || v === 'dark') {
            cookieVal = v;
            break;
          }
        }
      }
    } catch (e) {}
    var pref = (stored === 'light' || stored === 'dark' || stored === 'system')
      ? stored
      : (cookieVal || 'light');
    var sysDark = false;
    try {
      sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) {}
    var resolved = pref === 'system' ? (sysDark ? 'dark' : 'light') : pref;
    var root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolved);
    root.style.colorScheme = resolved;
    if (cookieVal !== resolved) {
      var host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
      var isHttps = (window.location && window.location.protocol === 'https:') || host.endsWith('.run.app');
      var base = key + '=' + resolved + '; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE_SECONDS}';
      document.cookie = isHttps ? (base + '; Secure; SameSite=None; Partitioned') : (base + '; SameSite=Lax');
    }
  } catch (e) {}
})();`;
}
