import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequestHandler } from '@react-router/express';
import express from 'express';
import { RouterContextProvider } from 'react-router';
import type { ServerBuild } from 'react-router';
import {
  evaluateAdminHostRequest,
  resolveSingleFetchHostMismatchRedirect,
} from './src/lib/keamanan/admin-host.ts';
import { shouldBlockForMaintenance } from './src/lib/developer/traffic-metrics.ts';
import {
  getTrafficControls,
  recordTrafficEvent,
} from './src/services/traffic-monitor.ts';

const app = express();
const isProd =
  process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((req, res, next) => {
  const startedAtMs = Date.now();
  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost =
    typeof forwardedHost === 'string' && forwardedHost.trim()
      ? (forwardedHost.split(',')[0]?.trim() ?? '')
      : req.headers.host ?? '';
  const hostnameOnly = (rawHost.split(':')[0] ?? '').trim().toLowerCase();
  const isLocalhost =
    !hostnameOnly ||
    hostnameOnly === 'localhost' ||
    hostnameOnly === '127.0.0.1' ||
    hostnameOnly === '0.0.0.0' ||
    hostnameOnly === '::1' ||
    hostnameOnly.endsWith('.localhost');
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = (
    typeof forwardedProto === 'string' && forwardedProto.trim()
      ? (forwardedProto.split(',')[0]?.trim() ?? req.protocol)
      : req.protocol
  ).toLowerCase();

  const cfVisitor = String(req.headers['cf-visitor'] ?? '').toLowerCase();
  const isHttpsVisitor = proto === 'https' || cfVisitor.includes('"https"');

  if (
    isProd &&
    !process.env.VERCEL &&
    !isLocalhost &&
    !isHttpsVisitor &&
    rawHost
  ) {
    res.redirect(301, `https://${rawHost}${req.originalUrl || req.url}`);
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (isProd && !isLocalhost && (isHttpsVisitor || Boolean(process.env.VERCEL))) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains',
    );
    res.setHeader('Content-Security-Policy', 'upgrade-insecure-requests');
  }

  const queryIdx = req.url.indexOf('?');
  const search = queryIdx >= 0 ? req.url.slice(queryIdx) : '';
  let originalPath = req.path;

  // Answer Chrome DevTools automatic workspace probe cleanly without 404 telemetry
  if (originalPath === '/.well-known/appspecific/com.chrome.devtools.json') {
    res.status(204).end();
    return;
  }

  // Normalize redundant trailing slashes internally on GET/HEAD non-API routes
  if (
    (req.method === 'GET' || req.method === 'HEAD') &&
    originalPath.length > 1 &&
    originalPath.endsWith('/') &&
    !originalPath.startsWith('/api/') &&
    !originalPath.startsWith('/assets/') &&
    !originalPath.startsWith('/@')
  ) {
    const trimmedPath = originalPath.replace(/\/+$/, '') || '/';
    originalPath = trimmedPath;
    req.url = `${trimmedPath}${search}`;
    req.originalUrl = req.url;
  }

  const hostEval = evaluateAdminHostRequest({
    hostname: rawHost,
    pathname: originalPath,
    search,
    method: req.method,
  });

  res.on('finish', () => {
    const clientIp =
      typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : req.ip;
    recordTrafficEvent({
      method: req.method,
      pathname: originalPath,
      hostRole: hostEval.hostRole,
      hostname: rawHost,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAtMs,
      clientIp,
    });
  });

  const trafficControls = getTrafficControls();
  if (
    shouldBlockForMaintenance({
      hostRole: hostEval.hostRole,
      pathname: originalPath,
      controls: trafficControls,
    })
  ) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Retry-After', '300');
    res
      .status(503)
      .type('text/html; charset=utf-8')
      .send(
        `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pemeliharaan Layanan — Geo Mitra Sales</title></head><body style="font-family:Inter,system-ui,sans-serif;background:#ffffff;color:#111827;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;margin:0"><main style="max-width:460px;text-align:center;border:1px solid #e5e7eb;border-radius:12px;padding:32px"><h1 style="font-size:20px;margin:0 0 12px;color:#dc0003">Pemeliharaan Layanan</h1><p style="font-size:14px;line-height:1.6;color:#4b5563;margin:0">${trafficControls.maintenanceMessage.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] ?? c))}</p></main></body></html>`,
      );
    return;
  }

  if (hostEval.blockReasonStatus === 404) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store, private');
    req.headers['x-gmg-blocked-path'] = `${originalPath}${search}`;
    req.headers['x-gmg-blocked-host'] = rawHost;
    req.url = `/__not_found${search}`;
    req.originalUrl = req.url;
    next();
    return;
  }

  if (hostEval.redirectUrl) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store, private');
    res.redirect(302, hostEval.redirectUrl);
    return;
  }

  const isPwaAsset =
    originalPath === '/manifest.webmanifest' ||
    originalPath === '/admin/manifest.webmanifest' ||
    originalPath === '/sales/manifest.webmanifest' ||
    originalPath === '/developer/manifest.webmanifest' ||
    originalPath === '/sw.js' ||
    originalPath === '/admin/sw.js' ||
    originalPath === '/sales/sw.js' ||
    originalPath === '/developer/sw.js' ||
    originalPath === '/offline.html' ||
    originalPath === '/apple-touch-icon.png' ||
    originalPath === '/apple-touch-icon-precomposed.png' ||
    originalPath.startsWith('/icons/');

  // Redirect legacy /management page URLs to /admin (API /api/admin/* remains unchanged)
  if (
    !isPwaAsset &&
    (originalPath === '/management' || originalPath.startsWith('/management/')) &&
    (req.method === 'GET' || req.method === 'HEAD')
  ) {
    const suffix = originalPath.slice('/management'.length);
    const targetPath = hostEval.isAdminHost
      ? `${suffix || '/'}${search}`
      : `/admin${suffix}${search}`;
    res.redirect(302, targetPath);
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    const mismatchReloadTarget = resolveSingleFetchHostMismatchRedirect({
      hostRole: hostEval.hostRole,
      pathname: originalPath,
      search,
      rewrittenUrl: hostEval.rewrittenUrl,
    });
    if (mismatchReloadTarget) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Remix-Response', 'yes');
      res.setHeader('X-Remix-Redirect', mismatchReloadTarget);
      res.setHeader('X-Remix-Status', '302');
      res.setHeader('X-Remix-Reload-Document', 'true');
      res.status(204).end();
      return;
    }
  }

  if (hostEval.rewrittenUrl) {
    req.url = hostEval.rewrittenUrl;
    req.originalUrl = hostEval.rewrittenUrl;
  }

  if (req.path.endsWith('.webmanifest')) {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
  } else if (req.path === '/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  } else if (req.path === '/admin/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/admin');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  } else if (req.path === '/sales/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/sales');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  } else if (req.path === '/developer/sw.js') {
    res.setHeader('Service-Worker-Allowed', '/developer');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  }

  next();
});

type ViteDevServerHandle = {
  middlewares: express.RequestHandler;
  ssrLoadModule: (id: string) => Promise<unknown>;
};

let viteDevServerPromise: Promise<ViteDevServerHandle> | null = null;
let prodBuildPromise: Promise<ServerBuild> | null = null;

function getViteDevServer(): Promise<ViteDevServerHandle> {
  if (!viteDevServerPromise) {
    const vitePkg = 'vite';
    viteDevServerPromise = import(/* @vite-ignore */ vitePkg).then(
      ({ createServer }) =>
        createServer({
          server: { middlewareMode: true },
          appType: 'custom',
        }) as Promise<ViteDevServerHandle>,
    );
  }
  return viteDevServerPromise;
}

function getModuleDir(): string {
  try {
    if (typeof import.meta?.url === 'string' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // Fallback aman bila dibundel sebagai CommonJS di lingkungan serverless
  }
  if (typeof __dirname === 'string' && __dirname) {
    return __dirname;
  }
  return process.cwd();
}

function resolveProdStaticDir(relPath: string): string {
  const moduleDir = getModuleDir();
  const candidates = [
    path.resolve(process.cwd(), relPath),
    path.resolve(moduleDir, relPath),
    path.resolve(moduleDir, '..', relPath),
    path.resolve(moduleDir, '..', '..', relPath),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0]!;
}

function getProdServerBuild(): Promise<ServerBuild> {
  if (!prodBuildPromise) {
    const entryPath = resolveProdStaticDir('build/server/index.js');
    if (!fs.existsSync(entryPath)) {
      return Promise.reject(
        new Error(
          `Server build bundle not found at ${entryPath} (cwd=${process.cwd()})`,
        ),
      );
    }
    const prodServerEntry = pathToFileURL(entryPath).href;
    prodBuildPromise = (
      import(/* @vite-ignore */ prodServerEntry) as Promise<ServerBuild>
    ).catch((err) => {
      prodBuildPromise = null;
      throw err;
    });
  }
  return prodBuildPromise;
}

if (!isProd && !process.env.VERCEL) {
  app.use((req, res, next) => {
    void getViteDevServer()
      .then((devServer) => devServer.middlewares(req, res, next))
      .catch(next);
  });
} else {
  const clientAssetsDir = resolveProdStaticDir('build/client/assets');
  const clientRootDir = resolveProdStaticDir('build/client');
  app.use(
    '/assets',
    express.static(clientAssetsDir, {
      immutable: true,
      maxAge: '1y',
      redirect: false,
      index: false,
    }),
  );
  app.use(
    express.static(clientRootDir, {
      maxAge: '1h',
      redirect: false,
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate, max-age=0',
          );
        }
      },
    }),
  );
}

app.use((req, res, next) => {
  const isDocLikeRequest =
    (req.method === 'GET' || req.method === 'HEAD') &&
    !req.path.startsWith('/assets/') &&
    !req.path.startsWith('/api/') &&
    !req.path.startsWith('/@') &&
    !req.path.startsWith('/node_modules/') &&
    (req.path.endsWith('.data') ||
      (req.headers.accept || '').includes('text/html') ||
      !/\.[a-z0-9]{2,6}$/i.test(req.path));
  if (isDocLikeRequest) {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, max-age=0',
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

app.all(
  '*',
  createRequestHandler({
    mode: isProd ? 'production' : 'development',
    build: async () => {
      if (!isProd && !process.env.VERCEL) {
        const devServer = await getViteDevServer();
        return (await devServer.ssrLoadModule(
          'virtual:react-router/server-build',
        )) as ServerBuild;
      }
      return getProdServerBuild();
    },
    getLoadContext() {
      return new RouterContextProvider();
    },
  }),
);

app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error('[server] Unhandled request error:', {
      method: req.method,
      url: req.originalUrl || req.url,
      error: err instanceof Error ? err.stack || err.message : String(err),
    });
    if (res.headersSent) {
      return;
    }
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, max-age=0',
    );
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const reqPath = req.path || req.url || '';
    if (reqPath.startsWith('/api/') || reqPath.endsWith('.data')) {
      res.status(500).json({
        ok: false,
        code: 'INTERNAL_SERVER_ERROR',
        message:
          'Terjadi gangguan sementara pada server. Silakan muat ulang atau coba beberapa saat lagi.',
      });
      return;
    }
    res
      .status(500)
      .type('text/html; charset=utf-8')
      .send(
        '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gangguan Server (500) — Geo Mitra Sales</title></head><body style="font-family:Inter,system-ui,sans-serif;background:#ffffff;color:#111827;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;margin:0"><main style="max-width:460px;text-align:center;border:1px solid #e5e7eb;border-radius:12px;padding:32px"><h1 style="font-size:20px;margin:0 0 12px;color:#dc0003">Gangguan Sementara pada Server (500)</h1><p style="font-size:14px;line-height:1.6;color:#4b5563;margin:0 0 16px">Server sedang mengalami kendala saat memproses permintaan ini. Silakan muat ulang halaman beberapa saat lagi.</p><a href="/" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#dc0003;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600">Kembali ke Beranda</a></main></body></html>',
      );
  },
);

if (!process.env.VERCEL) {
  const server = app.listen(port, host, () => {
    console.log(`Geo Mitra Sales server running on http://${host}:${port}`);
  });

  // Pastikan keepAliveTimeout lebih panjang dari timeout keepalive reverse proxy (nginx 60s)
  // agar Node tidak memutus koneksi TCP saat proxy mengirim request navigasi (.data).
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

export default app;
