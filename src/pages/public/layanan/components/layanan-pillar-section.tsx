import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { DisclosurePanel, ExpandableText } from '@/components/ui/disclosure';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { extractConcisePreview } from '@/lib/utilitas/ringkasan';
import { buildConsultationPath } from '@/lib/validasi/layanan-query';
import type { Layanan } from '@/types/domain';

export interface LayananPillarSectionProps {
  item: Layanan;
  defaultDetailsOpen?: boolean;
}

export function LayananPillarSection({
  item,
  defaultDetailsOpen = false,
}: LayananPillarSectionProps) {
  const isOem = item.slug === 'oem-white-label-tkdn';
  const [detailTab, setDetailTab] = useState<'alur' | 'keluaran' | 'prasyarat'>(
    'alur',
  );

  const ringkasanSingkat = extractConcisePreview(item.ringkasan, 125).preview;

  return (
    <section
      id={item.slug}
      aria-labelledby={`layanan-${item.slug}`}
      className="scroll-mt-24 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 shadow-[var(--bayangan-halus)] sm:p-8"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
            Pilar {String(item.urutan).padStart(2, '0')}
          </p>
          <h2
            id={`layanan-${item.slug}`}
            className="mt-1.5 text-xl font-semibold text-[var(--warna-teks-utama)] sm:text-2xl"
          >
            {item.nama}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-base">
            {ringkasanSingkat}
          </p>

          <ExpandableText
            className="mt-3 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5"
            textClassName="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]"
            summary={`Konteks Kebutuhan: ${extractConcisePreview(item.konteksKebutuhan, 90).preview}`}
            text={item.konteksKebutuhan}
            expandLabel="Lihat konteks lengkap"
            collapseLabel="Ringkas konteks"
          />

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              to={`/layanan/${item.slug}`}
              className={buttonVariants({
                variant: 'primary',
                size: 'sm',
                className: 'group',
              })}
            >
              Lihat Detail Layanan
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
            <Link
              to={buildConsultationPath(item.slug)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Konsultasikan Layanan
            </Link>
          </div>
        </div>

        <div className="space-y-5 lg:col-span-7">
          {item.fiturSpesifik && item.fiturSpesifik.length > 0 && (
            <div>
              <p className="text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                {isOem
                  ? 'Fokus Produk & Fasilitasi'
                  : 'Fitur & Cakupan Spesifik'}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {item.fiturSpesifik.map((fitur) => (
                  <div
                    key={fitur.judul}
                    className="flex flex-col justify-between rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                        {fitur.judul}
                      </h3>
                      <ExpandableText
                        className="mt-1.5"
                        text={fitur.deskripsi}
                        maxChars={78}
                        textClassName="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]"
                      />
                    </div>
                    {fitur.saluran && fitur.saluran.length > 0 && (
                      <p className="mt-3 border-t border-[var(--warna-border)] pt-2 text-[11px] font-medium text-[var(--warna-teks-muted)]">
                        {fitur.saluran.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {item.catatanLingkup && (
            <div
              role="note"
              className="rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)] px-4 py-2.5 text-xs leading-relaxed text-[var(--warna-teks-utama)]"
            >
              <span className="font-semibold">Batas Peran Resmi: </span>
              <span className="text-[var(--warna-teks-sekunder)]">
                {item.catatanLingkup}
              </span>
            </div>
          )}

          <DisclosurePanel
            defaultOpen={defaultDetailsOpen}
            expandLabel="Lihat rincian alur, keluaran & batasan"
            collapseLabel="Tutup rincian operasional"
            hint={`${item.alurKerja.length} tahap pelaksanaan · ${item.keluaranRealistis.length} keluaran`}
            className="border-t border-[var(--warna-border)] pt-4"
          >
            <SegmentedTabs
              ariaLabel={`Rincian operasional ${item.nama}`}
              activeId={detailTab}
              onChange={(id) =>
                setDetailTab(id as 'alur' | 'keluaran' | 'prasyarat')
              }
              tabs={[
                { id: 'alur', label: 'Alur Kerja', prefix: '01' },
                { id: 'keluaran', label: 'Sasaran & Keluaran', prefix: '02' },
                { id: 'prasyarat', label: 'Prasyarat & Lingkup', prefix: '03' },
              ]}
            >
              {detailTab === 'alur' && (
                <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {item.alurKerja.map((step) => (
                    <li
                      key={step.langkah}
                      className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5"
                    >
                      <p className="tabular-nums text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                        {step.langkah} · {step.judul}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                        {step.deskripsi}
                      </p>
                    </li>
                  ))}
                </ol>
              )}

              {detailTab === 'keluaran' && (
                <div className="grid grid-cols-1 gap-4 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                      Organisasi yang Dilayani
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {item.sasaranOrganisasi.map((sasaran) => (
                        <li key={sasaran} className="flex items-start gap-2">
                          <span
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                            aria-hidden="true"
                          />
                          <span>{sasaran}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                      Keluaran Realistis
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {item.keluaranRealistis.map((hasil) => (
                        <li key={hasil} className="flex items-start gap-2">
                          <span
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                            aria-hidden="true"
                          />
                          <span>{hasil}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {detailTab === 'prasyarat' && (
                <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4">
                  <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                    Prasyarat &amp; Batas Lingkup Kerja
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {item.prasyaratAtauBatasan.map((batas) => (
                      <li key={batas} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-teks-muted)]"
                          aria-hidden="true"
                        />
                        <span>{batas}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </SegmentedTabs>
          </DisclosurePanel>
        </div>
      </div>
    </section>
  );
}
