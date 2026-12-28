import { Link } from 'react-router';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { splitDualToneTitle } from '@/components/ui/section-heading';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Container } from '@/components/ui/container';
import { formatTanggalIndonesia, hitungMenitBaca } from '@/lib/utilitas/tanggal';
import { buildConsultationPath } from '@/lib/validasi/layanan-query';
import { sanitizeDocumentUrl } from '@/lib/validasi/safe-url';
import type { Berita, Layanan, TaksonomiBerita } from '@/types/domain';

export interface BeritaDetailViewProps {
  basePath: string;
  artikel: Berita;
  relatedArtikel: Berita[];
  layananTerkait: Layanan | null;
  taksonomi: TaksonomiBerita;
  isDevPreview?: boolean;
}

interface ContentBlock {
  type: 'heading' | 'paragraph';
  text: string;
}

function parseArticleBody(isi: string): ContentBlock[] {
  return isi
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      if (chunk.startsWith('## ')) {
        return {
          type: 'heading' as const,
          text: chunk.slice(3).trim(),
        };
      }
      return {
        type: 'paragraph' as const,
        text: chunk,
      };
    });
}

export function BeritaDetailView({
  basePath,
  artikel,
  relatedArtikel,
  layananTerkait,
  taksonomi,
  isDevPreview = false,
}: BeritaDetailViewProps) {
  const tagMap = new Map(taksonomi.tags.map((item) => [item.slug, item.nama]));
  const blocks = parseArticleBody(artikel.isi);
  const tglKejadian = formatTanggalIndonesia(artikel.tanggalKejadian);
  const tglPublikasi = formatTanggalIndonesia(artikel.tanggalPublikasi);
  const tglPembaruan = formatTanggalIndonesia(artikel.tanggalPembaruan);
  const menitBaca = hitungMenitBaca(artikel.isi);
  const cleanImageUrl = sanitizeDocumentUrl(artikel.gambarUtamaUrl);

  return (
    <article className="bg-[var(--warna-latar)] py-14 sm:py-18">
      <Container>
        {isDevPreview && (
          <div
            role="note"
            className="mb-8 rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)] p-4 text-xs leading-relaxed text-[var(--warna-teks-utama)]"
          >
            <p className="font-semibold">
              Mode Pratinjau Seed Internal (`noindex, nofollow`)
            </p>
            <p className="mt-1 text-[var(--warna-teks-sekunder)]">
              Artikel ini adalah contoh uji CMS &amp; SEO teknis (termasuk
              perbedaan tanggal kejadian vs terbit, referensi sumber, dan
              redirect slug lama). Tidak tayang pada URL publik produksi.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <header className="border-b border-[var(--warna-border)] pb-8">
              {(() => {
                const [titleLine1, titleLine2] = splitDualToneTitle(artikel.judul);
                return (
                  <>
                    <p className="text-xs font-semibold tracking-wider text-[var(--warna-teks-utama)]">
                      <Link
                        to={`${basePath}?kategori=${encodeURIComponent(artikel.kategoriSlug)}`}
                        className="hover:underline"
                      >
                        {artikel.kategori}
                      </Link>
                    </p>
                    <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.65rem)] font-bold leading-[1.14] tracking-[-0.02em]">
                      <span className="block text-[var(--warna-aksen-emas)]">
                        {titleLine1}
                      </span>
                      {titleLine2 && (
                        <span className="block text-[var(--warna-teks-utama)]">
                          {titleLine2}
                        </span>
                      )}
                    </h1>
                  </>
                );
              })()}
              <p className="mt-4 text-base leading-relaxed text-[var(--warna-teks-sekunder)]">
                {artikel.ringkasan}
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[var(--warna-teks-muted)]">Penulis</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                    {artikel.penulis}
                  </dd>
                </div>
                {artikel.editor && (
                  <div>
                    <dt className="text-[var(--warna-teks-muted)]">
                      Peninjau / Editor
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                      {artikel.editor}
                    </dd>
                  </div>
                )}
                {tglPublikasi && (
                  <div>
                    <dt className="text-[var(--warna-teks-muted)]">
                      Tanggal Diterbitkan
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                      <time dateTime={artikel.tanggalPublikasi ?? undefined}>
                        {tglPublikasi}
                      </time>
                    </dd>
                  </div>
                )}
                {tglKejadian && (
                  <div>
                    <dt className="text-[var(--warna-teks-muted)]">
                      Tanggal Kejadian / Peristiwa
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                      <time dateTime={artikel.tanggalKejadian ?? undefined}>
                        {tglKejadian}
                      </time>
                    </dd>
                  </div>
                )}
                {tglPembaruan && (
                  <div>
                    <dt className="text-[var(--warna-teks-muted)]">
                      Pembaruan Terakhir
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                      <time dateTime={artikel.tanggalPembaruan ?? undefined}>
                        {tglPembaruan}
                      </time>
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-[var(--warna-teks-muted)]">
                    Estimasi Durasi Baca
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                    {menitBaca} menit
                  </dd>
                </div>
              </dl>
            </header>

            {cleanImageUrl && (
              <figure className="mt-8 overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
                <img
                  src={cleanImageUrl}
                  alt={artikel.gambarAlt ?? artikel.judul}
                  className="aspect-[16/9] w-full object-cover"
                />
                {artikel.gambarAlt && (
                  <figcaption className="border-t border-[var(--warna-border)] px-4 py-2.5 text-xs text-[var(--warna-teks-muted)]">
                    {artikel.gambarAlt}
                  </figcaption>
                )}
              </figure>
            )}

            <div className="mt-8 space-y-5 text-[15px] leading-[1.75] text-[var(--warna-teks-sekunder)]">
              {blocks.map((block, idx) =>
                block.type === 'heading' ? (
                  <h2
                    key={`h-${idx}`}
                    className="pt-3 text-xl font-semibold leading-snug text-[var(--warna-teks-utama)]"
                  >
                    {block.text}
                  </h2>
                ) : (
                  <p key={`p-${idx}`}>{block.text}</p>
                ),
              )}
            </div>

            {artikel.tags.length > 0 && (
              <div className="mt-10 border-t border-[var(--warna-border)] pt-6">
                <p className="text-xs font-semibold tracking-wider text-[var(--warna-teks-muted)]">
                  Topik Terkait
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {artikel.tags.map((slug) => (
                    <Link
                      key={slug}
                      to={`${basePath}?tag=${encodeURIComponent(slug)}`}
                      className="inline-flex items-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 py-1 text-xs text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-teks-utama)]"
                    >
                      #{tagMap.get(slug) ?? slug}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {artikel.referensiSumber.length > 0 && (
              <section
                aria-labelledby="sumber-referensi-judul"
                className="mt-8 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5"
              >
                <h2
                  id="sumber-referensi-judul"
                  className="text-sm font-semibold text-[var(--warna-teks-utama)]"
                >
                  Sumber Referensi Primer &amp; Dokumen Terkait
                </h2>
                <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                  {artikel.referensiSumber.map((ref) => {
                    const safeHref = sanitizeDocumentUrl(ref.url);
                    const refDate = formatTanggalIndonesia(ref.tanggalPublikasi);
                    return (
                      <li key={`${ref.url}-${ref.judul}`}>
                        <p className="font-medium text-[var(--warna-teks-utama)]">
                          {ref.judul}
                        </p>
                        <p className="text-[var(--warna-teks-muted)]">
                          {ref.penerbit}
                          {refDate ? ` · ${refDate}` : ''}
                        </p>
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 font-medium text-[var(--warna-aksen-emas)] hover:underline"
                          >
                            Buka rujukan resmi
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <aside className="space-y-6 lg:col-span-4">
            {layananTerkait && (
              <Card>
                <CardHeader>
                  <p className="text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                    Layanan GMG Terkait
                  </p>
                  <CardTitle className="mt-1">{layananTerkait.nama}</CardTitle>
                  <CardDescription>{layananTerkait.ringkasan}</CardDescription>
                </CardHeader>
                <CardFooter className="flex flex-col items-stretch gap-2.5 border-t border-[var(--warna-border)] pt-4">
                  <Link
                    to={`/layanan/${layananTerkait.slug}`}
                    className={buttonVariants({ variant: 'primary', size: 'sm' })}
                  >
                    Pelajari {layananTerkait.nama}
                  </Link>
                  <Link
                    to={buildConsultationPath(layananTerkait.slug)}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Konsultasi Kebutuhan
                  </Link>
                </CardFooter>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Diskusikan Kebutuhan Organisasi</CardTitle>
                <CardDescription>
                  Tim GMG siap meninjau kebutuhan pengadaan, layanan penjualan,
                  pengembangan sistem web, maupun koordinasi OEM/TKDN secara
                  terstruktur.
                </CardDescription>
              </CardHeader>
              <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                <Link
                  to="/hubungi-kami"
                  className={buttonVariants({
                    variant: layananTerkait ? 'outline' : 'primary',
                    size: 'sm',
                    className: 'w-full',
                  })}
                >
                  Hubungi Tim GMG
                </Link>
              </CardFooter>
            </Card>
          </aside>
        </div>

        {relatedArtikel.length > 0 && (
          <section
            aria-labelledby="artikel-terkait-judul"
            className="mt-14 border-t border-[var(--warna-border)] pt-10"
          >
            <h2
              id="artikel-terkait-judul"
              className="text-xl font-semibold text-[var(--warna-teks-utama)]"
            >
              Bacaan Terkait Lainnya
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {relatedArtikel.map((rel) => (
                <Card key={rel.id} className="flex flex-col justify-between">
                  <CardHeader>
                    <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                      {rel.kategori}
                    </p>
                    <CardTitle className="mt-1 text-base">
                      <Link
                        to={`${basePath}/${rel.slug}`}
                        className="hover:underline"
                      >
                        {rel.judul}
                      </Link>
                    </CardTitle>
                    <CardDescription>{rel.ringkasan}</CardDescription>
                  </CardHeader>
                  <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                    <Link
                      to={`${basePath}/${rel.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                    >
                      Selengkapnya
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </section>
        )}
      </Container>
    </article>
  );
}
