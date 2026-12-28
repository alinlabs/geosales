import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AppVersionPayload {
  ok: true;
  buildId: string;
  startedAtIso: string;
}

const globalVersionState = globalThis as unknown as {
  __gmgServerBootId?: string;
  __gmgServerStartedAtIso?: string;
};

function computeStaticBuildSignature(): string | null {
  try {
    const buildClientDir = path.resolve(process.cwd(), 'build/client/assets');
    if (!fs.existsSync(buildClientDir)) return null;
    const files = fs
      .readdirSync(buildClientDir)
      .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
      .sort();
    if (files.length === 0) return null;
    return crypto
      .createHash('sha1')
      .update(files.join('|'))
      .digest('hex')
      .slice(0, 12);
  } catch {
    return null;
  }
}

export function getServerAppVersion(): AppVersionPayload {
  if (!globalVersionState.__gmgServerStartedAtIso) {
    globalVersionState.__gmgServerStartedAtIso = new Date().toISOString();
  }
  if (!globalVersionState.__gmgServerBootId) {
    const envVersion =
      process.env.APP_BUILD_ID?.trim() ||
      process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
      process.env.VERCEL_DEPLOYMENT_ID?.trim() ||
      process.env.CF_PAGES_COMMIT_SHA?.trim() ||
      process.env.K_REVISION?.trim() ||
      '';
    const assetSig = computeStaticBuildSignature();
    globalVersionState.__gmgServerBootId =
      envVersion.slice(0, 16) ||
      assetSig ||
      'dev-stable';
  }

  return {
    ok: true,
    buildId: globalVersionState.__gmgServerBootId,
    startedAtIso: globalVersionState.__gmgServerStartedAtIso,
  };
}

export async function loader({ request }: { request: Request }) {
  const version = getServerAppVersion();
  const etag = `"${version.buildId}"`;
  const ifNoneMatch = request.headers.get('If-None-Match');

  if (ifNoneMatch && ifNoneMatch.trim() === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    });
  }

  return new Response(JSON.stringify(version), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
      ETag: etag,
      'X-GMG-Build-Id': version.buildId,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
