import { useEffect, useState } from 'react';
import {
  Check,
  Globe,
  Monitor,
  Moon,
  Palette,
  Sliders,
  Sun,
} from 'lucide-react';
import {
  BrandLogo,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  useTheme,
  useToast,
  type ThemePreference,
} from '@/components';
import {
  DEFAULT_DISPLAY_PREFS,
  readDisplayPrefs,
  saveDisplayPrefs,
  type DisplayPreferences,
  type PortalDensity,
  type PortalFontScale,
  type PortalLanguage,
} from '@/lib/utilitas/portal-preferences';
import { cn } from '@/lib/utilitas/cn';
import { SettingsRow, SettingsSwitch } from './settings-switch';

const THEME_OPTIONS: ReadonlyArray<{
  id: ThemePreference;
  label: string;
  ringkas: string;
  icon: typeof Moon;
}> = [
  {
    id: 'dark',
    label: 'Mode Gelap',
    ringkas: 'Kontras tinggi dengan aksen emas untuk kerja malam.',
    icon: Moon,
  },
  {
    id: 'light',
    label: 'Mode Terang',
    ringkas: 'Tampilan cerah dan bersih untuk ruangan terang.',
    icon: Sun,
  },
  {
    id: 'system',
    label: 'Ikuti Sistem',
    ringkas: 'Menyesuaikan otomatis dengan tema perangkat.',
    icon: Monitor,
  },
];

const LANGUAGE_OPTIONS: ReadonlyArray<{
  id: PortalLanguage;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'id',
    label: 'Bahasa Indonesia',
    subtitle: 'Standar operasional resmi PT GMG.',
  },
  {
    id: 'en',
    label: 'English',
    subtitle: 'Preferensi label bahasa Inggris pada perangkat ini.',
  },
];

export function TabTampilan() {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const { pushToast } = useToast();
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPreferences>(
    DEFAULT_DISPLAY_PREFS,
  );

  useEffect(() => {
    setDisplayPrefs(readDisplayPrefs());
  }, []);

  function updateDisplay(patch: Partial<DisplayPreferences>, toastTitle?: string) {
    setDisplayPrefs((prev) => {
      const saved = saveDisplayPrefs({ ...prev, ...patch });
      if (toastTitle) {
        pushToast({
          status: 'sukses',
          title: toastTitle,
          description: 'Preferensi tampilan tersimpan pada browser ini.',
        });
      }
      return saved;
    });
  }

  function handleResetDisplay() {
    setPreference('dark');
    const reset = saveDisplayPrefs(DEFAULT_DISPLAY_PREFS);
    setDisplayPrefs(reset);
    pushToast({
      status: 'info',
      title: 'Tampilan Direset',
      description: 'Tema, bahasa, dan kepadatan kembali ke standar awal.',
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
      {/* Tema Warna */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Tema Warna Portal</span>
          </CardTitle>
          <CardDescription>
            Diterapkan ke seluruh halaman admin dan tampilan publik pada perangkat ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            role="radiogroup"
            aria-label="Pilih mode tema tampilan"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          >
            {THEME_OPTIONS.map((item) => {
              const Icon = item.icon;
              const active = preference === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setPreference(item.id);
                    pushToast({
                      status: 'sukses',
                      title: 'Tema Diubah',
                      description: `Beralih ke ${item.label}.`,
                    });
                  }}
                  data-testid={`theme-option-${item.id}`}
                  className={cn(
                    'flex cursor-pointer flex-col items-start gap-2 rounded-lg border p-3.5 text-left transition-colors',
                    active
                      ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/10'
                      : 'border-[var(--warna-border)] bg-[var(--warna-latar)] hover:border-[var(--warna-aksen-emas)]/60',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <Icon
                      className={cn(
                        'h-4 w-4',
                        active
                          ? 'text-[var(--warna-aksen-emas)]'
                          : 'text-[var(--warna-teks-sekunder)]',
                      )}
                      aria-hidden="true"
                    />
                    {active && (
                      <Check
                        className="h-4 w-4 text-[var(--warna-aksen-emas)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--warna-teks-muted)]">
                      {item.ringkas}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4">
            <div className="flex items-center gap-3">
              <BrandLogo size="md" />
              <div>
                <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Pratinjau Identitas &amp; Logo Aktif
                </p>
                <p className="text-xs text-[var(--warna-teks-muted)]">
                  Tema aktif:{' '}
                  <span className="font-semibold text-[var(--warna-aksen-emas)]">
                    {resolvedTheme === 'dark' ? 'Gelap (Logo Official)' : 'Terang (Logo Official)'}
                  </span>{' '}
                  · Bahasa:{' '}
                  <span className="font-semibold text-[var(--warna-teks-utama)]">
                    {displayPrefs.language === 'en' ? 'English' : 'Indonesia'}
                  </span>
                </p>
              </div>
            </div>
            <span className="text-xs text-[var(--warna-teks-muted)]">
              {displayPrefs.density === 'ringkas' ? 'Kepadatan Ringkas' : 'Kepadatan Nyaman'}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Bahasa & Regional */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Bahasa &amp; Regional</span>
          </CardTitle>
          <CardDescription>
            Preferensi bahasa antarmuka disimpan lokal pada browser ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div role="radiogroup" aria-label="Pilih bahasa" className="space-y-2">
            {LANGUAGE_OPTIONS.map((lang) => {
              const active = displayPrefs.language === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => updateDisplay({ language: lang.id }, 'Bahasa Diperbarui')}
                  data-testid={`settings-lang-${lang.id}`}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors',
                    active
                      ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/10'
                      : 'border-[var(--warna-border)] bg-[var(--warna-latar)] hover:border-[var(--warna-aksen-emas)]/60',
                  )}
                >
                  <div>
                    <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                      {lang.label}
                    </p>
                    <p className="text-xs text-[var(--warna-teks-muted)]">
                      {lang.subtitle}
                    </p>
                  </div>
                  {active && (
                    <Check
                      className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--warna-teks-muted)]">
            Format waktu standar portal tetap menggunakan WIB (UTC+7) untuk konsistensi laporan keuangan dan audit.
          </p>
        </CardContent>
      </Card>

      {/* Kepadatan, Ukuran Teks & Aksesibilitas */}
      <Card className="lg:col-span-12">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Tata Letak &amp; Aksesibilitas</span>
          </CardTitle>
          <CardDescription>
            Sesuaikan kerapatan ruang kerja, skala teks, animasi, dan perilaku awal sidebar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <SettingsRow
              title="Kepadatan Tampilan"
              description="Mode ringkas memperkecil jarak antar baris tabel dan kartu untuk layar padat."
              control={
                <div className="flex gap-1.5">
                  {(['nyaman', 'ringkas'] as PortalDensity[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateDisplay({ density: mode })}
                      data-testid={`settings-density-${mode}`}
                      className={cn(
                        'cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                        displayPrefs.density === mode
                          ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/15 text-[var(--warna-aksen-emas)]'
                          : 'border-[var(--warna-border)] bg-[var(--warna-latar)] text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-aksen-emas)]/50',
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              }
            />

            <SettingsRow
              title="Skala Ukuran Teks"
              description="Memperbesar keterbacaan label dan isi tabel pada monitor atau ponsel."
              control={
                <div className="flex gap-1.5">
                  {(['normal', 'besar'] as PortalFontScale[]).map((scale) => (
                    <button
                      key={scale}
                      type="button"
                      onClick={() => updateDisplay({ fontScale: scale })}
                      data-testid={`settings-font-${scale}`}
                      className={cn(
                        'cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                        displayPrefs.fontScale === scale
                          ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/15 text-[var(--warna-aksen-emas)]'
                          : 'border-[var(--warna-border)] bg-[var(--warna-latar)] text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-aksen-emas)]/50',
                      )}
                    >
                      {scale}
                    </button>
                  ))}
                </div>
              }
            />

            <SettingsRow
              title="Kurangi Animasi Transisi"
              description="Meminimalkan efek geser pada notifikasi dan perpindahan panel."
              control={
                <SettingsSwitch
                  checked={displayPrefs.reducedMotion}
                  onCheckedChange={(checked) => updateDisplay({ reducedMotion: checked })}
                  ariaLabel="Kurangi animasi transisi"
                  testId="settings-reduced-motion"
                />
              }
            />

            <SettingsRow
              title="Ciutkan Sidebar Secara Default"
              description="Preferensi awal panel navigasi samping pada tampilan desktop."
              control={
                <SettingsSwitch
                  checked={displayPrefs.sidebarDefaultCollapsed}
                  onCheckedChange={(checked) =>
                    updateDisplay({ sidebarDefaultCollapsed: checked })
                  }
                  ariaLabel="Ciutkan sidebar secara default"
                  testId="settings-sidebar-collapsed"
                />
              }
            />
          </div>

          <div className="flex justify-end border-t border-[var(--warna-border)] pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetDisplay}
              data-testid="settings-reset-display"
            >
              Reset Tampilan ke Standar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
