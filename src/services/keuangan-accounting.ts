import type {
  BalanceSheetManualBalances,
  InvoiceLineItem,
  InvoiceRecord,
  InvoiceStatus,
  LeanFinanceEntry,
} from '@/types/blueprint';

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draf',
  terkirim: 'Menunggu Pembayaran',
  lunas: 'Lunas',
  jatuh_tempo: 'Jatuh Tempo',
  batal: 'Dibatalkan',
};

export function createEmptyBalanceSheetManualBalances(): BalanceSheetManualBalances {
  return {
    kasBankAwalRp: 0,
    persediaanRp: 0,
    piutangLainRp: 0,
    asetTetapRp: 0,
    akumulasiPenyusutanRp: 0,
    hutangUsahaRp: 0,
    liabilitasJangkaPanjangRp: 0,
    modalDisetorRp: 0,
    labaDitahanRp: 0,
    updatedAtIso: '',
    updatedByNama: '',
  };
}

const ANGKA_KATA = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
];

function terbilangInt(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return ANGKA_KATA[num]!;
  if (num < 20) return `${terbilangInt(num - 10)} belas`;
  if (num < 100) {
    const puluhan = Math.floor(num / 10);
    const sisa = num % 10;
    return `${terbilangInt(puluhan)} puluh${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (num < 200) {
    const sisa = num - 100;
    return `seratus${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (num < 1000) {
    const ratusan = Math.floor(num / 100);
    const sisa = num % 100;
    return `${terbilangInt(ratusan)} ratus${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (num < 2000) {
    const sisa = num - 1000;
    return `seribu${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (num < 1_000_000) {
    const ribuan = Math.floor(num / 1000);
    const sisa = num % 1000;
    return `${terbilangInt(ribuan)} ribu${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const juta = Math.floor(num / 1_000_000);
    const sisa = num % 1_000_000;
    return `${terbilangInt(juta)} juta${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const miliar = Math.floor(num / 1_000_000_000);
    const sisa = num % 1_000_000_000;
    return `${terbilangInt(miliar)} miliar${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
  }
  const triliun = Math.floor(num / 1_000_000_000_000);
  const sisa = num % 1_000_000_000_000;
  return `${terbilangInt(triliun)} triliun${sisa > 0 ? ` ${terbilangInt(sisa)}` : ''}`;
}

export function terbilangRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe === 0) return 'Nol rupiah';
  const prefix = safe < 0 ? 'Minus ' : '';
  const body = terbilangInt(Math.abs(safe)).replace(/\s+/g, ' ').trim();
  const text = `${prefix}${body} rupiah`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface InvoiceTotals {
  subtotalRp: number;
  diskonRp: number;
  dppRp: number;
  ppnRp: number;
  totalRp: number;
}

export function computeInvoiceTotals(
  items: readonly InvoiceLineItem[],
  diskonPersen = 0,
  ppnPersen = 0,
): InvoiceTotals {
  const subtotalRp = items.reduce((sum, item) => {
    const qty = Number.isFinite(item.qty) && item.qty > 0 ? item.qty : 0;
    const harga =
      Number.isFinite(item.hargaSatuanRp) && item.hargaSatuanRp > 0
        ? item.hargaSatuanRp
        : 0;
    return sum + Math.round(qty * harga);
  }, 0);

  const clampedDiskon = Math.min(100, Math.max(0, Number(diskonPersen) || 0));
  const clampedPpn = Math.min(100, Math.max(0, Number(ppnPersen) || 0));

  const diskonRp = Math.round((subtotalRp * clampedDiskon) / 100);
  const dppRp = Math.max(0, subtotalRp - diskonRp);
  const ppnRp = Math.round((dppRp * clampedPpn) / 100);
  const totalRp = dppRp + ppnRp;

  return { subtotalRp, diskonRp, dppRp, ppnRp, totalRp };
}

export function resolveEffectiveInvoiceStatus(
  invoice: Pick<InvoiceRecord, 'status' | 'jatuhTempo'>,
  todayIso: string,
): InvoiceStatus {
  if (invoice.status === 'terkirim' && invoice.jatuhTempo && invoice.jatuhTempo < todayIso) {
    return 'jatuh_tempo';
  }
  return invoice.status;
}

export function generateNextInvoiceNumber(
  existing: readonly Pick<InvoiceRecord, 'nomorInvoice'>[],
  tanggalIso: string,
): string {
  const compact = (tanggalIso || new Date().toISOString().slice(0, 10))
    .replace(/[^0-9]/g, '')
    .slice(0, 6);
  const prefix = `INV/GMG/${compact}/`;
  let maxSeq = 0;
  for (const inv of existing) {
    if (inv.nomorInvoice.startsWith(prefix)) {
      const seq = Number.parseInt(inv.nomorInvoice.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export interface ReceivableAgingSummary {
  belumJatuhTempoRp: number;
  hari1_30Rp: number;
  hari31_60Rp: number;
  hari61PlusRp: number;
  totalPiutangRp: number;
  jumlahUnpaid: number;
  jumlahJatuhTempo: number;
}

function diffDaysIso(laterIso: string, earlierIso: string): number {
  const a = Date.parse(`${laterIso}T00:00:00Z`);
  const b = Date.parse(`${earlierIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((a - b) / 86400000);
}

export function computeReceivableAging(
  invoices: readonly InvoiceRecord[],
  todayIso: string,
): ReceivableAgingSummary {
  const result: ReceivableAgingSummary = {
    belumJatuhTempoRp: 0,
    hari1_30Rp: 0,
    hari31_60Rp: 0,
    hari61PlusRp: 0,
    totalPiutangRp: 0,
    jumlahUnpaid: 0,
    jumlahJatuhTempo: 0,
  };

  for (const inv of invoices) {
    const status = resolveEffectiveInvoiceStatus(inv, todayIso);
    if (status !== 'terkirim' && status !== 'jatuh_tempo') continue;
    const { totalRp } = computeInvoiceTotals(
      inv.items,
      inv.diskonPersen,
      inv.ppnPersen,
    );
    result.totalPiutangRp += totalRp;
    result.jumlahUnpaid += 1;

    const overdueDays = inv.jatuhTempo ? diffDaysIso(todayIso, inv.jatuhTempo) : 0;
    if (overdueDays <= 0) {
      result.belumJatuhTempoRp += totalRp;
    } else {
      result.jumlahJatuhTempo += 1;
      if (overdueDays <= 30) result.hari1_30Rp += totalRp;
      else if (overdueDays <= 60) result.hari31_60Rp += totalRp;
      else result.hari61PlusRp += totalRp;
    }
  }

  return result;
}

export interface CategoryBreakdownItem {
  kategori: string;
  totalRp: number;
  persen: number;
}

export interface ProfitAndLossReport {
  pendapatanKasRp: number;
  pendapatanInvoiceLunasBelumTercatatRp: number;
  totalPendapatanRp: number;
  totalBebanRp: number;
  labaBersihRp: number;
  marginBersihPersen: number;
  rincianPendapatan: CategoryBreakdownItem[];
  rincianBeban: CategoryBreakdownItem[];
}

export function computeProfitAndLoss(
  entries: readonly LeanFinanceEntry[],
  invoices: readonly InvoiceRecord[] = [],
): ProfitAndLossReport {
  const incomeMap = new Map<string, number>();
  const expenseMap = new Map<string, number>();
  let pendapatanKasRp = 0;
  let totalBebanRp = 0;

  const referencedInvoices = new Set<string>();
  for (const e of entries) {
    if (e.referensiDokumen) {
      referencedInvoices.add(e.referensiDokumen.trim().toUpperCase());
    }
    if (e.jenis === 'pemasukan') {
      const val = Number(e.nominalRp) || 0;
      pendapatanKasRp += val;
      const key = e.kategoriPos?.trim() || 'Pendapatan Lainnya';
      incomeMap.set(key, (incomeMap.get(key) ?? 0) + val);
    } else if (e.jenis === 'pengeluaran') {
      const val = Number(e.nominalRp) || 0;
      totalBebanRp += val;
      const key = e.kategoriPos?.trim() || 'Beban Operasional';
      expenseMap.set(key, (expenseMap.get(key) ?? 0) + val);
    }
  }

  let pendapatanInvoiceLunasBelumTercatatRp = 0;
  for (const inv of invoices) {
    if (inv.status !== 'lunas') continue;
    const normNo = inv.nomorInvoice.trim().toUpperCase();
    if (referencedInvoices.has(normNo)) continue;
    const { totalRp } = computeInvoiceTotals(
      inv.items,
      inv.diskonPersen,
      inv.ppnPersen,
    );
    pendapatanInvoiceLunasBelumTercatatRp += totalRp;
    incomeMap.set(
      'Penjualan Invoice Lunas',
      (incomeMap.get('Penjualan Invoice Lunas') ?? 0) + totalRp,
    );
  }

  const totalPendapatanRp =
    pendapatanKasRp + pendapatanInvoiceLunasBelumTercatatRp;
  const labaBersihRp = totalPendapatanRp - totalBebanRp;
  const marginBersihPersen =
    totalPendapatanRp > 0
      ? Math.round((labaBersihRp / totalPendapatanRp) * 1000) / 10
      : 0;

  const toBreakdown = (
    map: Map<string, number>,
    total: number,
  ): CategoryBreakdownItem[] =>
    Array.from(map.entries())
      .map(([kategori, totalRp]) => ({
        kategori,
        totalRp,
        persen: total > 0 ? Math.round((totalRp / total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.totalRp - a.totalRp);

  return {
    pendapatanKasRp,
    pendapatanInvoiceLunasBelumTercatatRp,
    totalPendapatanRp,
    totalBebanRp,
    labaBersihRp,
    marginBersihPersen,
    rincianPendapatan: toBreakdown(incomeMap, totalPendapatanRp),
    rincianBeban: toBreakdown(expenseMap, totalBebanRp),
  };
}

export interface MonthlyCashFlowItem {
  bulan: string;
  masukRp: number;
  keluarRp: number;
  bersihRp: number;
}

export interface CashFlowSummary {
  totalMasukRp: number;
  totalKeluarRp: number;
  arusKasBersihRp: number;
  perBulan: MonthlyCashFlowItem[];
}

export function computeCashFlowSummary(
  entries: readonly LeanFinanceEntry[],
): CashFlowSummary {
  const byMonth = new Map<string, { masukRp: number; keluarRp: number }>();
  let totalMasukRp = 0;
  let totalKeluarRp = 0;

  for (const entry of entries) {
    if (entry.jenis !== 'pemasukan' && entry.jenis !== 'pengeluaran') continue;
    const val = Number(entry.nominalRp) || 0;
    const monthKey = (entry.tanggal || entry.createdAtIso || '').slice(0, 7) || 'Lainnya';
    const current = byMonth.get(monthKey) ?? { masukRp: 0, keluarRp: 0 };
    if (entry.jenis === 'pemasukan') {
      totalMasukRp += val;
      current.masukRp += val;
    } else {
      totalKeluarRp += val;
      current.keluarRp += val;
    }
    byMonth.set(monthKey, current);
  }

  const perBulan: MonthlyCashFlowItem[] = Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bulan, vals]) => ({
      bulan,
      masukRp: vals.masukRp,
      keluarRp: vals.keluarRp,
      bersihRp: vals.masukRp - vals.keluarRp,
    }));

  return {
    totalMasukRp,
    totalKeluarRp,
    arusKasBersihRp: totalMasukRp - totalKeluarRp,
    perBulan,
  };
}

export interface BalanceSheetReport {
  asetLancar: {
    kasDanBankRp: number;
    piutangUsahaRp: number;
    persediaanRp: number;
    piutangLainRp: number;
    totalRp: number;
  };
  asetTidakLancar: {
    asetTetapRp: number;
    akumulasiPenyusutanRp: number;
    nilaiBukuBersihRp: number;
  };
  totalAsetRp: number;
  liabilitas: {
    hutangUsahaRp: number;
    liabilitasJangkaPanjangRp: number;
    totalRp: number;
  };
  ekuitas: {
    modalDisetorRp: number;
    labaDitahanRp: number;
    labaBerjalanRp: number;
    penyeimbangAwalRp: number;
    totalRp: number;
  };
  totalLiabilitasDanEkuitasRp: number;
  selisihRp: number;
  seimbang: boolean;
  rasioLancar: number | null;
}

export function computeBalanceSheet(
  entries: readonly LeanFinanceEntry[],
  invoices: readonly InvoiceRecord[],
  manual: BalanceSheetManualBalances,
  todayIso: string,
): BalanceSheetReport {
  const cashFlow = computeCashFlowSummary(entries);
  const aging = computeReceivableAging(invoices, todayIso);
  const pnl = computeProfitAndLoss(entries, invoices);

  const kasDanBankRp = (Number(manual.kasBankAwalRp) || 0) + cashFlow.arusKasBersihRp;
  const piutangUsahaRp = aging.totalPiutangRp;
  const persediaanRp = Number(manual.persediaanRp) || 0;
  const piutangLainRp = Number(manual.piutangLainRp) || 0;
  const totalAsetLancarRp =
    kasDanBankRp + piutangUsahaRp + persediaanRp + piutangLainRp;

  const asetTetapRp = Number(manual.asetTetapRp) || 0;
  const akumulasiPenyusutanRp = Math.max(0, Number(manual.akumulasiPenyusutanRp) || 0);
  const nilaiBukuBersihRp = asetTetapRp - akumulasiPenyusutanRp;

  const totalAsetRp = totalAsetLancarRp + nilaiBukuBersihRp;

  const hutangUsahaRp = Number(manual.hutangUsahaRp) || 0;
  const liabilitasJangkaPanjangRp = Number(manual.liabilitasJangkaPanjangRp) || 0;
  const totalLiabilitasRp = hutangUsahaRp + liabilitasJangkaPanjangRp;

  const modalDisetorRp = Number(manual.modalDisetorRp) || 0;
  const labaDitahanRp = Number(manual.labaDitahanRp) || 0;
  const labaBerjalanRp = pnl.labaBersihRp;

  const totalLiabilitasDanEkuitasRp =
    totalLiabilitasRp + modalDisetorRp + labaDitahanRp + labaBerjalanRp;
  const selisihRp = totalAsetRp - totalLiabilitasDanEkuitasRp;
  const rasioLancar =
    hutangUsahaRp > 0
      ? Math.round((totalAsetLancarRp / hutangUsahaRp) * 100) / 100
      : null;

  return {
    asetLancar: {
      kasDanBankRp,
      piutangUsahaRp,
      persediaanRp,
      piutangLainRp,
      totalRp: totalAsetLancarRp,
    },
    asetTidakLancar: {
      asetTetapRp,
      akumulasiPenyusutanRp,
      nilaiBukuBersihRp,
    },
    totalAsetRp,
    liabilitas: {
      hutangUsahaRp,
      liabilitasJangkaPanjangRp,
      totalRp: totalLiabilitasRp,
    },
    ekuitas: {
      modalDisetorRp,
      labaDitahanRp,
      labaBerjalanRp,
      penyeimbangAwalRp: 0,
      totalRp: modalDisetorRp + labaDitahanRp + labaBerjalanRp,
    },
    totalLiabilitasDanEkuitasRp,
    selisihRp,
    seimbang: selisihRp === 0,
    rasioLancar,
  };
}
