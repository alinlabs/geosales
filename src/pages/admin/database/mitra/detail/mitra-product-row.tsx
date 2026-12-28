import { Fragment } from 'react';
import { ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { ActionMenu } from '@/components';
import {
  evaluateProductProfitability,
  getMitraSpesialisasiLabel,
  resolveProductSpesialisasi,
} from '@/services/principal-logic';
import type { PrincipalProductItem } from '@/types/blueprint';
import { formatRupiah } from './mitra-detail-utils';

export interface MitraProductRowProps {
  prod: PrincipalProductItem;
  idx: number;
  isExpanded: boolean;
  canWritePrincipal: boolean;
  onToggleExpand: (id: string) => void;
  onEdit: (prod: PrincipalProductItem) => void;
  onRequestDelete: (prod: PrincipalProductItem) => void;
}

export function MitraProductRow({
  prod,
  idx,
  isExpanded,
  canWritePrincipal,
  onToggleExpand,
  onEdit,
  onRequestDelete,
}: MitraProductRowProps) {
  const prof = evaluateProductProfitability(
    prod.hargaPrincipalRp,
    prod.hargaJualRp,
  );
  const specLabel = getMitraSpesialisasiLabel(
    resolveProductSpesialisasi(prod),
  );
  const specLines = prod.spesifikasi
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <Fragment>
      <tr
        data-testid={`mitra-product-row-${idx}`}
        onClick={() => onToggleExpand(prod.id)}
        className="border-b border-[var(--warna-border)] last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
      >
        <td className="px-4 py-3 align-top">
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(prod.id);
            }}
            className="flex w-full items-start gap-2 text-left cursor-pointer"
          >
            <span className="mt-1 inline-flex shrink-0 text-[var(--warna-teks-sekunder)]">
              {isExpanded ? (
                <ChevronDown
                  className="h-3.5 w-3.5 text-[var(--warna-teks-sekunder)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              ) : (
                <ChevronRight
                  className="h-3.5 w-3.5 text-[var(--warna-teks-sekunder)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-light text-[var(--warna-teks-sekunder)]">
                {specLabel}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)]">
                {prod.namaProduk}
              </p>
            </div>
          </button>
        </td>
        <td
          data-testid={`mitra-product-min-order-${idx}`}
          className="px-4 py-3 align-top text-right whitespace-nowrap"
        >
          {prod.minimumOrder && prod.minimumOrder > 0 ? (
            <>
              <p className="font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                {prod.minimumOrder.toLocaleString('id-ID')}
              </p>
              {prod.satuan ? (
                <p className="mt-0.5 text-[11px] font-light text-[var(--warna-teks-sekunder)]">
                  {prod.satuan}
                </p>
              ) : null}
            </>
          ) : (
            <span className="text-[var(--warna-teks-muted)]">—</span>
          )}
        </td>
        <td className="px-4 py-3 align-top text-right font-medium tabular-nums whitespace-nowrap text-[var(--warna-teks-utama)]">
          {formatRupiah(prod.hargaPrincipalRp)}
        </td>
        <td className="px-4 py-3 align-top text-right font-semibold tabular-nums whitespace-nowrap text-[var(--warna-teks-utama)]">
          {prod.hargaJualRp > 0 ? formatRupiah(prod.hargaJualRp) : '—'}
        </td>
        <td
          data-testid={`mitra-product-margin-${idx}`}
          className="px-4 py-3 align-top text-right whitespace-nowrap"
        >
          {prof.profitRp !== null && prof.marginPersen !== null ? (
            <>
              <p className="font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                {formatRupiah(prof.profitRp)}
              </p>
              <p className="mt-0.5 text-[11px] font-light tabular-nums text-[var(--warna-teks-sekunder)]">
                {String(prof.marginPersen).replace('.', ',')}%
              </p>
            </>
          ) : (
            <p className="text-[11px] font-light text-[var(--warna-teks-muted)]">
              {prof.label}
            </p>
          )}
        </td>
        {canWritePrincipal && (
          <td
            className="px-3 py-2 align-top text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <ActionMenu
              ariaLabel={`Opsi produk ${prod.namaProduk}`}
              items={[
                {
                  label: 'Edit',
                  icon: Pencil,
                  onClick: () => onEdit(prod),
                },
                {
                  label: 'Hapus',
                  icon: Trash2,
                  variant: 'danger',
                  onClick: () => onRequestDelete(prod),
                },
              ]}
            />
          </td>
        )}
      </tr>
      {isExpanded && (
        <tr
          data-testid={`mitra-product-detail-${idx}`}
          className="border-b border-[var(--warna-border)] last:border-b-0 bg-[var(--warna-latar)]/60"
        >
          <td colSpan={canWritePrincipal ? 6 : 5} className="py-4 px-10">
            <div className="space-y-3">
              <dl className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                    SKU
                  </dt>
                  <dd className="mt-0.5 font-mono font-medium text-[var(--warna-teks-utama)]">
                    {prod.sku || '—'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                    Spesialisasi
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                    {specLabel}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                    Sub Lini Produk
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                    {prod.kategoriProduk || specLabel}
                  </dd>
                </div>
                <div className="shrink-0 text-left">
                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                    Satuan
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                    {prod.satuan || '—'}
                  </dd>
                </div>
              </dl>

              <div>
                <p className="text-[11px] text-[var(--warna-teks-muted)]">
                  Spesifikasi
                </p>
                {specLines.length > 0 ? (
                  <ul
                    data-testid={`mitra-product-specs-${idx}`}
                    className="mt-1.5 list-disc space-y-1.5 pl-5 text-xs font-normal leading-relaxed text-[var(--warna-teks-utama)] marker:text-[var(--warna-teks-utama)]"
                  >
                    {specLines.map((line, lineIdx) => (
                      <li key={lineIdx}>{line}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-[var(--warna-teks-muted)]">
                    Belum ada rincian spesifikasi.
                  </p>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
