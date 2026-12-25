import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Container } from '@/components/ui/container';
import { ExpandableText } from '@/components/ui/disclosure';
import { cn } from '@/lib/utilitas/cn';
import type { PengaturanSitus } from '@/types/domain';

export interface SectionKepercayaanProps {
  situs: PengaturanSitus;
}

const SEGMEN_KEMITRAAN = [
  {
    id: 'manufaktur',
    judul: 'Manufaktur & Produsen',
    ringkas: 'IT Produk (PC AIO & IFP), opsi TKDN/OEM & administrasi TKDN.',
    keterangan:
      'Penyediaan PC All In One dan Interactive Flat Panel (IFP) opsi TKDN maupun OEM/White Label, termasuk pendampingan persiapan dokumen administrasi terkait proses TKDN bersama otoritas berwenang.',
  },
  {
    id: 'distributor',
    judul: 'Distributor & Perdagangan',
    ringkas: 'SMS hybrid (tim sales offline + sistem online) & paid ads.',
    keterangan:
      'Solusi Sales Management System (SMS) hybrid yang memadukan tim direct sales lapangan dengan sistem digital terintegrasi, pengelolaan media sosial, dan kampanye iklan berbayar.',
  },
  {
    id: 'umkm-startup',
    judul: 'UMKM & Startup',
    ringkas: 'DMS web kustom, HRIS SDM & layanan Cetakan custom.',
    keterangan:
      'Digitalisasi operasional melalui DMS (Digital Management System) yang bisa disesuaikan kebutuhan (CRM, HRIS, Finance, dll.), produk HRIS terpisah, serta cetakan custom untuk kemasan dan promosi.',
  },
  {
    id: 'korporasi-pemerintah',
    judul: 'Korporasi & Sektor Institusi',
    ringkas: 'IT Produk, Printing & Toner (baru/bekas) & sistem terpadu.',
    keterangan:
      'Dukungan pengadaan PC All In One, Interactive Flat Panel (IFP), mesin printing baru maupun bekas beserta toner, serta sistem DMS dan HRIS sesuai tata kelola organisasi.',
  },
];

export function SectionKepercayaan({ situs }: SectionKepercayaanProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <section
      aria-labelledby="kepercayaan-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-7 sm:py-16"
    >
      <Container>
        <div className="flex flex-col justify-between gap-3 sm:gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-1.5 sm:space-y-2.5">
            <p className="text-[11px] font-semibold tracking-wider text-[var(--warna-aksen-emas)] sm:text-xs">
              Rekam Jejak Sejak {situs.tahunBerdiri}
            </p>
            <h2
              id="kepercayaan-judul"
              className="text-[clamp(1.2rem,2.6vw,2.125rem)] font-semibold leading-[1.24] text-[var(--warna-teks-utama)] sm:text-[clamp(1.5rem,2.6vw,2.125rem)]"
            >
              Dibangun di Jakarta Melalui Kemitraan Lintas Industri
            </h2>
            <ExpandableText
              textClassName="text-xs leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-base"
              summary="Berdiri sejak 2021, Geo Mitra Sales (PT Galaksi Mitra Gemilang) bermitra lintas industri di lingkup nasional maupun internasional."
              text="Sejak didirikan pada tahun 2021 di Jakarta, PT Galaksi Mitra Gemilang (GMG) mengembangkan brand Geo Mitra Sales dan tumbuh bersama jaringan mitra dari pabrikan hingga distributor untuk mendukung sektor swasta, UMKM/startup, hingga pengadaan institusi."
              expandLabel="Lihat selengkapnya"
              collapseLabel="Ringkas"
            />
          </div>

          <Link
            to="/tentang"
            className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] whitespace-nowrap shrink-0 hover:underline"
          >
            Tentang Kami
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-[var(--warna-border)] pt-4 sm:mt-8 sm:grid-cols-2 sm:gap-4 sm:pt-7 lg:grid-cols-4">
          {SEGMEN_KEMITRAAN.map((segmen) => {
            const isOpen = expandedId === segmen.id;
            return (
              <div
                key={segmen.id}
                className="flex flex-col justify-between rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 transition-colors hover:border-[var(--warna-border-kuat)] sm:p-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                    {segmen.judul}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {segmen.ringkas}
                  </p>
                  {isOpen && (
                    <p className="gmg-panel-reveal mt-2.5 border-t border-[var(--warna-border)] pt-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {segmen.keterangan}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setExpandedId((prev) =>
                      prev === segmen.id ? null : segmen.id,
                    )
                  }
                  className="mt-3 inline-flex min-h-8 items-center gap-1 self-start text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                >
                  <span>{isOpen ? 'Tutup rincian' : 'Lihat selengkapnya'}</span>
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
      </Container>
    </section>
  );
}
