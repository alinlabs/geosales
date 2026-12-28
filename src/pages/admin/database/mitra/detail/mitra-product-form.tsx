import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  CurrencyInput,
  Input,
  Select,
} from '@/components';
import {
  MITRA_SPESIALISASI_OPTIONS,
  type evaluateProductProfitability,
} from '@/services/principal-logic';
import type { MitraSpesialisasi } from '@/types/blueprint';
import { formatRupiah } from './mitra-detail-utils';

export interface MitraProductFormProps {
  editingProductId: string | null;
  savingProduct: boolean;
  prdError: string | null;
  prdNama: string;
  setPrdNama: (v: string) => void;
  prdSku: string;
  setPrdSku: (v: string) => void;
  prdSpesialisasi: MitraSpesialisasi;
  setPrdSpesialisasi: (v: MitraSpesialisasi) => void;
  prdKategori: string;
  setPrdKategori: (v: string) => void;
  prdSatuan: string;
  setPrdSatuan: (v: string) => void;
  prdMinOrder: string;
  setPrdMinOrder: (v: string) => void;
  prdHargaPrincipal: string;
  onChangeHargaPrincipal: (raw: string) => void;
  prdHargaJual: string;
  onChangeHargaJual: (raw: string) => void;
  prdMarginPersen: string;
  onChangeMarginPersen: (raw: string) => void;
  previewProfitability: ReturnType<typeof evaluateProductProfitability> | null;
  prdGaransi: string;
  setPrdGaransi: (v: string) => void;
  prdSpekItems: string[];
  setPrdSpekItems: Dispatch<SetStateAction<string[]>>;
  prdCatatanHarga: string;
  setPrdCatatanHarga: (v: string) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}

export function MitraProductForm({
  editingProductId,
  savingProduct,
  prdError,
  prdNama,
  setPrdNama,
  prdSku,
  setPrdSku,
  prdSpesialisasi,
  setPrdSpesialisasi,
  prdKategori,
  setPrdKategori,
  prdSatuan,
  setPrdSatuan,
  prdMinOrder,
  setPrdMinOrder,
  prdHargaPrincipal,
  onChangeHargaPrincipal,
  prdHargaJual,
  onChangeHargaJual,
  prdMarginPersen,
  onChangeMarginPersen,
  previewProfitability,
  prdGaransi,
  setPrdGaransi,
  prdSpekItems,
  setPrdSpekItems,
  prdCatatanHarga,
  setPrdCatatanHarga,
  onSubmit,
  onCancel,
}: MitraProductFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
          {editingProductId ? 'Edit Produk & Harga' : 'Tambah Produk'}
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
            isLoading={savingProduct}
            data-testid="btn-simpan-produk-mitra"
          >
            Simpan Produk
          </Button>
        </div>
      </div>
      <Card className="p-5 sm:p-6 space-y-4">
        {prdError && <Alert variant="error">{prdError}</Alert>}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input
            label="Nama Produk"
            name="prdNama"
            required
            value={prdNama}
            onChange={(e) => setPrdNama(e.target.value)}
          />
          <Input
            label="SKU (Opsional)"
            name="prdSku"
            value={prdSku}
            onChange={(e) => setPrdSku(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <Select
            label="Spesialisasi"
            name="prdSpesialisasi"
            value={prdSpesialisasi}
            onChange={(e) =>
              setPrdSpesialisasi(e.target.value as MitraSpesialisasi)
            }
            options={MITRA_SPESIALISASI_OPTIONS.map((s) => ({
              value: s.value,
              label: s.label,
            }))}
          />
          <Input
            label="Sub-lini / Tipe (Opsional)"
            name="prdKategori"
            value={prdKategori}
            onChange={(e) => setPrdKategori(e.target.value)}
            placeholder="Contoh: Hardware / Software / Kemasan"
          />
          <Input
            label="Satuan"
            name="prdSatuan"
            required
            value={prdSatuan}
            onChange={(e) => setPrdSatuan(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Minimum Order (Opsional)"
            name="prdMinOrder"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={prdMinOrder}
            onChange={(e) => setPrdMinOrder(e.target.value)}
            placeholder="Contoh: 1"
          />
          <CurrencyInput
            label="Harga Mitra / Modal (Rp)"
            name="prdHargaPrincipal"
            min={1}
            required
            value={prdHargaPrincipal}
            onValueChange={onChangeHargaPrincipal}
          />
          <CurrencyInput
            label="Harga Jual Rekomendasi (Rp)"
            name="prdHargaJual"
            min={0}
            value={prdHargaJual}
            onValueChange={onChangeHargaJual}
          />
          <Input
            label="Margin (%)"
            name="prdMarginPersen"
            type="number"
            step="0.1"
            max={99.9}
            inputMode="decimal"
            value={prdMarginPersen}
            onChange={(e) => onChangeMarginPersen(e.target.value)}
            placeholder="Contoh: 25"
          />
        </div>

        {previewProfitability && (
          <div
            data-testid="product-profitability-preview"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] px-4 py-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${previewProfitability.dotClass}`}
              />
              <span className="text-[var(--warna-teks-sekunder)]">
                Tolak Ukur Jual Kembali:
              </span>
              <span className={`font-semibold ${previewProfitability.textClass}`}>
                {previewProfitability.label}
              </span>
            </div>
            {previewProfitability.profitRp !== null &&
              previewProfitability.marginPersen !== null && (
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="text-[var(--warna-teks-sekunder)]">
                    Untung:{' '}
                    <strong className="text-[var(--warna-teks-utama)]">
                      {formatRupiah(previewProfitability.profitRp)}
                    </strong>
                  </span>
                  <span className="text-[var(--warna-teks-sekunder)]">
                    Margin:{' '}
                    <strong className={previewProfitability.textClass}>
                      {String(previewProfitability.marginPersen).replace('.', ',')}%
                    </strong>
                  </span>
                </div>
              )}
          </div>
        )}

        <Input
          label="Garansi / SLA (Opsional)"
          name="prdGaransi"
          value={prdGaransi}
          onChange={(e) => setPrdGaransi(e.target.value)}
        />
        <div className="space-y-2" data-testid="prd-spek-list">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-normal text-[var(--warna-teks-muted)]">
              Spesifikasi (Opsional)
            </span>
            <button
              type="button"
              aria-label="Tambah Baris"
              title="Tambah Baris"
              onClick={() => setPrdSpekItems((prev) => [...prev, ''])}
              data-testid="btn-add-spek-row"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                <span className="hidden sm:inline">Tambah </span>Baris
              </span>
            </button>
          </div>
          <div className="space-y-2">
            {prdSpekItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  name={`prdSpek_${idx}`}
                  value={item}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPrdSpekItems((prev) =>
                      prev.map((row, rowIdx) =>
                        rowIdx === idx ? nextVal : row,
                      ),
                    );
                  }}
                  data-testid={`prd-spek-input-${idx}`}
                  placeholder={`Baris spesifikasi ${idx + 1}...`}
                  aria-label={`Spesifikasi baris ${idx + 1}`}
                  className="w-full min-h-10 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3.5 py-2 text-sm text-[var(--warna-teks-utama)] placeholder:text-[var(--warna-teks-muted)] transition-colors hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPrdSpekItems((prev) => {
                      if (prev.length <= 1) return [''];
                      return prev.filter((_, rowIdx) => rowIdx !== idx);
                    });
                  }}
                  data-testid={`btn-remove-spek-row-${idx}`}
                  aria-label={`Hapus baris spesifikasi ${idx + 1}`}
                  title="Hapus baris"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border)] text-[var(--warna-teks-muted)] transition-colors hover:border-[var(--warna-border-kuat)] hover:text-[var(--warna-error)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
        <Input
          label="Catatan Perubahan Harga (Opsional)"
          name="prdCatatanHarga"
          value={prdCatatanHarga}
          onChange={(e) => setPrdCatatanHarga(e.target.value)}
        />
      </Card>
    </form>
  );
}
