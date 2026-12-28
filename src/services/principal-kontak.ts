import type { KlienPicInfo, KontakSaluran, PrincipalRecord } from '@/types/blueprint';
import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import { cleanKlienPicInfo, cleanKontakSaluran } from '@/services/geomarketing-logic';

function splitLegacyKontak(rawKontak: string): {
  phone: string;
  email: string;
} {
  const trimmed = rawKontak.trim();
  if (!trimmed || trimmed === '-' || trimmed.toLowerCase() === 'belum diisi') {
    return { phone: '', email: '' };
  }
  const parts = trimmed
    .split(/\s*[\/|;,]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  let phone = '';
  let email = '';
  for (const part of parts) {
    if (!email && part.includes('@')) {
      email = part;
    } else if (!phone && /\d{4,}/.test(part.replace(/\D/g, ''))) {
      phone = part;
    }
  }
  if (!phone && !email) {
    return { phone: trimmed, email: '' };
  }
  return { phone, email };
}

export function buildLegacyKontakString(
  kontakInput: string | undefined,
  kontakPerusahaan?: KontakSaluran,
  pic?: KlienPicInfo,
): string {
  const explicit = (kontakInput ?? '').trim();
  if (explicit) return explicit;
  const phone =
    pic?.whatsapp || kontakPerusahaan?.whatsapp || kontakPerusahaan?.telepon || '';
  const email = pic?.email || kontakPerusahaan?.email || '';
  if (phone && email) return `${phone} / ${email}`;
  return phone || email || '';
}

export function resolvePrincipalKontakInfo(
  record: Pick<
    PrincipalRecord,
    'website' | 'namaPic' | 'jabatanPic' | 'kontak' | 'kontakPerusahaan' | 'pic'
  >,
): {
  kontakPerusahaan: Required<KontakSaluran>;
  pic: Required<KlienPicInfo>;
} {
  const legacy = splitLegacyKontak(record.kontak || '');
  const kp = record.kontakPerusahaan;
  const p = record.pic;

  return {
    kontakPerusahaan: {
      website: (kp?.website ?? record.website ?? '').trim(),
      telepon: normalizeIndonesiaPhoneForStorage(kp?.telepon ?? ''),
      whatsapp: normalizeIndonesiaPhoneForStorage(
        kp?.whatsapp ?? (!p?.whatsapp ? legacy.phone : ''),
      ),
      email: (kp?.email ?? (!p?.email ? legacy.email : '')).trim(),
    },
    pic: {
      nama: (p?.nama ?? record.namaPic ?? '').trim(),
      jabatan: (p?.jabatan ?? record.jabatanPic ?? '').trim(),
      whatsapp: normalizeIndonesiaPhoneForStorage(p?.whatsapp ?? legacy.phone),
      email: (p?.email ?? legacy.email).trim(),
    },
  };
}

