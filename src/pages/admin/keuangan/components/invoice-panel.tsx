import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  CheckCircle2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CurrencyInput,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components';
import {
  computeInvoiceTotals,
  computeReceivableAging,
  generateNextInvoiceNumber,
  INVOICE_STATUS_LABELS,
  resolveEffectiveInvoiceStatus,
} from '@/services/keuangan-accounting';
import {
  generatePortalEntityId,
  deleteInvoiceRecord,
  saveInvoiceRecord,
} from '@/services/portal-extensions-db';
import { saveLocalFinanceEntry } from '@/services/local-portal-db';
import { getTodayWibDateIso } from '@/services/sales-logic';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import type {
  BlueprintDivisiId,
  GeoMarketingPin,
  InvoiceLineItem,
  InvoiceRecord,
  InvoiceStatus,
} from '@/types/blueprint';

export interface InvoicePanelProps {
  invoices: InvoiceRecord[];
  pins: GeoMarketingPin[];
  canWrite: boolean;
  userNama: string;
  onInvoicesChanged: (next: InvoiceRecord[]) => void;
  onFinanceEntryAdded?: () => void;
}

function emptyItem(): InvoiceLineItem {
  return {
    id: generatePortalEntityId('itm'),
    deskripsi: '',
    qty: 1,
    satuan: 'unit',
    hargaSatuanRp: 0,
  };
}

export function InvoicePanel({
  invoices,
  pins,
  canWrite,
  userNama,
  onInvoicesChanged,
  onFinanceEntryAdded,
}: InvoicePanelProps) {
  const { pushFeedback } = useToast();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [modalOpen, setModalOpen] = useState(false);

  const [selectedPinId, setSelectedPinId] = useState('');
  const [klienNama, setKlienNama] = useState('');
  const [klienAlamat, setKlienAlamat] = useState('');
  const [klienKontak, setKlienKontak] = useState('');
  const [divisi, setDivisi] = useState<BlueprintDivisiId | 'korporat'>('gmg_technology');
  const [tanggalTerbit, setTanggalTerbit] = useState(todayIso);
  const [jatuhTempo, setJatuhTempo] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [items, setItems] = useState<InvoiceLineItem[]>(() => [emptyItem()]);
  const [diskonPersen, setDiskonPersen] = useState(0);
  const [ppnPersen, setPpnPersen] = useState(11);
  const [syaratPembayaran, setSyaratPembayaran] = useState('NET 14 hari sejak invoice diterbitkan');
  const [infoRekening, setInfoRekening] = useState('Transfer bank resmi a.n. PT Galaksi Mitra Gemilang');
  const [catatan, setCatatan] = useState('');

  const aging = useMemo(
    () => computeReceivableAging(invoices, todayIso),
    [invoices, todayIso],
  );

  const draftTotals = useMemo(
    () => computeInvoiceTotals(items, diskonPersen, ppnPersen),
    [items, diskonPersen, ppnPersen],
  );

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (filterStatus === 'semua') return true;
      return resolveEffectiveInvoiceStatus(inv, todayIso) === filterStatus;
    });
  }, [invoices, filterStatus, todayIso]);

  function handleSelectPin(pinId: string) {
    setSelectedPinId(pinId);
    const pin = pins.find((p) => p.id === pinId);
    if (!pin) return;
    setKlienNama(pin.namaLokasi);
    setKlienAlamat(pin.alamatSingkat || pin.kotaProvinsi);
    setKlienKontak(pin.kontakPic || pin.kontakPerusahaan?.telepon || '');
    setDivisi(pin.divisiMinat);
  }

  function handleUpdateItem(
    id: string,
    patch: Partial<Omit<InvoiceLineItem, 'id'>>,
  ) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  function handleCreateInvoice() {
    if (!klienNama.trim()) {
      pushFeedback({ ok: false, message: 'Nama klien wajib diisi.' });
      return;
    }
    const validItems = items.filter((it) => it.deskripsi.trim() && it.qty > 0);
    if (validItems.length === 0) {
      pushFeedback({
        ok: false,
        message: 'Tambahkan minimal 1 item tagihan dengan deskripsi dan jumlah.',
      });
      return;
    }

    const ts = new Date().toISOString();
    const nomorInvoice = generateNextInvoiceNumber(invoices, tanggalTerbit);
    const record: InvoiceRecord = {
      id: generatePortalEntityId('inv'),
      nomorInvoice,
      klienId: selectedPinId || undefined,
      klienNama: klienNama.trim(),
      klienAlamat: klienAlamat.trim(),
      klienKontak: klienKontak.trim(),
      divisi,
      tanggalTerbit,
      jatuhTempo,
      status: 'terkirim',
      items: validItems,
      diskonPersen: Number(diskonPersen) || 0,
      ppnPersen: Number(ppnPersen) || 0,
      catatan: catatan.trim(),
      syaratPembayaran: syaratPembayaran.trim(),
      infoRekening: infoRekening.trim(),
      recordedByNama: userNama,
      createdAtIso: ts,
      updatedAtIso: ts,
    };

    const next = saveInvoiceRecord(record);
    onInvoicesChanged(next);
    setModalOpen(false);
    setSelectedPinId('');
    setKlienNama('');
    setKlienAlamat('');
    setKlienKontak('');
    setItems([emptyItem()]);
    setDiskonPersen(0);
    setCatatan('');
    pushFeedback({
      ok: true,
      message: `Invoice ${nomorInvoice} berhasil dibuat dan siap dicetak.`,
    });
  }

  async function handleMarkPaid(inv: InvoiceRecord) {
    const ts = new Date().toISOString();
    const updated: InvoiceRecord = {
      ...inv,
      status: 'lunas',
      dibayarAtIso: ts,
      updatedAtIso: ts,
    };
    const next = saveInvoiceRecord(updated);
    onInvoicesChanged(next);

    const { totalRp } = computeInvoiceTotals(
      inv.items,
      inv.diskonPersen,
      inv.ppnPersen,
    );
    try {
      await saveLocalFinanceEntry({
        id: generatePortalEntityId('fin'),
        tanggal: todayIso,
        jenis: 'pemasukan',
        kategoriPos: 'Pelunasan Invoice',
        divisi: inv.divisi,
        deskripsi: `Pelunasan ${inv.nomorInvoice} — ${inv.klienNama}`,
        nominalRp: totalRp,
        referensiDokumen: inv.nomorInvoice,
        recordedByNama: userNama,
        createdAtIso: ts,
      });
      onFinanceEntryAdded?.();
    } catch {
      // Invoice tetap lunas meski sync transaksi kas gagal
    }

    pushFeedback({
      ok: true,
      message: `Invoice ${inv.nomorInvoice} ditandai Lunas dan dicatat ke arus masuk kas.`,
    });
  }

  function handleDelete(inv: InvoiceRecord) {
    const next = deleteInvoiceRecord(inv.id);
    onInvoicesChanged(next);
    pushFeedback({
      ok: true,
      message: `Invoice ${inv.nomorInvoice} dihapus.`,
    });
  }

  const badgeVariant = (status: InvoiceStatus) => {
    if (status === 'lunas') return 'success' as const;
    if (status === 'jatuh_tempo') return 'danger' as const;
    if (status === 'terkirim') return 'warning' as const;
    if (status === 'batal') return 'danger' as const;
    return 'default' as const;
  };

  return (
    <div className="space-y-4">
      {/* Aging Piutang Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <Card className="p-3.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Piutang Aktif</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-aksen-emas)] sm:text-lg">
            Rp {aging.totalPiutangRp.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            {aging.jumlahUnpaid} invoice belum lunas
          </p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Belum Jatuh Tempo</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-sukses)] sm:text-lg">
            Rp {aging.belumJatuhTempoRp.toLocaleString('id-ID')}
          </p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Lewat 1–30 Hari</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-peringatan)] sm:text-lg">
            Rp {aging.hari1_30Rp.toLocaleString('id-ID')}
          </p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)]">Lewat &gt; 30 Hari</p>
          <p className="mt-1 text-base font-semibold text-[var(--warna-error)] sm:text-lg">
            Rp {(aging.hari31_60Rp + aging.hari61PlusRp).toLocaleString('id-ID')}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Filter status invoice"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="h-9 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
        >
          <option value="semua">Semua Status</option>
          <option value="terkirim">Menunggu Pembayaran</option>
          <option value="jatuh_tempo">Jatuh Tempo</option>
          <option value="lunas">Lunas</option>
          <option value="draft">Draf</option>
        </select>

        {canWrite && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setModalOpen(true)}
            data-testid="btn-buat-invoice"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Buat Invoice</span>
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        {filteredInvoices.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            Belum ada invoice. Klik <strong>Buat Invoice</strong> untuk membuat tagihan resmi yang siap dicetak.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="px-4 py-3 font-semibold">Nomor Invoice</th>
                  <th className="px-4 py-3 font-semibold">Klien</th>
                  <th className="px-4 py-3 font-semibold">Terbit / Jatuh Tempo</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Total Tagihan</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {filteredInvoices.map((inv) => {
                  const effective = resolveEffectiveInvoiceStatus(inv, todayIso);
                  const totals = computeInvoiceTotals(
                    inv.items,
                    inv.diskonPersen,
                    inv.ppnPersen,
                  );
                  return (
                    <tr key={inv.id} className="hover:bg-[var(--warna-permukaan-sekunder)]/40">
                      <td className="px-4 py-3 font-semibold text-[var(--warna-teks-utama)]">
                        {inv.nomorInvoice}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--warna-teks-utama)]">
                          {inv.klienNama}
                        </p>
                        <p className="text-[11px] text-[var(--warna-teks-muted)]">
                          {inv.items.length} item
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                        <div>{formatTanggalSingkatWib(inv.tanggalTerbit)}</div>
                        <div className="text-[11px] text-[var(--warna-teks-muted)]">
                          Tempo: {formatTanggalSingkatWib(inv.jatuhTempo)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={badgeVariant(effective)}>
                          {INVOICE_STATUS_LABELS[effective]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[var(--warna-teks-utama)]">
                        Rp {totals.totalRp.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/admin/keuangan/invoice/${inv.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--warna-border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)]"
                          >
                            <Printer className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                            <span>Cetak</span>
                          </Link>
                          {canWrite && effective !== 'lunas' && effective !== 'batal' && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleMarkPaid(inv)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--warna-sukses)]" aria-hidden="true" />
                              <span>Lunas</span>
                            </Button>
                          )}
                          {canWrite && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(inv)}
                              aria-label="Hapus invoice"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[var(--warna-error)]" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buat Invoice Baru"
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-xs tabular-nums">
              <span className="text-[var(--warna-teks-muted)]">Total: </span>
              <strong className="text-[var(--warna-aksen-emas)]">
                Rp {draftTotals.totalRp.toLocaleString('id-ID')}
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
                Tutup
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={handleCreateInvoice}>
                Simpan Invoice
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Pilih Klien dari Database (Opsional)"
              value={selectedPinId}
              onChange={(e) => handleSelectPin(e.target.value)}
              options={[
                { value: '', label: '— Isi manual —' },
                ...pins.map((p) => ({ value: p.id, label: p.namaLokasi })),
              ]}
            />
            <Select
              label="Divisi"
              value={divisi}
              onChange={(e) => setDivisi(e.target.value as BlueprintDivisiId | 'korporat')}
              options={[
                { value: 'gmg_technology', label: 'GMG Technology' },
                { value: 'ruangkarya', label: 'Ruangkarya' },
                { value: 'korporat', label: 'Korporat PT GMG' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nama Klien"
              required
              value={klienNama}
              onChange={(e) => setKlienNama(e.target.value)}
              placeholder="PT Contoh Sejahtera"
            />
            <Input
              label="Kontak / PIC Klien"
              value={klienKontak}
              onChange={(e) => setKlienKontak(e.target.value)}
              placeholder="Nama / Email / WhatsApp"
            />
          </div>
          <Input
            label="Alamat Klien"
            value={klienAlamat}
            onChange={(e) => setKlienAlamat(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Input
              label="Tgl Terbit"
              type="date"
              value={tanggalTerbit}
              onChange={(e) => setTanggalTerbit(e.target.value)}
            />
            <Input
              label="Jatuh Tempo"
              type="date"
              value={jatuhTempo}
              onChange={(e) => setJatuhTempo(e.target.value)}
            />
            <Input
              label="Diskon (%)"
              type="number"
              min={0}
              max={100}
              value={diskonPersen}
              onChange={(e) => setDiskonPersen(Number(e.target.value) || 0)}
            />
            <Input
              label="PPN (%)"
              type="number"
              min={0}
              max={100}
              value={ppnPersen}
              onChange={(e) => setPpnPersen(Number(e.target.value) || 0)}
            />
          </div>

          <div className="space-y-2 rounded-lg border border-[var(--warna-border)] p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                Rincian Item Tagihan
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label="Tambah Item"
                title="Tambah Item"
                onClick={() => setItems((prev) => [...prev, emptyItem()])}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  <span className="hidden sm:inline">Tambah </span>Item
                </span>
              </Button>
            </div>
            {items.map((item) => (
              <div key={item.id} className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                  <Input
                    label="Deskripsi"
                    value={item.deskripsi}
                    onChange={(e) =>
                      handleUpdateItem(item.id, { deskripsi: e.target.value })
                    }
                    placeholder="PC All In One / Jasa Instalasi"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Qty"
                    type="number"
                    min={1}
                    value={item.qty}
                    onChange={(e) =>
                      handleUpdateItem(item.id, {
                        qty: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-4">
                  <CurrencyInput
                    label="Harga Satuan (Rp)"
                    value={item.hargaSatuanRp}
                    onValueChange={(_, val) =>
                      handleUpdateItem(item.id, { hargaSatuanRp: val })
                    }
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={items.length === 1}
                    onClick={() =>
                      setItems((prev) => prev.filter((it) => it.id !== item.id))
                    }
                    aria-label="Hapus item"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--warna-error)]" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Input
            label="Info Rekening Pembayaran"
            value={infoRekening}
            onChange={(e) => setInfoRekening(e.target.value)}
          />
          <Textarea
            label="Catatan Invoice"
            rows={2}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
