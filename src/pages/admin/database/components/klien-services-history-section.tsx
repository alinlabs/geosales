import { type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Alert, Button, Card, DateInput, Select, Textarea } from '@/components';
import { cn } from '@/lib/utilitas/cn';
import { formatMilestoneDate } from '@/services/local-portal-db';
import {
  PELANGGAN_HISTORY_KEGIATAN_OPTIONS,
  PELANGGAN_STATUS_OPTIONS,
  getPelangganHistoryKegiatanLabel,
  getPelangganStatusLabel,
  resolveOfferDateIso,
} from '@/services/pelanggan-logic';
import type {
  PelangganHistoryKegiatan,
  PelangganProjectKey,
  PelangganProjectProgressLog,
  PelangganProjectStatus,
} from '@/types/blueprint';
import { HistoryActionMenu } from './klien-services-section';

const RESPON_STATUS_TONE: Record<PelangganProjectStatus, string> = {
  belum: 'text-[var(--warna-teks-muted)]',
  ditawarkan: 'text-[var(--warna-info)]',
  proses: 'text-[var(--warna-peringatan)]',
  disetujui: 'text-[var(--warna-sukses)]',
  ditolak: 'text-[var(--warna-error)]',
};

export interface KlienServicesHistorySectionProps {
  baseId: string;
  activeKey: PelangganProjectKey;
  activeColLabel: string;
  canWrite: boolean;
  addingOffer: boolean;
  editingLogId: string | null;
  savingOffer: boolean;
  offerError: string | null;
  tanggalPenawaran: string;
  offerKegiatan: PelangganHistoryKegiatan;
  offerStatus: PelangganProjectStatus;
  offerDetail: string;
  offerRespon: string;
  historyLogs: PelangganProjectProgressLog[];
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  onTanggalChange: (iso: string) => void;
  onKegiatanChange: (val: PelangganHistoryKegiatan) => void;
  onStatusChange: (val: PelangganProjectStatus) => void;
  onDetailChange: (val: string) => void;
  onResponChange: (val: string) => void;
  onOpenAdd: () => void;
  onOpenEdit: (log: PelangganProjectProgressLog) => void;
  onOpenDelete: (log: PelangganProjectProgressLog) => void;
}

export function KlienServicesHistorySection({
  baseId,
  activeKey,
  activeColLabel,
  canWrite,
  addingOffer,
  editingLogId,
  savingOffer,
  offerError,
  tanggalPenawaran,
  offerKegiatan,
  offerStatus,
  offerDetail,
  offerRespon,
  historyLogs,
  onSubmit,
  onCancel,
  onTanggalChange,
  onKegiatanChange,
  onStatusChange,
  onDetailChange,
  onResponChange,
  onOpenAdd,
  onOpenEdit,
  onOpenDelete,
}: KlienServicesHistorySectionProps) {
  return (
        <section
          aria-labelledby={`${baseId}-history-heading`}
          data-testid="klien-history-penawaran"
          className="space-y-3"
        >
          {addingOffer && canWrite ? (
            <form
              onSubmit={onSubmit}
              className="space-y-3"
              data-testid="form-history-penawaran"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                  id={`${baseId}-history-heading`}
                  className="text-base font-semibold text-[var(--warna-teks-utama)]"
                >
                  {editingLogId ? 'Edit History' : 'Tambah History'}
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onCancel}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={savingOffer}
                    data-testid="btn-simpan-history-penawaran"
                  >
                    Simpan
                  </Button>
                </div>
              </div>
              <Card className="p-5 sm:p-6 space-y-4">
                {offerError && <Alert variant="error">{offerError}</Alert>}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <DateInput
                    label="Tanggal"
                    name="tanggalPenawaran"
                    value={tanggalPenawaran}
                    onValueChange={onTanggalChange}
                  />
                  <Select
                    label="Kegiatan"
                    name="kegiatanHistory"
                    value={offerKegiatan}
                    onChange={(e) =>
                      onKegiatanChange(e.target.value as PelangganHistoryKegiatan)
                    }
                    options={PELANGGAN_HISTORY_KEGIATAN_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                    }))}
                  />
                  <Select
                    label="Status Respon"
                    name="statusRespon"
                    value={offerStatus}
                    onChange={(e) =>
                      onStatusChange(e.target.value as PelangganProjectStatus)
                    }
                    options={PELANGGAN_STATUS_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                    }))}
                  />
                </div>
                <Textarea
                  label="Keterangan"
                  name="detailPenawaran"
                  required
                  rows={2}
                  value={offerDetail}
                  onChange={(e) => onDetailChange(e.target.value)}
                  placeholder={`Contoh: Meeting pembahasan kebutuhan ${activeColLabel} / mengirim proposal beserta rincian harga...`}
                />
                <Textarea
                  label="Respon Klien"
                  name="responPenawaran"
                  rows={2}
                  value={offerRespon}
                  onChange={(e) => onResponChange(e.target.value)}
                  placeholder="Contoh: Tertarik lanjut demo minggu depan..."
                />
              </Card>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id={`${baseId}-history-heading`}
                className="text-base font-semibold text-[var(--warna-teks-utama)]"
              >
                History
              </h2>
              {canWrite && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenAdd}
                  data-testid="btn-tambah-history-penawaran"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>History</span>
                </Button>
              )}
            </div>
          )}

          {historyLogs.length === 0 ? (
            !addingOffer && (
              <Card
                className="p-5 sm:p-6"
                data-testid="klien-history-empty-card"
              >
                <p className="text-xs text-[var(--warna-teks-muted)]">
                  Belum ada riwayat aktivitas untuk layanan {activeColLabel}.
                </p>
              </Card>
            )
          ) : (
            <div
              className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
              data-testid="klien-history-table-card"
            >
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th
                      scope="col"
                      className="w-32 px-4 py-3 font-semibold whitespace-nowrap"
                    >
                      Tanggal
                    </th>
                    <th
                      scope="col"
                      className="w-36 px-4 py-3 font-semibold whitespace-nowrap"
                    >
                      Kegiatan
                    </th>
                    <th
                      scope="col"
                      className="min-w-[280px] px-4 py-3 font-semibold"
                    >
                      Keterangan
                    </th>
                    <th
                      scope="col"
                      className="w-52 px-4 py-3 font-semibold"
                    >
                      Respon
                    </th>
                    {canWrite && (
                      <th
                        scope="col"
                        className="w-14 px-3 py-3 text-center font-semibold whitespace-nowrap"
                      >
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {historyLogs.map((log, rowIndex) => {
                    const offerDateIso = resolveOfferDateIso(log);
                    const formattedDate = offerDateIso
                      ? formatMilestoneDate(offerDateIso)
                      : '-';
                    const kegiatanLabel = getPelangganHistoryKegiatanLabel(
                      log.kegiatan,
                    );
                    return (
                      <tr
                        key={log.id}
                        data-testid={`history-row-${activeKey}`}
                        className="border-b border-[var(--warna-border)] last:border-b-0 transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                      >
                        <td className="px-4 py-3 align-top tabular-nums whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                          {formattedDate}
                        </td>
                        <td className="px-4 py-3 align-top font-medium whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {kegiatanLabel}
                        </td>
                        <td className="px-4 py-3 align-top text-[var(--warna-teks-utama)] leading-relaxed break-words">
                          {log.detail}
                        </td>
                        <td className="px-4 py-3 align-top leading-relaxed break-words">
                          <span
                            className={cn(
                              'block font-semibold',
                              RESPON_STATUS_TONE[log.status],
                            )}
                          >
                            {getPelangganStatusLabel(log.status)}
                          </span>
                          {log.respon && (
                            <p className="mt-0.5 text-[var(--warna-teks-sekunder)]">
                              {log.respon}
                            </p>
                          )}
                        </td>
                        {canWrite && (
                          <td className="px-3 py-2 align-top text-center">
                            <HistoryActionMenu
                              rowLabel={`riwayat ${formattedDate}`}
                              testId={`history-action-btn-${activeKey}-${rowIndex}`}
                              onEdit={() => onOpenEdit(log)}
                              onDelete={() => onOpenDelete(log)}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
  );
}
