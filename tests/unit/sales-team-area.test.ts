import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSalesAreaFilterOptions,
  filterSalesTeamProfiles,
  inferAreaRegionFromLabel,
  inferAreasFromLokasiText,
  mergeSalesTeamProfiles,
  normalizeSalesAreaList,
  type CustomSalesAreaItem,
  type SalesAreaCoverageRecord,
} from '../../src/services/sales-team-logic';

describe('sales-team-logic area coverage & filtering', () => {
  it('menormalkan daftar area unik tanpa duplikasi case-insensitive', () => {
    const res = normalizeSalesAreaList([
      ' Kota Bandung ',
      'kota bandung',
      '  ',
      'DKI Jakarta',
      'Kota   Surabaya',
    ]);
    assert.deepEqual(res, ['Kota Bandung', 'DKI Jakarta', 'Kota Surabaya']);
  });

  it('mengenali wilayah makro Indonesia dari nama kota, provinsi, maupun custom area', () => {
    const customAreas: CustomSalesAreaItem[] = [
      {
        id: 'area-1',
        label: 'Kawasan Industri Morowali',
        region: 'Sulawesi',
        createdAtIso: '2026-12-25T00:00:00.000Z',
      },
    ];
    assert.equal(inferAreaRegionFromLabel('Kota Balikpapan (Kaltim)'), 'Kalimantan');
    assert.equal(inferAreaRegionFromLabel('Kota Medan (Sumatra Utara)'), 'Sumatra');
    assert.equal(inferAreaRegionFromLabel('Jakarta Selatan'), 'Jabodetabek & Banten');
    assert.equal(inferAreaRegionFromLabel('Kawasan Industri Morowali', customAreas), 'Sulawesi');
    assert.equal(inferAreaRegionFromLabel('Jayapura, Papua'), 'Maluku & Papua');
  });

  it('menyimpulkan area otomatis dari alamat teks presensi apabila belum ditetapkan', () => {
    const inferred = inferAreasFromLokasiText('Jl. Asia Afrika No. 12, Kota Bandung');
    assert.ok(inferred.includes('Kota Bandung'));
  });

  it('menggabungkan cakupan area kustom, default nasional, serta memfilter per wilayah/area/kata kunci', () => {
    const areaCoverages: SalesAreaCoverageRecord[] = [
      {
        userId: 'usr-sales-custom',
        areas: ['Kawasan Industri Karawang Baru', 'Kota Bandung'],
        updatedAtIso: '2026-12-25T08:00:00.000Z',
      },
    ];
    const customAreas: CustomSalesAreaItem[] = [
      {
        id: 'c-1',
        label: 'Kawasan Industri Karawang Baru',
        region: 'Jawa Barat',
        createdAtIso: '2026-12-25T07:00:00.000Z',
      },
    ];

    const profiles = mergeSalesTeamProfiles({
      directoryUsers: [
        {
          id: 'usr-sales-kalimantan',
          email: 'kalimantan@geosales.my.id',
          nama: 'Sales Kalimantan',
          role: 'sales',
          aktif: true,
          createdAtIso: '2026-12-01T08:00:00.000Z',
          source: 'lokal',
        },
        {
          id: 'usr-sales-custom',
          email: 'karawang@geosales.my.id',
          nama: 'Sales Karawang',
          role: 'sales',
          aktif: true,
          createdAtIso: '2026-12-01T08:00:00.000Z',
          source: 'lokal',
        },
      ],
      presensi: [],
      visits: [],
      gpsPoints: [],
      areaCoverages,
      customAreas,
      targetDate: '2026-12-25',
    });

    assert.equal(profiles.length, 2);
    const kalimantan = profiles.find((p) => p.id === 'usr-sales-kalimantan');
    assert.ok(kalimantan);
    assert.ok(kalimantan.areaRegions.includes('Kalimantan'));

    const customMember = profiles.find((p) => p.id === 'usr-sales-custom');
    assert.ok(customMember);
    assert.ok(customMember.areas.includes('Kawasan Industri Karawang Baru'));
    assert.ok(customMember.areaRegions.includes('Jawa Barat'));

    const options = buildSalesAreaFilterOptions(profiles, customAreas);
    assert.ok(options.some((o) => o.value === 'region:Kalimantan'));
    assert.ok(options.some((o) => o.value === 'area:Kawasan Industri Karawang Baru'));

    const filteredByRegion = filterSalesTeamProfiles(profiles, {
      area: 'region:Kalimantan',
    });
    assert.deepEqual(filteredByRegion.map((m) => m.id), ['usr-sales-kalimantan']);

    const filteredByArea = filterSalesTeamProfiles(profiles, {
      area: 'area:Kota Bandung',
    });
    assert.deepEqual(filteredByArea.map((m) => m.id), ['usr-sales-custom']);

    const filteredByKeyword = filterSalesTeamProfiles(profiles, {
      q: 'balikpapan',
    });
    assert.deepEqual(filteredByKeyword.map((m) => m.id), ['usr-sales-kalimantan']);
  });
});
