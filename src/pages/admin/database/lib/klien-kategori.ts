import type {
  CrmKategoriRecord,
  CrmRecord,
  KlienKategori,
} from '@/types/blueprint';

export interface KlienKategoriMeta {
  value: KlienKategori;
  label: string;
  deskripsi: string;
  hex: string;
  strokeHex: string;
  dotClass: string;
  textClass: string;
  defaultPipeline: CrmRecord['statusPipeline'];
}

export const KLIEN_KATEGORI_LIST: readonly KlienKategoriMeta[] = [
  {
    value: 'lead',
    label: 'Lead',
    deskripsi:
      'Masih berupa database awal dan sedang dalam tahap analisis tim.',
    hex: '#94A3B8',
    strokeHex: '#475569',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-400',
    defaultPipeline: 'prospek_baru',
  },
  {
    value: 'prospek',
    label: 'Prospek',
    deskripsi:
      'Sudah ada minat dan cukup kompetitif untuk mencoba memberikan penawaran.',
    hex: '#D4A843',
    strokeHex: '#7C5A10',
    dotClass: 'bg-[var(--warna-aksen-emas)]',
    textClass: 'text-[var(--warna-aksen-emas)]',
    defaultPipeline: 'presentasi_penawaran',
  },
  {
    value: 'qualified',
    label: 'Qualified',
    deskripsi:
      'Sudah mengetahui detail penggunaan mereka dan memiliki keselarasan yang dapat ditawarkan.',
    hex: '#06B6D4',
    strokeHex: '#0E7490',
    dotClass: 'bg-cyan-400',
    textClass: 'text-cyan-400',
    defaultPipeline: 'negosiasi',
  },
  {
    value: 'klien',
    label: 'Klien',
    deskripsi: 'Sudah deal dan resmi bekerja sama.',
    hex: '#16A34A',
    strokeHex: '#0F5132',
    dotClass: 'bg-[var(--warna-sukses)]',
    textClass: 'text-[var(--warna-sukses)]',
    defaultPipeline: 'aktif_kerjasama',
  },
  {
    value: 'dormant',
    label: 'Dormant',
    deskripsi:
      'Klien yang sudah pernah deal sebelumnya namun kontraknya tidak diperpanjang.',
    hex: '#EF4444',
    strokeHex: '#991B1B',
    dotClass: 'bg-[var(--warna-error)]',
    textClass: 'text-[var(--warna-error)]',
    defaultPipeline: 'prospek_baru',
  },
] as const;

const KLIEN_KATEGORI_MAP = new Map<KlienKategori, KlienKategoriMeta>(
  KLIEN_KATEGORI_LIST.map((item) => [item.value, item]),
);

export function normalizeKlienKategori(
  raw: string | null | undefined,
): KlienKategori {
  const clean = (raw ?? '').trim().toLowerCase();
  if (clean === 'lead') return 'lead';
  if (clean === 'prospek' || clean === 'calon_pelanggan' || clean.includes('calon')) {
    return 'prospek';
  }
  if (clean === 'qualified' || clean.includes('qualif')) return 'qualified';
  if (
    clean === 'klien' ||
    clean === 'pelanggan' ||
    clean === 'klien_aktif' ||
    clean.includes('aktif')
  ) {
    return 'klien';
  }
  if (clean === 'dormant' || clean.includes('dormant')) return 'dormant';
  return 'lead';
}

export function isKlienPinKategori(
  kategori: CrmKategoriRecord | string | null | undefined,
): boolean {
  return kategori !== 'mitra_strategis';
}

export function getKlienKategoriMeta(
  kategori: CrmKategoriRecord | string | null | undefined,
): KlienKategoriMeta {
  const normalized = normalizeKlienKategori(kategori);
  return KLIEN_KATEGORI_MAP.get(normalized) ?? KLIEN_KATEGORI_LIST[0]!;
}

export function getKlienKategoriLabel(
  kategori: CrmKategoriRecord | string | null | undefined,
): string {
  if (kategori === 'mitra_strategis') return 'Mitra Strategis';
  return getKlienKategoriMeta(kategori).label;
}
