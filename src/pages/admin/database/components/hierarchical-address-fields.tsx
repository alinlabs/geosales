import { useCallback, useEffect, useState } from 'react';
import { MapPin, RefreshCw } from 'lucide-react';
import { Input, Select } from '@/components';
import {
  fetchDistricts,
  fetchProvinces,
  fetchRegencies,
  fetchVillages,
  findWilayahByIdOrName,
  type WilayahItem,
} from '@/services/wilayah-indonesia';
import type { AlamatHirarki } from '@/types/blueprint';
import { sanitizeDigits } from '../lib/address-helpers';

export interface HierarchicalAddressFieldsProps {
  value: AlamatHirarki;
  onChange: (next: AlamatHirarki) => void;
  onCitySelected?: (kotaName: string, provinsiName: string) => void;
  heading?: string;
  idPrefix?: string;
  required?: boolean;
}

export function HierarchicalAddressFields({
  value,
  onChange,
  onCitySelected,
  heading = 'Alamat Lengkap (Berhirarki)',
  idPrefix = 'alamat',
  required = true,
}: HierarchicalAddressFieldsProps) {
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [regencies, setRegencies] = useState<WilayahItem[]>([]);
  const [districts, setDistricts] = useState<WilayahItem[]>([]);
  const [villages, setVillages] = useState<WilayahItem[]>([]);

  const [loadingProv, setLoadingProv] = useState(false);
  const [loadingReg, setLoadingReg] = useState(false);
  const [loadingDist, setLoadingDist] = useState(false);
  const [loadingVil, setLoadingVil] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const loadProvinces = useCallback(async () => {
    setLoadingProv(true);
    setApiError(null);
    try {
      const items = await fetchProvinces();
      setProvinces(items);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar wilayah dari API Emsifa.',
      );
    } finally {
      setLoadingProv(false);
    }
  }, []);

  useEffect(() => {
    void loadProvinces();
  }, [loadProvinces, reloadNonce]);

  // Resolve provinsiId automatically when editing a record
  useEffect(() => {
    if (provinces.length === 0 || (!value.provinsiId && !value.provinsi)) return;
    if (value.provinsiId && provinces.some((p) => p.id === value.provinsiId)) return;
    const match = findWilayahByIdOrName(provinces, value.provinsiId, value.provinsi);
    if (match && (match.id !== value.provinsiId || match.name !== value.provinsi)) {
      onChange({ ...value, provinsiId: match.id, provinsi: match.name });
    }
  }, [provinces, value, onChange]);

  // Load regencies whenever provinsiId changes
  useEffect(() => {
    let active = true;
    if (!value.provinsiId) {
      setRegencies([]);
      return () => {
        active = false;
      };
    }
    setLoadingReg(true);
    setApiError(null);
    fetchRegencies(value.provinsiId)
      .then((items) => {
        if (!active) return;
        setRegencies(items);
      })
      .catch((err) => {
        if (!active) return;
        setApiError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat daftar kota/kabupaten.',
        );
      })
      .finally(() => {
        if (active) setLoadingReg(false);
      });
    return () => {
      active = false;
    };
  }, [value.provinsiId, reloadNonce]);

  // Resolve kotaKabId automatically when regencies load
  useEffect(() => {
    if (regencies.length === 0 || (!value.kotaKabId && !value.kotaKab)) return;
    if (value.kotaKabId && regencies.some((r) => r.id === value.kotaKabId)) return;
    const match = findWilayahByIdOrName(regencies, value.kotaKabId, value.kotaKab);
    if (match && (match.id !== value.kotaKabId || match.name !== value.kotaKab)) {
      onChange({ ...value, kotaKabId: match.id, kotaKab: match.name });
    }
  }, [regencies, value, onChange]);

  // Load districts whenever kotaKabId changes
  useEffect(() => {
    let active = true;
    if (!value.kotaKabId) {
      setDistricts([]);
      return () => {
        active = false;
      };
    }
    setLoadingDist(true);
    setApiError(null);
    fetchDistricts(value.kotaKabId)
      .then((items) => {
        if (!active) return;
        setDistricts(items);
      })
      .catch((err) => {
        if (!active) return;
        setApiError(
          err instanceof Error ? err.message : 'Gagal memuat daftar kecamatan.',
        );
      })
      .finally(() => {
        if (active) setLoadingDist(false);
      });
    return () => {
      active = false;
    };
  }, [value.kotaKabId, reloadNonce]);

  // Resolve kecamatanId automatically when districts load
  useEffect(() => {
    if (districts.length === 0 || (!value.kecamatanId && !value.kecamatan)) return;
    if (value.kecamatanId && districts.some((d) => d.id === value.kecamatanId)) return;
    const match = findWilayahByIdOrName(districts, value.kecamatanId, value.kecamatan);
    if (match && (match.id !== value.kecamatanId || match.name !== value.kecamatan)) {
      onChange({ ...value, kecamatanId: match.id, kecamatan: match.name });
    }
  }, [districts, value, onChange]);

  // Load villages whenever kecamatanId changes
  useEffect(() => {
    let active = true;
    if (!value.kecamatanId) {
      setVillages([]);
      return () => {
        active = false;
      };
    }
    setLoadingVil(true);
    setApiError(null);
    fetchVillages(value.kecamatanId)
      .then((items) => {
        if (!active) return;
        setVillages(items);
      })
      .catch((err) => {
        if (!active) return;
        setApiError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat daftar desa/kelurahan.',
        );
      })
      .finally(() => {
        if (active) setLoadingVil(false);
      });
    return () => {
      active = false;
    };
  }, [value.kecamatanId, reloadNonce]);

  // Resolve desaKelurahanId automatically when villages load
  useEffect(() => {
    if (villages.length === 0 || (!value.desaKelurahanId && !value.desaKelurahan)) {
      return;
    }
    if (value.desaKelurahanId && villages.some((v) => v.id === value.desaKelurahanId)) {
      return;
    }
    const match = findWilayahByIdOrName(
      villages,
      value.desaKelurahanId,
      value.desaKelurahan,
    );
    if (match && (match.id !== value.desaKelurahanId || match.name !== value.desaKelurahan)) {
      onChange({
        ...value,
        desaKelurahanId: match.id,
        desaKelurahan: match.name,
      });
    }
  }, [villages, value, onChange]);

  function handleProvinsiChange(nextId: string) {
    const selected = provinces.find((p) => p.id === nextId);
    setRegencies([]);
    setDistricts([]);
    setVillages([]);
    onChange({
      ...value,
      provinsiId: selected?.id ?? '',
      provinsi: selected?.name ?? '',
      kotaKabId: '',
      kotaKab: '',
      kecamatanId: '',
      kecamatan: '',
      desaKelurahanId: '',
      desaKelurahan: '',
    });
  }

  function handleKotaChange(nextId: string) {
    const selected = regencies.find((r) => r.id === nextId);
    setDistricts([]);
    setVillages([]);
    onChange({
      ...value,
      kotaKabId: selected?.id ?? '',
      kotaKab: selected?.name ?? '',
      kecamatanId: '',
      kecamatan: '',
      desaKelurahanId: '',
      desaKelurahan: '',
    });
    if (selected && onCitySelected) {
      onCitySelected(selected.name, value.provinsi);
    }
  }

  function handleKecamatanChange(nextId: string) {
    const selected = districts.find((d) => d.id === nextId);
    setVillages([]);
    onChange({
      ...value,
      kecamatanId: selected?.id ?? '',
      kecamatan: selected?.name ?? '',
      desaKelurahanId: '',
      desaKelurahan: '',
    });
  }

  function handleDesaChange(nextId: string) {
    const selected = villages.find((v) => v.id === nextId);
    onChange({
      ...value,
      desaKelurahanId: selected?.id ?? '',
      desaKelurahan: selected?.name ?? '',
    });
  }

  function buildOptionsWithFallback(
    items: readonly WilayahItem[],
    currentId: string | undefined,
    currentName: string,
    placeholder: string,
  ): Array<{ value: string; label: string }> {
    const list = items.map((item) => ({ value: item.id, label: item.name }));
    const cleanId = currentId?.trim() ?? '';
    const cleanName = currentName.trim();
    if (cleanId && cleanName && !items.some((item) => item.id === cleanId)) {
      list.unshift({ value: cleanId, label: cleanName });
    }
    return [{ value: '', label: placeholder }, ...list];
  }

  return (
    <div
      data-testid={`${idPrefix}-hirarki-section`}
      className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--warna-teks-utama)]">
          <MapPin
            className="h-4 w-4 text-[var(--warna-aksen-emas)]"
            aria-hidden="true"
          />
          <span>{heading}</span>
        </div>
        <span className="text-[11px] text-[var(--warna-teks-muted)]">
          Sumber wilayah: Emsifa API Indonesia
        </span>
      </div>

      {apiError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--warna-peringatan)]/40 bg-[var(--warna-peringatan)]/10 px-3 py-2 text-xs text-[var(--warna-teks-utama)]">
          <span>{apiError}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 font-semibold text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Coba Muat Ulang</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          id={`${idPrefix}-provinsi`}
          label="Provinsi"
          name={`${idPrefix}Provinsi`}
          required={required}
          disabled={loadingProv}
          value={value.provinsiId ?? ''}
          onChange={(e) => handleProvinsiChange(e.target.value)}
          data-testid={`${idPrefix}-select-provinsi`}
          options={buildOptionsWithFallback(
            provinces,
            value.provinsiId,
            value.provinsi,
            loadingProv ? 'Memuat daftar provinsi...' : '-- Pilih Provinsi --',
          )}
        />

        <Select
          id={`${idPrefix}-kota`}
          label="Kota / Kabupaten"
          name={`${idPrefix}KotaKab`}
          required={required}
          disabled={!value.provinsiId || loadingReg}
          value={value.kotaKabId ?? ''}
          onChange={(e) => handleKotaChange(e.target.value)}
          data-testid={`${idPrefix}-select-kota`}
          options={buildOptionsWithFallback(
            regencies,
            value.kotaKabId,
            value.kotaKab,
            !value.provinsiId
              ? 'Pilih provinsi terlebih dahulu'
              : loadingReg
                ? 'Memuat kota/kabupaten...'
                : '-- Pilih Kota / Kabupaten --',
          )}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          id={`${idPrefix}-kecamatan`}
          label="Kecamatan"
          name={`${idPrefix}Kecamatan`}
          required={required}
          disabled={!value.kotaKabId || loadingDist}
          value={value.kecamatanId ?? ''}
          onChange={(e) => handleKecamatanChange(e.target.value)}
          data-testid={`${idPrefix}-select-kecamatan`}
          options={buildOptionsWithFallback(
            districts,
            value.kecamatanId,
            value.kecamatan,
            !value.kotaKabId
              ? 'Pilih kota/kabupaten terlebih dahulu'
              : loadingDist
                ? 'Memuat kecamatan...'
                : '-- Pilih Kecamatan --',
          )}
        />

        <Select
          id={`${idPrefix}-desa`}
          label="Desa / Kelurahan"
          name={`${idPrefix}DesaKelurahan`}
          required={required}
          disabled={!value.kecamatanId || loadingVil}
          value={value.desaKelurahanId ?? ''}
          onChange={(e) => handleDesaChange(e.target.value)}
          data-testid={`${idPrefix}-select-desa`}
          options={buildOptionsWithFallback(
            villages,
            value.desaKelurahanId,
            value.desaKelurahan,
            !value.kecamatanId
              ? 'Pilih kecamatan terlebih dahulu'
              : loadingVil
                ? 'Memuat desa/kelurahan...'
                : '-- Pilih Desa / Kelurahan --',
          )}
        />
      </div>

      <Input
        id={`${idPrefix}-detail-jalan`}
        label="Detail Alamat (Nama Jalan / Kampung / Nomor / Blok)"
        name={`${idPrefix}DetailJalan`}
        required={required}
        value={value.detailJalan}
        onChange={(e) => onChange({ ...value, detailJalan: e.target.value })}
        placeholder="Contoh: Jl. TB Simatupang No. 18, Blok B / Kp. Baru"
        data-testid={`${idPrefix}-input-detail-jalan`}
      />

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Input
          id={`${idPrefix}-rt`}
          label="RT"
          name={`${idPrefix}Rt`}
          required={required}
          inputMode="numeric"
          maxLength={3}
          value={value.rt}
          onChange={(e) =>
            onChange({ ...value, rt: sanitizeDigits(e.target.value, 3) })
          }
          placeholder="004"
          data-testid={`${idPrefix}-input-rt`}
        />
        <Input
          id={`${idPrefix}-rw`}
          label="RW"
          name={`${idPrefix}Rw`}
          required={required}
          inputMode="numeric"
          maxLength={3}
          value={value.rw}
          onChange={(e) =>
            onChange({ ...value, rw: sanitizeDigits(e.target.value, 3) })
          }
          placeholder="002"
          data-testid={`${idPrefix}-input-rw`}
        />
        <Input
          id={`${idPrefix}-kode-pos`}
          label="Kode Pos"
          name={`${idPrefix}KodePos`}
          required={required}
          inputMode="numeric"
          maxLength={5}
          value={value.kodePos}
          onChange={(e) =>
            onChange({ ...value, kodePos: sanitizeDigits(e.target.value, 5) })
          }
          placeholder="12430"
          data-testid={`${idPrefix}-input-kode-pos`}
        />
      </div>
    </div>
  );
}
