export type DataSourceMode = 'json' | 'd1';

export type StatusPublikasi =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived';

export type PeranAdmin =
  | 'sales'
  | 'viewer'
  | 'editor'
  | 'admin'
  | 'super_admin'
  | 'developer';

export interface PengaturanSitus {
  namaResmi: string;
  namaSingkat: string;
  slogan?: string;
  namaPerusahaan?: string;
  tahunBerdiri: number;
  kotaBerdiri: string;
  domainUtama: string;
  ringkasanPerusahaan: string;
  kontakPublikTersedia: boolean;
  emailResmi: string | null;
  teleponResmi: string | null;
  alamatKantorResmi: string | null;
  tautanSosial: Array<{
    platform: string;
    url: string;
  }>;
}

export interface FiturLayanan {
  judul: string;
  deskripsi: string;
  saluran?: string[];
}

export interface AlurKerjaLayanan {
  langkah: string;
  judul: string;
  deskripsi: string;
}

export interface Layanan {
  id: string;
  urutan: number;
  slug: string;
  nama: string;
  ringkasan: string;
  konteksKebutuhan: string;
  cakupan: string[];
  fiturSpesifik?: FiturLayanan[];
  alurKerja: AlurKerjaLayanan[];
  keluaranRealistis: string[];
  sasaranOrganisasi: string[];
  prasyaratAtauBatasan: string[];
  catatanLingkup: string | null;
  seoTitle: string;
  seoDescription: string;
  status: Extract<StatusPublikasi, 'published' | 'draft'>;
}

export interface Portofolio {
  id: string;
  slug: string;
  judul: string;
  layananSlug: string;
  kategoriIndustri: string;
  ringkasanKebutuhan: string;
  lingkupPekerjaan: string;
  hasilTerverifikasi: string;
  periode: string | null;
  namaKlien: string | null;
  izinPublikasi: boolean;
  gambarUtamaUrl: string | null;
  gambarAlt: string | null;
  status: StatusPublikasi;
  seoTitle: string;
  seoDescription: string;
}

export interface ReferensiSumber {
  judul: string;
  url: string;
  penerbit: string;
  tanggalPublikasi: string | null;
}

export interface KategoriBerita {
  slug: string;
  nama: string;
  deskripsi: string;
  layananSlugTerkait: string | null;
}

export interface TagBerita {
  slug: string;
  nama: string;
}

export interface TaksonomiBerita {
  kategori: KategoriBerita[];
  tags: TagBerita[];
}

export interface DokumenLegalPublik {
  id: string;
  slug: string;
  judul: string;
  jenisDokumen: string;
  ringkasan: string;
  nomorReferensiPublik: string | null;
  tanggalTerbit: string | null;
  penerbit: string | null;
  urlPreview: string | null;
  urlUnduh: string | null;
  izinPublikasi: boolean;
  sensitif: boolean;
  status: StatusPublikasi;
}

export interface Berita {
  id: string;
  slug: string;
  slugLama?: string[];
  judul: string;
  ringkasan: string;
  isi: string;
  kategori: string;
  kategoriSlug: string;
  tags: string[];
  penulis: string;
  editor: string | null;
  gambarUtamaUrl: string | null;
  gambarAlt: string | null;
  ogImageUrl?: string | null;
  status: StatusPublikasi;
  tanggalKejadian?: string | null;
  tanggalPublikasi: string | null;
  tanggalTerjadwal?: string | null;
  tanggalPembaruan: string | null;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string | null;
  referensiSumber: ReferensiSumber[];
}

export type StatusProspek =
  | 'baru'
  | 'diproses'
  | 'dihubungi'
  | 'selesai'
  | 'spam_diarsipkan';

export type ModePenyimpananProspek = 'cloudflare_d1' | 'development_memory';

export interface ProspekKontak {
  id: string;
  nama: string;
  organisasi: string | null;
  email: string | null;
  telepon: string | null;
  layananSlug: string;
  layananNama: string;
  fiturSpesifik: string | null;
  ringkasanKebutuhan: string;
  persetujuanPrivasi: true;
  status: StatusProspek;
  waktuMasukIso: string;
  catatanInternal: string | null;
  modePenyimpanan: ModePenyimpananProspek;
}

