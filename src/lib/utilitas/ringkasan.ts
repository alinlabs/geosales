/**
 * Helper murni untuk meringkas teks panjang menjadi kalimat ringkas pembuka
 * beserta status apakah teks memiliki lanjutan yang dapat dibuka lewat progressive disclosure.
 */
export interface ConciseTextResult {
  preview: string;
  hasMore: boolean;
}

export function extractConcisePreview(
  text: string,
  maxChars = 135,
): ConciseTextResult {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { preview: '', hasMore: false };
  }

  if (normalized.length <= maxChars) {
    return { preview: normalized, hasMore: false };
  }

  // Cari batas kalimat pertama (. ! ?) yang masih cukup informatif (>= 40 karakter)
  const sentenceEndMatch = normalized.match(/^(.{40,}?[.!?])(?:\s|$)/);
  const capturedSentence = sentenceEndMatch?.[1];
  if (capturedSentence && capturedSentence.length <= maxChars + 25) {
    const firstSentence = capturedSentence.trim();
    return {
      preview: firstSentence,
      hasMore: normalized.length > firstSentence.length,
    };
  }

  // Potong pada batas kata terdekat sebelum maxChars
  const slice = normalized.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > 40 ? slice.slice(0, lastSpace) : slice;
  return {
    preview: `${cut.replace(/[,:;—-]+$/, '').trim()}…`,
    hasMore: true,
  };
}
