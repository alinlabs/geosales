import { Eye, Trash2 } from 'lucide-react';
import { ActionMenu } from '@/components';
import type { GeoMarketingPin } from '@/types/blueprint';
import type { UnifiedMapPin } from '@/services/geomarketing-logic';

export interface DatabaseExtraMitraRowsProps {
  extraMitraGeoPins: UnifiedMapPin[];
  selectedPinId: string | null;
  canWriteCrm: boolean;
  onFocusPin: (pinId: string) => void;
  onRequestDeletePin: (pin: GeoMarketingPin) => void;
}

export function DatabaseExtraMitraRows({
  extraMitraGeoPins,
  selectedPinId,
  canWriteCrm,
  onFocusPin,
  onRequestDeletePin,
}: DatabaseExtraMitraRowsProps) {
  return (
    <>
      {extraMitraGeoPins.map((pin) => {
        const isSelected = pin.id === selectedPinId;
        return (
          <tr
            key={pin.id}
            data-testid={`mitra-row-${pin.id}`}
            className={`border-b border-[var(--warna-border)] last:border-b-0 transition-colors ${
              isSelected
                ? 'bg-[var(--warna-aksen-emas-halus)]/40'
                : 'hover:bg-[var(--warna-permukaan-sekunder)]/40'
            }`}
          >
            <td className="px-4 py-3 whitespace-nowrap align-middle">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Aktif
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
              <span className="text-[var(--warna-teks-muted)]">—</span>
            </td>
            <td className="px-4 py-3 whitespace-nowrap align-middle">
              <span className="tabular-nums text-[var(--warna-teks-muted)]">
                0 produk
              </span>
            </td>
            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap align-middle">
              <span className="text-[var(--warna-teks-muted)]">—</span>
            </td>
            <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
              <ActionMenu
                ariaLabel={`Opsi untuk ${pin.namaLokasi}`}
                items={[
                  {
                    label: 'Lihat Detail',
                    icon: Eye,
                    href: `/admin/database/mitra/${pin.id}`,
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
      })}
    </>
  );
}
