import { fetchWithTimeout } from '@/lib/utilitas/fetch-timeout';
import type { ProspekKontak } from '@/types/domain';

export interface EmailNotificationResult {
  terkirim: boolean;
  alasan:
    | 'terkirim'
    | 'kredensial_belum_dikonfigurasi'
    | 'gagal_provider';
}

export interface EmailEnvConfig {
  apiKey?: string;
  fromEmail?: string;
  notifyEmail?: string;
  endpointUrl?: string;
}

export function readEmailEnvConfig(): EmailEnvConfig {
  if (typeof process === 'undefined' || !process.env) {
    return {};
  }
  return {
    apiKey: process.env.EMAIL_PROVIDER_API_KEY?.trim() || undefined,
    fromEmail: process.env.CONTACT_FROM_EMAIL?.trim() || undefined,
    notifyEmail: process.env.CONTACT_NOTIFY_EMAIL?.trim() || undefined,
    endpointUrl: process.env.EMAIL_PROVIDER_ENDPOINT?.trim() || undefined,
  };
}

export function hasEmailNotificationCredentials(config: EmailEnvConfig): boolean {
  return Boolean(config.apiKey && config.fromEmail && config.notifyEmail);
}

export async function kirimNotifikasiProspekServer(
  prospek: ProspekKontak,
  overrideConfig?: EmailEnvConfig,
): Promise<EmailNotificationResult> {
  const config = overrideConfig ?? readEmailEnvConfig();
  if (!hasEmailNotificationCredentials(config)) {
    return {
      terkirim: false,
      alasan: 'kredensial_belum_dikonfigurasi',
    };
  }

  const endpoint = config.endpointUrl ?? 'https://api.resend.com/emails';
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(endpoint);
  } catch {
    return { terkirim: false, alasan: 'gagal_provider' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { terkirim: false, alasan: 'gagal_provider' };
  }

  const textBody = [
    `ID Prospek: ${prospek.id}`,
    `Waktu Masuk: ${prospek.waktuMasukIso}`,
    `Layanan: ${prospek.layananNama}${prospek.fiturSpesifik ? ` (${prospek.fiturSpesifik})` : ''}`,
    `Pengirim: ${prospek.nama}${prospek.organisasi ? ` — ${prospek.organisasi}` : ''}`,
    `Kontak: ${[prospek.email, prospek.telepon].filter(Boolean).join(' / ')}`,
    '',
    'Ringkasan Kebutuhan:',
    prospek.ringkasanKebutuhan,
  ].join('\n');

  try {
    const response = await fetchWithTimeout(
      parsedUrl.toString(),
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.fromEmail,
          to: [config.notifyEmail],
          subject: `[Prospek GMG] ${prospek.layananNama} — ${prospek.nama}`,
          text: textBody,
        }),
      },
      8_000,
    );

    if (!response.ok) {
      return { terkirim: false, alasan: 'gagal_provider' };
    }

    return { terkirim: true, alasan: 'terkirim' };
  } catch {
    return { terkirim: false, alasan: 'gagal_provider' };
  }
}
