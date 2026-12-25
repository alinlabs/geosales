import { z } from 'zod';
import beritaRaw from './berita.json';
import dokumenLegalRaw from './dokumen-legal.json';
import layananRaw from './layanan.json';
import pengaturanSitusRaw from './pengaturan-situs.json';
import portofolioRaw from './portofolio.json';
import taksonomiBeritaRaw from './taksonomi-berita.json';
import type {
  Berita,
  DokumenLegalPublik,
  Layanan,
  PengaturanSitus,
  Portofolio,
  TaksonomiBerita,
} from '@/types/domain';

export const StatusPublikasiSchema = z.enum([
  'draft',
  'in_review',
  'approved',
  'scheduled',
  'published',
  'archived',
]);

export const PengaturanSitusSchema = z.object({
  namaResmi: z.string().min(1),
  namaSingkat: z.string().min(1),
  namaPerusahaan: z.string().min(1).optional(),
  tahunBerdiri: z.number().int().min(2000),
  kotaBerdiri: z.string().min(1),
  domainUtama: z.string().min(1),
  ringkasanPerusahaan: z.string().min(1),
  kontakPublikTersedia: z.boolean(),
  emailResmi: z.string().email().nullable(),
  teleponResmi: z.string().nullable(),
  alamatKantorResmi: z.string().nullable(),
  tautanSosial: z.array(
    z.object({
      platform: z.string().min(1),
      url: z.string().url(),
    }),
  ),
});

export const LayananSchema = z.object({
  id: z.string().min(1),
  urutan: z.number().int().positive(),
  slug: z.string().min(1),
  nama: z.string().min(1),
  ringkasan: z.string().min(1),
  konteksKebutuhan: z.string().min(1),
  cakupan: z.array(z.string().min(1)).min(1),
  fiturSpesifik: z
    .array(
      z.object({
        judul: z.string().min(1),
        deskripsi: z.string().min(1),
        saluran: z.array(z.string().min(1)).optional(),
      }),
    )
    .optional(),
  alurKerja: z
    .array(
      z.object({
        langkah: z.string().min(1),
        judul: z.string().min(1),
        deskripsi: z.string().min(1),
      }),
    )
    .min(3),
  keluaranRealistis: z.array(z.string().min(1)).min(2),
  sasaranOrganisasi: z.array(z.string().min(1)).min(2),
  prasyaratAtauBatasan: z.array(z.string().min(1)).min(1),
  catatanLingkup: z.string().nullable(),
  seoTitle: z.string().min(1),
  seoDescription: z.string().min(1),
  status: z.enum(['published', 'draft']),
});

export const PortofolioSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  judul: z.string().min(1),
  layananSlug: z.string().min(1),
  kategoriIndustri: z.string().min(1),
  ringkasanKebutuhan: z.string().min(1),
  lingkupPekerjaan: z.string().min(1),
  hasilTerverifikasi: z.string().min(1),
  periode: z.string().nullable(),
  namaKlien: z.string().nullable(),
  izinPublikasi: z.boolean(),
  gambarUtamaUrl: z.string().nullable(),
  gambarAlt: z.string().nullable(),
  status: StatusPublikasiSchema,
  seoTitle: z.string().min(1),
  seoDescription: z.string().min(1),
});

export const TaksonomiBeritaSchema = z.object({
  kategori: z
    .array(
      z.object({
        slug: z.string().min(1),
        nama: z.string().min(1),
        deskripsi: z.string().min(1),
        layananSlugTerkait: z.string().nullable(),
      }),
    )
    .min(1),
  tags: z.array(
    z.object({
      slug: z.string().min(1),
      nama: z.string().min(1),
    }),
  ),
});

export const BeritaSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  slugLama: z.array(z.string().min(1)).optional(),
  judul: z.string().min(1),
  ringkasan: z.string().min(1),
  isi: z.string().min(1),
  kategori: z.string().min(1),
  kategoriSlug: z.string().min(1),
  tags: z.array(z.string().min(1)),
  penulis: z.string().min(1),
  editor: z.string().nullable(),
  gambarUtamaUrl: z.string().nullable(),
  gambarAlt: z.string().nullable(),
  ogImageUrl: z.string().nullable().optional(),
  status: StatusPublikasiSchema,
  tanggalKejadian: z.string().nullable().optional(),
  tanggalPublikasi: z.string().nullable(),
  tanggalTerjadwal: z.string().nullable().optional(),
  tanggalPembaruan: z.string().nullable(),
  seoTitle: z.string().min(1),
  seoDescription: z.string().min(1),
  canonicalUrl: z.string().url().nullable(),
  referensiSumber: z.array(
    z.object({
      judul: z.string().min(1),
      url: z.string().url(),
      penerbit: z.string().min(1),
      tanggalPublikasi: z.string().nullable(),
    }),
  ),
});

export const DokumenLegalSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  judul: z.string().min(1),
  jenisDokumen: z.string().min(1),
  ringkasan: z.string().min(1),
  nomorReferensiPublik: z.string().nullable(),
  tanggalTerbit: z.string().nullable(),
  penerbit: z.string().nullable(),
  urlPreview: z.string().nullable(),
  urlUnduh: z.string().nullable(),
  izinPublikasi: z.boolean(),
  sensitif: z.boolean(),
  status: StatusPublikasiSchema,
});

export function loadPengaturanSitusJson(): PengaturanSitus {
  return PengaturanSitusSchema.parse(pengaturanSitusRaw);
}

export function loadLayananJson(): Layanan[] {
  return z
    .array(LayananSchema)
    .parse(layananRaw)
    .sort((a, b) => a.urutan - b.urutan);
}

export function loadPortofolioJson(): Portofolio[] {
  return z.array(PortofolioSchema).parse(portofolioRaw);
}

export function loadTaksonomiBeritaJson(): TaksonomiBerita {
  return TaksonomiBeritaSchema.parse(taksonomiBeritaRaw);
}

export function loadBeritaJson(): Berita[] {
  return z.array(BeritaSchema).parse(beritaRaw);
}

export function loadDokumenLegalJson(): DokumenLegalPublik[] {
  return z.array(DokumenLegalSchema).parse(dokumenLegalRaw);
}
