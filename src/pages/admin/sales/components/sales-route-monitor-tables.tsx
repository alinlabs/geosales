import { ExternalLink, MapPin, MessageSquareText } from 'lucide-react';
import { Badge, Button, Card, Modal, Select, Textarea } from '@/components';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import { formatDurasiKerja } from '@/services/sales-logic';
import type { GpsRoutePreferences } from '@/lib/utilitas/portal-preferences';
import type {
  SalesDelayExplanationRecord,
  SalesDelayReasonCategory,
} from '@/types/blueprint';

export interface DelayModalState {
  legKey: string;
  legLabel: string;
  estimatedMinutes: number;
  actualMinutes: number;
  diffMinutes: number;
  reasonCategory: SalesDelayReasonCategory;
  note: string;
}

export interface SalesRouteMonitorTablesProps {
  routeAnalysis: {
    trafficSegments: Array<{
      id: string;
      startIso: string;
      endIso: string;
      durasiMenit: number;
      jarakMeter: number;
      avgSpeedKmh: number;
      startLat: number;
      startLon: number;
      endLat: number;
      endLon: number;
    }>;
  };
  gpsPrefs: GpsRoutePreferences;
  timeComparison: {
    totalEstimatedMinutes: number;
    totalActualMinutes: number;
    totalDiffMinutes: number;
    isTotalLate: boolean;
    totalAutoIndicator: string;
    legs: Array<{
      legKey: string;
      legLabel: string;
      estimatedMinutes: number;
      actualMinutes: number;
      diffMinutes: number;
      isLate: boolean;
      autoIndicator: string;
    }>;
  };
  activeExplanationByKey: Map<string, SalesDelayExplanationRecord>;
  filterTanggal: string;
  todayIso: string;
  delayModal: DelayModalState | null;
  setDelayModal: (val: DelayModalState | null | ((prev: DelayModalState | null) => DelayModalState | null)) => void;
  setFocusedLocation: (loc: { lat: number; lon: number; label?: string; token: number }) => void;
  handleSaveAdminDelayNote: () => void;
  DELAY_REASON_LABELS: Record<SalesDelayReasonCategory, string>;
}

export function SalesRouteMonitorTables({
  routeAnalysis,
  gpsPrefs,
  timeComparison,
  activeExplanationByKey,
  filterTanggal,
  todayIso,
  delayModal,
  setDelayModal,
  setFocusedLocation,
  handleSaveAdminDelayNote,
  DELAY_REASON_LABELS,
}: SalesRouteMonitorTablesProps) {
  return (
    <>
      {routeAnalysis.trafficSegments.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--warna-border)] px-4 py-3">
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Riwayat Segmen Macet / Bergerak Lambat ({routeAnalysis.trafficSegments.length})
            </h2>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Teridentifikasi bergerak lambat (≤ {gpsPrefs.trafficMaxSpeedKmh} km/jam) dan tidak diklasifikasikan sebagai titik diam mangkir.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Rentang Waktu (WIB)</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Durasi</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Jarak</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Kec. Rata-rata</th>
                  <th className="px-4 py-2.5 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {routeAnalysis.trafficSegments.map((seg, idx) => (
                  <tr key={seg.id} className="hover:bg-[var(--warna-permukaan-sekunder)]/40">
                    <td className="px-4 py-2.5 font-semibold">{idx + 1}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                      {formatTanggalWaktuWib(seg.startIso)} – {formatTanggalWaktuWib(seg.endIso)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-red-600">
                      {formatDurasiKerja(seg.durasiMenit)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{seg.jarakMeter} m</td>
                    <td className="px-4 py-2.5 text-right">
                      {seg.avgSpeedKmh.toFixed(1).replace('.', ',')} km/jam
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFocusedLocation({
                            lat: (seg.startLat + seg.endLat) / 2,
                            lon: (seg.startLon + seg.endLon) / 2,
                            label: 'Segmen Macet',
                            token: Date.now(),
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--warna-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:border-red-600 hover:text-red-600"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>Lihat di Peta</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Perbandingan Estimasi vs Real */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--warna-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Perbandingan Waktu Tempuh & Alasan Keterlambatan
            </h2>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Acuan kecepatan normal {gpsPrefs.normalAvgSpeedKmh} km/jam · toleransi terlambat +{gpsPrefs.delayToleranceMinutes} menit.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const existing = activeExplanationByKey.get('total');
              setDelayModal({
                legKey: 'total',
                legLabel: `Total Rute (${filterTanggal || todayIso})`,
                estimatedMinutes: timeComparison.totalEstimatedMinutes,
                actualMinutes: timeComparison.totalActualMinutes,
                diffMinutes: timeComparison.totalDiffMinutes,
                reasonCategory:
                  existing?.reasonCategory ??
                  (timeComparison.totalAutoIndicator === 'macet' ? 'macet' : 'lainnya'),
                note: existing?.note ?? '',
              });
            }}
          >
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Catat Alasan Rute</span>
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                <th className="px-4 py-2.5 font-semibold">Segmen / Rute</th>
                <th className="px-4 py-2.5 text-right font-semibold">Estimasi</th>
                <th className="px-4 py-2.5 text-right font-semibold">Real</th>
                <th className="px-4 py-2.5 text-right font-semibold">Selisih</th>
                <th className="px-4 py-2.5 font-semibold">Indikasi Sistem</th>
                <th className="px-4 py-2.5 font-semibold">Alasan Sales / Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--warna-border)]">
              {[
                {
                  legKey: 'total',
                  legLabel: 'Total Perjalanan Harian',
                  estimatedMinutes: timeComparison.totalEstimatedMinutes,
                  actualMinutes: timeComparison.totalActualMinutes,
                  diffMinutes: timeComparison.totalDiffMinutes,
                  isLate: timeComparison.isTotalLate,
                  autoIndicator: timeComparison.totalAutoIndicator,
                },
                ...timeComparison.legs,
              ].map((row) => {
                const explanation = activeExplanationByKey.get(row.legKey);
                return (
                  <tr key={row.legKey} className="hover:bg-[var(--warna-permukaan-sekunder)]/40">
                    <td className="px-4 py-2.5 font-medium text-[var(--warna-teks-utama)]">
                      {row.legLabel}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {formatDurasiKerja(row.estimatedMinutes)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {row.actualMinutes > 0 ? formatDurasiKerja(row.actualMinutes) : '-'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold ${
                        row.isLate ? 'text-[var(--warna-error)]' : 'text-[var(--warna-sukses)]'
                      }`}
                    >
                      {row.actualMinutes > 0
                        ? `${row.diffMinutes > 0 ? '+' : ''}${row.diffMinutes} mnt`
                        : '-'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          row.autoIndicator === 'mangkir'
                            ? 'danger'
                            : row.autoIndicator === 'macet' ||
                                row.autoIndicator === 'perlu_penjelasan'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {row.autoIndicator === 'mangkir'
                          ? 'Mangkir / Diam'
                          : row.autoIndicator === 'macet'
                            ? 'Terindikasi Macet'
                            : row.autoIndicator === 'perlu_penjelasan'
                              ? 'Perlu Alasan'
                              : 'Tepat Waktu'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 text-[11px] text-[var(--warna-teks-sekunder)]">
                          {explanation ? (
                            <>
                              <span className="font-semibold text-[var(--warna-teks-utama)]">
                                {DELAY_REASON_LABELS[explanation.reasonCategory]}
                              </span>
                              {explanation.note ? ` — ${explanation.note}` : ''}
                              <span className="ml-1 text-[var(--warna-teks-muted)]">
                                ({explanation.submittedByRole === 'sales' ? 'Sales' : 'Admin'})
                              </span>
                            </>
                          ) : (
                            <span className="text-[var(--warna-teks-muted)]">
                              Belum ada penjelasan
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDelayModal({
                              legKey: row.legKey,
                              legLabel: row.legLabel,
                              estimatedMinutes: row.estimatedMinutes,
                              actualMinutes: row.actualMinutes,
                              diffMinutes: row.diffMinutes,
                              reasonCategory:
                                explanation?.reasonCategory ??
                                (row.autoIndicator === 'macet' ? 'macet' : 'lainnya'),
                              note: explanation?.note ?? '',
                            })
                          }
                          className="cursor-pointer rounded border border-[var(--warna-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
                        >
                          {explanation ? 'Ubah' : 'Catat'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(delayModal)}
        onClose={() => setDelayModal(null)}
        title="Alasan Keterlambatan Rute"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDelayModal(null)}>
              Batal
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSaveAdminDelayNote}>
              Simpan Catatan
            </Button>
          </div>
        }
      >
        {delayModal && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 p-3 text-xs">
              <p className="font-semibold text-[var(--warna-teks-utama)]">{delayModal.legLabel}</p>
              <p className="mt-0.5 text-[var(--warna-teks-muted)] tabular-nums">
                Estimasi {formatDurasiKerja(delayModal.estimatedMinutes)} · Real{' '}
                {delayModal.actualMinutes > 0 ? formatDurasiKerja(delayModal.actualMinutes) : '-'}
              </p>
            </div>
            <Select
              label="Kategori Alasan"
              value={delayModal.reasonCategory}
              onChange={(e) =>
                setDelayModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        reasonCategory: e.target.value as SalesDelayReasonCategory,
                      }
                    : null,
                )
              }
              options={[
                { value: 'macet', label: DELAY_REASON_LABELS.macet },
                { value: 'cuaca', label: DELAY_REASON_LABELS.cuaca },
                { value: 'menunggu_klien', label: DELAY_REASON_LABELS.menunggu_klien },
                { value: 'kendala_kendaraan', label: DELAY_REASON_LABELS.kendala_kendaraan },
                { value: 'lainnya', label: DELAY_REASON_LABELS.lainnya },
              ]}
            />
            <Textarea
              label="Penjelasan Tambahan"
              rows={3}
              placeholder="Contoh: Macet parah di Tol Cikampek KM 18 akibat kecelakaan truk..."
              value={delayModal.note}
              onChange={(e) =>
                setDelayModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
              }
            />
          </div>
        )}
      </Modal>
    </>
  );
}
