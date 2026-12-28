import { z } from 'zod';
import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import type { Layanan } from '@/types/domain';

export const KONTAK_LIMITS = {
  namaMin: 2,
  namaMax: 100,
  organisasiMax: 150,
  emailMax: 150,
  teleponMin: 8,
  teleponMax: 24,
  ringkasanMin: 20,
  ringkasanMax: 2000,
} as const;

export interface KontakFormInput {
  nama: string;
  organisasi: string;
  email: string;
  telepon: string;
  layananSlug: string;
  fiturSpesifik: string;
  ringkasanKebutuhan: string;
  persetujuanPrivasi: boolean;
  website?: string;
}

export interface ValidatedKontakPayload {
  nama: string;
  organisasi: string | null;
  email: string | null;
  telepon: string | null;
  layananSlug: string;
  layananNama: string;
  fiturSpesifik: string | null;
  ringkasanKebutuhan: string;
  persetujuanPrivasi: true;
}

export type KontakFieldName =
  | 'nama'
  | 'organisasi'
  | 'email'
  | 'telepon'
  | 'layananSlug'
  | 'fiturSpesifik'
  | 'ringkasanKebutuhan'
  | 'persetujuanPrivasi';

export type KontakFieldErrors = Partial<Record<KontakFieldName, string>>;

export interface KontakValidationResult {
  valid: boolean;
  data?: ValidatedKontakPayload;
  fieldErrors: KontakFieldErrors;
  isHoneypotTriggered: boolean;
}

export function sanitizePlainInput(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function normalizePhoneInput(rawPhone: string): string {
  const sanitized = sanitizePlainInput(rawPhone);
  if (!sanitized) return '';
  return normalizeIndonesiaPhoneForStorage(sanitized);
}

export function countDigits(value: string): number {
  return (value.match(/\d/g) ?? []).length;
}

const EmailSchema = z
  .string()
  .max(
    KONTAK_LIMITS.emailMax,
    `Alamat email maksimal ${KONTAK_LIMITS.emailMax} karakter.`,
  )
  .email('Format alamat email tidak valid.');

export function validateKontakSubmission(
  rawBody: Record<string, unknown>,
  publishedLayanan: Layanan[],
): KontakValidationResult {
  const honeypot = sanitizePlainInput(rawBody.website);
  if (honeypot.length > 0) {
    return {
      valid: false,
      fieldErrors: {},
      isHoneypotTriggered: true,
    };
  }

  const nama = sanitizePlainInput(rawBody.nama);
  const organisasiRaw = sanitizePlainInput(rawBody.organisasi);
  const emailRaw = sanitizePlainInput(rawBody.email).toLowerCase();
  const teleponRaw = normalizePhoneInput(sanitizePlainInput(rawBody.telepon));
  const layananSlug = sanitizePlainInput(rawBody.layananSlug).toLowerCase();
  const fiturRaw = sanitizePlainInput(rawBody.fiturSpesifik);
  const ringkasanKebutuhan = sanitizePlainInput(rawBody.ringkasanKebutuhan);
  const persetujuanPrivasi =
    rawBody.persetujuanPrivasi === true ||
    rawBody.persetujuanPrivasi === 'true' ||
    rawBody.persetujuanPrivasi === 'on';

  const fieldErrors: KontakFieldErrors = {};

  if (nama.length < KONTAK_LIMITS.namaMin) {
    fieldErrors.nama = `Nama lengkap minimal ${KONTAK_LIMITS.namaMin} karakter.`;
  } else if (nama.length > KONTAK_LIMITS.namaMax) {
    fieldErrors.nama = `Nama lengkap maksimal ${KONTAK_LIMITS.namaMax} karakter.`;
  }

  if (organisasiRaw.length > KONTAK_LIMITS.organisasiMax) {
    fieldErrors.organisasi = `Nama organisasi maksimal ${KONTAK_LIMITS.organisasiMax} karakter.`;
  }

  if (!emailRaw && !teleponRaw) {
    const contactMsg =
      'Isi minimal salah satu kontak aktif (email atau nomor telepon).';
    fieldErrors.email = contactMsg;
    fieldErrors.telepon = contactMsg;
  }

  if (emailRaw) {
    const emailCheck = EmailSchema.safeParse(emailRaw);
    if (!emailCheck.success) {
      fieldErrors.email =
        emailCheck.error.issues[0]?.message ?? 'Format alamat email tidak valid.';
    }
  }

  if (teleponRaw) {
    const digits = countDigits(teleponRaw);
    if (digits < KONTAK_LIMITS.teleponMin || digits > 16) {
      fieldErrors.telepon =
        'Nomor telepon harus memuat 8 hingga 16 digit angka yang valid.';
    } else if (teleponRaw.length > KONTAK_LIMITS.teleponMax) {
      fieldErrors.telepon = `Nomor telepon maksimal ${KONTAK_LIMITS.teleponMax} karakter.`;
    }
  }

  const matchedLayanan = publishedLayanan.find(
    (item) => item.slug === layananSlug,
  );
  if (!matchedLayanan) {
    fieldErrors.layananSlug = 'Pilih salah satu pilar layanan GMG yang tersedia.';
  }

  let verifiedFitur: string | null = null;
  if (fiturRaw && matchedLayanan) {
    const matchedFitur = matchedLayanan.fiturSpesifik?.find(
      (item) => item.judul.toLowerCase() === fiturRaw.toLowerCase(),
    );
    if (!matchedFitur) {
      fieldErrors.fiturSpesifik =
        'Fokus fitur spesifik yang dipilih tidak sesuai dengan pilar layanan.';
    } else {
      verifiedFitur = matchedFitur.judul;
    }
  }

  if (ringkasanKebutuhan.length < KONTAK_LIMITS.ringkasanMin) {
    fieldErrors.ringkasanKebutuhan = `Ringkasan kebutuhan minimal ${KONTAK_LIMITS.ringkasanMin} karakter agar tim kami memahami konteks permintaan.`;
  } else if (ringkasanKebutuhan.length > KONTAK_LIMITS.ringkasanMax) {
    fieldErrors.ringkasanKebutuhan = `Ringkasan kebutuhan maksimal ${KONTAK_LIMITS.ringkasanMax} karakter.`;
  }

  if (!persetujuanPrivasi) {
    fieldErrors.persetujuanPrivasi =
      'Persetujuan Kebijakan Privasi diperlukan untuk memproses permintaan kontak Anda.';
  }

  if (Object.keys(fieldErrors).length > 0 || !matchedLayanan) {
    return {
      valid: false,
      fieldErrors,
      isHoneypotTriggered: false,
    };
  }

  return {
    valid: true,
    isHoneypotTriggered: false,
    fieldErrors: {},
    data: {
      nama,
      organisasi: organisasiRaw || null,
      email: emailRaw || null,
      telepon: teleponRaw || null,
      layananSlug: matchedLayanan.slug,
      layananNama: matchedLayanan.nama,
      fiturSpesifik: verifiedFitur,
      ringkasanKebutuhan,
      persetujuanPrivasi: true,
    },
  };
}
