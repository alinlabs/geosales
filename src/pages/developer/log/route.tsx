import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  Button,
  Card,
  Modal,
  useToast,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import type { TrafficEvent } from '@/lib/developer/traffic-metrics';
import { getTrafficSnapshot } from '@/services/traffic-monitor';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';

export function meta() {
  return adminNoIndexMeta('Log Request — Developer GMS');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'traffic:read');
  const snapshot = getTrafficSnapshot({ windowMinutes: 1440, recentLimit: 150 });
  return {
    user: session.user,
    initialEvents: snapshot.recentEvents,
    bufferCount: snapshot.bufferCount,
    bufferCapacity: snapshot.bufferCapacity,
  };
}

function statusBadgeVariant(code: number): 'success' | 'accent' | 'warning' | 'danger' | 'default' {
  if (code >= 200 && code < 300) return 'success';
  if (code >= 300 && code < 400) return 'accent';
  if (code >= 400 && code < 500) return 'warning';
  if (code >= 500) return 'danger';
  return 'default';
}

export default function DeveloperLogRoute({ loaderData }: Route.ComponentProps) {
  const { user, initialEvents, bufferCount: initialCount, bufferCapacity } = loaderData;
  const { pushToast } = useToast();
  const [events, setEvents] = useState<TrafficEvent[]>(initialEvents);
  const [bufferCount, setBufferCount] = useState(initialCount);
  const [search, setSearch] = useState('');
  const [hostFilter, setHostFilter] = useState('semua');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const reloadLogs = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const qs = new URLSearchParams({
        window: '1440',
        limit: '150',
        host: hostFilter,
        status: statusFilter,
        q: search,
      });
      const res = await adminFetch(`/api/developer/traffic?${qs.toString()}`, {
        method: 'GET',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        snapshot?: { recentEvents: TrafficEvent[]; bufferCount: number };
      } | null;
      if (res.ok && data?.ok && data.snapshot) {
        setEvents(data.snapshot.recentEvents);
        setBufferCount(data.snapshot.bufferCount);
      }
    } catch {
      // Pertahankan log terakhir saat gangguan jaringan sementara
    }
  }, [hostFilter, statusFilter, search]);

  useEffect(() => {
    const refreshOnVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        void reloadLogs();
      }
    };
    const refreshOnOnline = () => {
      void reloadLogs();
    };
    const intervalId = window.setInterval(refreshOnVisible, 15_000);
    window.addEventListener('focus', refreshOnVisible);
    window.addEventListener('online', refreshOnOnline);
    document.addEventListener('visibilitychange', refreshOnVisible);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshOnVisible);
      window.removeEventListener('online', refreshOnOnline);
      document.removeEventListener('visibilitychange', refreshOnVisible);
    };
  }, [reloadLogs]);

  async function handleConfirmClear() {
    setClearing(true);
    try {
      const res = await adminFetch('/api/developer/traffic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent: 'clear_events' }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        pushToast({
          status: 'error',
          title: 'Gagal Membersihkan Log',
          description: data?.message || 'Tidak dapat membersihkan buffer traffic.',
        });
        return;
      }
      setEvents([]);
      setBufferCount(0);
      setClearModalOpen(false);
      pushToast({
        status: 'sukses',
        title: 'Log Dibersihkan',
        description: data.message || 'Buffer log traffic telah dikosongkan.',
      });
    } finally {
      setClearing(false);
    }
  }

  const filteredEvents = events.filter((ev) => {
    if (hostFilter !== 'semua' && ev.hostRole !== hostFilter) return false;
    if (statusFilter !== 'semua' && ev.statusGroup !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${ev.method} ${ev.path} ${ev.hostname} ${ev.statusCode}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <AdminLayout
      user={user}
      title="Log Request"
      subtitle={`${bufferCount}/${bufferCapacity} buffer`}
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari path, metode, atau kode status...',
        filters: [
          {
            id: 'host',
            label: 'Area Portal',
            value: hostFilter,
            defaultValue: 'semua',
            onChange: setHostFilter,
            options: [
              { value: 'semua', label: 'Semua Area' },
              { value: 'official', label: 'Website Resmi (/)' },
              { value: 'sales', label: 'Portal Sales (/sales)' },
              { value: 'admin', label: 'Portal Admin (/admin)' },
              { value: 'developer', label: 'Portal Developer (/developer)' },
              { value: 'login', label: 'Portal Login (/auth)' },
              { value: 'other', label: 'Lainnya' },
            ],
          },
          {
            id: 'status',
            label: 'Kelompok Status',
            value: statusFilter,
            defaultValue: 'semua',
            onChange: setStatusFilter,
            options: [
              { value: 'semua', label: 'Semua Status' },
              { value: '2xx', label: '2xx Sukses' },
              { value: '3xx', label: '3xx Pengalihan' },
              { value: '4xx', label: '4xx Error Klien' },
              { value: '5xx', label: '5xx Error Server' },
            ],
          },
        ],
      }}
      actions={
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setClearModalOpen(true)}
          aria-label="Bersihkan log"
          title="Bersihkan log"
          className="h-9 w-9 border-white/35 bg-white/10 p-0 text-white hover:bg-white/20 sm:w-auto sm:px-3"
        >
          <Trash2 className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Bersihkan</span>
        </Button>
      }
    >
      <Card className="overflow-hidden">
        {filteredEvents.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-[var(--warna-teks-muted)]">
            Tidak ada log request yang sesuai dengan filter saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="px-4 py-3 font-semibold">Waktu (WIB)</th>
                  <th className="px-4 py-3 font-semibold">Metode</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Host</th>
                  <th className="px-4 py-3 font-semibold">Path</th>
                  <th className="px-4 py-3 text-right font-semibold">Durasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {filteredEvents.map((ev) => (
                  <tr
                    key={ev.id}
                    className="hover:bg-[var(--warna-permukaan-sekunder)]/40"
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-[var(--warna-teks-muted)]">
                      {formatTanggalWaktuWib(ev.timestampIso, {
                        includeSeconds: true,
                        shortMonth: true,
                      })}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-semibold">
                      {ev.method}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={statusBadgeVariant(ev.statusCode)}>
                        {ev.statusCode}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="default">{ev.hostRole}</Badge>
                    </td>
                    <td className="max-w-[320px] truncate px-4 py-2.5 font-mono text-[11px] text-[var(--warna-teks-utama)]">
                      {ev.path}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--warna-teks-sekunder)]">
                      {ev.durationMs} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={clearModalOpen}
        onClose={() => !clearing && setClearModalOpen(false)}
        title="Bersihkan Log Traffic?"
        description="Seluruh catatan request pada buffer memori server akan dihapus. Pengaturan pemeliharaan tidak ikut terhapus."
        size="sm"
        showCloseButton
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setClearModalOpen(false)}
              disabled={clearing}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={clearing}
              onClick={() => void handleConfirmClear()}
            >
              Hapus Buffer
            </Button>
          </div>
        }
      >
        <p className="text-xs text-[var(--warna-teks-sekunder)]">
          Saat ini terdapat <strong>{bufferCount}</strong> entri pada buffer server.
        </p>
      </Modal>
    </AdminLayout>
  );
}
