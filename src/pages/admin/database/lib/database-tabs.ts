import {
  isValidLatitudeLongitude,
  resolveCityDefaultCoords,
  type UnifiedMapPin,
} from '@/services/geomarketing-logic';
import type { PrincipalRecord } from '@/types/blueprint';
import { resolveNamaKota } from './address-helpers';
import { isKlienPinKategori } from './klien-kategori';

export type DatabaseTabId = 'klien' | 'mitra';

export function resolveDatabaseTab(params: {
  requestedTab: string | null | undefined;
  canReadCrm: boolean;
}): DatabaseTabId {
  const raw = (params.requestedTab ?? '').trim().toLowerCase();

  if (raw === 'mitra' || raw === 'principal') {
    return 'mitra';
  }

  if (!params.canReadCrm) {
    return 'mitra';
  }

  return 'klien';
}

export function buildKlienMapPins(
  allPins: readonly UnifiedMapPin[],
): UnifiedMapPin[] {
  return allPins.filter((pin) => isKlienPinKategori(pin.kategori));
}

export interface MitraMapPin extends UnifiedMapPin {
  principalId?: string;
}

export function buildMitraMapPins(params: {
  principals: readonly PrincipalRecord[];
  allPins: readonly UnifiedMapPin[];
}): MitraMapPin[] {
  const result: MitraMapPin[] = [];
  const seenNames = new Set<string>();
  let fallbackIndex = 0;

  for (const principal of params.principals) {
    const cleanName = principal.namaPrincipal.trim().toLowerCase();
    seenNames.add(cleanName);

    let lat = principal.latitude;
    let lng = principal.longitude;
    let derivedCoords = false;

    if (!isValidLatitudeLongitude(lat, lng)) {
      const preset = resolveCityDefaultCoords(principal.kotaNegara);
      if (!preset) continue;
      const angle = (fallbackIndex % 8) * (Math.PI / 4);
      const radius = 0.012 * (1 + Math.floor(fallbackIndex / 8));
      lat = Number((preset.latitude + Math.sin(angle) * radius).toFixed(6));
      lng = Number((preset.longitude + Math.cos(angle) * radius).toFixed(6));
      derivedCoords = true;
      fallbackIndex += 1;
    }

    result.push({
      id: `mitra-pin-${principal.id}`,
      principalId: principal.id,
      namaLokasi: principal.namaPrincipal,
      kategori: 'mitra_strategis',
      industri: principal.kategoriUtama,
      kotaProvinsi: resolveNamaKota(principal.alamatLengkap, principal.kotaNegara),
      alamatSingkat: resolveNamaKota(principal.alamatLengkap, principal.kotaNegara),
      alamatLengkap: principal.alamatLengkap,
      kontakPic: `${principal.namaPic}${principal.jabatanPic ? ` (${principal.jabatanPic})` : ''}`,
      divisiMinat: 'gmg_technology',
      statusPipeline: 'mitra_siap',
      estimasiNilaiJutaRp: 0,
      latitude: lat!,
      longitude: lng!,
      catatanLapangan: principal.catatanUmum,
      createdByNama: principal.createdByNama,
      createdAtIso: principal.createdAtIso,
      updatedAtIso: principal.updatedAtIso,
      source: 'crm',
      derivedCoords,
    });
  }

  for (const pin of params.allPins) {
    if (pin.kategori !== 'mitra_strategis') continue;
    const cleanName = pin.namaLokasi.trim().toLowerCase();
    if (seenNames.has(cleanName)) continue;
    seenNames.add(cleanName);
    result.push(pin);
  }

  return result;
}
