import { useEffect, useMemo, useState } from 'react';
import { Globe2, MapPin, Plus, X } from 'lucide-react';
import { Button, Input, Select } from '@/components';
import {
  INDONESIA_AREA_PRESETS,
  INDONESIA_MACRO_REGIONS,
  normalizeSalesAreaList,
  type CustomSalesAreaItem,
} from '@/services/sales-team-logic';
import { fetchProvinces, type WilayahItem } from '@/services/wilayah-indonesia';

export interface SalesAreaSelectorProps {
  selectedAreas: readonly string[];
  onChange: (nextAreas: string[]) => void;
  customAreas: readonly CustomSalesAreaItem[];
  onAddCustomArea?: (label: string, region: string) => void;
  disabled?: boolean;
  label?: string;
  helperText?: string;
}

export function SalesAreaSelector({
  selectedAreas,
  onChange,
  customAreas,
  onAddCustomArea,
  disabled = false,
  label = 'Cakupan Area / Wilayah Tugas',
  helperText,
}: SalesAreaSelectorProps) {
  const [regionFilter, setRegionFilter] = useState<string>('semua');
  const [newAreaLabel, setNewAreaLabel] = useState('');
  const [newAreaRegion, setNewAreaRegion] = useState<string>('Jabodetabek & Banten');
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [selectedProvincePick, setSelectedProvincePick] = useState('');

  useEffect(() => {
    let mounted = true;
    void fetchProvinces()
      .then((list) => {
        if (mounted) setProvinces(list);
      })
      .catch(() => {
        // Preset wilayah lokal tetap tersedia jika offline
      });
    return () => {
      mounted = false;
    };
  }, []);

  const selectedSet = useMemo(
    () => new Set(selectedAreas.map((a) => a.trim().toLowerCase())),
    [selectedAreas],
  );

  const allPool = useMemo(() => {
    const map = new Map<string, { label: string; region: string; isCustom: boolean }>();
    for (const preset of INDONESIA_AREA_PRESETS) {
      map.set(preset.label.toLowerCase(), {
        label: preset.label,
        region: preset.region,
        isCustom: false,
      });
    }
    for (const custom of customAreas) {
      const key = custom.label.trim().toLowerCase();
      if (!key) continue;
      map.set(key, {
        label: custom.label.trim(),
        region: custom.region || 'Lainnya',
        isCustom: true,
      });
    }
    return Array.from(map.values());
  }, [customAreas]);

  const visiblePool = useMemo(() => {
    if (regionFilter === 'semua') return allPool;
    if (regionFilter === 'kustom') return allPool.filter((i) => i.isCustom);
    return allPool.filter((i) => i.region === regionFilter);
  }, [allPool, regionFilter]);

  function toggleArea(areaLabel: string) {
    if (disabled) return;
    const key = areaLabel.trim().toLowerCase();
    if (selectedSet.has(key)) {
      onChange(selectedAreas.filter((item) => item.trim().toLowerCase() !== key));
    } else {
      onChange(normalizeSalesAreaList([...selectedAreas, areaLabel]));
    }
  }

  function handleAddArea() {
    if (disabled) return;
    const clean = newAreaLabel.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    onAddCustomArea?.(clean, newAreaRegion);
    onChange(normalizeSalesAreaList([...selectedAreas, clean]));
    setNewAreaLabel('');
  }

  function handlePickProvince(provinceName: string) {
    setSelectedProvincePick(provinceName);
    if (!provinceName.trim() || disabled) return;
    onAddCustomArea?.(provinceName.trim(), newAreaRegion);
    onChange(normalizeSalesAreaList([...selectedAreas, provinceName.trim()]));
    setSelectedProvincePick('');
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">{label}</p>
          <span className="text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
            {selectedAreas.length} area dipilih
          </span>
        </div>
        {helperText && (
          <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">{helperText}</p>
        )}
      </div>

      {/* Area Terpilih */}
      <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/40 p-2">
        {selectedAreas.length === 0 ? (
          <span className="px-1 text-[11px] text-[var(--warna-teks-muted)]">
            Belum ada area dipilih — pilih dari daftar wilayah Indonesia atau tambahkan area baru di bawah.
          </span>
        ) : (
          selectedAreas.map((area) => (
            <span
              key={area}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--warna-aksen-emas)]/40 bg-[var(--warna-aksen-emas)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)]"
            >
              <MapPin className="h-3 w-3 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>{area}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => toggleArea(area)}
                  aria-label={`Hapus area ${area}`}
                  className="ml-0.5 cursor-pointer rounded p-0.5 text-[var(--warna-teks-muted)] hover:bg-[var(--warna-permukaan)] hover:text-[var(--warna-error)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))
        )}
      </div>

      {/* Filter Koridor Wilayah */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="w-full sm:w-64">
          <Select
            label="Filter Koridor Pulau / Wilayah"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            options={[
              { value: 'semua', label: 'Semua Wilayah Indonesia' },
              ...INDONESIA_MACRO_REGIONS.map((r) => ({ value: r, label: r })),
              ...(customAreas.length > 0 ? [{ value: 'kustom', label: 'Area Kustom Tim' }] : []),
            ]}
          />
        </div>
        {provinces.length > 0 && (
          <div className="w-full sm:w-64">
            <Select
              label="Pilih Cepat Provinsi (RI)"
              value={selectedProvincePick}
              onChange={(e) => handlePickProvince(e.target.value)}
              disabled={disabled}
              options={[
                { value: '', label: '— Tambah Provinsi Indonesia —' },
                ...provinces.map((p) => ({ value: p.name, label: p.name })),
              ]}
            />
          </div>
        )}
      </div>

      {/* Pilihan Area Tersedia */}
      <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-2.5">
        <div className="flex flex-wrap gap-1.5">
          {visiblePool.map((item) => {
            const active = selectedSet.has(item.label.toLowerCase());
            return (
              <button
                key={item.label}
                type="button"
                disabled={disabled}
                onClick={() => toggleArea(item.label)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors ${
                  active
                    ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas)]/15 font-semibold text-[var(--warna-aksen-emas)]'
                    : 'border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-aksen-emas)]/60 hover:text-[var(--warna-teks-utama)]'
                } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
              >
                <Globe2 className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Form Tambah Area Kustom */}
      {!disabled && (
        <div className="rounded-lg border border-dashed border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)]/30 p-3">
          <p className="mb-2 text-[11px] font-semibold text-[var(--warna-teks-utama)]">
            Tambah Area / Kota / Kabupaten Baru
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <Input
                label="Nama Area Baru"
                value={newAreaLabel}
                onChange={(e) => setNewAreaLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddArea();
                  }
                }}
                placeholder="Contoh: Kota Purwokerto / Kab. Aceh Besar"
              />
            </div>
            <div className="sm:col-span-4">
              <Select
                label="Wilayah / Pulau"
                value={newAreaRegion}
                onChange={(e) => setNewAreaRegion(e.target.value)}
                options={INDONESIA_MACRO_REGIONS.map((r) => ({ value: r, label: r }))}
              />
            </div>
            <div className="sm:col-span-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleAddArea}
                disabled={!newAreaLabel.trim()}
                className="w-full justify-center"
                data-testid="btn-add-custom-area"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Area</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
