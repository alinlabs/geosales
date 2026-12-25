import { filterBeritaPublik, filterPortofolioPublik } from '@/services/repository';
import type { Berita, Layanan, Portofolio } from '@/types/domain';

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function normalizeBaseUrl(siteUrl: string): string {
  return siteUrl.replace(/\/+$/, '');
}

export function buildSitemapEntries(params: {
  siteUrl: string;
  layanan: Layanan[];
  portofolio: Portofolio[];
  berita: Berita[];
}): SitemapUrlEntry[] {
  const baseUrl = normalizeBaseUrl(params.siteUrl);

  const entries: SitemapUrlEntry[] = [
    {
      loc: `${baseUrl}/`,
      changefreq: 'weekly',
      priority: '1.0',
    },
    {
      loc: `${baseUrl}/layanan`,
      changefreq: 'weekly',
      priority: '0.9',
    },
    {
      loc: `${baseUrl}/katalog-solusi`,
      changefreq: 'weekly',
      priority: '0.9',
    },
  ];

  const publishedLayanan = params.layanan
    .filter((item) => item.status === 'published')
    .sort((a, b) => a.urutan - b.urutan);

  for (const item of publishedLayanan) {
    entries.push({
      loc: `${baseUrl}/layanan/${item.slug}`,
      changefreq: 'monthly',
      priority: '0.8',
    });
  }

  entries.push(
    {
      loc: `${baseUrl}/tentang`,
      changefreq: 'monthly',
      priority: '0.7',
    },
    {
      loc: `${baseUrl}/berita`,
      changefreq: 'daily',
      priority: '0.8',
    },
    {
      loc: `${baseUrl}/hubungi-kami`,
      changefreq: 'monthly',
      priority: '0.8',
    },
  );

  const publishedPortofolio = filterPortofolioPublik(params.portofolio);
  for (const item of publishedPortofolio) {
    entries.push({
      loc: `${baseUrl}/portofolio/${item.slug}`,
      changefreq: 'monthly',
      priority: '0.7',
    });
  }

  const publishedBerita = filterBeritaPublik(params.berita);
  for (const artikel of publishedBerita) {
    const loc = artikel.canonicalUrl ?? `${baseUrl}/berita/${artikel.slug}`;
    const lastmodRaw = artikel.tanggalPembaruan ?? artikel.tanggalPublikasi ?? undefined;
    entries.push({
      loc,
      lastmod: lastmodRaw,
      changefreq: 'monthly',
      priority: '0.7',
    });
  }

  return entries;
}

export function renderSitemapXml(entries: SitemapUrlEntry[]): string {
  const urlNodes = entries
    .map((entry) => {
      const lastmodTag = entry.lastmod
        ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`
        : '';
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
}

export function buildRobotsTxt(siteUrl: string): string {
  const baseUrl = normalizeBaseUrl(siteUrl);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /sales',
    'Disallow: /login',
    'Disallow: /_dev',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
}
