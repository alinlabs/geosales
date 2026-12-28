const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_SINGKAT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toWibDate(rawDate: string | null | undefined): Date | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getTime() + WIB_OFFSET_MS);
}

export function formatTanggalIndonesia(
  rawDate: string | null | undefined,
): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const monthIdx = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const bulan = BULAN_ID[monthIdx];
    if (bulan && day >= 1 && day <= 31) {
      return `${day} ${bulan} ${year}`;
    }
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }

  return `${parsed.getUTCDate()} ${BULAN_ID[parsed.getUTCMonth()]} ${parsed.getUTCFullYear()}`;
}

export function formatTanggalAngkaWib(
  rawDate: string | null | undefined,
): string {
  const wib = toWibDate(rawDate);
  if (!wib) return rawDate?.trim() || '-';
  return `${pad2(wib.getUTCDate())}/${pad2(wib.getUTCMonth() + 1)}/${wib.getUTCFullYear()}`;
}

export function formatTanggalSingkatWib(
  rawDate: string | null | undefined,
): string {
  if (!rawDate) return '-';
  const trimmed = rawDate.trim();
  if (!trimmed) return '-';

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const monthIdx = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const bulan = BULAN_SINGKAT_ID[monthIdx];
    if (bulan && day >= 1 && day <= 31) {
      return `${pad2(day)} ${bulan} ${year}`;
    }
  }

  const wib = toWibDate(trimmed);
  if (!wib) return trimmed.slice(0, 16) || '-';
  const bulan = BULAN_SINGKAT_ID[wib.getUTCMonth()] ?? '';
  return `${pad2(wib.getUTCDate())} ${bulan} ${wib.getUTCFullYear()}`;
}

export function formatTanggalWaktuWib(
  rawDate: string | null | undefined,
  options?: { includeSeconds?: boolean; shortMonth?: boolean },
): string {
  const wib = toWibDate(rawDate);
  if (!wib) return rawDate?.trim().slice(0, 16) || '-';

  const datePart = options?.shortMonth
    ? `${pad2(wib.getUTCDate())} ${BULAN_SINGKAT_ID[wib.getUTCMonth()] ?? ''} ${wib.getUTCFullYear()}`
    : `${pad2(wib.getUTCDate())}/${pad2(wib.getUTCMonth() + 1)}/${wib.getUTCFullYear()}`;

  const timePart = options?.includeSeconds
    ? `${pad2(wib.getUTCHours())}.${pad2(wib.getUTCMinutes())}.${pad2(wib.getUTCSeconds())}`
    : `${pad2(wib.getUTCHours())}.${pad2(wib.getUTCMinutes())}`;

  return `${datePart}, ${timePart} WIB`;
}

export function formatJamWib(rawDate: string | null | undefined): string {
  const wib = toWibDate(rawDate);
  if (!wib) return '-';
  return `${pad2(wib.getUTCHours())}.${pad2(wib.getUTCMinutes())} WIB`;
}

export function hitungMenitBaca(isi: string): number {
  const words = isi
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}
