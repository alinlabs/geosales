import type { AlamatHirarki } from '@/types/blueprint';

export const EMPTY_ALAMAT_HIRARKI: AlamatHirarki = {
  provinsiId: '',
  provinsi: '',
  kotaKabId: '',
  kotaKab: '',
  kecamatanId: '',
  kecamatan: '',
  desaKelurahanId: '',
  desaKelurahan: '',
  detailJalan: '',
  rt: '',
  rw: '',
  kodePos: '',
};

export function sanitizeDigits(raw: string, maxLength: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLength);
}

export function padRtRw(raw: string): string {
  const digits = sanitizeDigits(raw, 3);
  if (!digits) return '';
  return digits.padStart(3, '0');
}

export function formatKabupatenShort(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.replace(/\bKabupaten\s+/gi, 'Kab. ');
}

export function normalizeAlamatHirarki(
  input?: Partial<AlamatHirarki> | null,
): AlamatHirarki {
  if (!input) return { ...EMPTY_ALAMAT_HIRARKI };
  return {
    provinsiId: (input.provinsiId ?? '').trim(),
    provinsi: (input.provinsi ?? '').trim(),
    kotaKabId: (input.kotaKabId ?? '').trim(),
    kotaKab: formatKabupatenShort(input.kotaKab ?? ''),
    kecamatanId: (input.kecamatanId ?? '').trim(),
    kecamatan: (input.kecamatan ?? '').trim(),
    desaKelurahanId: (input.desaKelurahanId ?? '').trim(),
    desaKelurahan: (input.desaKelurahan ?? '').trim(),
    detailJalan: (input.detailJalan ?? '').trim(),
    rt: padRtRw(input.rt ?? ''),
    rw: padRtRw(input.rw ?? ''),
    kodePos: sanitizeDigits(input.kodePos ?? '', 5),
  };
}

export function validateAlamatHirarki(
  input: Partial<AlamatHirarki>,
): { ok: true; value: AlamatHirarki } | { ok: false; message: string } {
  const value = normalizeAlamatHirarki(input);

  if (value.provinsi.length < 2) {
    return { ok: false, message: 'Provinsi wajib dipilih.' };
  }
  if (value.kotaKab.length < 2) {
    return { ok: false, message: 'Kota / Kabupaten wajib dipilih.' };
  }
  if (value.kecamatan.length < 2) {
    return { ok: false, message: 'Kecamatan wajib dipilih.' };
  }
  if (value.desaKelurahan.length < 2) {
    return { ok: false, message: 'Desa / Kelurahan wajib dipilih.' };
  }
  if (value.detailJalan.length < 3) {
    return {
      ok: false,
      message:
        'Detail alamat (nama jalan / kampung / nomor / blok) wajib diisi minimal 3 karakter.',
    };
  }
  if (!value.rt) {
    return { ok: false, message: 'Nomor RT wajib diisi.' };
  }
  if (!value.rw) {
    return { ok: false, message: 'Nomor RW wajib diisi.' };
  }
  if (value.kodePos.length !== 5) {
    return { ok: false, message: 'Kode pos wajib diisi 5 digit angka.' };
  }

  return { ok: true, value };
}

export function hasAnyAlamatHirarki(
  alamat?: Partial<AlamatHirarki> | null,
): boolean {
  if (!alamat) return false;
  return Boolean(
    alamat.provinsi?.trim() ||
      alamat.kotaKab?.trim() ||
      alamat.kecamatan?.trim() ||
      alamat.desaKelurahan?.trim() ||
      alamat.detailJalan?.trim() ||
      alamat.rt?.trim() ||
      alamat.rw?.trim() ||
      alamat.kodePos?.trim(),
  );
}

export function formatKotaProvinsiSummary(
  alamat: Partial<AlamatHirarki>,
  fallback = '',
): string {
  const kota = formatKabupatenShort(alamat.kotaKab ?? '');
  const prov = (alamat.provinsi ?? '').trim();
  if (kota && prov) return `${kota}, ${prov}`;
  return kota || prov || formatKabupatenShort(fallback);
}

export function resolveNamaKota(
  alamat?: Partial<AlamatHirarki> | null,
  fallback = '',
): string {
  const fromAlamat = formatKabupatenShort(alamat?.kotaKab ?? '');
  if (fromAlamat) return fromAlamat;

  const withoutParens = fallback.replace(/\([^)]*\)/g, ' ');
  const segments = withoutParens
    .split(/[\/,]/)
    .map((part) => formatKabupatenShort(part))
    .filter(Boolean);
  if (segments.length === 0) return '';

  const officialSegment = segments.find((part) =>
    /^(Kota|Kab\.)\s+/i.test(part),
  );
  return officialSegment ?? segments[0]!;
}

export function formatAlamatSingkat(
  alamat: Partial<AlamatHirarki>,
  fallback = '',
): string {
  const parts: string[] = [];
  const detail = (alamat.detailJalan ?? '').trim();
  if (detail) parts.push(detail);

  const rt = padRtRw(alamat.rt ?? '');
  const rw = padRtRw(alamat.rw ?? '');
  if (rt || rw) {
    parts.push(`RT ${rt || '-'} / RW ${rw || '-'}`);
  }

  const desa = (alamat.desaKelurahan ?? '').trim();
  if (desa) parts.push(`Desa/Kel. ${desa}`);

  const kec = (alamat.kecamatan ?? '').trim();
  if (kec) parts.push(`Kec. ${kec}`);

  const kota = formatKabupatenShort(alamat.kotaKab ?? '');
  if (kota) parts.push(kota);

  const prov = (alamat.provinsi ?? '').trim();
  const kodePos = sanitizeDigits(alamat.kodePos ?? '', 5);
  if (prov && kodePos) {
    parts.push(`${prov} ${kodePos}`);
  } else if (prov) {
    parts.push(prov);
  } else if (kodePos) {
    parts.push(kodePos);
  }

  if (parts.length === 0) return fallback.trim();
  return parts.join(', ');
}

export function buildAlamatSearchText(
  alamat?: Partial<AlamatHirarki> | null,
): string {
  if (!alamat) return '';
  return [
    alamat.provinsi,
    alamat.kotaKab,
    alamat.kecamatan,
    alamat.desaKelurahan,
    alamat.detailJalan,
    alamat.rt ? `RT ${alamat.rt}` : '',
    alamat.rw ? `RW ${alamat.rw}` : '',
    alamat.kodePos,
  ]
    .filter(Boolean)
    .join(' ');
}

function formatCoordValue(value?: number | string | null): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toFixed(5) : '';
  }
  return value.trim();
}

export function getAlamatDetailRows(
  alamat?: Partial<AlamatHirarki> | null,
  options?: {
    coordinates?: string | null;
    latitude?: number | string | null;
    longitude?: number | string | null;
  },
): Array<{ label: string; value: string; fullWidth?: boolean }> {
  if (!alamat) return [];
  const rtDigits = padRtRw(alamat.rt ?? '');
  const rwDigits = padRtRw(alamat.rw ?? '');

  const rows: Array<{ label: string; value: string; fullWidth?: boolean }> = [
    { label: 'Provinsi', value: alamat.provinsi?.trim() || '-' },
    {
      label: 'Kota / Kabupaten',
      value: formatKabupatenShort(alamat.kotaKab ?? '') || '-',
    },
    { label: 'Kecamatan', value: alamat.kecamatan?.trim() || '-' },
    { label: 'Desa / Kelurahan', value: alamat.desaKelurahan?.trim() || '-' },
    {
      label: 'RT / RW',
      value: rtDigits || rwDigits ? `${rtDigits || '-'}/${rwDigits || '-'}` : '-',
    },
    { label: 'Kode Pos', value: sanitizeDigits(alamat.kodePos ?? '', 5) || '-' },
  ];

  let latText = formatCoordValue(options?.latitude);
  let lngText = formatCoordValue(options?.longitude);

  if (!latText && !lngText && options?.coordinates?.trim()) {
    const parts = options.coordinates.split(',').map((part) => part.trim());
    if (parts.length === 2) {
      latText = parts[0] ?? '';
      lngText = parts[1] ?? '';
    }
  }

  rows.push({ label: 'Latitude', value: latText || '-' });
  rows.push({ label: 'Longitude', value: lngText || '-' });

  rows.push({
    label: 'Detail Alamat (Jalan / Kampung / Nomor / Blok)',
    value: alamat.detailJalan?.trim() || '-',
    fullWidth: true,
  });

  return rows;
}
