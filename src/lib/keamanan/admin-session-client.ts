import { tryHandleDevSandboxFetch } from '@/lib/dev-sandbox/sandbox-fetch';
import { logDiagError, logDiagWarn } from '@/lib/utilitas/dev-logger';

const CLIENT_SESSION_STORAGE_KEY = 'gmg_admin_session_token';
const CLIENT_SESSION_TOKEN_HEADER = 'x-gmg-admin-token';

declare global {
  interface Window {
    __gmgAdminFetchPatched?: boolean;
  }
}

function extractRequestPathname(input: RequestInfo | URL): string {
  try {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    if (typeof window !== 'undefined') {
      const parsed = new URL(rawUrl, window.location.origin);
      return parsed.pathname + parsed.search;
    }
    return rawUrl;
  } catch {
    return typeof input === 'string' ? input : 'unknown';
  }
}

function isObservableApiRequest(input: RequestInfo | URL): boolean {
  const path = extractRequestPathname(input);
  return path.startsWith('/api/') || path.includes('/api/');
}

function observeFailedApiResponse(
  method: string,
  input: RequestInfo | URL,
  response: Response,
  durationMs: number,
): void {
  if (
    response.ok ||
    response.status === 304 ||
    !isObservableApiRequest(input)
  ) {
    return;
  }
  const path = extractRequestPathname(input);
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    response
      .clone()
      .json()
      .then((payload: unknown) => {
        const obj =
          payload && typeof payload === 'object'
            ? (payload as Record<string, unknown>)
            : null;
        const code = typeof obj?.code === 'string' ? obj.code : undefined;
        const message =
          typeof obj?.message === 'string'
            ? obj.message
            : typeof obj?.pesan === 'string'
              ? obj.pesan
              : undefined;
        const diag =
          obj?.diag && typeof obj.diag === 'object'
            ? (obj.diag as Record<string, unknown>)
            : undefined;
        const logger = response.status >= 500 ? logDiagError : logDiagWarn;
        logger({
          scope: 'api-client',
          event: `http_${response.status}`,
          method,
          url: path,
          status: response.status,
          code,
          message:
            message ||
            `Permintaan ${method} ${path} gagal dengan status HTTP ${response.status}.`,
          durationMs,
          ...(diag ? { meta: diag } : {}),
        });
      })
      .catch(() => {
        logDiagWarn({
          scope: 'api-client',
          event: `http_${response.status}`,
          method,
          url: path,
          status: response.status,
          durationMs,
          message: `Permintaan ${method} ${path} gagal (HTTP ${response.status}, respons JSON tidak terbaca).`,
        });
      });
    return;
  }

  logDiagWarn({
    scope: 'api-client',
    event: `http_${response.status}`,
    method,
    url: path,
    status: response.status,
    durationMs,
    message: `Permintaan ${method} ${path} gagal dengan status HTTP ${response.status}.`,
  });
}

export function storeClientAdminToken(token: string | undefined | null): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    window.sessionStorage.setItem(CLIENT_SESSION_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota / restricted iframe storage errors cleanly
  }
}

export function getClientAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(CLIENT_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearClientAdminToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CLIENT_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function isSameOriginAdminRequestUrl(input: RequestInfo | URL): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const parsed = new URL(rawUrl, window.location.origin);
    if (parsed.origin !== window.location.origin) return false;
    if (
      parsed.pathname === '/admin' ||
      parsed.pathname.startsWith('/admin/') ||
      parsed.pathname.startsWith('/admin.') ||
      parsed.pathname === '/sales' ||
      parsed.pathname.startsWith('/sales/') ||
      parsed.pathname.startsWith('/sales.') ||
      parsed.pathname === '/developer' ||
      parsed.pathname.startsWith('/developer/') ||
      parsed.pathname.startsWith('/developer.') ||
      parsed.pathname.startsWith('/api/admin/') ||
      parsed.pathname.startsWith('/api/developer/')
    ) {
      return true;
    }
    const hostname = (window.location.hostname ?? '').toLowerCase();
    const metaHostRole =
      typeof document !== 'undefined'
        ? document
            .querySelector('meta[name="gmg-host-role"]')
            ?.getAttribute('content')
            ?.trim()
            .toLowerCase()
        : undefined;
    if (
      metaHostRole === 'sales' ||
      metaHostRole === 'admin' ||
      metaHostRole === 'developer' ||
      hostname.startsWith('admin.') ||
      hostname.startsWith('dev.') ||
      hostname === 'geosales.my.id' ||
      hostname === 'www.geosales.my.id'
    ) {
      return (
        !parsed.pathname.startsWith('/assets/') &&
        !parsed.pathname.startsWith('/build/') &&
        !parsed.pathname.startsWith('/gambar/') &&
        !parsed.pathname.startsWith('/_root') &&
        !parsed.pathname.startsWith('/__manifest') &&
        parsed.pathname !== '/favicon.ico' &&
        parsed.pathname !== '/api/app-version' &&
        parsed.pathname !== '/api/kontak'
      );
    }
    return false;
  } catch {
    return false;
  }
}

function buildAuthenticatedRequestArgs(
  input: RequestInfo | URL,
  init?: RequestInit,
): [RequestInfo | URL, RequestInit | undefined] {
  if (!isSameOriginAdminRequestUrl(input)) {
    return [input, init];
  }
  const token = getClientAdminToken();
  const nextCredentials: RequestCredentials | undefined =
    init?.credentials ??
    (input instanceof Request ? input.credentials : undefined) ??
    'same-origin';

  if (!token) {
    if (input instanceof Request) {
      return [
        input,
        init ? { ...init, credentials: nextCredentials } : undefined,
      ];
    }
    return [
      input,
      {
        ...init,
        credentials: nextCredentials,
      },
    ];
  }

  const mergedHeaders = new Headers(
    input instanceof Request ? input.headers : undefined,
  );
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      mergedHeaders.set(key, value);
    });
  }
  if (!mergedHeaders.has(CLIENT_SESSION_TOKEN_HEADER)) {
    mergedHeaders.set(CLIENT_SESSION_TOKEN_HEADER, token);
  }

  if (input instanceof Request) {
    const nextRequest = new Request(input, { headers: mergedHeaders });
    if (init && 'headers' in init) {
      const { headers: _omitted, ...restInit } = init;
      return [
        nextRequest,
        Object.keys(restInit).length > 0
          ? { ...restInit, credentials: nextCredentials }
          : { credentials: nextCredentials },
      ];
    }
    return [
      nextRequest,
      init ? { ...init, credentials: nextCredentials } : undefined,
    ];
  }
  return [
    input,
    {
      ...init,
      credentials: nextCredentials,
      headers: mergedHeaders,
    },
  ];
}

const RETRYABLE_GATEWAY_STATUSES = new Set([502, 503, 504]);
const DEFAULT_GATEWAY_RETRY_DELAYS_MS = [160, 420] as const;

export function isRetryableGatewayStatus(status: number): boolean {
  return RETRYABLE_GATEWAY_STATUSES.has(status);
}

export function isSafeIdempotentMethod(method: string | undefined): boolean {
  const normalized = (method ?? 'GET').trim().toUpperCase();
  return normalized === 'GET' || normalized === 'HEAD';
}

function resolveRequestMethod(
  input: RequestInfo | URL,
  init?: RequestInit,
): string {
  if (init?.method) return init.method;
  if (input instanceof Request) return input.method;
  return 'GET';
}

function resolveRequestSignal(
  input: RequestInfo | URL,
  init?: RequestInit,
): AbortSignal | undefined {
  if (init?.signal) return init.signal;
  if (input instanceof Request) return input.signal;
  return undefined;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.name === 'DOMException')
  );
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export async function fetchWithGatewayRetry(
  fetchImpl: typeof fetch,
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: {
    retryDelaysMs?: readonly number[];
  },
): Promise<Response> {
  const method = resolveRequestMethod(input, init);
  const signal = resolveRequestSignal(input, init);
  const canRetry = isSafeIdempotentMethod(method);
  const delays = options?.retryDelaysMs ?? DEFAULT_GATEWAY_RETRY_DELAYS_MS;
  const maxAttempts = canRetry ? delays.length + 1 : 1;

  const startedAt = Date.now();
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptInput =
      canRetry && input instanceof Request ? input.clone() : input;
    try {
      const response = await fetchImpl(attemptInput, init);
      if (
        !canRetry ||
        !isRetryableGatewayStatus(response.status) ||
        attempt === maxAttempts - 1 ||
        signal?.aborted ||
        isBrowserOffline()
      ) {
        observeFailedApiResponse(
          method.toUpperCase(),
          input,
          response,
          Date.now() - startedAt,
        );
        return response;
      }
    } catch (err) {
      const offline = isBrowserOffline();
      if (
        !canRetry ||
        attempt === maxAttempts - 1 ||
        signal?.aborted ||
        isAbortError(err) ||
        offline
      ) {
        if (!isAbortError(err) && !offline && isObservableApiRequest(input)) {
          logDiagError({
            scope: 'api-client',
            event: 'network_error',
            method: method.toUpperCase(),
            url: extractRequestPathname(input),
            durationMs: Date.now() - startedAt,
            message: err instanceof Error ? err.message : String(err),
          });
        }
        throw err;
      }
    }

    await waitWithAbort(delays[attempt] ?? 200, signal);
  }

  const finalResponse = await fetchImpl(input, init);
  observeFailedApiResponse(
    method.toUpperCase(),
    input,
    finalResponse,
    Date.now() - startedAt,
  );
  return finalResponse;
}

export function adminFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const [nextInput, nextInit] = buildAuthenticatedRequestArgs(input, init);
  // Prevent duplicate fetchWithGatewayRetry wrapping when global bridge is already installed
  if (typeof window !== 'undefined' && window.__gmgAdminFetchPatched) {
    return window.fetch(nextInput, nextInit);
  }
  if (typeof window !== 'undefined') {
    const winFetch = window.fetch.bind(window);
    return tryHandleDevSandboxFetch(nextInput, nextInit).then((sandboxRes) =>
      sandboxRes ?? fetchWithGatewayRetry(winFetch, nextInput, nextInit),
    );
  }
  return fetchWithGatewayRetry(fetch, nextInput, nextInit);
}

export function installAdminFetchAuthBridge(): void {
  if (typeof window === 'undefined') return;
  if (window.__gmgAdminFetchPatched) return;

  try {
    if (typeof window.fetch !== 'function') {
      window.__gmgAdminFetchPatched = true;
      return;
    }

    const originalFetch = window.fetch.bind(window);
    const wrappedFetch = function gmgAdminAuthFetch(
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> {
      const [nextInput, nextInit] = buildAuthenticatedRequestArgs(input, init);
      return tryHandleDevSandboxFetch(nextInput, nextInit).then((sandboxRes) =>
        sandboxRes ?? fetchWithGatewayRetry(originalFetch, nextInput, nextInit),
      );
    };

    const ownDesc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (ownDesc && !ownDesc.configurable) {
      if (ownDesc.writable) {
        window.fetch = wrappedFetch;
      }
      window.__gmgAdminFetchPatched = true;
      return;
    }

    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      configurable: true,
      writable: true,
      enumerable: ownDesc ? ownDesc.enumerable : true,
    });
    window.__gmgAdminFetchPatched = true;
  } catch {
    // Environments with locked getter-only window.fetch still retain session cookies
    window.__gmgAdminFetchPatched = true;
  }
}

export interface SyncAdminSessionResult {
  ok: boolean;
  status: number;
  workerLinked?: boolean;
  workerConfigured?: boolean;
  code?: string;
  message?: string;
}

export async function syncClientAdminSession(): Promise<SyncAdminSessionResult> {
  if (typeof window === 'undefined' || isBrowserOffline()) {
    return { ok: false, status: 0 };
  }
  try {
    const res = await adminFetch('/api/admin/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'GMG-Admin-Client',
      },
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => null)) as {
        code?: string;
        message?: string;
      } | null;
      return {
        ok: false,
        status: res.status,
        code: typeof errData?.code === 'string' ? errData.code : undefined,
        message:
          typeof errData?.message === 'string' ? errData.message : undefined,
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      sandbox?: boolean;
      token?: string;
      workerLinked?: boolean;
      workerConfigured?: boolean;
    };
    if (data.ok && typeof data.token === 'string' && data.token) {
      storeClientAdminToken(data.token);
      return {
        ok: true,
        status: res.status,
        workerLinked:
          typeof data.workerLinked === 'boolean' ? data.workerLinked : undefined,
        workerConfigured:
          typeof data.workerConfigured === 'boolean'
            ? data.workerConfigured
            : undefined,
      };
    }
    if (data.ok && data.sandbox) {
      return {
        ok: true,
        status: res.status,
        workerLinked: false,
        workerConfigured: false,
      };
    }
    return { ok: false, status: res.status };
  } catch {
    // Network error / offline: never clear active token or force logout
    return { ok: false, status: 0 };
  }
}

if (typeof window !== 'undefined') {
  installAdminFetchAuthBridge();
}

export { buildAuthenticatedRequestArgs };
