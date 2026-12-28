import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyFieldHint,
  normalizeInlineHint,
  parseFieldLabel,
} from '../../src/lib/utilitas/field-label.ts';

describe('field-label helper', () => {
  it('memisahkan akhiran (Opsional) dan (Wajib diisi) ke trailingMeta', () => {
    assert.deepEqual(parseFieldLabel('Perusahaan / Instansi (Opsional)'), {
      title: 'Perusahaan / Instansi',
      trailingMeta: 'Opsional',
    });

    assert.deepEqual(parseFieldLabel('Nomor NPWP (Wajib diisi)'), {
      title: 'Nomor NPWP',
      trailingMeta: 'Wajib diisi',
    });

    assert.deepEqual(parseFieldLabel('Website (Optional)'), {
      title: 'Website',
      trailingMeta: 'Optional',
    });

    assert.deepEqual(parseFieldLabel('Alamat (Required)'), {
      title: 'Alamat',
      trailingMeta: 'Required',
    });
  });

  it('membiarkan label biasa atau tanda kurung deskriptif tetap utuh', () => {
    assert.deepEqual(parseFieldLabel('Nama Lengkap'), {
      title: 'Nama Lengkap',
      trailingMeta: null,
    });

    assert.deepEqual(parseFieldLabel('Nominal (IDR)'), {
      title: 'Nominal (IDR)',
      trailingMeta: null,
    });

    assert.deepEqual(parseFieldLabel('Email Aktif', 'Wajib'), {
      title: 'Email Aktif',
      trailingMeta: 'Wajib',
    });

    assert.deepEqual(parseFieldLabel('Catatan (Opsional)', 'Max 200'), {
      title: 'Catatan',
      trailingMeta: 'Max 200',
    });

    assert.deepEqual(parseFieldLabel('   ', 'Opsional'), {
      title: '',
      trailingMeta: 'Opsional',
    });
  });

  it('mengklasifikasikan hint singkat sebagai inline dan deskripsi panjang sebagai tooltip', () => {
    assert.equal(classifyFieldHint(''), null);
    assert.equal(classifyFieldHint(null), null);
    assert.equal(classifyFieldHint('Minimal 8 karakter.'), 'inline');
    assert.equal(classifyFieldHint('Estimasi gross margin: 24%'), 'inline');

    assert.equal(
      classifyFieldHint(
        'Isi minimal email atau nomor telepon agar kami dapat menghubungi Anda.',
      ),
      'tooltip',
    );
    assert.equal(
      classifyFieldHint('Kalimat satu. Kalimat dua.'),
      'tooltip',
    );
    // Saat slot meta kanan sudah terisi (mis. Opsional / counter), hint masuk ke ikon "?".
    assert.equal(
      classifyFieldHint('Minimal 8 karakter.', 'Opsional'),
      'tooltip',
    );
  });

  it('menormalisasi tanda titik di akhir hint inline', () => {
    assert.equal(
      normalizeInlineHint('  Minimal 8 karakter.  '),
      'Minimal 8 karakter',
    );
    assert.equal(normalizeInlineHint('Opsional'), 'Opsional');
  });
});
