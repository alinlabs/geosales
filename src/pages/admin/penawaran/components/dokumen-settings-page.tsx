import { Check, History, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  SettingsRow,
  SettingsSwitch,
} from '@/pages/admin/pengaturan/components/settings-switch';
import { cn } from '@/lib/utilitas/cn';
import type { BlueprintDivisiId } from '@/types/blueprint';
import {
  FONT_FAMILY_OPTIONS,
  KOP_BG_PRESETS,
  MARGIN_PRESETS,
  NOMOR_PATTERN_PRESETS,
  normalizeKopBgHex,
  type DocumentFontFamily,
  type DocumentGlobalSettings,
} from '../lib/document-settings';
import {
  generateNomorDokumen,
  type DocumentFormState,
  type DocumentTemplateDefinition,
} from '../templates';

const DIVISI_OPTIONS: ReadonlyArray<{
  id: BlueprintDivisiId;
  title: string;
  badge: string;
}> = [
  { id: 'gmg_technology', title: 'GMG Technology', badge: 'IT & Software' },
  { id: 'ruangkarya', title: 'RuangKarya by GMG', badge: 'Interior & Print' },
];

function getKopPreviewBgClass(hex: string): string {
  const safe = normalizeKopBgHex(hex);
  const found = KOP_BG_PRESETS.find((p) => p.hex === safe);
  return found?.swatchClass ?? 'bg-[#2f343c]';
}

export interface DokumenSettingsPageProps {
  settings: DocumentGlobalSettings;
  docForm: DocumentFormState;
  activeTemplate: DocumentTemplateDefinition;
  draftCount: number;
  onUpdateSettings: (patch: Partial<DocumentGlobalSettings>) => void;
  onUpdateKopDivisi: (
    divisi: BlueprintDivisiId,
    patch: Partial<DocumentGlobalSettings['kopByDivisi'][BlueprintDivisiId]>,
  ) => void;
  onChangeDivisi: (divisi: BlueprintDivisiId) => void;
  onToggleAutoNomor: (checked: boolean) => void;
  onChangeSequenceNumber: (seq: number) => void;
  onChangeTempat: (tempat: string) => void;
  onToggleHarga: (checked: boolean) => void;
  onTogglePpn: (checked: boolean) => void;
  onChangePenandatanganNama: (nama: string) => void;
  onChangePenandatanganJabatan: (jabatan: string) => void;
  onOpenDrafts: () => void;
  onResetTemplate: () => void;
  onResetSettings: () => void;
}

export function DokumenSettingsPage({
  settings,
  docForm,
  activeTemplate,
  draftCount,
  onUpdateSettings,
  onUpdateKopDivisi,
  onChangeDivisi,
  onToggleAutoNomor,
  onChangeSequenceNumber,
  onChangeTempat,
  onToggleHarga,
  onTogglePpn,
  onChangePenandatanganNama,
  onChangePenandatanganJabatan,
  onOpenDrafts,
  onResetTemplate,
  onResetSettings,
}: DokumenSettingsPageProps) {
  const showPricingToggle = Boolean(activeTemplate.fields.pricingToggle);
  const showPpnToggle = Boolean(activeTemplate.fields.ppnToggle);
  const activeKop = settings.kopByDivisi[docForm.divisi];
  const kopBgClass = getKopPreviewBgClass(settings.kopBgHex);

  const previewNomor = docForm.autoNomor
    ? generateNomorDokumen(
        activeTemplate.nomorPrefix,
        docForm.tanggalIso,
        docForm.sequenceNumber,
        {
          orgPrefix: settings.nomorOrgPrefix,
          pattern: settings.nomorPattern,
          padDigits: settings.nomorPadDigits,
        },
      )
    : docForm.nomorDokumen.trim() ||
      generateNomorDokumen(
        activeTemplate.nomorPrefix,
        docForm.tanggalIso,
        docForm.sequenceNumber,
        {
          orgPrefix: settings.nomorOrgPrefix,
          pattern: settings.nomorPattern,
          padDigits: settings.nomorPadDigits,
        },
      );

  const activePatternPreset = NOMOR_PATTERN_PRESETS.some(
    (p) => p.value === settings.nomorPattern,
  )
    ? settings.nomorPattern
    : 'custom';

  const kopTagPreview = [activeKop.kopTagline, activeKop.kopKontak]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      data-testid="dokumen-settings-page"
      className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[var(--warna-latar)]"
    >
      <div className="w-full space-y-6 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        {/* Bagian 1: Teks & Warna Kop Surat */}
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

        {/* Bagian 2: Format Nomor Surat */}
        <section
          aria-labelledby="dokumen-setting-nomor-heading"
          className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6"
        >
          <div className="mb-4 space-y-1">
            <h2
              id="dokumen-setting-nomor-heading"
              className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base"
            >
              Format Nomor Surat &amp; Dokumen
            </h2>
            <p className="text-xs leading-relaxed text-[var(--warna-teks-muted)]">
              Tentukan pola penomoran otomatis yang berlaku pada seluruh template dokumen. Token: {'{ORG}'}, {'{KODE}'}, {'{ROMAWI}'}, {'{BULAN}'}, {'{TAHUN}'}, {'{URUT}'}.
            </p>
          </div>

          <div className="divide-y divide-[var(--warna-border)]">
            <SettingsRow
              title="Penomoran otomatis"
              description="Menyusun nomor dokumen otomatis sesuai pola format di bawah ini."
              control={
                <SettingsSwitch
                  checked={docForm.autoNomor}
                  onCheckedChange={(checked) => {
                    onToggleAutoNomor(checked);
                    onUpdateSettings({ autoNomorDefault: checked });
                  }}
                  ariaLabel="Aktifkan penomoran otomatis"
                  testId="dokumen-setting-auto-nomor"
                />
              }
            />

            <div className="grid grid-cols-1 gap-4 py-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <Select
                  label="Preset Pola Format"
                  name="settingsNomorPreset"
                  size="sm"
                  value={activePatternPreset}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      onUpdateSettings({ nomorPattern: e.target.value });
                    }
                  }}
                  options={[
                    ...NOMOR_PATTERN_PRESETS.map((p) => ({
                      value: p.value,
                      label: p.label,
                    })),
                    { value: 'custom', label: 'Pola Kustom (edit manual di bawah)' },
                  ]}
                />
              </div>
              <Input
                label="Kode Organisasi"
                name="settingsOrgPrefix"
                value={settings.nomorOrgPrefix}
                onChange={(e) =>
                  onUpdateSettings({
                    nomorOrgPrefix: e.target.value.toUpperCase(),
                  })
                }
                placeholder="GMG"
              />
              <Input
                label="Digit No. Urut"
                name="settingsPadDigits"
                type="number"
                min={2}
                max={5}
                value={String(settings.nomorPadDigits)}
                onChange={(e) =>
                  onUpdateSettings({
                    nomorPadDigits: Math.min(
                      5,
                      Math.max(2, Number(e.target.value) || 3),
                    ),
                  })
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <Input
                  label="Pola Nomor Surat"
                  name="settingsNomorPattern"
                  value={settings.nomorPattern}
                  onChange={(e) =>
                    onUpdateSettings({ nomorPattern: e.target.value })
                  }
                  placeholder="{ORG}/{KODE}/{ROMAWI}/{TAHUN}/{URUT}"
                />
              </div>
              <Input
                label="Nomor Urut Aktif"
                name="settingsDocSeq"
                type="number"
                min={1}
                max={9999}
                value={String(docForm.sequenceNumber)}
                onChange={(e) =>
                  onChangeSequenceNumber(Math.max(1, Number(e.target.value) || 1))
                }
              />
              <div className="md:col-span-3">
                <Input
                  label="Pratinjau Nomor Aktif"
                  value={previewNomor}
                  disabled
                />
              </div>
            </div>
          </div>
        </section>

        {/* Bagian 3: Aturan Margin Halaman & Tipografi Font */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <section
            aria-labelledby="dokumen-setting-margin-heading"
            className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6"
          >
            <div className="mb-4 space-y-1">
              <h2
                id="dokumen-setting-margin-heading"
                className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base"
              >
                Aturan Margin Halaman (mm)
              </h2>
              <p className="text-xs leading-relaxed text-[var(--warna-teks-muted)]">
                Berlaku langsung untuk pratinjau Retina, unduhan PDF, dan cetak A4 pada semua dokumen.
              </p>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              {MARGIN_PRESETS.map((preset) => {
                const isActive =
                  settings.marginLeftMm === preset.left &&
                  settings.marginRightMm === preset.right &&
                  settings.marginTopMm === preset.top &&
                  settings.marginBottomMm === preset.bottom;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`dokumen-setting-margin-${preset.id}`}
                    onClick={() =>
                      onUpdateSettings({
                        marginLeftMm: preset.left,
                        marginRightMm: preset.right,
                        marginTopMm: preset.top,
                        marginBottomMm: preset.bottom,
                      })
                    }
                    className={cn(
                      'cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                      isActive
                        ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-halus)] text-[var(--warna-aksen-emas)]'
                        : 'border-[var(--warna-border)] bg-[var(--warna-latar)] text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-border-kuat)] hover:text-[var(--warna-teks-utama)]',
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input
                label="Kiri (mm)"
                name="settingsMarginLeft"
                type="number"
                min={8}
                max={35}
                value={String(settings.marginLeftMm)}
                onChange={(e) =>
                  onUpdateSettings({
                    marginLeftMm: Math.min(
                      35,
                      Math.max(8, Number(e.target.value) || 18),
                    ),
                  })
                }
              />
              <Input
                label="Kanan (mm)"
                name="settingsMarginRight"
                type="number"
                min={8}
                max={35}
                value={String(settings.marginRightMm)}
                onChange={(e) =>
                  onUpdateSettings({
                    marginRightMm: Math.min(
                      35,
                      Math.max(8, Number(e.target.value) || 18),
                    ),
                  })
                }
              />
              <Input
                label="Atas (mm)"
                name="settingsMarginTop"
                type="number"
                min={6}
                max={35}
                value={String(settings.marginTopMm)}
                onChange={(e) =>
                  onUpdateSettings({
                    marginTopMm: Math.min(
                      35,
                      Math.max(6, Number(e.target.value) || 14),
                    ),
                  })
                }
              />
              <Input
                label="Bawah (mm)"
                name="settingsMarginBottom"
                type="number"
                min={10}
                max={35}
                value={String(settings.marginBottomMm)}
                onChange={(e) =>
                  onUpdateSettings({
                    marginBottomMm: Math.min(
                      35,
                      Math.max(10, Number(e.target.value) || 18),
                    ),
                  })
                }
              />
            </div>
          </section>

          <section
            aria-labelledby="dokumen-setting-font-heading"
            className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6"
          >
            <div className="mb-4 space-y-1">
              <h2
                id="dokumen-setting-font-heading"
                className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base"
              >
                Font &amp; Tipografi
              </h2>
              <p className="text-xs leading-relaxed text-[var(--warna-teks-muted)]">
                Pilih keluarga font, ukuran huruf isi dan judul, serta jarak antarbaris PDF.
              </p>
            </div>

            <div className="space-y-4">
              <Select
                label="Jenis Font Dokumen"
                name="settingsFontFamily"
                size="sm"
                value={settings.fontFamily}
                onChange={(e) =>
                  onUpdateSettings({
                    fontFamily: e.target.value as DocumentFontFamily,
                  })
                }
                options={FONT_FAMILY_OPTIONS.map((f) => ({
                  value: f.value,
                  label: f.label,
                }))}
              />

              <div className="grid grid-cols-3 gap-3">
                <Input
                  label="Font Isi (pt)"
                  name="settingsBaseFontSize"
                  type="number"
                  min={7.5}
                  max={11.5}
                  step={0.1}
                  value={String(settings.baseFontSizePt)}
                  onChange={(e) =>
                    onUpdateSettings({
                      baseFontSizePt: Math.min(
                        11.5,
                        Math.max(7.5, Number(e.target.value) || 8.6),
                      ),
                    })
                  }
                />
                <Input
                  label="Font Judul (pt)"
                  name="settingsTitleFontSize"
                  type="number"
                  min={10}
                  max={18}
                  step={0.5}
                  value={String(settings.titleFontSizePt)}
                  onChange={(e) =>
                    onUpdateSettings({
                      titleFontSizePt: Math.min(
                        18,
                        Math.max(10, Number(e.target.value) || 12),
                      ),
                    })
                  }
                />
                <Input
                  label="Spasi Baris"
                  name="settingsLineHeight"
                  type="number"
                  min={0.85}
                  max={1.35}
                  step={0.05}
                  value={String(settings.lineHeightMultiplier)}
                  onChange={(e) =>
                    onUpdateSettings({
                      lineHeightMultiplier: Math.min(
                        1.35,
                        Math.max(0.85, Number(e.target.value) || 1),
                      ),
                    })
                  }
                />
              </div>
            </div>
          </section>
        </div>

        {/* Bagian 4: Opsi Harga, Pajak & Umum */}
        <section
          aria-labelledby="dokumen-setting-harga-heading"
          className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6"
        >
          <div className="mb-4 space-y-1">
            <h2
              id="dokumen-setting-harga-heading"
              className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base"
            >
              Pengaturan Umum, Harga &amp; Pajak (PKP)
            </h2>
            <p className="text-xs leading-relaxed text-[var(--warna-teks-muted)]">
              Konfigurasi default kota penerbitan, penandatangan, tarif PPN, dan catatan legal footer untuk semua dokumen.
            </p>
          </div>

          <div className="divide-y divide-[var(--warna-border)]">
            <div>
              <SettingsRow
                title="Sertakan harga di tabel dokumen"
                description={
                  showPricingToggle
                    ? 'Tampilkan kolom harga satuan, subtotal, dan total nilai pada PDF.'
                    : `Template ${activeTemplate.label} tidak menggunakan rincian harga pada tabel.`
                }
                control={
                  <SettingsSwitch
                    checked={showPricingToggle ? docForm.sertakanHarga : false}
                    disabled={!showPricingToggle}
                    onCheckedChange={onToggleHarga}
                    ariaLabel="Sertakan harga di tabel dokumen"
                    testId="dokumen-setting-harga"
                  />
                }
              />
              <SettingsRow
                title={`Terapkan PPN ${settings.defaultPpnPersen}% (PKP)`}
                description={
                  !showPpnToggle
                    ? `Template ${activeTemplate.label} tidak mendukung perhitungan PPN otomatis.`
                    : !docForm.sertakanHarga
                      ? 'Aktifkan opsi "Sertakan harga di tabel dokumen" terlebih dahulu.'
                      : 'Menambahkan pajak pertambahan nilai serta teks terbilang pada total.'
                }
                control={
                  <SettingsSwitch
                    checked={
                      showPpnToggle && docForm.sertakanHarga
                        ? docForm.sertakanPpn
                        : false
                    }
                    disabled={!showPpnToggle || !docForm.sertakanHarga}
                    onCheckedChange={onTogglePpn}
                    ariaLabel="Terapkan PPN pada dokumen"
                    testId="dokumen-setting-ppn"
                  />
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 py-4 md:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Kota Penerbitan Default"
                name="settingsDocTempat"
                value={docForm.tempat}
                onChange={(e) => {
                  onChangeTempat(e.target.value);
                  onUpdateSettings({ defaultTempat: e.target.value });
                }}
                placeholder="Jakarta"
              />
              <Input
                label="Tarif PPN Default (%)"
                name="settingsPpnPersen"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={String(settings.defaultPpnPersen)}
                onChange={(e) =>
                  onUpdateSettings({
                    defaultPpnPersen: Math.min(
                      20,
                      Math.max(0, Number(e.target.value) || 0),
                    ),
                  })
                }
              />
              <Input
                label="Nama Penandatangan (PT GMG)"
                name="settingsPenandatanganNama"
                value={docForm.penandatanganNama}
                onChange={(e) => {
                  onChangePenandatanganNama(e.target.value);
                  onUpdateSettings({
                    defaultPenandatanganNama: e.target.value,
                  });
                }}
              />
              <Input
                label="Jabatan Penandatangan"
                name="settingsPenandatanganJabatan"
                value={docForm.penandatanganJabatan}
                onChange={(e) => {
                  onChangePenandatanganJabatan(e.target.value);
                  onUpdateSettings({
                    defaultPenandatanganJabatan: e.target.value,
                  });
                }}
              />
            </div>

            <div className="pt-4">
              <Textarea
                label="Catatan Legal Footer"
                name="settingsCatatanLegal"
                rows={2}
                value={settings.catatanLegal}
                onChange={(e) =>
                  onUpdateSettings({ catatanLegal: e.target.value })
                }
              />
            </div>
          </div>
        </section>

        {/* Bagian 5: Template & Riwayat */}
        <section
          aria-labelledby="dokumen-setting-aksi-heading"
          className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6"
        >
          <div className="mb-4 space-y-1">
            <h2
              id="dokumen-setting-aksi-heading"
              className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base"
            >
              Template &amp; Riwayat
            </h2>
            <p className="text-xs leading-relaxed text-[var(--warna-teks-muted)]">
              Kelola riwayat draf yang tersimpan atau kembalikan isi formulir serta pengaturan umum ke bawaan sistem.
            </p>
          </div>

          <div>
            <SettingsRow
              title="Riwayat & draf tersimpan"
              description={`${draftCount} draf tersimpan pada browser ini.`}
              control={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenDrafts}
                >
                  <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Buka Draf
                </Button>
              }
            />
            <SettingsRow
              title="Reset formulir ke template awal"
              description={`Mengembalikan seluruh isian ${activeTemplate.label} ke teks bawaan sistem.`}
              control={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="dokumen-setting-reset-btn"
                  onClick={onResetTemplate}
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Reset Template
                </Button>
              }
            />
            <SettingsRow
              title="Reset pengaturan umum dokumen"
              description="Mengembalikan kop surat, format nomor, margin, font, dan footer ke setelan bawaan GMG."
              control={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="dokumen-setting-reset-global-btn"
                  onClick={onResetSettings}
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Reset Pengaturan
                </Button>
              }
            />
          </div>
        </section>
      </div>
    </div>
  );
}
