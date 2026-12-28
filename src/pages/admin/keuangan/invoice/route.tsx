import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import type { Route } from './+types/route';
import { Badge, buttonVariants } from '@/components';
import { BLUEPRINT_COMPANY_PROFILE } from '@/data/blueprint-catalog';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import {
  computeInvoiceTotals,
  INVOICE_STATUS_LABELS,
  resolveEffectiveInvoiceStatus,
  terbilangRupiah,
} from '@/services/keuangan-accounting';
import { getInvoiceRecordById } from '@/services/portal-extensions-db';
import { getTodayWibDateIso } from '@/services/sales-logic';
import type { InvoiceRecord } from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Cetak Invoice Resmi — PT Galaksi Mitra Gemilang');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  requireAdminLoader(request, 'finance:read');
  return {};
}

export default function AdminKeuanganInvoicePrintPage() {
  const { id } = useParams();
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setInvoice(id ? getInvoiceRecordById(id) : null);
    setLoaded(true);
  }, [id]);

  if (!loaded) {
    return (
      <div className="mx-auto max-w-3xl p-8 text-center text-sm text-[var(--warna-teks-muted)]">
        Memuat data invoice...
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-8 text-center">
        <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
          Invoice tidak ditemukan.
        </p>
        <Link
          to="/admin/keuangan"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Keuangan</span>
        </Link>
      </div>
    );
  }

  const todayIso = getTodayWibDateIso();
  const effectiveStatus = resolveEffectiveInvoiceStatus(invoice, todayIso);
  const totals = computeInvoiceTotals(
    invoice.items,
    invoice.diskonPersen,
    invoice.ppnPersen,
  );
  const divisiLabel =
    invoice.divisi === 'gmg_technology'
      ? 'GMG Technology'
      : invoice.divisi === 'ruangkarya'
        ? 'Ruangkarya'
        : 'Korporat';

  return (
    <div className="min-h-dvh bg-neutral-100 py-4 print:bg-white print:py-0 sm:py-6">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2.5 px-3 print:hidden sm:gap-3 sm:px-4">
        <Link
          to="/admin/keuangan"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Keuangan</span>
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className={buttonVariants({ variant: 'primary', size: 'sm' })}
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Cetak / Simpan PDF</span>
        </button>
      </div>

      <article className="mx-auto w-full max-w-[210mm] bg-white p-4 text-neutral-900 shadow-sm print:max-w-none print:p-6 print:shadow-none sm:p-8 md:p-10">
        {/* Kop Surat Resmi */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-900 pb-5">
          <div className="flex items-center gap-3.5">
            <img
              src="/gambar/logo/official-red.webp"
              alt="Logo PT Galaksi Mitra Gemilang"
              className="h-12 w-12 object-contain"
            />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-neutral-950">
                {BLUEPRINT_COMPANY_PROFILE.namaResmi}
              </h1>
              <p className="text-xs font-medium text-neutral-600">
                Divisi {divisiLabel}
              </p>
              <p className="text-[11px] text-neutral-500">
                {BLUEPRINT_COMPANY_PROFILE.rencanaKanalEmail[2]} ·{' '}
                {BLUEPRINT_COMPANY_PROFILE.rencanaKanalEmail[1]}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold tracking-wide text-neutral-950">
              INVOICE
            </p>
            <p className="mt-0.5 text-xs font-semibold text-neutral-700 tabular-nums">
              {invoice.nomorInvoice}
            </p>
            <div className="mt-1.5 flex justify-end">
              <Badge
                variant={
                  effectiveStatus === 'lunas'
                    ? 'success'
                    : effectiveStatus === 'jatuh_tempo'
                      ? 'danger'
                      : 'warning'
                }
              >
                {INVOICE_STATUS_LABELS[effectiveStatus]}
              </Badge>
            </div>
          </div>
        </header>

        {/* Info Tagihan & Tanggal */}
        <section className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
              Ditagihkan Kepada
            </p>
            <p className="mt-1 text-sm font-bold text-neutral-950">
              {invoice.klienNama}
            </p>
            {invoice.klienAlamat && (
              <p className="mt-0.5 text-xs text-neutral-700 whitespace-pre-line">
                {invoice.klienAlamat}
              </p>
            )}
            {invoice.klienKontak && (
              <p className="mt-0.5 text-xs text-neutral-600">
                Kontak: {invoice.klienKontak}
              </p>
            )}
          </div>
          <div className="space-y-1.5 text-xs sm:text-right tabular-nums">
            <p>
              <span className="text-neutral-500">Tanggal Terbit: </span>
              <strong className="text-neutral-900">
                {formatTanggalSingkatWib(invoice.tanggalTerbit)}
              </strong>
            </p>
            <p>
              <span className="text-neutral-500">Jatuh Tempo: </span>
              <strong className="text-neutral-900">
                {formatTanggalSingkatWib(invoice.jatuhTempo)}
              </strong>
            </p>
            <p>
              <span className="text-neutral-500">Syarat Pembayaran: </span>
              <span className="text-neutral-800">{invoice.syaratPembayaran || '-'}</span>
            </p>
          </div>
        </section>

        {/* Tabel Item */}
        <section className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-y border-neutral-900 bg-neutral-100 text-neutral-800">
                <th className="w-10 px-3 py-2.5 font-semibold">No</th>
                <th className="px-3 py-2.5 font-semibold">Deskripsi Barang / Jasa</th>
                <th className="w-20 px-3 py-2.5 text-right font-semibold">Qty</th>
                <th className="w-36 px-3 py-2.5 text-right font-semibold">Harga Satuan</th>
                <th className="w-36 px-3 py-2.5 text-right font-semibold">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {invoice.items.map((item, idx) => {
                const lineTotal = Math.round(item.qty * item.hargaSatuanRp);
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5 text-neutral-600">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-neutral-900">
                      {item.deskripsi}
                    </td>
                    <td className="px-3 py-2.5 text-right text-neutral-700">
                      {item.qty} {item.satuan}
                    </td>
                    <td className="px-3 py-2.5 text-right text-neutral-700">
                      Rp {item.hargaSatuanRp.toLocaleString('id-ID')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-neutral-900">
                      Rp {lineTotal.toLocaleString('id-ID')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Ringkasan Total */}
        <section className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-12">
          <div className="space-y-3 sm:col-span-7">
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                Terbilang
              </p>
              <p className="mt-1 text-xs italic text-neutral-800">
                {terbilangRupiah(totals.totalRp)}
              </p>
            </div>
            {invoice.infoRekening && (
              <div className="text-xs text-neutral-700">
                <p className="font-semibold text-neutral-900">Informasi Pembayaran</p>
                <p className="mt-0.5 whitespace-pre-line">{invoice.infoRekening}</p>
              </div>
            )}
            {invoice.catatan && (
              <div className="text-xs text-neutral-600">
                <p className="font-semibold text-neutral-800">Catatan</p>
                <p className="mt-0.5 whitespace-pre-line">{invoice.catatan}</p>
              </div>
            )}
          </div>

          <div className="sm:col-span-5">
            <dl className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <dt className="text-neutral-600">Subtotal</dt>
                <dd className="font-medium text-neutral-900">
                  Rp {totals.subtotalRp.toLocaleString('id-ID')}
                </dd>
              </div>
              {totals.diskonRp > 0 && (
                <div className="flex justify-between">
                  <dt className="text-neutral-600">
                    Diskon ({invoice.diskonPersen}%)
                  </dt>
                  <dd className="text-red-700">
                    - Rp {totals.diskonRp.toLocaleString('id-ID')}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-neutral-600">DPP</dt>
                <dd className="font-medium text-neutral-900">
                  Rp {totals.dppRp.toLocaleString('id-ID')}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-600">PPN ({invoice.ppnPersen}%)</dt>
                <dd className="font-medium text-neutral-900">
                  Rp {totals.ppnRp.toLocaleString('id-ID')}
                </dd>
              </div>
              <div className="flex justify-between border-t-2 border-neutral-900 pt-2 text-sm font-bold text-neutral-950">
                <dt>GRAND TOTAL</dt>
                <dd>Rp {totals.totalRp.toLocaleString('id-ID')}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Tanda Tangan */}
        <footer className="mt-12 flex items-end justify-between text-xs">
          <p className="text-neutral-500">
            Dokumen ini diterbitkan secara resmi melalui portal internal{' '}
            {BLUEPRINT_COMPANY_PROFILE.namaResmi}.
          </p>
          <div className="w-56 text-center">
            <p className="text-neutral-700">Hormat kami,</p>
            <div className="h-16" />
            <p className="border-t border-neutral-400 pt-1.5 font-semibold text-neutral-950">
              {BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama}
            </p>
            <p className="text-[11px] text-neutral-600">
              {BLUEPRINT_COMPANY_PROFILE.jabatanPicUtama}
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
