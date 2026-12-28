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
  getMitraSpesialisasiLabel,
  getPrincipalHistoryKategoriLabel,
  getPrincipalStatusLabel,
  getPrincipalTierLabel,
  normalizeMitraSpesialisasi,
  normalizePrincipalStatus,
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
  resolveProductSpesialisasi,
  VALID_HISTORY_KATEGORI,
  VALID_SPESIALISASI,
  VALID_STATUSES,
  VALID_TIERS,
} from './principal-metadata';

import { cleanKlienPicInfo, cleanKontakSaluran } from '@/services/geomarketing-logic';
import { buildLegacyKontakString, resolvePrincipalKontakInfo } from './principal-kontak';
export { resolvePrincipalKontakInfo } from './principal-kontak';

export {
  PRINCIPAL_TIER_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  MITRA_SPESIALISASI_OPTIONS,
  getMitraSpesialisasiLabel,
  normalizeMitraSpesialisasi,
  resolveProductSpesialisasi,
  type PrincipalSpesialisasiSummary,
  resolvePrincipalSpesialisasi,
  normalizePrincipalStatus,
  getPrincipalTierLabel,
  getPrincipalStatusLabel,
  getPrincipalStatusMeta,
  getPrincipalHistoryKategoriLabel,
} from './principal-metadata';

export {
  computeProductMarginPersen,
  computeHargaJualFromMarginPersen,
  computeProductProfitRp,
  type ProfitabilityStatus,
  type ProductProfitability,
  evaluateProductProfitability,
  computePrincipalPriceRange,
  formatCompactRupiahRange,
  type PrincipalProfitSummary,
  computePrincipalProfitSummary,
  type PrincipalSummary,
  computePrincipalSummary,
  filterPrincipalRecords,
  buildPrincipalCsv,
} from './principal-analytics';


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

