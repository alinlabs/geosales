import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Eye, EyeOff, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useRouteLoaderData } from 'react-router';
import {
  Alert,
  AuthLayout,
  BrandLogo,
  Input,
  PWAInstallButton,
} from '@/components';
import type { HostRole } from '@/lib/keamanan/admin-host';
import {
  sanitizeAdminLoginTarget,
  type AuthPortalMode,
} from '@/lib/keamanan/admin-route-guard';
import { resolveLoginInstallAppKey } from '@/lib/pwa/install-state';
import { ensureDevSandboxSeeded } from '@/lib/dev-sandbox/idb-store';
import {
  isTempDevSandboxUser,
  setDevSandboxSession,
  type DevSandboxUser,
} from '@/lib/dev-sandbox/sandbox-config';
import {
  installAdminFetchAuthBridge,
  storeClientAdminToken,
} from '@/lib/keamanan/admin-session-client';
import { MIN_ADMIN_PASSWORD_LENGTH } from '@/lib/keamanan/admin-permissions';
import {
  createEmptyOtp,
  isOtpComplete,
  isValidOtpEmail,
  OTP_LENGTH,
  pasteOtpValue,
  updateOtpDigit,
} from '@/lib/keamanan/otp-input';

export interface AdminLoginViewProps {
  authMode?: AuthPortalMode;
  safeTarget: string | null;
  needsBootstrap: boolean;
  allowedRedirectHosts?: string[];
}

export function AdminLoginView({
  authMode = 'all',
  safeTarget,
  needsBootstrap,
  allowedRedirectHosts,
}: AdminLoginViewProps) {
  const navigate = useNavigate();
  const rootData = useRouteLoaderData<{ hostRole?: HostRole }>('root');
  const hostRole = rootData?.hostRole;
  const [viewMode, setViewMode] = useState<'login' | 'verify'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(() => createEmptyOtp());
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const isVerifyMode = viewMode === 'verify';
  const loginInstallAppKey = resolveLoginInstallAppKey(authMode, hostRole);

  function focusOtpBox(index: number) {
    const safeIdx = Math.max(0, Math.min(index, OTP_LENGTH - 1));
    window.requestAnimationFrame(() => {
      otpRefs.current[safeIdx]?.focus();
      otpRefs.current[safeIdx]?.select();
    });
  }

  function enterVerifyMode() {
    setErrorMsg(null);
    setInfoMsg(null);
    setOtpSent(false);
    setOtpDigits(createEmptyOtp());
    if (!resetEmail && identifier.includes('@')) {
      setResetEmail(identifier.trim());
    }
    setViewMode('verify');
  }

  function returnToLoginMode() {
    setErrorMsg(null);
    setInfoMsg(null);
    setOtpSent(false);
    setOtpDigits(createEmptyOtp());
    setViewMode('login');
  }

  function handleOtpChange(index: number, rawValue: string) {
    setErrorMsg(null);
    const { digits, nextFocusIndex } = updateOtpDigit(otpDigits, index, rawValue);
    setOtpDigits(digits);
    if (rawValue.replace(/\D/g, '').length > 0 && nextFocusIndex !== index) {
      focusOtpBox(nextFocusIndex);
    }
  }

  function handleOtpKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !otpDigits[index] && index > 0) {
      event.preventDefault();
      focusOtpBox(index - 1);
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusOtpBox(index - 1);
      return;
    }
    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      focusOtpBox(index + 1);
    }
  }

  function handleOtpPaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    setErrorMsg(null);
    const pastedText = event.clipboardData.getData('text');
    const { digits, nextFocusIndex } = pasteOtpValue(otpDigits, index, pastedText);
    setOtpDigits(digits);
    focusOtpBox(nextFocusIndex);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (isVerifyMode) {
      if (!isValidOtpEmail(resetEmail)) {
        setErrorMsg('Masukkan alamat email yang valid.');
        return;
      }
      if (!otpSent) {
        setOtpSent(true);
        setOtpDigits(createEmptyOtp());
        setInfoMsg('Masukkan 4 digit kode OTP untuk verifikasi akun Anda.');
        focusOtpBox(0);
        return;
      }
      if (!isOtpComplete(otpDigits)) {
        setErrorMsg(`Lengkapi ${OTP_LENGTH} digit kode OTP terlebih dahulu.`);
        return;
      }
      setErrorMsg(
        'Layanan pengiriman dan verifikasi OTP email belum dikonfigurasi pada server. Hubungi administrator untuk reset kata sandi.',
      );
      return;
    }

    if (needsBootstrap && password.length < MIN_ADMIN_PASSWORD_LENGTH) {
      setErrorMsg(
        `Kata sandi minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const derivedNama =
        identifier
          .split('@')[0]
          ?.replace(/[._-]+/g, ' ')
          .trim() || 'Super Admin';

      const response = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'GMG-Admin-Client',
        },
        body: JSON.stringify(
          needsBootstrap
            ? {
                intent: 'bootstrap',
                nama: derivedNama,
                email: identifier,
                identifier,
                password,
                authMode,
                target: safeTarget ?? undefined,
              }
            : {
                intent: 'login',
                identifier,
                email: identifier,
                password,
                authMode,
                target: safeTarget ?? undefined,
              },
        ),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        sessionToken?: string;
        redirectTo?: string;
        user?: {
          id?: string;
          email?: string;
          nama?: string;
          username?: string;
          mitraId?: string;
          namaMitra?: string;
          kodeMitra?: string;
          role?: string;
        };
      } | null;

      if (!response.ok || !payload?.ok) {
        setErrorMsg(
          payload?.message ?? 'Autentikasi gagal. Periksa kembali data Anda.',
        );
        return;
      }

      installAdminFetchAuthBridge();
      storeClientAdminToken(payload.sessionToken);
      if (isTempDevSandboxUser(payload.user)) {
        setDevSandboxSession(payload.user as DevSandboxUser);
        await ensureDevSandboxSeeded().catch(() => {});
      } else {
        setDevSandboxSession(null);
      }
      const fallbackHome = payload.user?.role === 'sales' ? '/sales' : '/admin';
      const rawRedirect = (payload.redirectTo ?? '').trim();
      if (rawRedirect.startsWith('https://')) {
        try {
          const destUrl = new URL(rawRedirect);
          const host = destUrl.hostname.toLowerCase();
          const isConfiguredHost = Boolean(
            allowedRedirectHosts?.some((allowed) => {
              const clean = allowed.toLowerCase();
              return host === clean || host === `www.${clean}`;
            }),
          );
          if (
            isConfiguredHost ||
            host === 'geosales.my.id' ||
            host.endsWith('.geosales.my.id')
          ) {
            window.location.assign(destUrl.toString());
            return;
          }
        } catch {
          // fallback to same-origin path below
        }
      }
      const isSafeCleanRelativePath =
        rawRedirect.startsWith('/') &&
        !rawRedirect.startsWith('//') &&
        !rawRedirect.startsWith('/login') &&
        !rawRedirect.includes('\\') &&
        !/\.[a-z0-9]{1,8}($|[?#])/i.test(rawRedirect);
      const sanitizedTarget = sanitizeAdminLoginTarget(rawRedirect);
      if (isSafeCleanRelativePath && !sanitizedTarget) {
        window.location.assign(rawRedirect);
        return;
      }
      const safeRedirect = sanitizedTarget ?? safeTarget ?? fallbackHome;
      if (
        (hostRole === 'sales' || hostRole === 'admin' || hostRole === 'developer') &&
        safeRedirect.startsWith(`/${hostRole}`)
      ) {
        const suffix = safeRedirect.slice(`/${hostRole}`.length);
        const cleanHostPath = !suffix
          ? '/'
          : suffix.startsWith('/')
            ? suffix
            : `/${suffix}`;
        window.location.assign(cleanHostPath);
        return;
      }
      navigate(safeRedirect, { replace: true });
    } catch {
      setErrorMsg('Koneksi ke server autentikasi gagal. Coba beberapa saat lagi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout layoutMode="split" showBackLink={false}>
      <div className="flex flex-1 flex-col justify-between lg:grid lg:flex-none lg:grid-cols-12 lg:items-center lg:gap-14">
        <section
          aria-label="Geo Mitra Sales"
          className="flex flex-1 flex-col items-center justify-center px-6 pt-8 pb-6 text-center sm:pt-12 sm:pb-8 lg:col-span-7 lg:flex-none lg:p-0"
        >
          <BrandLogo size="lg" brand="official" decorative className="h-12 w-12 sm:h-14 sm:w-14" />

          <h1 className="mx-auto mt-5 max-w-[18ch] text-[1.65rem] leading-[1.18] font-semibold tracking-[-0.025em] text-[var(--warna-teks-utama)] text-balance sm:mt-6 sm:text-3xl lg:mt-7 lg:text-[2.45rem]">
            Masuk ke Geo Mitra Sales.
          </h1>

          <p className="mx-auto mt-2.5 max-w-[44ch] text-sm leading-relaxed text-[var(--warna-teks-sekunder)] sm:mt-3.5 sm:text-[15px]">
            Gunakan username atau email terdaftar untuk melanjutkan.
          </p>
        </section>

        <section
          aria-labelledby="judul-login-admin"
          data-testid="login-bottom-sheet"
          className="w-full shrink-0 rounded-t-[28px] border-t border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-5 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_36px_rgba(20,23,26,0.08)] sm:px-8 sm:pt-8 lg:col-span-5 lg:ml-auto lg:mr-0 lg:max-w-[440px] lg:rounded-xl lg:border lg:p-8 lg:shadow-[var(--bayangan-elevated)]"
        >
          <h2
            id="judul-login-admin"
            className="text-center text-xl font-semibold tracking-tight text-[var(--warna-teks-utama)]"
          >
            {isVerifyMode ? 'Verifikasi Akun' : 'Masuk'}
          </h2>

          {errorMsg && (
            <Alert
              variant="error"
              className="mt-4 sm:mt-5"
              onDismiss={() => setErrorMsg(null)}
            >
              {errorMsg}
            </Alert>
          )}

          {infoMsg && !errorMsg && (
            <Alert
              variant="info"
              className="mt-4 sm:mt-5"
              onDismiss={() => setInfoMsg(null)}
            >
              {infoMsg}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5 sm:space-y-4">
            {isVerifyMode ? (
              <>
                <Input
                  label="Email"
                  name="resetEmail"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="send"
                />

                {otpSent && (
                  <div className="space-y-2 pt-0.5" data-testid="otp-section">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                        Kode OTP
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setOtpDigits(createEmptyOtp());
                          setInfoMsg('Masukkan 4 digit kode OTP untuk verifikasi akun Anda.');
                          focusOtpBox(0);
                        }}
                        className="text-xs font-medium text-[var(--warna-aksen-emas)] transition-colors hover:underline cursor-pointer"
                      >
                        Kirim ulang
                      </button>
                    </div>
                    <div
                      className="grid grid-cols-4 gap-3"
                      role="group"
                      aria-label="Input 4 digit kode OTP"
                    >
                      {otpDigits.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => {
                            otpRefs.current[index] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={OTP_LENGTH}
                          autoComplete={index === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Digit OTP ${index + 1}`}
                          data-testid={`otp-input-${index}`}
                          value={digit}
                          onChange={(e) => handleOtpChange(index, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(index, e)}
                          onPaste={(e) => handleOtpPaste(index, e)}
                          className="h-12 w-full rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-center text-lg font-semibold tabular-nums text-[var(--warna-teks-utama)] transition-colors outline-none hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)] sm:h-13"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <Input
                  label={needsBootstrap ? 'Email' : 'Username atau Email'}
                  name="identifier"
                  type={needsBootstrap ? 'email' : 'text'}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                />

                <Input
                  label="Kata Sandi"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  enterKeyHint="go"
                  labelAction={
                    !needsBootstrap ? (
                      <button
                        type="button"
                        onClick={enterVerifyMode}
                        className="inline-flex min-h-8 cursor-pointer items-center text-xs font-medium text-[var(--warna-aksen-emas)] transition-colors hover:underline sm:min-h-0"
                      >
                        Lupa kata sandi?
                      </button>
                    ) : undefined
                  }
                  rightAdornment={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? 'Sembunyikan kata sandi'
                          : 'Tampilkan kata sandi'
                      }
                      aria-pressed={showPassword}
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-[var(--warna-teks-muted)] transition-colors hover:text-[var(--warna-teks-utama)]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  }
                />
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--warna-aksen-emas-teks-atas)] transition-colors hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 sm:mt-2 sm:px-5"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : isVerifyMode ? (
                otpSent ? (
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                )
              ) : (
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
                </svg>
              )}
              <span>
                {isVerifyMode
                  ? otpSent
                    ? 'Verifikasi OTP'
                    : 'Kirim OTP'
                  : 'Masuk'}
              </span>
            </button>

            <div className="flex flex-col items-center gap-2 pt-0.5 text-center sm:pt-1">
              {!isVerifyMode && (
                <PWAInstallButton appKey={loginInstallAppKey} className="w-full" />
              )}
              {isVerifyMode ? (
                <button
                  type="button"
                  onClick={returnToLoginMode}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center px-3 text-[13px] font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] sm:min-h-9 sm:text-sm"
                >
                  Kembali ke Login
                </button>
              ) : hostRole === 'official' ? (
                <Link
                  to="/"
                  className="inline-flex min-h-10 items-center justify-center px-3 text-[13px] font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] sm:min-h-9 sm:text-sm"
                >
                  Tentang Kami
                </Link>
              ) : (
                <a
                  href="https://official.geosales.my.id"
                  className="inline-flex min-h-10 items-center justify-center px-3 text-[13px] font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] sm:min-h-9 sm:text-sm"
                >
                  Tentang Kami
                </a>
              )}
            </div>
          </form>
        </section>
      </div>
    </AuthLayout>
  );
}
