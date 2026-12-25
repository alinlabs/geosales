import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cookie,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Modal,
  useToast,
} from '@/components';
import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import {
  categorizeLocalStorageKey,
  formatBytes,
  measureStorageEntries,
  parseDocumentCookies,
  type StorageKeyEntry,
} from '@/lib/utilitas/portal-preferences';
import { cn } from '@/lib/utilitas/cn';

export interface LiveInfraState {
  loading: boolean;
  checkedAtIso: string | null;
  workerLinked: boolean | null;
  workerHealthOk: boolean;
  d1Connected: boolean;
  d1Error: string | null;
  d1Modules: Record<string, { versi?: number; total_baris?: number }>;
  imagekitReady: boolean;
  gdriveOk: boolean;
  gdriveMessage: string | null;
  gdriveFolderName: string | null;
  gdriveFolderId: string | null;
  gdriveFolderUrl: string | null;
}

export interface SiteIdentitySummary {
  namaResmi: string;
  domainUtama: string;
  tahunBerdiri: number | string;
  kotaBerdiri: string;
  kontakPublikTersedia: boolean;
}

export interface TabPenyimpananProps {
  infra: LiveInfraState;
  checkingUi: boolean;
  situs: SiteIdentitySummary;
  onRefreshInfra: () => Promise<void>;
}

interface BrowserStorageSnapshot {
  quotaBytes: number | null;
  usageBytes: number | null;
  localStorageBytes: number;
  localStorageKeys: StorageKeyEntry[];
  sessionStorageBytes: number;
  sessionStorageCount: number;
  indexedDbNames: string[];
  cookies: Array<{ name: string; bytes: number }>;
}

function readBrowserStorageSnapshotSync(): Omit<
  BrowserStorageSnapshot,
  'quotaBytes' | 'usageBytes' | 'indexedDbNames'
> {
  if (typeof window === 'undefined') {
    return {
      localStorageBytes: 0,
      localStorageKeys: [],
      sessionStorageBytes: 0,
      sessionStorageCount: 0,
      cookies: [],
    };
  }

  const lsEntries: Array<{ key: string; value: string }> = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k !== null) {
        lsEntries.push({ key: k, value: window.localStorage.getItem(k) ?? '' });
      }
    }
  } catch {
    // Abaikan jika localStorage diblokir
  }

  const ssEntries: Array<{ key: string; value: string }> = [];
  try {
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k !== null) {
        ssEntries.push({ key: k, value: window.sessionStorage.getItem(k) ?? '' });
      }
    }
  } catch {
    // Abaikan jika sessionStorage diblokir
  }

  const lsMeasured = measureStorageEntries(lsEntries);
  const ssMeasured = measureStorageEntries(ssEntries);
  const cookies = parseDocumentCookies(document.cookie || '');

  return {
    localStorageBytes: lsMeasured.totalBytes,
    localStorageKeys: lsMeasured.items,
    sessionStorageBytes: ssMeasured.totalBytes,
    sessionStorageCount: ssEntries.length,
    cookies,
  };
}

export function TabPenyimpanan({
  infra,
  checkingUi,
  situs,
  onRefreshInfra,
}: TabPenyimpananProps) {
  const { pushToast } = useToast();
  const [snapshot, setSnapshot] = useState<BrowserStorageSnapshot>({
    quotaBytes: null,
    usageBytes: null,
    localStorageBytes: 0,
    localStorageKeys: [],
    sessionStorageBytes: 0,
    sessionStorageCount: 0,
    indexedDbNames: [],
    cookies: [],
  });
  const [confirmClearModal, setConfirmClearModal] = useState<null | 'cache' | 'prefs'>(null);

  const refreshBrowserStorage = useCallback(async () => {
    const base = readBrowserStorageSnapshotSync();
    let quotaBytes: number | null = null;
    let usageBytes: number | null = null;
    let indexedDbNames: string[] = [];

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        quotaBytes = typeof est.quota === 'number' ? est.quota : null;
        usageBytes = typeof est.usage === 'number' ? est.usage : null;
      } catch {
        // Browser membatasi estimasi kuota
      }
    }

    if (
      typeof window !== 'undefined' &&
      'indexedDB' in window &&
      typeof window.indexedDB.databases === 'function'
    ) {
      try {
        const dbs = await window.indexedDB.databases();
        indexedDbNames = dbs
          .map((d) => d.name)
          .filter((name): name is string => Boolean(name));
      } catch {
        indexedDbNames = [];
      }
    }

    setSnapshot({
      ...base,
      quotaBytes,
      usageBytes,
      indexedDbNames,
    });
  }, []);

  useEffect(() => {
    void refreshBrowserStorage();
  }, [refreshBrowserStorage]);

  const moduleEntries = Object.entries(infra.d1Modules).sort(
    (a, b) => (Number(b[1]?.total_baris ?? 0) || 0) - (Number(a[1]?.total_baris ?? 0) || 0),
  );
  const d1TotalRows = moduleEntries.reduce(
    (sum, [, item]) => sum + (Number(item?.total_baris ?? 0) || 0),
    0,
  );

  function handleClearDataCache() {
    d1RealtimeCache.clearAll();
    let removed = 0;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && categorizeLocalStorageKey(k) === 'cache_data') {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) {
        window.localStorage.removeItem(k);
        removed += 1;
      }
    } catch {
      // Abaikan
    }
    setConfirmClearModal(null);
    void refreshBrowserStorage();
    pushToast({
      status: 'sukses',
      title: 'Cache Data Dibersihkan',
      description: `${removed} entri cache lokal dihapus tanpa memutus sesi login Anda.`,
    });
  }

  function handleResetPreferences() {
    let removed = 0;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && categorizeLocalStorageKey(k) === 'preferensi') {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) {
        window.localStorage.removeItem(k);
        removed += 1;
      }
    } catch {
      // Abaikan
    }
    setConfirmClearModal(null);
    void refreshBrowserStorage();
    pushToast({
      status: 'info',
      title: 'Preferensi Lokal Direset',
      description: `${removed} kunci preferensi dibersihkan. Muat ulang halaman bila diperlukan.`,
    });
  }

  function handleExportDiagnostics() {
    const payload = {
      exportedAtIso: new Date().toISOString(),
      domain: situs.domainUtama,
      infra: {
        checkedAtIso: infra.checkedAtIso,
        workerLinked: infra.workerLinked,
        workerHealthOk: infra.workerHealthOk,
        d1Connected: infra.d1Connected,
        d1Modules: infra.d1Modules,
        d1TotalRows,
        imagekitReady: infra.imagekitReady,
        gdriveOk: infra.gdriveOk,
        gdriveFolderName: infra.gdriveFolderName,
      },
      browserStorage: {
        quotaBytes: snapshot.quotaBytes,
        usageBytes: snapshot.usageBytes,
        localStorageBytes: snapshot.localStorageBytes,
        localStorageKeyCount: snapshot.localStorageKeys.length,
        sessionStorageBytes: snapshot.sessionStorageBytes,
        indexedDbNames: snapshot.indexedDbNames,
        cookieNames: snapshot.cookies.map((c) => c.name),
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diagnostik-penyimpanan-gmg-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      status: 'sukses',
      title: 'Diagnostik Diekspor',
      description: 'Berkas JSON diagnostik penyimpanan berhasil diunduh.',
      fileName: a.download,
    });
  }

  const totalCookieBytes = snapshot.cookies.reduce((sum, c) => sum + c.bytes, 0);

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
      {/* Status Layanan Cloud: D1, G-Drive, ImageKit */}
      <Card className="lg:col-span-7">
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Penyimpanan Cloud Terhubung</span>
            </CardTitle>
            <CardDescription>
              Diagnostik real-time Cloudflare D1 SQL, Google Drive Apps Script, dan ImageKit CDN.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 self-start"
            onClick={async () => {
              await onRefreshInfra();
              await refreshBrowserStorage();
            }}
            disabled={checkingUi || infra.loading}
            data-testid="btn-check-ui-update"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', (checkingUi || infra.loading) && 'animate-spin')}
              aria-hidden="true"
            />
            <span>{checkingUi || infra.loading ? 'Menguji...' : 'Uji & Sinkronkan'}</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* D1 */}
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Cloudflare D1
                </span>
                {infra.d1Connected ? (
                  <Check className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[var(--warna-error)]" aria-hidden="true" />
                )}
              </div>
              <p className="mt-2 text-lg font-bold text-[var(--warna-teks-utama)] tabular-nums">
                {infra.loading ? '...' : `${d1TotalRows}`}
              </p>
              <p className="text-[11px] text-[var(--warna-teks-muted)]">
                {infra.loading
                  ? 'Menguji database...'
                  : infra.d1Connected
                    ? `Baris di ${moduleEntries.length} modul`
                    : 'Belum terhubung'}
              </p>
            </div>

            {/* Google Drive */}
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Google Drive
                </span>
                {infra.gdriveOk ? (
                  <Check className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[var(--warna-error)]" aria-hidden="true" />
                )}
              </div>
              <p className="mt-2 truncate text-sm font-bold text-[var(--warna-teks-utama)]">
                {infra.loading
                  ? 'Memeriksa...'
                  : infra.gdriveOk
                    ? infra.gdriveFolderName || 'Folder Aktif'
                    : 'Terputus'}
              </p>
              {infra.gdriveOk && infra.gdriveFolderUrl ? (
                <a
                  href={infra.gdriveFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span>Buka Folder Drive</span>
                </a>
              ) : (
                <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
                  Arsip PDF, Docs, Sheets &amp; File
                </p>
              )}
            </div>

            {/* ImageKit */}
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  ImageKit CDN
                </span>
                {infra.imagekitReady ? (
                  <Check className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                )}
              </div>
              <p className="mt-2 text-sm font-bold text-[var(--warna-teks-utama)]">
                {infra.loading
                  ? 'Memeriksa...'
                  : infra.imagekitReady
                    ? 'Siap Digunakan'
                    : 'Belum Aktif'}
              </p>
              <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
                Catatan, bukti keuangan &amp; aset web
              </p>
            </div>
          </div>

          {!infra.loading && (!infra.d1Connected || !infra.gdriveOk) && (
            <Alert variant="error">
              {infra.gdriveMessage || infra.d1Error || 'Sebagian layanan penyimpanan cloud belum merespons.'}
            </Alert>
          )}

          {/* Breakdown Modul D1 */}
          <div className="overflow-hidden rounded-lg border border-[var(--warna-border)]">
            <div className="flex items-center justify-between border-b border-[var(--warna-border)] bg-[var(--warna-latar)] px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[var(--warna-teks-utama)]">
                Rincian Tabel Cloudflare D1 SQL
              </span>
              <span className="text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
                {infra.checkedAtIso
                  ? `Diperiksa ${new Date(infra.checkedAtIso).toLocaleTimeString('id-ID')}`
                  : 'Menunggu pemeriksaan'}
              </span>
            </div>
            {moduleEntries.length === 0 ? (
              <p className="px-3.5 py-4 text-xs text-[var(--warna-teks-muted)]">
                {infra.loading ? 'Memuat rincian modul D1...' : 'Belum ada rincian modul yang terbaca.'}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--warna-permukaan)] text-[var(--warna-teks-muted)]">
                    <tr className="border-b border-[var(--warna-border)]">
                      <th className="px-3.5 py-2 font-medium">Modul</th>
                      <th className="px-3.5 py-2 text-right font-medium">Versi</th>
                      <th className="px-3.5 py-2 text-right font-medium">Total Baris</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--warna-border)]">
                    {moduleEntries.map(([name, meta]) => (
                      <tr key={name}>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-[var(--warna-teks-utama)]">
                          {name}
                        </td>
                        <td className="px-3.5 py-2 text-right text-[var(--warna-teks-muted)] tabular-nums">
                          v{meta?.versi ?? 0}
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                          {meta?.total_baris ?? 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Penyimpanan Lokal Browser, Cache & Cookies */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Penyimpanan Lokal, Cache &amp; Cookies</span>
          </CardTitle>
          <CardDescription>
            Penggunaan ruang aktual di browser perangkat ini beserta kontrol pembersihan aman.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="divide-y divide-[var(--warna-border)] rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] px-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[var(--warna-teks-muted)]">Kuota Browser Terpakai</dt>
              <dd className="font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {snapshot.usageBytes !== null && snapshot.quotaBytes !== null
                  ? `${formatBytes(snapshot.usageBytes)} / ${formatBytes(snapshot.quotaBytes)}`
                  : 'Tidak dilaporkan'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[var(--warna-teks-muted)]">localStorage</dt>
              <dd className="font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {formatBytes(snapshot.localStorageBytes)} ({snapshot.localStorageKeys.length} kunci)
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[var(--warna-teks-muted)]">sessionStorage</dt>
              <dd className="font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {formatBytes(snapshot.sessionStorageBytes)} ({snapshot.sessionStorageCount} kunci)
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[var(--warna-teks-muted)]">IndexedDB</dt>
              <dd className="font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {snapshot.indexedDbNames.length > 0
                  ? `${snapshot.indexedDbNames.length} DB`
                  : '0 DB'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="flex items-center gap-1.5 text-[var(--warna-teks-muted)]">
                <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cookies Terbaca Klien</span>
              </dt>
              <dd className="font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {snapshot.cookies.length} ({formatBytes(totalCookieBytes)})
              </dd>
            </div>
          </dl>

          {snapshot.cookies.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {snapshot.cookies.map((c) => (
                <Badge key={c.name} variant="accent">
                  {c.name} · {formatBytes(c.bytes)}
                </Badge>
              ))}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-[var(--warna-teks-muted)]">
            Cookie sesi autentikasi bersifat <code>HttpOnly</code> sehingga terlindung dari skrip browser dan tidak muncul pada daftar di atas.
          </p>

          <div className="space-y-2 border-t border-[var(--warna-border)] pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => setConfirmClearModal('cache')}
              data-testid="settings-storage-clear-cache"
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Bersihkan Cache Data Lokal</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => setConfirmClearModal('prefs')}
              data-testid="settings-storage-reset-prefs"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Preferensi Tersimpan</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={handleExportDiagnostics}
              data-testid="settings-storage-export"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ekspor Diagnostik JSON</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Rincian Kunci localStorage Terbesar */}
      {snapshot.localStorageKeys.length > 0 && (
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Kunci Penyimpanan Browser Terbesar</CardTitle>
            <CardDescription>
              Daftar entri <code>localStorage</code> diurutkan berdasarkan ukuran byte untuk memudahkan audit cache.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] text-[var(--warna-teks-muted)]">
                  <th className="py-2 pr-3 font-medium">Kunci</th>
                  <th className="px-3 py-2 font-medium">Kategori</th>
                  <th className="py-2 pl-3 text-right font-medium">Ukuran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {snapshot.localStorageKeys.slice(0, 12).map((entry) => (
                  <tr key={entry.key}>
                    <td className="max-w-[260px] truncate py-2 pr-3 font-mono text-[11px] text-[var(--warna-teks-utama)]">
                      {entry.key}
                    </td>
                    <td className="px-3 py-2 capitalize text-[var(--warna-teks-muted)]">
                      {entry.category.replace('_', ' ')}
                    </td>
                    <td className="py-2 pl-3 text-right font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                      {formatBytes(entry.bytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Identitas Situs Publik */}
      <Card className={snapshot.localStorageKeys.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'}>
        <CardHeader>
          <CardTitle>Identitas &amp; Status Situs Publik</CardTitle>
          <CardDescription>
            Ringkasan metadata perusahaan yang ditampilkan pada situs publik.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Perusahaan</p>
              <p className="mt-1 text-xs font-semibold text-[var(--warna-teks-utama)]">
                {situs.namaResmi}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Domain Resmi</p>
              <p className="mt-1 text-xs font-semibold text-[var(--warna-teks-utama)]">
                {situs.domainUtama}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Berdiri</p>
              <p className="mt-1 text-xs font-semibold text-[var(--warna-teks-utama)]">
                {situs.tahunBerdiri} · {situs.kotaBerdiri}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Kontak Publik</p>
              <p className="mt-1 text-xs font-semibold text-[var(--warna-teks-utama)]">
                {situs.kontakPublikTersedia ? 'Dipublikasikan' : 'Formulir Saja'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modal Konfirmasi Hapus Cache / Reset Preferensi */}
      <Modal
        open={confirmClearModal !== null}
        onClose={() => setConfirmClearModal(null)}
        title={
          confirmClearModal === 'cache'
            ? 'Bersihkan Cache Data Lokal?'
            : 'Reset Semua Preferensi Lokal?'
        }
        description={
          confirmClearModal === 'cache'
            ? 'Data cache sementara akan dihapus dan dimuat ulang langsung dari Cloudflare D1. Sesi login Anda tetap aman.'
            : 'Seluruh preferensi tampilan, kompresi, dan pemberitahuan di browser ini akan kembali ke setelan awal.'
        }
        showCloseButton
        closeOnBackdrop
        footer={
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={
              confirmClearModal === 'cache'
                ? handleClearDataCache
                : handleResetPreferences
            }
          >
            {confirmClearModal === 'cache'
              ? 'Ya, Bersihkan Cache'
              : 'Ya, Reset Preferensi'}
          </Button>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
          Data utama di Cloudflare D1 SQL, Google Drive, dan ImageKit CDN tidak akan terpengaruh.
        </p>
      </Modal>
    </div>
  );
}
