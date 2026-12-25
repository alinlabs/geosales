export const OTP_LENGTH = 4;

const RESET_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidOtpEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return RESET_EMAIL_PATTERN.test(trimmed);
}

export function createEmptyOtp(length = OTP_LENGTH): string[] {
  return Array.from({ length }, () => '');
}

export function sanitizeOtpDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function updateOtpDigit(
  current: readonly string[],
  index: number,
  rawInput: string,
): { digits: string[]; nextFocusIndex: number } {
  const digits = createEmptyOtp(current.length);
  for (let i = 0; i < current.length; i += 1) {
    digits[i] = current[i] ?? '';
  }

  if (index < 0 || index >= digits.length) {
    return { digits, nextFocusIndex: index };
  }

  const cleaned = sanitizeOtpDigits(rawInput);
  if (!cleaned) {
    digits[index] = '';
    return { digits, nextFocusIndex: index };
  }

  // If user typed or autofilled multiple characters into one cell, distribute forward.
  const chars = cleaned.slice(0, digits.length - index).split('');
  let lastFilled = index;
  chars.forEach((ch, offset) => {
    const pos = index + offset;
    if (pos < digits.length) {
      digits[pos] = ch;
      lastFilled = pos;
    }
  });

  const nextFocusIndex = Math.min(lastFilled + 1, digits.length - 1);
  return { digits, nextFocusIndex };
}

export function pasteOtpValue(
  current: readonly string[],
  startIndex: number,
  rawPaste: string,
): { digits: string[]; nextFocusIndex: number } {
  const cleaned = sanitizeOtpDigits(rawPaste);
  if (!cleaned) {
    return {
      digits: current.map((d) => d ?? ''),
      nextFocusIndex: Math.max(0, Math.min(startIndex, current.length - 1)),
    };
  }
  const effectiveStart = cleaned.length >= current.length ? 0 : Math.max(0, startIndex);
  return updateOtpDigit(current, effectiveStart, cleaned);
}

export function joinOtpDigits(digits: readonly string[]): string {
  return digits.join('');
}

export function isOtpComplete(digits: readonly string[], length = OTP_LENGTH): boolean {
  if (digits.length !== length) return false;
  return digits.every((d) => /^\d$/.test(d));
}
