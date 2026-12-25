/**
 * Builder & Parser Excel (.xlsx) multi-sheet penuh-fidelitas untuk Database GMG:
 * - Data Klien (+ Riwayat Klien, Dokumen Terkirim Klien, Layanan & Riwayat Solusi Pelanggan)
 * - Data Mitra (+ Produk & Harga Mitra dengan rumus untung/margin, Riwayat Mitra, Dokumen Terkirim Mitra)
 * - Template kosong siap isi manual dengan dropdown & format teks aman
 * - Gabungan (seluruh entitas SQL dalam satu file Excel)
 *
 * Setiap kolom kecil (termasuk ID Kemendagri, tanggal ISO, tanggal kejadian, respon,
 * perubahan harga/status, lampiran dokumen, dll.) dipisahkan ke kolom masing-masing
 * agar nyaman dibaca/diedit manual di Excel/Google Sheets dan 100% round-trip ke SQL D1.
 */

import {
  GMG_EXCEL_THEME,
  LEGACY_XLS_ERROR_MESSAGE,
  addPanduanWorksheet,
  addStyledWorksheet,
  isLegacyBinaryXls,
  loadExcelJs,
  readWorksheetAsObjects,
  type ExcelColumnSpec,
} from '@/lib/utilitas/spreadsheet-io';
import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import {
  isValidLatitudeLongitude,
  resolveCityDefaultCoords,
  type UnifiedMapPin,
} from '@/services/geomarketing-logic';
import {
  MITRA_SPESIALISASI_OPTIONS,
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
  computePrincipalProfitSummary,
  getMitraSpesialisasiLabel,
  getPrincipalStatusLabel,
  getPrincipalTierLabel,
  normalizeMitraSpesialisasi,
  normalizePrincipalRecord,
  normalizePrincipalStatus,
  resolvePrincipalKontakInfo,
  resolvePrincipalSpesialisasi,
  resolveProductSpesialisasi,
} from '@/services/principal-logic';
import {
  PELANGGAN_HISTORY_KEGIATAN_OPTIONS as PELANGGAN_KEGIATAN_OPTIONS,
  PELANGGAN_PROJECT_COLUMNS,
  PELANGGAN_STATUS_OPTIONS,
  createEmptyProjectsMap as createEmptyPelangganProjects,
  normalizePelangganRecord,
} from '@/services/pelanggan-logic';

const PELANGGAN_PROJECT_KEYS: readonly PelangganProjectKey[] =
  PELANGGAN_PROJECT_COLUMNS.map((c) => c.key);

const PELANGGAN_PROJECT_LABELS: Record<PelangganProjectKey, string> =
  PELANGGAN_PROJECT_COLUMNS.reduce(
    (acc, col) => {
      acc[col.key] = col.label;
      return acc;
    },
    {} as Record<PelangganProjectKey, string>,
  );
import type {
  AlamatHirarki,
  BlueprintDivisiId,
  CrmRecord,
  EntityHistoryNote,
  GeoMarketingPin,
  KlienPicInfo,
  KontakSaluran,
  MitraSpesialisasi,
  PelangganHistoryKegiatan,
  PelangganProjectKey,
  PelangganProjectProgressLog,
  PelangganProjectStatus,
  PelangganRecord,
  PrincipalHistoryEntry,
  PrincipalHistoryKategori,
  PrincipalProductItem,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
  SentDocumentKategori,
  SentDocumentRecord,
} from '@/types/blueprint';
import {
  formatAlamatSingkat,
  hasAnyAlamatHirarki,
  normalizeAlamatHirarki,
  padRtRw,
  sanitizeDigits,
} from './address-helpers';
import {
  KLIEN_KATEGORI_LIST,
  getKlienKategoriLabel,
  normalizeKlienKategori,
} from './klien-kategori';

export const SENT_DOC_KATEGORI_LIST: readonly SentDocumentKategori[] = [
  'Penawaran',
  'MOU / Kontrak',
  'Purchase Order',
  'Invoice / Tagihan',
  'Katalog / Brosur',
  'Lainnya',
] as const;

const DIVISI_OPTIONS = ['GMG Technology', 'RuangKarya by GMG'] as const;
const PIPELINE_OPTIONS = [
  'Prospek Baru',
  'Presentasi Penawaran',
  'Negosiasi',
  'Aktif Kerjasama',
  'Mitra Siap',
] as const;
const AKTIF_OPTIONS = ['Aktif', 'Nonaktif'] as const;

const KLIEN_SHEET_NAME = 'Data Klien';
const KLIEN_RIWAYAT_SHEET = 'Riwayat Klien';
const KLIEN_DOKUMEN_SHEET = 'Dokumen Terkirim Klien';
const PELANGGAN_SHEET_NAME = 'Layanan Pelanggan';
const PELANGGAN_RIWAYAT_SHEET = 'Riwayat Solusi Pelanggan';

const MITRA_SHEET_NAME = 'Data Mitra';
const MITRA_PRODUK_SHEET = 'Produk & Harga Mitra';
const MITRA_RIWAYAT_SHEET = 'Riwayat Mitra';
const MITRA_DOKUMEN_SHEET = 'Dokumen Terkirim Mitra';

const PANDUAN_SHEET_NAME = 'Panduan & Ringkasan';

function divisiToLabel(div?: BlueprintDivisiId): string {
  return div === 'ruangkarya' ? 'RuangKarya by GMG' : 'GMG Technology';
}

function labelToDivisi(raw: string): BlueprintDivisiId {
  const s = raw.toLowerCase();
  if (s.includes('ruang') || s.includes('interior') || s.includes('print')) {
    return 'ruangkarya';
  }
  return 'gmg_technology';
}

function pipelineToLabel(status?: CrmRecord['statusPipeline']): string {
  switch (status) {
    case 'presentasi_penawaran':
      return 'Presentasi Penawaran';
    case 'negosiasi':
      return 'Negosiasi';
    case 'aktif_kerjasama':
      return 'Aktif Kerjasama';
    case 'mitra_siap':
      return 'Mitra Siap';
    default:
      return 'Prospek Baru';
  }
}

function labelToPipeline(
  raw: string,
  fallbackKategori: GeoMarketingPin['kategori'],
): CrmRecord['statusPipeline'] {
  const s = raw.toLowerCase().replace(/_/g, ' ');
  if (s.includes('presentasi') || s.includes('penawaran')) return 'presentasi_penawaran';
  if (s.includes('nego')) return 'negosiasi';
  if (s.includes('aktif')) return 'aktif_kerjasama';
  if (s.includes('mitra siap')) return 'mitra_siap';
  if (s.includes('prospek baru')) return 'prospek_baru';
  if (fallbackKategori === 'klien') return 'aktif_kerjasama';
  if (fallbackKategori === 'qualified') return 'negosiasi';
  if (fallbackKategori === 'prospek') return 'presentasi_penawaran';
  return 'prospek_baru';
}

function labelToTier(raw: string): PrincipalTier {
  const s = raw.toLowerCase();
  if (s.includes('oem') || s.includes('pabrik')) return 'oem_factory';
  if (s.includes('distributor')) return 'distributor_resmi';
  if (s.includes('authorized') || s.includes('resmi')) return 'authorized_partner';
  return 'supplier_langsung';
}

function labelToPrincipalHistoryKategori(raw: string): PrincipalHistoryKategori {
  const s = raw.toLowerCase().replace(/_/g, ' ');
  if (s.includes('daftar') || s === 'pendaftaran') return 'pendaftaran';
  if (s.includes('status') || s.includes('kemitraan')) return 'status_kemitraan';
  if (s.includes('harga') || s.includes('pembaruan')) return 'pembaruan_harga';
  if (s.includes('produk')) return 'produk_baru';
  if (s.includes('po') || s.includes('pembelian') || s.includes('pengadaan')) return 'pembelian_po';
  return 'negosiasi';
}

function labelToSentDocKategori(raw: string): SentDocumentKategori {
  const s = raw.toLowerCase();
  if (s.includes('penawaran') || s.includes('quot')) return 'Penawaran';
  if (s.includes('mou') || s.includes('kontrak')) return 'MOU / Kontrak';
  if (s.includes('purchase') || s === 'po') return 'Purchase Order';
  if (s.includes('invoice') || s.includes('tagihan')) return 'Invoice / Tagihan';
  if (s.includes('katalog') || s.includes('brosur')) return 'Katalog / Brosur';
  return 'Lainnya';
}

function labelToPelangganProjectKey(raw: string): PelangganProjectKey | null {
  const s = raw.toLowerCase().trim();
  if (s === 'crm' || s.includes('sms')) return 'crm';
  if (s === 'hris' || s.includes('sdm') || s.includes('payroll')) return 'hris';
  if (s === 'finance' || s.includes('dms') || s.includes('keuangan')) return 'finance';
  if (s === 'it_produk' || s.includes('it produk') || s.includes('hardware')) return 'it_produk';
  if (s === 'cetakan' || s.includes('cetak')) return 'cetakan';
  if (s === 'printing_mesin' || s.includes('printing') || s.includes('mesin') || s.includes('toner')) {
    return 'printing_mesin';
  }
  return null;
}

function labelToPelangganStatus(raw: string): PelangganProjectStatus {
  const s = raw.toLowerCase().trim();
  if (!s || s === 'belum' || s.includes('belum')) return 'belum';
  if (s === 'ditolak' || s.includes('tolak')) return 'ditolak';
  if (s === 'disetujui' || s.includes('setuju') || s.includes('deal')) return 'disetujui';
  if (s === 'proses' || s.includes('proses') || s.includes('jalan')) return 'proses';
  if (s === 'ditawarkan' || s.includes('tawar')) return 'ditawarkan';
  return 'belum';
}

function getPelangganStatusLabel(status: PelangganProjectStatus): string {
  return (
    PELANGGAN_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? 'Belum Ditawarkan'
  );
}

function labelToPelangganKegiatan(raw: string): PelangganHistoryKegiatan | undefined {
  const s = raw.toLowerCase().trim();
  if (!s) return undefined;
  const match = PELANGGAN_KEGIATAN_OPTIONS.find(
    (opt) => opt.value === s || opt.label.toLowerCase() === s,
  );
  if (match) return match.value;
  if (s.includes('tawar')) return 'penawaran';
  if (s.includes('meet') || s.includes('rapat')) return 'meeting';
  if (s.includes('demo')) return 'demo';
  if (s.includes('follow')) return 'follow_up';
  if (s.includes('kunjung')) return 'kunjungan';
  if (s.includes('nego')) return 'negosiasi';
  return 'lainnya';
}

function parseOptionalInt(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^\d-]/g, '');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : undefined;
}

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pick(row: Record<string, string>, aliases: readonly string[]): string {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    map.set(normalizeHeaderKey(k), v);
  }
  for (const a of aliases) {
    const val = map.get(normalizeHeaderKey(a));
    if (val !== undefined && val.trim().length > 0) return val.trim();
  }
  return '';
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ============================================================================
// DEFINISI KOLOM EXCEL (TERPISAH RAPI & DIKELOMPOKKAN)
// ============================================================================

const KLIEN_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Klien', key: 'id', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 24, kind: 'text' },
  { header: 'Nama Klien', key: 'namaLokasi', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 28, kind: 'text', wrap: true },
  {
    header: 'Status Kategori',
    key: 'kategori',
    group: 'IDENTITAS & STATUS',
    groupColor: GMG_EXCEL_THEME.groupBgPrimary,
    width: 15,
    kind: 'text',
    dropdown: KLIEN_KATEGORI_LIST.map((k) => k.label),
  },
  { header: 'Industri / Sektor', key: 'industri', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 20, kind: 'text' },
  { header: 'Divisi Minat', key: 'divisiMinat', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 19, kind: 'text', dropdown: DIVISI_OPTIONS },
  { header: 'Status Pipeline', key: 'statusPipeline', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 21, kind: 'text', dropdown: PIPELINE_OPTIONS },
  { header: 'Est. Nilai (Juta Rp)', key: 'estimasiNilaiJutaRp', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 18, kind: 'int' },

  { header: 'Provinsi', key: 'provinsi', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 18, kind: 'text' },
  { header: 'ID Provinsi', key: 'provinsiId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 11, kind: 'text', align: 'center' },
  { header: 'Kota / Kabupaten', key: 'kotaKab', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 22, kind: 'text' },
  { header: 'ID Kota / Kab', key: 'kotaKabId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 12, kind: 'text', align: 'center' },
  { header: 'Kecamatan', key: 'kecamatan', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 20, kind: 'text' },
  { header: 'ID Kecamatan', key: 'kecamatanId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 13, kind: 'text', align: 'center' },
  { header: 'Desa / Kelurahan', key: 'desaKelurahan', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 20, kind: 'text' },
  { header: 'ID Desa / Kel', key: 'desaKelurahanId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 15, kind: 'text', align: 'center' },
  { header: 'Detail Jalan / Blok / No.', key: 'detailJalan', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 32, kind: 'text', wrap: true },
  { header: 'RT', key: 'rt', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 7, minWidth: 6, kind: 'text', align: 'center' },
  { header: 'RW', key: 'rw', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 7, minWidth: 6, kind: 'text', align: 'center' },
  { header: 'Kode Pos', key: 'kodePos', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 11, kind: 'text', align: 'center' },
  { header: 'Kota / Provinsi Ringkas', key: 'kotaProvinsi', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 26, kind: 'text' },
  { header: 'Alamat Singkat', key: 'alamatSingkat', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 34, kind: 'text', wrap: true },

  { header: 'Website', key: 'website', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 26, kind: 'text' },
  { header: 'Telepon Perusahaan', key: 'teleponPerusahaan', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 19, kind: 'text' },
  { header: 'WhatsApp Perusahaan', key: 'whatsappPerusahaan', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 20, kind: 'text' },
  { header: 'Email Perusahaan', key: 'emailPerusahaan', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 26, kind: 'text' },

  { header: 'Nama PIC', key: 'namaPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 22, kind: 'text' },
  { header: 'Jabatan PIC', key: 'jabatanPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 20, kind: 'text' },
  { header: 'WhatsApp PIC', key: 'whatsappPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 18, kind: 'text' },
  { header: 'Email PIC', key: 'emailPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 26, kind: 'text' },
  { header: 'Ringkasan PIC', key: 'kontakPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 24, kind: 'text' },

  { header: 'Latitude', key: 'latitude', group: 'PETA & CATATAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 13, kind: 'coord' },
  { header: 'Longitude', key: 'longitude', group: 'PETA & CATATAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 13, kind: 'coord' },
  { header: 'Catatan Lapangan', key: 'catatanLapangan', group: 'PETA & CATATAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 36, kind: 'text', wrap: true },

  { header: 'Jml Riwayat', key: 'jmlRiwayat', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 11, kind: 'int', align: 'center' },
  { header: 'Jml Dokumen', key: 'jmlDokumen', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 12, kind: 'int', align: 'center' },
  { header: 'Dibuat Oleh', key: 'createdByNama', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 20, kind: 'text' },
  { header: 'Tanggal Dibuat (ISO)', key: 'createdAtIso', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
  { header: 'Terakhir Diperbarui (ISO)', key: 'updatedAtIso', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
];

const KLIEN_RIWAYAT_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Riwayat', key: 'id', width: 24, kind: 'text' },
  { header: 'ID Klien', key: 'entityId', width: 24, kind: 'text' },
  { header: 'Nama Klien', key: 'entityNama', width: 28, kind: 'text', wrap: true },
  { header: 'Tanggal', key: 'tanggal', width: 14, kind: 'date', align: 'center' },
  { header: 'Kategori', key: 'kategori', width: 20, kind: 'text' },
  { header: 'Judul', key: 'judul', width: 28, kind: 'text', wrap: true },
  { header: 'Detail Aktivitas', key: 'detail', width: 42, kind: 'text', wrap: true },
  { header: 'Respon Klien', key: 'respon', width: 32, kind: 'text', wrap: true },
  { header: 'Oleh', key: 'olehNama', width: 20, kind: 'text' },
  { header: 'Dibuat Pada (ISO)', key: 'createdAtIso', width: 25, kind: 'date' },
];

const SENT_DOC_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Dokumen', key: 'id', width: 24, kind: 'text' },
  { header: 'ID Entitas', key: 'entityId', width: 24, kind: 'text' },
  { header: 'Nama Entitas', key: 'entityNama', width: 28, kind: 'text', wrap: true },
  { header: 'Tanggal Kirim', key: 'tanggalKirim', width: 14, kind: 'date', align: 'center' },
  { header: 'Kategori Dokumen', key: 'kategoriDokumen', width: 20, kind: 'text', dropdown: SENT_DOC_KATEGORI_LIST },
  { header: 'Nama Berkas', key: 'namaBerkas', width: 30, kind: 'text', wrap: true },
  { header: 'Catatan', key: 'catatan', width: 34, kind: 'text', wrap: true },
  { header: 'Tautan Eksternal', key: 'tautanEksternal', width: 34, kind: 'text' },
  { header: 'Nama File Lampiran', key: 'fileName', width: 26, kind: 'text' },
  { header: 'Tipe MIME', key: 'mimeType', width: 22, kind: 'text' },
  { header: 'Ukuran (Byte)', key: 'sizeBytes', width: 14, kind: 'int' },
  { header: 'Dikirim Oleh', key: 'dikirimOlehNama', width: 20, kind: 'text' },
  { header: 'Dibuat Pada (ISO)', key: 'createdAtIso', width: 25, kind: 'date' },
];

const PELANGGAN_LAYANAN_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Pelanggan', key: 'pelangganId', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 24, kind: 'text' },
  { header: 'Nama Pelanggan', key: 'namaPelanggan', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 28, kind: 'text', wrap: true },
  { header: 'Industri Perusahaan', key: 'industriPerusahaan', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 20, kind: 'text' },
  { header: 'Kontak', key: 'kontak', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 22, kind: 'text' },
  { header: 'Nama PIC', key: 'namaPic', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 20, kind: 'text' },
  { header: 'Jabatan PIC', key: 'jabatanPic', group: 'PELANGGAN', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 18, kind: 'text' },

  { header: 'Kunci Layanan', key: 'kunciLayanan', group: 'LINI SOLUSI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 16, kind: 'text', dropdown: PELANGGAN_PROJECT_KEYS },
  { header: 'Lini Solusi', key: 'namaLayanan', group: 'LINI SOLUSI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 22, kind: 'text' },
  { header: 'Status', key: 'status', group: 'LINI SOLUSI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 18, kind: 'text', dropdown: PELANGGAN_STATUS_OPTIONS.map((o) => o.label) },
  { header: 'Estimasi Nilai (Rp)', key: 'estimasiNilaiRp', group: 'LINI SOLUSI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 20, kind: 'currency' },
  { header: 'Detail Progres', key: 'detailProgress', group: 'LINI SOLUSI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 38, kind: 'text', wrap: true },

  { header: 'Kompetitor Produk', key: 'kompetitorProduk', group: 'INFO KOMPETITOR', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 22, kind: 'text' },
  { header: 'Kompetitor Penyedia', key: 'kompetitorPenyedia', group: 'INFO KOMPETITOR', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 22, kind: 'text' },
  { header: 'Lama Kontrak', key: 'kompetitorLamaKontrak', group: 'INFO KOMPETITOR', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 18, kind: 'text' },
  { header: 'Est. Harga Kompetitor (Rp)', key: 'kompetitorHargaRp', group: 'INFO KOMPETITOR', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 22, kind: 'currency' },

  { header: 'Catatan Umum', key: 'catatanUmum', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 32, kind: 'text', wrap: true },
  { header: 'Diperbarui Oleh', key: 'updatedByNama', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 20, kind: 'text' },
  { header: 'Diperbarui Pada (ISO)', key: 'updatedAtIso', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
  { header: 'Dibuat Oleh', key: 'createdByNama', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 20, kind: 'text' },
  { header: 'Dibuat Pada (ISO)', key: 'createdAtIso', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
];

const PELANGGAN_RIWAYAT_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Log', key: 'id', width: 24, kind: 'text' },
  { header: 'ID Pelanggan', key: 'pelangganId', width: 24, kind: 'text' },
  { header: 'Nama Pelanggan', key: 'namaPelanggan', width: 28, kind: 'text', wrap: true },
  { header: 'Kunci Layanan', key: 'kunciLayanan', width: 16, kind: 'text', dropdown: PELANGGAN_PROJECT_KEYS },
  { header: 'Lini Solusi', key: 'namaLayanan', width: 22, kind: 'text' },
  { header: 'Tanggal Penawaran', key: 'tanggalPenawaran', width: 16, kind: 'date', align: 'center' },
  { header: 'Kegiatan', key: 'kegiatan', width: 18, kind: 'text', dropdown: PELANGGAN_KEGIATAN_OPTIONS.map((o) => o.label) },
  { header: 'Status', key: 'status', width: 18, kind: 'text', dropdown: PELANGGAN_STATUS_OPTIONS.map((o) => o.label) },
  { header: 'Status Sebelumnya', key: 'previousStatus', width: 18, kind: 'text' },
  { header: 'Detail', key: 'detail', width: 42, kind: 'text', wrap: true },
  { header: 'Respon', key: 'respon', width: 32, kind: 'text', wrap: true },
  { header: 'Estimasi Nilai (Rp)', key: 'estimasiNilaiRp', width: 20, kind: 'currency' },
  { header: 'Est. Nilai Sebelumnya (Rp)', key: 'previousEstimasiNilaiRp', width: 22, kind: 'currency' },
  { header: 'Oleh', key: 'olehNama', width: 20, kind: 'text' },
  { header: 'Dibuat Pada (ISO)', key: 'createdAtIso', width: 25, kind: 'date' },
];

const MITRA_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Mitra', key: 'id', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 24, kind: 'text' },
  { header: 'Nama Mitra', key: 'namaPrincipal', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 30, kind: 'text', wrap: true },
  { header: 'Industri / Fokus Lini', key: 'kategoriUtama', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 22, kind: 'text' },
  { header: 'Spesialisasi Dominan', key: 'spesialisasiDominan', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 18, kind: 'text' },
  { header: 'Tier Kemitraan', key: 'tierKemitraan', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 21, kind: 'text', dropdown: PRINCIPAL_TIER_OPTIONS.map((t) => t.label) },
  { header: 'Status Kerjasama', key: 'statusKerjasama', group: 'IDENTITAS & STATUS', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 16, kind: 'text', dropdown: PRINCIPAL_STATUS_OPTIONS.map((s) => s.label) },

  { header: 'Provinsi', key: 'provinsi', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 18, kind: 'text' },
  { header: 'ID Provinsi', key: 'provinsiId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 11, kind: 'text', align: 'center' },
  { header: 'Kota / Kabupaten', key: 'kotaKab', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 22, kind: 'text' },
  { header: 'ID Kota / Kab', key: 'kotaKabId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 12, kind: 'text', align: 'center' },
  { header: 'Kecamatan', key: 'kecamatan', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 20, kind: 'text' },
  { header: 'ID Kecamatan', key: 'kecamatanId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 13, kind: 'text', align: 'center' },
  { header: 'Desa / Kelurahan', key: 'desaKelurahan', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 20, kind: 'text' },
  { header: 'ID Desa / Kel', key: 'desaKelurahanId', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 15, kind: 'text', align: 'center' },
  { header: 'Detail Jalan / Blok / No.', key: 'detailJalan', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 32, kind: 'text', wrap: true },
  { header: 'RT', key: 'rt', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 7, minWidth: 6, kind: 'text', align: 'center' },
  { header: 'RW', key: 'rw', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 7, minWidth: 6, kind: 'text', align: 'center' },
  { header: 'Kode Pos', key: 'kodePos', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 11, kind: 'text', align: 'center' },
  { header: 'Kota / Negara Ringkas', key: 'kotaNegara', group: 'ALAMAT LENGKAP (TERPISAH)', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 24, kind: 'text' },

  { header: 'Website', key: 'website', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 26, kind: 'text' },
  { header: 'Telepon Perusahaan', key: 'teleponPerusahaan', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 19, kind: 'text' },
  { header: 'WhatsApp Perusahaan', key: 'whatsappPerusahaan', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 20, kind: 'text' },
  { header: 'Email Perusahaan', key: 'emailPerusahaan', group: 'KONTAK PERUSAHAAN', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 26, kind: 'text' },

  { header: 'Nama PIC', key: 'namaPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 22, kind: 'text' },
  { header: 'Jabatan PIC', key: 'jabatanPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 20, kind: 'text' },
  { header: 'WhatsApp PIC', key: 'whatsappPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 18, kind: 'text' },
  { header: 'Email PIC', key: 'emailPic', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 26, kind: 'text' },
  { header: 'Ringkasan Kontak', key: 'kontak', group: 'DATA PIC UTAMA', groupColor: GMG_EXCEL_THEME.groupBgIndigo, width: 26, kind: 'text' },

  { header: 'Latitude', key: 'latitude', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 13, kind: 'coord' },
  { header: 'Longitude', key: 'longitude', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 13, kind: 'coord' },
  { header: 'Jml Produk', key: 'jmlProduk', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 11, kind: 'int', align: 'center' },
  { header: 'Rata-rata Margin (%)', key: 'avgMargin', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 18, kind: 'percent' },
  { header: 'Rata-rata Untung (Rp)', key: 'avgUntungRp', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 20, kind: 'currency' },
  { header: 'Jml Riwayat', key: 'jmlRiwayat', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 11, kind: 'int', align: 'center' },
  { header: 'Jml Dokumen', key: 'jmlDokumen', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 12, kind: 'int', align: 'center' },
  { header: 'Catatan Umum', key: 'catatanUmum', group: 'PETA & RINGKASAN', groupColor: GMG_EXCEL_THEME.groupBgAmber, width: 36, kind: 'text', wrap: true },

  { header: 'Dibuat Oleh', key: 'createdByNama', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 20, kind: 'text' },
  { header: 'Tanggal Dibuat (ISO)', key: 'createdAtIso', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
  { header: 'Terakhir Diperbarui (ISO)', key: 'updatedAtIso', group: 'METADATA & TANGGAL', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
];

const MITRA_PRODUK_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', group: 'RELASI MITRA', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Produk', key: 'id', group: 'RELASI MITRA', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 24, kind: 'text' },
  { header: 'ID Mitra', key: 'mitraId', group: 'RELASI MITRA', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 24, kind: 'text' },
  { header: 'Nama Mitra', key: 'namaMitra', group: 'RELASI MITRA', groupColor: GMG_EXCEL_THEME.groupBgPrimary, width: 28, kind: 'text', wrap: true },

  { header: 'Nama Produk', key: 'namaProduk', group: 'IDENTITAS PRODUK', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 30, kind: 'text', wrap: true },
  { header: 'Kode SKU', key: 'sku', group: 'IDENTITAS PRODUK', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 16, kind: 'text' },
  { header: 'Spesialisasi', key: 'spesialisasi', group: 'IDENTITAS PRODUK', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 18, kind: 'text', dropdown: MITRA_SPESIALISASI_OPTIONS.map((o) => o.label) },
  { header: 'Kategori Produk', key: 'kategoriProduk', group: 'IDENTITAS PRODUK', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 22, kind: 'text' },
  { header: 'Satuan', key: 'satuan', group: 'IDENTITAS PRODUK', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 12, kind: 'text', align: 'center' },
  { header: 'Min. Order', key: 'minimumOrder', group: 'IDENTITAS PRODUK', groupColor: GMG_EXCEL_THEME.groupBgSlate, width: 11, kind: 'int', align: 'center' },

  { header: 'Harga Modal (Rp)', key: 'hargaPrincipalRp', group: 'HARGA & KEUNTUNGAN (RUMUS OTOMATIS)', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 20, kind: 'currency' },
  { header: 'Harga Jual (Rp)', key: 'hargaJualRp', group: 'HARGA & KEUNTUNGAN (RUMUS OTOMATIS)', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 20, kind: 'currency' },
  { header: 'Untung (Rp)', key: 'untungRp', group: 'HARGA & KEUNTUNGAN (RUMUS OTOMATIS)', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 20, kind: 'currency' },
  { header: 'Margin (%)', key: 'marginPersen', group: 'HARGA & KEUNTUNGAN (RUMUS OTOMATIS)', groupColor: GMG_EXCEL_THEME.groupBgEmerald, width: 14, kind: 'percent' },

  { header: 'Garansi / SLA', key: 'garansiSla', group: 'SPESIFIKASI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 22, kind: 'text', wrap: true },
  { header: 'Spesifikasi', key: 'spesifikasi', group: 'SPESIFIKASI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 38, kind: 'text', wrap: true },
  { header: 'Status Aktif', key: 'aktif', group: 'SPESIFIKASI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 13, kind: 'text', align: 'center', dropdown: AKTIF_OPTIONS },
  { header: 'Diperbarui Oleh', key: 'updatedByNama', group: 'SPESIFIKASI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 20, kind: 'text' },
  { header: 'Diperbarui Pada (ISO)', key: 'updatedAtIso', group: 'SPESIFIKASI & STATUS', groupColor: GMG_EXCEL_THEME.groupBgNeutral, width: 25, kind: 'date' },
];

const MITRA_RIWAYAT_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: 'No', key: 'no', width: 6, minWidth: 5, kind: 'int', align: 'center' },
  { header: 'ID Riwayat', key: 'id', width: 24, kind: 'text' },
  { header: 'ID Mitra', key: 'mitraId', width: 24, kind: 'text' },
  { header: 'Nama Mitra', key: 'namaMitra', width: 28, kind: 'text', wrap: true },
  { header: 'Tanggal', key: 'tanggal', width: 14, kind: 'date', align: 'center' },
  { header: 'Kategori', key: 'kategori', width: 20, kind: 'text', dropdown: PRINCIPAL_HISTORY_KATEGORI_OPTIONS.map((k) => k.label) },
  { header: 'Judul', key: 'judul', width: 28, kind: 'text', wrap: true },
  { header: 'Detail', key: 'detail', width: 42, kind: 'text', wrap: true },
  { header: 'Respon', key: 'respon', width: 32, kind: 'text', wrap: true },
  { header: 'ID Produk', key: 'produkId', width: 22, kind: 'text' },
  { header: 'Nama Produk', key: 'produkNama', width: 26, kind: 'text' },
  { header: 'Harga Lama (Rp)', key: 'hargaLamaRp', width: 18, kind: 'currency' },
  { header: 'Harga Baru (Rp)', key: 'hargaBaruRp', width: 18, kind: 'currency' },
  { header: 'Status Lama', key: 'statusLama', width: 14, kind: 'text', dropdown: PRINCIPAL_STATUS_OPTIONS.map((s) => s.label) },
  { header: 'Status Baru', key: 'statusBaru', width: 14, kind: 'text', dropdown: PRINCIPAL_STATUS_OPTIONS.map((s) => s.label) },
  { header: 'Oleh', key: 'olehNama', width: 20, kind: 'text' },
  { header: 'Dibuat Pada (ISO)', key: 'createdAtIso', width: 25, kind: 'date' },
];

// ============================================================================
// MAPPER DATA -> BARIS EXCEL
// ============================================================================

function appendKlienSheetsToWorkbook(
  workbook: import('exceljs').Workbook,
  pins: readonly UnifiedMapPin[],
  pelangganRecords: readonly PelangganRecord[],
  options?: { isTemplate?: boolean },
): void {
  const isTemplate = options?.isTemplate ?? false;
  const klienRows = pins.map((pin, idx) => {
    const al = pin.alamatLengkap;
    const kp = pin.kontakPerusahaan;
    const pic = pin.pic;
    return {
      no: idx + 1,
      id: pin.id,
      namaLokasi: pin.namaLokasi,
      kategori: getKlienKategoriLabel(pin.kategori),
      industri: pin.industri,
      divisiMinat: divisiToLabel(pin.divisiMinat),
      statusPipeline: pipelineToLabel(pin.statusPipeline),
      estimasiNilaiJutaRp: pin.estimasiNilaiJutaRp || 0,
      provinsi: al?.provinsi ?? '',
      provinsiId: al?.provinsiId ?? '',
      kotaKab: al?.kotaKab ?? '',
      kotaKabId: al?.kotaKabId ?? '',
      kecamatan: al?.kecamatan ?? '',
      kecamatanId: al?.kecamatanId ?? '',
      desaKelurahan: al?.desaKelurahan ?? '',
      desaKelurahanId: al?.desaKelurahanId ?? '',
      detailJalan: al?.detailJalan ?? '',
      rt: al?.rt ? padRtRw(al.rt) : '',
      rw: al?.rw ? padRtRw(al.rw) : '',
      kodePos: al?.kodePos ? sanitizeDigits(al.kodePos, 5) : '',
      kotaProvinsi: pin.kotaProvinsi,
      alamatSingkat: pin.alamatSingkat,
      website: kp?.website ?? '',
      teleponPerusahaan: kp?.telepon ?? '',
      whatsappPerusahaan: kp?.whatsapp ?? '',
      emailPerusahaan: kp?.email ?? '',
      namaPic: pic?.nama ?? '',
      jabatanPic: pic?.jabatan ?? '',
      whatsappPic: pic?.whatsapp ?? '',
      emailPic: pic?.email ?? '',
      kontakPic: pin.kontakPic,
      latitude: Number.isFinite(pin.latitude) ? pin.latitude : '',
      longitude: Number.isFinite(pin.longitude) ? pin.longitude : '',
      catatanLapangan: pin.catatanLapangan,
      jmlRiwayat: (pin.riwayat ?? []).length,
      jmlDokumen: (pin.berkasTerkirim ?? []).length,
      createdByNama: pin.createdByNama ?? '',
      createdAtIso: pin.createdAtIso ?? '',
      updatedAtIso: pin.updatedAtIso ?? '',
    };
  });

  const sampleKlien = isTemplate
    ? {
        no: 1,
        id: '(otomatis)',
        namaLokasi: 'CONTOH - PT Nusantara Mandiri',
        kategori: 'Prospek',
        industri: 'Manufaktur',
        divisiMinat: 'GMG Technology',
        statusPipeline: 'Presentasi Penawaran',
        estimasiNilaiJutaRp: 150,
        provinsi: 'Jawa Barat',
        provinsiId: '32',
        kotaKab: 'Kab. Bekasi',
        kotaKabId: '3216',
        kecamatan: 'Cikarang Barat',
        kecamatanId: '3216080',
        desaKelurahan: 'Telaga Asih',
        desaKelurahanId: '3216080005',
        detailJalan: 'Jl. Industri Utama Blok C No. 12',
        rt: '003',
        rw: '005',
        kodePos: '17530',
        kotaProvinsi: 'Kab. Bekasi, Jawa Barat',
        alamatSingkat: 'Jl. Industri Utama Blok C No. 12, Cikarang Barat',
        website: 'https://nusantaramandiri.co.id',
        teleponPerusahaan: '02189001122',
        whatsappPerusahaan: '081200001111',
        emailPerusahaan: 'info@nusantaramandiri.co.id',
        namaPic: 'Budi Santoso',
        jabatanPic: 'IT Manager',
        whatsappPic: '081399998888',
        emailPic: 'budi@nusantaramandiri.co.id',
        kontakPic: 'Budi Santoso (IT Manager)',
        latitude: -6.265,
        longitude: 107.115,
        catatanLapangan: 'Tertarik pengadaan IFP & HRIS Q1.',
        jmlRiwayat: 0,
        jmlDokumen: 0,
        createdByNama: 'Tim Sales GMG',
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      }
    : undefined;

  addStyledWorksheet(workbook, {
    name: KLIEN_SHEET_NAME,
    tabColor: 'FF2E6F95',
    columns: KLIEN_COLUMNS,
    rows: klienRows,
    sampleRow: sampleKlien,
    extraEditableRows: isTemplate ? 50 : 25,
  });

  // Sheet 2: Riwayat Klien
  const riwayatRows: Array<Record<string, string | number>> = [];
  for (const pin of pins) {
    for (const r of pin.riwayat ?? []) {
      riwayatRows.push({
        no: riwayatRows.length + 1,
        id: r.id,
        entityId: pin.id,
        entityNama: pin.namaLokasi,
        tanggal: r.tanggal || r.createdAtIso.slice(0, 10),
        kategori: r.kategori,
        judul: r.judul,
        detail: r.detail,
        respon: r.respon ?? '',
        olehNama: r.olehNama,
        createdAtIso: r.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: KLIEN_RIWAYAT_SHEET,
    tabColor: 'FF3B82A6',
    columns: KLIEN_RIWAYAT_COLUMNS,
    rows: riwayatRows,
    extraEditableRows: isTemplate ? 30 : 15,
    showGroupBanner: false,
  });

  // Sheet 3: Dokumen Terkirim Klien
  const docRows: Array<Record<string, string | number>> = [];
  for (const pin of pins) {
    for (const d of pin.berkasTerkirim ?? []) {
      docRows.push({
        no: docRows.length + 1,
        id: d.id,
        entityId: pin.id,
        entityNama: pin.namaLokasi,
        tanggalKirim: d.tanggalKirim,
        kategoriDokumen: d.kategoriDokumen,
        namaBerkas: d.namaBerkas,
        catatan: d.catatan,
        tautanEksternal: d.tautanEksternal ?? '',
        fileName: d.fileName ?? '',
        mimeType: d.mimeType ?? '',
        sizeBytes: d.sizeBytes ?? '',
        dikirimOlehNama: d.dikirimOlehNama,
        createdAtIso: d.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: KLIEN_DOKUMEN_SHEET,
    tabColor: 'FF4B6584',
    columns: SENT_DOC_COLUMNS,
    rows: docRows,
    extraEditableRows: isTemplate ? 20 : 10,
    showGroupBanner: false,
  });

  // Sheet 4 & 5: Layanan Pelanggan (6 lini solusi) & Riwayat Solusi Pelanggan
  const layananRows: Array<Record<string, string | number>> = [];
  const layananHistoryRows: Array<Record<string, string | number>> = [];
  for (const rawPel of pelangganRecords) {
    const pel = normalizePelangganRecord(rawPel);
    const activeKeys = PELANGGAN_PROJECT_KEYS.filter((key) => {
      const item = pel.projects[key];
      return (
        item.status !== 'belum' ||
        Boolean(item.detailProgress) ||
        Boolean(item.estimasiNilaiRp) ||
        Boolean(item.informasiPengguna) ||
        item.riwayat.length > 0
      );
    });
    const keysToExport: readonly PelangganProjectKey[] =
      activeKeys.length > 0 ? activeKeys : PELANGGAN_PROJECT_KEYS.slice(0, 1);

    for (const key of keysToExport) {
      const item = pel.projects[key];
      layananRows.push({
        no: layananRows.length + 1,
        pelangganId: pel.id,
        namaPelanggan: pel.namaPelanggan,
        industriPerusahaan: pel.industriPerusahaan,
        kontak: pel.kontak,
        namaPic: pel.namaPic,
        jabatanPic: pel.jabatanPic,
        kunciLayanan: key,
        namaLayanan: PELANGGAN_PROJECT_LABELS[key],
        status: getPelangganStatusLabel(item.status),
        estimasiNilaiRp: item.estimasiNilaiRp ?? '',
        detailProgress: item.detailProgress,
        kompetitorProduk: item.informasiPengguna?.namaProduk ?? '',
        kompetitorPenyedia: item.informasiPengguna?.provider ?? '',
        kompetitorLamaKontrak: item.informasiPengguna?.lamaKontrak ?? '',
        kompetitorHargaRp: item.informasiPengguna?.estHargaRp ?? '',
        catatanUmum: pel.catatanUmum,
        updatedByNama: item.updatedByNama ?? '',
        updatedAtIso: item.updatedAtIso,
        createdByNama: pel.createdByNama,
        createdAtIso: pel.createdAtIso,
      });

      for (const h of item.riwayat ?? []) {
        const kegLabel =
          PELANGGAN_KEGIATAN_OPTIONS.find((k) => k.value === h.kegiatan)?.label ??
          (h.kegiatan ?? '');
        layananHistoryRows.push({
          no: layananHistoryRows.length + 1,
          id: h.id,
          pelangganId: pel.id,
          namaPelanggan: pel.namaPelanggan,
          kunciLayanan: key,
          namaLayanan: PELANGGAN_PROJECT_LABELS[key],
          tanggalPenawaran: h.tanggalPenawaran || h.createdAtIso.slice(0, 10),
          kegiatan: kegLabel,
          status: getPelangganStatusLabel(h.status),
          previousStatus: h.previousStatus ? getPelangganStatusLabel(h.previousStatus) : '',
          detail: h.detail,
          respon: h.respon ?? '',
          estimasiNilaiRp: h.estimasiNilaiRp ?? '',
          previousEstimasiNilaiRp: h.previousEstimasiNilaiRp ?? '',
          olehNama: h.olehNama,
          createdAtIso: h.createdAtIso,
        });
      }
    }
  }

  addStyledWorksheet(workbook, {
    name: PELANGGAN_SHEET_NAME,
    tabColor: 'FF1E6B52',
    columns: PELANGGAN_LAYANAN_COLUMNS,
    rows: layananRows,
    extraEditableRows: isTemplate ? 20 : 10,
  });

  addStyledWorksheet(workbook, {
    name: PELANGGAN_RIWAYAT_SHEET,
    tabColor: 'FF2E8B6E',
    columns: PELANGGAN_RIWAYAT_COLUMNS,
    rows: layananHistoryRows,
    extraEditableRows: isTemplate ? 20 : 10,
    showGroupBanner: false,
  });
}

function appendMitraSheetsToWorkbook(
  workbook: import('exceljs').Workbook,
  principals: readonly PrincipalRecord[],
  options?: { isTemplate?: boolean },
): void {
  const isTemplate = options?.isTemplate ?? false;
  const mitraRows = principals.map((raw, idx) => {
    const rec = normalizePrincipalRecord(raw);
    const al = rec.alamatLengkap;
    const kontakInfo = resolvePrincipalKontakInfo(rec);
    const dominantSpec = resolvePrincipalSpesialisasi(rec.produk);
    const profitSummary = computePrincipalProfitSummary(rec.produk);
    return {
      no: idx + 1,
      id: rec.id,
      namaPrincipal: rec.namaPrincipal,
      kategoriUtama: rec.kategoriUtama,
      spesialisasiDominan: dominantSpec?.label ?? '',
      tierKemitraan: getPrincipalTierLabel(rec.tierKemitraan),
      statusKerjasama: getPrincipalStatusLabel(rec.statusKerjasama),
      provinsi: al?.provinsi ?? '',
      provinsiId: al?.provinsiId ?? '',
      kotaKab: al?.kotaKab ?? '',
      kotaKabId: al?.kotaKabId ?? '',
      kecamatan: al?.kecamatan ?? '',
      kecamatanId: al?.kecamatanId ?? '',
      desaKelurahan: al?.desaKelurahan ?? '',
      desaKelurahanId: al?.desaKelurahanId ?? '',
      detailJalan: al?.detailJalan ?? '',
      rt: al?.rt ? padRtRw(al.rt) : '',
      rw: al?.rw ? padRtRw(al.rw) : '',
      kodePos: al?.kodePos ? sanitizeDigits(al.kodePos, 5) : '',
      kotaNegara: rec.kotaNegara,
      website: kontakInfo.kontakPerusahaan.website,
      teleponPerusahaan: kontakInfo.kontakPerusahaan.telepon,
      whatsappPerusahaan: kontakInfo.kontakPerusahaan.whatsapp,
      emailPerusahaan: kontakInfo.kontakPerusahaan.email,
      namaPic: kontakInfo.pic.nama,
      jabatanPic: kontakInfo.pic.jabatan,
      whatsappPic: kontakInfo.pic.whatsapp,
      emailPic: kontakInfo.pic.email,
      kontak: rec.kontak,
      latitude: Number.isFinite(rec.latitude) ? rec.latitude! : '',
      longitude: Number.isFinite(rec.longitude) ? rec.longitude! : '',
      jmlProduk: rec.produk.length,
      avgMargin:
        profitSummary.rataRataMarginPersen !== null
          ? profitSummary.rataRataMarginPersen / 100
          : '',
      avgUntungRp: profitSummary.rataRataUntungRp ?? '',
      jmlRiwayat: rec.riwayat.length,
      jmlDokumen: (rec.berkasTerkirim ?? []).length,
      catatanUmum: rec.catatanUmum,
      createdByNama: rec.createdByNama,
      createdAtIso: rec.createdAtIso,
      updatedAtIso: rec.updatedAtIso,
    };
  });

  const sampleMitra = isTemplate
    ? {
        no: 1,
        id: '(otomatis)',
        namaPrincipal: 'CONTOH - PT Teknologi Mitra Utama',
        kategoriUtama: 'Server & Networking',
        spesialisasiDominan: 'IT Produk',
        tierKemitraan: 'Distributor Resmi',
        statusKerjasama: 'Aktif',
        provinsi: 'DKI Jakarta',
        provinsiId: '31',
        kotaKab: 'Kota Jakarta Pusat',
        kotaKabId: '3173',
        kecamatan: 'Gambir',
        kecamatanId: '3173010',
        desaKelurahan: 'Gambir',
        desaKelurahanId: '3173010001',
        detailJalan: 'Jl. Medan Merdeka Selatan No. 8',
        rt: '002',
        rw: '001',
        kodePos: '10110',
        kotaNegara: 'Jakarta Pusat, Indonesia',
        website: 'https://mitrautama.co.id',
        teleponPerusahaan: '02134567890',
        whatsappPerusahaan: '081211112222',
        emailPerusahaan: 'sales@mitrautama.co.id',
        namaPic: 'Siti Rahma',
        jabatanPic: 'Channel Manager',
        whatsappPic: '081344445555',
        emailPic: 'siti@mitrautama.co.id',
        kontak: '081344445555 / siti@mitrautama.co.id',
        latitude: -6.1754,
        longitude: 106.8272,
        jmlProduk: 0,
        avgMargin: '',
        avgUntungRp: '',
        jmlRiwayat: 0,
        jmlDokumen: 0,
        catatanUmum: 'Term TOP 14 hari.',
        createdByNama: 'Tim Procurement GMG',
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      }
    : undefined;

  addStyledWorksheet(workbook, {
    name: MITRA_SHEET_NAME,
    tabColor: 'FF7A5B14',
    columns: MITRA_COLUMNS,
    rows: mitraRows,
    sampleRow: sampleMitra,
    extraEditableRows: isTemplate ? 50 : 25,
  });

  // Sheet 2: Produk & Harga Mitra (dengan rumus Excel aktif Untung Rp & Margin %)
  const produkRows: Array<
    Record<string, string | number | { formula: string; result?: number }>
  > = [];
  let prodIdx = 0;
  for (const raw of principals) {
    const rec = normalizePrincipalRecord(raw);
    for (const p of rec.produk) {
      const excelRow = 3 + prodIdx; // baris 1=grup, baris 2=header, baris 3+=data
      const profit =
        p.hargaPrincipalRp > 0 && p.hargaJualRp > 0
          ? p.hargaJualRp - p.hargaPrincipalRp
          : undefined;
      const margin =
        p.hargaPrincipalRp > 0 && p.hargaJualRp > 0
          ? (p.hargaJualRp - p.hargaPrincipalRp) / p.hargaJualRp
          : undefined;
      produkRows.push({
        no: prodIdx + 1,
        id: p.id,
        mitraId: rec.id,
        namaMitra: rec.namaPrincipal,
        namaProduk: p.namaProduk,
        sku: p.sku,
        spesialisasi: getMitraSpesialisasiLabel(resolveProductSpesialisasi(p)),
        kategoriProduk: p.kategoriProduk,
        satuan: p.satuan,
        minimumOrder: p.minimumOrder ?? 1,
        hargaPrincipalRp: p.hargaPrincipalRp,
        hargaJualRp: p.hargaJualRp,
        untungRp: {
          formula: `IF(AND(K${excelRow}>0,L${excelRow}>0),L${excelRow}-K${excelRow},"")`,
          ...(profit !== undefined ? { result: profit } : {}),
        },
        marginPersen: {
          formula: `IF(AND(K${excelRow}>0,L${excelRow}>0),(L${excelRow}-K${excelRow})/L${excelRow},"")`,
          ...(margin !== undefined ? { result: Math.round(margin * 10000) / 10000 } : {}),
        },
        garansiSla: p.garansiSla,
        spesifikasi: p.spesifikasi,
        aktif: p.aktif !== false ? 'Aktif' : 'Nonaktif',
        updatedByNama: p.updatedByNama,
        updatedAtIso: p.updatedAtIso,
      });
      prodIdx += 1;
    }
  }

  addStyledWorksheet(workbook, {
    name: MITRA_PRODUK_SHEET,
    tabColor: 'FFB07D22',
    columns: MITRA_PRODUK_COLUMNS,
    rows: produkRows,
    extraEditableRows: isTemplate ? 40 : 20,
  });

  // Sheet 3: Riwayat Mitra
  const riwayatRows: Array<Record<string, string | number>> = [];
  for (const raw of principals) {
    const rec = normalizePrincipalRecord(raw);
    for (const r of rec.riwayat) {
      const katLabel =
        PRINCIPAL_HISTORY_KATEGORI_OPTIONS.find((o) => o.value === r.kategori)?.label ??
        r.kategori;
      riwayatRows.push({
        no: riwayatRows.length + 1,
        id: r.id,
        mitraId: rec.id,
        namaMitra: rec.namaPrincipal,
        tanggal: r.tanggal || r.createdAtIso.slice(0, 10),
        kategori: katLabel,
        judul: r.judul,
        detail: r.detail,
        respon: r.respon ?? '',
        produkId: r.produkId ?? '',
        produkNama: r.produkNama ?? '',
        hargaLamaRp: r.hargaLamaRp ?? '',
        hargaBaruRp: r.hargaBaruRp ?? '',
        statusLama: r.statusLama ? getPrincipalStatusLabel(r.statusLama) : '',
        statusBaru: r.statusBaru ? getPrincipalStatusLabel(r.statusBaru) : '',
        olehNama: r.olehNama,
        createdAtIso: r.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: MITRA_RIWAYAT_SHEET,
    tabColor: 'FF8C6239',
    columns: MITRA_RIWAYAT_COLUMNS,
    rows: riwayatRows,
    extraEditableRows: isTemplate ? 25 : 15,
    showGroupBanner: false,
  });

  // Sheet 4: Dokumen Terkirim Mitra
  const docRows: Array<Record<string, string | number>> = [];
  for (const raw of principals) {
    const rec = normalizePrincipalRecord(raw);
    for (const d of rec.berkasTerkirim ?? []) {
      docRows.push({
        no: docRows.length + 1,
        id: d.id,
        entityId: rec.id,
        entityNama: rec.namaPrincipal,
        tanggalKirim: d.tanggalKirim,
        kategoriDokumen: d.kategoriDokumen,
        namaBerkas: d.namaBerkas,
        catatan: d.catatan,
        tautanEksternal: d.tautanEksternal ?? '',
        fileName: d.fileName ?? '',
        mimeType: d.mimeType ?? '',
        sizeBytes: d.sizeBytes ?? '',
        dikirimOlehNama: d.dikirimOlehNama,
        createdAtIso: d.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: MITRA_DOKUMEN_SHEET,
    tabColor: 'FF6D5A3E',
    columns: SENT_DOC_COLUMNS,
    rows: docRows,
    extraEditableRows: isTemplate ? 20 : 10,
    showGroupBanner: false,
  });
}

// ============================================================================
// PUBLIC WORKBOOK BUILDERS (.xlsx)
// ============================================================================

export async function buildKlienWorkbookBuffer(
  pins: readonly UnifiedMapPin[],
  pelangganRecords: readonly PelangganRecord[] = [],
  options?: { isTemplate?: boolean },
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  appendKlienSheetsToWorkbook(workbook, pins, pelangganRecords, options);

  const lastRow = Math.max(3, 3 + pins.length + 50);
  addPanduanWorksheet(
    workbook,
    PANDUAN_SHEET_NAME,
    'PT Galaksi Mitra Gemilang (GMG) — Database Klien',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · Seluruh sheet terhubung otomatis saat diimpor ulang ke portal.`,
    [
      {
        title: 'RINGKASAN DATA OTOMATIS (RUMUS LIVE)',
        headers: ['Indikator', 'Jumlah'],
        rows: [
          ['Total Klien', { formula: `COUNTA('${KLIEN_SHEET_NAME}'!C3:C${lastRow})`, result: pins.length }],
          ['Kategori: Lead', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Lead")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'lead').length }],
          ['Kategori: Prospek', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Prospek")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'prospek').length }],
          ['Kategori: Qualified', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Qualified")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'qualified').length }],
          ['Kategori: Klien', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Klien")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'klien').length }],
          ['Kategori: Dormant', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Dormant")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'dormant').length }],
          ['Total Estimasi Nilai (Juta Rp)', { formula: `SUM('${KLIEN_SHEET_NAME}'!H3:H${lastRow})`, result: pins.reduce((s, p) => s + (p.estimasiNilaiJutaRp || 0), 0) }],
        ],
        colWidths: [34, 24, 52, 24],
      },
      {
        title: 'PANDUAN PENGISIAN MANUAL',
        headers: ['Bagian / Sheet', 'Kegunaan', 'Catatan Penting'],
        rows: [
          [KLIEN_SHEET_NAME, 'Data utama klien (identitas, alamat terpisah, kontak, PIC, koordinat, tanggal).', 'Nomor telepon, WA, RT, RW, dan Kode Pos berformat Teks (@) agar angka nol di depan tidak hilang.'],
          [KLIEN_RIWAYAT_SHEET, 'Seluruh riwayat aktivitas, meeting, follow-up, dan respon klien.', 'Hubungkan dengan ID Klien atau Nama Klien yang sama persis.'],
          [KLIEN_DOKUMEN_SHEET, 'Arsip dokumen terkirim (Penawaran, MOU, PO, Invoice, Katalog).', 'Tanggal kirim gunakan format YYYY-MM-DD (contoh: 2026-12-20).'],
          [PELANGGAN_SHEET_NAME, 'Matriks 6 lini solusi per perusahaan & info kompetitor.', 'Kunci Layanan: crm, hris, finance, it_produk, cetakan, printing_mesin.'],
          [PELANGGAN_RIWAYAT_SHEET, 'Log histori penawaran & transaksi per lini solusi pelanggan.', 'Setiap perubahan status & estimasi nilai tercatat lengkap dengan tanggal.'],
        ],
      },
    ],
  );

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export async function buildMitraWorkbookBuffer(
  principals: readonly PrincipalRecord[],
  options?: { isTemplate?: boolean },
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  appendMitraSheetsToWorkbook(workbook, principals, options);

  const lastRow = Math.max(3, 3 + principals.length + 50);
  const totalProduk = principals.reduce((s, r) => s + (r.produk?.length ?? 0), 0);
  const totalRiwayat = principals.reduce((s, r) => s + (r.riwayat?.length ?? 0), 0);

  addPanduanWorksheet(
    workbook,
    PANDUAN_SHEET_NAME,
    'PT Galaksi Mitra Gemilang (GMG) — Database Mitra & Produk',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · Seluruh sheet terhubung otomatis saat diimpor ulang ke portal.`,
    [
      {
        title: 'RINGKASAN DATA OTOMATIS (RUMUS LIVE)',
        headers: ['Indikator', 'Jumlah'],
        rows: [
          ['Total Mitra', { formula: `COUNTA('${MITRA_SHEET_NAME}'!C3:C${lastRow})`, result: principals.length }],
          ['Status: Lead', { formula: `COUNTIF('${MITRA_SHEET_NAME}'!G3:G${lastRow},"Lead")`, result: principals.filter((m) => normalizePrincipalStatus(m.statusKerjasama) === 'lead').length }],
          ['Status: Aktif', { formula: `COUNTIF('${MITRA_SHEET_NAME}'!G3:G${lastRow},"Aktif")`, result: principals.filter((m) => normalizePrincipalStatus(m.statusKerjasama) === 'aktif').length }],
          ['Status: Prioritas', { formula: `COUNTIF('${MITRA_SHEET_NAME}'!G3:G${lastRow},"Prioritas")`, result: principals.filter((m) => normalizePrincipalStatus(m.statusKerjasama) === 'prioritas').length }],
          ['Total Produk Terdaftar', totalProduk],
          ['Total Riwayat Aktivitas', totalRiwayat],
        ],
        colWidths: [34, 24, 52, 24],
      },
      {
        title: 'PANDUAN PENGISIAN MANUAL',
        headers: ['Bagian / Sheet', 'Kegunaan', 'Catatan Penting'],
        rows: [
          [MITRA_SHEET_NAME, 'Data utama mitra/principal beserta alamat, kontak, PIC, koordinat, tanggal.', 'Gunakan dropdown Tier Kemitraan & Status Kerjasama agar data seragam.'],
          [MITRA_PRODUK_SHEET, 'Daftar produk per mitra (1 baris = 1 produk).', 'Kolom Untung (Rp) dan Margin (%) memakai rumus Excel otomatis — cukup isi Harga Modal & Harga Jual.'],
          [MITRA_RIWAYAT_SHEET, 'Riwayat negosiasi, pembaruan harga, perubahan status, dan PO.', 'Harga lama/baru, status lama/baru, tanggal & respon tersimpan penuh.'],
          [MITRA_DOKUMEN_SHEET, 'Daftar dokumen terkirim (Penawaran, MOU, PO, Invoice, Katalog).', 'Hubungkan dengan ID Mitra atau Nama Mitra yang sama.'],
        ],
      },
    ],
  );

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export async function buildDatabaseCombinedWorkbookBuffer(
  pins: readonly UnifiedMapPin[],
  principals: readonly PrincipalRecord[],
  pelangganRecords: readonly PelangganRecord[] = [],
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  appendKlienSheetsToWorkbook(workbook, pins, pelangganRecords);
  appendMitraSheetsToWorkbook(workbook, principals);

  const lastKlienRow = Math.max(3, 3 + pins.length + 50);
  const lastMitraRow = Math.max(3, 3 + principals.length + 50);

  addPanduanWorksheet(
    workbook,
    PANDUAN_SHEET_NAME,
    'PT Galaksi Mitra Gemilang (GMG) — Cadangan Lengkap Excel',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · Mencakup Klien, Layanan Pelanggan, Mitra, Produk, Riwayat & Dokumen Terkirim.`,
    [
      {
        title: 'RINGKASAN EKSEKUTIF',
        headers: ['Entitas', 'Total'],
        rows: [
          ['Total Klien', { formula: `COUNTA('${KLIEN_SHEET_NAME}'!C3:C${lastKlienRow})`, result: pins.length }],
          ['Total Riwayat Klien', pins.reduce((s, p) => s + (p.riwayat?.length ?? 0), 0)],
          ['Total Dokumen Klien', pins.reduce((s, p) => s + (p.berkasTerkirim?.length ?? 0), 0)],
          ['Total Perusahaan Layanan Pelanggan', pelangganRecords.length],
          ['Total Mitra / Principal', { formula: `COUNTA('${MITRA_SHEET_NAME}'!C3:C${lastMitraRow})`, result: principals.length }],
          ['Total Produk Mitra', principals.reduce((s, m) => s + (m.produk?.length ?? 0), 0)],
          ['Total Riwayat Mitra', principals.reduce((s, m) => s + (m.riwayat?.length ?? 0), 0)],
          ['Total Dokumen Mitra', principals.reduce((s, m) => s + (m.berkasTerkirim?.length ?? 0), 0)],
        ],
        colWidths: [38, 22, 50, 22],
      },
      {
        title: 'STRUKTUR SHEET',
        headers: ['Nama Sheet', 'Isi Data', 'Tabel SQL Terkait'],
        rows: [
          [KLIEN_SHEET_NAME, 'Data utama klien, alamat, kontak, PIC, koordinat, tanggal', 'klien'],
          [KLIEN_RIWAYAT_SHEET, 'Riwayat interaksi & respon klien', 'riwayat_klien'],
          [KLIEN_DOKUMEN_SHEET, 'Dokumen terkirim ke klien', 'dokumen_terkirim_klien'],
          [PELANGGAN_SHEET_NAME, 'Matriks 6 lini solusi & info kompetitor', 'pelanggan_solusi, layanan_pelanggan'],
          [PELANGGAN_RIWAYAT_SHEET, 'Histori penawaran & transaksi per solusi', 'riwayat_layanan_pelanggan'],
          [MITRA_SHEET_NAME, 'Data utama mitra/principal', 'mitra'],
          [MITRA_PRODUK_SHEET, 'Katalog produk & harga modal/jual + rumus margin', 'produk_mitra'],
          [MITRA_RIWAYAT_SHEET, 'Riwayat harga, status, negosiasi & PO mitra', 'riwayat_mitra'],
          [MITRA_DOKUMEN_SHEET, 'Dokumen terkirim ke mitra', 'dokumen_terkirim_mitra'],
        ],
      },
    ],
  );

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export async function buildKlienTemplateWorkbookBuffer(): Promise<ArrayBuffer> {
  return buildKlienWorkbookBuffer([], [], { isTemplate: true });
}

export async function buildMitraTemplateWorkbookBuffer(): Promise<ArrayBuffer> {
  return buildMitraWorkbookBuffer([], { isTemplate: true });
}

// ============================================================================
// MULTI-SHEET PARSER (.xlsx) — PENUH FIDELITAS
// ============================================================================

function findWorksheet(
  workbook: import('exceljs').Workbook,
  candidates: readonly string[],
): import('exceljs').Worksheet | undefined {
  const lowered = candidates.map((c) => c.toLowerCase());
  return workbook.worksheets.find((ws) =>
    lowered.some((cand) => ws.name.toLowerCase().trim() === cand),
  );
}

function parseAlamatFromFlatRow(row: Record<string, string>): AlamatHirarki | undefined {
  const raw: Partial<AlamatHirarki> = {
    provinsiId: pick(row, ['idProvinsi', 'provinsiId']),
    provinsi: pick(row, ['provinsi', 'province']),
    kotaKabId: pick(row, ['idKotaKab', 'kotaKabId']),
    kotaKab: pick(row, ['kotaKab', 'kotaKabupaten', 'kabupaten', 'regency']),
    kecamatanId: pick(row, ['idKecamatan', 'kecamatanId']),
    kecamatan: pick(row, ['kecamatan', 'district']),
    desaKelurahanId: pick(row, ['idDesaKel', 'desaKelurahanId', 'idDesaKelurahan']),
    desaKelurahan: pick(row, ['desaKelurahan', 'desa', 'kelurahan', 'village']),
    detailJalan: pick(row, ['detailJalanBlokNo', 'detailJalan', 'detailAlamat', 'jalan']),
    rt: pick(row, ['rt']),
    rw: pick(row, ['rw']),
    kodePos: pick(row, ['kodePos', 'postalCode']),
  };
  return hasAnyAlamatHirarki(raw) ? normalizeAlamatHirarki(raw) : undefined;
}

function parseSentDocRow(row: Record<string, string>, nowIso: string): SentDocumentRecord | null {
  const namaBerkas = pick(row, ['namaBerkas', 'namaDokumen', 'berkas']);
  if (!namaBerkas) return null;
  const sizeBytes = parseOptionalInt(pick(row, ['ukuranByte', 'sizeBytes', 'ukuran']));
  return {
    id: pick(row, ['idDokumen', 'id']) || generateId('doc_imp'),
    namaBerkas,
    kategoriDokumen: labelToSentDocKategori(pick(row, ['kategoriDokumen', 'kategori'])),
    tanggalKirim: pick(row, ['tanggalKirim', 'tanggal']) || nowIso.slice(0, 10),
    catatan: pick(row, ['catatan']),
    ...(pick(row, ['tautanEksternal', 'url', 'link'])
      ? { tautanEksternal: pick(row, ['tautanEksternal', 'url', 'link']) }
      : {}),
    ...(pick(row, ['namaFileLampiran', 'fileName', 'lampiran'])
      ? { fileName: pick(row, ['namaFileLampiran', 'fileName', 'lampiran']) }
      : {}),
    ...(pick(row, ['tipeMime', 'mimeType'])
      ? { mimeType: pick(row, ['tipeMime', 'mimeType']) }
      : {}),
    ...(sizeBytes !== undefined ? { sizeBytes } : {}),
    dikirimOlehNama: pick(row, ['dikirimOleh', 'dikirimOlehNama', 'oleh']) || 'Tim Internal',
    createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso', 'dibuatPada']) || nowIso,
  };
}

export interface ParsedDatabaseXlsxResult {
  ok: true;
  pins: GeoMarketingPin[];
  principals: PrincipalRecord[];
  pelanggan: PelangganRecord[];
}

export async function parseDatabaseXlsxBuffer(
  fileName: string,
  buffer: ArrayBuffer,
  actorName: string,
  options?: { preferEntity?: 'klien' | 'mitra' },
): Promise<ParsedDatabaseXlsxResult | { ok: false; message: string }> {
  if (isLegacyBinaryXls(fileName, buffer)) {
    return { ok: false, message: LEGACY_XLS_ERROR_MESSAGE };
  }

  let workbook: import('exceljs').Workbook;
  try {
    const ExcelJS = await loadExcelJs();
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
  } catch {
    return {
      ok: false,
      message: 'Berkas Excel (.xlsx) tidak dapat dibaca atau rusak.',
    };
  }

  const nowIso = new Date().toISOString();
  const actor = actorName || 'Tim Internal';

  // Temukan sheet (atau gunakan sheet pertama sebagai fallback sesuai preferEntity)
  let klienWs = findWorksheet(workbook, [KLIEN_SHEET_NAME, 'Klien', 'Data Pelanggan']);
  const klienRiwayatWs = findWorksheet(workbook, [KLIEN_RIWAYAT_SHEET, 'Riwayat Aktivitas Klien']);
  const klienDokumenWs = findWorksheet(workbook, [KLIEN_DOKUMEN_SHEET, 'Dokumen Klien']);
  const pelangganWs = findWorksheet(workbook, [PELANGGAN_SHEET_NAME, 'Solusi Pelanggan']);
  const pelangganRiwayatWs = findWorksheet(workbook, [PELANGGAN_RIWAYAT_SHEET, 'Histori Solusi']);

  let mitraWs = findWorksheet(workbook, [MITRA_SHEET_NAME, 'Mitra', 'Principal', 'Data Principal']);
  const mitraProdukWs = findWorksheet(workbook, [MITRA_PRODUK_SHEET, 'Produk Mitra', 'Produk & Harga']);
  const mitraRiwayatWs = findWorksheet(workbook, [MITRA_RIWAYAT_SHEET, 'History Mitra']);
  const mitraDokumenWs = findWorksheet(workbook, [MITRA_DOKUMEN_SHEET, 'Dokumen Mitra']);

  if (!klienWs && !mitraWs && !pelangganWs && workbook.worksheets[0]) {
    if (options?.preferEntity === 'mitra') {
      mitraWs = workbook.worksheets[0];
    } else {
      klienWs = workbook.worksheets[0];
    }
  }

  // ---- Parse Klien ----
  const pins: GeoMarketingPin[] = [];
  const pinById = new Map<string, GeoMarketingPin>();
  const pinByName = new Map<string, GeoMarketingPin>();

  if (klienWs) {
    const rows = readWorksheetAsObjects(klienWs);
    for (const row of rows) {
      const namaLokasi = pick(row, ['namaKlien', 'namaLokasi', 'nama', 'perusahaan']);
      if (namaLokasi.length < 2) continue;

      const rawId = pick(row, ['idKlien', 'id']);
      const id =
        rawId && !/^\(otomatis\)$/i.test(rawId) ? rawId : generateId('geo_imp');
      const kategori = normalizeKlienKategori(
        pick(row, ['statusKategori', 'kategori', 'jenis', 'status']).toLowerCase(),
      );
      const alamatLengkap = parseAlamatFromFlatRow(row);
      const kotaProvinsi =
        pick(row, ['kotaProvinsiRingkas', 'kotaProvinsi', 'kota']) ||
        alamatLengkap?.kotaKab ||
        'Jakarta';
      const industri = pick(row, ['industriSektor', 'industri', 'sektor']) || 'Umum / Lainnya';
      const alamatSingkat =
        pick(row, ['alamatSingkat', 'alamat']) ||
        (alamatLengkap ? formatAlamatSingkat(alamatLengkap) : '');

      const kontakPerusahaan: KontakSaluran = {
        website: pick(row, ['website', 'web']),
        telepon: normalizeIndonesiaPhoneForStorage(pick(row, ['teleponPerusahaan', 'telepon', 'telpon'])),
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPerusahaan', 'whatsapp', 'wa'])),
        email: pick(row, ['emailPerusahaan', 'email']),
      };
      const hasKontakPerusahaan = Boolean(
        kontakPerusahaan.website ||
          kontakPerusahaan.telepon ||
          kontakPerusahaan.whatsapp ||
          kontakPerusahaan.email,
      );

      const pic: KlienPicInfo = {
        nama: pick(row, ['namaPic', 'picNama']),
        jabatan: pick(row, ['jabatanPic', 'picJabatan']),
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPic', 'picWhatsapp'])),
        email: pick(row, ['emailPic', 'picEmail']),
      };
      const hasPic = Boolean(pic.nama || pic.jabatan || pic.whatsapp || pic.email);

      const kontakPic =
        pick(row, ['ringkasanPic', 'kontakPic', 'pic']) ||
        (pic.nama ? (pic.jabatan ? `${pic.nama} (${pic.jabatan})` : pic.nama) : '');

      const rawLat = pick(row, ['latitude', 'lat']);
      const rawLng = pick(row, ['longitude', 'lng', 'lon']);
      let lat = rawLat ? Number(rawLat.replace(',', '.')) : Number.NaN;
      let lng = rawLng ? Number(rawLng.replace(',', '.')) : Number.NaN;
      if (!isValidLatitudeLongitude(lat, lng)) {
        const preset = resolveCityDefaultCoords(kotaProvinsi);
        lat = preset?.latitude ?? -6.2088;
        lng = preset?.longitude ?? 106.8456;
      }

      const estimasiRaw = parseOptionalInt(pick(row, ['estNilaiJutaRp', 'estimasiNilaiJutaRp', 'estimasi']));
      const pin: GeoMarketingPin = {
        id,
        namaLokasi,
        kategori,
        industri,
        kotaProvinsi,
        alamatSingkat,
        ...(alamatLengkap ? { alamatLengkap } : {}),
        kontakPic,
        ...(hasKontakPerusahaan ? { kontakPerusahaan } : {}),
        ...(hasPic ? { pic } : {}),
        divisiMinat: labelToDivisi(pick(row, ['divisiMinat', 'divisi'])),
        statusPipeline: labelToPipeline(pick(row, ['statusPipeline', 'pipeline']), kategori),
        estimasiNilaiJutaRp: estimasiRaw ?? 0,
        latitude: lat,
        longitude: lng,
        catatanLapangan: pick(row, ['catatanLapangan', 'catatan']),
        riwayat: [],
        berkasTerkirim: [],
        createdByNama: pick(row, ['dibuatOleh', 'createdByNama']) || actor,
        createdAtIso: pick(row, ['tanggalDibuatIso', 'createdAtIso', 'dibuatPada']) || nowIso,
        updatedAtIso: pick(row, ['terakhirDiperbaruiIso', 'updatedAtIso', 'diperbaruiPada']) || nowIso,
      };
      pins.push(pin);
      pinById.set(pin.id, pin);
      pinByName.set(pin.namaLokasi.toLowerCase(), pin);
    }
  }

  // Lampirkan Riwayat Klien
  if (klienRiwayatWs) {
    for (const row of readWorksheetAsObjects(klienRiwayatWs)) {
      const entityId = pick(row, ['idKlien', 'entityId', 'idEntitas']);
      const entityNama = pick(row, ['namaKlien', 'entityNama', 'namaEntitas']);
      const target =
        (entityId ? pinById.get(entityId) : undefined) ??
        (entityNama ? pinByName.get(entityNama.toLowerCase()) : undefined);
      if (!target) continue;
      const judul = pick(row, ['judul']);
      const detail = pick(row, ['detailAktivitas', 'detail']);
      if (!judul && !detail) continue;
      const entry: EntityHistoryNote = {
        id: pick(row, ['idRiwayat', 'id']) || generateId('rkl_imp'),
        judul: judul || 'Catatan Aktivitas',
        detail,
        kategori: pick(row, ['kategori']) || 'Catatan Aktivitas',
        ...(pick(row, ['tanggal']) ? { tanggal: pick(row, ['tanggal']) } : {}),
        ...(pick(row, ['responKlien', 'respon']) ? { respon: pick(row, ['responKlien', 'respon']) } : {}),
        olehNama: pick(row, ['oleh', 'olehNama']) || actor,
        createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
      };
      target.riwayat = [...(target.riwayat ?? []), entry];
    }
  }

  // Lampirkan Dokumen Terkirim Klien
  if (klienDokumenWs) {
    for (const row of readWorksheetAsObjects(klienDokumenWs)) {
      const entityId = pick(row, ['idEntitas', 'idKlien', 'entityId']);
      const entityNama = pick(row, ['namaEntitas', 'namaKlien', 'entityNama']);
      const target =
        (entityId ? pinById.get(entityId) : undefined) ??
        (entityNama ? pinByName.get(entityNama.toLowerCase()) : undefined);
      if (!target) continue;
      const doc = parseSentDocRow(row, nowIso);
      if (doc) {
        target.berkasTerkirim = [...(target.berkasTerkirim ?? []), doc];
      }
    }
  }

  // Hapus array kosong agar bersih sesuai konvensi opsional
  for (const pin of pins) {
    if (pin.riwayat && pin.riwayat.length === 0) delete pin.riwayat;
    if (pin.berkasTerkirim && pin.berkasTerkirim.length === 0) delete pin.berkasTerkirim;
  }

  // ---- Parse Layanan Pelanggan ----
  const pelangganMap = new Map<string, PelangganRecord>();
  const pelangganByName = new Map<string, PelangganRecord>();

  if (pelangganWs) {
    for (const row of readWorksheetAsObjects(pelangganWs)) {
      const namaPelanggan = pick(row, ['namaPelanggan', 'namaKlien', 'nama']);
      if (namaPelanggan.length < 2) continue;
      const pelId = pick(row, ['idPelanggan', 'id']) || `pel_imp_${namaPelanggan.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      let rec =
        pelangganMap.get(pelId) ?? pelangganByName.get(namaPelanggan.toLowerCase());
      if (!rec) {
        rec = {
          id: pelId,
          namaPelanggan,
          industriPerusahaan: pick(row, ['industriPerusahaan', 'industri']) || 'Umum',
          kontak: pick(row, ['kontak']),
          namaPic: pick(row, ['namaPic']),
          jabatanPic: pick(row, ['jabatanPic']),
          catatanUmum: pick(row, ['catatanUmum']),
          projects: createEmptyPelangganProjects(nowIso),
          createdByNama: pick(row, ['dibuatOleh', 'createdByNama']) || actor,
          createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
          updatedAtIso: pick(row, ['diperbaruiPadaIso', 'updatedAtIso']) || nowIso,
        };
        pelangganMap.set(rec.id, rec);
        pelangganByName.set(rec.namaPelanggan.toLowerCase(), rec);
      }

      const key =
        labelToPelangganProjectKey(pick(row, ['kunciLayanan'])) ??
        labelToPelangganProjectKey(pick(row, ['namaLayanan', 'liniSolusi']));
      if (!key) continue;

      const estNilai = parseOptionalInt(pick(row, ['estimasiNilaiRp']));
      const compProduk = pick(row, ['kompetitorProduk']);
      const compPenyedia = pick(row, ['kompetitorPenyedia']);
      const compLama = pick(row, ['lamaKontrak', 'kompetitorLamaKontrak']);
      const compHarga = parseOptionalInt(pick(row, ['estHargaKompetitorRp', 'kompetitorHargaRp']));
      const hasComp = Boolean(compProduk || compPenyedia || compLama || compHarga !== undefined);

      rec.projects[key] = {
        key,
        status: labelToPelangganStatus(pick(row, ['status'])),
        detailProgress: pick(row, ['detailProgres', 'detailProgress']),
        ...(estNilai !== undefined ? { estimasiNilaiRp: estNilai } : {}),
        ...(hasComp
          ? {
              informasiPengguna: {
                namaProduk: compProduk,
                provider: compPenyedia,
                lamaKontrak: compLama,
                ...(compHarga !== undefined ? { estHargaRp: compHarga } : {}),
              },
            }
          : {}),
        updatedAtIso: pick(row, ['diperbaruiPadaIso', 'updatedAtIso']) || nowIso,
        updatedByNama: pick(row, ['diperbaruiOleh', 'updatedByNama']) || null,
        riwayat: [],
      };
    }
  }

  if (pelangganRiwayatWs) {
    for (const row of readWorksheetAsObjects(pelangganRiwayatWs)) {
      const pelId = pick(row, ['idPelanggan', 'pelangganId']);
      const namaPel = pick(row, ['namaPelanggan', 'namaKlien']);
      const rec =
        (pelId ? pelangganMap.get(pelId) : undefined) ??
        (namaPel ? pelangganByName.get(namaPel.toLowerCase()) : undefined);
      if (!rec) continue;
      const key =
        labelToPelangganProjectKey(pick(row, ['kunciLayanan'])) ??
        labelToPelangganProjectKey(pick(row, ['namaLayanan', 'liniSolusi']));
      if (!key) continue;
      const detail = pick(row, ['detail']);
      if (!detail) continue;

      const estNilai = parseOptionalInt(pick(row, ['estimasiNilaiRp']));
      const prevEstNilai = parseOptionalInt(pick(row, ['estNilaiSebelumnyaRp', 'previousEstimasiNilaiRp']));
      const prevStatusRaw = pick(row, ['statusSebelumnya', 'previousStatus']);
      const log: PelangganProjectProgressLog = {
        id: pick(row, ['idLog', 'id']) || generateId('plog_imp'),
        ...(labelToPelangganKegiatan(pick(row, ['kegiatan']))
          ? { kegiatan: labelToPelangganKegiatan(pick(row, ['kegiatan'])) }
          : {}),
        status: labelToPelangganStatus(pick(row, ['status'])),
        ...(prevStatusRaw ? { previousStatus: labelToPelangganStatus(prevStatusRaw) } : {}),
        detail,
        ...(pick(row, ['tanggalPenawaran', 'tanggal'])
          ? { tanggalPenawaran: pick(row, ['tanggalPenawaran', 'tanggal']) }
          : {}),
        ...(pick(row, ['respon']) ? { respon: pick(row, ['respon']) } : {}),
        ...(estNilai !== undefined ? { estimasiNilaiRp: estNilai } : {}),
        ...(prevEstNilai !== undefined ? { previousEstimasiNilaiRp: prevEstNilai } : {}),
        olehNama: pick(row, ['oleh', 'olehNama']) || actor,
        createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
      };
      rec.projects[key].riwayat.push(log);
    }
  }

  // ---- Parse Mitra / Principal ----
  const principals: PrincipalRecord[] = [];
  const mitraById = new Map<string, PrincipalRecord>();
  const mitraByName = new Map<string, PrincipalRecord>();

  if (mitraWs) {
    for (const row of readWorksheetAsObjects(mitraWs)) {
      const namaPrincipal = pick(row, ['namaMitra', 'namaPrincipal', 'nama', 'perusahaan']);
      if (namaPrincipal.length < 2) continue;
      const rawId = pick(row, ['idMitra', 'id']);
      const id =
        rawId && !/^\(otomatis\)$/i.test(rawId) ? rawId : generateId('prc_imp');
      const alamatLengkap = parseAlamatFromFlatRow(row);
      const kotaNegara =
        pick(row, ['kotaNegaraRingkas', 'kotaNegara', 'kota']) ||
        alamatLengkap?.kotaKab ||
        'Jakarta';

      const kontakPerusahaan: KontakSaluran = {
        website: pick(row, ['website', 'web', 'url']),
        telepon: normalizeIndonesiaPhoneForStorage(pick(row, ['teleponPerusahaan', 'telepon', 'telpon'])),
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPerusahaan', 'whatsapp', 'wa'])),
        email: pick(row, ['emailPerusahaan', 'email']),
      };
      const pic: KlienPicInfo = {
        nama: pick(row, ['namaPic', 'pic']) || 'Tim Kemitraan',
        jabatan: pick(row, ['jabatanPic', 'jabatan']) || 'Account Manager',
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPic', 'picWhatsapp'])),
        email: pick(row, ['emailPic', 'picEmail']),
      };
      const legacyKontak =
        pick(row, ['ringkasanKontak', 'kontak']) ||
        [pic.whatsapp || kontakPerusahaan.whatsapp || kontakPerusahaan.telepon, pic.email || kontakPerusahaan.email]
          .filter(Boolean)
          .join(' / ') ||
        'Belum diisi';

      const rawLat = pick(row, ['latitude', 'lat']);
      const rawLng = pick(row, ['longitude', 'lng', 'lon']);
      const lat = rawLat ? Number(rawLat.replace(',', '.')) : Number.NaN;
      const lng = rawLng ? Number(rawLng.replace(',', '.')) : Number.NaN;
      const hasCoords = isValidLatitudeLongitude(lat, lng);

      const rec: PrincipalRecord = {
        id,
        namaPrincipal,
        kategoriUtama:
          pick(row, ['industriFokusLini', 'kategoriUtama', 'industri', 'kategori']) ||
          'Produk & Layanan Umum',
        tierKemitraan: labelToTier(pick(row, ['tierKemitraan', 'tier'])),
        statusKerjasama: normalizePrincipalStatus(pick(row, ['statusKerjasama', 'status'])),
        kotaNegara,
        ...(alamatLengkap ? { alamatLengkap } : {}),
        ...(hasCoords ? { latitude: lat, longitude: lng } : {}),
        website: kontakPerusahaan.website ?? '',
        namaPic: pic.nama ?? 'Tim Kemitraan',
        jabatanPic: pic.jabatan ?? 'Account Manager',
        kontak: legacyKontak,
        ...(kontakPerusahaan.website || kontakPerusahaan.telepon || kontakPerusahaan.whatsapp || kontakPerusahaan.email
          ? { kontakPerusahaan }
          : {}),
        ...(pic.nama || pic.jabatan || pic.whatsapp || pic.email ? { pic } : {}),
        catatanUmum: pick(row, ['catatanUmum', 'catatan']),
        produk: [],
        riwayat: [],
        berkasTerkirim: [],
        createdByNama: pick(row, ['dibuatOleh', 'createdByNama']) || actor,
        createdAtIso: pick(row, ['tanggalDibuatIso', 'createdAtIso', 'dibuatPada']) || nowIso,
        updatedAtIso: pick(row, ['terakhirDiperbaruiIso', 'updatedAtIso', 'diperbaruiPada']) || nowIso,
      };
      principals.push(rec);
      mitraById.set(rec.id, rec);
      mitraByName.set(rec.namaPrincipal.toLowerCase(), rec);
    }
  }

  // Lampirkan Produk & Harga Mitra
  if (mitraProdukWs) {
    for (const row of readWorksheetAsObjects(mitraProdukWs)) {
      const mitraId = pick(row, ['idMitra', 'mitraId']);
      const namaMitra = pick(row, ['namaMitra', 'namaPrincipal']);
      const target =
        (mitraId ? mitraById.get(mitraId) : undefined) ??
        (namaMitra ? mitraByName.get(namaMitra.toLowerCase()) : undefined);
      if (!target) continue;
      const namaProduk = pick(row, ['namaProduk', 'produk']);
      if (!namaProduk) continue;

      const hargaModal = parseOptionalInt(pick(row, ['hargaModalRp', 'hargaPrincipalRp', 'hargaMitraRp'])) ?? 0;
      const hargaJual = parseOptionalInt(pick(row, ['hargaJualRp'])) ?? 0;
      const minOrder = parseOptionalInt(pick(row, ['minOrder', 'minimumOrder']));
      const rawAktif = pick(row, ['statusAktif', 'aktif']).toLowerCase();
      const aktif = rawAktif === 'nonaktif' || rawAktif === 'false' || rawAktif === '0' ? false : true;
      const rawSpec = normalizeMitraSpesialisasi(pick(row, ['spesialisasi']));
      const prod: PrincipalProductItem = {
        id: pick(row, ['idProduk', 'id']) || generateId('prd_imp'),
        namaProduk,
        sku: pick(row, ['kodeSku', 'sku']) || `SKU-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        spesialisasi: (rawSpec ?? resolveProductSpesialisasi({
          spesialisasi: undefined,
          kategoriProduk: pick(row, ['kategoriProduk']),
          namaProduk,
        })) as MitraSpesialisasi,
        kategoriProduk: pick(row, ['kategoriProduk']) || 'Umum',
        satuan: pick(row, ['satuan']) || 'Unit',
        ...(minOrder !== undefined && minOrder > 0 ? { minimumOrder: minOrder } : {}),
        hargaPrincipalRp: hargaModal,
        hargaJualRp: hargaJual,
        garansiSla: pick(row, ['garansiSla', 'garansi']),
        spesifikasi: pick(row, ['spesifikasi']),
        aktif,
        updatedByNama: pick(row, ['diperbaruiOleh', 'updatedByNama']) || actor,
        updatedAtIso: pick(row, ['diperbaruiPadaIso', 'updatedAtIso']) || nowIso,
      };
      target.produk.push(prod);
    }
  }

  // Lampirkan Riwayat Mitra
  if (mitraRiwayatWs) {
    for (const row of readWorksheetAsObjects(mitraRiwayatWs)) {
      const mitraId = pick(row, ['idMitra', 'mitraId']);
      const namaMitra = pick(row, ['namaMitra', 'namaPrincipal']);
      const target =
        (mitraId ? mitraById.get(mitraId) : undefined) ??
        (namaMitra ? mitraByName.get(namaMitra.toLowerCase()) : undefined);
      if (!target) continue;
      const judul = pick(row, ['judul']);
      const detail = pick(row, ['detail']);
      if (!judul && !detail) continue;

      const hargaLama = parseOptionalInt(pick(row, ['hargaLamaRp']));
      const hargaBaru = parseOptionalInt(pick(row, ['hargaBaruRp']));
      const statusLamaRaw = pick(row, ['statusLama']);
      const statusBaruRaw = pick(row, ['statusBaru']);
      const entry: PrincipalHistoryEntry = {
        id: pick(row, ['idRiwayat', 'id']) || generateId('prchis_imp'),
        kategori: labelToPrincipalHistoryKategori(pick(row, ['kategori'])),
        ...(pick(row, ['tanggal']) ? { tanggal: pick(row, ['tanggal']) } : {}),
        judul: judul || 'Aktivitas Mitra',
        detail,
        ...(pick(row, ['respon']) ? { respon: pick(row, ['respon']) } : {}),
        ...(pick(row, ['idProduk', 'produkId']) ? { produkId: pick(row, ['idProduk', 'produkId']) } : {}),
        ...(pick(row, ['namaProduk', 'produkNama']) ? { produkNama: pick(row, ['namaProduk', 'produkNama']) } : {}),
        ...(hargaLama !== undefined ? { hargaLamaRp: hargaLama } : {}),
        ...(hargaBaru !== undefined ? { hargaBaruRp: hargaBaru } : {}),
        ...(statusLamaRaw ? { statusLama: normalizePrincipalStatus(statusLamaRaw) } : {}),
        ...(statusBaruRaw ? { statusBaru: normalizePrincipalStatus(statusBaruRaw) } : {}),
        olehNama: pick(row, ['oleh', 'olehNama']) || actor,
        createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
      };
      target.riwayat.push(entry);
    }
  }

  // Lampirkan Dokumen Terkirim Mitra
  if (mitraDokumenWs) {
    for (const row of readWorksheetAsObjects(mitraDokumenWs)) {
      const mitraId = pick(row, ['idEntitas', 'idMitra', 'mitraId']);
      const namaMitra = pick(row, ['namaEntitas', 'namaMitra', 'namaPrincipal']);
      const target =
        (mitraId ? mitraById.get(mitraId) : undefined) ??
        (namaMitra ? mitraByName.get(namaMitra.toLowerCase()) : undefined);
      if (!target) continue;
      const doc = parseSentDocRow(row, nowIso);
      if (doc) {
        target.berkasTerkirim = [...(target.berkasTerkirim ?? []), doc];
      }
    }
  }

  const normalizedPrincipals = principals.map((rec) => {
    const cleaned: PrincipalRecord = {
      ...rec,
      ...(rec.berkasTerkirim && rec.berkasTerkirim.length === 0
        ? {}
        : { berkasTerkirim: rec.berkasTerkirim }),
    };
    if (cleaned.berkasTerkirim && cleaned.berkasTerkirim.length === 0) {
      delete cleaned.berkasTerkirim;
    }
    return normalizePrincipalRecord(cleaned);
  });

  const pelanggan = Array.from(pelangganMap.values()).map(normalizePelangganRecord);

  if (pins.length === 0 && normalizedPrincipals.length === 0 && pelanggan.length === 0) {
    return {
      ok: false,
      message:
        'Tidak ada data Klien, Mitra, atau Pelanggan valid yang ditemukan pada berkas Excel tersebut.',
    };
  }

  return { ok: true, pins, principals: normalizedPrincipals, pelanggan };
}
