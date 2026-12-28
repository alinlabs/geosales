import type { Layanan } from '@/types/domain';

export interface ValidatedConsultationContext {
  layananSlug: string | null;
  layananNama: string | null;
  fiturNama: string | null;
}

export function validateConsultationQuery(
  search: string | URLSearchParams,
  publishedLayanan: Layanan[],
): ValidatedConsultationContext {
  const params =
    typeof search === 'string' ? new URLSearchParams(search) : search;

  const rawSlug = params.get('layanan')?.trim().toLowerCase() ?? '';
  const matchedLayanan = publishedLayanan.find((item) => item.slug === rawSlug);

  if (!matchedLayanan) {
    return {
      layananSlug: null,
      layananNama: null,
      fiturNama: null,
    };
  }

  const rawFitur = params.get('fitur')?.trim() ?? '';
  const matchedFitur = matchedLayanan.fiturSpesifik?.find(
    (fitur) => fitur.judul.toLowerCase() === rawFitur.toLowerCase(),
  );

  return {
    layananSlug: matchedLayanan.slug,
    layananNama: matchedLayanan.nama,
    fiturNama: matchedFitur ? matchedFitur.judul : null,
  };
}

export function buildConsultationPath(
  layananSlug?: string,
  fiturJudul?: string,
): string {
  if (!layananSlug) return '/hubungi-kami';
  const params = new URLSearchParams();
  params.set('layanan', layananSlug);
  if (fiturJudul) {
    params.set('fitur', fiturJudul);
  }
  return `/hubungi-kami?${params.toString()}`;
}
