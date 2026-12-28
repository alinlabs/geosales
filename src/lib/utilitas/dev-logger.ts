const SENSITIVE_KEY_RE =
  /password|kata_?sandi|passphrase|secret|token|cookie|authorization|authheader|api_?key|private_?key|contentbase64|base64|signature|wtenc|bearer/i;

const REDACTED_VALUE = '[REDACTED]';

function sanitizeStringValue(value: string): string {
  // Never emit long bearer/session/base64-like strings verbatim
  if (/^Bearer\s+\S+/i.test(value)) {
    return 'Bearer [REDACTED]';
  }
  if (/^v2\.[A-Za-z0-9_-]{12,}\.[0-9a-f]{32,}$/i.test(value)) {
    return 'v2.[REDACTED]';
  }
  if (/^sesi_[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/i.test(value)) {
    return 'sesi_[REDACTED]';
  }
  if (value.length > 600) {
    return `${value.slice(0, 600)}… [truncated ${value.length} chars]`;
  }
  return value;
}

export function redactSensitiveData(input: unknown, depth = 0): unknown {
  if (depth > 5) return '[MAX_DEPTH]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') return sanitizeStringValue(input);
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (input instanceof Error) {
    return {
      name: input.name,
      message: sanitizeStringValue(input.message),
      ...(input.stack
        ? { stack: input.stack.split('\n').slice(0, 6).join('\n') }
        : {}),
    };
  }
  if (Array.isArray(input)) {
    return input.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] =
          val === undefined || val === null || val === ''
            ? val
            : REDACTED_VALUE;
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out;
  }
  return String(input);
}

export interface DiagLogEntry {
  scope: string;
  event: string;
  status?: number;
  code?: string;
  message?: string;
  method?: string;
  url?: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

function buildPayload(
  level: 'info' | 'warn' | 'error',
  entry: DiagLogEntry,
): Record<string, unknown> {
  return {
    ts: new Date().toISOString(),
    level,
    scope: entry.scope,
    event: entry.event,
    ...(entry.method ? { method: entry.method } : {}),
    ...(entry.url ? { url: sanitizeStringValue(entry.url) } : {}),
    ...(entry.status !== undefined ? { status: entry.status } : {}),
    ...(entry.code ? { code: entry.code } : {}),
    ...(entry.message ? { message: sanitizeStringValue(entry.message) } : {}),
    ...(entry.durationMs !== undefined ? { durationMs: entry.durationMs } : {}),
    ...(entry.meta ? { meta: redactSensitiveData(entry.meta) } : {}),
  };
}

export function logDiagError(entry: DiagLogEntry): void {
  const prefix = `[GMG-DIAG][${entry.scope}] ${entry.event}`;
  const payload = buildPayload('error', entry);
  console.error(prefix, payload);
}

export function logDiagWarn(entry: DiagLogEntry): void {
  const prefix = `[GMG-DIAG][${entry.scope}] ${entry.event}`;
  const payload = buildPayload('warn', entry);
  console.warn(prefix, payload);
}

export function logDiagInfo(entry: DiagLogEntry): void {
  const prefix = `[GMG-DIAG][${entry.scope}] ${entry.event}`;
  const payload = buildPayload('info', entry);
  console.info(prefix, payload);
}

export type SessionTokenFormat =
  | 'v2'
  | 'legacy'
  | 'worker3part'
  | 'unknown'
  | 'none';

export function classifyTokenFormat(token: string | null | undefined): SessionTokenFormat {
  const trimmed = String(token ?? '').trim();
  if (!trimmed) return 'none';
  if (trimmed.startsWith('v2.')) return 'v2';
  if (trimmed.startsWith('sesi_') && trimmed.split('.').length === 3) {
    return 'worker3part';
  }
  const parts = trimmed.split('.');
  if (
    parts.length === 2 &&
    /^[0-9a-f]{64}$/i.test(parts[0] ?? '') &&
    /^[0-9a-f]{64}$/i.test(parts[1] ?? '')
  ) {
    return 'legacy';
  }
  return 'unknown';
}

export function diagnoseRequestAuthHeaders(request: Request): {
  hasCookieHeader: boolean;
  hasSessionCookie: boolean;
  hasAdminTokenHeader: boolean;
  hasAuthBearer: boolean;
  cookieTokenFormat: SessionTokenFormat;
  headerTokenFormat: SessionTokenFormat;
  bearerTokenFormat: SessionTokenFormat;
  origin: string | null;
  referer: string | null;
  secFetchSite: string | null;
  secFetchDest: string | null;
} {
  const cookieHeader = request.headers.get('cookie') ?? '';
  let sessionCookieValue: string | null = null;
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const key = part.slice(0, eq).trim();
      if (key === 'gmg_admin_session') {
        const raw = part.slice(eq + 1).trim();
        try {
          sessionCookieValue = decodeURIComponent(raw);
        } catch {
          sessionCookieValue = raw;
        }
        break;
      }
    }
  }

  const adminHeader = request.headers.get('x-gmg-admin-token')?.trim() ?? '';
  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  const hasAuthBearer = /^Bearer\s+/i.test(authHeader);
  const bearerValue = hasAuthBearer
    ? authHeader.replace(/^Bearer\s+/i, '').trim()
    : '';

  return {
    hasCookieHeader: Boolean(cookieHeader),
    hasSessionCookie: Boolean(sessionCookieValue),
    hasAdminTokenHeader: Boolean(adminHeader),
    hasAuthBearer,
    cookieTokenFormat: classifyTokenFormat(sessionCookieValue),
    headerTokenFormat: classifyTokenFormat(adminHeader),
    bearerTokenFormat: classifyTokenFormat(bearerValue),
    origin: request.headers.get('origin'),
    referer: request.headers.get('referer'),
    secFetchSite: request.headers.get('sec-fetch-site'),
    secFetchDest: request.headers.get('sec-fetch-dest'),
  };
}
