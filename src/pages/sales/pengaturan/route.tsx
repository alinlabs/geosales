import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Route } from './+types/route';
import { AdminLayout } from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  SETTINGS_TABS,
  resolveSettingsTab,
  type SettingsTabId,
} from '@/lib/utilitas/portal-preferences';
import { cn } from '@/lib/utilitas/cn';
import { TabAkun } from '@/pages/admin/pengaturan/components/tab-akun';
import { TabTampilan } from '@/pages/admin/pengaturan/components/tab-tampilan';
import { TabPemberitahuan } from '@/pages/admin/pengaturan/components/tab-pemberitahuan';
import { TabGps } from '@/pages/admin/pengaturan/components/tab-gps';

const SALES_SETTINGS_TAB_IDS = new Set<SettingsTabId>([
  'akun',
  'tampilan',
  'pemberitahuan',
  'gps',
]);

const SALES_SETTINGS_TABS = SETTINGS_TABS.filter((tab) =>
  SALES_SETTINGS_TAB_IDS.has(tab.id),
);

export function meta() {
  return adminNoIndexMeta('Pengaturan — Geo Sales');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'sales:access');
  return {
    user: session.user,
    workerLinked: Boolean(session.workerToken),
  };
}

export default function SalesPengaturanRoute({
  loaderData,
}: Route.ComponentProps) {
  const { user: initialUser, workerLinked } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = resolveSettingsTab(searchParams.get('tab'));
  const activeTab: SettingsTabId = SALES_SETTINGS_TAB_IDS.has(rawTab)
    ? rawTab
    : 'akun';

  const [userName, setUserName] = useState(initialUser.nama);
  const [userUsername, setUserUsername] = useState(initialUser.username);
  const [userGasUrl, setUserGasUrl] = useState(initialUser.gasUrl);

  useEffect(() => {
    setUserName(initialUser.nama);
    setUserUsername(initialUser.username);
    setUserGasUrl(initialUser.gasUrl);
  }, [initialUser.nama, initialUser.username, initialUser.gasUrl]);

  const handleSelectTab = (tabId: SettingsTabId) => {
    const next = new URLSearchParams(searchParams);
    if (tabId === 'akun') {
      next.set('tab', 'akun');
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
      subtitle="Akun & tampilan"
      flushContent
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <nav
          aria-label="Kategori pengaturan sales"
          className="shrink-0 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
        >
          <div
            role="tablist"
            aria-orientation="horizontal"
            className="no-scrollbar flex items-center gap-4 overflow-x-auto px-3 sm:gap-7 sm:px-6"
          >
            {SALES_SETTINGS_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`sales-settings-panel-${tab.id}`}
                  id={`sales-settings-tab-${tab.id}`}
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

        <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div
            role="tabpanel"
            id={`sales-settings-panel-${activeTab}`}
            aria-labelledby={`sales-settings-tab-${activeTab}`}
            className="px-3 py-4 sm:px-6 sm:py-6"
          >
            {activeTab === 'akun' && (
              <TabAkun
                user={activeUser}
                workerLinked={workerLinked}
                infraLoading={false}
                canManageUsers={false}
                canReadAudit={false}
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

            {activeTab === 'gps' && <TabGps />}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
