import type { Route } from './+types/robots.route';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildRobotsTxt } from '@/lib/seo/sitemap';

export async function loader({ request }: Route.LoaderArgs) {
  const fwdHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const fwdProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  const effectiveUrl = fwdHost ? `${fwdProto}://${fwdHost}` : request.url;
  const siteUrl = getPublicSiteUrl(effectiveUrl);
  const content = buildRobotsTxt(siteUrl);

  return new Response(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
