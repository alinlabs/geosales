import type { PeranAdmin } from '@/types/domain';

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._@-]{1,38}[a-z0-9]$/;

export interface RoleUsernameMeta {
  prefix: string;
  label: string;
  portalLabel: string;
  targetPath: string;
}

export const ROLE_USERNAME_META: Record<PeranAdmin, RoleUsernameMeta> = {
  super_admin: {
    prefix: 'dir',
    label: 'Direktur / Manajemen Utama',
    portalLabel: 'Portal Manajemen',
    targetPath: '/admin',
  },
  admin: {
    prefix: 'mgr',
    label: 'Manajemen',
    portalLabel: 'Portal Manajemen',
    targetPath: '/admin',
  },
  editor: {
    prefix: 'ed',
    label: 'Editor',
    portalLabel: 'Portal Manajemen',
    targetPath: '/admin',
  },
  sales: {
    prefix: 'sales',
    label: 'Sales Lapangan',
    portalLabel: 'Portal Sales',
    targetPath: '/sales',
  },
  viewer: {
    prefix: 'view',
    label: 'Viewer',
    portalLabel: 'Portal Manajemen',
    targetPath: '/admin',
  },
  developer: {
    prefix: 'dev',
    label: 'Developer GMS',
    portalLabel: 'Portal Developer',
    targetPath: '/developer',
  },
};

const USERNAME_PREFIX_ALIASES: ReadonlyArray<{
  prefixes: readonly string[];
  role: PeranAdmin;
}> = [
  { prefixes: ['sales', 'sls'], role: 'sales' },
  { prefixes: ['dir', 'direktur', 'super'], role: 'super_admin' },
  { prefixes: ['mgr', 'manajemen', 'admin', 'adm'], role: 'admin' },
  { prefixes: ['ed', 'editor'], role: 'editor' },
  { prefixes: ['view', 'viewer'], role: 'viewer' },
  { prefixes: ['dev', 'developer', 'it'], role: 'developer' },
];

export function normalizeUsername(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function normalizeLoginIdentifier(raw: string): string {
  const trimmed = String(raw ?? '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@') && !trimmed.startsWith('@')) {
    return trimmed;
  }
  return trimmed.replace(/^@+/, '');
}

export function validateUsername(
  raw: string,
): { ok: true; username: string } | { ok: false; message: string } {
  const clean = normalizeUsername(raw);
  if (!clean) {
    return {
      ok: false,
      message: 'Username wajib diisi.',
    };
  }
  if (clean.length < 3 || clean.length > 40) {
    return {
      ok: false,
      message: 'Username harus terdiri dari 3 hingga 40 karakter.',
    };
  }
  if (clean.includes('..')) {
    return {
      ok: false,
      message: 'Username tidak boleh mengandung dua titik berurutan (..).',
    };
  }
  if (clean.includes('@@')) {
    return {
      ok: false,
      message: 'Username tidak boleh mengandung dua simbol @ berurutan (@@).',
    };
  }
  if (!USERNAME_PATTERN.test(clean)) {
    return {
      ok: false,
      message:
        'Username hanya boleh berisi huruf kecil, angka, titik (.), garis bawah (_), tanda hubung (-), atau @ di tengah, serta diawali dan diakhiri huruf/angka.',
    };
  }
  return { ok: true, username: clean };
}

function slugifyUsernamePart(raw: string): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .replace(/\.{2,}/g, '.');
}

export function suggestUsernameFromNameAndRole(
  nama: string,
  role: PeranAdmin,
  fallbackEmail?: string,
): string {
  const prefix = ROLE_USERNAME_META[role]?.prefix ?? 'user';
  const nameWords = slugifyUsernamePart(nama)
    .split('.')
    .filter(Boolean)
    .slice(0, 2);
  let base = nameWords.join('.');
  if (!base && fallbackEmail) {
    base = slugifyUsernamePart(fallbackEmail.split('@')[0] ?? '')
      .split('.')
      .filter(Boolean)
      .slice(0, 2)
      .join('.');
  }
  if (!base) {
    base = 'akun';
  }
  const combined = `${prefix}.${base}`.slice(0, 36).replace(/[._-]+$/g, '');
  return combined.length >= 3 ? combined : `${prefix}.gmg`;
}

export function deriveDefaultUsername(email: string, role: PeranAdmin): string {
  const localPart = String(email ?? '').split('@')[0] ?? '';
  return suggestUsernameFromNameAndRole('', role, localPart);
}

/**
 * Hint tampilan saja pada formulir login berdasarkan awalan username.
 * Keputusan hak akses dan redirect final SELALU diambil dari peran akun di server.
 */
const EMAIL_LIKE_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function detectRoleHintFromUsername(
  rawIdentifier: string,
): (RoleUsernameMeta & { role: PeranAdmin }) | null {
  const trimmed = String(rawIdentifier ?? '').trim().toLowerCase();
  if (!trimmed || EMAIL_LIKE_PATTERN.test(trimmed)) {
    return null;
  }
  const clean = normalizeUsername(trimmed);
  if (!clean || EMAIL_LIKE_PATTERN.test(clean)) return null;

  for (const entry of USERNAME_PREFIX_ALIASES) {
    for (const p of entry.prefixes) {
      if (
        clean.startsWith(`${p}.`) ||
        clean.startsWith(`${p}_`) ||
        clean.startsWith(`${p}-`) ||
        clean.startsWith(`${p}@`) ||
        clean.endsWith(`@${p}`)
      ) {
        return {
          role: entry.role,
          ...ROLE_USERNAME_META[entry.role],
        };
      }
    }
  }
  return null;
}
