import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Settings2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CurrencyInput,
  Modal,
  useToast,
} from '@/components';
import { saveBalanceSheetManualBalances } from '@/services/portal-extensions-db';
import type { BalanceSheetReport } from '@/services/keuangan-accounting';
import type { BalanceSheetManualBalances } from '@/types/blueprint';

export interface NeracaPanelProps {
  report: BalanceSheetReport;
  manualBalances: BalanceSheetManualBalances;
  canWrite: boolean;
  userNama: string;
  onBalancesSaved: (next: BalanceSheetManualBalances) => void;
}

function fmtRp(val: number): string {
  const prefix = val < 0 ? '-' : '';
  return `${prefix}Rp ${Math.abs(Math.round(val)).toLocaleString('id-ID')}`;
}

export function NeracaPanel({
  report,
  manualBalances,
  canWrite,
  userNama,
  onBalancesSaved,
}: NeracaPanelProps) {
  const { pushFeedback } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState<BalanceSheetManualBalances>(manualBalances);

  function openEdit() {
    setDraft(manualBalances);
    setEditOpen(true);
  }

  function handleSave() {
    const next: BalanceSheetManualBalances = {
      ...draft,
      updatedAtIso: new Date().toISOString(),
      updatedByNama: userNama,
    };
    saveBalanceSheetManualBalances(next);
    onBalancesSaved(next);
    setEditOpen(false);
    pushFeedback({
      ok: true,
      message: 'Saldo awal akun neraca diperbarui.',
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Aset</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-teks-utama)] sm:text-lg">
            {fmtRp(report.totalAsetRp)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Liabilitas</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-error)] sm:text-lg">
            {fmtRp(report.liabilitas.totalRp)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Ekuitas</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-sukses)] sm:text-lg">
            {fmtRp(report.ekuitas.totalRp)}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Status Neraca</p>
            {report.seimbang ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-[var(--warna-peringatan)]" aria-hidden="true" />
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <Badge variant={report.seimbang ? 'success' : 'warning'}>
              {report.seimbang ? 'Seimbang' : `Selisih ${fmtRp(report.selisihRp)}`}
            </Badge>
          </div>
          <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
            Rasio Lancar:{' '}
            {report.rasioLancar !== null ? `${report.rasioLancar}x` : 'N/A'}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--warna-teks-muted)]">
          Persamaan akuntansi: <strong>Aset = Liabilitas + Ekuitas</strong>. Kas & Bank, Piutang Usaha, dan Laba Berjalan dihitung otomatis dari Transaksi Kas & Invoice.
        </p>
        {canWrite && (
          <Button type="button" variant="secondary" size="sm" onClick={openEdit}>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>Atur Saldo Awal Akun</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 tabular-nums">
        {/* ASET */}
        <Card className="p-5 space-y-4">
          <h3 className="border-b border-[var(--warna-border)] pb-2 text-sm font-semibold text-[var(--warna-teks-utama)]">
            ASET
          </h3>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[var(--warna-aksen-emas)]">Aset Lancar</p>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Kas & Bank (Saldo Awal + Arus Kas)</span>
              <span>{fmtRp(report.asetLancar.kasDanBankRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Piutang Usaha (Invoice Belum Lunas)</span>
              <span>{fmtRp(report.asetLancar.piutangUsahaRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Persediaan</span>
              <span>{fmtRp(report.asetLancar.persediaanRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Piutang / Aset Lancar Lain</span>
              <span>{fmtRp(report.asetLancar.piutangLainRp)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--warna-border)] pt-1.5 font-semibold">
              <span>Subtotal Aset Lancar</span>
              <span>{fmtRp(report.asetLancar.totalRp)}</span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[var(--warna-aksen-emas)]">Aset Tidak Lancar</p>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Aset Tetap (Perolehan)</span>
              <span>{fmtRp(report.asetTidakLancar.asetTetapRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Akumulasi Penyusutan</span>
              <span className="text-[var(--warna-error)]">
                ({fmtRp(report.asetTidakLancar.akumulasiPenyusutanRp)})
              </span>
            </div>
            <div className="flex justify-between border-t border-[var(--warna-border)] pt-1.5 font-semibold">
              <span>Nilai Buku Bersih Aset Tetap</span>
              <span>{fmtRp(report.asetTidakLancar.nilaiBukuBersihRp)}</span>
            </div>
          </div>

          <div className="flex justify-between rounded-lg bg-[var(--warna-permukaan-sekunder)] px-3.5 py-2.5 text-sm font-bold">
            <span>TOTAL ASET</span>
            <span>{fmtRp(report.totalAsetRp)}</span>
          </div>
        </Card>

        {/* LIABILITAS & EKUITAS */}
        <Card className="p-5 space-y-4">
          <h3 className="border-b border-[var(--warna-border)] pb-2 text-sm font-semibold text-[var(--warna-teks-utama)]">
            LIABILITAS & EKUITAS
          </h3>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[var(--warna-aksen-emas)]">Liabilitas (Kewajiban)</p>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Hutang Usaha / Jangka Pendek</span>
              <span>{fmtRp(report.liabilitas.hutangUsahaRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Liabilitas Jangka Panjang</span>
              <span>{fmtRp(report.liabilitas.liabilitasJangkaPanjangRp)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--warna-border)] pt-1.5 font-semibold">
              <span>Subtotal Liabilitas</span>
              <span>{fmtRp(report.liabilitas.totalRp)}</span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[var(--warna-aksen-emas)]">Ekuitas (Modal)</p>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Modal Disetor</span>
              <span>{fmtRp(report.ekuitas.modalDisetorRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Laba Ditahan</span>
              <span>{fmtRp(report.ekuitas.labaDitahanRp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warna-teks-sekunder)]">Laba / (Rugi) Periode Berjalan</span>
              <span
                className={
                  report.ekuitas.labaBerjalanRp >= 0
                    ? 'text-[var(--warna-sukses)]'
                    : 'text-[var(--warna-error)]'
                }
              >
                {fmtRp(report.ekuitas.labaBerjalanRp)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[var(--warna-border)] pt-1.5 font-semibold">
              <span>Subtotal Ekuitas</span>
              <span>{fmtRp(report.ekuitas.totalRp)}</span>
            </div>
          </div>

          <div className="flex justify-between rounded-lg bg-[var(--warna-permukaan-sekunder)] px-3.5 py-2.5 text-sm font-bold">
            <span>TOTAL LIABILITAS & EKUITAS</span>
            <span>{fmtRp(report.totalLiabilitasDanEkuitasRp)}</span>
          </div>
        </Card>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Atur Saldo Awal Akun Neraca"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditOpen(false)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSave}>
              Simpan Saldo Awal
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CurrencyInput
            label="Kas & Bank Awal (Rp)"
            value={draft.kasBankAwalRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, kasBankAwalRp: v }))}
          />
          <CurrencyInput
            label="Persediaan (Rp)"
            value={draft.persediaanRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, persediaanRp: v }))}
          />
          <CurrencyInput
            label="Piutang / Aset Lancar Lain (Rp)"
            value={draft.piutangLainRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, piutangLainRp: v }))}
          />
          <CurrencyInput
            label="Aset Tetap (Rp)"
            value={draft.asetTetapRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, asetTetapRp: v }))}
          />
          <CurrencyInput
            label="Akumulasi Penyusutan (Rp)"
            value={draft.akumulasiPenyusutanRp}
            onValueChange={(_, v) =>
              setDraft((p) => ({ ...p, akumulasiPenyusutanRp: v }))
            }
          />
          <CurrencyInput
            label="Hutang Usaha / Jangka Pendek (Rp)"
            value={draft.hutangUsahaRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, hutangUsahaRp: v }))}
          />
          <CurrencyInput
            label="Liabilitas Jangka Panjang (Rp)"
            value={draft.liabilitasJangkaPanjangRp}
            onValueChange={(_, v) =>
              setDraft((p) => ({ ...p, liabilitasJangkaPanjangRp: v }))
            }
          />
          <CurrencyInput
            label="Modal Disetor (Rp)"
            value={draft.modalDisetorRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, modalDisetorRp: v }))}
          />
          <CurrencyInput
            label="Laba Ditahan (Rp)"
            value={draft.labaDitahanRp}
            onValueChange={(_, v) => setDraft((p) => ({ ...p, labaDitahanRp: v }))}
          />
        </div>
      </Modal>
    </div>
  );
}
