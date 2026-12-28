import { Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utilitas/cn';
import type { BlueprintDivisiId } from '@/types/blueprint';
import {
  KOP_BG_PRESETS,
  normalizeKopBgHex,
  type DocumentGlobalSettings,
} from '../lib/document-settings';
import type { DocumentFormState } from '../templates';

const DIVISI_OPTIONS: ReadonlyArray<{
  id: BlueprintDivisiId;
  title: string;
  badge: string;
}> = [
  { id: 'gmg_technology', title: 'GMG Technology', badge: 'IT & Software' },
  { id: 'ruangkarya', title: 'RuangKarya by GMG', badge: 'Interior & Print' },
];

export interface DokumenSettingsKopSectionProps {
  settings: DocumentGlobalSettings;
  docForm: DocumentFormState;
  activeKop: DocumentGlobalSettings['kopByDivisi'][BlueprintDivisiId];
  kopBgClass: string;
  kopTagPreview: string;
  onUpdateSettings: (patch: Partial<DocumentGlobalSettings>) => void;
  onUpdateKopDivisi: (
    divisi: BlueprintDivisiId,
    patch: Partial<DocumentGlobalSettings['kopByDivisi'][BlueprintDivisiId]>,
  ) => void;
  onChangeDivisi: (divisi: BlueprintDivisiId) => void;
}

export function DokumenSettingsKopSection({
  settings,
  docForm,
  activeKop,
  kopBgClass,
  kopTagPreview,
  onUpdateSettings,
  onUpdateKopDivisi,
  onChangeDivisi,
}: DokumenSettingsKopSectionProps) {
  return (
        <section
          aria-labelledby="dokumen-setting-kop-heading"
          className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6"
        >
          <div className="mb-4 space-y-1">
            <h2
              id="dokumen-setting-kop-heading"
              className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base"
            >
              Kop Surat &amp; Identitas Divisi
            </h2>
            <p className="text-xs leading-relaxed text-[var(--warna-teks-muted)]">
              Atur divisi aktif, warna abu gelap header, serta teks yang tampil rata tengah di kop surat (logo tetap di kiri tanpa garis bawah).
            </p>
          </div>

          {/* Pratinjau Mini Kop Surat */}
          <div
            data-testid="dokumen-kop-live-preview"
            className={cn(
              'mb-5 flex items-center justify-center rounded-md px-5 py-4 relative overflow-hidden',
              kopBgClass,
            )}
          >
            <img
              src="/gambar/logo/official-red.webp"
              alt="Logo GMG"
              className="h-10 w-10 shrink-0 object-contain sm:absolute sm:left-5"
            />
            <div className="min-w-0 px-3 text-center sm:px-14">
              <p className="truncate text-sm font-bold tracking-wide text-[#f5f6f8] sm:text-base">
                {settings.kopEntitas || 'PT Galaksi Mitra Gemilang (GMG)'}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#d9b463] sm:text-xs">
                {activeKop.kopSubDivisi}
              </p>
              {kopTagPreview && (
                <p className="truncate text-[10px] text-[#cbd2db]">
                  {kopTagPreview}
                </p>
              )}
            </div>
          </div>

          {/* Pilihan Divisi */}
          <div
            role="radiogroup"
            aria-label="Pilih divisi kop surat"
            className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2"
          >
            {DIVISI_OPTIONS.map((option) => {
              const kopDiv = settings.kopByDivisi[option.id];
              const isSelected = docForm.divisi === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-testid={`dokumen-setting-divisi-${option.id}`}
                  onClick={() => {
                    onChangeDivisi(option.id);
                    onUpdateSettings({ defaultDivisi: option.id });
                  }}
                  className={cn(
                    'flex h-full w-full cursor-pointer flex-col items-start justify-between gap-2 rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-aksen-emas)]',
                    isSelected
                      ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-halus)]'
                      : 'border-[var(--warna-border)] bg-[var(--warna-latar)] hover:border-[var(--warna-border-kuat)]',
                  )}
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={cn(
                          'text-sm font-semibold',
                          isSelected
                            ? 'text-[var(--warna-aksen-emas)]'
                            : 'text-[var(--warna-teks-utama)]',
                        )}
                      >
                        {option.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--warna-teks-sekunder)]">
                        {option.badge}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                        isSelected
                          ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas)] text-[#111316]'
                          : 'border-[var(--warna-border-kuat)]',
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[2.75]" />}
                    </span>
                  </div>
                  <p className="line-clamp-1 text-xs text-[var(--warna-teks-muted)]">
                    {kopDiv.kopSubDivisi}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Editor Teks Kop Surat & Warna Latar */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Nama Entitas (Judul Kop)"
              name="settingsKopEntitas"
              value={settings.kopEntitas}
              onChange={(e) => onUpdateSettings({ kopEntitas: e.target.value })}
              placeholder="PT Galaksi Mitra Gemilang (GMG)"
            />
            <Input
              label="Sub Judul Divisi Aktif"
              name="settingsKopSubDivisi"
              value={activeKop.kopSubDivisi}
              onChange={(e) =>
                onUpdateKopDivisi(docForm.divisi, {
                  kopSubDivisi: e.target.value,
                })
              }
            />
            <Input
              label="Tagline / Daftar Layanan Kop"
              name="settingsKopTagline"
              value={activeKop.kopTagline}
              onChange={(e) =>
                onUpdateKopDivisi(docForm.divisi, {
                  kopTagline: e.target.value,
                })
              }
            />
            <Input
              label="Kontak / Email Kop"
              name="settingsKopKontak"
              value={activeKop.kopKontak}
              onChange={(e) =>
                onUpdateKopDivisi(docForm.divisi, {
                  kopKontak: e.target.value,
                })
              }
            />
          </div>

          <div className="mt-4 space-y-2 border-t border-[var(--warna-border)] pt-4">
            <p className="text-xs font-medium text-[var(--warna-teks-utama)]">
              Warna Latar Kop Surat (Abu Gelap)
            </p>
            <div className="flex flex-wrap gap-2">
              {KOP_BG_PRESETS.map((preset) => {
                const active = normalizeKopBgHex(settings.kopBgHex) === preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`dokumen-setting-kop-bg-${preset.id}`}
                    onClick={() => onUpdateSettings({ kopBgHex: preset.hex })}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-halus)] text-[var(--warna-aksen-emas)]'
                        : 'border-[var(--warna-border)] bg-[var(--warna-latar)] text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-border-kuat)] hover:text-[var(--warna-teks-utama)]',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'h-3.5 w-3.5 rounded-sm border border-white/20',
                        preset.swatchClass,
                      )}
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
  );
}
