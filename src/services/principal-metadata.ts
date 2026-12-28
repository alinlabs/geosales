import type {
  MitraSpesialisasi,
  PrincipalHistoryKategori,
  PrincipalProductItem,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';

export const PRINCIPAL_TIER_OPTIONS: readonly {
  value: PrincipalTier;
  label: string;
}[] = [
  { value: 'distributor_resmi', label: 'Distributor Resmi' },
  { value: 'authorized_partner', label: 'Authorized Partner' },
  { value: 'oem_factory', label: 'Pabrik / OEM Partner' },
  { value: 'supplier_langsung', label: 'Supplier Langsung' },
] as const;

export const PRINCIPAL_STATUS_OPTIONS: readonly {
  value: PrincipalStatus;
  label: string;
  deskripsi: string;
}[] = [
  {
    value: 'lead',
    label: 'Lead',
    deskripsi: 'Baru masuk database saja, belum ada kecocokan mendalam.',
  },
  {
    value: 'aktif',
    label: 'Aktif',
    deskripsi: 'Sudah mulai ada data atau price list yang tersimpan di kita.',
  },
  {
    value: 'prioritas',
    label: 'Prioritas',
    deskripsi: 'Mitra prioritas atau unggulan ketika ada proyek.',
  },
] as const;

export const PRINCIPAL_HISTORY_KATEGORI_OPTIONS: readonly {
  value: PrincipalHistoryKategori;
  label: string;
}[] = [
  { value: 'negosiasi', label: 'Negosiasi / Follow-up' },
  { value: 'pembaruan_harga', label: 'Pembaruan Harga' },
  { value: 'pembelian_po', label: 'PO / Pengadaan' },
  { value: 'status_kemitraan', label: 'Perubahan Kategori Mitra' },
  { value: 'produk_baru', label: 'Penambahan / Update Produk' },
  { value: 'pendaftaran', label: 'Pendaftaran Awal' },
] as const;

export const MITRA_SPESIALISASI_OPTIONS: readonly {
  value: MitraSpesialisasi;
  label: string;
}[] = [
  { value: 'dms', label: 'DMS' },
  { value: 'sms', label: 'SMS' },
  { value: 'hris', label: 'HRIS' },
  { value: 'it_produk', label: 'IT Produk' },
  { value: 'cetakan', label: 'Cetakan' },
  { value: 'printing_toner', label: 'Printing & Toner' },
] as const;

export const VALID_TIERS = new Set<PrincipalTier>(
  PRINCIPAL_TIER_OPTIONS.map((t) => t.value),
);
export const VALID_STATUSES = new Set<PrincipalStatus>(
  PRINCIPAL_STATUS_OPTIONS.map((s) => s.value),
);
export const VALID_HISTORY_KATEGORI = new Set<PrincipalHistoryKategori>(
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS.map((k) => k.value),
);
export const VALID_SPESIALISASI = new Set<MitraSpesialisasi>(
  MITRA_SPESIALISASI_OPTIONS.map((s) => s.value),
);

export function getMitraSpesialisasiLabel(
  spesialisasi: MitraSpesialisasi,
): string {
  return (
    MITRA_SPESIALISASI_OPTIONS.find((s) => s.value === spesialisasi)?.label ??
    'IT Produk'
  );
}

export function normalizeMitraSpesialisasi(
  raw: string | null | undefined,
): MitraSpesialisasi | null {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (VALID_SPESIALISASI.has(s as MitraSpesialisasi)) {
    return s as MitraSpesialisasi;
  }
  if (
    s.includes('printing') ||
    s.includes('printer') ||
    s.includes('toner') ||
    s.includes('mfp') ||
    s.includes('mesin cetak')
  ) {
    return 'printing_toner';
  }
  if (
    s.includes('cetakan') ||
    s.includes('percetakan') ||
    s.includes('packaging') ||
    s.includes('kemasan') ||
    s.includes('brosur') ||
    s.includes('signage') ||
    s.includes('grafika')
  ) {
    return 'cetakan';
  }
  if (
    s.includes('dms') ||
    s.includes('digital management') ||
    s.includes('erp')
  ) {
    return 'dms';
  }
  if (
    s.includes('sms') ||
    s.includes('sales management') ||
    s.includes('crm')
  ) {
    return 'sms';
  }
  if (s.includes('hris') || s.includes('sdm') || s.includes('payroll')) {
    return 'hris';
  }
  if (
    s.includes('it produk') ||
    s.includes('it') ||
    s.includes('ifp') ||
    s.includes('pc') ||
    s.includes('aio') ||
    s.includes('server') ||
    s.includes('jaringan') ||
    s.includes('firewall') ||
    s.includes('sd-wan') ||
    s.includes('hardware') ||
    s.includes('korporat') ||
    s.includes('komputer') ||
    s.includes('laptop') ||
    s.includes('cctv')
  ) {
    return 'it_produk';
  }
  return null;
}

export function resolveProductSpesialisasi(
  product: Pick<
    PrincipalProductItem,
    'spesialisasi' | 'kategoriProduk' | 'namaProduk'
  >,
): MitraSpesialisasi {
  if (
    product.spesialisasi &&
    VALID_SPESIALISASI.has(product.spesialisasi)
  ) {
    return product.spesialisasi;
  }
  const byCategory = normalizeMitraSpesialisasi(product.kategoriProduk);
  if (byCategory) return byCategory;
  const byName = normalizeMitraSpesialisasi(product.namaProduk);
  if (byName) return byName;
  return 'it_produk';
}

export interface PrincipalSpesialisasiSummary {
  key: MitraSpesialisasi;
  label: string;
  count: number;
  totalProduk: number;
  distinctCount: number;
}

export function resolvePrincipalSpesialisasi(
  produk: readonly PrincipalProductItem[],
): PrincipalSpesialisasiSummary | null {
  const list = Array.isArray(produk) ? produk : [];
  if (list.length === 0) return null;

  const buckets = new Map<
    MitraSpesialisasi,
    { count: number; profitSum: number; latestUpdated: string }
  >();

  for (const prod of list) {
    const key = resolveProductSpesialisasi(prod);
    const prev = buckets.get(key) ?? {
      count: 0,
      profitSum: 0,
      latestUpdated: '',
    };
    const profit =
      prod.hargaPrincipalRp > 0 && prod.hargaJualRp > 0
        ? prod.hargaJualRp - prod.hargaPrincipalRp
        : 0;
    const updated = prod.updatedAtIso || '';
    buckets.set(key, {
      count: prev.count + 1,
      profitSum: prev.profitSum + profit,
      latestUpdated:
        updated > prev.latestUpdated ? updated : prev.latestUpdated,
    });
  }

  let bestKey: MitraSpesialisasi | null = null;
  let bestStats: {
    count: number;
    profitSum: number;
    latestUpdated: string;
  } | null = null;

  for (const opt of MITRA_SPESIALISASI_OPTIONS) {
    const stats = buckets.get(opt.value);
    if (!stats) continue;
    if (
      !bestStats ||
      stats.count > bestStats.count ||
      (stats.count === bestStats.count &&
        (stats.profitSum > bestStats.profitSum ||
          (stats.profitSum === bestStats.profitSum &&
            stats.latestUpdated > bestStats.latestUpdated)))
    ) {
      bestKey = opt.value;
      bestStats = stats;
    }
  }

  if (!bestKey || !bestStats) return null;
  return {
    key: bestKey,
    label: getMitraSpesialisasiLabel(bestKey),
    count: bestStats.count,
    totalProduk: list.length,
    distinctCount: buckets.size,
  };
}

export function normalizePrincipalStatus(
  raw: string | null | undefined,
): PrincipalStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (
    s === 'prioritas' ||
    s === 'mou_kontrak' ||
    s.includes('prioritas') ||
    s.includes('unggulan') ||
    s.includes('mou') ||
    s.includes('kontrak')
  ) {
    return 'prioritas';
  }
  if (s === 'nonaktif' || s === 'evaluasi' || s === 'lead' || s.includes('nonaktif')) {
    return 'lead';
  }
  if (s === 'aktif' || s.includes('aktif')) {
    return 'aktif';
  }
  return 'lead';
}

export function getPrincipalTierLabel(tier: PrincipalTier): string {
  return (
    PRINCIPAL_TIER_OPTIONS.find((t) => t.value === tier)?.label ??
    'Supplier Langsung'
  );
}

export function getPrincipalStatusLabel(status: PrincipalStatus): string {
  const normalized = normalizePrincipalStatus(status);
  return (
    PRINCIPAL_STATUS_OPTIONS.find((s) => s.value === normalized)?.label ??
    'Lead'
  );
}

export function getPrincipalStatusMeta(status: PrincipalStatus): {
  value: PrincipalStatus;
  label: string;
  deskripsi: string;
  textClass: string;
  dotClass: string;
} {
  const normalized = normalizePrincipalStatus(status);
  if (normalized === 'prioritas') {
    return {
      value: 'prioritas',
      label: 'Prioritas',
      deskripsi: 'Mitra prioritas atau unggulan ketika ada proyek.',
      textClass: 'text-[var(--warna-sukses)]',
      dotClass: 'bg-[var(--warna-sukses)]',
    };
  }
  if (normalized === 'aktif') {
    return {
      value: 'aktif',
      label: 'Aktif',
      deskripsi: 'Sudah mulai ada data atau price list yang tersimpan di kita.',
      textClass: 'text-sky-600 dark:text-sky-400',
      dotClass: 'bg-sky-500 dark:bg-sky-400',
    };
  }
  return {
    value: 'lead',
    label: 'Lead',
    deskripsi: 'Baru masuk database saja, belum ada kecocokan mendalam.',
    textClass: 'text-[var(--warna-teks-muted)]',
    dotClass: 'bg-[var(--warna-teks-muted)]',
  };
}

export function getPrincipalHistoryKategoriLabel(
  kategori: PrincipalHistoryKategori,
): string {
  return (
    PRINCIPAL_HISTORY_KATEGORI_OPTIONS.find((k) => k.value === kategori)
      ?.label ?? 'Catatan Aktivitas'
  );
}

