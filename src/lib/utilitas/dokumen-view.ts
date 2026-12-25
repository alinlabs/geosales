import {
  buildGoogleEmbedUrl,
  buildGooglePreviewUrl,
  buildGoogleThumbnailUrl,
  validateGoogleWorkspaceEmbedUrl,
} from '@/lib/utilitas/google-workspace';
import type { DokumenFilingRecord } from '@/types/blueprint';

export type GdriveOrganizationMode = 'semua' | 'folder';
export type GdriveLayoutMode = 'grid' | 'list';

export interface GdriveViewPrefs {
  mode: GdriveOrganizationMode;
  layout: GdriveLayoutMode;
}

export const GDRIVE_VIEW_PREFS_STORAGE_KEY = 'gmg_gdrive_view_prefs';

export const DEFAULT_GDRIVE_VIEW_PREFS: GdriveViewPrefs = {
  mode: 'semua',
  layout: 'grid',
};

const KNOWN_COMPOUND_EXTS = new Set([
  '.tar.gz',
  '.tar.bz2',
  '.tar.xz',
  '.tar.zst',
]);

const SAFE_THUMBNAIL_HOSTS = new Set([
  'drive.google.com',
  'lh3.googleusercontent.com',
  'docs.google.com',
]);

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/i;
const PDF_EXT_RE = /\.pdf$/i;
const SHEET_EXT_RE = /\.(sheet|gsheet|xlsx|xls|xlsm|csv|ods)$/i;
const DOCS_EXT_RE = /\.(docs|gdoc|doc|docx|odt|rtf|txt)$/i;
const SLIDE_EXT_RE = /\.(ppt|pptx|pps|ppsx|odp|key|slides|gslides)$/i;

export function parseGdriveViewPrefs(raw: unknown): GdriveViewPrefs {
  if (!raw) return { ...DEFAULT_GDRIVE_VIEW_PREFS };
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return { ...DEFAULT_GDRIVE_VIEW_PREFS };
    }
  }
  if (!candidate || typeof candidate !== 'object') {
    return { ...DEFAULT_GDRIVE_VIEW_PREFS };
  }
  const obj = candidate as Record<string, unknown>;
  const mode: GdriveOrganizationMode =
    obj.mode === 'folder' || obj.mode === 'semua'
      ? obj.mode
      : DEFAULT_GDRIVE_VIEW_PREFS.mode;
  const layout: GdriveLayoutMode =
    obj.layout === 'list' || obj.layout === 'grid'
      ? obj.layout
      : DEFAULT_GDRIVE_VIEW_PREFS.layout;
  return { mode, layout };
}

export function readGdriveViewPrefs(): GdriveViewPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_GDRIVE_VIEW_PREFS };
  try {
    return parseGdriveViewPrefs(
      window.localStorage.getItem(GDRIVE_VIEW_PREFS_STORAGE_KEY),
    );
  } catch {
    return { ...DEFAULT_GDRIVE_VIEW_PREFS };
  }
}

export function saveGdriveViewPrefs(prefs: GdriveViewPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GDRIVE_VIEW_PREFS_STORAGE_KEY,
      JSON.stringify(parseGdriveViewPrefs(prefs)),
    );
  } catch {
    // Abaikan jika penyimpanan browser dibatasi
  }
}

export function splitFilenameExtension(name: string): {
  base: string;
  ext: string;
} {
  const clean = (name ?? '').trim();
  if (!clean) return { base: '', ext: '' };

  const lower = clean.toLowerCase();
  for (const compound of KNOWN_COMPOUND_EXTS) {
    if (lower.endsWith(compound) && clean.length > compound.length) {
      return {
        base: clean.slice(0, clean.length - compound.length),
        ext: clean.slice(clean.length - compound.length),
      };
    }
  }

  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) {
    return { base: clean, ext: '' };
  }

  const candidateExt = clean.slice(lastDot);
  // Hindari menganggap angka desimal atau spasi di belakang titik sebagai ekstensi
  if (!/^\.[a-zA-Z0-9]{1,10}$/.test(candidateExt)) {
    return { base: clean, ext: '' };
  }

  return {
    base: clean.slice(0, lastDot),
    ext: candidateExt,
  };
}

export function formatFilenameKeepExtension(
  name: string,
  maxLength = 34,
): string {
  const clean = (name ?? '').trim();
  if (!clean) return '';
  const limit = Math.max(8, Math.round(maxLength));
  if (clean.length <= limit) return clean;

  const { base, ext } = splitFilenameExtension(clean);
  if (!ext) {
    return `${clean.slice(0, limit - 3).trimEnd()}...`;
  }

  const keepBaseLen = limit - ext.length - 3;
  if (keepBaseLen <= 1) {
    return `...${ext}`;
  }

  return `${base.slice(0, keepBaseLen).trimEnd()}...${ext}`;
}

export function getDocumentDisplayName(
  doc: Pick<DokumenFilingRecord, 'judul' | 'namaFile' | 'tipe'>,
): string {
  const tipe = doc.tipe ?? 'file';
  const judul = (doc.judul ?? '').trim();
  const namaFile = (doc.namaFile ?? '').trim();

  if (tipe === 'sheets') {
    const base = judul || namaFile || 'Spreadsheet Tanpa Judul';
    const parts = splitFilenameExtension(base);
    if (parts.ext && SHEET_EXT_RE.test(parts.ext)) return base;
    if (namaFile) {
      const fileParts = splitFilenameExtension(namaFile);
      if (fileParts.ext && SHEET_EXT_RE.test(fileParts.ext)) {
        return `${base}${fileParts.ext}`;
      }
    }
    return `${base}.sheet`;
  }

  if (tipe === 'docs') {
    const base = judul || namaFile || 'Dokumen Tanpa Judul';
    const parts = splitFilenameExtension(base);
    if (parts.ext && DOCS_EXT_RE.test(parts.ext)) return base;
    if (namaFile) {
      const fileParts = splitFilenameExtension(namaFile);
      if (fileParts.ext && DOCS_EXT_RE.test(fileParts.ext)) {
        return `${base}${fileParts.ext}`;
      }
    }
    return `${base}.docs`;
  }

  if (judul) {
    const judulParts = splitFilenameExtension(judul);
    if (judulParts.ext) return judul;
    if (namaFile) {
      const fileParts = splitFilenameExtension(namaFile);
      if (fileParts.ext) {
        return `${judul}${fileParts.ext}`;
      }
    }
    return judul;
  }

  return namaFile || 'Berkas Tanpa Nama';
}

export function sanitizeGoogleThumbnailUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!SAFE_THUMBNAIL_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveGdriveThumbnailUrl(
  doc: Pick<DokumenFilingRecord, 'googleFileId' | 'thumbnailUrl'>,
  size = 600,
): string | null {
  const fromField = sanitizeGoogleThumbnailUrl(doc.thumbnailUrl);
  if (fromField && size === 600) return fromField;
  if (doc.googleFileId) {
    const built = buildGoogleThumbnailUrl(doc.googleFileId, size);
    if (built) return built;
  }
  return fromField;
}

export function isImageDocument(
  doc: Pick<DokumenFilingRecord, 'mimeType' | 'namaFile' | 'judul' | 'tipe'>,
): boolean {
  if (doc.tipe === 'docs' || doc.tipe === 'sheets') return false;
  const mime = (doc.mimeType ?? '').trim().toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (IMAGE_EXT_RE.test((doc.namaFile ?? '').trim())) return true;
  return IMAGE_EXT_RE.test((doc.judul ?? '').trim());
}

export function isPdfDocument(
  doc: Pick<DokumenFilingRecord, 'mimeType' | 'namaFile' | 'judul' | 'tipe'>,
): boolean {
  if (doc.tipe === 'docs' || doc.tipe === 'sheets') return false;
  const mime = (doc.mimeType ?? '').trim().toLowerCase();
  if (mime === 'application/pdf') return true;
  if (PDF_EXT_RE.test((doc.namaFile ?? '').trim())) return true;
  return PDF_EXT_RE.test((doc.judul ?? '').trim());
}

export type DokumenCardCategory =
  | 'pdf'
  | 'sheet'
  | 'docs'
  | 'slide'
  | 'image'
  | 'default';

export function getDocumentCardCategory(
  doc: Pick<DokumenFilingRecord, 'mimeType' | 'namaFile' | 'judul' | 'tipe'>,
): DokumenCardCategory {
  if (isPdfDocument(doc)) return 'pdf';
  const tipe = doc.tipe ?? 'file';
  const mime = (doc.mimeType ?? '').trim().toLowerCase();
  const namaFile = (doc.namaFile ?? '').trim();
  const judul = (doc.judul ?? '').trim();

  if (
    tipe === 'sheets' ||
    mime.includes('spreadsheet') ||
    mime === 'text/csv' ||
    mime === 'application/vnd.ms-excel' ||
    SHEET_EXT_RE.test(namaFile) ||
    SHEET_EXT_RE.test(judul)
  ) {
    return 'sheet';
  }

  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    SLIDE_EXT_RE.test(namaFile) ||
    SLIDE_EXT_RE.test(judul)
  ) {
    return 'slide';
  }

  if (
    tipe === 'docs' ||
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    mime === 'application/vnd.google-apps.document' ||
    DOCS_EXT_RE.test(namaFile) ||
    DOCS_EXT_RE.test(judul)
  ) {
    return 'docs';
  }

  if (isImageDocument(doc)) return 'image';

  return 'default';
}

export function isSpreadsheetDocument(
  doc: Pick<DokumenFilingRecord, 'mimeType' | 'namaFile' | 'judul' | 'tipe'>,
  overrideMime?: string | null,
): boolean {
  const effectiveDoc = overrideMime ? { ...doc, mimeType: overrideMime } : doc;
  return getDocumentCardCategory(effectiveDoc) === 'sheet';
}

export interface DokumenPreviewSurfaceClasses {
  containerClass: string;
  frameClass: string;
  imageClass: string;
  layoutMode: 'full-bleed';
}

export interface DokumenPreviewSurfaceOptions {
  /** True when rendering Google Drive's dark /file/d/.../preview viewer */
  isDriveFilePreview?: boolean;
}

/**
 * Returns frameless full-bleed preview container/frame classes (edge-to-edge top/bottom/left/right, no black bars or card border).
 */
export function getPreviewSurfaceClasses(
  isSpreadsheet: boolean,
  options?: DokumenPreviewSurfaceOptions,
): DokumenPreviewSurfaceClasses {
  const isDriveFilePreview = Boolean(options?.isDriveFilePreview) && !isSpreadsheet;
  const bgClass = isDriveFilePreview
    ? 'bg-[#1d1e1f]'
    : 'bg-[var(--warna-permukaan-sekunder)]';

  return {
    layoutMode: 'full-bleed',
    containerClass: `relative flex h-full min-h-0 w-full flex-1 items-center justify-center overflow-hidden p-0 ${bgClass}`,
    frameClass: 'relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden',
    imageClass: 'block max-h-full max-w-full select-none object-contain',
  };
}

export const PREVIEW_ZOOM_MIN = 0.5;
export const PREVIEW_ZOOM_MAX = 3;
export const PREVIEW_ZOOM_STEP = 0.25;

export interface PreviewPanOffset {
  x: number;
  y: number;
}

export function clampPreviewZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  const clamped = Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, zoom));
  return Math.round(clamped * 100) / 100;
}

export function stepPreviewZoom(
  current: number,
  direction: 'in' | 'out',
  step = PREVIEW_ZOOM_STEP,
): number {
  const base = clampPreviewZoom(current);
  const delta = direction === 'in' ? step : -step;
  return clampPreviewZoom(Math.round((base + delta) / step) * step);
}

export function computePinchZoomScale(
  startDistance: number,
  currentDistance: number,
  startZoom: number,
): number {
  if (
    !Number.isFinite(startDistance) ||
    !Number.isFinite(currentDistance) ||
    startDistance <= 0
  ) {
    return clampPreviewZoom(startZoom);
  }
  const ratio = currentDistance / startDistance;
  return clampPreviewZoom(startZoom * ratio);
}

export function computeWheelZoomScale(
  currentZoom: number,
  deltaY: number,
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return clampPreviewZoom(currentZoom);
  }
  // Eksponensial lembut mengikuti kecepatan cubitan trackpad
  const factor = Math.exp(-deltaY * 0.0025);
  return clampPreviewZoom(currentZoom * factor);
}

export function clampPreviewPan(
  pan: PreviewPanOffset,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
): PreviewPanOffset {
  const safeZoom = clampPreviewZoom(zoom);
  if (safeZoom <= 1) {
    return { x: 0, y: 0 };
  }
  const maxX = Math.max(0, (viewportWidth * (safeZoom - 1)) / 2);
  const maxY = Math.max(0, (viewportHeight * (safeZoom - 1)) / 2);
  const x = Number.isFinite(pan.x) ? Math.min(maxX, Math.max(-maxX, pan.x)) : 0;
  const y = Number.isFinite(pan.y) ? Math.min(maxY, Math.max(-maxY, pan.y)) : 0;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

export function formatPreviewZoomPercent(zoom: number): string {
  return `${Math.round(clampPreviewZoom(zoom) * 100)}%`;
}

export function isGoogleDriveFilePreviewUrl(
  url: string | null | undefined,
): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'drive.google.com' &&
      /^\/file\/d\/[a-zA-Z0-9_-]{10,120}\/preview(?:\/|$)/.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

export interface DokumenCardTheme {
  category: DokumenCardCategory;
  cardClass: string;
  rowClass: string;
  thumbBgClass: string;
  thumbBorderClass: string;
  iconClass: string;
  badgeClass: string;
  textClass: string;
  menuSlotClass: string;
  menuButtonClass: string;
}

const CARD_THEME_MAP: Record<DokumenCardCategory, Omit<DokumenCardTheme, 'category'>> = {
  pdf: {
    cardClass: 'border-red-500/45 bg-red-500/[0.07] hover:border-red-500',
    rowClass: 'border-red-500/45 bg-red-500/[0.07] hover:border-red-500',
    thumbBgClass: 'bg-red-500/[0.12]',
    thumbBorderClass: 'border-red-500/35',
    iconClass: 'text-red-500',
    badgeClass: 'text-red-500',
    textClass: 'text-[var(--warna-teks-utama)]',
    menuSlotClass:
      'border-[var(--warna-border)]/70 bg-[var(--warna-permukaan)]/85 backdrop-blur-[2px]',
    menuButtonClass: '',
  },
  sheet: {
    cardClass: 'border-emerald-500/45 bg-emerald-500/[0.07] hover:border-emerald-500',
    rowClass: 'border-emerald-500/45 bg-emerald-500/[0.07] hover:border-emerald-500',
    thumbBgClass: 'bg-emerald-500/[0.12]',
    thumbBorderClass: 'border-emerald-500/35',
    iconClass: 'text-emerald-500',
    badgeClass: 'text-emerald-500',
    textClass: 'text-[var(--warna-teks-utama)]',
    menuSlotClass:
      'border-[var(--warna-border)]/70 bg-[var(--warna-permukaan)]/85 backdrop-blur-[2px]',
    menuButtonClass: '',
  },
  docs: {
    cardClass: 'border-blue-500/45 bg-blue-500/[0.07] hover:border-blue-500',
    rowClass: 'border-blue-500/45 bg-blue-500/[0.07] hover:border-blue-500',
    thumbBgClass: 'bg-blue-500/[0.12]',
    thumbBorderClass: 'border-blue-500/35',
    iconClass: 'text-blue-500',
    badgeClass: 'text-blue-500',
    textClass: 'text-[var(--warna-teks-utama)]',
    menuSlotClass:
      'border-[var(--warna-border)]/70 bg-[var(--warna-permukaan)]/85 backdrop-blur-[2px]',
    menuButtonClass: '',
  },
  slide: {
    cardClass: 'border-amber-500/50 bg-amber-500/[0.09] hover:border-amber-500',
    rowClass: 'border-amber-500/50 bg-amber-500/[0.09] hover:border-amber-500',
    thumbBgClass: 'bg-amber-500/[0.14]',
    thumbBorderClass: 'border-amber-500/40',
    iconClass: 'text-amber-500',
    badgeClass: 'text-amber-500',
    textClass: 'text-[var(--warna-teks-utama)]',
    menuSlotClass:
      'border-[var(--warna-border)]/70 bg-[var(--warna-permukaan)]/85 backdrop-blur-[2px]',
    menuButtonClass: '',
  },
  image: {
    cardClass:
      'border-[var(--warna-border)] bg-[var(--warna-permukaan)] hover:border-[var(--warna-aksen-emas)]',
    rowClass:
      'border-[var(--warna-border)] bg-[var(--warna-permukaan)] hover:border-[var(--warna-aksen-emas)]',
    thumbBgClass: 'bg-[var(--warna-permukaan-sekunder)]',
    thumbBorderClass: 'border-[var(--warna-border)]',
    iconClass: 'text-[var(--warna-aksen-emas)]',
    badgeClass: 'text-[var(--warna-teks-muted)]',
    textClass: 'text-[var(--warna-teks-utama)]',
    menuSlotClass:
      'border-[var(--warna-border)]/70 bg-[var(--warna-permukaan)]/85 backdrop-blur-[2px]',
    menuButtonClass: '',
  },
  default: {
    cardClass:
      'border-[var(--warna-border)] bg-[var(--warna-permukaan)] hover:border-[var(--warna-aksen-emas)]',
    rowClass:
      'border-[var(--warna-border)] bg-[var(--warna-permukaan)] hover:border-[var(--warna-aksen-emas)]',
    thumbBgClass: 'bg-[var(--warna-permukaan-sekunder)]',
    thumbBorderClass: 'border-[var(--warna-border)]',
    iconClass: 'text-[var(--warna-aksen-emas)]',
    badgeClass: 'text-[var(--warna-teks-muted)]',
    textClass: 'text-[var(--warna-teks-utama)]',
    menuSlotClass:
      'border-[var(--warna-border)]/70 bg-[var(--warna-permukaan)]/85 backdrop-blur-[2px]',
    menuButtonClass: '',
  },
};

export function getDocumentCardTheme(
  doc: Pick<DokumenFilingRecord, 'mimeType' | 'namaFile' | 'judul' | 'tipe'>,
): DokumenCardTheme {
  const category = getDocumentCardCategory(doc);
  return { category, ...CARD_THEME_MAP[category] };
}

export interface GdriveFolderSummary {
  name: string;
  count: number;
  previewDocs: DokumenFilingRecord[];
}

export function groupDocsByFolder(
  docs: readonly DokumenFilingRecord[],
  knownFolderNames: readonly string[] = [],
): GdriveFolderSummary[] {
  const map = new Map<string, DokumenFilingRecord[]>();

  for (const rawName of knownFolderNames) {
    const clean = rawName.trim();
    if (!clean) continue;
    if (!map.has(clean)) map.set(clean, []);
  }

  for (const doc of docs) {
    const folder = (doc.kategoriRak ?? '').trim() || 'Umum';
    const existing = map.get(folder);
    if (existing) {
      existing.push(doc);
    } else {
      map.set(folder, [doc]);
    }
  }

  return Array.from(map.entries())
    .map(([name, list]) => ({
      name,
      count: list.length,
      previewDocs: list.slice(0, 4),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export type DokumenPreviewMode =
  | 'image'
  | 'iframe'
  | 'workspace'
  | 'local_binary'
  | 'none';

export interface DokumenPreviewSpec {
  mode: DokumenPreviewMode;
  src: string | null;
  iframeFallbackSrc: string | null;
}

export type DokumenInteractionMode = 'preview' | 'edit';

export function getSafePreviewSpec(
  doc: DokumenFilingRecord,
  interactionMode: DokumenInteractionMode = 'preview',
): DokumenPreviewSpec {
  const tipe = doc.tipe ?? 'file';

  if (tipe === 'docs' || tipe === 'sheets') {
    const buildUrl =
      interactionMode === 'edit' ? buildGoogleEmbedUrl : buildGooglePreviewUrl;
    if (doc.googleFileId) {
      const targetUrl = buildUrl(doc.googleFileId, tipe);
      if (targetUrl) {
        return { mode: 'iframe', src: targetUrl, iframeFallbackSrc: targetUrl };
      }
    }
    const candidate = doc.googleEmbedUrl || doc.urlBerkas;
    if (candidate) {
      const checked = validateGoogleWorkspaceEmbedUrl(candidate, tipe);
      if (checked.ok) {
        const targetUrl =
          interactionMode === 'edit'
            ? checked.embedUrl
            : buildGooglePreviewUrl(checked.fileId, checked.kind);
        return {
          mode: 'iframe',
          src: targetUrl,
          iframeFallbackSrc: targetUrl,
        };
      }
    }
    return { mode: 'workspace', src: null, iframeFallbackSrc: null };
  }

  if (doc.googleFileId) {
    const previewIframe = buildGoogleEmbedUrl(doc.googleFileId, 'file');
    if (isImageDocument(doc)) {
      const highResThumb = buildGoogleThumbnailUrl(doc.googleFileId, 1600);
      return {
        mode: 'image',
        src: highResThumb || previewIframe || null,
        iframeFallbackSrc: previewIframe || null,
      };
    }
    if (previewIframe) {
      return {
        mode: 'iframe',
        src: previewIframe,
        iframeFallbackSrc: previewIframe,
      };
    }
  }

  if (doc.mediaId) {
    return { mode: 'local_binary', src: null, iframeFallbackSrc: null };
  }

  if (doc.googleEmbedUrl) {
    try {
      const parsed = new URL(doc.googleEmbedUrl);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname.toLowerCase() === 'drive.google.com' ||
          parsed.hostname.toLowerCase() === 'docs.google.com')
      ) {
        return {
          mode: 'iframe',
          src: parsed.toString(),
          iframeFallbackSrc: parsed.toString(),
        };
      }
    } catch {
      // Lanjut ke none
    }
  }

  return { mode: 'none', src: null, iframeFallbackSrc: null };
}

export interface FloatingFabPosition {
  x: number;
  y: number;
}

export const GDRIVE_FAB_POS_STORAGE_KEY = 'gmg_gdrive_fab_pos';
export const GDRIVE_FAB_SIZE = 44;
export const GDRIVE_FAB_MARGIN = 12;
export const GDRIVE_FAB_DRAG_THRESHOLD = 6;

export function clampFabPosition(
  pos: FloatingFabPosition,
  viewportWidth: number,
  viewportHeight: number,
  buttonSize = GDRIVE_FAB_SIZE,
  margin = GDRIVE_FAB_MARGIN,
): FloatingFabPosition {
  const maxX = Math.max(margin, viewportWidth - buttonSize - margin);
  const maxY = Math.max(margin, viewportHeight - buttonSize - margin);
  return {
    x: Math.min(maxX, Math.max(margin, Math.round(pos.x))),
    y: Math.min(maxY, Math.max(margin, Math.round(pos.y))),
  };
}

export function getDefaultFabPosition(
  viewportWidth: number,
  viewportHeight: number,
  buttonSize = GDRIVE_FAB_SIZE,
  margin = 16,
): FloatingFabPosition {
  return clampFabPosition(
    {
      x: viewportWidth - buttonSize - margin,
      y: viewportHeight - buttonSize - margin,
    },
    viewportWidth,
    viewportHeight,
    buttonSize,
    GDRIVE_FAB_MARGIN,
  );
}

export function parseFabPosition(raw: unknown): FloatingFabPosition | null {
  if (!raw) return null;
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!candidate || typeof candidate !== 'object') return null;
  const obj = candidate as Record<string, unknown>;
  if (
    typeof obj.x !== 'number' ||
    typeof obj.y !== 'number' ||
    !Number.isFinite(obj.x) ||
    !Number.isFinite(obj.y)
  ) {
    return null;
  }
  return { x: Math.round(obj.x), y: Math.round(obj.y) };
}

export function readFabPosition(): FloatingFabPosition | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseFabPosition(
      window.localStorage.getItem(GDRIVE_FAB_POS_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

export function saveFabPosition(pos: FloatingFabPosition): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GDRIVE_FAB_POS_STORAGE_KEY,
      JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) }),
    );
  } catch {
    // Abaikan jika penyimpanan browser dibatasi
  }
}

export function hasExceededDragThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  threshold = GDRIVE_FAB_DRAG_THRESHOLD,
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) >= threshold;
}

export function getFabMenuPlacement(
  pos: FloatingFabPosition,
  viewportWidth: number,
  viewportHeight: number,
  buttonSize = GDRIVE_FAB_SIZE,
): { vertical: 'top' | 'bottom'; horizontal: 'left' | 'right' } {
  const centerX = pos.x + buttonSize / 2;
  const centerY = pos.y + buttonSize / 2;
  return {
    vertical: centerY < viewportHeight / 2 ? 'bottom' : 'top',
    horizontal: centerX < viewportWidth / 2 ? 'left' : 'right',
  };
}

