import { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Gauge,
  Image as ImageIcon,
  Layers,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  useToast,
} from '@/components';
import {
  DEFAULT_UPLOAD_OPTIMIZATION_PREFS,
  IMAGE_DIMENSION_PRESETS,
  MAX_IMAGE_MAX_DIMENSION,
  MAX_IMAGE_WEBP_QUALITY,
  MIN_IMAGE_MAX_DIMENSION,
  MIN_IMAGE_WEBP_QUALITY,
  estimateUploadSizeAfterOptimization,
  readUploadOptimizationPrefs,
  saveUploadOptimizationPrefs,
  type PdfCompressionMode,
  type UploadOptimizationPreferences,
  type UploadScopeId,
} from '@/lib/utilitas/image-compression';
import { cn } from '@/lib/utilitas/cn';
import { SettingsRow, SettingsSwitch } from './settings-switch';

const SCOPE_META: ReadonlyArray<{
  id: UploadScopeId;
  label: string;
  target: 'ImageKit CDN' | 'Google Drive';
  description: string;
}> = [
  {
    id: 'catatan',
    label: 'Catatan Internal',
    target: 'ImageKit CDN',
    description: 'Lampiran foto dan dokumentasi pada modul Catatan.',
  },
  {
    id: 'keuangan',
    label: 'Bukti Keuangan',
    target: 'ImageKit CDN',
    description: 'Foto nota, kuitansi, dan bukti transfer pada Keuangan.',
  },
  {
    id: 'media',
    label: 'Media & Portofolio',
    target: 'ImageKit CDN',
    description: 'Aset visual berita, portofolio, dan katalog publik.',
  },
  {
    id: 'gdriveImage',
    label: 'Gambar di G-Drive',
    target: 'Google Drive',
    description: 'Opsional: ubah foto JPEG/PNG menjadi WebP sebelum dikirim ke folder Google Drive.',
  },
];

const PDF_MODES: ReadonlyArray<{
  id: PdfCompressionMode;
  label: string;
  detail: string;
}> = [
  { id: 'ringan', label: 'Ringan', detail: 'Kualitas teks & diagram tajam (~18% hemat).' },
  { id: 'seimbang', label: 'Seimbang', detail: 'Optimal untuk kontrak & laporan (~38% hemat).' },
  { id: 'maksimal', label: 'Maksimal', detail: 'Ukuran terkecil untuk arsip scan (~58% hemat).' },
];

export function TabUnggahan() {
  const { pushToast } = useToast();
  const [prefs, setPrefs] = useState<UploadOptimizationPreferences>(
    DEFAULT_UPLOAD_OPTIMIZATION_PREFS,
  );

  useEffect(() => {
    setPrefs(readUploadOptimizationPrefs());
  }, []);

  function updatePrefs(
    patch: Partial<Omit<UploadOptimizationPreferences, 'scopes' | 'pdfCompression'>> & {
      scopes?: UploadOptimizationPreferences['scopes'];
      pdfCompression?: UploadOptimizationPreferences['pdfCompression'];
    },
  ) {
    setPrefs((prev) =>
      saveUploadOptimizationPrefs({
        ...prev,
        ...patch,
        scopes: patch.scopes ?? prev.scopes,
        pdfCompression: patch.pdfCompression ?? prev.pdfCompression,
      }),
    );
  }

  function toggleScope(scope: UploadScopeId, checked: boolean) {
    updatePrefs({
      scopes: {
        ...prefs.scopes,
        [scope]: checked,
      },
    });
  }

  function handleReset() {
    const reset = saveUploadOptimizationPrefs(DEFAULT_UPLOAD_OPTIMIZATION_PREFS);
    setPrefs(reset);
    pushToast({
      status: 'info',
      title: 'Optimasi Direset',
      description: 'Pengaturan kompresi unggahan kembali ke standar optimal (WebP 1080px, 82%).',
    });
  }

  const estimate = useMemo(
    () =>
      estimateUploadSizeAfterOptimization({
        sampleImageMb: 3.5,
        samplePdfMb: 8.0,
        prefs,
      }),
    [prefs],
  );

  const qualityLabel =
    prefs.qualityPercent <= 68
      ? 'Hemat Ekstra'
      : prefs.qualityPercent <= 84
        ? 'Seimbang Optimal'
        : 'Kualitas Tinggi';

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
      {/* Mesin Optimasi Gambar -> WebP */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Optimasi Gambar &amp; Konversi WebP</span>
          </CardTitle>
          <CardDescription>
            Perender sisi klien sebelum gambar dikirim ke ImageKit CDN atau Google Drive untuk menghemat kuota penyimpanan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <SettingsRow
              title="Aktifkan Kompresi & Konversi WebP"
              description="Mengubah JPEG/PNG/WebP sesuai resolusi maksimal tanpa memotong rasio aspek asli."
              control={
                <SettingsSwitch
                  checked={prefs.enabled}
                  onCheckedChange={(checked) => updatePrefs({ enabled: checked })}
                  ariaLabel="Aktifkan kompresi gambar WebP"
                  testId="settings-upload-webp-enabled"
                />
              }
            />
            <SettingsRow
              title="Hapus Metadata EXIF & Lokasi GPS"
              description="Render ulang melalui canvas otomatis menghapus metadata sensitif kamera & lokasi."
              control={
                <SettingsSwitch
                  checked={prefs.stripExif}
                  disabled={!prefs.enabled}
                  onCheckedChange={(checked) => updatePrefs({ stripExif: checked })}
                  ariaLabel="Hapus metadata EXIF"
                  testId="settings-upload-strip-exif"
                />
              }
            />
            <SettingsRow
              title="Pertahankan Asli Jika Lebih Kecil"
              description="Jika hasil konversi WebP ternyata lebih besar dari file awal, gunakan file asli."
              control={
                <SettingsSwitch
                  checked={prefs.keepOriginalIfSmaller}
                  disabled={!prefs.enabled}
                  onCheckedChange={(checked) =>
                    updatePrefs({ keepOriginalIfSmaller: checked })
                  }
                  ariaLabel="Pertahankan file asli jika lebih kecil"
                  testId="settings-upload-keep-smaller"
                />
              }
            />
          </div>

          {prefs.enabled && (
            <div className="space-y-4 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4">
              {/* Pilihan resolusi maksimal px */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--warna-teks-utama)]">
                    Resolusi Sisi Terpanjang Maksimal
                  </span>
                  <span
                    className="font-semibold text-[var(--warna-aksen-emas)] tabular-nums"
                    data-testid="settings-upload-maxpx-value"
                  >
                    {prefs.maxDimensionPx} px
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {IMAGE_DIMENSION_PRESETS.map((px) => {
                    const active = prefs.maxDimensionPx === px;
                    return (
                      <button
                        key={px}
                        type="button"
                        onClick={() => updatePrefs({ maxDimensionPx: px })}
                        data-testid={`settings-upload-preset-${px}`}
                        className={cn(
                          'cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
                          active
                            ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/15 text-[var(--warna-aksen-emas)]'
                            : 'border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-aksen-emas)]/50',
                        )}
                      >
                        {px}px
                      </button>
                    );
                  })}
                </div>

                <input
                  type="range"
                  min={MIN_IMAGE_MAX_DIMENSION}
                  max={MAX_IMAGE_MAX_DIMENSION}
                  step={40}
                  value={prefs.maxDimensionPx}
                  onChange={(e) =>
                    updatePrefs({ maxDimensionPx: Number(e.target.value) })
                  }
                  aria-label="Atur resolusi maksimal gambar dalam piksel"
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--warna-permukaan-sekunder)] accent-[var(--warna-aksen-emas)]"
                />
                <div className="flex items-center justify-between text-[10px] text-[var(--warna-teks-muted)] tabular-nums">
                  <span>{MIN_IMAGE_MAX_DIMENSION}px</span>
                  <span>Standar 1080px (tanpa upscale)</span>
                  <span>{MAX_IMAGE_MAX_DIMENSION}px</span>
                </div>
              </div>

              {/* Kualitas WebP */}
              <div className="space-y-2 border-t border-[var(--warna-border)] pt-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--warna-teks-utama)]">
                    Kualitas WebP ({qualityLabel})
                  </span>
                  <span
                    className="font-semibold text-[var(--warna-aksen-emas)] tabular-nums"
                    data-testid="settings-upload-quality-value"
                  >
                    {prefs.qualityPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={MIN_IMAGE_WEBP_QUALITY}
                  max={MAX_IMAGE_WEBP_QUALITY}
                  step={1}
                  value={prefs.qualityPercent}
                  onChange={(e) =>
                    updatePrefs({ qualityPercent: Number(e.target.value) })
                  }
                  aria-label="Atur kualitas kompresi WebP"
                  data-testid="settings-upload-quality-slider"
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--warna-permukaan-sekunder)] accent-[var(--warna-aksen-emas)]"
                />
                <div className="flex items-center justify-between text-[10px] text-[var(--warna-teks-muted)] tabular-nums">
                  <span>{MIN_IMAGE_WEBP_QUALITY}% · Ukuran terkecil</span>
                  <span>Rekomendasi 82%</span>
                  <span>{MAX_IMAGE_WEBP_QUALITY}% · Paling tajam</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Simulasi Penghematan & Ringkasan */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Estimasi Hemat Penyimpanan</span>
          </CardTitle>
          <CardDescription>
            Perkiraan rata-rata ukuran berkas setelah melewati perender optimasi dengan pengaturan aktif saat ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--warna-teks-utama)]">
                Contoh Foto Kamera (3.50 MB)
              </span>
              <Badge variant={prefs.enabled ? 'success' : 'warning'}>
                {prefs.enabled ? `Hemat ~${estimate.imageSavedPercent}%` : 'Nonaktif'}
              </Badge>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold text-[var(--warna-aksen-emas)] tabular-nums">
                {estimate.estimatedImageMb.toFixed(2)} MB
              </span>
              <span className="text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
                {prefs.enabled
                  ? `WebP · maks ${prefs.maxDimensionPx}px · ${prefs.qualityPercent}%`
                  : 'Ukuran asli dipertahankan'}
              </span>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--warna-teks-utama)]">
                Contoh Dokumen PDF (8.00 MB)
              </span>
              <Badge variant={prefs.pdfCompression.enabled ? 'accent' : 'warning'}>
                {prefs.pdfCompression.enabled
                  ? `Target ~${estimate.pdfSavedPercent}%`
                  : 'Asli'}
              </Badge>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold text-[var(--warna-teks-utama)] tabular-nums">
                {estimate.estimatedPdfMb.toFixed(2)} MB
              </span>
              <span className="text-[11px] text-[var(--warna-teks-muted)] capitalize">
                {prefs.pdfCompression.enabled
                  ? `Mode ${prefs.pdfCompression.mode} (≥ ${prefs.pdfCompression.triggerMinMb} MB)`
                  : 'Tanpa kompresi PDF'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 text-[11px] text-[var(--warna-teks-sekunder)]">
            <Minimize2 className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>
              Semua file gambar yang masuk ke ImageKit otomatis diberi nama huruf kecil dengan pemisah <code>-</code> sesuai konteks unggahan.
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleReset}
            data-testid="settings-upload-reset"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset ke Standar Optimal</span>
          </Button>
        </CardContent>
      </Card>

      {/* Cakupan Fitur / Halaman */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Cakupan Halaman &amp; Fitur</span>
          </CardTitle>
          <CardDescription>
            Pilih modul unggahan mana saja yang menjalankan kompresi gambar otomatis sebelum dikirim.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {SCOPE_META.map((scope) => (
            <SettingsRow
              key={scope.id}
              title={scope.label}
              description={`${scope.description} Tujuan: ${scope.target}.`}
              control={
                <SettingsSwitch
                  checked={prefs.scopes[scope.id]}
                  disabled={!prefs.enabled}
                  onCheckedChange={(checked) => toggleScope(scope.id, checked)}
                  ariaLabel={`Aktifkan kompresi untuk ${scope.label}`}
                  testId={`settings-upload-scope-${scope.id}`}
                />
              }
            />
          ))}
        </CardContent>
      </Card>

      {/* Preferensi Kompresi PDF (Google Drive) */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Kompresi Dokumen PDF (Google Drive)</span>
          </CardTitle>
          <CardDescription>
            Kebijakan optimasi berkas PDF sebelum diarsipkan ke folder Google Drive.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SettingsRow
            title="Aktifkan Kebijakan Kompresi PDF"
            description="Menandai berkas PDF besar agar diproses optimal saat mesin kompresor PDF aktif."
            control={
              <SettingsSwitch
                checked={prefs.pdfCompression.enabled}
                onCheckedChange={(checked) =>
                  updatePrefs({
                    pdfCompression: { ...prefs.pdfCompression, enabled: checked },
                  })
                }
                ariaLabel="Aktifkan kompresi dokumen PDF"
                testId="settings-upload-pdf-enabled"
              />
            }
          />

          {prefs.pdfCompression.enabled && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {PDF_MODES.map((m) => {
                  const active = prefs.pdfCompression.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        updatePrefs({
                          pdfCompression: { ...prefs.pdfCompression, mode: m.id },
                        })
                      }
                      data-testid={`settings-upload-pdf-mode-${m.id}`}
                      className={cn(
                        'flex cursor-pointer flex-col items-start rounded-lg border p-3 text-left transition-colors',
                        active
                          ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/10'
                          : 'border-[var(--warna-border)] bg-[var(--warna-latar)] hover:border-[var(--warna-aksen-emas)]/50',
                      )}
                    >
                      <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                        {m.label}
                      </span>
                      <span className="mt-1 text-[11px] leading-snug text-[var(--warna-teks-muted)]">
                        {m.detail}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--warna-teks-utama)]">
                    Batas Ukuran Pemicu Kompresi
                  </span>
                  <span className="font-semibold text-[var(--warna-aksen-emas)] tabular-nums">
                    ≥ {prefs.pdfCompression.triggerMinMb} MB
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={25}
                  step={0.5}
                  value={prefs.pdfCompression.triggerMinMb}
                  onChange={(e) =>
                    updatePrefs({
                      pdfCompression: {
                        ...prefs.pdfCompression,
                        triggerMinMb: Number(e.target.value),
                      },
                    })
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--warna-permukaan-sekunder)] accent-[var(--warna-aksen-emas)]"
                />
              </div>
            </div>
          )}

          <Alert variant="info">
            Preferensi kompresi PDF disimpan aktif untuk pipeline arsip G-Drive. Saat ini PDF tetap diunggah utuh ke Google Drive guna menjaga keaslian tanda tangan digital &amp; tata letak halaman sampai layanan kompresor PDF sisi server dihubungkan.
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}
