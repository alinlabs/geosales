import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDokumenLegalJson } from '../../src/data/loader.ts';
import { sanitizeDocumentUrl } from '../../src/lib/validasi/safe-url.ts';
import {
  filterDokumenLegalPublik,
  getRepository,
} from '../../src/services/repository.ts';
import type { DokumenLegalPublik } from '../../src/types/domain.ts';

test('dokumen legal JSON sementara kosong agar tidak memuat nomor atau berkas sensitif rekaan', async () => {
  assert.deepEqual(loadDokumenLegalJson(), []);
  const repo = getRepository();
  assert.deepEqual(await repo.listDokumenLegalPublik(), []);
  assert.equal(await repo.getDokumenLegalBySlug('apa-saja'), null);
});

test('filterDokumenLegalPublik menolak dokumen sensitif, draft, atau yang belum berizin publikasi', () => {
  const sample: DokumenLegalPublik[] = [
    {
      id: 'd1',
      slug: 'nib-sensitif',
      judul: 'Dokumen Sensitif Internal',
      jenisDokumen: 'Perizinan',
      ringkasan: 'Tidak boleh tampil publik.',
      nomorReferensiPublik: null,
      tanggalTerbit: null,
      penerbit: null,
      urlPreview: '/dokumen/rahasia.pdf',
      urlUnduh: '/dokumen/rahasia.pdf',
      izinPublikasi: true,
      sensitif: true,
      status: 'published',
    },
    {
      id: 'd2',
      slug: 'akta-tanpa-izin',
      judul: 'Dokumen Tanpa Izin',
      jenisDokumen: 'Akta',
      ringkasan: 'Belum disetujui.',
      nomorReferensiPublik: null,
      tanggalTerbit: null,
      penerbit: null,
      urlPreview: null,
      urlUnduh: null,
      izinPublikasi: false,
      sensitif: false,
      status: 'published',
    },
    {
      id: 'd3',
      slug: 'draf-legal',
      judul: 'Dokumen Draft',
      jenisDokumen: 'Sertifikat',
      ringkasan: 'Masih draft.',
      nomorReferensiPublik: null,
      tanggalTerbit: null,
      penerbit: null,
      urlPreview: null,
      urlUnduh: null,
      izinPublikasi: true,
      sensitif: false,
      status: 'draft',
    },
    {
      id: 'd4',
      slug: 'profil-perusahaan-publik',
      judul: 'Profil Legalitas Ringkas Terverifikasi',
      jenisDokumen: 'Dokumen Publik',
      ringkasan: 'Disetujui untuk akses publik.',
      nomorReferensiPublik: 'REF-PUBLIK-01',
      tanggalTerbit: '2025-01-10',
      penerbit: 'Manajemen GMG',
      urlPreview: 'https://assets.pt-gmg.com/legal/profil-publik.pdf',
      urlUnduh: 'https://assets.pt-gmg.com/legal/profil-publik.pdf',
      izinPublikasi: true,
      sensitif: false,
      status: 'published',
    },
  ];

  const allowed = filterDokumenLegalPublik(sample);
  assert.equal(allowed.length, 1);
  assert.equal(allowed[0]?.slug, 'profil-perusahaan-publik');
});

test('sanitizeDocumentUrl hanya mengizinkan path relatif tunggal atau URL HTTPS sah', () => {
  assert.equal(
    sanitizeDocumentUrl('https://assets.pt-gmg.com/legal/profil.pdf'),
    'https://assets.pt-gmg.com/legal/profil.pdf',
  );
  assert.equal(sanitizeDocumentUrl('/dokumen/profil.pdf'), '/dokumen/profil.pdf');

  assert.equal(sanitizeDocumentUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeDocumentUrl('data:text/html,<script>'), null);
  assert.equal(sanitizeDocumentUrl('http://insecure.example.com/a.pdf'), null);
  assert.equal(sanitizeDocumentUrl('//evil.example.com/a.pdf'), null);
  assert.equal(sanitizeDocumentUrl(null), null);
});
