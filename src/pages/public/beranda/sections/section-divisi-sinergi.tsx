import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { SectionHeading } from '@/components/ui/section-heading';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import {
  BLUEPRINT_COMPANY_PROFILE,
  BLUEPRINT_DIVISIONS,
  BLUEPRINT_SINERGI_CROSS_SELLING,
  BLUEPRINT_SKEMA_KOMERSIAL,
} from '@/data/blueprint-catalog';
import { cn } from '@/lib/utilitas/cn';

type TabDivisiKey = 'gmg_technology' | 'ruangkarya' | 'sinergi_skema';

export function SectionDivisiSinergi() {
  const [activeTab, setActiveTab] = useState<TabDivisiKey>('gmg_technology');
  const [itFilter, setItFilter] = useState<'hardware' | 'software'>('hardware');
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);

  const itDivision = BLUEPRINT_DIVISIONS[0]!;
  const rkDivision = BLUEPRINT_DIVISIONS[1]!;

  const filteredItGroups = itDivision.kelompok.filter(
    (k) => k.kategori === itFilter,
  );

  return (
    <section
      id="divisi-bisnis"
      aria-labelledby="divisi-bisnis-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-8 sm:py-18"
    >
      <Container>
        <div className="flex flex-col justify-between gap-3 sm:gap-6 md:flex-row md:items-end">
          <SectionHeading
            id="divisi-bisnis-judul"
            as="h2"
            eyebrow="Ekosistem Geo Mitra Sales · 1 PT, 2 Divisi Strategis"
            title="Dua Spesialisasi Terpadu PT Galaksi Mitra Gemilang"
            description="Di bawah naungan PT Galaksi Mitra Gemilang (GMG) berstatus PKP, seluruh lini produk GMG Technology dan RuangKarya by GMG tetap hadir terintegrasi bersama brand Geo Mitra Sales."
          />
          <Link
            to="/katalog-solusi"
            className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] whitespace-nowrap shrink-0 hover:underline"
          >
            Buka Katalog Lengkap 2 Divisi
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="mt-4 sm:mt-8">
          <SegmentedTabs
            ariaLabel="Eksplorasi Divisi dan Sinergi PT GMG"
            activeId={activeTab}
            onChange={(id) => {
              setActiveTab(id as TabDivisiKey);
              setExpandedGroupId(null);
            }}
            tabs={[
              {
                id: 'gmg_technology',
                prefix: 'Divisi 01',
                label: 'GMG Technology (IT System Integrator)',
              },
              {
                id: 'ruangkarya',
                prefix: 'Divisi 02',
                label: 'RuangKarya by GMG (Interior & Signage)',
              },
              {
                id: 'sinergi_skema',
                prefix: 'Sinergi',
                label: 'Skema Akuisisi & Cross-Selling',
              },
            ]}
          >
            {activeTab === 'gmg_technology' && (
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3.5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-[var(--warna-border)] pb-4 md:flex-row md:items-center">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                      {itDivision.subjudul}
                    </p>
                    <h3 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
                      {itDivision.namaBrand}
                    </h3>
                    <p className="max-w-2xl text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {itDivision.tagline}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setItFilter('hardware');
                        setExpandedGroupId(null);
                      }}
                      className={cn(
                        'min-h-8 rounded px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        itFilter === 'hardware'
                          ? 'bg-[var(--warna-permukaan)] text-[var(--warna-teks-utama)] shadow-[var(--bayangan-halus)]'
                          : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                      )}
                    >
                      Hardware & Infrastruktur (4)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setItFilter('software');
                        setExpandedGroupId(null);
                      }}
                      className={cn(
                        'min-h-8 rounded px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        itFilter === 'software'
                          ? 'bg-[var(--warna-permukaan)] text-[var(--warna-teks-utama)] shadow-[var(--bayangan-halus)]'
                          : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                      )}
                    >
                      DMS, SMS, HRIS &amp; Software (4)
                    </button>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredItGroups.map((group) => {
                    const isOpen = expandedGroupId === group.id;
                    return (
                      <div
                        key={group.id}
                        className="flex flex-col justify-between rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-nums text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                              {group.kode}
                            </span>
                            <span className="text-[11px] text-[var(--warna-teks-muted)]">
                              {group.items.length} sub-solusi
                            </span>
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-[var(--warna-teks-utama)]">
                            {group.judul}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                            {group.ringkas}
                          </p>

                          {isOpen && (
                            <ul className="gmg-panel-reveal mt-3 space-y-2 border-t border-[var(--warna-border)] pt-3 text-xs">
                              {group.items.map((sub) => (
                                <li key={sub.nama} className="space-y-0.5">
                                  <p className="font-semibold text-[var(--warna-teks-utama)]">
                                    {sub.nama}
                                    {sub.unggulanProdukGmg ? ' · Produk Internal GMG' : ''}
                                  </p>
                                  <p className="text-[var(--warna-teks-sekunder)]">
                                    {sub.ringkas}
                                  </p>
                                  {sub.contohVendor && sub.contohVendor.length > 0 && (
                                    <p className="text-[11px] text-[var(--warna-aksen-emas)]">
                                      Ekosistem: {sub.contohVendor.join(' · ')}
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() =>
                            setExpandedGroupId((prev) =>
                              prev === group.id ? null : group.id,
                            )
                          }
                          className="mt-3 inline-flex min-h-8 items-center gap-1 self-start text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                        >
                          <span>
                            {isOpen ? 'Tutup rincian modul' : 'Lihat selengkapnya'}
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 transition-transform duration-150',
                              isOpen && 'rotate-180',
                            )}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'ruangkarya' && (
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3.5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-[var(--warna-border)] pb-4 md:flex-row md:items-center">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                      {rkDivision.subjudul}
                    </p>
                    <h3 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
                      {rkDivision.namaBrand}
                    </h3>
                    <p className="max-w-2xl text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {rkDivision.tagline}
                    </p>
                  </div>
                  <Link
                    to="/hubungi-kami?layanan=sales-marketing"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Diskusikan Proyek Ruang &amp; Signage
                  </Link>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {rkDivision.kelompok.map((group) => {
                    const isOpen = expandedGroupId === group.id;
                    const primaryItem = group.items[0];
                    return (
                      <div
                        key={group.id}
                        className="flex flex-col justify-between rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4"
                      >
                        <div>
                          <span className="tabular-nums text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                            {group.kode}
                          </span>
                          <h4 className="mt-1 text-sm font-semibold text-[var(--warna-teks-utama)]">
                            {group.judul}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                            {group.ringkas}
                          </p>
                          {isOpen && primaryItem && (
                            <p className="gmg-panel-reveal mt-2.5 border-t border-[var(--warna-border)] pt-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                              {primaryItem.detail}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() =>
                            setExpandedGroupId((prev) =>
                              prev === group.id ? null : group.id,
                            )
                          }
                          className="mt-3 inline-flex min-h-8 items-center gap-1 self-start text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                        >
                          <span>
                            {isOpen ? 'Tutup rincian' : 'Lihat selengkapnya'}
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 transition-transform duration-150',
                              isOpen && 'rotate-180',
                            )}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'sinergi_skema' && (
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3.5 space-y-4 sm:p-6 sm:space-y-6">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {BLUEPRINT_SINERGI_CROSS_SELLING.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 space-y-2.5"
                    >
                      <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                        Pintu Masuk Sinergi Bisnis
                      </p>
                      <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                        {item.pintuMasuk}
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                        {item.peluangLanjutan}
                      </p>
                      <ul className="space-y-1 border-t border-[var(--warna-border)] pt-2.5 text-xs text-[var(--warna-teks-utama)]">
                        {item.daftarProdukItTerkait.map((itProd) => (
                          <li key={itProd} className="flex items-start gap-2">
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                              aria-hidden="true"
                            />
                            <span>{itProd}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="border-t border-[var(--warna-border)] pt-5">
                  <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                    Empat Skema Kerja Sama &amp; Pengadaan Komersial
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {BLUEPRINT_SKEMA_KOMERSIAL.map((skema) => (
                      <div
                        key={skema.id}
                        className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5"
                      >
                        <p className="text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                          {skema.badge}
                        </p>
                        <h4 className="mt-1 text-xs font-semibold text-[var(--warna-teks-utama)]">
                          {skema.judul}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                          {skema.ringkas}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-xs text-[var(--warna-teks-muted)]">
                    Arah Re-Launching Perusahaan: {BLUEPRINT_COMPANY_PROFILE.targetReLaunching} · Penanggung Jawab Utama: {BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama}.
                  </p>
                </div>
              </div>
            )}
          </SegmentedTabs>
        </div>
      </Container>
    </section>
  );
}
