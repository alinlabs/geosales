import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKlienCsv,
  buildKlienJson,
  buildMitraJson,
  parseCsvTable,
  parseKlienImportFile,
  parseMitraImportFile,
} from '../../src/pages/admin/database/lib/database-import-export';
import {
  formatPicSummary,
  resolveKlienPicInfo,
} from '../../src/services/geomarketing-logic';
import { createPrincipalRecord } from '../../src/services/principal-logic';

test('parseCsvTable menangani koma dalam tanda kutip dan baris baru', () => {
  const rows = parseCsvTable(
    'Nama,Kota,Catatan\r\n"PT Maju, Jaya",Jakarta,"Diskon ""10%"""\nCV Baru,Bandung,OK',
  );
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['PT Maju, Jaya', 'Jakarta', 'Diskon "10%"']);
  assert.deepEqual(rows[2], ['CV Baru', 'Bandung', 'OK']);
});

test('parseKlienImportFile mendukung CSV dan JSON serta resolusi koordinat kota dan 5 kategori klien', () => {
  const csv = [
    'Nama Klien,Jenis,Industri,Kota,PIC',
    'PT Demo Lead,Lead,Manufaktur,Jakarta Selatan,Ani',
    'PT Demo Prospek,Prospek,Distribusi,Kab. Bekasi,Rudi',
    'PT Demo Qualified,Qualified,IT,Surabaya,Sari',
    'PT Demo Klien,Klien,Logistik,Bandung,Budi',
    'PT Demo Dormant,Dormant,Ritel,Semarang,Dina',
  ].join('\n');
  const resCsv = parseKlienImportFile('klien.csv', csv, 'Admin');
  assert.equal(resCsv.ok, true);
  if (resCsv.ok) {
    assert.equal(resCsv.pins.length, 5);
    assert.equal(resCsv.pins[0]?.kategori, 'lead');
    assert.equal(resCsv.pins[1]?.kategori, 'prospek');
    assert.equal(resCsv.pins[2]?.kategori, 'qualified');
    assert.equal(resCsv.pins[3]?.kategori, 'klien');
    assert.equal(resCsv.pins[3]?.kotaProvinsi, 'Bandung');
    assert.equal(resCsv.pins[4]?.kategori, 'dormant');
    assert.ok(resCsv.pins[3]!.latitude < 0);
  }

  const json = buildKlienJson(resCsv.ok ? resCsv.pins.map((p) => ({ ...p, source: 'geomarketing' as const })) : []);
  const resJson = parseKlienImportFile('klien.json', json, 'Admin');
  assert.equal(resJson.ok, true);
  if (resJson.ok) {
    assert.equal(resJson.pins[0]?.namaLokasi, 'PT Demo Lead');
    assert.equal(resJson.pins[4]?.kategori, 'dormant');
  }

  const csvOut = buildKlienCsv(resCsv.ok ? resCsv.pins.map((p) => ({ ...p, source: 'geomarketing' as const })) : []);
  assert.ok(csvOut.includes('PT Demo Klien'));
  assert.ok(csvOut.includes('Qualified'));
  assert.ok(csvOut.includes('Dormant'));
});

test('Klien CSV/JSON round-trip menjaga Kontak Perusahaan dan Data PIC terstruktur', () => {
  const csv = [
    'Nama Klien,Jenis,Industri,Kota / Provinsi,Web,Telpon,Whatsapp,Email,Nama PIC,Jabatan PIC,Whatsapp PIC,Email PIC',
    'PT Klien Lengkap,Calon Klien,Manufaktur,Kab. Bekasi,https://klienlengkap.co.id,(021) 8900-1122,0812-0000-1111,info@klienlengkap.co.id,Rina Kusuma,Procurement Head,0813-9999-8888,rina@klienlengkap.co.id',
  ].join('\n');

  const parsedCsv = parseKlienImportFile('klien-lengkap.csv', csv, 'Admin');
  assert.equal(parsedCsv.ok, true);
  if (!parsedCsv.ok) return;

  const pin = parsedCsv.pins[0]!;
  assert.equal(pin.kontakPerusahaan?.website, 'https://klienlengkap.co.id');
  assert.equal(pin.kontakPerusahaan?.telepon, '622189001122');
  assert.equal(pin.kontakPerusahaan?.whatsapp, '6281200001111');
  assert.equal(pin.kontakPerusahaan?.email, 'info@klienlengkap.co.id');
  assert.equal(pin.pic?.nama, 'Rina Kusuma');
  assert.equal(pin.pic?.jabatan, 'Procurement Head');
  assert.equal(pin.pic?.whatsapp, '6281399998888');
  assert.equal(pin.pic?.email, 'rina@klienlengkap.co.id');
  assert.equal(pin.kontakPic, 'Rina Kusuma (Procurement Head)');

  const unified = [{ ...pin, source: 'geomarketing' as const }];
  const csvRoundTrip = buildKlienCsv(unified);
  assert.ok(csvRoundTrip.includes('Web,Telpon,Whatsapp,Email,Nama PIC,Jabatan PIC,Whatsapp PIC,Email PIC'));
  assert.ok(csvRoundTrip.includes('rina@klienlengkap.co.id'));

  const jsonRoundTrip = buildKlienJson(unified);
  const parsedJson = parseKlienImportFile('klien-lengkap.json', jsonRoundTrip, 'Admin');
  assert.equal(parsedJson.ok, true);
  if (parsedJson.ok) {
    assert.equal(parsedJson.pins[0]?.kontakPerusahaan?.telepon, '622189001122');
    assert.equal(parsedJson.pins[0]?.pic?.jabatan, 'Procurement Head');
  }

  assert.equal(formatPicSummary({ nama: 'Andi', jabatan: 'IT Lead' }), 'Andi (IT Lead)');
  assert.deepEqual(resolveKlienPicInfo(undefined, 'Andi (IT Lead)'), {
    nama: 'Andi',
    jabatan: 'IT Lead',
    whatsapp: '',
    email: '',
  });
});

test('parseMitraImportFile mendukung CSV dan JSON untuk mitra/principal', () => {
  const csv = 'Nama Mitra,Industri,Tier,Status,Kota,PIC,Kontak\nPT Mitra Test,Cloud Server,Distributor Resmi,Aktif,Surabaya,Siti,08123456789';
  const resCsv = parseMitraImportFile('mitra.csv', csv, 'Admin');
  assert.equal(resCsv.ok, true);
  if (resCsv.ok) {
    assert.equal(resCsv.principals.length, 1);
    assert.equal(resCsv.principals[0]?.tierKemitraan, 'distributor_resmi');
    assert.equal(resCsv.principals[0]?.statusKerjasama, 'aktif');
  }

  const sample = createPrincipalRecord({
    namaPrincipal: 'PT Sample OEM',
    kategoriUtama: 'Display',
    tierKemitraan: 'oem_factory',
    statusKerjasama: 'prioritas',
    kotaNegara: 'Jakarta',
    namaPic: 'Andi',
    jabatanPic: 'Manager',
    kontak: '0811111111',
    createdByNama: 'Admin',
  });
  assert.equal(sample.ok, true);
  if (sample.ok) {
    const json = buildMitraJson([sample.record]);
    const resJson = parseMitraImportFile('mitra.json', json, 'Admin');
    assert.equal(resJson.ok, true);
    if (resJson.ok) {
      assert.equal(resJson.principals[0]?.namaPrincipal, 'PT Sample OEM');
    }
  }
});
