import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useToast } from '@/components/feedback/toast';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import {
  KONTAK_LIMITS,
  validateKontakSubmission,
  type KontakFieldErrors,
  type KontakFieldName,
} from '@/lib/validasi/kontak';
import type { KontakApiResponseBody } from '@/services/kontak-handler';
import type { Layanan } from '@/types/domain';

export interface FormKonsultasiProps {
  layanan: Layanan[];
  selectedSlug: string;
  selectedFitur: string | null;
  onSelectLayanan: (slug: string) => void;
  onSelectFitur: (fitur: string) => void;
}

const FIELD_ANCHOR_MAP: Record<KontakFieldName, string> = {
  nama: 'kontak-nama',
  organisasi: 'kontak-organisasi',
  email: 'kontak-email',
  telepon: 'kontak-telepon',
  layananSlug: 'kontak-layanan',
  fiturSpesifik: 'kontak-fitur',
  ringkasanKebutuhan: 'kontak-ringkasan',
  persetujuanPrivasi: 'kontak-persetujuan',
};

const FIELD_LABEL_MAP: Record<KontakFieldName, string> = {
  nama: 'Nama Lengkap',
  organisasi: 'Perusahaan / Instansi',
  email: 'Email Aktif',
  telepon: 'Nomor Telepon',
  layananSlug: 'Pilar Layanan',
  fiturSpesifik: 'Fokus Fitur Spesifik',
  ringkasanKebutuhan: 'Ringkasan Kebutuhan',
  persetujuanPrivasi: 'Persetujuan Kebijakan Privasi',
};

export function FormKonsultasi({
  layanan,
  selectedSlug,
  selectedFitur,
  onSelectLayanan,
  onSelectFitur,
}: FormKonsultasiProps) {
  const { pushToast } = useToast();
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const [nama, setNama] = useState('');
  const [organisasi, setOrganisasi] = useState('');
  const [email, setEmail] = useState('');
  const [telepon, setTelepon] = useState('');
  const [ringkasanKebutuhan, setRingkasanKebutuhan] = useState('');
  const [persetujuanPrivasi, setPersetujuanPrivasi] = useState(false);
  const [website, setWebsite] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<KontakFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<KontakApiResponseBody | null>(
    null,
  );

  const selectedLayanan = layanan.find((item) => item.slug === selectedSlug);
  const errorEntries = Object.entries(fieldErrors) as Array<
    [KontakFieldName, string]
  >;

  function focusErrorSummary() {
    window.setTimeout(() => {
      errorSummaryRef.current?.focus();
    }, 0);
  }

  function clearFieldError(field: KontakFieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        if (field === 'email' || field === 'telepon') {
          if (
            next.email ===
            'Isi minimal salah satu kontak aktif (email atau nomor telepon).'
          ) {
            delete next.email;
          }
          if (
            next.telepon ===
            'Isi minimal salah satu kontak aktif (email atau nomor telepon).'
          ) {
            delete next.telepon;
          }
        }
        return next;
      });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setServerError(null);

    const payload = {
      nama,
      organisasi,
      email,
      telepon,
      layananSlug: selectedSlug,
      fiturSpesifik: selectedFitur ?? '',
      ringkasanKebutuhan,
      persetujuanPrivasi,
      website,
    };

    const clientCheck = validateKontakSubmission(payload, layanan);
    if (!clientCheck.valid && !clientCheck.isHoneypotTriggered) {
      setFieldErrors(clientCheck.fieldErrors);
      focusErrorSummary();
      pushToast({
        status: 'error',
        title: 'Periksa kembali formulir',
        description:
          'Beberapa informasi wajib belum terisi atau belum sesuai format.',
      });
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/kontak', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const body = (await response
        .json()
        .catch(() => null)) as KontakApiResponseBody | null;

      if (!response.ok || !body?.ok) {
        if (body?.fieldErrors && Object.keys(body.fieldErrors).length > 0) {
          setFieldErrors(body.fieldErrors);
          focusErrorSummary();
        }
        const message =
          body?.message ??
          'Permintaan belum dapat diproses saat ini. Silakan coba beberapa saat lagi.';
        setServerError(message);
        pushToast({
          status: 'error',
          title: 'Pengiriman belum berhasil',
          description: message,
        });
        return;
      }

      setSuccessInfo(body);
      pushToast({
        status: 'sukses',
        title: 'Permintaan konsultasi diterima',
        description: `Tercatat untuk layanan ${body.layananNama ?? 'GMG'}.`,
      });
    } catch {
      const offlineMsg =
        'Koneksi ke server terputus saat mengirim formulir. Pastikan jaringan stabil lalu coba kembali.';
      setServerError(offlineMsg);
      pushToast({
        status: 'error',
        title: 'Gangguan jaringan',
        description: offlineMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleResetForm() {
    setNama('');
    setOrganisasi('');
    setEmail('');
    setTelepon('');
    setRingkasanKebutuhan('');
    setPersetujuanPrivasi(false);
    setWebsite('');
    setFieldErrors({});
    setServerError(null);
    setSuccessInfo(null);
  }

  if (successInfo) {
    const formattedDate = successInfo.waktuMasukIso
      ? formatTanggalWaktuWib(successInfo.waktuMasukIso, { shortMonth: true })
      : null;

    return (
      <div
        data-testid="contact-success-card"
        role="status"
        aria-live="polite"
        className="space-y-5 rounded-lg border border-[var(--warna-sukses)] bg-[var(--warna-permukaan)] p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-6 w-6 shrink-0 text-[var(--warna-sukses)]"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
              Permintaan Konsultasi Berhasil Diterima
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
              {successInfo.message}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 text-xs sm:grid-cols-2">
          {successInfo.id && (
            <div>
              <dt className="text-[var(--warna-teks-muted)]">Nomor Referensi</dt>
              <dd className="mt-0.5 font-mono font-medium text-[var(--warna-teks-utama)]">
                {successInfo.id}
              </dd>
            </div>
          )}
          {successInfo.layananNama && (
            <div>
              <dt className="text-[var(--warna-teks-muted)]">Pilar Layanan</dt>
              <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                {successInfo.layananNama}
                {selectedFitur ? ` — ${selectedFitur}` : ''}
              </dd>
            </div>
          )}
          {formattedDate && (
            <div>
              <dt className="text-[var(--warna-teks-muted)]">Waktu Tercatat</dt>
              <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                {formattedDate}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-[var(--warna-teks-muted)]">Status Tindak Lanjut</dt>
            <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
              Menunggu Peninjauan Tim
            </dd>
          </div>
        </dl>

        {successInfo.modePenyimpanan !== 'cloudflare_d1' && (
          <p className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] p-3.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
            Catatan lingkungan pratinjau: integrasi penyimpanan permanen dan
            notifikasi email otomatis masih menunggu aktivasi kredensial produksi
            oleh pengelola situs.
          </p>
        )}

        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="button" variant="outline" onClick={handleResetForm}>
            Kirim Permintaan Lainnya
          </Button>
          <Link
            to="/layanan"
            className="inline-flex min-h-11 items-center rounded-md px-4 text-sm font-medium text-[var(--warna-aksen-emas)] hover:underline"
          >
            Kembali ke Katalog Layanan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Formulir konsultasi bisnis GMG"
      className="space-y-5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:space-y-6 sm:p-6 md:p-8"
    >
      <div>
        <h2 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
          Rincian Kebutuhan Konsultasi
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
          Kami hanya meminta informasi minimum yang diperlukan untuk menindaklanjuti
          diskusi awal bersama tim terkait.
        </p>
      </div>

      {(errorEntries.length > 0 || serverError) && (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          role="alert"
          data-testid="contact-error-summary"
          className="rounded-md border border-[var(--warna-error)] bg-[var(--warna-latar)] p-4 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warna-error)]"
              aria-hidden="true"
            />
            <div className="space-y-2">
              <p className="font-semibold text-[var(--warna-error)]">
                {serverError ??
                  'Terdapat kolom yang perlu diperbaiki sebelum pengiriman:'}
              </p>
              {errorEntries.length > 0 && (
                <ul className="list-disc space-y-1 pl-4 text-[var(--warna-teks-utama)]">
                  {errorEntries.map(([field, message]) => (
                    <li key={field}>
                      <a
                        href={`#${FIELD_ANCHOR_MAP[field]}`}
                        className="font-medium underline hover:text-[var(--warna-aksen-emas)]"
                      >
                        {FIELD_LABEL_MAP[field]}
                      </a>
                      : {message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Honeypot anti-bot tersembunyi dari pembaca layar & navigasi keyboard */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label htmlFor="kontak-website">Jangan isi kolom ini</label>
        <input
          id="kontak-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Input
          id={FIELD_ANCHOR_MAP.nama}
          name="nama"
          label="Nama Lengkap"
          placeholder="Contoh: Adi Pratama"
          autoComplete="name"
          maxLength={KONTAK_LIMITS.namaMax}
          required
          disabled={isSubmitting}
          value={nama}
          onChange={(e) => {
            setNama(e.target.value);
            clearFieldError('nama');
          }}
          error={fieldErrors.nama}
          hint="Nama penanggung jawab atau pemohon konsultasi."
        />

        <Input
          id={FIELD_ANCHOR_MAP.organisasi}
          name="organisasi"
          label="Perusahaan / Instansi (Opsional)"
          placeholder="Contoh: PT Maju Bersama"
          autoComplete="organization"
          maxLength={KONTAK_LIMITS.organisasiMax}
          disabled={isSubmitting}
          value={organisasi}
          onChange={(e) => {
            setOrganisasi(e.target.value);
            clearFieldError('organisasi');
          }}
          error={fieldErrors.organisasi}
          hint="Kosongkan apabila mengajukan atas nama pribadi/UMKM perorangan."
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Input
          id={FIELD_ANCHOR_MAP.email}
          name="email"
          type="email"
          label="Email Aktif"
          placeholder="nama@perusahaan.co.id"
          autoComplete="email"
          maxLength={KONTAK_LIMITS.emailMax}
          disabled={isSubmitting}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clearFieldError('email');
          }}
          error={fieldErrors.email}
          hint="Isi minimal email atau nomor telepon agar kami dapat menghubungi Anda."
        />

        <PhoneInput
          id={FIELD_ANCHOR_MAP.telepon}
          name="telepon"
          label="Nomor Telepon / WhatsApp"
          placeholder="8xx-xxxx-xxxx"
          autoComplete="tel-national"
          maxDigits={14}
          disabled={isSubmitting}
          value={telepon}
          onValueChange={(stored) => {
            setTelepon(stored);
            clearFieldError('telepon');
          }}
          error={fieldErrors.telepon}
          hint="Wajib diisi jika tidak mencantumkan alamat email."
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Select
          id={FIELD_ANCHOR_MAP.layananSlug}
          name="layananSlug"
          label="Pilar Layanan yang Diminati"
          placeholder="Pilih salah satu pilar layanan"
          required
          disabled={isSubmitting}
          value={selectedSlug}
          onChange={(e) => {
            onSelectLayanan(e.target.value);
            clearFieldError('layananSlug');
          }}
          error={fieldErrors.layananSlug}
          options={layanan.map((item) => ({
            value: item.slug,
            label: item.nama,
          }))}
          hint="Menentukan tim spesialis yang meninjau kebutuhan Anda."
        />

        {selectedLayanan?.fiturSpesifik &&
          selectedLayanan.fiturSpesifik.length > 0 && (
            <Select
              id={FIELD_ANCHOR_MAP.fiturSpesifik}
              name="fiturSpesifik"
              label="Fokus Fitur Spesifik (Opsional)"
              placeholder="Semua fitur dalam pilar ini"
              disabled={isSubmitting}
              value={selectedFitur ?? ''}
              onChange={(e) => {
                onSelectFitur(e.target.value);
                clearFieldError('fiturSpesifik');
              }}
              error={fieldErrors.fiturSpesifik}
              options={selectedLayanan.fiturSpesifik.map((fitur) => ({
                value: fitur.judul,
                label: fitur.judul,
              }))}
            />
          )}
      </div>

      {selectedLayanan && (
        <div
          data-testid="selected-service-context"
          className="rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-latar)] p-4 text-xs leading-relaxed"
        >
          <p className="font-semibold text-[var(--warna-teks-utama)]">
            Konteks terpilih: {selectedLayanan.nama}
            {selectedFitur ? ` — ${selectedFitur}` : ''}
          </p>
          <p className="mt-1 text-[var(--warna-teks-sekunder)]">
            {selectedLayanan.ringkasan}
          </p>
        </div>
      )}

      <Textarea
        id={FIELD_ANCHOR_MAP.ringkasanKebutuhan}
        name="ringkasanKebutuhan"
        label="Ringkasan Kebutuhan"
        placeholder="Jelaskan secara singkat ruang lingkup kebutuhan, estimasi waktu, atau pertanyaan utama yang ingin didiskusikan..."
        rows={5}
        maxLength={KONTAK_LIMITS.ringkasanMax}
        required
        disabled={isSubmitting}
        value={ringkasanKebutuhan}
        onChange={(e) => {
          setRingkasanKebutuhan(e.target.value);
          clearFieldError('ringkasanKebutuhan');
        }}
        error={fieldErrors.ringkasanKebutuhan}
        labelMeta={`Min. ${KONTAK_LIMITS.ringkasanMin} · ${ringkasanKebutuhan.trim().length}/${KONTAK_LIMITS.ringkasanMax}`}
      />

      <div className="space-y-2 border-t border-[var(--warna-border)] pt-4">
        <Checkbox
          id={FIELD_ANCHOR_MAP.persetujuanPrivasi}
          name="persetujuanPrivasi"
          label="Saya menyetujui informasi yang diisikan diproses oleh PT Galaksi Mitra Gemilang (GMG) semata-mata untuk menindaklanjuti permintaan konsultasi ini."
          required
          disabled={isSubmitting}
          checked={persetujuanPrivasi}
          onChange={(e) => {
            setPersetujuanPrivasi(e.target.checked);
            clearFieldError('persetujuanPrivasi');
          }}
          error={fieldErrors.persetujuanPrivasi}
        />
        <p className="pl-7 text-xs text-[var(--warna-teks-muted)]">
          Pelajari ketentuan pengelolaan data di{' '}
          <Link
            to="/kebijakan-privasi"
            className="font-medium text-[var(--warna-aksen-emas)] hover:underline"
          >
            Kebijakan Privasi
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <Button
          type="submit"
          variant="primary"
          size="md"
          isLoading={isSubmitting}
        >
          {isSubmitting ? 'Mengirim Permintaan...' : 'Kirim Permintaan Konsultasi'}
        </Button>

        <Link
          to="/layanan"
          className="text-xs font-medium text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)] hover:underline"
        >
          Tinjau ulang tiga pilar layanan
        </Link>
      </div>
    </form>
  );
}
