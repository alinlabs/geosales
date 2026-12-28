import type { Route } from './+types/sitemap.route';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildSitemapEntries, renderSitemapXml } from '@/lib/seo/sitemap';
import { getRepository } from '@/services/repository';

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const fwdHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const fwdProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  const effectiveUrl = fwdHost ? `${fwdProto}://${fwdHost}` : request.url;
  const siteUrl = getPublicSiteUrl(effectiveUrl);

  const [layanan, portofolio, berita] = await Promise.all([
    repo.listLayananPublik(),
    repo.listPortofolioPublik(),
    repo.listBeritaPublik(),
  ]);

  const xml = renderSitemapXml(
    buildSitemapEntries({
      siteUrl,
      layanan,
      portofolio,
      berita,
    }),
  );

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
