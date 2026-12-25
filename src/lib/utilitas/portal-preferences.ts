/**
 * Preferensi portal admin yang tersimpan lokal (tampilan, pemberitahuan OS/lockscreen,
 * tab pengaturan aktif, dan utilitas inspeksi penyimpanan browser).
 */

export type SettingsTabId =
  | 'akun'
  | 'tampilan'
  | 'pemberitahuan'
  | 'gps'
  | 'unggahan'
  | 'penyimpanan';

export interface SettingsTabMeta {
  id: SettingsTabId;
  label: string;
  description: string;
}

export const SETTINGS_TABS: readonly SettingsTabMeta[] = [
  {
    id: 'akun',
    label: 'Akun',
    description: 'Profil, kata sandi, sesi aktif, dan keluar dari panel.',
  },
  {
    id: 'tampilan',
    label: 'Tampilan',
    description: 'Tema warna, bahasa antarmuka, kepadatan, dan aksesibilitas.',
  },
  {
    id: 'pemberitahuan',
    label: 'Pemberitahuan',
    description: 'Notifikasi layar kunci/banner, jam senyap, dan filter kanal.',
  },
  {
    id: 'gps',
    label: 'Rute GPS',
    description: 'Interval pelacakan berkala, radius titik diam, batas macet, dan antrean offline.',
  },
  {
    id: 'unggahan',
    label: 'Unggahan',
    description: 'Kompresi WebP, resolusi maksimal, cakupan fitur, dan PDF.',
  },
  {
    id: 'penyimpanan',
    label: 'Penyimpanan',
    description: 'Status Cloudflare D1, Google Drive, ImageKit, cache & cookies.',
  },
];

export function resolveSettingsTab(raw: string | null | undefined): SettingsTabId {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (
    normalized === 'akun' ||
    normalized === 'tampilan' ||
    normalized === 'pemberitahuan' ||
    normalized === 'gps' ||
    normalized === 'unggahan' ||
    normalized === 'penyimpanan'
  ) {
    return normalized;
  }
  return 'akun';
}

/* ===========================
   DISPLAY PREFERENCES
   =========================== */

export type PortalLanguage = 'id' | 'en';
export type PortalDensity = 'nyaman' | 'ringkas';
export type PortalFontScale = 'normal' | 'besar';

export interface DisplayPreferences {
  language: PortalLanguage;
  density: PortalDensity;
  fontScale: PortalFontScale;
  reducedMotion: boolean;
  sidebarDefaultCollapsed: boolean;
}

export const DISPLAY_PREFS_STORAGE_KEY = 'gmg_portal_display_prefs_v1';
export const DISPLAY_PREFS_EVENT = 'gmg:portal-display-prefs-change';

export const DEFAULT_DISPLAY_PREFS: DisplayPreferences = {
  language: 'id',
  density: 'nyaman',
  fontScale: 'normal',
  reducedMotion: false,
  sidebarDefaultCollapsed: false,
};

export function normalizeDisplayPrefs(
  raw: Partial<DisplayPreferences> | null | undefined,
): DisplayPreferences {
  return {
    language: raw?.language === 'en' ? 'en' : 'id',
    density: raw?.density === 'ringkas' ? 'ringkas' : 'nyaman',
    fontScale: raw?.fontScale === 'besar' ? 'besar' : 'normal',
    reducedMotion: Boolean(raw?.reducedMotion),
    sidebarDefaultCollapsed: Boolean(raw?.sidebarDefaultCollapsed),
  };
}

export function readDisplayPrefs(): DisplayPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_DISPLAY_PREFS };
  try {
    const raw = window.localStorage.getItem(DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DISPLAY_PREFS };
    return normalizeDisplayPrefs(JSON.parse(raw) as Partial<DisplayPreferences>);
  } catch {
    return { ...DEFAULT_DISPLAY_PREFS };
  }
}

export function saveDisplayPrefs(
  next: Partial<DisplayPreferences>,
): DisplayPreferences {
  const merged = normalizeDisplayPrefs(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DISPLAY_PREFS_STORAGE_KEY, JSON.stringify(merged));
      document.documentElement.dataset.gmgLang = merged.language;
      document.documentElement.dataset.gmgDensity = merged.density;
      document.documentElement.dataset.gmgFontScale = merged.fontScale;
      if (merged.reducedMotion) {
        document.documentElement.dataset.gmgReducedMotion = 'true';
      } else {
        delete document.documentElement.dataset.gmgReducedMotion;
      }
      window.dispatchEvent(
        new CustomEvent<DisplayPreferences>(DISPLAY_PREFS_EVENT, { detail: merged }),
      );
    } catch {
      // Abaikan error penyimpanan browser
    }
  }
  return merged;
}

/* ===========================
   NOTIFICATION PREFERENCES
   =========================== */

export type NotificationChannelId =
  | 'prospek_baru'
  | 'persetujuan_harga'
  | 'keuangan'
  | 'catatan_lampiran'
  | 'dokumen_gdrive'
  | 'milestone'
  | 'audit_keamanan'
  | 'sistem_pembaruan';

export type LockscreenPreviewMode = 'penuh' | 'tersembunyi' | 'tanpa_isi';

export interface NotificationChannelPref {
  inAppToast: boolean;
  osBanner: boolean;
}

export interface NotificationChannelMeta {
  id: NotificationChannelId;
  label: string;
  description: string;
  category: 'bisnis' | 'operasional' | 'sistem';
}

export const NOTIFICATION_CHANNELS: readonly NotificationChannelMeta[] = [
  {
    id: 'prospek_baru',
    label: 'Prospek & Kontak Baru',
    description: 'Formulir konsultasi situs publik dan pembaruan CRM klien.',
    category: 'bisnis',
  },
  {
    id: 'persetujuan_harga',
    label: 'Persetujuan Harga & Penawaran',
    description: 'Permintaan review dan persetujuan dokumen penawaran.',
    category: 'bisnis',
  },
  {
    id: 'keuangan',
    label: 'Transaksi & Bukti Keuangan',
    description: 'Pencatatan kas masuk/keluar serta unggahan bukti nota.',
    category: 'operasional',
  },
  {
    id: 'catatan_lampiran',
    label: 'Catatan & Lampiran Gambar',
    description: 'Pembuatan catatan baru dan unggahan gambar ke ImageKit.',
    category: 'operasional',
  },
  {
    id: 'dokumen_gdrive',
    label: 'Dokumen Google Drive',
    description: 'Unggahan berkas PDF, Excel, Docs, atau perubahan folder rak.',
    category: 'operasional',
  },
  {
    id: 'milestone',
    label: 'Target & Milestone',
    description: 'Pembaruan progres target proyek dan tenggat waktu.',
    category: 'operasional',
  },
  {
    id: 'audit_keamanan',
    label: 'Keamanan & Audit Akun',
    description: 'Aktivitas masuk, perubahan kata sandi, dan hak akses.',
    category: 'sistem',
  },
  {
    id: 'sistem_pembaruan',
    label: 'Sistem & Pembaruan Aplikasi',
    description: 'Sinkronisasi D1, versi build baru, dan gangguan layanan.',
    category: 'sistem',
  },
];

export interface NotificationPreferences {
  osEnabled: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  lockscreenPreview: LockscreenPreviewMode;
  dndEnabled: boolean;
  dndStart: string;
  dndEnd: string;
  toastDurationMs: number;
  channels: Record<NotificationChannelId, NotificationChannelPref>;
}

export const NOTIFICATION_PREFS_STORAGE_KEY = 'gmg_portal_notification_prefs_v1';
export const NOTIFICATION_PREFS_EVENT = 'gmg:portal-notification-prefs-change';

const DEFAULT_CHANNELS: Record<NotificationChannelId, NotificationChannelPref> = {
  prospek_baru: { inAppToast: true, osBanner: true },
  persetujuan_harga: { inAppToast: true, osBanner: true },
  keuangan: { inAppToast: true, osBanner: true },
  catatan_lampiran: { inAppToast: true, osBanner: false },
  dokumen_gdrive: { inAppToast: true, osBanner: false },
  milestone: { inAppToast: true, osBanner: true },
  audit_keamanan: { inAppToast: true, osBanner: true },
  sistem_pembaruan: { inAppToast: true, osBanner: false },
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  osEnabled: false,
  soundEnabled: true,
  vibrationEnabled: true,
  lockscreenPreview: 'penuh',
  dndEnabled: false,
  dndStart: '22:00',
  dndEnd: '06:00',
  toastDurationMs: 4500,
  channels: DEFAULT_CHANNELS,
};

function normalizeHHMM(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(trimmed)) return fallback;
  return trimmed;
}

export function normalizeNotificationPrefs(
  raw:
    | (Partial<Omit<NotificationPreferences, 'channels'>> & {
        channels?: Partial<Record<NotificationChannelId, Partial<NotificationChannelPref>>>;
      })
    | null
    | undefined,
): NotificationPreferences {
  const preview = raw?.lockscreenPreview;
  const lockscreenPreview: LockscreenPreviewMode =
    preview === 'penuh' || preview === 'tersembunyi' || preview === 'tanpa_isi'
      ? preview
      : DEFAULT_NOTIFICATION_PREFS.lockscreenPreview;

  const rawDuration = Number(raw?.toastDurationMs);
  const toastDurationMs = Number.isFinite(rawDuration)
    ? Math.min(10000, Math.max(2000, Math.round(rawDuration / 500) * 500))
    : DEFAULT_NOTIFICATION_PREFS.toastDurationMs;

  const channels = {} as Record<NotificationChannelId, NotificationChannelPref>;
  for (const ch of NOTIFICATION_CHANNELS) {
    const incoming = raw?.channels?.[ch.id];
    const def = DEFAULT_CHANNELS[ch.id];
    channels[ch.id] = {
      inAppToast:
        typeof incoming?.inAppToast === 'boolean' ? incoming.inAppToast : def.inAppToast,
      osBanner:
        typeof incoming?.osBanner === 'boolean' ? incoming.osBanner : def.osBanner,
    };
  }

  return {
    osEnabled:
      typeof raw?.osEnabled === 'boolean'
        ? raw.osEnabled
        : DEFAULT_NOTIFICATION_PREFS.osEnabled,
    soundEnabled:
      typeof raw?.soundEnabled === 'boolean'
        ? raw.soundEnabled
        : DEFAULT_NOTIFICATION_PREFS.soundEnabled,
    vibrationEnabled:
      typeof raw?.vibrationEnabled === 'boolean'
        ? raw.vibrationEnabled
        : DEFAULT_NOTIFICATION_PREFS.vibrationEnabled,
    lockscreenPreview,
    dndEnabled:
      typeof raw?.dndEnabled === 'boolean'
        ? raw.dndEnabled
        : DEFAULT_NOTIFICATION_PREFS.dndEnabled,
    dndStart: normalizeHHMM(raw?.dndStart, DEFAULT_NOTIFICATION_PREFS.dndStart),
    dndEnd: normalizeHHMM(raw?.dndEnd, DEFAULT_NOTIFICATION_PREFS.dndEnd),
    toastDurationMs,
    channels,
  };
}

export function readNotificationPrefs(): NotificationPreferences {
  if (typeof window === 'undefined') {
    return normalizeNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
  }
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY);
    if (!raw) return normalizeNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
    return normalizeNotificationPrefs(JSON.parse(raw));
  } catch {
    return normalizeNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
  }
}

export function saveNotificationPrefs(
  next: Partial<Omit<NotificationPreferences, 'channels'>> & {
    channels?: Partial<Record<NotificationChannelId, Partial<NotificationChannelPref>>>;
  },
): NotificationPreferences {
  const normalized = normalizeNotificationPrefs(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        NOTIFICATION_PREFS_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      window.dispatchEvent(
        new CustomEvent<NotificationPreferences>(NOTIFICATION_PREFS_EVENT, {
          detail: normalized,
        }),
      );
    } catch {
      // Abaikan error penyimpanan browser
    }
  }
  return normalized;
}

function hhmmToMinutes(value: string): number {
  const parts = value.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function isWithinDndWindow(
  nowHHMM: string,
  dndEnabled: boolean,
  startHHMM: string,
  endHHMM: string,
): boolean {
  if (!dndEnabled) return false;
  const now = hhmmToMinutes(normalizeHHMM(nowHHMM, '12:00'));
  const start = hhmmToMinutes(normalizeHHMM(startHHMM, '22:00'));
  const end = hhmmToMinutes(normalizeHHMM(endHHMM, '06:00'));
  if (start === end) return false;
  if (start < end) {
    return now >= start && now < end;
  }
  // Jendela lintas tengah malam (misal 22:00 → 06:00)
  return now >= start || now < end;
}

export function shouldShowOsNotification(
  prefs: NotificationPreferences,
  channel: NotificationChannelId,
  nowHHMM: string,
): boolean {
  if (!prefs.osEnabled) return false;
  if (!prefs.channels?.[channel]?.osBanner) return false;
  if (isWithinDndWindow(nowHHMM, prefs.dndEnabled, prefs.dndStart, prefs.dndEnd)) {
    return false;
  }
  return true;
}

/* ===========================
   GPS ROUTE PREFERENCES
   =========================== */

export type GpsUpdateIntervalMinutes = 1 | 2 | 3 | 5 | 10;

export const GPS_INTERVAL_OPTIONS: ReadonlyArray<{
  value: GpsUpdateIntervalMinutes;
  label: string;
  description: string;
}> = [
  { value: 1, label: 'Setiap 1 menit', description: 'Paling detail untuk melacak macet & rute rapat.' },
  { value: 2, label: 'Setiap 2 menit', description: 'Detail tinggi dengan konsumsi baterai sedang.' },
  { value: 3, label: 'Setiap 3 menit', description: 'Standar operasional seimbang & hemat kuota.' },
  { value: 5, label: 'Setiap 5 menit', description: 'Hemat baterai untuk perjalanan jarak jauh.' },
  { value: 10, label: 'Setiap 10 menit', description: 'Pemantauan dasar dengan jejak sangat ringkas.' },
];

export interface GpsRoutePreferences {
  enabled: boolean;
  intervalMinutes: GpsUpdateIntervalMinutes;
  /** Radius checkpoint untuk customer yang sudah ada / terdaftar (default: 150 m). */
  existingClientRadiusMeters: number;
  /** Radius checkpoint untuk customer baru / prospek (default: 100 m). */
  newCustomerRadiusMeters: number;
  /** Radius titik diam mangkir di luar checkpoint klien / customer baru (default: 50 m). */
  mangkirRadiusMeters: number;
  /** Alias kompatibilitas dengan mangkirRadiusMeters. */
  stationaryRadiusMeters: number;
  /** Durasi titik diam di luar checkpoint sebelum dianggap mangkir (default: 30 menit). */
  mangkirMinutes: number;
  /** Durasi minimum titik diam untuk peringatan awal berhenti tidak terjadwal (default: 5 menit). */
  minDwellMinutes: number;
  /** Batas atas kecepatan pergerakan lambat yang dianggap macet (default: 12 km/jam). */
  trafficMaxSpeedKmh: number;
  /** Kecepatan rata-rata referensi untuk estimasi waktu tempuh normal (default: 30 km/jam). */
  normalAvgSpeedKmh: number;
  /** Toleransi keterlambatan (menit) sebelum ditandai wajib diberi alasan (default: 15 menit). */
  delayToleranceMinutes: number;
  /** Alias kompatibilitas dengan existingClientRadiusMeters. */
  visitMatchRadiusMeters: number;
  offlineQueueEnabled: boolean;
}

export const GPS_ROUTE_PREFS_STORAGE_KEY = 'gmg_gps_route_prefs_v1';
export const GPS_ROUTE_PREFS_EVENT = 'gmg:gps-route-prefs-change';

export const DEFAULT_GPS_ROUTE_PREFS: GpsRoutePreferences = {
  enabled: true,
  intervalMinutes: 3,
  existingClientRadiusMeters: 150,
  newCustomerRadiusMeters: 100,
  mangkirRadiusMeters: 50,
  stationaryRadiusMeters: 50,
  mangkirMinutes: 30,
  minDwellMinutes: 5,
  trafficMaxSpeedKmh: 12,
  normalAvgSpeedKmh: 30,
  delayToleranceMinutes: 15,
  visitMatchRadiusMeters: 150,
  offlineQueueEnabled: true,
};

const VALID_GPS_INTERVALS = new Set<number>([1, 2, 3, 5, 10]);

export function normalizeGpsRoutePrefs(
  raw: Partial<GpsRoutePreferences> | null | undefined,
): GpsRoutePreferences {
  const intervalRaw = Number(raw?.intervalMinutes);
  const intervalMinutes: GpsUpdateIntervalMinutes = VALID_GPS_INTERVALS.has(intervalRaw)
    ? (intervalRaw as GpsUpdateIntervalMinutes)
    : DEFAULT_GPS_ROUTE_PREFS.intervalMinutes;

  const existingRaw = Number(raw?.existingClientRadiusMeters ?? raw?.visitMatchRadiusMeters);
  const existingClientRadiusMeters = Number.isFinite(existingRaw)
    ? Math.min(500, Math.max(50, Math.round(existingRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.existingClientRadiusMeters;

  const newCustRaw = Number(raw?.newCustomerRadiusMeters);
  const newCustomerRadiusMeters = Number.isFinite(newCustRaw)
    ? Math.min(400, Math.max(35, Math.round(newCustRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.newCustomerRadiusMeters;

  const mangkirRadRaw = Number(raw?.mangkirRadiusMeters ?? raw?.stationaryRadiusMeters);
  const mangkirRadiusMeters = Number.isFinite(mangkirRadRaw)
    ? Math.min(250, Math.max(25, Math.round(mangkirRadRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.mangkirRadiusMeters;

  const mangkirMinRaw = Number(raw?.mangkirMinutes);
  const mangkirMinutes = Number.isFinite(mangkirMinRaw)
    ? Math.min(120, Math.max(10, Math.round(mangkirMinRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.mangkirMinutes;

  const dwellRaw = Number(raw?.minDwellMinutes);
  const minDwellMinutes = Number.isFinite(dwellRaw)
    ? Math.min(mangkirMinutes, Math.max(2, Math.round(dwellRaw)))
    : Math.min(mangkirMinutes, DEFAULT_GPS_ROUTE_PREFS.minDwellMinutes);

  const speedRaw = Number(raw?.trafficMaxSpeedKmh);
  const trafficMaxSpeedKmh = Number.isFinite(speedRaw)
    ? Math.min(30, Math.max(4, Math.round(speedRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.trafficMaxSpeedKmh;

  const normalSpeedRaw = Number(raw?.normalAvgSpeedKmh);
  const normalAvgSpeedKmh = Number.isFinite(normalSpeedRaw)
    ? Math.min(80, Math.max(15, Math.round(normalSpeedRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.normalAvgSpeedKmh;

  const tolRaw = Number(raw?.delayToleranceMinutes);
  const delayToleranceMinutes = Number.isFinite(tolRaw)
    ? Math.min(60, Math.max(5, Math.round(tolRaw)))
    : DEFAULT_GPS_ROUTE_PREFS.delayToleranceMinutes;

  return {
    enabled:
      typeof raw?.enabled === 'boolean'
        ? raw.enabled
        : DEFAULT_GPS_ROUTE_PREFS.enabled,
    intervalMinutes,
    existingClientRadiusMeters,
    newCustomerRadiusMeters,
    mangkirRadiusMeters,
    stationaryRadiusMeters: mangkirRadiusMeters,
    mangkirMinutes,
    minDwellMinutes,
    trafficMaxSpeedKmh,
    normalAvgSpeedKmh,
    delayToleranceMinutes,
    visitMatchRadiusMeters: existingClientRadiusMeters,
    offlineQueueEnabled:
      typeof raw?.offlineQueueEnabled === 'boolean'
        ? raw.offlineQueueEnabled
        : DEFAULT_GPS_ROUTE_PREFS.offlineQueueEnabled,
  };
}

export function readGpsRoutePrefs(): GpsRoutePreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_GPS_ROUTE_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(GPS_ROUTE_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GPS_ROUTE_PREFS };
    return normalizeGpsRoutePrefs(JSON.parse(raw) as Partial<GpsRoutePreferences>);
  } catch {
    return { ...DEFAULT_GPS_ROUTE_PREFS };
  }
}

export function saveGpsRoutePrefs(
  next: Partial<GpsRoutePreferences>,
): GpsRoutePreferences {
  const merged = normalizeGpsRoutePrefs({ ...readGpsRoutePrefs(), ...next });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        GPS_ROUTE_PREFS_STORAGE_KEY,
        JSON.stringify(merged),
      );
      window.dispatchEvent(
        new CustomEvent<GpsRoutePreferences>(GPS_ROUTE_PREFS_EVENT, {
          detail: merged,
        }),
      );
    } catch {
      // Abaikan error penyimpanan browser
    }
  }
  return merged;
}

export function subscribeGpsRoutePrefs(
  onChange: (prefs: GpsRoutePreferences) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<GpsRoutePreferences>).detail;
    onChange(normalizeGpsRoutePrefs(detail ?? readGpsRoutePrefs()));
  };
  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === GPS_ROUTE_PREFS_STORAGE_KEY) {
      onChange(readGpsRoutePrefs());
    }
  };
  window.addEventListener(GPS_ROUTE_PREFS_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(GPS_ROUTE_PREFS_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

/* ===========================
   STORAGE INSPECTOR HELPERS
   =========================== */

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 1 : 2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export type LocalStorageCategory = 'preferensi' | 'cache_data' | 'sesi' | 'lainnya';

export function categorizeLocalStorageKey(key: string): LocalStorageCategory {
  const k = (key || '').toLowerCase();
  if (
    k.includes('pref') ||
    k.includes('theme') ||
    k.includes('tema') ||
    k.includes('compression') ||
    k.includes('upload_optimization') ||
    k.includes('notification') ||
    k.includes('display') ||
    k.includes('view')
  ) {
    return 'preferensi';
  }
  if (k.includes('token') || k.includes('session') || k.includes('route')) {
    return 'sesi';
  }
  if (k.includes('cache') || k.includes('d1') || k.includes('rak') || k.includes('gmg_')) {
    return 'cache_data';
  }
  return 'lainnya';
}

export interface StorageKeyEntry {
  key: string;
  bytes: number;
  category: LocalStorageCategory;
}

export function measureStorageEntries(
  entries: ReadonlyArray<{ key: string; value: string }>,
): { totalBytes: number; items: StorageKeyEntry[] } {
  const items: StorageKeyEntry[] = [];
  let totalBytes = 0;

  for (const entry of entries) {
    const keyBytes = entry.key.length * 2;
    const valBytes = entry.value.length * 2;
    const bytes = keyBytes + valBytes;
    totalBytes += bytes;
    items.push({
      key: entry.key,
      bytes,
      category: categorizeLocalStorageKey(entry.key),
    });
  }

  items.sort((a, b) => b.bytes - a.bytes);
  return { totalBytes, items };
}

export function parseDocumentCookies(
  cookieHeader: string,
): Array<{ name: string; bytes: number }> {
  if (!cookieHeader || !cookieHeader.trim()) return [];
  const parts = cookieHeader.split(';');
  const results: Array<{ name: string; bytes: number }> = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    const name = eqIdx >= 0 ? trimmed.slice(0, eqIdx).trim() : trimmed;
    if (!name) continue;
    results.push({ name, bytes: trimmed.length });
  }
  return results;
}
