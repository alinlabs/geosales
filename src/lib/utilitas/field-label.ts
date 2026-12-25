export interface ParsedFieldLabel {
  title: string;
  trailingMeta: string | null;
}

export type FieldHintPlacement = 'inline' | 'tooltip' | null;

const TRAILING_PAREN_RE = /^(.*?)\s*\(([^()]{1,36})\)\s*$/;
const SHORT_INLINE_META_RE =
  /^(opsional|optional|wajib|wajib diisi|required|kosongkan bila tidak ada)$/i;
const INLINE_HINT_MAX_LENGTH = 32;

/**
 * Splits short parenthetical suffixes like "(Opsional)" or "(Wajib diisi)"
 * out of a label so they can be rendered cleanly on the right side of the title.
 */
export function parseFieldLabel(
  rawLabel: string,
  explicitMeta?: string,
): ParsedFieldLabel {
  const cleanExplicit = explicitMeta?.trim() || null;
  const trimmed = rawLabel.trim();
  if (!trimmed) {
    return { title: '', trailingMeta: cleanExplicit };
  }

  const match = TRAILING_PAREN_RE.exec(trimmed);
  if (match) {
    const baseTitle = match[1]?.trim() ?? '';
    const parenText = match[2]?.trim() ?? '';
    if (baseTitle && SHORT_INLINE_META_RE.test(parenText)) {
      return {
        title: baseTitle,
        trailingMeta: cleanExplicit ?? parenText,
      };
    }
  }

  return { title: trimmed, trailingMeta: cleanExplicit };
}

/**
 * Decides whether a field hint belongs inline beside the label title
 * (for short notes like "Opsional" or compact counters) or inside the
 * circular "?" info popover beside the title (for longer descriptions).
 * Hints are never rendered below the input field.
 */
export function classifyFieldHint(
  hint?: string | null,
  meta?: string | null,
): FieldHintPlacement {
  const cleanHint = hint?.trim() ?? '';
  if (!cleanHint) return null;

  // When an explicit short meta already occupies the inline slot, keep hint in the "?" circle.
  if (meta && meta.trim().length > 0) {
    return 'tooltip';
  }

  const withoutPeriod = cleanHint.replace(/\.$/, '');
  const hasMultipleSentences = /\.\s+\S/.test(cleanHint);
  if (
    !hasMultipleSentences &&
    withoutPeriod.length <= INLINE_HINT_MAX_LENGTH
  ) {
    return 'inline';
  }

  return 'tooltip';
}

export function normalizeInlineHint(hint: string): string {
  return hint.trim().replace(/\.$/, '');
}
