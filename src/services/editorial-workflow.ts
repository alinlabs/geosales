import type { Berita, PeranAdmin, StatusPublikasi } from '@/types/domain';

export const URUTAN_STATUS_EDITORIAL: readonly StatusPublikasi[] = [
  'draft',
  'in_review',
  'approved',
  'scheduled',
  'published',
  'archived',
];

const TRANSISI_DIIZINKAN: Record<StatusPublikasi, readonly StatusPublikasi[]> = {
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'approved', 'archived'],
  approved: ['in_review', 'scheduled', 'published', 'archived'],
  scheduled: ['approved', 'published', 'draft', 'archived'],
  published: ['archived', 'draft'],
  archived: ['draft'],
};

const PERAN_PER_TRANSISI: Record<string, readonly PeranAdmin[]> = {
  'draft->in_review': ['editor', 'admin', 'super_admin', 'developer'],
  'draft->archived': ['editor', 'admin', 'super_admin', 'developer'],
  'in_review->draft': ['editor', 'admin', 'super_admin', 'developer'],
  'in_review->approved': ['admin', 'super_admin', 'developer'],
  'in_review->archived': ['admin', 'super_admin', 'developer'],
  'approved->in_review': ['editor', 'admin', 'super_admin', 'developer'],
  'approved->scheduled': ['admin', 'super_admin', 'developer'],
  'approved->published': ['admin', 'super_admin', 'developer'],
  'approved->archived': ['admin', 'super_admin', 'developer'],
  'scheduled->approved': ['admin', 'super_admin', 'developer'],
  'scheduled->published': ['admin', 'super_admin', 'developer'],
  'scheduled->draft': ['admin', 'super_admin', 'developer'],
  'scheduled->archived': ['admin', 'super_admin', 'developer'],
  'published->archived': ['admin', 'super_admin', 'developer'],
  'published->draft': ['admin', 'super_admin', 'developer'],
  'archived->draft': ['editor', 'admin', 'super_admin', 'developer'],
};

export interface HasilValidasiEditorial {
  diizinkan: boolean;
  alasan?: string;
}

export function validatePublishReadiness(
  artikel: Partial<Berita>,
  targetStatus: StatusPublikasi,
): string[] {
  const masalah: string[] = [];

  if (
    targetStatus === 'approved' ||
    targetStatus === 'scheduled' ||
    targetStatus === 'published'
  ) {
    if (!artikel.judul?.trim()) masalah.push('Judul artikel wajib diisi.');
    if (!artikel.slug?.trim()) masalah.push('Slug URL artikel wajib diisi.');
    if (!artikel.ringkasan?.trim())
      masalah.push('Ringkasan (excerpt) wajib diisi.');
    if (!artikel.isi?.trim() || artikel.isi.trim().length < 120) {
      masalah.push('Isi artikel minimal 120 karakter sebelum ditayangkan.');
    }
    if (!artikel.kategoriSlug?.trim()) {
      masalah.push('Kategori berita wajib dipilih.');
    }
    if (!artikel.penulis?.trim()) {
      masalah.push('Nama penulis wajib dicantumkan.');
    }
    if (!artikel.seoTitle?.trim() || !artikel.seoDescription?.trim()) {
      masalah.push('SEO title dan SEO description wajib dilengkapi.');
    }
    if (artikel.gambarUtamaUrl && !artikel.gambarAlt?.trim()) {
      masalah.push('Gambar utama wajib memiliki teks alternatif (alt text).');
    }
  }

  if (targetStatus === 'published') {
    if (!artikel.editor?.trim()) {
      masalah.push('Nama editor peninjau wajib terisi sebelum publish.');
    }
    if (!artikel.tanggalPublikasi?.trim()) {
      masalah.push('Tanggal publikasi wajib ditetapkan saat status published.');
    }
  }

  if (targetStatus === 'scheduled' && !artikel.tanggalTerjadwal?.trim()) {
    masalah.push('Tanggal penjadwalan wajib diisi saat status scheduled.');
  }

  return masalah;
}

export function canTransitionBeritaStatus(params: {
  peran: PeranAdmin;
  dari: StatusPublikasi;
  ke: StatusPublikasi;
  artikel?: Partial<Berita>;
}): HasilValidasiEditorial {
  const { peran, dari, ke, artikel } = params;

  if (peran === 'viewer') {
    return {
      diizinkan: false,
      alasan: 'Peran viewer hanya memiliki akses baca dan tidak boleh mengubah status.',
    };
  }

  if (dari === ke) {
    return { diizinkan: true };
  }

  const nextOptions = TRANSISI_DIIZINKAN[dari] ?? [];
  if (!nextOptions.includes(ke)) {
    return {
      diizinkan: false,
      alasan: `Transisi status dari "${dari}" ke "${ke}" tidak valid dalam alur editorial.`,
    };
  }

  const key = `${dari}->${ke}`;
  const allowedRoles = PERAN_PER_TRANSISI[key] ?? [];
  if (!allowedRoles.includes(peran)) {
    return {
      diizinkan: false,
      alasan: `Peran "${peran}" tidak berwenang melakukan transisi "${key}". Diperlukan persetujuan admin atau super_admin.`,
    };
  }

  if (artikel) {
    const masalah = validatePublishReadiness(artikel, ke);
    if (masalah.length > 0) {
      return {
        diizinkan: false,
        alasan: masalah.join(' '),
      };
    }
  }

  return { diizinkan: true };
}
