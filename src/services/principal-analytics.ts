import type {
  MitraSpesialisasi,
  PrincipalProductItem,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';
import {
  buildAlamatSearchText,
  padRtRw,
  sanitizeDigits,
} from '@/pages/admin/database/lib/address-helpers';
import {
  rowsToDelimitedCsv,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';
import {
  getMitraSpesialisasiLabel,
  getPrincipalStatusLabel,
  getPrincipalTierLabel,
  resolvePrincipalSpesialisasi,
  resolveProductSpesialisasi,
  VALID_TIERS,
} from './principal-metadata';
import { resolvePrincipalKontakInfo } from './principal-kontak';

export function computeProductMarginPersen(
  hargaPrincipalRp: number,
  hargaJualRp: number,
): number | null {
  if (hargaPrincipalRp <= 0 || hargaJualRp <= 0) return null;
  const margin = ((hargaJualRp - hargaPrincipalRp) / hargaJualRp) * 100;
  return Math.round(margin * 10) / 10;
}

/**
 * Menghitung harga jual rekomendasi dari harga modal dan target margin (%)
 * menggunakan rumus margin = (hargaJual - hargaModal) / hargaJual.
 */
export function computeHargaJualFromMarginPersen(
  hargaPrincipalRp: number,
  marginPersen: number,
): number | null {
  const modal = Number(hargaPrincipalRp);
  const margin = Number(marginPersen);
  if (!Number.isFinite(modal) || modal <= 0) return null;
  if (!Number.isFinite(margin) || margin >= 100 || margin < -1000) return null;
  const denom = 1 - margin / 100;
  if (denom <= 0) return null;
  const result = Math.round(modal / denom);
  return Number.isFinite(result) && result >= 0 ? result : null;
}

export function computeProductProfitRp(
  hargaPrincipalRp: number,
  hargaJualRp: number,
): number | null {
  if (hargaPrincipalRp <= 0 || hargaJualRp <= 0) return null;
  return Math.round(hargaJualRp - hargaPrincipalRp);
}

export type ProfitabilityStatus =
  | 'menguntungkan'
  | 'tipis'
  | 'rugi'
  | 'belum_diatur';

export interface ProductProfitability {
  status: ProfitabilityStatus;
  label: string;
  profitRp: number | null;
  marginPersen: number | null;
  textClass: string;
  dotClass: string;
}

export function evaluateProductProfitability(
  hargaPrincipalRp: number,
  hargaJualRp: number,
): ProductProfitability {
  const marginPersen = computeProductMarginPersen(
    hargaPrincipalRp,
    hargaJualRp,
  );
  const profitRp = computeProductProfitRp(hargaPrincipalRp, hargaJualRp);

  if (marginPersen === null || profitRp === null) {
    return {
      status: 'belum_diatur',
      label: 'Belum diatur',
      profitRp: null,
      marginPersen: null,
      textClass: 'text-[var(--warna-teks-muted)]',
      dotClass: 'bg-[var(--warna-teks-muted)]',
    };
  }
  if (marginPersen >= 20) {
    return {
      status: 'menguntungkan',
      label: 'Menguntungkan',
      profitRp,
      marginPersen,
      textClass: 'text-[var(--warna-sukses)]',
      dotClass: 'bg-[var(--warna-sukses)]',
    };
  }
  if (marginPersen > 0) {
    return {
      status: 'tipis',
      label: 'Margin Tipis',
      profitRp,
      marginPersen,
      textClass: 'text-[var(--warna-peringatan)]',
      dotClass: 'bg-[var(--warna-peringatan)]',
    };
  }
  return {
    status: 'rugi',
    label: profitRp === 0 ? 'Impas' : 'Rugi',
    profitRp,
    marginPersen,
    textClass: 'text-[var(--warna-error)]',
    dotClass: 'bg-[var(--warna-error)]',
  };
}

export function computePrincipalPriceRange(
  produk: readonly PrincipalProductItem[],
): { minRp: number; maxRp: number } | null {
  const activePrices = produk
    .map((p) => p.hargaPrincipalRp)
    .filter((n) => Number.isFinite(n) && n > 0);
  if (activePrices.length === 0) return null;
  return {
    minRp: Math.min(...activePrices),
    maxRp: Math.max(...activePrices),
  };
}

function formatSingleCompactRp(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const jt = value / 1_000_000;
    const formatted =
      jt >= 100 || Number.isInteger(jt)
        ? Math.round(jt).toLocaleString('id-ID')
        : jt.toFixed(1).replace('.', ',').replace(/,0$/, '');
    return `Rp ${formatted} Jt`;
  }
  if (abs >= 1_000) {
    const rb = Math.round(value / 1_000);
    return `Rp ${rb.toLocaleString('id-ID')} Rb`;
  }
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

export function formatCompactRupiahRange(
  range: { minRp: number; maxRp: number } | null,
): string {
  if (!range) return '—';
  if (range.minRp === range.maxRp) return formatSingleCompactRp(range.minRp);
  if (range.minRp >= 1_000_000 && range.maxRp >= 1_000_000) {
    const minJt = (range.minRp / 1_000_000)
      .toFixed(1)
      .replace('.', ',')
      .replace(/,0$/, '');
    const maxJt = (range.maxRp / 1_000_000)
      .toFixed(1)
      .replace('.', ',')
      .replace(/,0$/, '');
    return `Rp ${minJt} – ${maxJt} Jt`;
  }
  return `${formatSingleCompactRp(range.minRp)} – ${formatSingleCompactRp(range.maxRp)}`;
}

export interface PrincipalProfitSummary {
  totalProduk: number;
  rataRataMarginPersen: number | null;
  rataRataUntungRp: number | null;
  priceRange: { minRp: number; maxRp: number } | null;
  status: ProfitabilityStatus;
  label: string;
  textClass: string;
  dotClass: string;
}

export function computePrincipalProfitSummary(
  produk: readonly PrincipalProductItem[],
): PrincipalProfitSummary {
  const list = Array.isArray(produk) ? produk : [];
  const priceRange = computePrincipalPriceRange(list);
  let marginSum = 0;
  let marginCount = 0;
  let profitSum = 0;
  let profitCount = 0;

  for (const prod of list) {
    const m = computeProductMarginPersen(
      prod.hargaPrincipalRp,
      prod.hargaJualRp,
    );
    const p = computeProductProfitRp(
      prod.hargaPrincipalRp,
      prod.hargaJualRp,
    );
    if (m !== null) {
      marginSum += m;
      marginCount += 1;
    }
    if (p !== null) {
      profitSum += p;
      profitCount += 1;
    }
  }

  const avg =
    marginCount > 0 ? Math.round((marginSum / marginCount) * 10) / 10 : null;
  const avgProfitRp =
    profitCount > 0 ? Math.round(profitSum / profitCount) : null;

  if (avg === null) {
    return {
      totalProduk: list.length,
      rataRataMarginPersen: null,
      rataRataUntungRp: null,
      priceRange,
      status: 'belum_diatur',
      label: list.length === 0 ? 'Belum ada produk' : 'Harga jual belum diatur',
      textClass: 'text-[var(--warna-teks-muted)]',
      dotClass: 'bg-[var(--warna-teks-muted)]',
    };
  }
  if (avg >= 20) {
    return {
      totalProduk: list.length,
      rataRataMarginPersen: avg,
      rataRataUntungRp: avgProfitRp,
      priceRange,
      status: 'menguntungkan',
      label: 'Menguntungkan',
      textClass: 'text-[var(--warna-sukses)]',
      dotClass: 'bg-[var(--warna-sukses)]',
    };
  }
  if (avg > 0) {
    return {
      totalProduk: list.length,
      rataRataMarginPersen: avg,
      rataRataUntungRp: avgProfitRp,
      priceRange,
      status: 'tipis',
      label: 'Margin Tipis',
      textClass: 'text-[var(--warna-peringatan)]',
      dotClass: 'bg-[var(--warna-peringatan)]',
    };
  }
  return {
    totalProduk: list.length,
    rataRataMarginPersen: avg,
    rataRataUntungRp: avgProfitRp,
    priceRange,
    status: 'rugi',
    label: avg === 0 ? 'Impas' : 'Rugi',
    textClass: 'text-[var(--warna-error)]',
    dotClass: 'bg-[var(--warna-error)]',
  };
}

export interface PrincipalSummary {
  totalPrincipal: number;
  aktifDanMou: number;
  totalProduk: number;
  totalRiwayat: number;
  rataRataMarginPersen: number;
}

export function computePrincipalSummary(
  records: readonly PrincipalRecord[],
): PrincipalSummary {
  let aktifDanMou = 0;
  let totalProduk = 0;
  let totalRiwayat = 0;
  let marginSum = 0;
  let marginCount = 0;

  for (const rec of records) {
    if (
      rec.statusKerjasama === 'aktif' ||
      rec.statusKerjasama === 'prioritas'
    ) {
      aktifDanMou += 1;
    }
    const products = Array.isArray(rec.produk) ? rec.produk : [];
    totalProduk += products.length;
    totalRiwayat += Array.isArray(rec.riwayat) ? rec.riwayat.length : 0;

    for (const prod of products) {
      const m = computeProductMarginPersen(
        prod.hargaPrincipalRp,
        prod.hargaJualRp,
      );
      if (m !== null) {
        marginSum += m;
        marginCount += 1;
      }
    }
  }

  return {
    totalPrincipal: records.length,
    aktifDanMou,
    totalProduk,
    totalRiwayat,
    rataRataMarginPersen:
      marginCount > 0 ? Math.round((marginSum / marginCount) * 10) / 10 : 0,
  };
}

export function filterPrincipalRecords(
  records: readonly PrincipalRecord[],
  filter: {
    q?: string;
    tier?: PrincipalTier | 'semua';
    status?: PrincipalStatus | 'semua';
    spesialisasi?: MitraSpesialisasi | 'semua';
  },
): PrincipalRecord[] {
  const q = filter.q?.trim().toLowerCase() ?? '';
  const tier = filter.tier ?? 'semua';
  const status = filter.status ?? 'semua';
  const spesialisasi = filter.spesialisasi ?? 'semua';

  return records.filter((rec) => {
    if (tier !== 'semua' && rec.tierKemitraan !== tier) return false;
    if (status !== 'semua' && rec.statusKerjasama !== status) return false;

    const dominantSpec = resolvePrincipalSpesialisasi(rec.produk);
    if (spesialisasi !== 'semua') {
      if (!dominantSpec || dominantSpec.key !== spesialisasi) return false;
    }

    if (!q) return true;

    const haystacks = [
      rec.namaPrincipal,
      rec.kategoriUtama,
      dominantSpec?.label ?? '',
      rec.kotaNegara,
      buildAlamatSearchText(rec.alamatLengkap),
      rec.namaPic,
      rec.jabatanPic,
      rec.kontak,
      rec.kontakPerusahaan?.website ?? '',
      rec.kontakPerusahaan?.telepon ?? '',
      rec.kontakPerusahaan?.whatsapp ?? '',
      rec.kontakPerusahaan?.email ?? '',
      rec.pic?.nama ?? '',
      rec.pic?.jabatan ?? '',
      rec.pic?.whatsapp ?? '',
      rec.pic?.email ?? '',
      rec.catatanUmum,
      ...rec.produk.flatMap((p) => [
        p.namaProduk,
        p.sku,
        p.kategoriProduk,
        getMitraSpesialisasiLabel(resolveProductSpesialisasi(p)),
        p.spesifikasi,
      ]),
      ...rec.riwayat.flatMap((h) => [
        h.judul,
        h.detail,
        h.respon ?? '',
        h.produkNama ?? '',
      ]),
    ];

    return haystacks.some((item) => item.toLowerCase().includes(q));
  });
}

export function buildPrincipalCsv(
  records: readonly PrincipalRecord[],
  options?: { delimiter?: CsvDelimiter; includeBom?: boolean },
): string {
  const headers = [
    'Nama Principal',
    'Industri',
    'Spesialisasi',
    'Tier Kemitraan',
    'Status Kerjasama',
    'Kota / Negara',
    'Provinsi',
    'Kota / Kabupaten',
    'Kecamatan',
    'Desa / Kelurahan',
    'Detail Alamat',
    'RT',
    'RW',
    'Kode Pos',
    'Nama PIC',
    'Jabatan PIC',
    'Kontak',
    'Jumlah Produk',
    'Est. Keuntungan (Margin)',
    'Est. Keuntungan (Rp)',
    'Daftar Produk & Harga Principal',
    'Jumlah History',
    'Update Terakhir',
    'ID Mitra',
    'ID Provinsi',
    'ID Kota / Kab',
    'ID Kecamatan',
    'ID Desa / Kel',
    'Website',
    'Telepon Perusahaan',
    'WhatsApp Perusahaan',
    'Email Perusahaan',
    'WhatsApp PIC',
    'Email PIC',
    'Latitude',
    'Longitude',
    'Catatan Umum',
    'Jumlah Dokumen',
    'Dibuat Oleh',
    'Dibuat Pada (ISO)',
    'Diperbarui Pada (ISO)',
  ];

  const rows = records.map((rec) => {
    const dominantSpec = resolvePrincipalSpesialisasi(rec.produk);
    const profitSummary = computePrincipalProfitSummary(rec.produk);
    const kontakInfo = resolvePrincipalKontakInfo(rec);
    const productSummary =
      rec.produk.length > 0
        ? rec.produk
            .map(
              (p) =>
                `${p.namaProduk} (${p.sku}, ${getMitraSpesialisasiLabel(resolveProductSpesialisasi(p))}): Modal Rp ${p.hargaPrincipalRp.toLocaleString('id-ID')} / Jual Rp ${p.hargaJualRp.toLocaleString('id-ID')}`,
            )
            .join(' | ')
        : 'Belum ada produk';

    const al = rec.alamatLengkap;
    return [
      rec.namaPrincipal,
      rec.kategoriUtama,
      dominantSpec?.label ?? 'Belum ada',
      getPrincipalTierLabel(rec.tierKemitraan),
      getPrincipalStatusLabel(rec.statusKerjasama),
      rec.kotaNegara,
      al?.provinsi ?? '',
      al?.kotaKab ?? '',
      al?.kecamatan ?? '',
      al?.desaKelurahan ?? '',
      al?.detailJalan ?? '',
      al?.rt ? padRtRw(al.rt) : '',
      al?.rw ? padRtRw(al.rw) : '',
      al?.kodePos ? sanitizeDigits(al.kodePos, 5) : '',
      rec.namaPic,
      rec.jabatanPic,
      rec.kontak,
      String(rec.produk.length),
      profitSummary.rataRataMarginPersen !== null
        ? `${profitSummary.rataRataMarginPersen}%`
        : '—',
      profitSummary.rataRataUntungRp !== null
        ? `Rp ${profitSummary.rataRataUntungRp.toLocaleString('id-ID')}`
        : '—',
      productSummary,
      String(rec.riwayat.length),
      rec.updatedAtIso.slice(0, 10),
      rec.id,
      al?.provinsiId ?? '',
      al?.kotaKabId ?? '',
      al?.kecamatanId ?? '',
      al?.desaKelurahanId ?? '',
      kontakInfo.kontakPerusahaan.website,
      kontakInfo.kontakPerusahaan.telepon,
      kontakInfo.kontakPerusahaan.whatsapp,
      kontakInfo.kontakPerusahaan.email,
      kontakInfo.pic.whatsapp,
      kontakInfo.pic.email,
      Number.isFinite(rec.latitude) ? String(rec.latitude) : '',
      Number.isFinite(rec.longitude) ? String(rec.longitude) : '',
      rec.catatanUmum ?? '',
      String((rec.berkasTerkirim ?? []).length),
      rec.createdByNama ?? '',
      rec.createdAtIso ?? '',
      rec.updatedAtIso ?? '',
    ];
  });

  return rowsToDelimitedCsv([headers, ...rows], {
    delimiter: options?.delimiter ?? ',',
    includeBom: options?.includeBom ?? false,
    protectFormulas: true,
  });
}

