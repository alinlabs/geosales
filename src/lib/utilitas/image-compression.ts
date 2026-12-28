/**
 * Utilitas kompresi gambar optimal berbasis Canvas & WebP untuk unggahan ImageKit.
 * - Menjaga rasio aspek asli 100% tanpa crop atau distorsi
 * - Membatasi sisi terpanjang maksimal `maxPx` (default: 1080px), tanpa upscale
 * - Mengonversi output ke format WebP terkompresi
 */

export const IMAGE_COMPRESSION_STORAGE_KEY = 'gmg_imagekit_compression_prefs_v1';
export const IMAGE_COMPRESSION_EVENT = 'gmg:image-compression-prefs-change';

export const DEFAULT_IMAGE_MAX_DIMENSION = 1080;
export const DEFAULT_IMAGE_WEBP_QUALITY = 82; // 0-100 untuk seekbar
export const MIN_IMAGE_WEBP_QUALITY = 50;
export const MAX_IMAGE_WEBP_QUALITY = 95;
export const MIN_IMAGE_MAX_DIMENSION = 480;
export const MAX_IMAGE_MAX_DIMENSION = 1920;

export interface ImageCompressionPreferences {
  enabled: boolean;
  maxDimensionPx: number;
  qualityPercent: number;
}

export const DEFAULT_IMAGE_COMPRESSION_PREFS: ImageCompressionPreferences = {
  enabled: true,
  maxDimensionPx: DEFAULT_IMAGE_MAX_DIMENSION,
  qualityPercent: DEFAULT_IMAGE_WEBP_QUALITY,
};

export interface ResizedDimensions {
  width: number;
  height: number;
  resized: boolean;
}

export interface CompressionResultMeta {
  compressed: boolean;
  reason?: 'disabled' | 'unsupported_format' | 'kept_original_smaller' | 'encode_failed';
  originalWidth?: number;
  originalHeight?: number;
  outputWidth?: number;
  outputHeight?: number;
  originalBytes: number;
  outputBytes: number;
  savedBytes: number;
  savedPercent: number;
  outputMimeType: string;
  outputFileName: string;
}

export function clampCompressionPrefs(
  raw: Partial<ImageCompressionPreferences> | null | undefined,
): ImageCompressionPreferences {
  const enabled =
    typeof raw?.enabled === 'boolean'
      ? raw.enabled
      : DEFAULT_IMAGE_COMPRESSION_PREFS.enabled;

  const rawMax = Number(raw?.maxDimensionPx);
  const maxDimensionPx = Number.isFinite(rawMax)
    ? Math.min(
        MAX_IMAGE_MAX_DIMENSION,
        Math.max(MIN_IMAGE_MAX_DIMENSION, Math.round(rawMax)),
      )
    : DEFAULT_IMAGE_MAX_DIMENSION;

  const rawQuality = Number(raw?.qualityPercent);
  const qualityPercent = Number.isFinite(rawQuality)
    ? Math.min(
        MAX_IMAGE_WEBP_QUALITY,
        Math.max(MIN_IMAGE_WEBP_QUALITY, Math.round(rawQuality)),
      )
    : DEFAULT_IMAGE_WEBP_QUALITY;

  return {
    enabled,
    maxDimensionPx,
    qualityPercent,
  };
}

export function readStoredCompressionPrefs(): ImageCompressionPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_IMAGE_COMPRESSION_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(IMAGE_COMPRESSION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_IMAGE_COMPRESSION_PREFS };
    const parsed = JSON.parse(raw) as Partial<ImageCompressionPreferences>;
    return clampCompressionPrefs(parsed);
  } catch {
    return { ...DEFAULT_IMAGE_COMPRESSION_PREFS };
  }
}

export function saveStoredCompressionPrefs(
  next: Partial<ImageCompressionPreferences>,
): ImageCompressionPreferences {
  const normalized = clampCompressionPrefs(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        IMAGE_COMPRESSION_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      window.dispatchEvent(
        new CustomEvent<ImageCompressionPreferences>(IMAGE_COMPRESSION_EVENT, {
          detail: normalized,
        }),
      );
    } catch {
      // Abaikan jika penyimpanan browser dibatasi (private mode / quota)
    }
  }
  return normalized;
}

export const UPLOAD_OPTIMIZATION_STORAGE_KEY = 'gmg_upload_optimization_prefs_v1';
export const UPLOAD_OPTIMIZATION_EVENT = 'gmg:upload-optimization-prefs-change';

export type UploadScopeId = 'catatan' | 'keuangan' | 'media' | 'gdriveImage';
export type PdfCompressionMode = 'ringan' | 'seimbang' | 'maksimal';

export const IMAGE_DIMENSION_PRESETS: readonly number[] = [
  640, 720, 1080, 1280, 1440, 1920,
];

export interface PdfCompressionPreferences {
  enabled: boolean;
  mode: PdfCompressionMode;
  triggerMinMb: number;
}

export interface UploadOptimizationPreferences
  extends ImageCompressionPreferences {
  stripExif: boolean;
  keepOriginalIfSmaller: boolean;
  scopes: Record<UploadScopeId, boolean>;
  pdfCompression: PdfCompressionPreferences;
}

export const DEFAULT_UPLOAD_OPTIMIZATION_PREFS: UploadOptimizationPreferences = {
  ...DEFAULT_IMAGE_COMPRESSION_PREFS,
  stripExif: true,
  keepOriginalIfSmaller: true,
  scopes: {
    catatan: true,
    keuangan: true,
    media: true,
    gdriveImage: false,
  },
  pdfCompression: {
    enabled: true,
    mode: 'seimbang',
    triggerMinMb: 2,
  },
};

export function clampUploadOptimizationPrefs(
  raw:
    | (Partial<Omit<UploadOptimizationPreferences, 'scopes' | 'pdfCompression'>> & {
        scopes?: Partial<Record<UploadScopeId, boolean>>;
        pdfCompression?: Partial<PdfCompressionPreferences>;
      })
    | null
    | undefined,
): UploadOptimizationPreferences {
  const base = clampCompressionPrefs(raw);

  const stripExif =
    typeof raw?.stripExif === 'boolean'
      ? raw.stripExif
      : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.stripExif;

  const keepOriginalIfSmaller =
    typeof raw?.keepOriginalIfSmaller === 'boolean'
      ? raw.keepOriginalIfSmaller
      : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.keepOriginalIfSmaller;

  const rawScopes = raw?.scopes;
  const scopes: Record<UploadScopeId, boolean> = {
    catatan:
      typeof rawScopes?.catatan === 'boolean'
        ? rawScopes.catatan
        : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.scopes.catatan,
    keuangan:
      typeof rawScopes?.keuangan === 'boolean'
        ? rawScopes.keuangan
        : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.scopes.keuangan,
    media:
      typeof rawScopes?.media === 'boolean'
        ? rawScopes.media
        : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.scopes.media,
    gdriveImage:
      typeof rawScopes?.gdriveImage === 'boolean'
        ? rawScopes.gdriveImage
        : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.scopes.gdriveImage,
  };

  const rawPdf = raw?.pdfCompression;
  const modeCandidate = rawPdf?.mode;
  const pdfMode: PdfCompressionMode =
    modeCandidate === 'ringan' ||
    modeCandidate === 'seimbang' ||
    modeCandidate === 'maksimal'
      ? modeCandidate
      : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.pdfCompression.mode;

  const rawTriggerMb = Number(rawPdf?.triggerMinMb);
  const triggerMinMb = Number.isFinite(rawTriggerMb)
    ? Math.min(25, Math.max(0.5, Math.round(rawTriggerMb * 2) / 2))
    : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.pdfCompression.triggerMinMb;

  return {
    ...base,
    stripExif,
    keepOriginalIfSmaller,
    scopes,
    pdfCompression: {
      enabled:
        typeof rawPdf?.enabled === 'boolean'
          ? rawPdf.enabled
          : DEFAULT_UPLOAD_OPTIMIZATION_PREFS.pdfCompression.enabled,
      mode: pdfMode,
      triggerMinMb,
    },
  };
}

export function readUploadOptimizationPrefs(): UploadOptimizationPreferences {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS,
      scopes: { ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS.scopes },
      pdfCompression: { ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS.pdfCompression },
    };
  }
  try {
    const legacy = readStoredCompressionPrefs();
    const raw = window.localStorage.getItem(UPLOAD_OPTIMIZATION_STORAGE_KEY);
    if (!raw) {
      return clampUploadOptimizationPrefs(legacy);
    }
    const parsed = JSON.parse(raw) as Partial<UploadOptimizationPreferences>;
    return clampUploadOptimizationPrefs({
      ...legacy,
      ...parsed,
    });
  } catch {
    return {
      ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS,
      scopes: { ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS.scopes },
      pdfCompression: { ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS.pdfCompression },
    };
  }
}

export function saveUploadOptimizationPrefs(
  next: Partial<Omit<UploadOptimizationPreferences, 'scopes' | 'pdfCompression'>> & {
    scopes?: Partial<Record<UploadScopeId, boolean>>;
    pdfCompression?: Partial<PdfCompressionPreferences>;
  },
): UploadOptimizationPreferences {
  const normalized = clampUploadOptimizationPrefs(next);
  // Sinkronkan preferensi dasar ke kunci lama agar semua modul tetap kompatibel.
  saveStoredCompressionPrefs({
    enabled: normalized.enabled,
    maxDimensionPx: normalized.maxDimensionPx,
    qualityPercent: normalized.qualityPercent,
  });

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        UPLOAD_OPTIMIZATION_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      window.dispatchEvent(
        new CustomEvent<UploadOptimizationPreferences>(UPLOAD_OPTIMIZATION_EVENT, {
          detail: normalized,
        }),
      );
    } catch {
      // Abaikan jika penyimpanan browser dibatasi
    }
  }
  return normalized;
}

export function shouldCompressForScope(
  prefs: Pick<UploadOptimizationPreferences, 'enabled' | 'scopes'>,
  scope: UploadScopeId,
): boolean {
  if (!prefs.enabled) return false;
  return Boolean(prefs.scopes?.[scope]);
}

export function estimateUploadSizeAfterOptimization(params: {
  sampleImageMb: number;
  samplePdfMb: number;
  prefs: UploadOptimizationPreferences;
}): {
  estimatedImageMb: number;
  imageSavedPercent: number;
  estimatedPdfMb: number;
  pdfSavedPercent: number;
} {
  const safeImg = Math.max(0.1, Number(params.sampleImageMb) || 3);
  const safePdf = Math.max(0.1, Number(params.samplePdfMb) || 8);
  const { prefs } = params;

  let imageRatio = 1;
  if (prefs.enabled) {
    const dimFactor = Math.min(1, prefs.maxDimensionPx / 1920);
    const qualityFactor =
      0.16 + ((prefs.qualityPercent - MIN_IMAGE_WEBP_QUALITY) / (MAX_IMAGE_WEBP_QUALITY - MIN_IMAGE_WEBP_QUALITY)) * 0.44;
    imageRatio = Math.min(0.88, Math.max(0.08, qualityFactor * (0.45 + 0.55 * dimFactor)));
  }

  let pdfRatio = 1;
  if (prefs.pdfCompression.enabled && safePdf >= prefs.pdfCompression.triggerMinMb) {
    if (prefs.pdfCompression.mode === 'ringan') pdfRatio = 0.82;
    else if (prefs.pdfCompression.mode === 'seimbang') pdfRatio = 0.62;
    else pdfRatio = 0.42;
  }

  const estimatedImageMb = Math.round(safeImg * imageRatio * 100) / 100;
  const estimatedPdfMb = Math.round(safePdf * pdfRatio * 100) / 100;
  return {
    estimatedImageMb,
    imageSavedPercent: Math.max(0, Math.round((1 - estimatedImageMb / safeImg) * 100)),
    estimatedPdfMb,
    pdfSavedPercent: Math.max(0, Math.round((1 - estimatedPdfMb / safePdf) * 100)),
  };
}

/**
 * Menghitung dimensi baru dengan mempertahankan rasio aspek asli.
 * Tidak pernah memperbesar (upscale) gambar yang sudah <= maxPx.
 */
export function calculateResizedDimensions(
  width: number,
  height: number,
  maxPx = DEFAULT_IMAGE_MAX_DIMENSION,
): ResizedDimensions {
  const safeW = Math.max(1, Math.round(Number(width) || 1));
  const safeH = Math.max(1, Math.round(Number(height) || 1));
  const safeMax = Math.max(64, Math.round(Number(maxPx) || DEFAULT_IMAGE_MAX_DIMENSION));

  const longest = Math.max(safeW, safeH);
  if (longest <= safeMax) {
    return { width: safeW, height: safeH, resized: false };
  }

  const scale = safeMax / longest;
  const targetW = Math.max(1, Math.round(safeW * scale));
  const targetH = Math.max(1, Math.round(safeH * scale));
  return {
    width: targetW,
    height: targetH,
    resized: true,
  };
}

export function isCompressibleImageMime(mimeType: string): boolean {
  const normalized = (mimeType || '').trim().toLowerCase();
  return (
    normalized === 'image/jpeg' ||
    normalized === 'image/jpg' ||
    normalized === 'image/png' ||
    normalized === 'image/webp'
  );
}

export function buildWebpFileName(originalName: string): string {
  const cleaned = String(originalName || '')
    .split(/[\\/]/)
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '');

  const withoutExt = cleaned
    ? cleaned.replace(/\.[a-zA-Z0-9]+$/, '')
    : `gambar_${Date.now()}`;

  const safeBase = (withoutExt || `gambar_${Date.now()}`).slice(0, 72);
  return `${safeBase}.webp`;
}

export function estimateCompressionSavings(
  originalBytes: number,
  outputBytes: number,
): { savedBytes: number; savedPercent: number } {
  const orig = Math.max(0, Math.round(Number(originalBytes) || 0));
  const out = Math.max(0, Math.round(Number(outputBytes) || 0));
  if (orig <= 0 || out >= orig) {
    return { savedBytes: 0, savedPercent: 0 };
  }
  const savedBytes = orig - out;
  const savedPercent = Math.round((savedBytes / orig) * 100);
  return { savedBytes, savedPercent };
}

export function formatCompressionSummary(meta: CompressionResultMeta): string {
  if (!meta.compressed) {
    if (meta.reason === 'disabled') {
      return 'Unggahan asli (kompresi WebP dinonaktifkan).';
    }
    if (meta.reason === 'unsupported_format') {
      return 'Format animasi/GIF dipertahankan tanpa konversi WebP.';
    }
    if (meta.reason === 'kept_original_smaller') {
      return 'Berkas asli sudah optimal sehingga dipertahankan.';
    }
    return 'Berkas asli digunakan.';
  }

  const fmtSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  };

  const dimPart =
    meta.originalWidth &&
    meta.originalHeight &&
    meta.outputWidth &&
    meta.outputHeight
      ? ` · ${meta.originalWidth}×${meta.originalHeight} → ${meta.outputWidth}×${meta.outputHeight}px`
      : '';

  const savingsPart =
    meta.savedPercent > 0 ? ` (hemat ${meta.savedPercent}%)` : '';

  return `Optimal WebP: ${fmtSize(meta.originalBytes)} → ${fmtSize(meta.outputBytes)}${savingsPart}${dimPart}`;
}

async function decodeImageSource(
  file: File,
): Promise<{
  width: number;
  height: number;
  drawTo: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: 'from-image',
    });
    return {
      width: bitmap.width,
      height: bitmap.height,
      drawTo: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    };
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        drawTo: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca dimensi gambar.'));
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
  });
}

/**
 * Mengompresi berkas gambar di sisi klien (browser) menjadi WebP dengan
 * rasio tetap dan sisi terpanjang maksimal `maxDimensionPx` (default 1080px).
 */
export async function compressImageToOptimalWebp(
  file: File,
  prefsInput?: Partial<ImageCompressionPreferences>,
): Promise<{ file: File; meta: CompressionResultMeta }> {
  const prefs = clampCompressionPrefs(prefsInput);

  if (!prefs.enabled) {
    return {
      file,
      meta: {
        compressed: false,
        reason: 'disabled',
        originalBytes: file.size,
        outputBytes: file.size,
        savedBytes: 0,
        savedPercent: 0,
        outputMimeType: file.type,
        outputFileName: file.name,
      },
    };
  }

  const effectiveMime = (file.type || '').toLowerCase();
  if (!isCompressibleImageMime(effectiveMime)) {
    return {
      file,
      meta: {
        compressed: false,
        reason: 'unsupported_format',
        originalBytes: file.size,
        outputBytes: file.size,
        savedBytes: 0,
        savedPercent: 0,
        outputMimeType: file.type,
        outputFileName: file.name,
      },
    };
  }

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return {
      file,
      meta: {
        compressed: false,
        reason: 'encode_failed',
        originalBytes: file.size,
        outputBytes: file.size,
        savedBytes: 0,
        savedPercent: 0,
        outputMimeType: file.type,
        outputFileName: file.name,
      },
    };
  }

  let decoded: Awaited<ReturnType<typeof decodeImageSource>> | null = null;
  try {
    decoded = await decodeImageSource(file);
    const { width: targetW, height: targetH, resized } = calculateResizedDimensions(
      decoded.width,
      decoded.height,
      prefs.maxDimensionPx,
    );

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      return {
        file,
        meta: {
          compressed: false,
          reason: 'encode_failed',
          originalBytes: file.size,
          outputBytes: file.size,
          savedBytes: 0,
          savedPercent: 0,
          outputMimeType: file.type,
          outputFileName: file.name,
        },
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.drawTo(ctx, targetW, targetH);

    const qualityFloat = Math.min(0.95, Math.max(0.5, prefs.qualityPercent / 100));
    const blob = await canvasToWebpBlob(canvas, qualityFloat);

    if (!blob || blob.type !== 'image/webp' || blob.size <= 0) {
      return {
        file,
        meta: {
          compressed: false,
          reason: 'encode_failed',
          originalWidth: decoded.width,
          originalHeight: decoded.height,
          outputWidth: decoded.width,
          outputHeight: decoded.height,
          originalBytes: file.size,
          outputBytes: file.size,
          savedBytes: 0,
          savedPercent: 0,
          outputMimeType: file.type,
          outputFileName: file.name,
        },
      };
    }

    // Jika gambar tidak di-resize dan sudah WebP serta hasil kompresi tidak lebih kecil, pakai file asli
    if (!resized && effectiveMime === 'image/webp' && blob.size >= file.size) {
      return {
        file,
        meta: {
          compressed: false,
          reason: 'kept_original_smaller',
          originalWidth: decoded.width,
          originalHeight: decoded.height,
          outputWidth: decoded.width,
          outputHeight: decoded.height,
          originalBytes: file.size,
          outputBytes: file.size,
          savedBytes: 0,
          savedPercent: 0,
          outputMimeType: file.type,
          outputFileName: file.name,
        },
      };
    }

    // Untuk non-WebP yang tidak di-resize: jika hasil WebP ternyata lebih besar, pertahankan file asli
    if (!resized && blob.size >= file.size) {
      return {
        file,
        meta: {
          compressed: false,
          reason: 'kept_original_smaller',
          originalWidth: decoded.width,
          originalHeight: decoded.height,
          outputWidth: decoded.width,
          outputHeight: decoded.height,
          originalBytes: file.size,
          outputBytes: file.size,
          savedBytes: 0,
          savedPercent: 0,
          outputMimeType: file.type,
          outputFileName: file.name,
        },
      };
    }

    const outputFileName = buildWebpFileName(file.name);
    const optimizedFile = new File([blob], outputFileName, {
      type: 'image/webp',
      lastModified: Date.now(),
    });

    const { savedBytes, savedPercent } = estimateCompressionSavings(
      file.size,
      optimizedFile.size,
    );

    return {
      file: optimizedFile,
      meta: {
        compressed: true,
        originalWidth: decoded.width,
        originalHeight: decoded.height,
        outputWidth: targetW,
        outputHeight: targetH,
        originalBytes: file.size,
        outputBytes: optimizedFile.size,
        savedBytes,
        savedPercent,
        outputMimeType: 'image/webp',
        outputFileName,
      },
    };
  } catch {
    return {
      file,
      meta: {
        compressed: false,
        reason: 'encode_failed',
        originalBytes: file.size,
        outputBytes: file.size,
        savedBytes: 0,
        savedPercent: 0,
        outputMimeType: file.type,
        outputFileName: file.name,
      },
    };
  } finally {
    decoded?.cleanup();
  }
}
