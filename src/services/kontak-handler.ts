import crypto from 'node:crypto';
import {
  type KontakFieldErrors,
  validateKontakSubmission,
} from '@/lib/validasi/kontak';
import {
  type EmailNotificationResult,
  kirimNotifikasiProspekServer,
} from '@/services/email-notifier';
import {
  getProspekRepository,
  type ProspekRepository,
} from '@/services/prospek-repository';
import {
  DuplicateSubmissionGuard,
  SlidingWindowRateLimiter,
} from '@/services/rate-limit';
import { getRepository } from '@/services/repository';
import type { Layanan, ModePenyimpananProspek } from '@/types/domain';

export interface KontakApiResponseBody {
  ok: boolean;
  code:
    | 'TERKIRIM'
    | 'VALIDASI_GAGAL'
    | 'SPAM_TERDETEKSI'
    | 'TERLALU_BANYAK_PERMINTAAN'
    | 'DUPLIKAT'
    | 'ORIGIN_DITOLAK'
    | 'METODE_TIDAK_DIIZINKAN'
    | 'PAYLOAD_TERLALU_BESAR'
    | 'KESALAHAN_SERVER';
  message: string;
  fieldErrors?: KontakFieldErrors;
  id?: string;
  waktuMasukIso?: string;
  layananNama?: string;
  modePenyimpanan?: ModePenyimpananProspek | 'd1_unconfigured';
  notifikasiEmail?: EmailNotificationResult['alasan'];
}

export interface KontakHandlerDependencies {
  rateLimiter: SlidingWindowRateLimiter;
  duplicateGuard: DuplicateSubmissionGuard;
  getLayananPublik: () => Promise<Layanan[]>;
  prospekRepo: ProspekRepository;
  notifyServer: typeof kirimNotifikasiProspekServer;
}

const defaultRateLimiter = new SlidingWindowRateLimiter(5, 10 * 60 * 1000);
const defaultDuplicateGuard = new DuplicateSubmissionGuard(5 * 60 * 1000);

function getDefaultDependencies(): KontakHandlerDependencies {
  const contentRepo = getRepository();
  return {
    rateLimiter: defaultRateLimiter,
    duplicateGuard: defaultDuplicateGuard,
    getLayananPublik: () => contentRepo.listLayananPublik(),
    prospekRepo: getProspekRepository(),
    notifyServer: kirimNotifikasiProspekServer,
  };
}

export function resetKontakGuardsForTest(): void {
  defaultRateLimiter.reset();
  defaultDuplicateGuard.reset();
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local-client';
}

function normalizeHost(rawHost: string): string {
  const clean = rawHost.trim().toLowerCase();
  if (clean.endsWith(':443')) return clean.slice(0, -4);
  if (clean.endsWith(':80')) return clean.slice(0, -3);
  return clean;
}

function addHostCandidates(set: Set<string>, raw: string | null | undefined): void {
  if (!raw) return;
  for (const part of raw.split(',')) {
    const clean = normalizeHost(part);
    if (!clean) continue;
    set.add(clean);
    if (clean.startsWith('www.')) {
      set.add(clean.slice(4));
    } else if (
      !clean.startsWith('localhost') &&
      !clean.startsWith('127.') &&
      !clean.startsWith('[::1]') &&
      !/^\d+\.\d+\.\d+\.\d+(?::\d+)?$/.test(clean)
    ) {
      set.add(`www.${clean}`);
    }
  }
}

export function verifySameOriginRequest(request: Request): boolean {
  const trustedHosts = new Set<string>();
  addHostCandidates(trustedHosts, request.headers.get('x-forwarded-host'));
  addHostCandidates(trustedHosts, request.headers.get('host'));

  if (trustedHosts.size === 0) {
    try {
      addHostCandidates(trustedHosts, new URL(request.url).host);
    } catch {
      return false;
    }
  }

  if (trustedHosts.size === 0) {
    return false;
  }

  const originHeader = request.headers.get('origin')?.trim();
  if (originHeader) {
    try {
      return trustedHosts.has(normalizeHost(new URL(originHeader).host));
    } catch {
      return false;
    }
  }

  const refererHeader = request.headers.get('referer')?.trim();
  if (refererHeader) {
    try {
      return trustedHosts.has(normalizeHost(new URL(refererHeader).host));
    } catch {
      return false;
    }
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'same-origin') {
    return true;
  }

  return false;
}

async function parseSubmissionBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  const rawText = await request.text();
  if (rawText.length > 16_384) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }

  if (contentType.includes('application/json')) {
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(rawText);
    const obj: Record<string, unknown> = {};
    for (const [key, val] of params.entries()) {
      obj[key] = val;
    }
    return obj;
  }

  return null;
}

export async function processKontakSubmission(
  request: Request,
  depsOverride?: Partial<KontakHandlerDependencies>,
): Promise<{ status: number; headers?: Record<string, string>; body: KontakApiResponseBody }> {
  const deps: KontakHandlerDependencies = {
    ...getDefaultDependencies(),
    ...depsOverride,
  };

  if (request.method.toUpperCase() !== 'POST') {
    return {
      status: 405,
      headers: { Allow: 'POST' },
      body: {
        ok: false,
        code: 'METODE_TIDAK_DIIZINKAN',
        message: 'Metode permintaan tidak didukung.',
      },
    };
  }

  if (!verifySameOriginRequest(request)) {
    return {
      status: 403,
      body: {
        ok: false,
        code: 'ORIGIN_DITOLAK',
        message:
          'Permintaan ditolak karena asal pengiriman tidak cocok dengan situs resmi.',
      },
    };
  }

  const clientIp = extractClientIp(request);
  const rateDecision = deps.rateLimiter.consume(clientIp);
  if (!rateDecision.allowed) {
    return {
      status: 429,
      headers: { 'Retry-After': String(rateDecision.retryAfterSeconds) },
      body: {
        ok: false,
        code: 'TERLALU_BANYAK_PERMINTAAN',
        message: `Terlalu banyak percobaan pengiriman. Silakan coba kembali dalam ${rateDecision.retryAfterSeconds} detik.`,
      },
    };
  }

  let rawBody: Record<string, unknown> | null = null;
  try {
    rawBody = await parseSubmissionBody(request);
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      return {
        status: 413,
        body: {
          ok: false,
          code: 'PAYLOAD_TERLALU_BESAR',
          message: 'Ukuran data yang dikirim melebihi batas maksimum yang diizinkan.',
        },
      };
    }
    return {
      status: 400,
      body: {
        ok: false,
        code: 'VALIDASI_GAGAL',
        message: 'Format data permintaan tidak valid.',
      },
    };
  }

  if (!rawBody) {
    return {
      status: 400,
      body: {
        ok: false,
        code: 'VALIDASI_GAGAL',
        message: 'Format data formulir tidak dapat dibaca.',
      },
    };
  }

  try {
    const layanan = await deps.getLayananPublik();
    const validation = validateKontakSubmission(rawBody, layanan);

    if (validation.isHoneypotTriggered) {
      return {
        status: 400,
        body: {
          ok: false,
          code: 'SPAM_TERDETEKSI',
          message:
            'Permintaan tidak dapat diproses karena gagal verifikasi keamanan formulir.',
        },
      };
    }

    if (!validation.valid || !validation.data) {
      return {
        status: 400,
        body: {
          ok: false,
          code: 'VALIDASI_GAGAL',
          message:
            'Mohon periksa kembali beberapa kolom yang masih belum sesuai.',
          fieldErrors: validation.fieldErrors,
        },
      };
    }

    const fingerprint = crypto
      .createHash('sha256')
      .update(
        [
          validation.data.email ?? '',
          validation.data.telepon ?? '',
          validation.data.layananSlug,
          validation.data.ringkasanKebutuhan.toLowerCase(),
        ].join('|'),
      )
      .digest('hex');

    if (deps.duplicateGuard.checkAndMark(fingerprint)) {
      return {
        status: 409,
        body: {
          ok: false,
          code: 'DUPLIKAT',
          message:
            'Permintaan dengan rincian yang sama baru saja diterima. Mohon tidak mengirim ulang secara beruntun.',
        },
      };
    }

    const created = await deps.prospekRepo.createProspek(validation.data);
    const notifResult = await deps.notifyServer(created);

    return {
      status: 201,
      body: {
        ok: true,
        code: 'TERKIRIM',
        message:
          created.modePenyimpanan === 'cloudflare_d1'
            ? 'Permintaan konsultasi Anda berhasil diterima dan diteruskan ke tim GMG.'
            : 'Permintaan konsultasi Anda tervalidasi dan dicatat dalam sesi pengujian saat ini.',
        id: created.id,
        waktuMasukIso: created.waktuMasukIso,
        layananNama: created.layananNama,
        modePenyimpanan: created.modePenyimpanan,
        notifikasiEmail: notifResult.alasan,
      },
    };
  } catch {
    return {
      status: 500,
      body: {
        ok: false,
        code: 'KESALAHAN_SERVER',
        message:
          'Terjadi gangguan sementara saat memproses permintaan Anda. Silakan coba kembali beberapa saat lagi.',
      },
    };
  }
}
