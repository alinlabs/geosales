import type { BlueprintDivisiId } from '@/types/blueprint';

export type DocumentTemplateCategory =
  | 'proposal'
  | 'surat'
  | 'komersial'
  | 'berita_acara';

export type DocumentTemplateId =
  | 'proposal_penawaran'
  | 'proposal_kemitraan'
  | 'surat_penawaran'
  | 'surat_tugas'
  | 'surat_kuasa'
  | 'surat_tagihan'
  | 'surat_pernyataan'
  | 'quotation'
  | 'purchase_order'
  | 'invoice'
  | 'delivery_order'
  | 'bast'
  | 'bak'
  | 'spk';

export interface DocumentLineItem {
  id: string;
  uraian: string;
  qty: number;
  satuan: string;
  hargaSatuanRp: number;
}

export interface DocumentFormState {
  templateId: DocumentTemplateId;
  divisi: BlueprintDivisiId;
  nomorDokumen: string;
  autoNomor: boolean;
  sequenceNumber: number;
  tanggalIso: string;
  tempat: string;
  lampiran: string;
  klienTujuan: string;
  upNama: string;
  alamatTujuan: string;
  judulProyek: string;
  isiUtama: string;
  ruangLingkup: string;
  timeline: string;
  syaratKetentuan: string;
  pelaksana: string;
  referensiDokumen: string;
  pihakKeduaNama: string;
  pihakKeduaJabatan: string;
  tembusan: string;
  penandatanganNama: string;
  penandatanganJabatan: string;
  sertakanHarga: boolean;
  sertakanPpn: boolean;
  items: DocumentLineItem[];
}

export interface DocumentTemplateFieldVisibility {
  lampiran?: boolean;
  ruangLingkup?: boolean;
  timeline?: boolean;
  syaratKetentuan?: boolean;
  pelaksana?: boolean;
  referensiDokumen?: boolean;
  pihakKedua?: boolean;
  tembusan?: boolean;
  pricingToggle?: boolean;
  ppnToggle?: boolean;
}

export interface DocumentTemplateDefinition {
  id: DocumentTemplateId;
  category: DocumentTemplateCategory;
  shortCode: string;
  label: string;
  judulResmi: string;
  description: string;
  nomorPrefix: string;
  defaultSertakanHarga: boolean;
  defaultSertakanPpn: boolean;
  fields: DocumentTemplateFieldVisibility;
  defaults: Partial<
    Pick<
      DocumentFormState,
      | 'lampiran'
      | 'judulProyek'
      | 'isiUtama'
      | 'ruangLingkup'
      | 'timeline'
      | 'syaratKetentuan'
      | 'pelaksana'
      | 'tembusan'
      | 'items'
    >
  >;
  labels?: {
    isiUtama?: string;
    ruangLingkup?: string;
    judulProyek?: string;
    klienTujuan?: string;
  };
}

export interface StructuredDocumentSection {
  heading: string;
  body: string;
  bullets?: string[];
}

export interface StructuredDocumentMetaRow {
  label: string;
  value: string;
}

export interface StructuredDocumentSignature {
  roleLabel: string;
  companyLabel: string;
  nama: string;
  jabatan: string;
}

export interface StructuredDocumentLayout {
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  fontFamily: 'helvetica' | 'times' | 'courier';
  baseFontSizePt: number;
  titleFontSizePt: number;
  lineHeightMultiplier: number;
  kopBgHex: string;
}

export interface StructuredDocument {
  templateId: DocumentTemplateId;
  category: DocumentTemplateCategory;
  kopEntitas: string;
  kopSubDivisi: string;
  kopTagline: string;
  kopKontak: string;
  judulDokumen: string;
  subJudulDokumen?: string;
  nomorDokumen: string;
  tempatTanggal: string;
  metaRows: StructuredDocumentMetaRow[];
  tujuanBlock?: {
    label: string;
    nama: string;
    upNama?: string;
    alamat?: string;
  };
  salamPembuka?: string;
  sections: StructuredDocumentSection[];
  showPricingTable: boolean;
  showPricesInTable: boolean;
  items: Array<DocumentLineItem & { jumlahRp: number }>;
  subtotalRp: number;
  ppn11Rp: number;
  ppnLabel?: string;
  totalRp: number;
  terbilang?: string;
  salamPenutup?: string;
  signatures: StructuredDocumentSignature[];
  tembusan?: string[];
  catatanLegal: string;
  layout?: StructuredDocumentLayout;
}

export interface SavedDocumentDraft {
  id: string;
  label: string;
  templateId: DocumentTemplateId;
  updatedAtIso: string;
  state: DocumentFormState;
}
