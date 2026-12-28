import { BLUEPRINT_COMPANY_PROFILE } from '@/data/blueprint-catalog';
import type { BlueprintDivisiId } from '@/types/blueprint';

export type DocumentFontFamily = 'helvetica' | 'times' | 'courier';

export interface DocumentDivisionKopSettings {
  kopSubDivisi: string;
  kopTagline: string;
  kopKontak: string;
}

export interface DocumentGlobalSettings {
  nomorOrgPrefix: string;
  nomorPattern: string;
  nomorPadDigits: number;
  autoNomorDefault: boolean;

  kopEntitas: string;
  kopBgHex: string;
  kopByDivisi: Record<BlueprintDivisiId, DocumentDivisionKopSettings>;

  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;

  fontFamily: DocumentFontFamily;
  baseFontSizePt: number;
  titleFontSizePt: number;
  lineHeightMultiplier: number;

  defaultDivisi: BlueprintDivisiId;
  defaultTempat: string;
  defaultPenandatanganNama: string;
  defaultPenandatanganJabatan: string;
  defaultPpnPersen: number;
  catatanLegal: string;
}

export const DOCUMENT_SETTINGS_STORAGE_KEY = 'gmg_dokumen_global_settings_v1';

export const DEFAULT_KOP_BG_HEX = '#2f343c';

export const KOP_BG_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
  swatchClass: string;
}> = [
  { id: 'charcoal', label: 'Abu Arang', hex: '#2f343c', swatchClass: 'bg-[#2f343c]' },
  { id: 'slate', label: 'Abu Slate', hex: '#334155', swatchClass: 'bg-[#334155]' },
  { id: 'graphite', label: 'Abu Grafit', hex: '#3b3f46', swatchClass: 'bg-[#3b3f46]' },
  { id: 'zinc', label: 'Abu Baja', hex: '#474e59', swatchClass: 'bg-[#474e59]' },
];

export const NOMOR_PATTERN_PRESETS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  {
    value: '{ORG}/{KODE}/{ROMAWI}/{TAHUN}/{URUT}',
    label: 'Standar GMG — GMG/PROP/XII/2026/001',
  },
  {
    value: '{URUT}/{ORG}-{KODE}/{ROMAWI}/{TAHUN}',
    label: 'Nomor di Depan — 001/GMG-PROP/XII/2026',
  },
  {
    value: '{URUT}/{KODE}/{BULAN}/{TAHUN}',
    label: 'Bulan Angka — 001/PROP/12/2026',
  },
  {
    value: '{ORG}-{KODE}-{TAHUN}{BULAN}-{URUT}',
    label: 'Format Ringkas — GMG-PROP-202612-001',
  },
];

export const MARGIN_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}> = [
  { id: 'sempit', label: 'Sempit (12 mm)', left: 12, right: 12, top: 10, bottom: 15 },
  { id: 'standar', label: 'Standar (18 mm)', left: 18, right: 18, top: 14, bottom: 18 },
  { id: 'lebar', label: 'Lebar (24 mm)', left: 24, right: 24, top: 18, bottom: 22 },
];

export const FONT_FAMILY_OPTIONS: ReadonlyArray<{
  value: DocumentFontFamily;
  label: string;
  cssStack: string;
}> = [
  {
    value: 'helvetica',
    label: 'Helvetica (Sans-Serif Modern)',
    cssStack: 'Arial, Helvetica, sans-serif',
  },
  {
    value: 'times',
    label: 'Times New Roman (Serif Resmi)',
    cssStack: '"Times New Roman", Times, Georgia, serif',
  },
  {
    value: 'courier',
    label: 'Courier (Monospace Teknis)',
    cssStack: '"Courier New", Courier, monospace',
  },
];

export function createDefaultDocumentSettings(): DocumentGlobalSettings {
  const defaultKontak = BLUEPRINT_COMPANY_PROFILE.rencanaKanalEmail.join(' · ');
  return {
    nomorOrgPrefix: 'GMG',
    nomorPattern: '{ORG}/{KODE}/{ROMAWI}/{TAHUN}/{URUT}',
    nomorPadDigits: 3,
    autoNomorDefault: true,

    kopEntitas: `${BLUEPRINT_COMPANY_PROFILE.namaResmi} (${BLUEPRINT_COMPANY_PROFILE.namaSingkat})`,
    kopBgHex: DEFAULT_KOP_BG_HEX,
    kopByDivisi: {
      gmg_technology: {
        kopSubDivisi: 'GMG Technology — IT System Integrator & Solusi Perangkat Lunak',
        kopTagline:
          'DMS · SMS Hybrid · HRIS · PC All In One & IFP (TKDN/OEM) · Printing & Toner',
        kopKontak: defaultKontak,
      },
      ruangkarya: {
        kopSubDivisi: 'RuangKarya by GMG — Workspace, Interior, Signage & Print',
        kopTagline:
          'Desain Interior · Pembuatan Workspace · Signage Custom · Layanan Cetakan',
        kopKontak: defaultKontak,
      },
    },

    marginLeftMm: 18,
    marginRightMm: 18,
    marginTopMm: 14,
    marginBottomMm: 18,

    fontFamily: 'helvetica',
    baseFontSizePt: 8.6,
    titleFontSizePt: 12,
    lineHeightMultiplier: 1.0,

    defaultDivisi: 'gmg_technology',
    defaultTempat: 'Jakarta',
    defaultPenandatanganNama: BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama,
    defaultPenandatanganJabatan: BLUEPRINT_COMPANY_PROFILE.jabatanPicUtama,
    defaultPpnPersen: 11,
    catatanLegal:
      'Dokumen diterbitkan oleh PT Galaksi Mitra Gemilang (status PKP & NIB OSS RBA). Detail NPWP dan nomor rekening korporat resmi dicantumkan sesuai verifikasi legal final.',
  };
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function normalizeKopBgHex(raw?: string): string {
  const trimmed = (raw ?? '').trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(trimmed)) return DEFAULT_KOP_BG_HEX;
  // Hindari hitam pekat #000000 agar kop tetap tampil abu gelap elegan
  if (trimmed === '#000000' || trimmed === '#010101' || trimmed === '#020202') {
    return DEFAULT_KOP_BG_HEX;
  }
  return trimmed;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const safe = normalizeKopBgHex(hex);
  const r = Number.parseInt(safe.slice(1, 3), 16);
  const g = Number.parseInt(safe.slice(3, 5), 16);
  const b = Number.parseInt(safe.slice(5, 7), 16);
  return [r, g, b];
}

export function getFontCssStack(fontFamily?: DocumentFontFamily): string {
  return (
    FONT_FAMILY_OPTIONS.find((item) => item.value === fontFamily)?.cssStack ??
    FONT_FAMILY_OPTIONS[0]!.cssStack
  );
}

export function normalizeDocumentSettings(
  raw?: Partial<DocumentGlobalSettings> | null,
): DocumentGlobalSettings {
  const base = createDefaultDocumentSettings();
  if (!raw || typeof raw !== 'object') return base;

  const fontFamily: DocumentFontFamily =
    raw.fontFamily === 'times' || raw.fontFamily === 'courier' || raw.fontFamily === 'helvetica'
      ? raw.fontFamily
      : base.fontFamily;

  const defaultDivisi: BlueprintDivisiId =
    raw.defaultDivisi === 'ruangkarya' || raw.defaultDivisi === 'gmg_technology'
      ? raw.defaultDivisi
      : base.defaultDivisi;

  const mergeKop = (id: BlueprintDivisiId): DocumentDivisionKopSettings => {
    const src = raw.kopByDivisi?.[id];
    const def = base.kopByDivisi[id];
    return {
      kopSubDivisi:
        typeof src?.kopSubDivisi === 'string' && src.kopSubDivisi.trim().length > 0
          ? src.kopSubDivisi
          : def.kopSubDivisi,
      kopTagline:
        typeof src?.kopTagline === 'string' ? src.kopTagline : def.kopTagline,
      kopKontak:
        typeof src?.kopKontak === 'string' ? src.kopKontak : def.kopKontak,
    };
  };

  return {
    nomorOrgPrefix:
      typeof raw.nomorOrgPrefix === 'string' && raw.nomorOrgPrefix.trim().length > 0
        ? raw.nomorOrgPrefix.trim().toUpperCase()
        : base.nomorOrgPrefix,
    nomorPattern:
      typeof raw.nomorPattern === 'string' && raw.nomorPattern.trim().length > 0
        ? raw.nomorPattern.trim()
        : base.nomorPattern,
    nomorPadDigits: Math.round(clampNumber(raw.nomorPadDigits, base.nomorPadDigits, 2, 5)),
    autoNomorDefault:
      typeof raw.autoNomorDefault === 'boolean'
        ? raw.autoNomorDefault
        : base.autoNomorDefault,

    kopEntitas:
      typeof raw.kopEntitas === 'string' && raw.kopEntitas.trim().length > 0
        ? raw.kopEntitas
        : base.kopEntitas,
    kopBgHex: normalizeKopBgHex(raw.kopBgHex),
    kopByDivisi: {
      gmg_technology: mergeKop('gmg_technology'),
      ruangkarya: mergeKop('ruangkarya'),
    },

    marginLeftMm: Math.round(clampNumber(raw.marginLeftMm, base.marginLeftMm, 8, 35)),
    marginRightMm: Math.round(clampNumber(raw.marginRightMm, base.marginRightMm, 8, 35)),
    marginTopMm: Math.round(clampNumber(raw.marginTopMm, base.marginTopMm, 6, 35)),
    marginBottomMm: Math.round(clampNumber(raw.marginBottomMm, base.marginBottomMm, 10, 35)),

    fontFamily,
    baseFontSizePt: Number(clampNumber(raw.baseFontSizePt, base.baseFontSizePt, 7.5, 11.5).toFixed(1)),
    titleFontSizePt: Number(clampNumber(raw.titleFontSizePt, base.titleFontSizePt, 10, 18).toFixed(1)),
    lineHeightMultiplier: Number(
      clampNumber(raw.lineHeightMultiplier, base.lineHeightMultiplier, 0.85, 1.35).toFixed(2),
    ),

    defaultDivisi,
    defaultTempat:
      typeof raw.defaultTempat === 'string' && raw.defaultTempat.trim().length > 0
        ? raw.defaultTempat
        : base.defaultTempat,
    defaultPenandatanganNama:
      typeof raw.defaultPenandatanganNama === 'string'
        ? raw.defaultPenandatanganNama
        : base.defaultPenandatanganNama,
    defaultPenandatanganJabatan:
      typeof raw.defaultPenandatanganJabatan === 'string'
        ? raw.defaultPenandatanganJabatan
        : base.defaultPenandatanganJabatan,
    defaultPpnPersen: Number(clampNumber(raw.defaultPpnPersen, base.defaultPpnPersen, 0, 20).toFixed(1)),
    catatanLegal:
      typeof raw.catatanLegal === 'string' ? raw.catatanLegal : base.catatanLegal,
  };
}

export function loadDocumentSettings(): DocumentGlobalSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultDocumentSettings();
  }
  try {
    const raw = window.localStorage.getItem(DOCUMENT_SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultDocumentSettings();
    const parsed = JSON.parse(raw) as Partial<DocumentGlobalSettings>;
    return normalizeDocumentSettings(parsed);
  } catch {
    return createDefaultDocumentSettings();
  }
}

export function saveDocumentSettings(settings: DocumentGlobalSettings): DocumentGlobalSettings {
  const normalized = normalizeDocumentSettings(settings);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        DOCUMENT_SETTINGS_STORAGE_KEY,
        JSON.stringify(normalized),
      );
    } catch {
      // Abaikan jika kuota localStorage penuh
    }
  }
  return normalized;
}
