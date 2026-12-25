import { useEffect, useId, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import {
  DEFAULT_IMAGE_MAX_DIMENSION,
  IMAGE_COMPRESSION_EVENT,
  IMAGE_COMPRESSION_STORAGE_KEY,
  MAX_IMAGE_WEBP_QUALITY,
  MIN_IMAGE_WEBP_QUALITY,
  clampCompressionPrefs,
  readStoredCompressionPrefs,
  saveStoredCompressionPrefs,
  type ImageCompressionPreferences,
} from '@/lib/utilitas/image-compression';
import { cn } from '@/lib/utilitas/cn';

export interface ImageCompressionControlProps {
  /** Ringkasan hasil kompresi unggahan terakhir (opsional) */
  lastSummary?: string | null;
  /** Tampilan lebih ringkas untuk diletakkan tepat di atas tombol upload */
  compact?: boolean;
  /** Prefix test id opsional */
  testIdPrefix?: string;
  /** Callback opsional saat preferensi berubah */
  onChange?: (prefs: ImageCompressionPreferences) => void;
  className?: string;
}

function getQualityLabel(qualityPercent: number): string {
  if (qualityPercent <= 68) return 'Hemat Ekstra';
  if (qualityPercent <= 84) return 'Optimal';
  return 'Kualitas Tinggi';
}

export function useImageCompressionPrefs(): [
  ImageCompressionPreferences,
  (patch: Partial<ImageCompressionPreferences>) => void,
] {
  const [prefs, setPrefs] = useState<ImageCompressionPreferences>(() => ({
    enabled: true,
    maxDimensionPx: DEFAULT_IMAGE_MAX_DIMENSION,
    qualityPercent: 82,
  }));

  useEffect(() => {
    setPrefs(readStoredCompressionPrefs());

    const handleCustom = (event: Event) => {
      const custom = event as CustomEvent<ImageCompressionPreferences>;
      if (custom.detail) {
        setPrefs(clampCompressionPrefs(custom.detail));
      } else {
        setPrefs(readStoredCompressionPrefs());
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === IMAGE_COMPRESSION_STORAGE_KEY) {
        setPrefs(readStoredCompressionPrefs());
      }
    };

    window.addEventListener(IMAGE_COMPRESSION_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(IMAGE_COMPRESSION_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updatePrefs = (patch: Partial<ImageCompressionPreferences>) => {
    setPrefs((prev) => {
      const saved = saveStoredCompressionPrefs({
        ...prev,
        ...patch,
      });
      return saved;
    });
  };

  return [prefs, updatePrefs];
}

export function ImageCompressionControl({
  lastSummary,
  compact = false,
  testIdPrefix = 'image-compression',
  onChange,
  className,
}: ImageCompressionControlProps) {
  const sliderId = useId();
  const [prefs, updatePrefs] = useImageCompressionPrefs();

  const handleToggle = () => {
    const next = { ...prefs, enabled: !prefs.enabled };
    updatePrefs({ enabled: next.enabled });
    onChange?.(next);
  };

  const handleQualityChange = (nextValue: number) => {
    const clamped = clampCompressionPrefs({
      ...prefs,
      qualityPercent: nextValue,
    });
    updatePrefs({ qualityPercent: clamped.qualityPercent });
    onChange?.(clamped);
  };

  return (
    <div
      className={cn(
        'rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)]',
        compact ? 'p-3' : 'p-4',
        className,
      )}
      data-testid={`${testIdPrefix}-panel`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--warna-aksen-emas-bg)]/15 text-[var(--warna-aksen-emas)]">
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
              Kompresi Optimal WebP (Maks. {prefs.maxDimensionPx}px)
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--warna-teks-muted)]">
              Rasio aspek tetap sama tanpa terpotong. Saat aktif, gambar otomatis dirender maksimal {prefs.maxDimensionPx}px &amp; dikonversi ke WebP sebelum diunggah ke ImageKit.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={prefs.enabled}
          aria-label="Aktifkan kompresi optimal WebP maksimal 1080px"
          onClick={handleToggle}
          data-testid={`${testIdPrefix}-toggle`}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-aksen-emas)]',
            prefs.enabled
              ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas)]'
              : 'border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)]',
          )}
        >
          <span
            className={cn(
              'pointer-events-none inline-block h-4 w-4 rounded-full bg-[#111316] transition-transform',
              prefs.enabled ? 'translate-x-5.5 bg-[#111316]' : 'translate-x-1 bg-[var(--warna-teks-muted)]',
            )}
          />
        </button>
      </div>

      {prefs.enabled && (
        <div className="mt-3 space-y-2 border-t border-[var(--warna-border)] pt-3">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor={sliderId}
              className="font-medium text-[var(--warna-teks-sekunder)]"
            >
              Kualitas WebP ({getQualityLabel(prefs.qualityPercent)})
            </label>
            <span
              className="font-semibold text-[var(--warna-aksen-emas)] tabular-nums"
              data-testid={`${testIdPrefix}-quality-value`}
            >
              {prefs.qualityPercent}%
            </span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={MIN_IMAGE_WEBP_QUALITY}
            max={MAX_IMAGE_WEBP_QUALITY}
            step={1}
            value={prefs.qualityPercent}
            onChange={(e) => handleQualityChange(Number(e.target.value))}
            data-testid={`${testIdPrefix}-seekbar`}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--warna-permukaan-sekunder)] accent-[var(--warna-aksen-emas)]"
          />
          <div className="flex items-center justify-between text-[10px] text-[var(--warna-teks-muted)] tabular-nums">
            <span>{MIN_IMAGE_WEBP_QUALITY}% · Lebih kecil</span>
            <span>Rekomendasi 82%</span>
            <span>{MAX_IMAGE_WEBP_QUALITY}% · Lebih tajam</span>
          </div>
        </div>
      )}

      {lastSummary && (
        <p
          className="mt-2.5 border-t border-[var(--warna-border)] pt-2 text-[11px] font-medium text-[var(--warna-sukses)] tabular-nums"
          data-testid={`${testIdPrefix}-summary`}
        >
          {lastSummary}
        </p>
      )}
    </div>
  );
}
