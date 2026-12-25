import {
  sanitizeToastImageUrl,
  type ToastMediaKind,
  type ToastStatus,
} from '@/lib/utilitas/toast-logic';

export const NOTIFICATION_CENTER_STORAGE_KEY = 'gmg_local_notifications_v1';
export const NOTIFICATION_CENTER_EVENT = 'gmg:local-notifications-change';
export const MAX_STORED_NOTIFICATIONS = 150;

export type NotificationFilterTab =
  | 'semua'
  | 'belum_dibaca'
  | 'sukses'
  | 'error';

export interface LocalNotificationRecord {
  id: string;
  title: string;
  description?: string;
  status: ToastStatus;
  mediaKind: ToastMediaKind;
  imageUrl?: string;
  fileName?: string;
  mimeType?: string;
  sourcePath?: string;
  createdAtIso: string;
  read: boolean;
}

export interface LocalNotificationInput {
  id?: string;
  title: string;
  description?: string;
  status: ToastStatus;
  mediaKind?: ToastMediaKind;
  imageUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  sourcePath?: string | null;
  createdAtIso?: string;
  read?: boolean;
}

const VALID_STATUSES = new Set<ToastStatus>([
  'info',
  'sukses',
  'peringatan',
  'error',
]);

const VALID_MEDIA_KINDS = new Set<ToastMediaKind>([
  'image',
  'pdf',
  'excel',
  'docs',
  'slide',
  'delete',
  'upload',
  'download',
  'create',
  'update',
  'sync',
  'status',
]);

export function sanitizeNotificationPath(
  raw: string | null | undefined,
): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return undefined;
  // Hanya simpan path internal aman (tanpa protokol atau karakter kontrol)
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return undefined;
  return trimmed.slice(0, 240);
}

function normalizeSingleNotification(
  raw: unknown,
): LocalNotificationRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const title =
    typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : '';
  if (!id || !title) return null;

  const status: ToastStatus = VALID_STATUSES.has(obj.status as ToastStatus)
    ? (obj.status as ToastStatus)
    : 'info';

  const mediaKind: ToastMediaKind = VALID_MEDIA_KINDS.has(
    obj.mediaKind as ToastMediaKind,
  )
    ? (obj.mediaKind as ToastMediaKind)
    : 'status';

  const createdAtIso =
    typeof obj.createdAtIso === 'string' &&
    !Number.isNaN(Date.parse(obj.createdAtIso))
      ? obj.createdAtIso
      : new Date().toISOString();

  const safeImageUrl = sanitizeToastImageUrl(
    typeof obj.imageUrl === 'string' ? obj.imageUrl : null,
  );
  const safePath = sanitizeNotificationPath(
    typeof obj.sourcePath === 'string' ? obj.sourcePath : null,
  );

  return {
    id,
    title: title.slice(0, 140),
    ...(typeof obj.description === 'string' && obj.description.trim()
      ? { description: obj.description.trim().slice(0, 320) }
      : {}),
    status,
    mediaKind,
    ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
    ...(typeof obj.fileName === 'string' && obj.fileName.trim()
      ? { fileName: obj.fileName.trim().slice(0, 160) }
      : {}),
    ...(typeof obj.mimeType === 'string' && obj.mimeType.trim()
      ? { mimeType: obj.mimeType.trim().slice(0, 100) }
      : {}),
    ...(safePath ? { sourcePath: safePath } : {}),
    createdAtIso,
    read: Boolean(obj.read),
  };
}

export function normalizeStoredNotifications(
  raw: unknown,
): LocalNotificationRecord[] {
  if (!Array.isArray(raw)) return [];
  const items: LocalNotificationRecord[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const normalized = normalizeSingleNotification(entry);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    items.push(normalized);
    if (items.length >= MAX_STORED_NOTIFICATIONS) break;
  }
  return items;
}

export function appendNotificationRecord(
  current: readonly LocalNotificationRecord[],
  input: LocalNotificationInput,
  nowIso = new Date().toISOString(),
): LocalNotificationRecord[] {
  const id =
    input.id?.trim() ||
    `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const created = normalizeSingleNotification({
    ...input,
    id,
    createdAtIso: input.createdAtIso ?? nowIso,
    read: input.read ?? false,
  });
  if (!created) return [...current];

  const deduped = current.filter((item) => item.id !== created.id);
  return [created, ...deduped].slice(0, MAX_STORED_NOTIFICATIONS);
}

export function markNotificationRead(
  current: readonly LocalNotificationRecord[],
  id: string,
): LocalNotificationRecord[] {
  return current.map((item) =>
    item.id === id && !item.read ? { ...item, read: true } : item,
  );
}

export function markAllNotificationsRead(
  current: readonly LocalNotificationRecord[],
): LocalNotificationRecord[] {
  return current.map((item) => (item.read ? item : { ...item, read: true }));
}

export function removeNotificationRecord(
  current: readonly LocalNotificationRecord[],
  id: string,
): LocalNotificationRecord[] {
  return current.filter((item) => item.id !== id);
}

export function countUnreadNotifications(
  current: readonly LocalNotificationRecord[],
): number {
  let count = 0;
  for (const item of current) {
    if (!item.read) count += 1;
  }
  return count;
}

export function filterNotifications(
  current: readonly LocalNotificationRecord[],
  options: { tab: NotificationFilterTab; query?: string },
): LocalNotificationRecord[] {
  const q = (options.query ?? '').trim().toLowerCase();
  return current.filter((item) => {
    if (options.tab === 'belum_dibaca' && item.read) return false;
    if (options.tab === 'sukses' && item.status !== 'sukses') return false;
    if (
      options.tab === 'error' &&
      item.status !== 'error' &&
      item.status !== 'peringatan'
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.title,
      item.description ?? '',
      item.fileName ?? '',
      item.sourcePath ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatRelativeTimeId(
  iso: string,
  nowMs = Date.now(),
): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '-';
  const diffSec = Math.floor((nowMs - parsed) / 1000);
  if (diffSec < 15) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Kemarin';
  if (diffDay < 7) return `${diffDay} hari lalu`;
  try {
    return new Date(parsed).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function getNotificationSourceLabel(
  path: string | undefined,
): string | null {
  if (!path) return null;
  if (path === '/admin') return 'Dashboard';
  if (path.startsWith('/admin/keuangan')) return 'Keuangan';
  if (path.startsWith('/admin/catatan')) return 'Catatan';
  if (path.startsWith('/admin/dokumen')) return 'G-Drive';
  if (path.startsWith('/admin/milestone')) return 'Milestone';
  if (path.startsWith('/admin/database')) return 'Database';
  if (path.startsWith('/admin/pengaturan')) return 'Pengaturan';
  if (path.startsWith('/admin/notifikasi')) return 'Notifikasi';
  if (path.startsWith('/admin/produk')) return 'Daftar Produk';
  if (path.startsWith('/admin/penawaran')) return 'Dokumen';
  if (path.startsWith('/sales/dokumen')) return 'Dokumen Sales';
  if (path.startsWith('/developer/legalitas')) return 'Legalitas';
  if (path.startsWith('/developer/operasional')) return 'Operasional';
  if (path.startsWith('/developer/berita')) return 'Berita';
  if (path.startsWith('/developer/portofolio')) return 'Portofolio';
  if (path.startsWith('/developer/media')) return 'Media';
  if (path.startsWith('/admin/pengguna')) return 'Pengguna';
  if (path.startsWith('/admin/audit-log')) return 'Audit Log';
  return 'Portal';
}

/* ===========================
   LOCAL STORAGE PERSISTENCE
   =========================== */

function emitChange(items: LocalNotificationRecord[]): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<LocalNotificationRecord[]>(NOTIFICATION_CENTER_EVENT, {
      detail: items,
    }),
  );
}

export function readLocalNotifications(): LocalNotificationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_CENTER_STORAGE_KEY);
    if (!raw) return [];
    return normalizeStoredNotifications(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveLocalNotifications(
  items: readonly LocalNotificationRecord[],
): LocalNotificationRecord[] {
  const normalized = normalizeStoredNotifications(items);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        NOTIFICATION_CENTER_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      emitChange(normalized);
    } catch {
      // Abaikan jika penyimpanan browser penuh / mode privat
    }
  }
  return normalized;
}

export function recordLocalNotification(
  input: LocalNotificationInput,
): LocalNotificationRecord[] {
  const current = readLocalNotifications();
  const next = appendNotificationRecord(current, input);
  return saveLocalNotifications(next);
}

export function clearAllLocalNotifications(): LocalNotificationRecord[] {
  return saveLocalNotifications([]);
}
