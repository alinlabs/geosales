import type { Berita, PengaturanSitus } from '@/types/domain';

export function buildOrganizationSchema(
  situs: PengaturanSitus,
  siteUrl: string,
): Record<string, unknown> {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: situs.namaResmi,
    alternateName: situs.namaSingkat,
    url: baseUrl,
    foundingDate: String(situs.tahunBerdiri),
    foundingLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Jakarta',
        addressCountry: 'ID',
      },
    },
    description: situs.ringkasanPerusahaan,
  };

  if (situs.namaPerusahaan) {
    schema.legalName = situs.namaPerusahaan;
  }

  if (situs.kontakPublikTersedia && situs.emailResmi) {
    schema.email = situs.emailResmi;
  }

  if (situs.kontakPublikTersedia && situs.teleponResmi) {
    schema.telephone = situs.teleponResmi;
  }

  if (situs.tautanSosial.length > 0) {
    schema.sameAs = situs.tautanSosial.map((item) => item.url);
  }

  return schema;
}

export function buildWebSiteSchema(
  situs: PengaturanSitus,
  siteUrl: string,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: `${situs.namaResmi} (${situs.namaSingkat})`,
    url: siteUrl.replace(/\/+$/, ''),
    inLanguage: 'id-ID',
  };
}

export interface BreadcrumbSchemaEntry {
  name: string;
  url?: string;
}

export function buildBreadcrumbSchema(
  items: BreadcrumbSchemaEntry[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => {
      const listItem: Record<string, unknown> = {
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
      };
      if (item.url) {
        listItem.item = item.url;
      }
      return listItem;
    }),
  };
}

export function buildServiceSchema(
  layanan: { nama: string; ringkasan: string; slug: string },
  situs: PengaturanSitus,
  siteUrl: string,
): Record<string, unknown> {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: layanan.nama,
    description: layanan.ringkasan,
    url: `${baseUrl}/layanan/${layanan.slug}`,
    areaServed: {
      '@type': 'Country',
      name: 'Indonesia',
    },
    provider: {
      '@type': 'Organization',
      name: situs.namaResmi,
      url: baseUrl,
    },
  };
}

export function buildArticleSchema(
  artikel: Berita,
  situs: PengaturanSitus,
  siteUrl: string,
  articlePath = `/berita/${artikel.slug}`,
): Record<string, unknown> {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const articleUrl = artikel.canonicalUrl ?? `${baseUrl}${articlePath}`;

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: artikel.judul,
    description: artikel.ringkasan,
    url: articleUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
    articleSection: artikel.kategori,
    inLanguage: 'id-ID',
    author: {
      '@type': 'Person',
      name: artikel.penulis,
    },
    publisher: {
      '@type': 'Organization',
      name: situs.namaResmi,
      url: baseUrl,
    },
  };

  if (artikel.editor) {
    schema.editor = {
      '@type': 'Person',
      name: artikel.editor,
    };
  }

  if (artikel.tanggalPublikasi) {
    schema.datePublished = artikel.tanggalPublikasi;
  }

  if (artikel.tanggalPembaruan || artikel.tanggalPublikasi) {
    schema.dateModified =
      artikel.tanggalPembaruan ?? artikel.tanggalPublikasi ?? undefined;
  }

  if (artikel.tags.length > 0) {
    schema.keywords = artikel.tags.join(', ');
  }

  if (artikel.gambarUtamaUrl) {
    schema.image = artikel.gambarUtamaUrl.startsWith('/')
      ? `${baseUrl}${artikel.gambarUtamaUrl}`
      : artikel.gambarUtamaUrl;
  }

  return schema;
}
