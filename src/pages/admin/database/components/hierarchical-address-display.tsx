import type { ReactNode } from 'react';
import type { AlamatHirarki } from '@/types/blueprint';
import {
  formatKabupatenShort,
  getAlamatDetailRows,
  hasAnyAlamatHirarki,
} from '../lib/address-helpers';

export interface HierarchicalAddressDisplayProps {
  alamat?: AlamatHirarki | null;
  fallbackText?: string;
  coordinates?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  bordered?: boolean;
  rightAction?: ReactNode;
}

function resolveDisplayCoord(
  raw: number | string | null | undefined,
  fallbackPart: string,
): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw.toFixed(5);
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return fallbackPart || '-';
}

export function HierarchicalAddressDisplay({
  alamat,
  fallbackText = 'Belum dilengkapi',
  coordinates,
  latitude,
  longitude,
  bordered = true,
  rightAction,
}: HierarchicalAddressDisplayProps) {
  const cleanCoords = coordinates?.trim() || '';
  const coordParts = cleanCoords ? cleanCoords.split(',').map((p) => p.trim()) : [];
  const latDisplay = resolveDisplayCoord(latitude, coordParts[0] ?? '');
  const lngDisplay = resolveDisplayCoord(longitude, coordParts[1] ?? '');

  const dlClassName = bordered
    ? 'grid grid-cols-1 gap-x-6 gap-y-3 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5 sm:grid-cols-2 lg:grid-cols-4'
    : 'grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4';
  const dtClassName = bordered
    ? 'text-[11px] text-[var(--warna-teks-muted)]'
    : 'text-[var(--warna-teks-muted)]';

  if (!hasAnyAlamatHirarki(alamat)) {
    return (
      <div
        data-testid="hierarchical-address-display"
        className="text-xs"
      >
        <dl className={dlClassName}>
          <div>
            <dt className={dtClassName}>
              Latitude
            </dt>
            <dd className="mt-0.5 font-medium tabular-nums text-[var(--warna-teks-utama)]">
              {latDisplay}
            </dd>
          </div>
          <div>
            <dt className={dtClassName}>
              Longitude
            </dt>
            <dd className="mt-0.5 font-medium tabular-nums text-[var(--warna-teks-utama)]">
              {lngDisplay}
            </dd>
          </div>
          {rightAction ? (
            <>
              <div className="min-w-0 pt-1 sm:col-span-1 lg:col-span-2">
                <dt className={dtClassName}>
                  Kota / Alamat
                </dt>
                <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words">
                  {formatKabupatenShort(fallbackText) || fallbackText}
                </dd>
              </div>
              <div className="flex items-end pt-1 sm:col-span-1 lg:col-span-2">
                {rightAction}
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              <dt className={dtClassName}>
                Kota / Alamat
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words">
                {formatKabupatenShort(fallbackText) || fallbackText}
              </dd>
            </div>
          )}
        </dl>
      </div>
    );
  }

  const rows = getAlamatDetailRows(alamat, {
    coordinates: cleanCoords,
    latitude,
    longitude,
  });

  return (
    <div
      data-testid="hierarchical-address-display"
      className="text-xs"
    >
      <dl className={dlClassName}>
        {rows.map((row) =>
          row.fullWidth && rightAction ? (
            <div key={row.label} className="contents">
              <div className="min-w-0 pt-1 sm:col-span-1 lg:col-span-2">
                <dt className={dtClassName}>
                  {row.label}
                </dt>
                <dd className="mt-0.5 font-medium tabular-nums text-[var(--warna-teks-utama)] break-words">
                  {row.value}
                </dd>
              </div>
              <div className="flex items-end pt-1 sm:col-span-1 lg:col-span-2">
                {rightAction}
              </div>
            </div>
          ) : (
            <div
              key={row.label}
              className={row.fullWidth ? 'col-span-full pt-1' : undefined}
            >
              <dt className={dtClassName}>
                {row.label}
              </dt>
              <dd className="mt-0.5 font-medium tabular-nums text-[var(--warna-teks-utama)] break-words">
                {row.value}
              </dd>
            </div>
          ),
        )}
      </dl>
    </div>
  );
}
