import type { FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  ActionMenu,
  Alert,
  Button,
  Card,
  Combobox,
  DateInput,
  Select,
  Textarea,
} from '@/components';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import {
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  getPrincipalHistoryKategoriLabel,
} from '@/services/principal-logic';
import type {
  PrincipalHistoryEntry,
  PrincipalHistoryKategori,
  PrincipalRecord,
} from '@/types/blueprint';

export interface MitraHistorySectionProps {
  principal: PrincipalRecord;
  canWritePrincipal: boolean;
  historyFormOpen: boolean;
  editingHistoryId: string | null;
  savingHistory: boolean;
  hisError: string | null;
  hisTanggal: string;
  setHisTanggal: (v: string) => void;
  hisKategori: PrincipalHistoryKategori;
  setHisKategori: (v: PrincipalHistoryKategori) => void;
  hisProdukId: string;
  setHisProdukId: (v: string) => void;
  produkTerkaitOptions: Array<{
    value: string;
    label: string;
    keywords?: string;
  }>;
  hisDetail: string;
  setHisDetail: (v: string) => void;
  hisRespon: string;
  setHisRespon: (v: string) => void;
  onOpenAdd: () => void;
  onOpenEdit: (entry: PrincipalHistoryEntry) => void;
  onCancelForm: () => void;
  onSubmit: (event: FormEvent) => void;
  onRequestDelete: (entry: PrincipalHistoryEntry) => void;
}

export function MitraHistorySection({
  principal,
  canWritePrincipal,
  historyFormOpen,
  editingHistoryId,
  savingHistory,
  hisError,
  hisTanggal,
  setHisTanggal,
  hisKategori,
  setHisKategori,
  hisProdukId,
  setHisProdukId,
  produkTerkaitOptions,
  hisDetail,
  setHisDetail,
  hisRespon,
  setHisRespon,
  onOpenAdd,
  onOpenEdit,
  onCancelForm,
  onSubmit,
  onRequestDelete,
}: MitraHistorySectionProps) {
  return (
    <section className="space-y-3" data-testid="mitra-detail-history">
      {historyFormOpen && canWritePrincipal ? (
        <form
          onSubmit={onSubmit}
          data-testid="form-history-mitra"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              {editingHistoryId ? 'Edit History' : 'Tambah History'}
            </h2>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCancelForm}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={savingHistory}
                data-testid="btn-simpan-history-mitra"
              >
                Simpan
              </Button>
            </div>
          </div>
          <Card className="p-5 sm:p-6 space-y-4">
            {hisError && <Alert variant="error">{hisError}</Alert>}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <DateInput
                label="Tanggal"
                name="hisTanggal"
                value={hisTanggal}
                onValueChange={setHisTanggal}
              />
              <Select
                label="Kegiatan"
                name="hisKategori"
                value={hisKategori}
                onChange={(e) =>
                  setHisKategori(e.target.value as PrincipalHistoryKategori)
                }
                options={PRINCIPAL_HISTORY_KATEGORI_OPTIONS.map((k) => ({
                  value: k.value,
                  label: k.label,
                }))}
              />
              <Combobox
                label="Produk Terkait (Opsional)"
                name="hisProdukId"
                value={hisProdukId}
                onChange={(e) => setHisProdukId(e.target.value)}
                options={produkTerkaitOptions}
                placeholder="Pilih atau cari produk terkait..."
                emptyMessage="Produk tidak ditemukan"
              />
            </div>
            <Textarea
              label="Keterangan"
              name="hisDetail"
              rows={2}
              required
              value={hisDetail}
              onChange={(e) => setHisDetail(e.target.value)}
              placeholder="Contoh: Negosiasi TOP 30 hari & diskon kuartal..."
            />
            <Textarea
              label="Respon"
              name="hisRespon"
              rows={2}
              value={hisRespon}
              onChange={(e) => setHisRespon(e.target.value)}
              placeholder="Contoh: Disetujui berlaku mulai PO berikutnya..."
            />
          </Card>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
            History
          </h2>
          {canWritePrincipal && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenAdd}
              data-testid="btn-tambah-history-mitra"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>History</span>
            </Button>
          )}
        </div>
      )}

      {principal.riwayat.length === 0 ? (
        !historyFormOpen && (
          <Card className="p-5 sm:p-6">
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Belum ada catatan history untuk mitra ini.
            </p>
          </Card>
        )
      ) : (
        <div
          className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
          data-testid="mitra-history-table"
        >
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                <th className="w-32 px-4 py-3 font-semibold whitespace-nowrap">
                  Tanggal
                </th>
                <th className="w-44 px-4 py-3 font-semibold whitespace-nowrap">
                  Kegiatan
                </th>
                <th className="min-w-[280px] px-4 py-3 font-semibold">
                  Keterangan
                </th>
                <th className="w-56 px-4 py-3 font-semibold">Respon</th>
                {canWritePrincipal && (
                  <th className="w-14 px-3 py-3 text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {principal.riwayat.map((item, rowIndex) => {
                const dateIso = item.tanggal || item.createdAtIso;
                const resolvedProdukNama =
                  (item.produkId
                    ? principal.produk.find((p) => p.id === item.produkId)
                        ?.namaProduk
                    : undefined) ?? item.produkNama;
                return (
                  <tr
                    key={item.id}
                    data-testid={`mitra-history-row-${rowIndex}`}
                    className="border-b border-[var(--warna-border)] last:border-b-0 transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                  >
                    <td className="px-4 py-3 align-top tabular-nums whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                      {formatTanggalSingkatWib(dateIso)}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium whitespace-nowrap text-[var(--warna-teks-utama)]">
                        {getPrincipalHistoryKategoriLabel(item.kategori)}
                      </p>
                      {resolvedProdukNama && (
                        <p
                          data-produk-id={item.produkId ?? ''}
                          className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]"
                        >
                          {resolvedProdukNama}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top text-[var(--warna-teks-utama)] leading-relaxed break-words">
                      {item.detail}
                    </td>
                    <td className="px-4 py-3 align-top text-[var(--warna-teks-sekunder)] leading-relaxed break-words">
                      {item.respon || '—'}
                    </td>
                    {canWritePrincipal && (
                      <td className="px-3 py-2 align-top text-center">
                        <ActionMenu
                          ariaLabel={`Opsi riwayat ${getPrincipalHistoryKategoriLabel(item.kategori)}`}
                          items={[
                            {
                              label: 'Edit',
                              icon: Pencil,
                              onClick: () => onOpenEdit(item),
                            },
                            {
                              label: 'Hapus',
                              icon: Trash2,
                              variant: 'danger',
                              onClick: () => onRequestDelete(item),
                            },
                          ]}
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
