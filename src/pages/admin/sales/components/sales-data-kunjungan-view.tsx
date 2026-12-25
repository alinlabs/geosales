import { useState } from 'react';
import { Link } from 'react-router';
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  MapPin,
} from 'lucide-react';
import { Badge, Card, Modal } from '@/components';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import {
  buildGoogleMapsPointUrl,
  isValidLatitudeLongitude,
  VISIT_STATUS_LABELS,
} from '@/services/sales-logic';
import type {
  CrmRecord,
  PricingRequestRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

export interface SalesDataKunjunganViewProps {
  visits: readonly SalesVisitRecord[];
  crmRecords?: readonly CrmRecord[];
  pricingRequests?: readonly PricingRequestRecord[];
  lockedSalesId?: string;
}

const PRICING_STATUS_LABEL: Record<PricingRequestRecord['status'], string> = {
  pending_approval: 'Menunggu Approval',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

export function SalesDataKunjunganView({
  visits,
  crmRecords = [],
  pricingRequests = [],
  lockedSalesId,
}: SalesDataKunjunganViewProps) {
  const [photoPreview, setPhotoPreview] = useState<SalesVisitRecord | null>(null);
  const selesaiCount = visits.filter((v) => v.status === 'selesai').length;
  const activeVisitCount = visits.filter((v) => v.status === 'check_in').length;
  const totalEstimasiJuta = crmRecords.reduce(
    (sum, r) => sum + (Number.isFinite(r.estimasiNilaiJutaRp) ? r.estimasiNilaiJutaRp : 0),
    0,
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Log Kunjungan</p>
            <ClipboardList className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {visits.length}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            {selesaiCount} selesai · {activeVisitCount} berlangsung
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Tingkat Penyelesaian</p>
            <CheckCircle2 className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-sukses)]">
            {visits.length > 0 ? `${Math.round((selesaiCount / visits.length) * 100)}%` : '—'}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Dari jadwal terdaftar</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Prospek / Klien CRM</p>
            <Briefcase className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {crmRecords.length}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            {totalEstimasiJuta > 0
              ? `Est. Rp ${totalEstimasiJuta.toLocaleString('id-ID')} Juta`
              : 'Pipeline komersial'}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Pengajuan Harga</p>
            <FileText className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {pricingRequests.length}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Penawaran yang diajukan</p>
        </Card>
      </div>

      {/* Tabel Log Kunjungan */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--warna-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Log Kunjungan Klien ({visits.length})
            </h2>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Jadwal kunjungan, waktu check-in/out, lokasi koordinat, dan catatan hasil lapangan.
            </p>
          </div>
        </div>
        {visits.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            Belum ada log kunjungan yang tercatat untuk filter ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                  {!lockedSalesId && <th className="px-4 py-2.5 font-semibold">Sales</th>}
                  <th className="px-4 py-2.5 font-semibold">Klien / Lokasi</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Check-in / Out</th>
                  <th className="px-4 py-2.5 font-semibold">Foto</th>
                  <th className="px-4 py-2.5 font-semibold">Hasil Kunjungan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {visits.map((visit) => (
                  <tr key={visit.id} className="hover:bg-[var(--warna-permukaan-sekunder)]/50">
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                      {visit.jadwalTanggal}
                      <div className="text-[11px] text-[var(--warna-teks-muted)]">
                        #{visit.urutan} · {visit.jamRencana} WIB
                      </div>
                    </td>
                    {!lockedSalesId && (
                      <td className="px-4 py-2.5 font-medium text-[var(--warna-teks-utama)]">
                        <Link
                          to={`/admin/sales/${encodeURIComponent(visit.userId)}?tab=data`}
                          className="hover:text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          {visit.userNama}
                        </Link>
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[var(--warna-teks-utama)]">
                        {visit.klienNama}
                      </p>
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        {visit.alamat || '-'}
                      </p>
                      {isValidLatitudeLongitude(visit.latitude, visit.longitude) && (
                        <a
                          href={buildGoogleMapsPointUrl(visit.latitude!, visit.longitude!)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>Lihat Peta</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          visit.status === 'selesai'
                            ? 'success'
                            : visit.status === 'check_in'
                              ? 'warning'
                              : visit.status === 'batal'
                                ? 'danger'
                                : 'default'
                        }
                      >
                        {VISIT_STATUS_LABELS[visit.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-[var(--warna-teks-muted)] whitespace-nowrap tabular-nums">
                      <div>
                        In: {visit.checkInAtIso ? formatTanggalWaktuWib(visit.checkInAtIso) : '-'}
                      </div>
                      <div>
                        Out: {visit.checkOutAtIso ? formatTanggalWaktuWib(visit.checkOutAtIso) : '-'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {visit.fotoUrl ? (
                        <button
                          type="button"
                          onClick={() => setPhotoPreview(visit)}
                          className="group inline-flex items-center gap-1.5 rounded-md border border-[var(--warna-border)] p-1 text-[11px] text-[var(--warna-aksen-emas)] hover:border-[var(--warna-aksen-emas)]"
                          title="Lihat foto dokumentasi kunjungan"
                        >
                          <img
                            src={visit.fotoUrl}
                            alt={`Dokumentasi ${visit.klienNama}`}
                            className="h-8 w-11 rounded object-cover"
                          />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--warna-teks-muted)]">
                          <ImageIcon className="h-3 w-3" aria-hidden="true" />
                          <span>—</span>
                        </span>
                      )}
                    </td>
                    <td className="max-w-[260px] px-4 py-2.5 text-[var(--warna-teks-sekunder)]">
                      {visit.hasilKunjungan || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Data CRM & Pengajuan Harga Sales */}
      {(crmRecords.length > 0 || pricingRequests.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--warna-border)] px-4 py-3">
              <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Data Klien & Prospek CRM ({crmRecords.length})
              </h3>
              <Link
                to="/admin/database?tab=klien"
                className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
              >
                Buka Database
              </Link>
            </div>
            {crmRecords.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--warna-teks-muted)]">
                Belum ada entitas CRM yang ditambahkan sales ini.
              </p>
            ) : (
              <div className="divide-y divide-[var(--warna-border)]">
                {crmRecords.slice(0, 8).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--warna-teks-utama)]">
                        {rec.namaEntitas}
                      </p>
                      <p className="truncate text-[11px] text-[var(--warna-teks-muted)]">
                        {rec.industri} · {rec.kotaProvinsi}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-semibold text-[var(--warna-teks-utama)]">
                        Rp {rec.estimasiNilaiJutaRp.toLocaleString('id-ID')} Jt
                      </p>
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        {rec.statusPipeline}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--warna-border)] px-4 py-3">
              <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Pengajuan Penawaran Harga ({pricingRequests.length})
              </h3>
              <Link
                to="/admin/penawaran"
                className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
              >
                Buka Penawaran
              </Link>
            </div>
            {pricingRequests.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--warna-teks-muted)]">
                Belum ada pengajuan harga dari sales ini.
              </p>
            ) : (
              <div className="divide-y divide-[var(--warna-border)]">
                {pricingRequests.slice(0, 8).map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--warna-teks-utama)]">
                        {req.namaKlien}
                      </p>
                      <p className="truncate text-[11px] text-[var(--warna-teks-muted)]">
                        {req.nomorReferensi} · {req.judulProyek}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <Badge
                        variant={
                          req.status === 'approved'
                            ? 'success'
                            : req.status === 'rejected'
                              ? 'danger'
                              : 'accent'
                        }
                      >
                        {PRICING_STATUS_LABEL[req.status]}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title={`Dokumentasi Kunjungan · ${photoPreview?.klienNama ?? ''}`}
        size="md"
      >
        {photoPreview?.fotoUrl && (
          <div className="space-y-3">
            <img
              src={photoPreview.fotoUrl}
              alt={`Foto kunjungan ${photoPreview.klienNama}`}
              className="max-h-[420px] w-full rounded-lg border border-[var(--warna-border)] object-cover"
            />
            <div className="space-y-1 text-xs text-[var(--warna-teks-muted)]">
              <p>
                Sales: <strong className="text-[var(--warna-teks-utama)]">{photoPreview.userNama}</strong> ·{' '}
                {photoPreview.jadwalTanggal} ({photoPreview.jamRencana} WIB)
              </p>
              {photoPreview.hasilKunjungan && (
                <p className="text-[var(--warna-teks-sekunder)]">{photoPreview.hasilKunjungan}</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
