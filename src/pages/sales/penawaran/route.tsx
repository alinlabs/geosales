import { useCallback, useMemo, useState } from 'react';
import { Link, useRouteLoaderData } from 'react-router';
import { Calculator, FileText, Package } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  buttonVariants,
  Card,
  CurrencyInput,
  Input,
  Select,
  StepperInput,
} from '@/components';
import {
  resolveCrossPortalUrl,
  resolveSalesPortalPath,
  type HostRole,
} from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { terbilangRupiah } from '@/services/keuangan-accounting';
import {
  fetchProdukCatalog,
  useProdukDokumenSyncSubscription,
} from '@/services/produk-dokumen-client';
import {
  getDokumenSettingsForSession,
  listProdukForSession,
} from '@/services/produk-dokumen-db.server';
import type { ProdukCatalogItem } from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Kalkulator & Penawaran Harga Sales');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'pricing:submit');
  const produkRes = listProdukForSession(session, { onlyActive: true });
  const settingsRes = getDokumenSettingsForSession(session);
  return {
    user: session.user,
    products: produkRes.ok ? produkRes.items : [],
    defaultPpnPersen: settingsRes.ok ? settingsRes.settings.defaultPpnPersen : 11,
  };
}

export default function SalesPenawaranPage({ loaderData }: Route.ComponentProps) {
  const { user, defaultPpnPersen } = loaderData;
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const salesPath = (path: string) => resolveSalesPortalPath(path, hostRole);
  const adminPenawaranLink = resolveCrossPortalUrl('admin', hostRole, '/penawaran');
  const [products, setProducts] = useState<ProdukCatalogItem[]>(
    loaderData.products,
  );
  const [selectedProdukId, setSelectedProdukId] = useState('');
  const [qty, setQty] = useState(1);
  const [namaKlien, setNamaKlien] = useState('');
  const [namaProyek, setNamaProyek] = useState('');
  const [hppRp, setHppRp] = useState(0);
  const [hargaJualRp, setHargaJualRp] = useState(0);
  const [includePpn, setIncludePpn] = useState(true);

  const refreshProducts = useCallback(async () => {
    const res = await fetchProdukCatalog({ onlyActive: true });
    if (res.ok) setProducts(res.items);
  }, []);

  useProdukDokumenSyncSubscription(['produk'], () => {
    void refreshProducts();
  });

  const handleSelectProduk = (id: string) => {
    setSelectedProdukId(id);
    const chosen = products.find((p) => p.id === id);
    if (!chosen) return;
    setNamaProyek(chosen.namaProduk);
    setHppRp(chosen.hargaPokokRp * Math.max(1, qty));
    setHargaJualRp(chosen.hargaJualRp * Math.max(1, qty));
  };

  const handleQtyChange = (nextQty: number) => {
    const safeQty = Math.max(1, Math.round(Number.isFinite(nextQty) ? nextQty : 1));
    setQty(safeQty);
    if (selectedProdukId) {
      const chosen = products.find((p) => p.id === selectedProdukId);
      if (chosen) {
        setHppRp(chosen.hargaPokokRp * safeQty);
        setHargaJualRp(chosen.hargaJualRp * safeQty);
      }
    }
  };

  const calc = useMemo(() => {
    const labaKotorRp = hargaJualRp - hppRp;
    const marginPersen =
      hargaJualRp > 0 ? Math.round((labaKotorRp / hargaJualRp) * 1000) / 10 : 0;
    const ppnRate = Math.max(0, defaultPpnPersen) / 100;
    const ppnRp = includePpn ? Math.round(hargaJualRp * ppnRate) : 0;
    const totalTagihanRp = hargaJualRp + ppnRp;
    return { labaKotorRp, marginPersen, ppnRp, totalTagihanRp };
  }, [hppRp, hargaJualRp, includePpn, defaultPpnPersen]);

  const productOptions = useMemo(
    () => [
      { value: '', label: 'Input manual (tanpa katalog)' },
      ...products.map((p) => ({
        value: p.id,
        label: `${p.namaProduk} — Rp ${p.hargaJualRp.toLocaleString('id-ID')}/${p.satuan}`,
      })),
    ],
    [products],
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProdukId) ?? null,
    [products, selectedProdukId],
  );

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Sales', href: salesPath('/sales') },
        { label: 'Pengajuan Harga' },
      ]}
      title="Pengajuan Harga"
      subtitle="Estimasi HPP, margin & katalog produk"
      actions={
        user.role !== 'sales' ? (
          <div className="flex flex-wrap items-center gap-2">
            {adminPenawaranLink.external ? (
              <a
                href={adminPenawaranLink.href}
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Buka Dokumen Penawaran</span>
              </a>
            ) : (
              <Link
                to={adminPenawaranLink.href}
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Buka Dokumen Penawaran</span>
              </Link>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="space-y-4 p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator
                className="h-4 w-4 text-[var(--warna-aksen-emas)]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Simulasi Cepat Penawaran
              </h2>
            </div>
            <span className="text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
              {products.length} produk aktif tersinkron
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <Select
                label="Ambil dari Daftar Produk Admin"
                value={selectedProdukId}
                onChange={(e) => handleSelectProduk(e.target.value)}
                options={productOptions}
              />
            </div>
            <div className="sm:col-span-4">
              <StepperInput
                label="Qty"
                min={1}
                max={9999}
                step={1}
                size="md"
                value={qty}
                onValueChange={(val) => handleQtyChange(val)}
              />
            </div>
          </div>

          {selectedProduct && (
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] px-3 py-2 text-[11px] text-[var(--warna-teks-sekunder)]">
              <p className="font-semibold text-[var(--warna-teks-utama)]">
                {selectedProduct.kodeSku
                  ? `[${selectedProduct.kodeSku}] `
                  : ''}
                {selectedProduct.namaProduk}
              </p>
              {selectedProduct.spesifikasi && (
                <p className="mt-0.5 text-[var(--warna-teks-muted)]">
                  {selectedProduct.spesifikasi}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Nama Klien"
              placeholder="Contoh: PT Maju Bersama"
              value={namaKlien}
              onChange={(e) => setNamaKlien(e.target.value)}
            />
            <Input
              label="Nama Proyek / Paket"
              placeholder="Contoh: Pengadaan 10 PC AIO"
              value={namaProyek}
              onChange={(e) => setNamaProyek(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CurrencyInput
              label="Estimasi HPP / Modal (Rp)"
              value={hppRp}
              onValueChange={(_, v) => setHppRp(v)}
            />
            <CurrencyInput
              label="Harga Penawaran Sebelum PPN (Rp)"
              value={hargaJualRp}
              onValueChange={(_, v) => setHargaJualRp(v)}
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--warna-teks-sekunder)]">
            <input
              type="checkbox"
              checked={includePpn}
              onChange={(e) => setIncludePpn(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--warna-border)]"
            />
            <span>
              Sertakan PPN {defaultPpnPersen}% (mengikuti pengaturan dokumen Admin)
            </span>
          </label>
        </Card>

        <Card className="space-y-3 p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Ringkasan Margin &amp; Total
            </h2>
            <Badge
              variant={
                calc.marginPersen >= 15
                  ? 'success'
                  : calc.marginPersen > 0
                    ? 'warning'
                    : 'default'
              }
            >
              Margin {calc.marginPersen}%
            </Badge>
          </div>
          <dl className="space-y-2 text-xs tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[var(--warna-teks-muted)]">Estimasi HPP</dt>
              <dd>Rp {hppRp.toLocaleString('id-ID')}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--warna-teks-muted)]">Harga Penawaran (DPP)</dt>
              <dd>Rp {hargaJualRp.toLocaleString('id-ID')}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--warna-teks-muted)]">Estimasi Laba Kotor</dt>
              <dd
                className={
                  calc.labaKotorRp >= 0
                    ? 'font-semibold text-[var(--warna-sukses)]'
                    : 'font-semibold text-[var(--warna-error)]'
                }
              >
                Rp {calc.labaKotorRp.toLocaleString('id-ID')}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--warna-teks-muted)]">
                PPN {defaultPpnPersen}%
              </dt>
              <dd>Rp {calc.ppnRp.toLocaleString('id-ID')}</dd>
            </div>
            <div className="flex justify-between border-t border-[var(--warna-border)] pt-2 text-sm font-semibold">
              <dt>Total Nilai Penawaran</dt>
              <dd className="text-[var(--warna-aksen-emas)]">
                Rp {calc.totalTagihanRp.toLocaleString('id-ID')}
              </dd>
            </div>
          </dl>
          <p className="rounded-md bg-[var(--warna-latar)] p-2.5 text-[11px] italic text-[var(--warna-teks-muted)]">
            Terbilang: {terbilangRupiah(calc.totalTagihanRp)}
          </p>
          {user.role !== 'sales' && (
            <div className="pt-1">
              {adminPenawaranLink.external ? (
                <a
                  href={adminPenawaranLink.href}
                  className={buttonVariants({
                    variant: 'primary',
                    size: 'sm',
                    className: 'w-full justify-center',
                  })}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Dokumen Penawaran</span>
                </a>
              ) : (
                <Link
                  to={adminPenawaranLink.href}
                  className={buttonVariants({
                    variant: 'primary',
                    size: 'sm',
                    className: 'w-full justify-center',
                  })}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Dokumen Penawaran</span>
                </Link>
              )}
            </div>
          )}
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            Kop surat, nomor otomatis, margin, dan catatan legal mengikuti format resmi yang ditetapkan Admin.
          </p>
        </Card>
      </div>
    </AdminLayout>
  );
}
