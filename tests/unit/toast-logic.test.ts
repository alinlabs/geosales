import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  INITIAL_TOAST_QUEUE_STATE,
  TOAST_DEFAULT_DURATION_MS,
  TOAST_ERROR_DURATION_MS,
  TOAST_MAX_QUEUE,
  completeToastExit,
  computeToastTopOffset,
  enqueueToast,
  markToastEntered,
  normalizeToastItem,
  requestToastExit,
  resolveToastMediaKind,
  sanitizeToastImageUrl,
} from '../../src/lib/utilitas/toast-logic';

describe('sanitizeToastImageUrl', () => {
  it('allows relative paths, https, http, and blob URLs', () => {
    assert.equal(sanitizeToastImageUrl('/gambar/logo-gold.webp'), '/gambar/logo-gold.webp');
    assert.equal(
      sanitizeToastImageUrl('https://ik.imagekit.io/gmg/bukti-keuangan.webp'),
      'https://ik.imagekit.io/gmg/bukti-keuangan.webp',
    );
    assert.equal(sanitizeToastImageUrl('http://localhost:3000/a.png'), 'http://localhost:3000/a.png');
    assert.equal(sanitizeToastImageUrl('blob:http://localhost:3000/123'), 'blob:http://localhost:3000/123');
  });

  it('rejects javascript:, data:, and protocol-relative URLs', () => {
    assert.equal(sanitizeToastImageUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeToastImageUrl('data:image/svg+xml,<svg/>'), null);
    assert.equal(sanitizeToastImageUrl('//evil.example/x.png'), null);
    assert.equal(sanitizeToastImageUrl('   '), null);
  });
});

describe('resolveToastMediaKind', () => {
  it('prioritizes explicit mediaKind and safe imageUrl thumbnails', () => {
    assert.equal(
      resolveToastMediaKind({
        status: 'sukses',
        mediaKind: 'delete',
        imageUrl: 'https://ik.imagekit.io/gmg/foto.webp',
      }),
      'delete',
    );
    assert.equal(
      resolveToastMediaKind({
        status: 'sukses',
        imageUrl: 'https://ik.imagekit.io/gmg/bukti-keuangan.webp',
      }),
      'image',
    );
  });

  it('detects document and action kinds from mimeType, filename, and Indonesian copy', () => {
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', fileName: 'invoice-gmg.pdf' }),
      'pdf',
    );
    assert.equal(
      resolveToastMediaKind({
        status: 'sukses',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'excel',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', fileName: 'database-mitra.csv' }),
      'excel',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', fileName: 'proposal-penawaran.docx' }),
      'docs',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', fileName: 'deck-presentasi.pptx' }),
      'slide',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Catatan berhasil dihapus.' }),
      'delete',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Data berhasil diperbarui.' }),
      'update',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Catatan berhasil dihapus.' }),
      'delete',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Berkas berhasil diunggah ke cloud.' }),
      'upload',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Berhasil mengunduh cadangan.' }),
      'download',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Sinkronisasi D1 selesai.' }),
      'sync',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Profil berhasil diperbarui.' }),
      'update',
    );
    assert.equal(
      resolveToastMediaKind({ status: 'sukses', description: 'Transaksi baru berhasil disimpan.' }),
      'create',
    );
  });
});

describe('normalizeToastItem', () => {
  it('preserves both title and message as description when both are provided', () => {
    const item = normalizeToastItem(
      {
        status: 'sukses',
        title: 'CSV Mitra Diunduh',
        message: 'Berhasil mengunduh 12 data mitra (CSV).',
        fileName: 'database-mitra-gmg-2026-12-19.csv',
      },
      't-1',
    );
    assert.equal(item.title, 'CSV Mitra Diunduh');
    assert.equal(item.description, 'Berhasil mengunduh 12 data mitra (CSV).');
    assert.equal(item.mediaKind, 'excel');
    assert.equal(item.durationMs, TOAST_DEFAULT_DURATION_MS);
  });

  it('uses longer default duration for error and warning statuses', () => {
    const errItem = normalizeToastItem(
      { status: 'error', message: 'Gagal menyimpan perubahan.' },
      't-err',
    );
    assert.equal(errItem.title, 'Gagal Memproses');
    assert.equal(errItem.description, 'Gagal menyimpan perubahan.');
    assert.equal(errItem.durationMs, TOAST_ERROR_DURATION_MS);
  });
});

describe('sequential toast queue state machine', () => {
  it('forces the active toast to exit before entering the next queued toast', () => {
    const first = normalizeToastItem({ status: 'sukses', message: 'Pertama disimpan.' }, '1');
    const second = normalizeToastItem({ status: 'sukses', message: 'Kedua dihapus.' }, '2');
    const third = normalizeToastItem({ status: 'info', message: 'Ketiga sinkron.' }, '3');

    let state = enqueueToast(INITIAL_TOAST_QUEUE_STATE, first);
    assert.equal(state.active?.id, '1');
    assert.equal(state.phase, 'entering');
    assert.equal(state.queue.length, 0);

    state = markToastEntered(state);
    assert.equal(state.phase, 'visible');

    // Enqueueing second toast while first is visible MUST start exit first
    state = enqueueToast(state, second);
    assert.equal(state.active?.id, '1');
    assert.equal(state.phase, 'exiting');
    assert.deepEqual(state.queue.map((i) => i.id), ['2']);

    // Enqueueing third while first is already exiting appends cleanly
    state = enqueueToast(state, third);
    assert.equal(state.active?.id, '1');
    assert.equal(state.phase, 'exiting');
    assert.deepEqual(state.queue.map((i) => i.id), ['2', '3']);

    // Completing exit moves second toast into entering
    state = completeToastExit(state);
    assert.equal(state.active?.id, '2');
    assert.equal(state.phase, 'entering');
    assert.deepEqual(state.queue.map((i) => i.id), ['3']);

    // Dismissing active toast enters exiting, then transitions to third
    state = requestToastExit(state, '2');
    assert.equal(state.phase, 'exiting');
    state = completeToastExit(state);
    assert.equal(state.active?.id, '3');
    assert.equal(state.phase, 'entering');

    // Final exit resets cleanly to idle
    state = requestToastExit(state);
    state = completeToastExit(state);
    assert.deepEqual(state, INITIAL_TOAST_QUEUE_STATE);
  });

  it('caps queued items to TOAST_MAX_QUEUE keeping the newest items', () => {
    let state = enqueueToast(
      INITIAL_TOAST_QUEUE_STATE,
      normalizeToastItem({ status: 'info', message: '0' }, '0'),
    );
    state = markToastEntered(state);
    for (let i = 1; i <= TOAST_MAX_QUEUE + 3; i += 1) {
      state = enqueueToast(
        state,
        normalizeToastItem({ status: 'info', message: String(i) }, String(i)),
      );
    }
    assert.equal(state.queue.length, TOAST_MAX_QUEUE);
    assert.equal(state.queue[0]?.id, '4');
    assert.equal(state.queue[TOAST_MAX_QUEUE - 1]?.id, String(TOAST_MAX_QUEUE + 3));
  });
});

describe('computeToastTopOffset', () => {
  it('places toast below visible header with viewport-appropriate gap', () => {
    assert.equal(computeToastTopOffset(64, false), 76);
    assert.equal(computeToastTopOffset(56, true), 66);
  });

  it('clamps extreme header heights and falls back safely when no header is found', () => {
    assert.equal(computeToastTopOffset(240, false), 152);
    assert.equal(computeToastTopOffset(null, false), 16);
    assert.equal(computeToastTopOffset(null, true), 12);
    assert.equal(computeToastTopOffset(0, false), 16);
  });
});
