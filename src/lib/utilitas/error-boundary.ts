export interface FormattedRouteError {
  title: string;
  detail: string;
  status: number | null;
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

export function formatRouteErrorDisplay(error: {
  isRouteError: boolean;
  status?: number;
  statusText?: string;
  data?: unknown;
}): FormattedRouteError {
  const defaultTitle = 'Terjadi gangguan sistem';
  const defaultDetail =
    'Halaman tidak dapat dimuat saat ini. Silakan muat ulang atau kembali ke halaman tujuan.';

  if (!error.isRouteError || typeof error.status !== 'number') {
    return {
      title: defaultTitle,
      detail: defaultDetail,
      status: null,
      isGatewayError: false,
    };
  }

  const status = error.status;
  const rawDataText =
    typeof error.data === 'string'
      ? error.data
      : typeof error.data === 'object' &&
          error.data !== null &&
          'message' in error.data &&
          typeof (error.data as { message?: unknown }).message === 'string'
        ? (error.data as { message: string }).message
        : '';

  const safeDataText = sanitizeRouteErrorMessage(rawDataText);
  const safeStatusText = sanitizeRouteErrorMessage(error.statusText);

  if (status === 404) {
    return {
      title: 'Halaman tidak ditemukan',
      detail: 'Alamat yang Anda tuju tidak tersedia atau telah dipindahkan.',
      status,
      isGatewayError: false,
    };
  }

  if (status === 403) {
    return {
      title: 'Akses Ditolak (403)',
      detail:
        safeDataText ||
        safeStatusText ||
        'Anda tidak memiliki hak akses untuk membuka halaman ini.',
      status,
      isGatewayError: false,
    };
  }

  if (status === 401) {
    return {
      title: 'Sesi Berakhir (401)',
      detail:
        safeDataText ||
        'Sesi login Anda perlu diperbarui. Silakan masuk kembali ke panel manajemen.',
      status,
      isGatewayError: false,
    };
  }

  if (status === 502 || status === 503 || status === 504) {
    return {
      title: 'Koneksi ke Server Terganggu',
      detail:
        safeDataText ||
        `Server sementara tidak merespons (kode ${status}). Silakan muat ulang halaman atau kembali ke daftar data.`,
      status,
      isGatewayError: true,
    };
  }

  return {
    title: `Kesalahan ${status}`,
    detail: safeDataText || safeStatusText || defaultDetail,
    status,
    isGatewayError: status >= 500,
  };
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
