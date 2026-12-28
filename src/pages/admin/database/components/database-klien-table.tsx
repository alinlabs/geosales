import { Eye, Inbox, Trash2 } from 'lucide-react';
import { ActionMenu, Card, DisclosurePanel } from '@/components';
import { formatIndonesiaPhoneWithCode } from '@/lib/utilitas/number-input';
import {
  findMatchingPelangganRecord,
  resolvePotensialProdukKlien,
} from '@/services/pelanggan-logic';
import type { GeoMarketingPin, PelangganRecord } from '@/types/blueprint';
import type { UnifiedMapPin } from '@/services/geomarketing-logic';
import { getKlienKategoriMeta } from '../lib/klien-kategori';

export interface DatabaseKlienTableProps {
  filteredKlienPins: UnifiedMapPin[];
  pelangganRecords: PelangganRecord[];
  selectedPinId: string | null;
  canWriteCrm: boolean;
  canReadWebsiteLeads: boolean;
  websiteLeads: Array<{
    id: string;
    nama: string;
    organisasi?: string | null;
    layananNama: string;
    email?: string | null;
    telepon?: string | null;
    ringkasanKebutuhan: string;
  }>;
  onFocusPin: (pinId: string) => void;
  onRequestDeletePin: (pin: GeoMarketingPin) => void;
}

export function DatabaseKlienTable({
  filteredKlienPins,
  pelangganRecords,
  selectedPinId,
  canWriteCrm,
  canReadWebsiteLeads,
  websiteLeads,
  onFocusPin,
  onRequestDeletePin,
}: DatabaseKlienTableProps) {
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
        <table
          className="w-full min-w-[720px] border-collapse text-left text-xs"
          data-testid="database-klien-list"
        >
          <thead>
            <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
              <th className="px-4 py-3 font-semibold whitespace-nowrap">
                Kategori
              </th>
              <th className="px-4 py-3 font-semibold">Identitas Klien</th>
              <th className="px-4 py-3 font-semibold whitespace-nowrap">
                Potensial
              </th>
              <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                Est. Anggaran
              </th>
              <th className="w-16 px-4 py-3 text-right font-semibold whitespace-nowrap">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredKlienPins.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-xs text-[var(--warna-teks-muted)]"
                >
                  Belum ada data klien yang sesuai. Klik tombol Tambah untuk menambahkan klien beserta koordinat lokasinya.
                </td>
              </tr>
            ) : (
              filteredKlienPins.map((pin) => {
                const isSelected = pin.id === selectedPinId;
                const katMeta = getKlienKategoriMeta(pin.kategori);
                const matchedCustomer = findMatchingPelangganRecord(
                  pelangganRecords,
                  pin.namaLokasi,
                );
                const potensialProduk =
                  resolvePotensialProdukKlien(matchedCustomer);

                return (
                  <tr
                    key={pin.id}
                    data-testid={`klien-row-${pin.id}`}
                    className={`border-b border-[var(--warna-border)] last:border-b-0 transition-colors ${
                      isSelected
                        ? 'bg-[var(--warna-aksen-emas-halus)]/40'
                        : 'hover:bg-[var(--warna-permukaan-sekunder)]/40'
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap align-middle">
                      <span className={`font-semibold ${katMeta.textClass}`}>
                        {katMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="min-w-0">
                        <p className="text-[11px] font-normal leading-tight text-[var(--warna-teks-muted)]">
                          {pin.industri}
                        </p>
                        <button
                          type="button"
                          onClick={() => onFocusPin(pin.id)}
                          className="mt-0.5 text-left text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)] cursor-pointer"
                        >
                          {pin.namaLokasi}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap align-middle">
                      {potensialProduk ? (
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                            {potensialProduk.label}
                          </p>
                          <p className="mt-0.5 text-[11px] font-normal text-[var(--warna-teks-muted)]">
                            {potensialProduk.interactionCount} interaksi · {potensialProduk.statusLabel}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[var(--warna-teks-muted)]">
                          Belum ada riwayat
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums whitespace-nowrap align-middle text-[var(--warna-teks-utama)]">
                      {pin.estimasiNilaiJutaRp > 0
                        ? `Rp ${pin.estimasiNilaiJutaRp.toLocaleString('id-ID')} Juta`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                      <ActionMenu
                        ariaLabel={`Opsi untuk ${pin.namaLokasi}`}
                        items={[
                          {
                            label: 'Lihat Detail',
                            icon: Eye,
                            href: `/admin/database/klien/${pin.id}`,
                          },
                          ...(canWriteCrm && pin.source === 'geomarketing'
                            ? [
                                {
                                  label: 'Hapus',
                                  icon: Trash2,
                                  variant: 'danger' as const,
                                  onClick: () => onRequestDeletePin(pin),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {canReadWebsiteLeads && websiteLeads.length > 0 && (
        <DisclosurePanel
          expandLabel={`Lihat Prospek Masuk dari Website (${websiteLeads.length})`}
          collapseLabel="Tutup Prospek Masuk dari Website"
        >
          <div className="space-y-2.5 pt-2">
            {websiteLeads.map((lead) => (
              <Card key={lead.id} className="p-4 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--warna-teks-utama)]">
                    <Inbox
                      className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>
                      {lead.nama}
                      {lead.organisasi ? ` · ${lead.organisasi}` : ''}
                    </span>
                  </p>
                  <span className="font-semibold text-[var(--warna-aksen-emas)]">
                    {lead.layananNama}
                  </span>
                </div>
                <p className="text-[var(--warna-teks-sekunder)] tabular-nums">
                  {lead.email ?? '-'} ·{' '}
                  {formatIndonesiaPhoneWithCode(lead.telepon) || '-'}
                </p>
                <p className="text-[var(--warna-teks-utama)]">
                  {lead.ringkasanKebutuhan}
                </p>
              </Card>
            ))}
          </div>
        </DisclosurePanel>
      )}
    </div>
  );
}
