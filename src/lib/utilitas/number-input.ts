export function sanitizeDigits(raw: string): string {
  const digitsOnly = raw.replace(/\D+/g, '');
  if (!digitsOnly) return '';
  return digitsOnly.replace(/^0+(?=\d)/, '');
}

export function formatGroupedNumber(
  value: string | number | null | undefined,
  separator = '.',
): string {
  if (value === null || value === undefined || value === '') return '';
  const digits =
    typeof value === 'number'
      ? Number.isFinite(value)
        ? String(Math.max(0, Math.round(value)))
        : ''
      : sanitizeDigits(value);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export function parseGroupedNumber(raw: string): number {
  const digits = sanitizeDigits(raw);
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function clampNumericValue(
  value: number,
  min?: number,
  max?: number,
): number {
  let next = Number.isFinite(value) ? value : (min ?? 0);
  if (typeof min === 'number' && Number.isFinite(min)) {
    next = Math.max(min, next);
  }
  if (typeof max === 'number' && Number.isFinite(max)) {
    next = Math.min(max, next);
  }
  return next;
}

function countDecimals(value: number): number {
  if (!Number.isFinite(value) || Math.floor(value) === value) return 0;
  const text = String(value);
  const dotIdx = text.indexOf('.');
  return dotIdx >= 0 ? text.length - dotIdx - 1 : 0;
}

export function stepNumericValue(
  current: number,
  direction: 1 | -1,
  options: { step?: number; min?: number; max?: number } = {},
): number {
  const step = options.step && options.step > 0 ? options.step : 1;
  const decimals = Math.max(countDecimals(current), countDecimals(step));
  const rawNext = current + direction * step;
  const rounded =
    decimals > 0 ? Number(rawNext.toFixed(decimals)) : Math.round(rawNext);
  return clampNumericValue(rounded, options.min, options.max);
}

export function computeCaretPositionFromDigitCount(
  formatted: string,
  digitCountBeforeCaret: number,
): number {
  if (digitCountBeforeCaret <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i] ?? '')) {
      seen += 1;
      if (seen === digitCountBeforeCaret) {
        return i + 1;
      }
    }
  }
  return formatted.length;
}

/**
 * Ambil digit nasional Indonesia (tanpa awalan +62, 62, atau 0).
 * Contoh: "+62 812-3456-7890" -> "81234567890"
 *         "0812-3456-7890"    -> "81234567890"
 *         "(021) 789-4410"    -> "217894410"
 */
export function extractIndonesiaNationalDigits(raw: string): string {
  const digitsOnly = raw.replace(/\D+/g, '');
  if (!digitsOnly) return '';
  let national = digitsOnly;
  if (national.startsWith('62')) {
    national = national.slice(2);
  }
  national = national.replace(/^0+/, '');
  return national;
}

/**
 * Normalisasi nomor telepon Indonesia untuk penyimpanan JSON / SQL.
 * Menghasilkan digit murni diawali "62" tanpa +, -, spasi, atau simbol lain.
 * Contoh: "0812-3456-7890" -> "6281234567890"
 *         "(021) 789-4410" -> "62217894410"
 */
export function normalizeIndonesiaPhoneForStorage(raw: string): string {
  const national = extractIndonesiaNationalDigits(raw);
  if (!national) return '';
  return `62${national}`;
}

/**
 * Format tampilan digit nasional Indonesia menjadi:
 * 3 digit pertama, lalu tanda "-", lalu kelompok 4 digit dipisahkan "-".
 * Contoh: "81234567890"        -> "812-3456-7890"
 *         "812345678901234"    -> "812-3456-7890-1234"
 *         "812345678901234567" -> "812-3456-7890-1234-567"
 */
export function formatIndonesiaPhoneDisplay(raw: string): string {
  const national = extractIndonesiaNationalDigits(raw);
  if (!national) return '';
  if (national.length <= 3) return national;
  const head = national.slice(0, 3);
  const rest = national.slice(3);
  const groups = rest.match(/.{1,4}/g) ?? [];
  return [head, ...groups].join('-');
}

/**
 * Format tampilan read-only lengkap dengan awalan "+62 ".
 * Contoh: "6281234567890" -> "+62 812-3456-7890"
 */
export function formatIndonesiaPhoneWithCode(
  raw: string | null | undefined,
): string {
  if (!raw) return '';
  const formatted = formatIndonesiaPhoneDisplay(raw);
  return formatted ? `+62 ${formatted}` : '';
}

