import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  LogOut,
  Users,
} from 'lucide-react';
import { Badge, Card, Modal } from '@/components';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import {
  buildGoogleMapsPointUrl,
  PRESENSI_TIPE_LABELS,
  STATUS_KERJA_LABELS,
} from '@/services/sales-logic';
import type { SalesPresensiRecord } from '@/types/blueprint';

export interface SalesPresensiViewProps {
  records: readonly SalesPresensiRecord[];
  /** Jika true, kolom nama sales tidak perlu link ke detail (karena sudah di halaman detail orang tersebut). */
  lockedSalesId?: string;
  emptyMessage?: string;
}

export function SalesPresensiView({
  records,
  lockedSalesId,
  emptyMessage = 'Belum ada catatan presensi sales yang sesuai filter.',
}: SalesPresensiViewProps) {
  const [previewRecord, setPreviewRecord] = useState<SalesPresensiRecord | null>(null);

  const summary = useMemo(() => {
    const masukIds = new Set<string>();
    const pulangIds = new Set<string>();
    let masukCount = 0;
    let pulangCount = 0;
    let izinCount = 0;

    for (const r of records) {
      if (r.tipe === 'masuk') {
        masukCount += 1;
        masukIds.add(r.userId);
      } else {
        pulangCount += 1;
        pulangIds.add(r.userId);
      }
      if (r.statusKerja === 'izin') {
        izinCount += 1;
      }
    }

    return {
      totalRecords: records.length,
      masukCount,
      pulangCount,
      izinCount,
      uniqueHadir: masukIds.size,
      uniquePulang: pulangIds.size,
    };
  }, [records]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Catatan</p>
            <Users className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {summary.totalRecords}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            {lockedSalesId ? 'Rekaman presensi aktif' : `${summary.uniqueHadir} personel hadir`}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Presensi Masuk</p>
            <CheckCircle2 className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-sukses)]">
            {summary.masukCount}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Check-in awal hari</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Presensi Pulang</p>
            <LogOut className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {summary.pulangCount}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Check-out akhir hari</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Izin / Dinas Luar</p>
            <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-amber-600">
            {summary.izinCount}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Status izin / dinas</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        {records.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            {emptyMessage}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="px-4 py-2.5 font-semibold">Foto</th>
                  <th className="px-4 py-2.5 font-semibold">Sales</th>
                  <th className="px-4 py-2.5 font-semibold">Waktu (WIB)</th>
                  <th className="px-4 py-2.5 font-semibold">Jenis & Status</th>
                  <th className="px-4 py-2.5 font-semibold">Titik Koordinat</th>
                  <th className="px-4 py-2.5 font-semibold">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {records.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--warna-permukaan-sekunder)]/50">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(item)}
                        aria-label={`Lihat bukti foto presensi ${item.userNama}`}
                        className="cursor-pointer overflow-hidden rounded-lg border border-[var(--warna-border)]"
                      >
                        <img
                          src={item.fotoUrl}
                          alt={`Foto ${item.userNama}`}
                          className="h-11 w-11 object-cover"
                        />
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      {lockedSalesId ? (
                        <p className="font-semibold text-[var(--warna-teks-utama)]">
                          {item.userNama}
                        </p>
                      ) : (
                        <Link
                          to={`/admin/sales/${encodeURIComponent(item.userId)}?tab=presensi`}
                          className="font-semibold text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          {item.userNama}
                        </Link>
                      )}
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        {item.userEmail}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                      {formatTanggalWaktuWib(item.timestampIso)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant={item.tipe === 'masuk' ? 'success' : 'accent'}>
                          {item.tipe === 'masuk' ? 'Masuk' : 'Pulang'}
                        </Badge>
                        <span className="text-[11px] text-[var(--warna-teks-muted)]">
                          {STATUS_KERJA_LABELS[item.statusKerja]}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[var(--warna-teks-utama)]">
                        {item.alamatRingkas || 'Lokasi GPS'}
                      </p>
                      <a
                        href={buildGoogleMapsPointUrl(item.latitude, item.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--warna-aksen-emas)] hover:underline tabular-nums"
                      >
                        <span>
                          {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                        </span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-2.5 text-[var(--warna-teks-muted)]">
                      {item.catatan || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(previewRecord)}
        onClose={() => setPreviewRecord(null)}
        title="Bukti Foto Presensi Sales"
        size="md"
      >
        {previewRecord && (
          <div className="space-y-3">
            <img
              src={previewRecord.fotoUrl}
              alt={`Foto presensi ${previewRecord.userNama}`}
              className="max-h-[60vh] w-full rounded-lg border border-[var(--warna-border)] object-contain"
            />
            <div className="space-y-1 text-xs text-[var(--warna-teks-sekunder)]">
              <p>
                <strong>{previewRecord.userNama}</strong> ({previewRecord.userEmail})
              </p>
              <p>
                {PRESENSI_TIPE_LABELS[previewRecord.tipe]} ·{' '}
                {STATUS_KERJA_LABELS[previewRecord.statusKerja]}
              </p>
              <p className="tabular-nums">{formatTanggalWaktuWib(previewRecord.timestampIso)}</p>
              <p className="tabular-nums">
                Koordinat: {previewRecord.latitude.toFixed(6)},{' '}
                {previewRecord.longitude.toFixed(6)}
                {previewRecord.accuracyMeters
                  ? ` (±${previewRecord.accuracyMeters} m)`
                  : ''}
              </p>
              {previewRecord.catatan && <p>Catatan: {previewRecord.catatan}</p>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
