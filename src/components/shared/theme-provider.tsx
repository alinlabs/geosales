import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  buildThemeCookieString,
  buildThemeInitScriptCode,
  DEFAULT_RESOLVED_THEME,
  parseThemePreference,
  readThemeCookie,
  resolveInitialThemeFromSources,
  resolveThemePreference,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/tema/theme-logic';
import { cn } from '@/lib/utilitas/cn';

export { readThemeCookie, type ResolvedTheme, type ThemePreference };

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isHttpsContext(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'https:' ||
    window.location.hostname.toLowerCase().endsWith('.run.app')
  );
}

function writeThemeCookie(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = buildThemeCookieString(resolved, {
      isHttps: isHttpsContext(),
    });
  } catch {
    // Abaikan jika browser memblokir cookie
  }
}

function readStoredThemePreference(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredThemePreference(next: ThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return DEFAULT_RESOLVED_THEME;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
}

const THEME_INIT_SCRIPT_CODE = buildThemeInitScriptCode();

export function ThemeInitScript() {
  return (
    <script
      dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT_CODE }}
    />
  );
}

export function ThemeProvider({
  children,
  initialTheme = DEFAULT_RESOLVED_THEME,
}: {
  children: ReactNode;
  initialTheme?: ResolvedTheme;
}) {
  const [preference, setPreferenceState] =
    useState<ThemePreference>(initialTheme);
  const [resolvedTheme, setResolvedTheme] =
    useState<ResolvedTheme>(initialTheme);

  const syncFromBrowserSources = useCallback(() => {
    const resolvedState = resolveInitialThemeFromSources({
      storedPreference: readStoredThemePreference(),
      cookieHeader: typeof document !== 'undefined' ? document.cookie : null,
      systemTheme: getSystemTheme(),
      fallback: initialTheme,
    });
    setPreferenceState(resolvedState.preference);
    setResolvedTheme(resolvedState.resolvedTheme);
    applyThemeToDocument(resolvedState.resolvedTheme);
    writeThemeCookie(resolvedState.resolvedTheme);
  }, [initialTheme]);

  useEffect(() => {
    syncFromBrowserSources();

    const mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      const currentStored = parseThemePreference(readStoredThemePreference());
      if (currentStored === 'system') {
        const sys = getSystemTheme();
        setResolvedTheme(sys);
        applyThemeToDocument(sys);
        writeThemeCookie(sys);
      }
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === null || event.key === THEME_STORAGE_KEY) {
        syncFromBrowserSources();
      }
    };

    const handlePageShow = () => {
      syncFromBrowserSources();
    };

    mediaQuery?.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      mediaQuery?.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [syncFromBrowserSources]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    writeStoredThemePreference(next);
    const resolved = resolveThemePreference(next, getSystemTheme());
    setResolvedTheme(resolved);
    applyThemeToDocument(resolved);
    writeThemeCookie(resolved);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ResolvedTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setPreference(next);
  }, [resolvedTheme, setPreference]);

  const value = useMemo(
    () => ({ preference, resolvedTheme, setPreference, toggleTheme }),
    [preference, resolvedTheme, setPreference, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme harus digunakan di dalam ThemeProvider');
  }
  return ctx;
}

export function ThemeToggle({
  className,
  tone = 'default',
}: {
  className?: string;
  tone?: 'default' | 'onRed';
}) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const label = isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      data-testid="theme-toggle"
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center rounded-md bg-transparent shrink-0 cursor-pointer transition-colors',
        tone === 'onRed'
          ? 'text-white hover:bg-white/15 hover:text-white'
          : 'text-[var(--warna-aksen-emas)] hover:bg-[var(--warna-permukaan-sekunder)]/50 hover:text-[var(--warna-aksen-emas-hover)]',
        className,
      )}
    >
      {isDark ? (
        <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : (
        <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
      )}
    </button>
  );
}
