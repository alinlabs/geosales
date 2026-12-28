import type { ExcelColumnSpec } from '@/lib/utilitas/spreadsheet-io';
import { GMG_EXCEL_THEME } from '@/lib/utilitas/spreadsheet-excel';
import {
  MITRA_SPESIALISASI_OPTIONS,
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
} from '@/services/principal-logic';
import {
  PELANGGAN_HISTORY_KEGIATAN_OPTIONS as PELANGGAN_KEGIATAN_OPTIONS,
  PELANGGAN_PROJECT_COLUMNS,
  PELANGGAN_STATUS_OPTIONS,
} from '@/services/pelanggan-logic';
import type {
  BlueprintDivisiId,
  CrmRecord,
  GeoMarketingPin,
  PelangganHistoryKegiatan,
  PelangganProjectKey,
  PelangganProjectStatus,
  PrincipalHistoryKategori,
  PrincipalTier,
  SentDocumentKategori,
} from '@/types/blueprint';
import {
  KLIEN_KATEGORI_LIST,
  normalizeKlienKategori,
} from './klien-kategori';

export const PELANGGAN_PROJECT_KEYS: readonly PelangganProjectKey[] =
  PELANGGAN_PROJECT_COLUMNS.map((c) => c.key);

export const PELANGGAN_PROJECT_LABELS: Record<PelangganProjectKey, string> =
  PELANGGAN_PROJECT_COLUMNS.reduce(
    (acc, col) => {
      acc[col.key] = col.label;
      return acc;
    },
    {} as Record<PelangganProjectKey, string>,
  );

export const SENT_DOC_KATEGORI_LIST: readonly SentDocumentKategori[] = [
  'Penawaran',
  'MOU / Kontrak',
  'Purchase Order',
  'Invoice / Tagihan',
  'Katalog / Brosur',
  'Lainnya',
] as const;

export const DIVISI_OPTIONS = ['GMG Technology', 'RuangKarya by GMG'] as const;
export const PIPELINE_OPTIONS = [
  'Prospek Baru',
  'Presentasi Penawaran',
  'Negosiasi',
  'Aktif Kerjasama',
  'Mitra Siap',
] as const;
export const AKTIF_OPTIONS = ['Aktif', 'Nonaktif'] as const;

export const KLIEN_SHEET_NAME = 'Data Klien';
export const KLIEN_RIWAYAT_SHEET = 'Riwayat Klien';
export const KLIEN_DOKUMEN_SHEET = 'Dokumen Terkirim Klien';
export const PELANGGAN_SHEET_NAME = 'Layanan Pelanggan';
export const PELANGGAN_RIWAYAT_SHEET = 'Riwayat Solusi Pelanggan';

export const MITRA_SHEET_NAME = 'Data Mitra';
export const MITRA_PRODUK_SHEET = 'Produk & Harga Mitra';
export const MITRA_RIWAYAT_SHEET = 'Riwayat Mitra';
export const MITRA_DOKUMEN_SHEET = 'Dokumen Terkirim Mitra';

export const PANDUAN_SHEET_NAME = 'Panduan & Ringkasan';

export function divisiToLabel(div?: BlueprintDivisiId): string {
  return div === 'ruangkarya' ? 'RuangKarya by GMG' : 'GMG Technology';
}

export function labelToDivisi(raw: string): BlueprintDivisiId {
  const s = raw.toLowerCase();
  if (s.includes('ruang') || s.includes('interior') || s.includes('print')) {
    return 'ruangkarya';
  }
  return 'gmg_technology';
}

export function pipelineToLabel(status?: CrmRecord['statusPipeline']): string {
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

export function labelToPipeline(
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

export function labelToTier(raw: string): PrincipalTier {
  const s = raw.toLowerCase();
  if (s.includes('oem') || s.includes('pabrik')) return 'oem_factory';
  if (s.includes('distributor')) return 'distributor_resmi';
  if (s.includes('authorized') || s.includes('resmi')) return 'authorized_partner';
  return 'supplier_langsung';
}

export function labelToPrincipalHistoryKategori(raw: string): PrincipalHistoryKategori {
  const s = raw.toLowerCase().replace(/_/g, ' ');
  if (s.includes('daftar') || s === 'pendaftaran') return 'pendaftaran';
  if (s.includes('status') || s.includes('kemitraan')) return 'status_kemitraan';
  if (s.includes('harga') || s.includes('pembaruan')) return 'pembaruan_harga';
  if (s.includes('produk')) return 'produk_baru';
  if (s.includes('po') || s.includes('pembelian') || s.includes('pengadaan')) return 'pembelian_po';
  return 'negosiasi';
}

export function labelToSentDocKategori(raw: string): SentDocumentKategori {
  const s = raw.toLowerCase();
  if (s.includes('penawaran') || s.includes('quot')) return 'Penawaran';
  if (s.includes('mou') || s.includes('kontrak')) return 'MOU / Kontrak';
  if (s.includes('purchase') || s === 'po') return 'Purchase Order';
  if (s.includes('invoice') || s.includes('tagihan')) return 'Invoice / Tagihan';
  if (s.includes('katalog') || s.includes('brosur')) return 'Katalog / Brosur';
  return 'Lainnya';
}

export function labelToPelangganProjectKey(raw: string): PelangganProjectKey | null {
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

export function labelToPelangganStatus(raw: string): PelangganProjectStatus {
  const s = raw.toLowerCase().trim();
  if (!s || s === 'belum' || s.includes('belum')) return 'belum';
  if (s === 'ditolak' || s.includes('tolak')) return 'ditolak';
  if (s === 'disetujui' || s.includes('setuju') || s.includes('deal')) return 'disetujui';
  if (s === 'proses' || s.includes('proses') || s.includes('jalan')) return 'proses';
  if (s === 'ditawarkan' || s.includes('tawar')) return 'ditawarkan';
  return 'belum';
}

export function getPelangganStatusLabel(status: PelangganProjectStatus): string {
  return (
    PELANGGAN_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? 'Belum Ditawarkan'
  );
}

export function labelToPelangganKegiatan(raw: string): PelangganHistoryKegiatan | undefined {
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

export function parseOptionalInt(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^\d-]/g, '');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : undefined;
}

export function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function pick(row: Record<string, string>, aliases: readonly string[]): string {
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

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ============================================================================
// DEFINISI KOLOM EXCEL (TERPISAH RAPI & DIKELOMPOKKAN)
// ============================================================================

export const KLIEN_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const KLIEN_RIWAYAT_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const SENT_DOC_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const PELANGGAN_LAYANAN_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const PELANGGAN_RIWAYAT_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const MITRA_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const MITRA_PRODUK_COLUMNS: readonly ExcelColumnSpec[] = [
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

export const MITRA_RIWAYAT_COLUMNS: readonly ExcelColumnSpec[] = [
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

