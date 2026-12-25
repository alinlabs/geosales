export type ToastStatus = 'info' | 'sukses' | 'peringatan' | 'error';

export type ToastMediaKind =
  | 'image'
  | 'pdf'
  | 'excel'
  | 'docs'
  | 'slide'
  | 'delete'
  | 'upload'
  | 'download'
  | 'create'
  | 'update'
  | 'sync'
  | 'status';

export interface ToastInput {
  title?: string;
  description?: string;
  message?: string;
  status: ToastStatus;
  imageUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  mediaKind?: ToastMediaKind;
  durationMs?: number;
  /** Set false to show the floating toast without saving it to local notification history. */
  persist?: boolean;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  status: ToastStatus;
  imageUrl?: string;
  fileName?: string;
  mimeType?: string;
  mediaKind: ToastMediaKind;
  durationMs: number;
}

export type ToastPhase = 'idle' | 'entering' | 'visible' | 'exiting';

export interface ToastQueueState {
  active: ToastItem | null;
  phase: ToastPhase;
  queue: ToastItem[];
}

export const TOAST_ENTER_MS = 320;
export const TOAST_EXIT_MS = 280;
export const TOAST_DEFAULT_DURATION_MS = 4200;
export const TOAST_ERROR_DURATION_MS = 5600;
export const TOAST_MAX_QUEUE = 5;

const PDF_EXT_RE = /\.pdf(?:\b|$)/i;
const EXCEL_EXT_RE = /\.(xlsx|xls|xlsm|csv|ods|sheet|gsheet)(?:\b|$)/i;
const DOCS_EXT_RE = /\.(docx|doc|odt|rtf|txt|docs|gdoc)(?:\b|$)/i;
const SLIDE_EXT_RE = /\.(pptx|ppt|ppsx|pps|odp|key|slides|gslides)(?:\b|$)/i;
const IMAGE_EXT_RE = /\.(webp|png|jpe?g|gif|avif|bmp|svg|heic|heif)(?:\b|$)/i;

export const INITIAL_TOAST_QUEUE_STATE: ToastQueueState = {
  active: null,
  phase: 'idle',
  queue: [],
};

/**
 * Allows only safe thumbnail URLs for floating toast image previews.
 */
export function sanitizeToastImageUrl(raw?: string | null): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  try {
    const parsed = new URL(value);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'blob:'
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Chooses the best visual icon/thumbnail category for a notification based on
 * explicit kind, uploaded image URL, MIME type, filename extension, or Indonesian action copy.
 */
export function resolveToastMediaKind(input: {
  mediaKind?: ToastMediaKind;
  imageUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  title?: string | null;
  description?: string | null;
  status: ToastStatus;
}): ToastMediaKind {
  if (input.mediaKind) return input.mediaKind;

  if (sanitizeToastImageUrl(input.imageUrl)) {
    return 'image';
  }

  const mime = String(input.mimeType ?? '').trim().toLowerCase();
  const fileName = String(input.fileName ?? '').trim();
  const combinedText = `${input.title ?? ''} ${input.description ?? ''}`.trim();

  if (mime === 'application/pdf' || PDF_EXT_RE.test(fileName) || PDF_EXT_RE.test(combinedText)) {
    return 'pdf';
  }
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv' ||
    EXCEL_EXT_RE.test(fileName) ||
    EXCEL_EXT_RE.test(combinedText)
  ) {
    return 'excel';
  }
  if (
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    mime === 'application/vnd.google-apps.document' ||
    DOCS_EXT_RE.test(fileName) ||
    DOCS_EXT_RE.test(combinedText)
  ) {
    return 'docs';
  }
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    SLIDE_EXT_RE.test(fileName) ||
    SLIDE_EXT_RE.test(combinedText)
  ) {
    return 'slide';
  }
  if (mime.startsWith('image/') || IMAGE_EXT_RE.test(fileName)) {
    return 'image';
  }

  const lowered = combinedText.toLowerCase();
  if (
    /\b(hapus|dihapus|menghapus|delete|deleted|removed)\b/.test(lowered)
  ) {
    return 'delete';
  }
  if (
    /\b(unduh|diunduh|mengunduh|ekspor|diekspor|mengekspor|export|exported|download|downloaded)\b/.test(
      lowered,
    )
  ) {
    return 'download';
  }
  if (
    /\b(unggah|diunggah|mengunggah|upload|uploaded|impor|diimpor|mengimpor)\b/.test(
      lowered,
    )
  ) {
    return 'upload';
  }
  if (
    /\b(sinkron|sinkronisasi|tersinkron|menyinkronkan|mensinkronkan|sync|synced|migrasi|dipulihkan)\b/.test(
      lowered,
    )
  ) {
    return 'sync';
  }
  if (
    /\b(perbarui|diperbarui|memperbarui|ubah|diubah|mengubah|update|updated)\b/.test(
      lowered,
    )
  ) {
    return 'update';
  }
  if (
    /\b(tambah|ditambahkan|menambahkan|buat|dibuat|membuat|simpan|disimpan|menyimpan|terkirim|diterima|created|saved)\b/.test(
      lowered,
    )
  ) {
    return 'create';
  }

  return 'status';
}

export function getDefaultToastTitle(
  status: ToastStatus,
  mediaKind: ToastMediaKind,
): string {
  if (status === 'error') return 'Gagal Memproses';
  if (status === 'peringatan') return 'Perhatian';
  if (status === 'info') return 'Informasi';
  if (mediaKind === 'delete') return 'Berhasil Dihapus';
  if (mediaKind === 'upload') return 'Berhasil Diunggah';
  if (mediaKind === 'download') return 'Berhasil Diunduh';
  if (mediaKind === 'update') return 'Berhasil Diperbarui';
  if (mediaKind === 'create') return 'Berhasil Disimpan';
  if (mediaKind === 'sync') return 'Sinkronisasi Selesai';
  return 'Berhasil';
}

/**
 * Normalizes a flexible ToastInput into a complete ToastItem ready for the sequential queue.
 */
export function normalizeToastItem(
  input: ToastInput,
  id: string,
): ToastItem {
  const safeImageUrl = sanitizeToastImageUrl(input.imageUrl);
  const rawTitle = (input.title ?? '').trim();
  const rawMessage = (input.message ?? '').trim();
  const rawDescription = (input.description ?? '').trim();

  const mediaKind = resolveToastMediaKind({
    mediaKind: input.mediaKind,
    imageUrl: safeImageUrl,
    fileName: input.fileName,
    mimeType: input.mimeType,
    title: rawTitle || rawMessage,
    description: rawDescription,
    status: input.status,
  });

  const title = rawTitle || getDefaultToastTitle(input.status, mediaKind);
  const description =
    rawDescription || (rawMessage && rawMessage !== title ? rawMessage : undefined);

  const defaultDuration =
    input.status === 'error' || input.status === 'peringatan'
      ? TOAST_ERROR_DURATION_MS
      : TOAST_DEFAULT_DURATION_MS;
  const durationMs =
    typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
      ? Math.max(1500, Math.min(15000, Math.round(input.durationMs)))
      : defaultDuration;

  const cleanFileName = String(input.fileName ?? '').trim() || undefined;
  const cleanMimeType = String(input.mimeType ?? '').trim() || undefined;

  return {
    id,
    title,
    ...(description ? { description } : {}),
    status: input.status,
    ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
    ...(cleanFileName ? { fileName: cleanFileName } : {}),
    ...(cleanMimeType ? { mimeType: cleanMimeType } : {}),
    mediaKind,
    durationMs,
  };
}

/**
 * Sequential queue reducer:
 * Guarantees the currently visible toast ALWAYS exits completely before the next toast enters.
 */
export function enqueueToast(
  state: ToastQueueState,
  item: ToastItem,
): ToastQueueState {
  if (!state.active || state.phase === 'idle') {
    return {
      active: item,
      phase: 'entering',
      queue: [],
    };
  }

  const nextQueue = [...state.queue, item].slice(-TOAST_MAX_QUEUE);
  if (state.phase === 'exiting') {
    return {
      ...state,
      queue: nextQueue,
    };
  }

  // Trigger exit on active notification so the new one enters only after exit finishes.
  return {
    ...state,
    phase: 'exiting',
    queue: nextQueue,
  };
}

export function markToastEntered(state: ToastQueueState): ToastQueueState {
  if (!state.active || state.phase !== 'entering') return state;
  return {
    ...state,
    phase: 'visible',
  };
}

export function requestToastExit(
  state: ToastQueueState,
  id?: string,
): ToastQueueState {
  if (!state.active) return state;
  if (id && state.active.id !== id) {
    return {
      ...state,
      queue: state.queue.filter((queued) => queued.id !== id),
    };
  }
  if (state.phase === 'exiting') return state;
  return {
    ...state,
    phase: 'exiting',
  };
}

export function completeToastExit(state: ToastQueueState): ToastQueueState {
  if (state.phase !== 'exiting') return state;
  const [nextItem, ...rest] = state.queue;
  if (nextItem) {
    return {
      active: nextItem,
      phase: 'entering',
      queue: rest,
    };
  }
  return INITIAL_TOAST_QUEUE_STATE;
}

/**
 * Computes the fixed `top` offset so floating notifications always sit cleanly
 * just below the visible header (desktop or mobile), without overlapping it.
 */
export function computeToastTopOffset(
  headerBottomPx: number | null,
  isMobile: boolean,
): number {
  const gap = isMobile ? 10 : 12;
  if (
    headerBottomPx !== null &&
    Number.isFinite(headerBottomPx) &&
    headerBottomPx > 0
  ) {
    const clampedHeaderBottom = Math.min(140, Math.max(0, Math.round(headerBottomPx)));
    return clampedHeaderBottom + gap;
  }
  return isMobile ? 12 : 16;
}
