import { Card } from '@/components';
import type { GeoMarketingPin } from '@/types/blueprint';

export interface KlienStatCardsProps {
  pin: GeoMarketingPin;
  kategoriDisplay: {
    label: string;
    dotClass: string;
  };
}

export function KlienStatCards({ pin, kategoriDisplay }: KlienStatCardsProps) {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      data-testid="klien-stat-cards"
    >
      <Card className="p-5 sm:px-6 sm:py-5" data-testid="klien-stat-industri">
        <p className="text-xs text-[var(--warna-teks-muted)]">Industri</p>
        <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)] break-words">
          {pin.industri}
        </p>
      </Card>

      <Card
        className="flex items-center justify-between gap-4 p-5 sm:px-6 sm:py-5"
        data-testid="klien-stat-kategori"
      >
        <div className="min-w-0">
          <p className="text-xs text-[var(--warna-teks-muted)]">Kategori</p>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)]">
            {kategoriDisplay.label}
          </p>
        </div>
        <span
          aria-hidden="true"
          data-testid="klien-kategori-dot"
          className={`h-3 w-3 shrink-0 rounded-full ${kategoriDisplay.dotClass}`}
        />
      </Card>

      <Card className="p-5 sm:px-6 sm:py-5" data-testid="klien-stat-potensial">
        <p className="text-xs text-[var(--warna-teks-muted)]">
          Estimasi Anggaran
        </p>
        <p className="mt-1.5 text-lg font-semibold leading-snug tabular-nums text-[var(--warna-teks-utama)]">
          {pin.estimasiNilaiJutaRp > 0
            ? `Rp ${pin.estimasiNilaiJutaRp.toLocaleString('id-ID')} Juta`
            : 'Belum diestimasi'}
        </p>
      </Card>
    </div>
  );
}
