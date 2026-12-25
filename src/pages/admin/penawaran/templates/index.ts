import { BLUEPRINT_COMPANY_PROFILE } from '@/data/blueprint-catalog';
import {
  normalizeDocumentSettings,
  type DocumentGlobalSettings,
} from '../lib/document-settings';
import { BERITA_ACARA_TEMPLATES } from './berita-acara';
import { KOMERSIAL_TEMPLATES } from './komersial';
import {
  formatTanggalPanjangId,
  generateNomorDokumen,
  getDivisionKop,
  parseBulletLines,
  terbilangRupiah,
} from './nomor-dan-format';
import { PROPOSAL_TEMPLATES } from './proposal';
import { SURAT_TEMPLATES } from './surat';
import type {
  DocumentFormState,
  DocumentLineItem,
  DocumentTemplateCategory,
  DocumentTemplateDefinition,
  DocumentTemplateId,
  StructuredDocument,
  StructuredDocumentMetaRow,
  StructuredDocumentSection,
  StructuredDocumentSignature,
} from './types';

export * from './types';
export * from './nomor-dan-format';
export { PROPOSAL_TEMPLATES } from './proposal';
export { SURAT_TEMPLATES } from './surat';
export { KOMERSIAL_TEMPLATES } from './komersial';
export { BERITA_ACARA_TEMPLATES } from './berita-acara';

export const DOCUMENT_TEMPLATE_CATEGORIES: ReadonlyArray<{
  id: DocumentTemplateCategory;
  label: string;
  description: string;
}> = [
  {
    id: 'proposal',
    label: 'Proposal',
    description: 'Proposal penawaran proyek & kerja sama kemitraan',
  },
  {
    id: 'surat',
    label: 'Surat Resmi',
    description: 'Pengantar penawaran, surat tugas, kuasa, tagihan & pernyataan',
  },
  {
    id: 'komersial',
    label: 'Komersial',
    description: 'Quotation (QT), PO, Invoice (PKP) & Surat Jalan (DO)',
  },
  {
    id: 'berita_acara',
    label: 'Berita Acara & SPK',
    description: 'BAST, klarifikasi/kunjungan & Surat Perintah Kerja',
  },
];

export const ALL_DOCUMENT_TEMPLATES: readonly DocumentTemplateDefinition[] = [
  ...PROPOSAL_TEMPLATES,
  ...SURAT_TEMPLATES,
  ...KOMERSIAL_TEMPLATES,
  ...BERITA_ACARA_TEMPLATES,
];

export function getDocumentTemplateById(
  id: DocumentTemplateId,
): DocumentTemplateDefinition {
  return (
    ALL_DOCUMENT_TEMPLATES.find((tpl) => tpl.id === id) ?? PROPOSAL_TEMPLATES[0]!
  );
}

export function getTemplatesByCategory(
  category: DocumentTemplateCategory,
): readonly DocumentTemplateDefinition[] {
  return ALL_DOCUMENT_TEMPLATES.filter((tpl) => tpl.category === category);
}

function cloneDefaultItems(items?: DocumentLineItem[]): DocumentLineItem[] {
  if (!items || items.length === 0) {
    return [
      {
        id: 'item-1',
        uraian: 'Item / Pekerjaan',
        qty: 1,
        satuan: 'paket',
        hargaSatuanRp: 0,
      },
    ];
  }
  return items.map((item, idx) => ({
    ...item,
    id: item.id || `item-${idx + 1}`,
  }));
}

export function createDefaultFormState(
  templateId: DocumentTemplateId = 'proposal_penawaran',
  overrides?: Partial<DocumentFormState>,
  globalSettings?: Partial<DocumentGlobalSettings>,
): DocumentFormState {
  const tpl = getDocumentTemplateById(templateId);
  const cfg = normalizeDocumentSettings(globalSettings);
  const todayIso = overrides?.tanggalIso || new Date().toISOString().slice(0, 10);
  const sequenceNumber = overrides?.sequenceNumber ?? 1;
  const autoNomor = overrides?.autoNomor ?? cfg.autoNomorDefault;

  return {
    templateId: tpl.id,
    divisi: overrides?.divisi ?? cfg.defaultDivisi,
    autoNomor,
    sequenceNumber,
    nomorDokumen:
      overrides?.nomorDokumen ??
      generateNomorDokumen(tpl.nomorPrefix, todayIso, sequenceNumber, {
        orgPrefix: cfg.nomorOrgPrefix,
        pattern: cfg.nomorPattern,
        padDigits: cfg.nomorPadDigits,
      }),
    tanggalIso: todayIso,
    tempat: overrides?.tempat ?? cfg.defaultTempat,
    lampiran: overrides?.lampiran ?? tpl.defaults.lampiran ?? '',
    klienTujuan: overrides?.klienTujuan ?? '',
    upNama: overrides?.upNama ?? '',
    alamatTujuan: overrides?.alamatTujuan ?? '',
    judulProyek: overrides?.judulProyek ?? tpl.defaults.judulProyek ?? '',
    isiUtama: overrides?.isiUtama ?? tpl.defaults.isiUtama ?? '',
    ruangLingkup: overrides?.ruangLingkup ?? tpl.defaults.ruangLingkup ?? '',
    timeline: overrides?.timeline ?? tpl.defaults.timeline ?? '',
    syaratKetentuan:
      overrides?.syaratKetentuan ?? tpl.defaults.syaratKetentuan ?? '',
    pelaksana: overrides?.pelaksana ?? tpl.defaults.pelaksana ?? '',
    referensiDokumen: overrides?.referensiDokumen ?? '',
    pihakKeduaNama: overrides?.pihakKeduaNama ?? '',
    pihakKeduaJabatan: overrides?.pihakKeduaJabatan ?? '',
    tembusan: overrides?.tembusan ?? tpl.defaults.tembusan ?? '',
    penandatanganNama:
      overrides?.penandatanganNama ??
      cfg.defaultPenandatanganNama ??
      BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama,
    penandatanganJabatan:
      overrides?.penandatanganJabatan ??
      cfg.defaultPenandatanganJabatan ??
      BLUEPRINT_COMPANY_PROFILE.jabatanPicUtama,
    sertakanHarga: overrides?.sertakanHarga ?? tpl.defaultSertakanHarga,
    sertakanPpn: overrides?.sertakanPpn ?? tpl.defaultSertakanPpn,
    items: overrides?.items
      ? cloneDefaultItems(overrides.items)
      : cloneDefaultItems(tpl.defaults.items),
  };
}

export function switchFormTemplate(
  current: DocumentFormState,
  nextTemplateId: DocumentTemplateId,
  globalSettings?: Partial<DocumentGlobalSettings>,
): DocumentFormState {
  const tpl = getDocumentTemplateById(nextTemplateId);
  const cfg = normalizeDocumentSettings(globalSettings);
  const keepItems =
    current.items.some((i) => i.hargaSatuanRp > 0 || i.uraian.trim().length > 0) &&
    tpl.category === 'komersial' &&
    current.templateId !== 'delivery_order';

  return {
    ...current,
    templateId: tpl.id,
    nomorDokumen: current.autoNomor
      ? generateNomorDokumen(tpl.nomorPrefix, current.tanggalIso, current.sequenceNumber, {
          orgPrefix: cfg.nomorOrgPrefix,
          pattern: cfg.nomorPattern,
          padDigits: cfg.nomorPadDigits,
        })
      : current.nomorDokumen,
    lampiran: tpl.defaults.lampiran ?? '',
    judulProyek: tpl.defaults.judulProyek ?? current.judulProyek,
    isiUtama: tpl.defaults.isiUtama ?? '',
    ruangLingkup: tpl.defaults.ruangLingkup ?? '',
    timeline: tpl.defaults.timeline ?? '',
    syaratKetentuan: tpl.defaults.syaratKetentuan ?? '',
    pelaksana: tpl.defaults.pelaksana ?? '',
    tembusan: tpl.defaults.tembusan ?? '',
    sertakanHarga: tpl.defaultSertakanHarga,
    sertakanPpn: tpl.defaultSertakanPpn,
    items: keepItems ? current.items : cloneDefaultItems(tpl.defaults.items),
  };
}

export function buildStructuredDocument(
  state: DocumentFormState,
  globalSettings?: Partial<DocumentGlobalSettings>,
): StructuredDocument {
  const tpl = getDocumentTemplateById(state.templateId);
  const cfg = normalizeDocumentSettings(globalSettings);
  const kop = getDivisionKop(state.divisi, cfg);
  const nomorFormatOpts = {
    orgPrefix: cfg.nomorOrgPrefix,
    pattern: cfg.nomorPattern,
    padDigits: cfg.nomorPadDigits,
  };
  const nomorFinal = state.autoNomor
    ? generateNomorDokumen(
        tpl.nomorPrefix,
        state.tanggalIso,
        state.sequenceNumber,
        nomorFormatOpts,
      )
    : state.nomorDokumen.trim() ||
      generateNomorDokumen(
        tpl.nomorPrefix,
        state.tanggalIso,
        state.sequenceNumber,
        nomorFormatOpts,
      );

  const tempatTanggal = `${state.tempat.trim() || cfg.defaultTempat || 'Jakarta'}, ${formatTanggalPanjangId(state.tanggalIso)}`;

  const metaRows: StructuredDocumentMetaRow[] = [];
  if (tpl.fields.lampiran && state.lampiran.trim()) {
    metaRows.push({ label: 'Lampiran', value: state.lampiran.trim() });
  }
  metaRows.push({
    label: tpl.category === 'surat' ? 'Perihal' : 'Judul / Proyek',
    value: state.judulProyek.trim() || tpl.defaults.judulProyek || '-',
  });
  if (tpl.fields.referensiDokumen && state.referensiDokumen.trim()) {
    metaRows.push({
      label: 'Referensi',
      value: state.referensiDokumen.trim(),
    });
  }

  const sections: StructuredDocumentSection[] = [];

  if (tpl.fields.pelaksana && state.pelaksana.trim()) {
    const pelaksanaHeading =
      tpl.id === 'surat_kuasa'
        ? 'Identitas Penerima Kuasa'
        : tpl.id === 'delivery_order'
          ? 'Informasi Pengiriman & Kurir'
          : 'Personil yang Ditugaskan';
    sections.push({
      heading: pelaksanaHeading,
      body: state.pelaksana.trim(),
    });
  }

  if (state.isiUtama.trim()) {
    sections.push({
      heading:
        tpl.id === 'proposal_penawaran'
          ? '1. Ringkasan Eksekutif & Latar Belakang'
          : tpl.id === 'proposal_kemitraan'
            ? '1. Latar Belakang & Tujuan Kemitraan'
            : tpl.id === 'bast'
              ? 'Pernyataan Serah Terima'
              : tpl.id === 'spk'
                ? 'Dasar Instruksi Kerja'
                : 'Uraian',
      body: state.isiUtama.trim(),
    });
  }

  if (tpl.fields.ruangLingkup && state.ruangLingkup.trim()) {
    const bullets = parseBulletLines(state.ruangLingkup);
    sections.push({
      heading:
        tpl.id === 'proposal_penawaran'
          ? '2. Ruang Lingkup Pekerjaan'
          : tpl.id === 'proposal_kemitraan'
            ? '2. Skema Kolaborasi & Sinergi'
            : tpl.id === 'surat_kuasa'
              ? 'Tindakan yang Dikuasakan'
              : tpl.id === 'surat_pernyataan'
                ? 'Poin Pernyataan'
                : tpl.id === 'bak'
                  ? 'Hasil Pembahasan & Tindak Lanjut'
                  : 'Daftar Kelengkapan / Deliverables',
      body: bullets.length === 0 ? state.ruangLingkup.trim() : '',
      bullets: bullets.length > 0 ? bullets : undefined,
    });
  }

  if (tpl.fields.timeline && state.timeline.trim()) {
    sections.push({
      heading:
        tpl.category === 'proposal'
          ? '3. Tahapan & Jadwal Pelaksanaan'
          : 'Jadwal & Waktu',
      body: state.timeline.trim(),
    });
  }

  if (tpl.fields.syaratKetentuan && state.syaratKetentuan.trim()) {
    const bullets = parseBulletLines(state.syaratKetentuan);
    sections.push({
      heading:
        tpl.category === 'proposal'
          ? '4. Syarat, Ketentuan & Garansi'
          : tpl.id === 'surat_pernyataan'
            ? 'Penutup Pernyataan'
            : 'Syarat & Ketentuan',
      body: bullets.length === 0 ? state.syaratKetentuan.trim() : '',
      bullets: bullets.length > 0 ? bullets : undefined,
    });
  }

  const normalizedItems = state.items
    .filter((item) => item.uraian.trim().length > 0 || item.hargaSatuanRp > 0)
    .map((item) => {
      const safeQty = Math.max(0, Number.isFinite(item.qty) ? item.qty : 0);
      const safePrice = Math.max(
        0,
        Math.round(Number.isFinite(item.hargaSatuanRp) ? item.hargaSatuanRp : 0),
      );
      return {
        ...item,
        qty: safeQty,
        satuan: item.satuan.trim() || 'unit',
        hargaSatuanRp: safePrice,
        jumlahRp: Math.round(safeQty * safePrice),
      };
    });

  const isDeliveryOrder = tpl.id === 'delivery_order';
  const showPricingTable =
    normalizedItems.length > 0 &&
    (isDeliveryOrder ||
      tpl.id === 'bast' ||
      state.sertakanHarga ||
      tpl.category === 'komersial');
  const showPricesInTable = !isDeliveryOrder && state.sertakanHarga;

  const ppnRate = Math.max(0, cfg.defaultPpnPersen) / 100;
  const ppnLabel = `PPN ${cfg.defaultPpnPersen}% (PKP)`;
  const subtotalRp = normalizedItems.reduce((sum, item) => sum + item.jumlahRp, 0);
  const ppn11Rp = showPricesInTable && state.sertakanPpn ? Math.round(subtotalRp * ppnRate) : 0;
  const totalRp = showPricesInTable ? subtotalRp + ppn11Rp : 0;

  const signatures: StructuredDocumentSignature[] = [];
  if (tpl.fields.pihakKedua) {
    signatures.push({
      roleLabel:
        tpl.id === 'delivery_order'
          ? 'Penerima Barang,'
          : tpl.id === 'purchase_order'
            ? 'Konfirmasi Vendor,'
            : 'Pihak Kedua / Menyetujui,',
      companyLabel: state.klienTujuan.trim() || '[Nama Perusahaan / Instansi]',
      nama: state.pihakKeduaNama.trim() || '________________________',
      jabatan: state.pihakKeduaJabatan.trim() || 'Perwakilan Resmi',
    });
  }
  signatures.push({
    roleLabel:
      tpl.id === 'surat_kuasa'
        ? 'Pemberi Kuasa,'
        : tpl.id === 'delivery_order'
          ? 'Pengirim,'
          : tpl.fields.pihakKedua
            ? 'Pihak Pertama / Hormat Kami,'
            : 'Hormat kami,',
    companyLabel: BLUEPRINT_COMPANY_PROFILE.namaResmi,
    nama:
      state.penandatanganNama.trim() ||
      BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama,
    jabatan:
      state.penandatanganJabatan.trim() ||
      BLUEPRINT_COMPANY_PROFILE.jabatanPicUtama,
  });

  const tembusan = tpl.fields.tembusan
    ? parseBulletLines(state.tembusan)
    : undefined;

  const showTujuan = tpl.id !== 'surat_pernyataan';

  return {
    templateId: tpl.id,
    category: tpl.category,
    kopEntitas: kop.kopEntitas,
    kopSubDivisi: kop.kopSubDivisi,
    kopTagline: kop.kopTagline,
    kopKontak: kop.kopKontak,
    judulDokumen: tpl.judulResmi,
    subJudulDokumen: state.judulProyek.trim() || undefined,
    nomorDokumen: nomorFinal,
    tempatTanggal,
    metaRows,
    tujuanBlock: showTujuan
      ? {
          label:
            tpl.id === 'purchase_order'
              ? 'Kepada Vendor / Principal:'
              : tpl.id === 'surat_tugas'
                ? 'Lokasi / Instansi Tujuan:'
                : 'Kepada Yth:',
          nama: state.klienTujuan.trim() || '[Nama Perusahaan / Instansi Klien]',
          upNama: state.upNama.trim() || undefined,
          alamat: state.alamatTujuan.trim() || undefined,
        }
      : undefined,
    salamPembuka:
      tpl.category === 'surat' && tpl.id !== 'surat_pernyataan' && tpl.id !== 'surat_tugas' && tpl.id !== 'surat_kuasa'
        ? 'Dengan hormat,'
        : undefined,
    sections,
    showPricingTable,
    showPricesInTable,
    items: normalizedItems,
    subtotalRp,
    ppn11Rp,
    ppnLabel,
    totalRp,
    terbilang: showPricesInTable && totalRp > 0 ? terbilangRupiah(totalRp) : undefined,
    salamPenutup:
      tpl.category === 'surat' && tpl.id !== 'surat_pernyataan'
        ? 'Demikian disampaikan. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.'
        : tpl.category === 'proposal'
          ? 'Besar harapan kami proposal ini dapat menjadi awal kerja sama yang saling menguntungkan. Kami siap untuk berdiskusi dan melakukan presentasi lebih lanjut sesuai jadwal Bapak/Ibu.'
          : undefined,
    signatures,
    tembusan: tembusan && tembusan.length > 0 ? tembusan : undefined,
    catatanLegal: cfg.catatanLegal,
    layout: {
      marginLeftMm: cfg.marginLeftMm,
      marginRightMm: cfg.marginRightMm,
      marginTopMm: cfg.marginTopMm,
      marginBottomMm: cfg.marginBottomMm,
      fontFamily: cfg.fontFamily,
      baseFontSizePt: cfg.baseFontSizePt,
      titleFontSizePt: cfg.titleFontSizePt,
      lineHeightMultiplier: cfg.lineHeightMultiplier,
      kopBgHex: cfg.kopBgHex,
    },
  };
}
