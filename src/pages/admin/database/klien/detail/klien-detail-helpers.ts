import { resolveKlienPicInfo } from '@/services/geomarketing-logic';
import { createPelangganRecord } from '@/services/pelanggan-logic';
import type { GeoMarketingPin, PelangganRecord } from '@/types/blueprint';

export function buildBaseCustomerFromPin(
  pin: GeoMarketingPin | null,
  matchedCustomer: PelangganRecord | null,
  actorName: string,
): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  if (!pin) {
    return { ok: false, message: 'Data klien belum dimuat.' };
  }
  if (matchedCustomer) {
    return { ok: true, record: matchedCustomer };
  }
  const safeNama =
    pin.namaLokasi.trim().length >= 2 ? pin.namaLokasi.trim() : 'Klien GMG';
  const safeIndustri =
    pin.industri.trim().length >= 2 ? pin.industri.trim() : 'Umum';
  const picInfo = resolveKlienPicInfo(pin.pic, pin.kontakPic);
  const safePic = picInfo.nama.length >= 2 ? picInfo.nama : safeNama;
  const safeJabatan = picInfo.jabatan || 'PIC Utama';
  const rawKontak =
    picInfo.whatsapp ||
    pin.kontakPerusahaan?.whatsapp ||
    pin.kontakPerusahaan?.telepon ||
    picInfo.email ||
    pin.kontakPerusahaan?.email ||
    pin.kontakPic;
  const safeKontak =
    rawKontak.trim().length >= 3 ? rawKontak.trim() : 'Belum dicantumkan';

  return createPelangganRecord({
    namaPelanggan: safeNama,
    industriPerusahaan: safeIndustri,
    kontak: safeKontak,
    namaPic: safePic,
    jabatanPic: safeJabatan,
    catatanUmum: pin.catatanLapangan,
    createdByNama: actorName,
  });
}
