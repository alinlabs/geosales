import { useMemo, useState } from 'react';
import type { Route } from './+types/route';
import { AdminLayout, Badge, Card } from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { fetchLiveAuditLogsForAdmin } from '@/services/audit-log';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';

export function meta() {
  return adminNoIndexMeta('Audit & Aktivitas — Developer GMS');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'audit:read');
  const audit = await fetchLiveAuditLogsForAdmin({
    request,
    workerToken: session.workerToken,
    limit: 150,
  });
  return {
    user: session.user,
    logs: audit.logs,
    source: audit.source,
  };
}

export default function DeveloperAuditRoute({ loaderData }: Route.ComponentProps) {
  const { user, logs, source } = loaderData;
  const [search, setSearch] = useState('');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((item) =>
      `${item.action} ${item.actorEmail ?? ''} ${item.actorRole ?? ''} ${item.resourceType}`
        .toLowerCase()
        .includes(q),
    );
  }, [logs, search]);

  return (
    <AdminLayout
      user={user}
      title="Audit Log"
      subtitle={source === 'worker_d1' ? 'Cloud D1' : source === 'gabungan' ? 'D1 & Lokal' : 'Server Lokal'}
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari aksi, email, atau peran...',
      }}
    >
      <Card className="overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-[var(--warna-teks-muted)]">
            Belum ada catatan aktivitas yang cocok.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="px-4 py-3 font-semibold">Waktu (WIB)</th>
                  <th className="px-4 py-3 font-semibold">Aksi</th>
                  <th className="px-4 py-3 font-semibold">Aktor</th>
                  <th className="px-4 py-3 font-semibold">Peran</th>
                  <th className="px-4 py-3 font-semibold">Sumber Daya</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {filteredLogs.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--warna-permukaan-sekunder)]/40"
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-[var(--warna-teks-muted)]">
                      {formatTanggalWaktuWib(item.createdAtIso, {
                        includeSeconds: true,
                        shortMonth: true,
                      })}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-[var(--warna-teks-utama)]">
                      {item.action}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--warna-teks-sekunder)]">
                      {item.actorEmail || 'sistem'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="default">{item.actorRole || '-'}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--warna-teks-muted)]">
                      {item.resourceType}
                      {item.resourceId ? `:${item.resourceId}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminLayout>
  );
}
