import { useCallback, useEffect, useState } from 'react';
import { useLoaderData, useSearchParams } from 'react-router';
import type { Route } from './+types/route';
import {
  AdminLayout,
  triggerAppVersionCheck,
  useToast,
} from '@/components';
import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import { fetchWorkerHealthStatus } from '@/lib/cloudflare/worker-client';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import { canPerformAdminAction } from '@/services/admin-auth';
import { getRepository } from '@/services/repository';
import {
  SETTINGS_TABS,
  resolveSettingsTab,
  type SettingsTabId,
} from '@/lib/utilitas/portal-preferences';
import { cn } from '@/lib/utilitas/cn';
import { TabAkun } from './components/tab-akun';
import { TabTampilan } from './components/tab-tampilan';
import { TabPemberitahuan } from './components/tab-pemberitahuan';
import { TabGps } from './components/tab-gps';
import { TabUnggahan } from './components/tab-unggahan';
import {
  TabPenyimpanan,
  type LiveInfraState,
} from './components/tab-penyimpanan';

export function meta() {
  return adminNoIndexMeta('Pengaturan Portal', {
    description:
      'Pusat pengaturan akun, tampilan, pemberitahuan layar kunci, optimasi unggahan, dan penyimpanan portal internal GMG.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'dashboard:view');
  const situs = await getRepository().getPengaturanSitus();
  const canManageUsers = canPerformAdminAction(session.user, 'users:manage');
  const canReadAudit = canPerformAdminAction(session.user, 'audit:read');

  return {
    user: session.user,
    situs,
    canManageUsers,
    canReadAudit,
  };
}

export default function AdminPengaturanRoute() {
  const { user: initialUser, situs, canManageUsers, canReadAudit } =
    useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();

  const activeTab: SettingsTabId = resolveSettingsTab(searchParams.get('tab'));
  const [userName, setUserName] = useState(initialUser.nama);
  const [userUsername, setUserUsername] = useState(initialUser.username);
  const [userGasUrl, setUserGasUrl] = useState(initialUser.gasUrl);
  const [checkingUi, setCheckingUi] = useState(false);

  useEffect(() => {
    setUserName(initialUser.nama);
    setUserUsername(initialUser.username);
    setUserGasUrl(initialUser.gasUrl);
  }, [initialUser.nama, initialUser.username, initialUser.gasUrl]);

  const [infra, setInfra] = useState<LiveInfraState>({
    loading: true,
    checkedAtIso: null,
    workerLinked: null,
    workerHealthOk: false,
    d1Connected: false,
    d1Error: null,
    d1Modules: {},
    imagekitReady: false,
    gdriveOk: false,
    gdriveMessage: null,
    gdriveFolderName: null,
    gdriveFolderId: null,
    gdriveFolderUrl: null,
  });

  const runLiveInfraCheck = useCallback(async (clearCacheFirst = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setInfra({
        loading: false,
        checkedAtIso: new Date().toISOString(),
        workerLinked: null,
        workerHealthOk: false,
        d1Connected: false,
        d1Error:
          'Perangkat sedang offline. Sambungkan internet untuk memeriksa status D1.',
        d1Modules: {},
        imagekitReady: false,
        gdriveOk: false,
        gdriveMessage:
          'Perangkat sedang offline. Sambungkan internet untuk memeriksa status Google Drive.',
        gdriveFolderName: null,
        gdriveFolderId: null,
        gdriveFolderUrl: null,
      });
      return;
    }

    setInfra((prev) => ({ ...prev, loading: true }));
    if (clearCacheFirst) {
      d1RealtimeCache.clearAll();
    }

    const [healthRes, sessionRes, d1Res, gdriveRes] = await Promise.all([
      fetchWorkerHealthStatus({ forceRefresh: true }).catch(() => null),
      adminFetch('/api/admin/session', { method: 'GET', cache: 'no-store' })
        .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => null) }))
        .catch(() => ({ ok: false, data: null })),
      adminFetch('/api/admin/d1-sync?versi=1', {
        method: 'GET',
        cache: 'no-store',
      })
        .then(async (r) => ({
          ok: r.ok,
          status: r.status,
          data: await r.json().catch(() => null),
        }))
        .catch(() => ({ ok: false, status: 0, data: null })),
      adminFetch('/api/admin/gdrive-apps-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ping' }),
      })
        .then(async (r) => ({
          ok: r.ok,
          status: r.status,
          data: await r.json().catch(() => null),
        }))
        .catch(() => ({ ok: false, status: 0, data: null })),
    ]);

    const sData = sessionRes.data as { workerLinked?: boolean } | null;
    const d1Data = d1Res.data as {
      ok?: boolean;
      pesan?: string;
      message?: string;
      modul?: Record<string, { versi?: number; total_baris?: number }>;
    } | null;
    const gdData = gdriveRes.data as {
      ok?: boolean;
      message?: string;
      pesan?: string;
      rootFolderName?: string;
      rootFolderId?: string;
      rootFolderUrl?: string;
    } | null;

    setInfra({
      loading: false,
      checkedAtIso: new Date().toISOString(),
      workerLinked: sessionRes.ok ? Boolean(sData?.workerLinked) : false,
      workerHealthOk: Boolean(healthRes?.ok),
      d1Connected: Boolean(d1Res.ok && d1Data?.ok),
      d1Error:
        d1Res.ok && d1Data?.ok
          ? null
          : d1Data?.message ||
            d1Data?.pesan ||
            `SQL D1 gagal merespons (HTTP ${d1Res.status || 0}).`,
      d1Modules:
        d1Data?.modul && typeof d1Data.modul === 'object' ? d1Data.modul : {},
      imagekitReady: Boolean(healthRes?.imagekitSiap),
      gdriveOk: Boolean(gdriveRes.ok && gdData?.ok),
      gdriveMessage:
        gdriveRes.ok && gdData?.ok
          ? null
          : gdData?.message ||
            gdData?.pesan ||
            `Google Drive Apps Script gagal merespons (HTTP ${gdriveRes.status || 0}).`,
      gdriveFolderName: gdData?.rootFolderName ?? null,
      gdriveFolderId: gdData?.rootFolderId ?? null,
      gdriveFolderUrl: gdData?.rootFolderUrl ?? null,
    });
  }, []);

  useEffect(() => {
    void runLiveInfraCheck(false);
    const handleOnline = () => {
      void runLiveInfraCheck(false);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [runLiveInfraCheck]);

  const handleManualInfraRefresh = useCallback(async () => {
    setCheckingUi(true);
    try {
      await runLiveInfraCheck(true);
      const resp = await fetch('/api/app-version', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => null)) as {
          buildId?: string;
        } | null;
        triggerAppVersionCheck();
        pushToast({
          status: 'sukses',
          title: 'Sinkronisasi Selesai',
          description: data?.buildId
            ? `Koneksi & tampilan diperiksa (build ${data.buildId.slice(0, 12)}). Cache SQL D1 disegarkan.`
            : 'Pemeriksaan koneksi & pembaruan tampilan selesai.',
        });
      } else {
        pushToast({
          status: 'info',
          title: 'Koneksi Diperiksa',
          description: 'Uji koneksi online selesai, versi tampilan tidak terbaca.',
        });
      }
    } catch {
      pushToast({
        status: 'error',
        title: 'Koneksi Gagal',
        description: 'Terjadi gangguan jaringan saat memeriksa status online.',
      });
    } finally {
      setCheckingUi(false);
    }
  }, [pushToast, runLiveInfraCheck]);

  const handleSelectTab = (tabId: SettingsTabId) => {
    const next = new URLSearchParams(searchParams);
    if (tabId === 'akun') {
      next.delete('tab');
    } else {
      next.set('tab', tabId);
    }
    setSearchParams(next, { replace: true });
  };

  const activeUser = {
    ...initialUser,
    nama: userName,
    username: userUsername,
    gasUrl: userGasUrl,
  };

  return (
    <AdminLayout
      user={activeUser}
      title="Pengaturan"
      subtitle="Akun & sistem"
      flushContent
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Bar Tab Teks dengan Garis Bawah Berwarna (Flush tepat di bawah header) */}
        <nav
          aria-label="Kategori pengaturan"
          className="shrink-0 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
        >
          <div
            role="tablist"
            aria-orientation="horizontal"
            className="no-scrollbar flex items-center gap-4 overflow-x-auto px-3 sm:gap-7 sm:px-6"
          >
            {SETTINGS_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`settings-panel-${tab.id}`}
                  id={`settings-tab-${tab.id}`}
                  data-testid={`settings-tab-${tab.id}`}
                  onClick={() => handleSelectTab(tab.id)}
                  className={cn(
                    'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:text-[var(--warna-aksen-emas)] sm:text-sm',
                    isActive
                      ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                      : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Konten Tab Aktif */}
        <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div
            role="tabpanel"
            id={`settings-panel-${activeTab}`}
            aria-labelledby={`settings-tab-${activeTab}`}
            className="px-3 py-4 sm:px-6 sm:py-6"
          >
            {activeTab === 'akun' && (
              <TabAkun
                user={activeUser}
                workerLinked={infra.workerLinked}
                infraLoading={infra.loading}
                canManageUsers={canManageUsers}
                canReadAudit={canReadAudit}
                onUserNameUpdated={setUserName}
                onProfileUpdated={(patch) => {
                  setUserName(patch.nama);
                  setUserUsername(patch.username);
                  setUserGasUrl(patch.gasUrl);
                }}
              />
            )}

            {activeTab === 'tampilan' && <TabTampilan />}

            {activeTab === 'pemberitahuan' && <TabPemberitahuan />}

            {activeTab === 'gps' && <TabGps isAdminView />}

            {activeTab === 'unggahan' && <TabUnggahan />}

            {activeTab === 'penyimpanan' && (
              <TabPenyimpanan
                infra={infra}
                checkingUi={checkingUi}
                situs={situs}
                onRefreshInfra={handleManualInfraRefresh}
              />
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
