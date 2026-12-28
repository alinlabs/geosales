import { Card } from '@/components';
import type {
  CashFlowSummary,
  ProfitAndLossReport,
} from '@/services/keuangan-accounting';

export interface LaporanLabaRugiPanelProps {
  pnl: ProfitAndLossReport;
  cashFlow: CashFlowSummary;
}

function fmtRp(val: number): string {
  const prefix = val < 0 ? '-' : '';
  return `${prefix}Rp ${Math.abs(Math.round(val)).toLocaleString('id-ID')}`;
}

export function LaporanLabaRugiPanel({
  pnl,
  cashFlow,
}: LaporanLabaRugiPanelProps) {
  return (
    <div className="space-y-5 tabular-nums">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Pendapatan</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-sukses)] sm:text-lg">
            {fmtRp(pnl.totalPendapatanRp)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Beban</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-error)] sm:text-lg">
            {fmtRp(pnl.totalBebanRp)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Laba / (Rugi) Bersih</p>
          <p
            className={`mt-1 text-base font-semibold sm:text-lg ${
              pnl.labaBersihRp >= 0
                ? 'text-[var(--warna-sukses)]'
                : 'text-[var(--warna-error)]'
            }`}
          >
            {fmtRp(pnl.labaBersihRp)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Margin Bersih</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-aksen-emas)] sm:text-lg">
            {pnl.marginBersihPersen}%
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Komposisi Pendapatan
          </h3>
          {pnl.rincianPendapatan.length === 0 ? (
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Belum ada pemasukan atau invoice lunas tercatat.
            </p>
          ) : (
            <div className="space-y-3">
              {pnl.rincianPendapatan.map((item) => (
                <div key={item.kategori} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="truncate text-[var(--warna-teks-sekunder)]">
                      {item.kategori}
                    </span>
                    <span className="font-semibold whitespace-nowrap">
                      {fmtRp(item.totalRp)} ({item.persen}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--warna-permukaan-sekunder)]">
                    <div
                      className="h-full rounded-full bg-[var(--warna-sukses)]"
                      style={{ width: `${Math.min(100, Math.max(2, item.persen))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Komposisi Beban / Pengeluaran
          </h3>
          {pnl.rincianBeban.length === 0 ? (
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Belum ada pengeluaran tercatat.
            </p>
          ) : (
            <div className="space-y-3">
              {pnl.rincianBeban.map((item) => (
                <div key={item.kategori} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="truncate text-[var(--warna-teks-sekunder)]">
                      {item.kategori}
                    </span>
                    <span className="font-semibold whitespace-nowrap">
                      {fmtRp(item.totalRp)} ({item.persen}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--warna-permukaan-sekunder)]">
                    <div
                      className="h-full rounded-full bg-[var(--warna-error)]"
                      style={{ width: `${Math.min(100, Math.max(2, item.persen))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-[var(--warna-border)] px-5 py-3">
          <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Arus Kas Bulanan
          </h3>
        </div>
        {cashFlow.perBulan.length === 0 ? (
          <p className="p-6 text-center text-xs text-[var(--warna-teks-muted)]">
            Belum ada pergerakan arus kas tercatat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="px-4 py-2.5 font-semibold">Periode</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Arus Masuk</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Arus Keluar</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Arus Kas Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {cashFlow.perBulan.map((row) => (
                  <tr key={row.bulan}>
                    <td className="px-4 py-2.5 font-medium">{row.bulan}</td>
                    <td className="px-4 py-2.5 text-right text-[var(--warna-sukses)]">
                      + {fmtRp(row.masukRp)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[var(--warna-error)]">
                      - {fmtRp(row.keluarRp)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold ${
                        row.bersihRp >= 0
                          ? 'text-[var(--warna-sukses)]'
                          : 'text-[var(--warna-error)]'
                      }`}
                    >
                      {fmtRp(row.bersihRp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
