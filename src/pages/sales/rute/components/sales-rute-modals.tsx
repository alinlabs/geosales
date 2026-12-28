import { Button, Input, Modal, Select, Textarea } from '@/components';
import { formatDurasiKerja } from '@/services/sales-logic';
import type { GpsRoutePreferences } from '@/lib/utilitas/portal-preferences';
import type { SalesDelayReasonCategory, SalesVisitRecord } from '@/types/blueprint';

export interface SalesRuteModalsProps {
  addModalOpen: boolean;
  setAddModalOpen: (v: boolean) => void;
  selectedPinId: string;
  handleSelectPin: (id: string) => void;
  pins: Array<{ id: string; namaLokasi: string; kotaProvinsi: string }>;
  tipeCheckpoint: 'existing_client' | 'new_customer';
  setTipeCheckpoint: (v: 'existing_client' | 'new_customer') => void;
  gpsPrefs: GpsRoutePreferences;
  klienNama: string;
  setKlienNama: (v: string) => void;
  jamRencana: string;
  setJamRencana: (v: string) => void;
  alamat: string;
  setAlamat: (v: string) => void;
  latInput: string;
  setLatInput: (v: string) => void;
  lonInput: string;
  setLonInput: (v: string) => void;
  handleAddVisit: () => void;
  finishTarget: SalesVisitRecord | null;
  setFinishTarget: (v: SalesVisitRecord | null) => void;
  hasilKunjungan: string;
  setHasilKunjungan: (v: string) => void;
  handleConfirmFinish: () => void;
  delayModalOpen: boolean;
  setDelayModalOpen: (v: boolean) => void;
  dayTimeComparison: { totalEstimatedMinutes: number; totalActualMinutes: number };
  delayCategory: SalesDelayReasonCategory;
  setDelayCategory: (v: SalesDelayReasonCategory) => void;
  delayNote: string;
  setDelayNote: (v: string) => void;
  handleSaveDelayExplanation: () => void;
  DELAY_REASON_LABELS: Record<SalesDelayReasonCategory, string>;
  photoPreview: SalesVisitRecord | null;
  setPhotoPreview: (v: SalesVisitRecord | null) => void;
}

export function SalesRuteModals(p: SalesRuteModalsProps) {
  const {
    addModalOpen, setAddModalOpen, selectedPinId, handleSelectPin, pins,
    tipeCheckpoint, setTipeCheckpoint, gpsPrefs, klienNama, setKlienNama,
    jamRencana, setJamRencana, alamat, setAlamat, latInput, setLatInput,
    lonInput, setLonInput, handleAddVisit, finishTarget, setFinishTarget,
    hasilKunjungan, setHasilKunjungan, handleConfirmFinish,
    delayModalOpen, setDelayModalOpen, dayTimeComparison, delayCategory,
    setDelayCategory, delayNote, setDelayNote, handleSaveDelayExplanation,
    DELAY_REASON_LABELS, photoPreview, setPhotoPreview,
  } = p;
  return (
    <>
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Tambah Titik Kunjungan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setAddModalOpen(false)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleAddVisit}>
              Simpan ke Rute
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select
            label="Pilih dari Database Klien (Opsional)"
            value={selectedPinId}
            onChange={(e) => handleSelectPin(e.target.value)}
            options={[
              { value: '', label: '— Isi manual atau pilih klien —' },
              ...pins.map((p) => ({
                value: p.id,
                label: `${p.namaLokasi} (${p.kotaProvinsi})`,
              })),
            ]}
          />
          <Select
            label="Jenis Checkpoint"
            value={tipeCheckpoint}
            onChange={(e) =>
              setTipeCheckpoint(
                e.target.value === 'new_customer' ? 'new_customer' : 'existing_client',
              )
            }
            options={[
              {
                value: 'existing_client',
                label: `Customer Sudah Ada (radius ${gpsPrefs.existingClientRadiusMeters} m)`,
              },
              {
                value: 'new_customer',
                label: `Customer Baru / Prospek (radius ${gpsPrefs.newCustomerRadiusMeters} m)`,
              },
            ]}
          />
          <Input
            label="Nama Klien / Lokasi"
            required
            placeholder="Contoh: PT Nusantara Digital"
            value={klienNama}
            onChange={(e) => setKlienNama(e.target.value)}
          />
          <Input
            label="Jam Rencana (WIB)"
            type="time"
            value={jamRencana}
            onChange={(e) => setJamRencana(e.target.value)}
          />
          <Textarea
            label="Alamat Singkat"
            rows={2}
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude"
              placeholder="-6.200000"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
            />
            <Input
              label="Longitude"
              placeholder="106.816666"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(finishTarget)}
        onClose={() => setFinishTarget(null)}
        title="Selesaikan Kunjungan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setFinishTarget(null)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleConfirmFinish}>
              Simpan Hasil
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--warna-teks-sekunder)]">
            Catat ringkasan hasil meeting / tindak lanjut untuk{' '}
            <strong>{finishTarget?.klienNama}</strong>.
          </p>
          <Textarea
            label="Hasil Kunjungan"
            rows={4}
            placeholder="Contoh: Bertemu manajer IT, butuh penawaran 15 unit PC AIO minggu depan..."
            value={hasilKunjungan}
            onChange={(e) => setHasilKunjungan(e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={delayModalOpen}
        onClose={() => setDelayModalOpen(false)}
        title="Jelaskan Alasan Keterlambatan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDelayModalOpen(false)}>
              Batal
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSaveDelayExplanation}>
              Kirim Alasan
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 p-3 text-xs">
            Estimasi: <strong>{formatDurasiKerja(dayTimeComparison.totalEstimatedMinutes)}</strong> · Real:{' '}
            <strong>
              {dayTimeComparison.totalActualMinutes > 0
                ? formatDurasiKerja(dayTimeComparison.totalActualMinutes)
                : '-'}
            </strong>
          </div>
          <Select
            label="Kategori Kendala"
            value={delayCategory}
            onChange={(e) => setDelayCategory(e.target.value as SalesDelayReasonCategory)}
            options={[
              { value: 'macet', label: DELAY_REASON_LABELS.macet },
              { value: 'cuaca', label: DELAY_REASON_LABELS.cuaca },
              { value: 'menunggu_klien', label: DELAY_REASON_LABELS.menunggu_klien },
              { value: 'kendala_kendaraan', label: DELAY_REASON_LABELS.kendala_kendaraan },
              { value: 'lainnya', label: DELAY_REASON_LABELS.lainnya },
            ]}
          />
          <Textarea
            label="Alasan / Keterangan"
            rows={3}
            placeholder="Contoh: Macet akibat perbaikan jalan di Bekasi Barat selama 25 menit..."
            value={delayNote}
            onChange={(e) => setDelayNote(e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title={`Foto Kunjungan · ${photoPreview?.klienNama ?? ''}`}
        size="md"
      >
        {photoPreview?.fotoUrl && (
          <div className="space-y-3">
            <img
              src={photoPreview.fotoUrl}
              alt={`Foto kunjungan ${photoPreview.klienNama}`}
              className="max-h-[420px] w-full rounded-lg border border-[var(--warna-border)] object-cover"
            />
            {photoPreview.hasilKunjungan && (
              <p className="text-xs text-[var(--warna-teks-sekunder)]">
                {photoPreview.hasilKunjungan}
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
