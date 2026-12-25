import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAlamatSearchText,
  formatAlamatSingkat,
  formatKabupatenShort,
  formatKotaProvinsiSummary,
  getAlamatDetailRows,
  padRtRw,
  resolveNamaKota,
  validateAlamatHirarki,
} from '../../src/pages/admin/database/lib/address-helpers';
import {
  buildKlienCsv,
  parseKlienImportFile,
  parseMitraImportFile,
} from '../../src/pages/admin/database/lib/database-import-export';
import { formatWilayahName } from '../../src/services/wilayah-indonesia';
import type { UnifiedMapPin } from '../../src/services/geomarketing-logic';

test('formatWilayahName formats Indonesian province/regency names, preserves abbreviations, and shortens Kabupaten to Kab.', () => {
  assert.equal(formatWilayahName('DKI JAKARTA'), 'DKI Jakarta');
  assert.equal(formatWilayahName('KOTA JAKARTA SELATAN'), 'Kota Jakarta Selatan');
  assert.equal(formatWilayahName('KABUPATEN BEKASI'), 'Kab. Bekasi');
  assert.equal(formatKabupatenShort('Kabupaten Tangerang'), 'Kab. Tangerang');
  assert.equal(formatKabupatenShort('Cikarang / Kabupaten Bekasi'), 'Cikarang / Kab. Bekasi');
  assert.equal(formatWilayahName('JAWA BARAT'), 'Jawa Barat');
  assert.equal(formatWilayahName('DI YOGYAKARTA'), 'DI Yogyakarta');
});

test('resolveNamaKota prioritizes alamatLengkap.kotaKab and strips non-standard suffixes', () => {
  assert.equal(
    resolveNamaKota(
      { kotaKab: 'Kabupaten Tangerang' },
      'Tangerang / BSD',
    ),
    'Kab. Tangerang',
  );
  assert.equal(
    resolveNamaKota(
      { kotaKab: 'Kota Bekasi' },
      'Bekasi / Shenzhen (Indonesia-China)',
    ),
    'Kota Bekasi',
  );
  assert.equal(
    resolveNamaKota(undefined, 'Cikarang / Kab. Bekasi'),
    'Kab. Bekasi',
  );
  assert.equal(
    resolveNamaKota(undefined, 'Tangerang / BSD'),
    'Tangerang',
  );
  assert.equal(
    resolveNamaKota(undefined, 'Bekasi / Shenzhen (Indonesia-China)'),
    'Bekasi',
  );
  assert.equal(
    resolveNamaKota(undefined, 'Jakarta Selatan, Indonesia'),
    'Jakarta Selatan',
  );
  assert.equal(
    resolveNamaKota(undefined, 'Kota Jakarta Selatan, DKI Jakarta'),
    'Kota Jakarta Selatan',
  );
});

test('padRtRw pads numeric strings to 3 digits and strips non-digits', () => {
  assert.equal(padRtRw('4'), '004');
  assert.equal(padRtRw('12'), '012');
  assert.equal(padRtRw('009a'), '009');
  assert.equal(padRtRw(''), '');
});

test('validateAlamatHirarki enforces every hierarchical address component', () => {
  const missingRt = validateAlamatHirarki({
    provinsi: 'DKI Jakarta',
    kotaKab: 'Kota Jakarta Selatan',
    kecamatan: 'Cilandak',
    desaKelurahan: 'Cilandak Barat',
    detailJalan: 'Jl. TB Simatupang No. 18',
    rt: '',
    rw: '002',
    kodePos: '12430',
  });
  assert.equal(missingRt.ok, false);

  const badPostal = validateAlamatHirarki({
    provinsi: 'DKI Jakarta',
    kotaKab: 'Kota Jakarta Selatan',
    kecamatan: 'Cilandak',
    desaKelurahan: 'Cilandak Barat',
    detailJalan: 'Jl. TB Simatupang No. 18',
    rt: '4',
    rw: '2',
    kodePos: '123',
  });
  assert.equal(badPostal.ok, false);

  const valid = validateAlamatHirarki({
    provinsiId: '31',
    provinsi: 'DKI Jakarta',
    kotaKabId: '3171',
    kotaKab: 'Kota Jakarta Selatan',
    kecamatanId: '3171030',
    kecamatan: 'Cilandak',
    desaKelurahanId: '3171030003',
    desaKelurahan: 'Cilandak Barat',
    detailJalan: 'Jl. TB Simatupang No. 18 Blok B',
    rt: '4',
    rw: '2',
    kodePos: '12430',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.rt, '004');
    assert.equal(valid.value.rw, '002');
    assert.equal(
      formatKotaProvinsiSummary(valid.value),
      'Kota Jakarta Selatan, DKI Jakarta',
    );
    assert.match(
      formatAlamatSingkat(valid.value),
      /Jl\. TB Simatupang No\. 18 Blok B, RT 004 \/ RW 002, Desa\/Kel\. Cilandak Barat, Kec\. Cilandak, Kota Jakarta Selatan, DKI Jakarta 12430/,
    );
    const withoutCoords = getAlamatDetailRows(valid.value);
    assert.equal(withoutCoords.length, 9);
    assert.equal(
      withoutCoords.find((r) => r.label === 'RT / RW')?.value,
      '004/002',
    );
    assert.deepEqual(withoutCoords[6], { label: 'Latitude', value: '-' });
    assert.deepEqual(withoutCoords[7], { label: 'Longitude', value: '-' });
    const withCoords = getAlamatDetailRows(valid.value, {
      coordinates: '-6.29214, 106.80912',
    });
    assert.equal(withCoords.length, 9);
    assert.deepEqual(withCoords[6], {
      label: 'Latitude',
      value: '-6.29214',
    });
    assert.deepEqual(withCoords[7], {
      label: 'Longitude',
      value: '106.80912',
    });
    assert.deepEqual(withCoords[8], {
      label: 'Detail Alamat (Jalan / Kampung / Nomor / Blok)',
      value: 'Jl. TB Simatupang No. 18 Blok B',
      fullWidth: true,
    });
    const withExplicitLatLng = getAlamatDetailRows(valid.value, {
      latitude: -6.3112,
      longitude: 106.9885,
    });
    assert.deepEqual(withExplicitLatLng[6], {
      label: 'Latitude',
      value: '-6.31120',
    });
    assert.deepEqual(withExplicitLatLng[7], {
      label: 'Longitude',
      value: '106.98850',
    });
    assert.ok(buildAlamatSearchText(valid.value).includes('12430'));
  }
});

test('CSV export and import preserve hierarchical address fields for klien and mitra', () => {
  const samplePin: UnifiedMapPin = {
    id: 'pin_test',
    namaLokasi: 'PT Uji Hirarki',
    kategori: 'pelanggan',
    industri: 'Teknologi',
    kotaProvinsi: 'Kota Jakarta Selatan, DKI Jakarta',
    alamatSingkat: 'Jl. Kemang Raya No. 10',
    alamatLengkap: {
      provinsiId: '31',
      provinsi: 'DKI Jakarta',
      kotaKabId: '3171',
      kotaKab: 'Kota Jakarta Selatan',
      kecamatanId: '3171020',
      kecamatan: 'Mampang Prapatan',
      desaKelurahanId: '3171020001',
      desaKelurahan: 'Bangka',
      detailJalan: 'Jl. Kemang Raya No. 10',
      rt: '003',
      rw: '001',
      kodePos: '12730',
    },
    kontakPic: 'Andi',
    divisiMinat: 'gmg_technology',
    statusPipeline: 'aktif_kerjasama',
    estimasiNilaiJutaRp: 50,
    latitude: -6.26,
    longitude: 106.81,
    catatanLapangan: '',
    createdByNama: 'Admin',
    createdAtIso: '2026-12-01T00:00:00.000Z',
    updatedAtIso: '2026-12-01T00:00:00.000Z',
    source: 'geomarketing',
  };

  const csv = buildKlienCsv([samplePin]);
  assert.ok(csv.includes('Kecamatan'));
  assert.ok(csv.includes('Kode Pos'));

  const klienParsed = parseKlienImportFile('klien.csv', csv, 'Admin');
  assert.equal(klienParsed.ok, true);
  if (klienParsed.ok) {
    assert.equal(klienParsed.pins[0]?.alamatLengkap?.kecamatan, 'Mampang Prapatan');
    assert.equal(klienParsed.pins[0]?.alamatLengkap?.rt, '003');
    assert.equal(klienParsed.pins[0]?.alamatLengkap?.rw, '001');
    assert.equal(klienParsed.pins[0]?.alamatLengkap?.kodePos, '12730');
  }

  const mitraJson = JSON.stringify([
    {
      namaPrincipal: 'PT Mitra Hirarki',
      kategoriUtama: 'Networking',
      tierKemitraan: 'distributor_resmi',
      statusKerjasama: 'aktif',
      namaPic: 'Budi',
      kontak: '08123456789',
      alamatLengkap: samplePin.alamatLengkap,
    },
  ]);
  const mitraParsed = parseMitraImportFile('mitra.json', mitraJson, 'Admin');
  assert.equal(mitraParsed.ok, true);
  if (mitraParsed.ok) {
    assert.equal(
      mitraParsed.principals[0]?.alamatLengkap?.desaKelurahan,
      'Bangka',
    );
    assert.equal(mitraParsed.principals[0]?.alamatLengkap?.kodePos, '12730');
  }
});
