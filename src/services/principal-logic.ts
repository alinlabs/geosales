import type {
  AlamatHirarki,
  KlienPicInfo,
  KontakSaluran,
  MitraSpesialisasi,
  PrincipalHistoryEntry,
  PrincipalHistoryKategori,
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
import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import {
  cleanKlienPicInfo,
  cleanKontakSaluran,
} from '@/services/geomarketing-logic';
import {
  rowsToDelimitedCsv,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';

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

const VALID_TIERS = new Set<PrincipalTier>(
  PRINCIPAL_TIER_OPTIONS.map((t) => t.value),
);
const VALID_STATUSES = new Set<PrincipalStatus>(
  PRINCIPAL_STATUS_OPTIONS.map((s) => s.value),
);
const VALID_HISTORY_KATEGORI = new Set<PrincipalHistoryKategori>(
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS.map((k) => k.value),
);
const VALID_SPESIALISASI = new Set<MitraSpesialisasi>(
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

function splitLegacyKontak(rawKontak: string): {
  phone: string;
  email: string;
} {
  const trimmed = rawKontak.trim();
  if (!trimmed || trimmed === '-' || trimmed.toLowerCase() === 'belum diisi') {
    return { phone: '', email: '' };
  }
  const parts = trimmed
    .split(/\s*[\/|;,]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  let phone = '';
  let email = '';
  for (const part of parts) {
    if (!email && part.includes('@')) {
      email = part;
    } else if (!phone && /\d{4,}/.test(part.replace(/\D/g, ''))) {
      phone = part;
    }
  }
  if (!phone && !email) {
    return { phone: trimmed, email: '' };
  }
  return { phone, email };
}

function buildLegacyKontakString(
  kontakInput: string | undefined,
  kontakPerusahaan?: KontakSaluran,
  pic?: KlienPicInfo,
): string {
  const explicit = (kontakInput ?? '').trim();
  if (explicit) return explicit;
  const phone =
    pic?.whatsapp || kontakPerusahaan?.whatsapp || kontakPerusahaan?.telepon || '';
  const email = pic?.email || kontakPerusahaan?.email || '';
  if (phone && email) return `${phone} / ${email}`;
  return phone || email || '';
}

export function resolvePrincipalKontakInfo(
  record: Pick<
    PrincipalRecord,
    'website' | 'namaPic' | 'jabatanPic' | 'kontak' | 'kontakPerusahaan' | 'pic'
  >,
): {
  kontakPerusahaan: Required<KontakSaluran>;
  pic: Required<KlienPicInfo>;
} {
  const legacy = splitLegacyKontak(record.kontak || '');
  const kp = record.kontakPerusahaan;
  const p = record.pic;

  return {
    kontakPerusahaan: {
      website: (kp?.website ?? record.website ?? '').trim(),
      telepon: normalizeIndonesiaPhoneForStorage(kp?.telepon ?? ''),
      whatsapp: normalizeIndonesiaPhoneForStorage(
        kp?.whatsapp ?? (!p?.whatsapp ? legacy.phone : ''),
      ),
      email: (kp?.email ?? (!p?.email ? legacy.email : '')).trim(),
    },
    pic: {
      nama: (p?.nama ?? record.namaPic ?? '').trim(),
      jabatan: (p?.jabatan ?? record.jabatanPic ?? '').trim(),
      whatsapp: normalizeIndonesiaPhoneForStorage(p?.whatsapp ?? legacy.phone),
      email: (p?.email ?? legacy.email).trim(),
    },
  };
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sortPrincipalLatestFirst(
  records: readonly PrincipalRecord[],
): PrincipalRecord[] {
  return [...records].sort((a, b) =>
    b.updatedAtIso.localeCompare(a.updatedAtIso),
  );
}

export function normalizePrincipalRecord(
  record: PrincipalRecord,
): PrincipalRecord {
  const tier = VALID_TIERS.has(record.tierKemitraan)
    ? record.tierKemitraan
    : 'supplier_langsung';
  const status = normalizePrincipalStatus(record.statusKerjasama);

  const produk: PrincipalProductItem[] = Array.isArray(record.produk)
    ? record.produk.map((p) => {
        const spesialisasi = resolveProductSpesialisasi(p);
        return {
          ...p,
          spesialisasi,
          hargaPrincipalRp: Math.max(
            0,
            Math.round(Number(p.hargaPrincipalRp) || 0),
          ),
          hargaJualRp: Math.max(0, Math.round(Number(p.hargaJualRp) || 0)),
          satuan: p.satuan?.trim() || 'Unit',
          ...(Number.isFinite(Number(p.minimumOrder)) &&
          Number(p.minimumOrder) > 0
            ? { minimumOrder: Math.max(1, Math.round(Number(p.minimumOrder))) }
            : {}),
          aktif: p.aktif !== false,
        };
      })
    : [];

  let riwayat: PrincipalHistoryEntry[] = Array.isArray(record.riwayat)
    ? [...record.riwayat]
        .map((entry) => ({
          ...entry,
          ...(entry.statusLama
            ? { statusLama: normalizePrincipalStatus(entry.statusLama) }
            : {}),
          ...(entry.statusBaru
            ? { statusBaru: normalizePrincipalStatus(entry.statusBaru) }
            : {}),
        }))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
    : [];

  if (riwayat.length === 0) {
    riwayat = [
      {
        id: `his_init_${record.id}`,
        kategori: 'pendaftaran',
        judul: 'Data principal terdaftar',
        detail:
          record.catatanUmum?.trim() ||
          `Principal ${record.namaPrincipal} tercatat pada sistem internal.`,
        statusBaru: status,
        olehNama: record.createdByNama || 'Tim Internal',
        createdAtIso: record.createdAtIso || record.updatedAtIso,
      },
    ];
  }

  return {
    ...record,
    tierKemitraan: tier,
    statusKerjasama: status,
    produk,
    riwayat,
  };
}

export function createPrincipalRecord(input: {
  id?: string;
  namaPrincipal: string;
  kategoriUtama: string;
  tierKemitraan: PrincipalTier;
  statusKerjasama: PrincipalStatus;
  kotaNegara: string;
  alamatLengkap?: AlamatHirarki;
  latitude?: number;
  longitude?: number;
  website?: string;
  namaPic: string;
  jabatanPic: string;
  kontak?: string;
  kontakPerusahaan?: KontakSaluran;
  pic?: KlienPicInfo;
  catatanUmum?: string;
  createdByNama: string;
  createdAtIso?: string;
}): { ok: true; record: PrincipalRecord } | { ok: false; message: string } {
  const namaPrincipal = input.namaPrincipal.trim();
  const kategoriUtama = input.kategoriUtama.trim();
  const kotaNegara = input.kotaNegara.trim();
  const cleanKontak = cleanKontakSaluran({
    ...input.kontakPerusahaan,
    website: input.kontakPerusahaan?.website ?? input.website,
  });
  const cleanPic = cleanKlienPicInfo({
    ...input.pic,
    nama: input.pic?.nama ?? input.namaPic,
    jabatan: input.pic?.jabatan ?? input.jabatanPic,
  });
  const namaPic = (cleanPic?.nama ?? input.namaPic).trim();
  const jabatanPic = (cleanPic?.jabatan ?? input.jabatanPic).trim();
  const kontak = buildLegacyKontakString(input.kontak, cleanKontak, cleanPic);
  const website = (cleanKontak?.website ?? input.website ?? '').trim();
  const catatanUmum = input.catatanUmum?.trim() ?? '';

  if (namaPrincipal.length < 2) {
    return {
      ok: false,
      message: 'Nama Mitra / Principal wajib diisi minimal 2 karakter.',
    };
  }
  if (kategoriUtama.length < 2) {
    return {
      ok: false,
      message: 'Kategori / fokus lini mitra wajib diisi.',
    };
  }
  if (kotaNegara.length < 2) {
    return {
      ok: false,
      message: 'Kota / provinsi asal mitra wajib diisi.',
    };
  }
  if (namaPic.length < 2 || kontak.length < 4) {
    return {
      ok: false,
      message: 'Nama PIC dan minimal satu kontak resmi mitra wajib diisi.',
    };
  }
  if (!VALID_TIERS.has(input.tierKemitraan)) {
    return { ok: false, message: 'Tier kemitraan mitra tidak valid.' };
  }
  if (!VALID_STATUSES.has(input.statusKerjasama)) {
    return { ok: false, message: 'Kategori mitra tidak valid.' };
  }

  const nowIso = input.createdAtIso ?? new Date().toISOString();
  const id = input.id?.trim() || generateLocalId('prc');
  const actor = input.createdByNama.trim() || 'Tim Internal';

  const initialHistory: PrincipalHistoryEntry = {
    id: generateLocalId('prchis'),
    kategori: 'pendaftaran',
    tanggal: nowIso.slice(0, 10),
    judul: 'Pendaftaran Mitra Baru',
    detail:
      catatanUmum ||
      `Mitra ${namaPrincipal} (${getPrincipalTierLabel(input.tierKemitraan)}) didaftarkan dengan status ${getPrincipalStatusLabel(input.statusKerjasama)}.`,
    statusBaru: input.statusKerjasama,
    olehNama: actor,
    createdAtIso: nowIso,
  };

  return {
    ok: true,
    record: {
      id,
      namaPrincipal,
      kategoriUtama,
      tierKemitraan: input.tierKemitraan,
      statusKerjasama: input.statusKerjasama,
      kotaNegara,
      ...(input.alamatLengkap ? { alamatLengkap: input.alamatLengkap } : {}),
      ...(typeof input.latitude === 'number' &&
      Number.isFinite(input.latitude) &&
      typeof input.longitude === 'number' &&
      Number.isFinite(input.longitude)
        ? { latitude: input.latitude, longitude: input.longitude }
        : {}),
      website,
      namaPic,
      jabatanPic: jabatanPic || 'Account Manager',
      kontak,
      ...(cleanKontak ? { kontakPerusahaan: cleanKontak } : {}),
      ...(cleanPic ? { pic: cleanPic } : {}),
      catatanUmum,
      produk: [],
      riwayat: [initialHistory],
      createdByNama: actor,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  };
}

export function updatePrincipalProfile(
  record: PrincipalRecord,
  input: {
    namaPrincipal: string;
    kategoriUtama: string;
    tierKemitraan: PrincipalTier;
    statusKerjasama: PrincipalStatus;
    kotaNegara: string;
    alamatLengkap?: AlamatHirarki;
    website?: string;
    namaPic: string;
    jabatanPic: string;
    kontak?: string;
    kontakPerusahaan?: KontakSaluran;
    pic?: KlienPicInfo;
    catatanUmum?: string;
    updatedByNama: string;
    nowIso?: string;
  },
): { ok: true; record: PrincipalRecord } | { ok: false; message: string } {
  const namaPrincipal = input.namaPrincipal.trim();
  const kategoriUtama = input.kategoriUtama.trim();
  const kotaNegara = input.kotaNegara.trim();
  const cleanKontak = cleanKontakSaluran({
    ...input.kontakPerusahaan,
    website: input.kontakPerusahaan?.website ?? input.website,
  });
  const cleanPic = cleanKlienPicInfo({
    ...input.pic,
    nama: input.pic?.nama ?? input.namaPic,
    jabatan: input.pic?.jabatan ?? input.jabatanPic,
  });
  const namaPic = (cleanPic?.nama ?? input.namaPic).trim();
  const jabatanPic = (cleanPic?.jabatan ?? input.jabatanPic).trim();
  const kontak = buildLegacyKontakString(input.kontak, cleanKontak, cleanPic);
  const website = (cleanKontak?.website ?? input.website ?? '').trim();
  const catatanUmum = input.catatanUmum?.trim() ?? '';

  if (namaPrincipal.length < 2 || kategoriUtama.length < 2) {
    return {
      ok: false,
      message: 'Nama mitra dan kategori utama wajib diisi.',
    };
  }
  if (kotaNegara.length < 2 || namaPic.length < 2 || kontak.length < 4) {
    return {
      ok: false,
      message: 'Kota/provinsi, nama PIC, dan minimal satu kontak wajib diisi.',
    };
  }
  if (!VALID_TIERS.has(input.tierKemitraan)) {
    return { ok: false, message: 'Tier kemitraan tidak valid.' };
  }
  if (!VALID_STATUSES.has(input.statusKerjasama)) {
    return { ok: false, message: 'Kategori mitra tidak valid.' };
  }

  const nowIso = input.nowIso ?? new Date().toISOString();
  const actor = input.updatedByNama.trim() || 'Tim Internal';
  const normalized = normalizePrincipalRecord(record);

  const nextRiwayat = [...normalized.riwayat];
  const statusChanged = normalized.statusKerjasama !== input.statusKerjasama;
  const tierChanged = normalized.tierKemitraan !== input.tierKemitraan;

  if (statusChanged || tierChanged) {
    const parts: string[] = [];
    if (statusChanged) {
      parts.push(
        `Status kerjasama berubah dari ${getPrincipalStatusLabel(normalized.statusKerjasama)} menjadi ${getPrincipalStatusLabel(input.statusKerjasama)}.`,
      );
    }
    if (tierChanged) {
      parts.push(
        `Tier diperbarui dari ${getPrincipalTierLabel(normalized.tierKemitraan)} menjadi ${getPrincipalTierLabel(input.tierKemitraan)}.`,
      );
    }
    if (catatanUmum && catatanUmum !== normalized.catatanUmum) {
      parts.push(`Catatan: ${catatanUmum}`);
    }

    nextRiwayat.unshift({
      id: generateLocalId('prchis'),
      kategori: 'status_kemitraan',
      tanggal: nowIso.slice(0, 10),
      judul: statusChanged
        ? `Perubahan status ke ${getPrincipalStatusLabel(input.statusKerjasama)}`
        : 'Pembaruan profil & tier kemitraan',
      detail: parts.join(' '),
      statusLama: normalized.statusKerjasama,
      statusBaru: input.statusKerjasama,
      olehNama: actor,
      createdAtIso: nowIso,
    });
  }

  return {
    ok: true,
    record: {
      ...normalized,
      namaPrincipal,
      kategoriUtama,
      tierKemitraan: input.tierKemitraan,
      statusKerjasama: input.statusKerjasama,
      kotaNegara,
      ...(input.alamatLengkap
        ? { alamatLengkap: input.alamatLengkap }
        : normalized.alamatLengkap
          ? { alamatLengkap: normalized.alamatLengkap }
          : {}),
      website,
      namaPic,
      jabatanPic: jabatanPic || normalized.jabatanPic,
      kontak,
      kontakPerusahaan: cleanKontak,
      pic: cleanPic,
      catatanUmum,
      riwayat: nextRiwayat,
      updatedAtIso: nowIso,
    },
  };
}

export function upsertPrincipalProduct(
  record: PrincipalRecord,
  input: {
    id?: string;
    namaProduk: string;
    sku?: string;
    spesialisasi?: MitraSpesialisasi;
    kategoriProduk?: string;
    satuan: string;
    minimumOrder?: number;
    hargaPrincipalRp: number;
    hargaJualRp: number;
    garansiSla?: string;
    spesifikasi?: string;
    aktif?: boolean;
    catatanPerubahan?: string;
    updatedByNama: string;
    nowIso?: string;
  },
): { ok: true; record: PrincipalRecord } | { ok: false; message: string } {
  const namaProduk = input.namaProduk.trim();
  const sku = input.sku?.trim() ?? '';
  const explicitSpesialisasi =
    input.spesialisasi && VALID_SPESIALISASI.has(input.spesialisasi)
      ? input.spesialisasi
      : undefined;
  const rawKategoriProduk = input.kategoriProduk?.trim() ?? '';
  const spesialisasi =
    explicitSpesialisasi ??
    resolveProductSpesialisasi({
      spesialisasi: undefined,
      kategoriProduk: rawKategoriProduk,
      namaProduk,
    });
  const kategoriProduk =
    rawKategoriProduk.length >= 2
      ? rawKategoriProduk
      : getMitraSpesialisasiLabel(spesialisasi);
  const satuan = input.satuan.trim() || 'Unit';
  const rawMinOrder = Number(input.minimumOrder);
  const minimumOrder =
    Number.isFinite(rawMinOrder) && rawMinOrder > 0
      ? Math.max(1, Math.round(rawMinOrder))
      : undefined;
  const garansiSla = input.garansiSla?.trim() ?? '';
  const spesifikasi = input.spesifikasi?.trim() ?? '';
  const catatanPerubahan = input.catatanPerubahan?.trim() ?? '';
  const hargaPrincipalRp = Math.round(Number(input.hargaPrincipalRp));
  const hargaJualRp = Math.round(Number(input.hargaJualRp));

  if (namaProduk.length < 2) {
    return {
      ok: false,
      message: 'Nama produk principal wajib diisi minimal 2 karakter.',
    };
  }
  if (!explicitSpesialisasi && rawKategoriProduk.length < 2) {
    return {
      ok: false,
      message: 'Spesialisasi atau kategori produk wajib diisi.',
    };
  }
  if (!Number.isFinite(hargaPrincipalRp) || hargaPrincipalRp <= 0) {
    return {
      ok: false,
      message: 'Harga Principal (modal/beli) wajib lebih dari Rp 0.',
    };
  }
  if (!Number.isFinite(hargaJualRp) || hargaJualRp < 0) {
    return {
      ok: false,
      message: 'Harga jual rekomendasi tidak valid.',
    };
  }

  const normalized = normalizePrincipalRecord(record);
  const nowIso = input.nowIso ?? new Date().toISOString();
  const actor = input.updatedByNama.trim() || 'Tim Internal';

  const existingIdx = input.id
    ? normalized.produk.findIndex((p) => p.id === input.id)
    : -1;
  const existing = existingIdx >= 0 ? normalized.produk[existingIdx] : null;

  const productId = existing?.id || input.id?.trim() || generateLocalId('prd');
  const nextProduct: PrincipalProductItem = {
    id: productId,
    namaProduk,
    sku: sku || `SKU-${productId.slice(-5).toUpperCase()}`,
    spesialisasi,
    kategoriProduk,
    satuan,
    ...(minimumOrder !== undefined ? { minimumOrder } : {}),
    hargaPrincipalRp,
    hargaJualRp,
    garansiSla,
    spesifikasi,
    aktif: input.aktif !== false,
    updatedAtIso: nowIso,
    updatedByNama: actor,
  };

  const nextProduk = [...normalized.produk];
  if (existingIdx >= 0) {
    nextProduk[existingIdx] = nextProduct;
  } else {
    nextProduk.unshift(nextProduct);
  }

  const nextRiwayat = [...normalized.riwayat];
  if (!existing) {
    nextRiwayat.unshift({
      id: generateLocalId('prchis'),
      kategori: 'produk_baru',
      judul: `Produk baru ditambahkan: ${namaProduk}`,
      detail:
        catatanPerubahan ||
        `Menambahkan produk ${namaProduk} (${nextProduct.sku}) dengan harga principal Rp ${hargaPrincipalRp.toLocaleString('id-ID')} / ${satuan} dan rekomendasi jual Rp ${hargaJualRp.toLocaleString('id-ID')}.`,
      produkId: productId,
      produkNama: namaProduk,
      hargaBaruRp: hargaPrincipalRp,
      olehNama: actor,
      createdAtIso: nowIso,
    });
  } else {
    const principalPriceChanged = existing.hargaPrincipalRp !== hargaPrincipalRp;
    const jualPriceChanged = existing.hargaJualRp !== hargaJualRp;

    if (principalPriceChanged || jualPriceChanged) {
      const priceNotes: string[] = [];
      if (principalPriceChanged) {
        priceNotes.push(
          `Harga principal berubah dari Rp ${existing.hargaPrincipalRp.toLocaleString('id-ID')} menjadi Rp ${hargaPrincipalRp.toLocaleString('id-ID')}.`,
        );
      }
      if (jualPriceChanged) {
        priceNotes.push(
          `Harga jual rekomendasi diperbarui dari Rp ${existing.hargaJualRp.toLocaleString('id-ID')} menjadi Rp ${hargaJualRp.toLocaleString('id-ID')}.`,
        );
      }
      if (catatanPerubahan) {
        priceNotes.push(catatanPerubahan);
      }

      nextRiwayat.unshift({
        id: generateLocalId('prchis'),
        kategori: 'pembaruan_harga',
        judul: `Pembaruan harga: ${namaProduk}`,
        detail: priceNotes.join(' '),
        produkId: productId,
        produkNama: namaProduk,
        hargaLamaRp: existing.hargaPrincipalRp,
        hargaBaruRp: hargaPrincipalRp,
        olehNama: actor,
        createdAtIso: nowIso,
      });
    } else {
      nextRiwayat.unshift({
        id: generateLocalId('prchis'),
        kategori: 'produk_baru',
        judul: `Pembaruan informasi produk: ${namaProduk}`,
        detail:
          catatanPerubahan ||
          `Memperbarui detail spesifikasi/garansi produk ${namaProduk} (${nextProduct.sku}).`,
        produkId: productId,
        produkNama: namaProduk,
        hargaBaruRp: hargaPrincipalRp,
        olehNama: actor,
        createdAtIso: nowIso,
      });
    }
  }

  return {
    ok: true,
    record: {
      ...normalized,
      produk: nextProduk,
      riwayat: nextRiwayat,
      updatedAtIso: nowIso,
    },
  };
}

export function removePrincipalProduct(
  record: PrincipalRecord,
  productId: string,
  updatedByNama: string,
  nowIso = new Date().toISOString(),
): PrincipalRecord {
  const normalized = normalizePrincipalRecord(record);
  const target = normalized.produk.find((p) => p.id === productId);
  if (!target) return normalized;

  const nextProduk = normalized.produk.filter((p) => p.id !== productId);
  const nextRiwayat: PrincipalHistoryEntry[] = [
    {
      id: generateLocalId('prchis'),
      kategori: 'produk_baru',
      judul: `Produk dihapus dari daftar aktif: ${target.namaProduk}`,
      detail: `Produk ${target.namaProduk} (${target.sku}) dengan harga principal terakhir Rp ${target.hargaPrincipalRp.toLocaleString('id-ID')} dihapus oleh ${updatedByNama || 'Tim Internal'}.`,
      produkId: target.id,
      produkNama: target.namaProduk,
      hargaLamaRp: target.hargaPrincipalRp,
      olehNama: updatedByNama || 'Tim Internal',
      createdAtIso: nowIso,
    },
    ...normalized.riwayat,
  ];

  return {
    ...normalized,
    produk: nextProduk,
    riwayat: nextRiwayat,
    updatedAtIso: nowIso,
  };
}

export function appendPrincipalHistory(
  record: PrincipalRecord,
  input: {
    kategori: PrincipalHistoryKategori;
    tanggal?: string;
    judul?: string;
    detail: string;
    respon?: string;
    produkId?: string;
    produkNama?: string;
    hargaLamaRp?: number;
    hargaBaruRp?: number;
    olehNama: string;
    nowIso?: string;
  },
): { ok: true; record: PrincipalRecord } | { ok: false; message: string } {
  const kategori = VALID_HISTORY_KATEGORI.has(input.kategori)
    ? input.kategori
    : 'negosiasi';
  const detail = input.detail.trim();
  const respon = input.respon?.trim() ?? '';
  const produkId = input.produkId?.trim() ?? '';
  const produkNama = input.produkNama?.trim() ?? '';
  const judul =
    input.judul?.trim() ||
    produkNama ||
    getPrincipalHistoryKategoriLabel(kategori);

  if (detail.length < 5) {
    return {
      ok: false,
      message: 'Keterangan riwayat wajib diisi minimal 5 karakter.',
    };
  }

  const normalized = normalizePrincipalRecord(record);
  const matchedProduct = produkId
    ? normalized.produk.find((p) => p.id === produkId)
    : undefined;
  const resolvedProdukNama = produkNama || matchedProduct?.namaProduk || '';
  const nowIso = input.nowIso ?? new Date().toISOString();
  const tanggal = (input.tanggal ?? '').trim() || nowIso.slice(0, 10);
  const actor = input.olehNama.trim() || 'Tim Internal';

  const entry: PrincipalHistoryEntry = {
    id: generateLocalId('prchis'),
    kategori,
    tanggal,
    judul,
    detail,
    ...(respon ? { respon } : {}),
    ...(produkId ? { produkId } : {}),
    ...(resolvedProdukNama ? { produkNama: resolvedProdukNama } : {}),
    ...(typeof input.hargaLamaRp === 'number' && Number.isFinite(input.hargaLamaRp)
      ? { hargaLamaRp: Math.max(0, Math.round(input.hargaLamaRp)) }
      : {}),
    ...(typeof input.hargaBaruRp === 'number' && Number.isFinite(input.hargaBaruRp)
      ? { hargaBaruRp: Math.max(0, Math.round(input.hargaBaruRp)) }
      : {}),
    olehNama: actor,
    createdAtIso: nowIso,
  };

  return {
    ok: true,
    record: {
      ...normalized,
      riwayat: [entry, ...normalized.riwayat],
      updatedAtIso: nowIso,
    },
  };
}

export function updatePrincipalHistoryEntry(
  record: PrincipalRecord,
  entryId: string,
  input: {
    kategori: PrincipalHistoryKategori;
    tanggal?: string;
    judul?: string;
    detail: string;
    respon?: string;
    produkId?: string;
    produkNama?: string;
    nowIso?: string;
  },
): { ok: true; record: PrincipalRecord } | { ok: false; message: string } {
  const detail = input.detail.trim();
  if (detail.length < 5) {
    return {
      ok: false,
      message: 'Keterangan riwayat wajib diisi minimal 5 karakter.',
    };
  }
  const normalized = normalizePrincipalRecord(record);
  const idx = normalized.riwayat.findIndex((h) => h.id === entryId);
  if (idx < 0) {
    return { ok: false, message: 'Catatan history tidak ditemukan.' };
  }
  const existing = normalized.riwayat[idx]!;
  const kategori = VALID_HISTORY_KATEGORI.has(input.kategori)
    ? input.kategori
    : existing.kategori;
  const produkId = input.produkId?.trim() ?? '';
  const matchedProduct = produkId
    ? normalized.produk.find((p) => p.id === produkId)
    : undefined;
  const produkNama =
    (input.produkNama?.trim() ?? '') || matchedProduct?.namaProduk || '';
  const respon = input.respon?.trim() ?? '';
  const judul =
    input.judul?.trim() ||
    produkNama ||
    existing.judul ||
    getPrincipalHistoryKategoriLabel(kategori);
  const tanggal =
    (input.tanggal ?? '').trim() ||
    existing.tanggal ||
    existing.createdAtIso.slice(0, 10);

  const nextEntry: PrincipalHistoryEntry = {
    ...existing,
    kategori,
    tanggal,
    judul,
    detail,
    ...(respon ? { respon } : { respon: undefined }),
    ...(produkId ? { produkId } : { produkId: undefined }),
    ...(produkNama ? { produkNama } : { produkNama: undefined }),
  };
  if (!respon) delete nextEntry.respon;
  if (!produkId) delete nextEntry.produkId;
  if (!produkNama) delete nextEntry.produkNama;

  const nextRiwayat = [...normalized.riwayat];
  nextRiwayat[idx] = nextEntry;

  return {
    ok: true,
    record: {
      ...normalized,
      riwayat: nextRiwayat,
      updatedAtIso: input.nowIso ?? new Date().toISOString(),
    },
  };
}

export function deletePrincipalHistoryEntry(
  record: PrincipalRecord,
  entryId: string,
  nowIso = new Date().toISOString(),
): PrincipalRecord {
  const normalized = normalizePrincipalRecord(record);
  const nextRiwayat = normalized.riwayat.filter((h) => h.id !== entryId);
  if (nextRiwayat.length === normalized.riwayat.length) return normalized;
  return {
    ...normalized,
    riwayat: nextRiwayat,
    updatedAtIso: nowIso,
  };
}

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
