import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Container } from '@/components/ui/container';
import { SectionHeading } from '@/components/ui/section-heading';
import { cn } from '@/lib/utilitas/cn';

const LANGKAH_KERJA = [
  {
    nomor: '01',
    judul: 'Memahami Kebutuhan',
    ringkas: 'Pemetaan sasaran, kendala operasional, dan prasyarat teknis.',
    deskripsi:
      'Diskusi awal untuk memetakan konteks organisasi, sasaran bisnis, kendala operasional, dan prasyarat teknis atau komersial.',
    fokus: 'Output: Kejelasan prioritas & kriteria kebutuhan.',
  },
  {
    nomor: '02',
    judul: 'Menyusun Ruang Lingkup',
    ringkas: 'Perumusan opsi solusi realistis, alur kerja & alokasi.',
    deskripsi:
      'Merumuskan opsi solusi yang realistis beserta batasan cakupan pekerjaan, kebutuhan sumber daya, dan alur koordinasi.',
    fokus: 'Output: Kesepakatan ruang lingkup & indikator pemantauan.',
  },
  {
    nomor: '03',
    judul: 'Koordinasi & Implementasi',
    ringkas: 'Eksekusi terkoordinasi bersama tim, pengembang, atau pabrikan.',
    deskripsi:
      'Menghubungkan tenaga kerja, tim digital, pengembang sistem, atau mitra pabrikan sesuai rencana pelaksanaan yang disepakati.',
    fokus: 'Output: Pelaksanaan bertahap & dokumentasi progres.',
  },
  {
    nomor: '04',
    judul: 'Tinjauan & Tindak Lanjut',
    ringkas: 'Evaluasi hasil aktual & penyesuaian keberlanjutan kerja sama.',
    deskripsi:
      'Evaluasi berkala atas perkembangan implementasi untuk penyesuaian operasional dan kelanjutan kerja sama.',
    fokus: 'Output: Laporan evaluasi objektif & langkah lanjutan.',
  },
];

export function SectionPendekatan() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const currentStep = LANGKAH_KERJA[activeIndex] ?? LANGKAH_KERJA[0]!;

  return (
    <section
      aria-labelledby="pendekatan-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-8 sm:py-18"
    >
      <Container>
        <div className="flex flex-col justify-between gap-3 sm:gap-4 md:flex-row md:items-end">
          <SectionHeading
            id="pendekatan-judul"
            as="h2"
            eyebrow="Cara Kerja GMG"
            title="Alur Terstruktur dalam 4 Tahapan"
            description="Klik tahapan di bawah untuk melihat fokus kerja tiap langkah."
          />

          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex min-h-9 items-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] px-3.5 py-1.5 text-xs font-semibold text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] self-start md:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAll ? 'Tampilan Interaktif (Per Tahap)' : 'Lihat Semua Tahapan'}
          </button>
        </div>

        {showAll ? (
          <div className="gmg-panel-reveal mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {LANGKAH_KERJA.map((langkah) => (
              <div
                key={langkah.nomor}
                className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-5"
              >
                <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                  {langkah.nomor}
                </p>
                <h3 className="mt-1.5 text-base font-semibold text-[var(--warna-teks-utama)]">
                  {langkah.judul}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-sm">
                  {langkah.deskripsi}
                </p>
                <p className="mt-3 border-t border-[var(--warna-border)] pt-2.5 text-[11px] font-medium text-[var(--warna-teks-muted)]">
                  {langkah.fokus}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5 sm:mt-8 sm:p-6">
            <div
              role="tablist"
              aria-label="Tahapan kerja GMG"
              className="grid grid-cols-2 gap-1.5 sm:gap-2 lg:grid-cols-4"
            >
              {LANGKAH_KERJA.map((langkah, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={langkah.nomor}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      'flex flex-col items-start rounded-md border p-2.5 text-left transition-[background-color,border-color] duration-150 sm:p-3.5 cursor-pointer',
                      active
                        ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-permukaan)] shadow-[var(--bayangan-halus)]'
                        : 'border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/60 hover:border-[var(--warna-border-kuat)] hover:bg-[var(--warna-permukaan)]',
                    )}
                  >
                    <span
                      className={cn(
                        'tabular-nums text-xs font-semibold',
                        active
                          ? 'text-[var(--warna-aksen-emas)]'
                          : 'text-[var(--warna-teks-muted)]',
                      )}
                    >
                      Tahap {langkah.nomor}
                    </span>
                    <span className="mt-1 text-sm font-semibold text-[var(--warna-teks-utama)]">
                      {langkah.judul}
                    </span>
                    <span className="mt-1 text-xs leading-snug text-[var(--warna-teks-sekunder)]">
                      {langkah.ringkas}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              key={currentStep.nomor}
              role="tabpanel"
              className="gmg-panel-reveal mt-5 flex flex-col justify-between gap-4 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5 sm:flex-row sm:items-center"
            >
              <div className="max-w-2xl space-y-1.5">
                <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                  Tahap {currentStep.nomor} · {currentStep.judul}
                </p>
                <p className="text-sm leading-relaxed text-[var(--warna-teks-utama)] sm:text-base">
                  {currentStep.deskripsi}
                </p>
                <p className="text-xs font-medium text-[var(--warna-teks-muted)]">
                  {currentStep.fokus}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Tahap sebelumnya"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="tabular-nums px-1.5 text-xs font-medium text-[var(--warna-teks-muted)]">
                  {activeIndex + 1} / {LANGKAH_KERJA.length}
                </span>
                <button
                  type="button"
                  aria-label="Tahap berikutnya"
                  disabled={activeIndex === LANGKAH_KERJA.length - 1}
                  onClick={() =>
                    setActiveIndex((prev) =>
                      Math.min(LANGKAH_KERJA.length - 1, prev + 1),
                    )
                  }
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
