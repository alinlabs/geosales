import type { HostRole } from '@/lib/keamanan/admin-host';

export interface FormattedRouteError {
  title: string;
  detail: string;
  cause: string;
  status: number | null;
  statusLabel: string;
  isGatewayError: boolean;
}

export interface ErrorRecoveryTarget {
  href: string;
  label: string;
}

const RAW_HTML_OR_PROXY_RE =
  /<(?:!doctype|html|head|body|title|center|h1|p|pre)\b|nginx\/\d|\b502\s+bad\s+gateway\b|\b503\s+service\b|\b504\s+gateway\b/i;

export function sanitizeRouteErrorMessage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (RAW_HTML_OR_PROXY_RE.test(trimmed)) {
    return '';
  }
  if (trimmed.length > 320) {
    return `${trimmed.slice(0, 317)}...`;
  }
  return trimmed;
}

export function extractStructuredRouteErrorData(data: unknown): {
  message: string;
  requestedPath: string;
  hostname: string;
} {
  if (typeof data === 'string') {
    return {
      message: sanitizeRouteErrorMessage(data),
      requestedPath: '',
      hostname: '',
    };
  }
  if (typeof data === 'object' && data !== null) {
    const obj = data as {
      message?: unknown;
      requestedPath?: unknown;
      hostname?: unknown;
    };
    return {
      message: sanitizeRouteErrorMessage(obj.message),
      requestedPath:
        typeof obj.requestedPath === 'string' ? obj.requestedPath.trim() : '',
      hostname: typeof obj.hostname === 'string' ? obj.hostname.trim() : '',
    };
  }
  return { message: '', requestedPath: '', hostname: '' };
}

export function formatRouteErrorDisplay(error: {
  isRouteError: boolean;
  status?: number;
  statusText?: string;
  data?: unknown;
  errorMessage?: string;
  pathname?: string;
  hostname?: string;
}): FormattedRouteError {
  const defaultTitle = 'Terjadi Gangguan Sistem';
  const defaultDetail =
    'Halaman gagal diproses sepenuhnya oleh aplikasi. Periksa informasi penyebab di bawah ini sebelum mencoba kembali.';
  const extracted = extractStructuredRouteErrorData(error.data);
  const safeErrorMessage = sanitizeRouteErrorMessage(error.errorMessage);
  const effectivePath = extracted.requestedPath || error.pathname || '/';
  const effectiveHost = extracted.hostname || error.hostname || '';

  if (!error.isRouteError || typeof error.status !== 'number') {
    return {
      title: defaultTitle,
      detail: defaultDetail,
      cause:
        safeErrorMessage ||
        'Terjadi kesalahan runtime pada komponen atau data halaman saat dirender.',
      status: null,
      statusLabel: 'RUNTIME ERROR',
      isGatewayError: false,
    };
  }

  const status = error.status;
  const safeDataText = extracted.message;
  const safeStatusText = sanitizeRouteErrorMessage(error.statusText);

  if (status === 404) {
    return {
      title: 'Halaman Tidak Ditemukan (404)',
      detail:
        'Alamat atau sumber daya yang Anda buka tidak tersedia, sudah dipindahkan, atau tidak diizinkan diakses dari domain ini.',
      cause:
        safeDataText ||
        (effectiveHost
          ? `Rute "${effectivePath}" tidak terdaftar pada host ${effectiveHost}.`
          : `Rute "${effectivePath}" tidak ditemukan pada sistem aplikasi.`),
      status,
      statusLabel: 'HTTP 404 · NOT FOUND',
      isGatewayError: false,
    };
  }

  if (status === 403) {
    return {
      title: 'Akses Ditolak (403)',
      detail:
        'Permintaan Anda ditolak karena akun atau asal permintaan tidak memiliki izin pada rute ini.',
      cause:
        safeDataText ||
        safeStatusText ||
        'Peran akun Anda tidak memenuhi syarat otorisasi halaman ini.',
      status,
      statusLabel: 'HTTP 403 · FORBIDDEN',
      isGatewayError: false,
    };
  }

  if (status === 401) {
    return {
      title: 'Autentikasi Diperlukan (401)',
      detail:
        'Kredensial sesi tidak ditemukan atau telah berakhir pada perangkat ini.',
      cause:
        safeDataText ||
        'Silakan masuk kembali melalui halaman autentikasi terpusat untuk melanjutkan.',
      status,
      statusLabel: 'HTTP 401 · UNAUTHORIZED',
      isGatewayError: false,
    };
  }

  if (status === 400) {
    return {
      title: 'Permintaan Tidak Valid (400)',
      detail:
        'Parameter atau data yang dikirim ke halaman tidak sesuai format yang diharapkan.',
      cause:
        safeDataText ||
        safeStatusText ||
        `Server menolak parameter permintaan pada rute "${effectivePath}".`,
      status,
      statusLabel: 'HTTP 400 · BAD REQUEST',
      isGatewayError: false,
    };
  }

  if (status === 502 || status === 503 || status === 504) {
    return {
      title: `Koneksi Server Terganggu (${status})`,
      detail:
        'Server layanan sementara tidak merespons atau sedang menjalani pemeliharaan.',
      cause:
        safeDataText ||
        safeStatusText ||
        `Gateway / worker tidak mengembalikan respons tepat waktu untuk rute "${effectivePath}" (kode ${status}).`,
      status,
      statusLabel: `HTTP ${status} · SERVICE UNAVAILABLE`,
      isGatewayError: true,
    };
  }

  return {
    title: `Kesalahan Server (${status})`,
    detail:
      'Terjadi kendala saat server memproses permintaan halaman ini.',
    cause: safeDataText || safeStatusText || safeErrorMessage || defaultDetail,
    status,
    statusLabel: `HTTP ${status}`,
    isGatewayError: status >= 500,
  };
}

export function resolveErrorLoginUrl(
  hostRole?: HostRole,
  pathname?: string | null,
): { href: string; label: string } {
  const cleanPath = (pathname ?? '').trim().toLowerCase();
  if (hostRole === 'sales') {
    return {
      href: 'https://login.geosales.my.id/auth?role=sales',
      label: 'Masuk Portal Sales',
    };
  }
  if (hostRole === 'admin') {
    return {
      href: 'https://login.geosales.my.id/auth?role=admin',
      label: 'Masuk Portal Manajemen',
    };
  }
  if (hostRole === 'developer') {
    return {
      href: 'https://login.geosales.my.id/auth?role=dev',
      label: 'Masuk Portal Developer',
    };
  }
  if (hostRole === 'official' || hostRole === 'login') {
    return {
      href: 'https://login.geosales.my.id',
      label: 'Masuk Portal',
    };
  }
  if (cleanPath === '/developer' || cleanPath.startsWith('/developer/')) {
    return { href: '/auth?role=dev', label: 'Masuk Portal Developer' };
  }
  if (cleanPath === '/sales' || cleanPath.startsWith('/sales/')) {
    return { href: '/auth?role=sales', label: 'Masuk Portal Sales' };
  }
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return { href: '/auth?role=admin', label: 'Masuk Portal Manajemen' };
  }
  return { href: '/auth', label: 'Masuk Portal' };
}

export function resolveErrorRecoveryTarget(
  pathname: string | null | undefined,
): ErrorRecoveryTarget | null {
  const clean = (pathname ?? '').trim();
  const isPortalRoute =
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/sales' ||
    clean.startsWith('/sales/') ||
    clean === '/developer' ||
    clean.startsWith('/developer/');
  if (!isPortalRoute) {
    return null;
  }

  if (clean.startsWith('/admin/database/klien')) {
    return { href: '/admin/database?tab=klien', label: 'Kembali ke Database Klien' };
  }
  if (clean.startsWith('/admin/database/mitra')) {
    return { href: '/admin/database?tab=mitra', label: 'Kembali ke Database Mitra' };
  }
  if (clean.startsWith('/admin/database')) {
    return { href: '/admin/database', label: 'Kembali ke Database' };
  }
  if (clean.startsWith('/admin/dokumen')) {
    return { href: '/admin/dokumen', label: 'Kembali ke G-Drive' };
  }
  if (clean.startsWith('/admin/catatan')) {
    return { href: '/admin/catatan', label: 'Kembali ke Catatan Umum' };
  }
  if (clean.startsWith('/admin/milestone')) {
    return { href: '/admin/milestone', label: 'Kembali ke Target & Milestone' };
  }
  if (clean.startsWith('/admin/keuangan') || clean.startsWith('/admin/rencana-keuangan')) {
    return { href: '/admin/keuangan', label: 'Kembali ke Keuangan Umum' };
  }
  if (clean.startsWith('/admin/pelanggan') || clean.startsWith('/admin/crm')) {
    return { href: '/admin/database?tab=klien', label: 'Kembali ke Database Klien' };
  }
  if (clean.startsWith('/admin/principal')) {
    return { href: '/admin/database?tab=mitra', label: 'Kembali ke Database Mitra' };
  }
  if (clean.startsWith('/admin/produk')) {
    return { href: '/admin/produk', label: 'Kembali ke Daftar Produk' };
  }
  if (clean.startsWith('/admin/penawaran')) {
    return { href: '/admin/penawaran', label: 'Kembali ke Dokumen' };
  }
  if (clean.startsWith('/sales/dokumen')) {
    return { href: '/sales/dokumen', label: 'Kembali ke Dokumen Penawaran' };
  }
  if (clean.startsWith('/sales')) {
    return { href: '/sales', label: 'Kembali ke Portal Sales' };
  }
  if (clean.startsWith('/developer/legalitas')) {
    return { href: '/developer/legalitas', label: 'Kembali ke Legalitas & Bank PT' };
  }
  if (clean.startsWith('/developer/operasional')) {
    return { href: '/developer/operasional', label: 'Kembali ke Operasional' };
  }
  if (clean.startsWith('/developer/berita')) {
    return { href: '/developer/berita', label: 'Kembali ke Berita & Artikel' };
  }
  if (clean.startsWith('/developer/portofolio')) {
    return { href: '/developer/portofolio', label: 'Kembali ke Portofolio' };
  }
  if (clean.startsWith('/developer/media')) {
    return { href: '/developer/media', label: 'Kembali ke Media & Dokumen' };
  }
  if (clean.startsWith('/developer')) {
    return { href: '/developer', label: 'Kembali ke Portal Developer' };
  }
  if (clean.startsWith('/admin/audit-log')) {
    return { href: '/admin/audit-log', label: 'Kembali ke Audit Log' };
  }
  if (clean.startsWith('/admin/pengguna')) {
    return { href: '/admin/pengguna', label: 'Kembali ke Pengguna & Peran' };
  }
  if (clean.startsWith('/admin/pengaturan')) {
    return { href: '/admin/pengaturan', label: 'Kembali ke Pengaturan' };
  }

  return { href: '/admin', label: 'Kembali ke Panel Manajemen' };
}
