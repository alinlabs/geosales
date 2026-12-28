import { useMemo, useState } from 'react';
import { Link, useLoaderData, useNavigate } from 'react-router';
import {
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Settings,
  Trash2,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Button,
  buttonVariants,
  Modal,
  useToast,
} from '@/components';
import {
  NotificationVisualBadge,
  useLocalNotifications,
} from '@/components/layout/sidebar-notification-bell';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  clearAllLocalNotifications,
  filterNotifications,
  formatRelativeTimeId,
  getNotificationSourceLabel,
  markAllNotificationsRead,
  markNotificationRead,
  removeNotificationRecord,
  saveLocalNotifications,
  type LocalNotificationRecord,
  type NotificationFilterTab,
} from '@/lib/utilitas/notification-center';
import { cn } from '@/lib/utilitas/cn';

export function meta() {
  return adminNoIndexMeta('Pusat Notifikasi', {
    description:
      'Riwayat lengkap notifikasi lokal aktivitas portal internal GMG yang tersimpan di browser ini.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'dashboard:view');
  return { user: session.user };
}

const FILTER_TABS: ReadonlyArray<{ id: NotificationFilterTab; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'belum_dibaca', label: 'Belum Dibaca' },
  { id: 'sukses', label: 'Berhasil' },
  { id: 'error', label: 'Error & Peringatan' },
];

function formatWibDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '-';
  try {
    return (
      new Date(parsed).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
    );
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export default function AdminNotifikasiRoute() {
  const { user } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { items, unreadCount } = useLocalNotifications();

  const [activeTab, setActiveTab] = useState<NotificationFilterTab>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const filteredItems = useMemo(
    () => filterNotifications(items, { tab: activeTab, query: searchQuery }),
    [items, activeTab, searchQuery],
  );

  const tabCounts = useMemo(
    () => ({
      semua: items.length,
      belum_dibaca: unreadCount,
      sukses: items.filter((i) => i.status === 'sukses').length,
      error: items.filter(
        (i) => i.status === 'error' || i.status === 'peringatan',
      ).length,
    }),
    [items, unreadCount],
  );

  function handleMarkAllRead() {
    saveLocalNotifications(markAllNotificationsRead(items));
    pushToast({
      status: 'sukses',
      title: 'Semua Ditandai Dibaca',
      description: 'Seluruh notifikasi lokal kini berstatus sudah dibaca.',
      persist: false,
    });
  }

  function handleMarkRead(id: string) {
    saveLocalNotifications(markNotificationRead(items, id));
  }

  function handleDeleteOne(id: string) {
    saveLocalNotifications(removeNotificationRecord(items, id));
    pushToast({
      status: 'info',
      title: 'Notifikasi Dihapus',
      description: 'Satu entri notifikasi dihapus dari penyimpanan lokal browser.',
      persist: false,
    });
  }

  function handleConfirmClearAll() {
    clearAllLocalNotifications();
    setClearModalOpen(false);
    pushToast({
      status: 'sukses',
      title: 'Semua Notifikasi Dibersihkan',
      description: 'Riwayat notifikasi lokal pada browser ini telah dikosongkan.',
      persist: false,
    });
  }

  function handleOpenNotification(item: LocalNotificationRecord) {
    if (!item.read) {
      saveLocalNotifications(markNotificationRead(items, item.id));
    }
    if (item.sourcePath && item.sourcePath !== '/admin/notifikasi') {
      navigate(item.sourcePath);
    }
  }

  return (
    <AdminLayout
      user={user}
      title="Notifikasi"
      subtitle="Riwayat lokal"
      flushContent
      headerSearch={{
        value: searchQuery,
        onChange: setSearchQuery,
        placeholder: 'Cari judul, keterangan, atau modul...',
        ariaLabel: 'Cari notifikasi lokal',
        onReset: () => setSearchQuery(''),
      }}
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleMarkAllRead}
              aria-label="Tandai semua dibaca"
              title="Tandai Dibaca"
              data-testid="notif-page-mark-all"
              className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            >
              <CheckCheck className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Tandai Dibaca</span>
            </Button>
          )}
          <Link
            to="/admin/pengaturan?tab=pemberitahuan"
            className={buttonVariants({
              variant: 'outline',
              size: 'sm',
              className: 'h-9 w-9 p-0 md:w-auto md:px-3',
            })}
            title="Pengaturan Pemberitahuan"
            aria-label="Pengaturan Pemberitahuan"
          >
            <Settings className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Atur</span>
          </Link>
          {items.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setClearModalOpen(true)}
              data-testid="notif-page-clear-all"
              title="Hapus semua notifikasi"
              aria-label="Hapus semua notifikasi"
              className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            >
              <Trash2 className="h-4 w-4 shrink-0 text-[var(--warna-error)] sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Hapus Semua</span>
            </Button>
          )}
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Bar Tab Teks Garis Bawah */}
        <nav
          aria-label="Filter notifikasi"
          className="shrink-0 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
        >
          <div
            role="tablist"
            aria-orientation="horizontal"
            className="no-scrollbar flex items-center gap-4 overflow-x-auto px-3 sm:gap-7 sm:px-6"
          >
            {FILTER_TABS.map((tab) => {
              const active = activeTab === tab.id;
              const count = tabCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  data-testid={`notif-tab-${tab.id}`}
                  className={cn(
                    'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                    active
                      ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                      : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  {tab.label}
                  {count > 0 && (
                    <span className="ml-1.5 text-xs tabular-nums opacity-75">
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Daftar Notifikasi Penuh */}
        <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="px-3 py-4 sm:px-6 sm:py-6">
            {filteredItems.length === 0 ? (
              <div
                data-testid="notif-page-empty"
                className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-6 py-14 text-center"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-muted)]">
                  <Bell className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-sm font-semibold text-[var(--warna-teks-utama)]">
                  {items.length === 0
                    ? 'Belum ada notifikasi tersimpan'
                    : 'Tidak ada notifikasi yang cocok'}
                </h2>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--warna-teks-muted)]">
                  {items.length === 0
                    ? 'Setiap informasi berhasil simpan, unggah, hapus, sinkronisasi, atau peringatan akan otomatis tercatat lokal di perangkat ini.'
                    : 'Ubah kata kunci pencarian atau pilih kategori tab lain untuk melihat notifikasi.'}
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
                <ul className="divide-y divide-[var(--warna-border)]">
                  {filteredItems.map((item) => {
                    const sourceLabel = getNotificationSourceLabel(item.sourcePath);
                    const hasLink =
                      Boolean(item.sourcePath) &&
                      item.sourcePath !== '/admin/notifikasi';
                    return (
                      <li
                        key={item.id}
                        data-testid="notif-page-item"
                        className={cn(
                          'flex items-start gap-3 px-3.5 py-3.5 transition-colors sm:gap-4 sm:px-5 sm:py-4',
                          !item.read && 'bg-[var(--warna-aksen-emas-bg)]/[0.06]',
                        )}
                      >
                        <NotificationVisualBadge item={item} size="md" />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenNotification(item)}
                              className={cn(
                                'flex min-w-0 items-center gap-2 text-left',
                                hasLink && 'cursor-pointer hover:text-[var(--warna-aksen-emas)]',
                              )}
                            >
                              {!item.read && (
                                <span
                                  aria-label="Belum dibaca"
                                  className="h-2 w-2 shrink-0 rounded-full bg-[var(--warna-aksen-emas)]"
                                />
                              )}
                              <span
                                className={cn(
                                  'text-sm leading-snug',
                                  item.read
                                    ? 'font-medium text-[var(--warna-teks-sekunder)]'
                                    : 'font-semibold text-[var(--warna-teks-utama)]',
                                )}
                              >
                                {item.title}
                              </span>
                            </button>

                            <span className="shrink-0 text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
                              {formatRelativeTimeId(item.createdAtIso)}
                            </span>
                          </div>

                          {item.description && (
                            <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                              {item.description}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--warna-teks-muted)]">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="whitespace-nowrap">{formatWibDateTime(item.createdAtIso)}</span>
                              {item.fileName && (
                                <>
                                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                                  <span className="max-w-full truncate font-mono text-[10px] text-[var(--warna-teks-sekunder)]">
                                    {item.fileName}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              {hasLink && item.sourcePath && (
                                <Link
                                  to={item.sourcePath}
                                  onClick={() => handleMarkRead(item.id)}
                                  className="inline-flex items-center gap-1 font-medium text-[var(--warna-aksen-emas)] hover:underline"
                                >
                                  <span>Buka {sourceLabel ?? 'Halaman'}</span>
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </Link>
                              )}
                              {!item.read && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkRead(item.id)}
                                  className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]"
                                >
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>Dibaca</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteOne(item.id)}
                                aria-label={`Hapus notifikasi ${item.title}`}
                                className="inline-flex cursor-pointer items-center gap-1 text-[var(--warna-teks-muted)] hover:text-[var(--warna-error)]"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span className="hidden sm:inline">Hapus</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-[var(--warna-teks-muted)]">
              Notifikasi disimpan secara lokal di browser perangkat ini dan tidak tersinkron antar perangkat (maksimal 150 riwayat terbaru).
            </p>
          </div>
        </div>
      </div>

      <Modal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="Hapus Semua Notifikasi Lokal?"
        description="Seluruh riwayat notifikasi yang tersimpan pada browser ini akan dihapus secara permanen."
        showCloseButton
        closeOnBackdrop
        footer={
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={handleConfirmClearAll}
            data-testid="notif-page-clear-confirm"
          >
            Ya, Hapus Semua
          </Button>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
          Tindakan ini hanya menghapus daftar notifikasi lokal di perangkat ini dan tidak mengubah data utama di server.
        </p>
      </Modal>
    </AdminLayout>
  );
}
