export const DEFAULT_SITE_NAME = 'Geo Mitra Sales';
export const DEFAULT_OG_IMAGE_PATH = '/gambar/logo/official-red.webp';
export const DEFAULT_OG_IMAGE_ALT = 'Logo resmi Geo Mitra Sales oleh PT Galaksi Mitra Gemilang (GMG)';

export function buildDefaultOgImageUrl(siteUrl?: string | null): string | undefined {
  const cleanSiteUrl = siteUrl?.trim().replace(/\/+$/, '');
  if (!cleanSiteUrl) {
    return undefined;
  }
  return `${cleanSiteUrl}${DEFAULT_OG_IMAGE_PATH}`;
}

export interface PageMetaInput {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogUrl?: string;
  siteUrl?: string;
  noindex?: boolean;
  ogType?: 'website' | 'article';
  ogImageUrl?: string | null;
  ogImageAlt?: string | null;
  siteName?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown> | null | undefined>;
}

export function buildPageMeta({
  title,
  description,
  canonicalUrl,
  ogUrl,
  siteUrl,
  noindex = false,
  ogType = 'website',
  ogImageUrl,
  ogImageAlt,
  siteName = DEFAULT_SITE_NAME,
  jsonLd,
}: PageMetaInput) {
  const fallbackImage = ogImageUrl === undefined ? buildDefaultOgImageUrl(siteUrl) : undefined;
  const cleanImageUrl = (ogImageUrl?.trim() || fallbackImage)?.trim();
  const cleanImageAlt = (ogImageAlt?.trim() || (cleanImageUrl ? DEFAULT_OG_IMAGE_ALT : '')) || undefined;
  const resolvedOgUrl = ogUrl?.trim() || canonicalUrl?.trim();

  const tags: Array<Record<string, unknown>> = [
    { title },
    { name: 'description', content: description },
    { property: 'og:type', content: ogType },
    { property: 'og:locale', content: 'id_ID' },
    { property: 'og:site_name', content: siteName },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    {
      name: 'twitter:card',
      content: cleanImageUrl ? 'summary_large_image' : 'summary',
    },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
  ];

  if (cleanImageUrl) {
    tags.push({ property: 'og:image', content: cleanImageUrl });
    tags.push({ name: 'twitter:image', content: cleanImageUrl });
    if (cleanImageAlt) {
      tags.push({ property: 'og:image:alt', content: cleanImageAlt });
    }
  }

  if (resolvedOgUrl) {
    tags.push({ property: 'og:url', content: resolvedOgUrl });
  }

  if (canonicalUrl) {
    tags.push({ tagName: 'link', rel: 'canonical', href: canonicalUrl });
  }

  if (noindex) {
    tags.push({ name: 'robots', content: 'noindex, nofollow' });
  }

  if (jsonLd) {
    const schemas = (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(
      (item): item is Record<string, unknown> => Boolean(item),
    );
    for (const schema of schemas) {
      tags.push({ 'script:ld+json': schema });
    }
  }

  return tags;
}
