export type BlueprintDivisiId = 'gmg_technology' | 'ruangkarya';

export type SkemaKomersialId =
  | 'jual_putus_tender'
  | 'sewa_rental'
  | 'software_custom'
  | 'kemitraan_subkon';

export interface BlueprintKatalogSubItem {
  nama: string;
  ringkas: string;
  detail: string;
  contohVendor?: string[];
  unggulanProdukGmg?: boolean;
}

export interface BlueprintKatalogKelompok {
  id: string;
  kode: string;
  kategori: 'hardware' | 'software' | 'konstruksi_interior';
  judul: string;
  ringkas: string;
  items: BlueprintKatalogSubItem[];
}

export interface BlueprintDivisi {
  id: BlueprintDivisiId;
  namaBrand: string;
  subjudul: string;
  tagline: string;
  positioning: string;
  comproFokus: string;
  dokumenResmiCatatan: string;
  kelompok: BlueprintKatalogKelompok[];
}

export interface BlueprintSkemaKomersial {
  id: SkemaKomersialId;
  judul: string;
  badge: string;
  ringkas: string;
  detail: string;
  targetSegmen: string;
}

export interface BlueprintSinergiCrossSelling {
  id: string;
  pintuMasuk: string;
  divisiAsal: BlueprintDivisiId;
  peluangLanjutan: string;
  daftarProdukItTerkait: string[];
  skemaKemitraan: string;
}

export interface BlueprintKbliItem {
  kode: string;
  nama: string;
  divisi: BlueprintDivisiId;
  catatan: string;
}

export interface BlueprintLegalChecklistSeed {
  id: string;
  komponen: string;
  targetTindakan: string;
  pic: string;
  tenggatWaktu: 'Minggu 1' | 'Minggu 2';
  kondisiAwal: string;
}

export interface BlueprintLegalChecklistItem extends BlueprintLegalChecklistSeed {
  kondisiSaatIni: string;
  status: 'belum' | 'proses' | 'selesai';
  catatan: string;
  updatedAtIso: string;
  updatedByEmail: string | null;
}

export type KlienKategori =
  | 'lead'
  | 'prospek'
  | 'qualified'
  | 'klien'
  | 'dormant';

export type CrmKategoriRecord =
  | KlienKategori
  | 'calon_pelanggan'
  | 'pelanggan'
  | 'mitra_strategis';

export interface AlamatHirarki {
  provinsiId?: string;
  provinsi: string;
  kotaKabId?: string;
  kotaKab: string;
  kecamatanId?: string;
  kecamatan: string;
  desaKelurahanId?: string;
  desaKelurahan: string;
  detailJalan: string;
  rt: string;
  rw: string;
  kodePos: string;
}

export interface CrmRecord {
  id: string;
  kategori: CrmKategoriRecord;
  namaEntitas: string;
  industri: string;
  kotaProvinsi: string;
  alamatLengkap?: AlamatHirarki;
  kontakPic: string;
  divisiMinat: BlueprintDivisiId;
  skemaMinat: SkemaKomersialId;
  statusPipeline:
    | 'prospek_baru'
    | 'presentasi_penawaran'
    | 'negosiasi'
    | 'aktif_kerjasama'
    | 'mitra_siap';
  estimasiNilaiJutaRp: number;
  historyKerjasama: string;
  isPerusahaanBesar: boolean;
  apnNote: string;
  dukunganMitra: string;
  latitude?: number;
  longitude?: number;
  createdByUserId: string;
  createdByNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type StatusPengajuanHarga = 'pending_approval' | 'approved' | 'rejected';

export interface PricingRequestRecord {
  id: string;
  nomorReferensi: string;
  judulProyek: string;
  namaKlien: string;
  divisi: BlueprintDivisiId;
  skema: SkemaKomersialId;
  rincianItem: string;
  estimasiHppRp: number;
  hargaPenawaranRp: number;
  marginPersen: number;
  status: StatusPengajuanHarga;
  catatanSales: string;
  catatanApproval: string;
  submittedByUserId: string;
  submittedByNama: string;
  approvedByNama: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export type JenisDokumenBisnis =
  | 'quotation'
  | 'purchase_order'
  | 'invoice'
  | 'delivery_order';

export interface LeanFinanceEntry {
  id: string;
  tanggal: string;
  jenis: 'rencana' | 'pemasukan' | 'pengeluaran';
  kategoriPos: string;
  divisi: BlueprintDivisiId | 'korporat';
  deskripsi: string;
  nominalRp: number;
  referensiDokumen: string;
  rencanaId?: string;
  buktiUrl?: string;
  buktiFileName?: string;
  buktiFileId?: string;
  recordedByNama: string;
  createdAtIso: string;
}

export interface BudgetPlanRow {
  id: string;
  pos: string;
  tipe: 'biaya' | 'target_omzet';
  keterangan: string;
  anggaranRp?: number;
  bulan1Rp: number;
  bulan2Rp: number;
  bulan3Rp: number;
  custom?: boolean;
  updatedAtIso?: string;
}

export interface GtmMonthPlan {
  id: 'bulan_1' | 'bulan_2' | 'bulan_3';
  judul: string;
  fokus: string;
  targetAktivitas: string;
  targetOutput: string;
  status: 'belum_mulai' | 'berjalan' | 'selesai';
  progresPersen: number;
  catatanLapangan: string;
}

export interface SopKpiUnit {
  id: string;
  departemen: string;
  ringkasSop: string[];
  kpiUtama: string[];
  picPeran: string;
}

export interface LndModule {
  id: string;
  judul: string;
  divisi: BlueprintDivisiId | 'lintas_divisi';
  durasi: string;
  ringkas: string;
  materiInti: string[];
}

export type MilestoneFase =
  | 'Legalitas & Pajak'
  | 'Operasional & Infrastruktur'
  | 'Komersial & 90 Hari'
  | 'Target Internal';

export type MilestoneStatus = 'belum' | 'proses' | 'tercapai';

export interface MilestoneHistoryEntry {
  id: string;
  progresPersen: number;
  previousProgresPersen?: number;
  status: MilestoneStatus;
  previousStatus?: MilestoneStatus;
  catatanPencapaian: string;
  olehNama: string;
  createdAtIso: string;
}

export interface MilestoneChecklistItem {
  id: string;
  fase: MilestoneFase;
  judul: string;
  deskripsi: string;
  pic: string;
  targetWaktu: string;
  status: MilestoneStatus;
  progresPersen: number;
  buktiPencapaian: string;
  riwayat?: MilestoneHistoryEntry[];
  custom?: boolean;
  createdAtIso?: string;
  hasBeenUpdated?: boolean;
  updatedAtIso: string;
  updatedByNama: string | null;
}

export type CatatanUmumKategori =
  | 'Rapat & Koordinasi'
  | 'Keputusan Manajemen'
  | 'Operasional Lapangan'
  | 'Tindak Lanjut Klien'
  | 'Umum'
  | (string & {});

export type CatatanUmumStatus = 'terbuka' | 'selesai' | 'arsip';

export interface CatatanUmumGambar {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  mediaId?: string;
  url?: string;
  fileId?: string;
  uploadedAtIso: string;
}

export interface CatatanUmumRecord {
  id: string;
  judul: string;
  kategori: CatatanUmumKategori;
  isi: string;
  disematkan: boolean;
  status: CatatanUmumStatus;
  gambar?: CatatanUmumGambar[];
  ditulisOlehUserId: string;
  ditulisOlehNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type DokumenFilingDefaultKategori =
  | 'Legalitas & Akta'
  | 'Pajak & PKP'
  | 'Keuangan & Bank'
  | 'Kontrak, PO & Invoice'
  | 'Operasional & SOP'
  | 'Umum';

export type DokumenFilingKategori =
  | DokumenFilingDefaultKategori
  | (string & {});

export type DokumenFilingStatus = 'aktif' | 'verifikasi' | 'arsip';

export type DokumenFilingTipe = 'file' | 'docs' | 'sheets';

export interface DokumenFilingRecord {
  id: string;
  judul: string;
  kategoriRak: DokumenFilingKategori;
  nomorDokumen: string;
  tanggalDokumen: string;
  divisi: BlueprintDivisiId | 'korporat';
  ringkasan: string;
  namaFile: string | null;
  ukuranByte: number | null;
  mimeType: string | null;
  mediaId: string | null;
  urlBerkas: string | null;
  statusFiling: DokumenFilingStatus;
  diarsipOlehNama: string;
  tipe?: DokumenFilingTipe;
  googleFileId?: string | null;
  googleEmbedUrl?: string | null;
  thumbnailUrl?: string | null;
  kontenDocs?: string;
  kontenSheet?: string[][];
  sumber?: 'lokal' | 'google_apps_script';
  createdAtIso: string;
  updatedAtIso: string;
}

export type PelangganProjectKey =
  | 'crm'
  | 'hris'
  | 'finance'
  | 'it_produk'
  | 'cetakan'
  | 'printing_mesin';

export type PelangganProjectStatus =
  | 'belum'
  | 'ditawarkan'
  | 'proses'
  | 'disetujui'
  | 'ditolak';

export interface PelangganCompetitorInfo {
  namaProduk: string;
  provider: string;
  lamaKontrak: string;
  estHargaRp?: number;
  updatedAtIso?: string;
  updatedByNama?: string | null;
}

export type PelangganHistoryKegiatan =
  | 'penawaran'
  | 'meeting'
  | 'demo'
  | 'follow_up'
  | 'kunjungan'
  | 'negosiasi'
  | 'lainnya';

export interface PelangganProjectProgressLog {
  id: string;
  kegiatan?: PelangganHistoryKegiatan;
  status: PelangganProjectStatus;
  previousStatus?: PelangganProjectStatus;
  detail: string;
  tanggalPenawaran?: string;
  respon?: string;
  estimasiNilaiRp?: number;
  previousEstimasiNilaiRp?: number;
  olehNama: string;
  createdAtIso: string;
}

export interface PelangganProjectItem {
  key: PelangganProjectKey;
  status: PelangganProjectStatus;
  detailProgress: string;
  estimasiNilaiRp?: number;
  informasiPengguna?: PelangganCompetitorInfo;
  updatedAtIso: string;
  updatedByNama: string | null;
  riwayat: PelangganProjectProgressLog[];
}

export interface PelangganRecord {
  id: string;
  namaPelanggan: string;
  industriPerusahaan: string;
  kontak: string;
  namaPic: string;
  jabatanPic: string;
  catatanUmum: string;
  projects: Record<PelangganProjectKey, PelangganProjectItem>;
  createdByNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type SentDocumentKategori =
  | 'Penawaran'
  | 'MOU / Kontrak'
  | 'Purchase Order'
  | 'Invoice / Tagihan'
  | 'Katalog / Brosur'
  | 'Lainnya';

export interface SentDocumentRecord {
  id: string;
  namaBerkas: string;
  kategoriDokumen: SentDocumentKategori;
  tanggalKirim: string;
  catatan: string;
  tautanEksternal?: string;
  mediaId?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  dikirimOlehNama: string;
  createdAtIso: string;
}

export interface EntityHistoryNote {
  id: string;
  judul: string;
  detail: string;
  kategori: string;
  tanggal?: string;
  respon?: string;
  olehNama: string;
  createdAtIso: string;
}

export interface KontakSaluran {
  website?: string;
  telepon?: string;
  whatsapp?: string;
  email?: string;
}

export interface KlienPicInfo {
  nama?: string;
  jabatan?: string;
  whatsapp?: string;
  email?: string;
}

export interface GeoMarketingPin {
  id: string;
  namaLokasi: string;
  kategori: CrmKategoriRecord;
  industri: string;
  kotaProvinsi: string;
  alamatSingkat: string;
  alamatLengkap?: AlamatHirarki;
  kontakPic: string;
  kontakPerusahaan?: KontakSaluran;
  pic?: KlienPicInfo;
  divisiMinat: BlueprintDivisiId;
  statusPipeline: CrmRecord['statusPipeline'];
  estimasiNilaiJutaRp: number;
  latitude: number;
  longitude: number;
  catatanLapangan: string;
  riwayat?: EntityHistoryNote[];
  berkasTerkirim?: SentDocumentRecord[];
  createdByNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type PrincipalTier =
  | 'distributor_resmi'
  | 'authorized_partner'
  | 'oem_factory'
  | 'supplier_langsung';

export type PrincipalStatus =
  | 'lead'
  | 'aktif'
  | 'prioritas';

export type PrincipalHistoryKategori =
  | 'pendaftaran'
  | 'status_kemitraan'
  | 'produk_baru'
  | 'pembaruan_harga'
  | 'negosiasi'
  | 'pembelian_po';

export type MitraSpesialisasi =
  | 'dms'
  | 'sms'
  | 'hris'
  | 'it_produk'
  | 'cetakan'
  | 'printing_toner';

export interface PrincipalProductItem {
  id: string;
  namaProduk: string;
  sku: string;
  spesialisasi?: MitraSpesialisasi;
  kategoriProduk: string;
  satuan: string;
  minimumOrder?: number;
  hargaPrincipalRp: number;
  hargaJualRp: number;
  garansiSla: string;
  spesifikasi: string;
  aktif: boolean;
  updatedAtIso: string;
  updatedByNama: string;
}

export interface PrincipalHistoryEntry {
  id: string;
  kategori: PrincipalHistoryKategori;
  tanggal?: string;
  judul: string;
  detail: string;
  respon?: string;
  produkId?: string;
  produkNama?: string;
  hargaLamaRp?: number;
  hargaBaruRp?: number;
  statusLama?: PrincipalStatus;
  statusBaru?: PrincipalStatus;
  olehNama: string;
  createdAtIso: string;
}

export interface PrincipalRecord {
  id: string;
  namaPrincipal: string;
  kategoriUtama: string;
  tierKemitraan: PrincipalTier;
  statusKerjasama: PrincipalStatus;
  kotaNegara: string;
  alamatLengkap?: AlamatHirarki;
  latitude?: number;
  longitude?: number;
  website: string;
  namaPic: string;
  jabatanPic: string;
  kontak: string;
  kontakPerusahaan?: KontakSaluran;
  pic?: KlienPicInfo;
  catatanUmum: string;
  produk: PrincipalProductItem[];
  riwayat: PrincipalHistoryEntry[];
  berkasTerkirim?: SentDocumentRecord[];
  createdByNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type SalesPresensiTipe = 'masuk' | 'pulang';

export type SalesStatusKerja = 'kunjungan' | 'wfo' | 'wfh' | 'izin';

export interface SalesPresensiRecord {
  id: string;
  userId: string;
  userNama: string;
  userEmail: string;
  tipe: SalesPresensiTipe;
  tanggal: string;
  timestampIso: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  alamatRingkas: string;
  statusKerja: SalesStatusKerja;
  fotoUrl: string;
  fotoFileId?: string;
  fotoFileName?: string;
  catatan: string;
  createdAtIso: string;
}

export type SalesVisitStatus = 'direncanakan' | 'check_in' | 'selesai' | 'batal';

export interface SalesVisitRecord {
  id: string;
  userId: string;
  userNama: string;
  klienId?: string;
  klienNama: string;
  alamat: string;
  latitude?: number;
  longitude?: number;
  urutan: number;
  status: SalesVisitStatus;
  jadwalTanggal: string;
  jamRencana: string;
  checkInAtIso?: string;
  checkInLatitude?: number;
  checkInLongitude?: number;
  checkOutAtIso?: string;
  hasilKunjungan: string;
  fotoUrl?: string;
  fotoFileId?: string;
  tipeCheckpoint?: 'existing_client' | 'new_customer';
  createdAtIso: string;
  updatedAtIso: string;
}

export type SalesGpsPointSource = 'session' | 'presensi' | 'kunjungan';

export interface SalesGpsPointRecord {
  id: string;
  userId: string;
  userNama: string;
  tanggal: string;
  timestampIso: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  source: SalesGpsPointSource;
  isOfflineQueued?: boolean;
  syncedAtIso?: string;
}

export type SalesDelayReasonCategory =
  | 'macet'
  | 'cuaca'
  | 'menunggu_klien'
  | 'kendala_kendaraan'
  | 'lainnya';

export interface SalesDelayExplanationRecord {
  id: string;
  userId: string;
  userNama: string;
  tanggal: string;
  legKey: string;
  legLabel: string;
  estimatedMinutes: number;
  actualMinutes: number;
  diffMinutes: number;
  reasonCategory: SalesDelayReasonCategory;
  note: string;
  submittedByRole: 'sales' | 'admin';
  updatedAtIso: string;
}

export type InvoiceStatus = 'draft' | 'terkirim' | 'lunas' | 'jatuh_tempo' | 'batal';

export interface InvoiceLineItem {
  id: string;
  deskripsi: string;
  qty: number;
  satuan: string;
  hargaSatuanRp: number;
}

export interface InvoiceRecord {
  id: string;
  nomorInvoice: string;
  klienId?: string;
  klienNama: string;
  klienAlamat: string;
  klienKontak: string;
  divisi: BlueprintDivisiId | 'korporat';
  tanggalTerbit: string;
  jatuhTempo: string;
  status: InvoiceStatus;
  items: InvoiceLineItem[];
  diskonPersen: number;
  ppnPersen: number;
  catatan: string;
  syaratPembayaran: string;
  infoRekening: string;
  dibayarAtIso?: string;
  recordedByNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface BalanceSheetManualBalances {
  kasBankAwalRp: number;
  persediaanRp: number;
  piutangLainRp: number;
  asetTetapRp: number;
  akumulasiPenyusutanRp: number;
  hutangUsahaRp: number;
  liabilitasJangkaPanjangRp: number;
  modalDisetorRp: number;
  labaDitahanRp: number;
  updatedAtIso: string;
  updatedByNama: string;
}

export interface ProdukCatalogItem {
  id: string;
  mitraId: string;
  kodeSku: string;
  namaProduk: string;
  kategori: string;
  divisi: BlueprintDivisiId | 'korporat';
  satuan: string;
  hargaPokokRp: number;
  hargaJualRp: number;
  spesifikasi: string;
  idMitraPrinsipal?: string;
  aktif: boolean;
  dibuatOlehNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type DokumenPenawaranStatus =
  | 'draft'
  | 'terkirim'
  | 'disetujui'
  | 'batal';

export type DokumenKirimChannel =
  | 'email'
  | 'whatsapp'
  | 'cetak_langsung'
  | 'portal'
  | '';

export interface DokumenPenawaranRecord {
  id: string;
  mitraId: string;
  label: string;
  templateId: string;
  nomorDokumen: string;
  tanggalDokumen: string;
  divisi: BlueprintDivisiId | 'korporat';
  klienId?: string;
  klienNama: string;
  judulProyek: string;
  status: DokumenPenawaranStatus;
  totalRp: number;
  dikirimVia: DokumenKirimChannel;
  dikirimKe: string;
  dikirimPadaIso?: string;
  catatanKirim: string;
  state: Record<string, unknown>;
  dibuatOlehId: string;
  dibuatOlehNama: string;
  createdAtIso: string;
  updatedAtIso: string;
}


