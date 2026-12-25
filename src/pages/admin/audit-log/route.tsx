import { useMemo, useState } from 'react';
import { useRevalidator } from 'react-router';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Badge,
  Button,
  DataIoMenu,
  Modal,
  useToast,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  buildAuditLogCsv,
  buildAuditLogWorkbookBuffer,
  classifyAuditLogEntry,
  formatAuditActionMeta,
  formatAuditResourceLabel,
  getRoleMeta,
  type AuditActionCategory,
  type AuditLogViewEntry,
} from '@/lib/keamanan/audit-and-role-helpers';
import {
  triggerCsvDownload,
  triggerXlsxDownload,
} from '@/lib/utilitas/spreadsheet-io';
import {
  exportTablesToPdf,
  triggerJsonDownload,
} from '@/lib/utilitas/pdf-table-export';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import { fetchLiveAuditLogsForAdmin } from '@/services/audit-log';
import { cn } from '@/lib/utilitas/cn';

export function meta() {
  return adminNoIndexMeta('Audit Log', {
    description:
      'Rekaman lengkap aktivitas login, perubahan data, dan pengelolaan peran akun portal internal GMG.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'audit:read');
  const result = await fetchLiveAuditLogsForAdmin({
    request,
    workerToken: session.workerToken,
    limit: 200,
  });
  return {
    user: session.user,
    logs: result.logs,
    source: result.source,
    workerError: result.workerError,
  };
}

type AuditTabId = 'semua' | AuditActionCategory;

const AUDIT_TABS: ReadonlyArray<{ id: AuditTabId; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'auth', label: 'Autentikasi & Sesi' },
  { id: 'akses', label: 'Pengguna & Akses' },
  { id: 'data', label: 'Mutasi Data' },
  { id: 'sistem', label: 'Sinkronisasi & Sistem' },
];

function badgeVariantFromTone(
  tone: 'success' | 'warning' | 'danger' | 'info' | 'default',
): 'success' | 'warning' | 'danger' | 'accent' | 'default' {
  return tone === 'info' ? 'accent' : tone;
}

export default function AdminAuditLogPage({ loaderData }: Route.ComponentProps) {
  const { user, logs, source, workerError } = loaderData;
  const revalidator = useRevalidator();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<AuditTabId>('semua');
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('semua');
  const [filterResource, setFilterResource] = useState('semua');
  const [selectedEntry, setSelectedEntry] = useState<AuditLogViewEntry | null>(
    null,
  );

  const isRefreshing = revalidator.state !== 'idle';

  const resourceOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const item of logs) {
      if (item.resourceType) seen.add(item.resourceType);
    }
    const sorted = Array.from(seen).sort((a, b) => a.localeCompare(b, 'id'));
    return [
      { value: 'semua', label: 'Semua Sumber Daya' },
      ...sorted.map((res) => ({
        value: res,
        label: formatAuditResourceLabel(res),
      })),
    ];
  }, [logs]);

  const tabCounts = useMemo(() => {
    const counts: Record<AuditTabId, number> = {
      semua: logs.length,
      auth: 0,
      akses: 0,
      data: 0,
      sistem: 0,
      lainnya: 0,
    };
    for (const entry of logs) {
      const cat = classifyAuditLogEntry(entry);
      counts[cat] += 1;
    }
    return counts;
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (activeTab !== 'semua' && classifyAuditLogEntry(entry) !== activeTab) {
        return false;
      }
      if (filterRole !== 'semua' && entry.actorRole !== filterRole) {
        return false;
      }
      if (filterResource !== 'semua' && entry.resourceType !== filterResource) {
        return false;
      }
      if (!q) return true;
      const meta = formatAuditActionMeta(entry);
      return (
        entry.action.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        (entry.actorEmail ?? '').toLowerCase().includes(q) ||
        (entry.actorRole ?? '').toLowerCase().includes(q) ||
        entry.resourceType.toLowerCase().includes(q) ||
        formatAuditResourceLabel(entry.resourceType).toLowerCase().includes(q) ||
        (entry.resourceId ?? '').toLowerCase().includes(q) ||
        JSON.stringify(entry.detail).toLowerCase().includes(q)
      );
    });
  }, [logs, activeTab, search, filterRole, filterResource]);

  function handleExportCsv() {
    if (filtered.length === 0) {
      pushToast({
        status: 'info',
        title: 'Tidak Ada Data',
        description: 'Tidak ada baris audit yang cocok untuk diekspor.',
        persist: false,
      });
      return;
    }
    const csv = buildAuditLogCsv(filtered);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(csv, `gmg-audit-log-${stamp}.csv`, { addBom: false });
    pushToast({
      status: 'sukses',
      mediaKind: 'download',
      title: 'CSV Audit Diekspor',
      description: `${filtered.length} catatan audit berhasil diunduh.`,
      persist: false,
    });
  }

  async function handleExportExcel() {
    if (filtered.length === 0) {
      pushToast({
        status: 'info',
        title: 'Tidak Ada Data',
        description: 'Tidak ada baris audit yang cocok untuk diekspor.',
        persist: false,
      });
      return;
    }
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const buffer = await buildAuditLogWorkbookBuffer(filtered);
      triggerXlsxDownload(buffer, `gmg-audit-log-${stamp}.xlsx`);
      pushToast({
        status: 'sukses',
        mediaKind: 'download',
        title: 'Excel Audit Diekspor',
        description: `${filtered.length} catatan audit & ringkasan otomatis berhasil diunduh.`,
        persist: false,
      });
    } catch {
      pushToast({
        status: 'error',
        title: 'Ekspor Gagal',
        description: 'Gagal membuat berkas Excel (.xlsx) audit log.',
        persist: false,
      });
    }
  }

  function handleExportJson() {
    if (filtered.length === 0) {
      pushToast({
        status: 'info',
        title: 'Tidak Ada Data',
        description: 'Tidak ada baris audit yang cocok untuk diekspor.',
        persist: false,
      });
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    triggerJsonDownload(
      { exportedAt: new Date().toISOString(), count: filtered.length, logs: filtered },
      `gmg-audit-log-${stamp}.json`,
    );
    pushToast({
      status: 'sukses',
      mediaKind: 'download',
      title: 'JSON Audit Diekspor',
      description: `${filtered.length} catatan audit berhasil diunduh.`,
      persist: false,
    });
  }

  async function handleExportPdf() {
    if (filtered.length === 0) {
      pushToast({
        status: 'info',
        title: 'Tidak Ada Data',
        description: 'Tidak ada baris audit yang cocok untuk diekspor.',
        persist: false,
      });
      return;
    }
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await exportTablesToPdf({
        title: 'Audit Log',
        subtitle: `${filtered.length} catatan aktivitas`,
        fileName: `gmg-audit-log-${stamp}.pdf`,
        sections: [
          {
            title: 'Rekaman Audit',
            headers: ['Waktu (WIB)', 'Aksi', 'Aktor', 'Peran', 'Resource'],
            rows: filtered.map((entry) => [
              formatTanggalWaktuWib(entry.createdAtIso),
              formatAuditActionMeta(entry).label,
              entry.actorEmail ?? '-',
              entry.actorRole ?? '-',
              formatAuditResourceLabel(entry.resourceType),
            ]),
          },
        ],
      });
      pushToast({
        status: 'sukses',
        mediaKind: 'download',
        title: 'PDF Audit Diekspor',
        description: `${filtered.length} catatan audit berhasil diunduh.`,
        persist: false,
      });
    } catch {
      pushToast({
        status: 'error',
        title: 'Ekspor Gagal',
        description: 'Gagal membuat berkas PDF audit log.',
        persist: false,
      });
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Panel Admin', href: '/admin' },
        { label: 'Audit Log' },
      ]}
      title="Audit Log"
      subtitle="Riwayat aktivitas"
      flushContent
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari aksi, email aktor, resource, atau detail...',
        ariaLabel: 'Cari catatan audit log',
        filters: [
          {
            id: 'role',
            label: 'Peran Aktor',
            value: filterRole,
            defaultValue: 'semua',
            onChange: setFilterRole,
            options: [
              { value: 'semua', label: 'Semua Peran' },
              { value: 'super_admin', label: 'Super Admin' },
              { value: 'admin', label: 'Administrator' },
              { value: 'editor', label: 'Editor' },
              { value: 'viewer', label: 'Viewer' },
            ],
          },
          {
            id: 'resource',
            label: 'Sumber Daya',
            value: filterResource,
            defaultValue: 'semua',
            onChange: setFilterResource,
            options: resourceOptions,
          },
        ],
        onReset: () => {
          setSearch('');
          setFilterRole('semua');
          setFilterResource('semua');
        },
      }}
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => revalidator.revalidate()}
            disabled={isRefreshing}
            data-testid="audit-refresh-btn"
            aria-label="Muat ulang audit log"
            title="Muat ulang audit log"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Segarkan</span>
          </Button>
          <DataIoMenu
            mode="export"
            tone="onRed"
            label="Ekspor"
            disabled={filtered.length === 0}
            testId="audit-export-menu"
            onSelectExcel={() => void handleExportExcel()}
            onSelectJson={handleExportJson}
            onSelectPdf={() => void handleExportPdf()}
            onSelectCsv={handleExportCsv}
          />
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Bar Tab Kategori */}
        <nav
          aria-label="Kategori audit log"
          className="shrink-0 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
        >
          <div
            role="tablist"
            aria-orientation="horizontal"
            className="no-scrollbar flex items-center gap-4 overflow-x-auto px-3 sm:gap-7 sm:px-6"
          >
            {AUDIT_TABS.map((tab) => {
              const active = activeTab === tab.id;
              const count = tabCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  data-testid={`audit-tab-${tab.id}`}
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

        {/* Konten Audit Log */}
        <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-6">
            {workerError && (
              <Alert variant="peringatan">
                {workerError} Menampilkan catatan audit sesi lokal yang tersedia.
              </Alert>
            )}

            {/* Ringkasan Angka */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                  Total Tercatat
                </p>
                <p className="mt-1 text-xl font-bold text-[var(--warna-teks-utama)] tabular-nums">
                  {logs.length}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                  Autentikasi &amp; Sesi
                </p>
                <p className="mt-1 text-xl font-bold text-[var(--warna-aksen-emas)] tabular-nums">
                  {tabCounts.auth}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                  Pengguna &amp; Akses
                </p>
                <p className="mt-1 text-xl font-bold text-[var(--warna-teks-utama)] tabular-nums">
                  {tabCounts.akses}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3 sm:p-4">
                <p className="text-[11px] font-medium text-[var(--warna-teks-muted)]">
                  Mutasi Data
                </p>
                <p className="mt-1 text-xl font-bold text-[var(--warna-teks-utama)] tabular-nums">
                  {tabCounts.data}
                </p>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div
                data-testid="audit-empty-state"
                className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-6 py-12 text-center"
              >
                <ShieldAlert
                  className="h-8 w-8 text-[var(--warna-teks-muted)]/70"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-sm font-semibold text-[var(--warna-teks-utama)]">
                  {logs.length === 0
                    ? 'Belum ada catatan audit aktivitas'
                    : 'Tidak ada catatan audit yang cocok'}
                </h2>
                <p className="mt-1 max-w-md text-xs text-[var(--warna-teks-muted)]">
                  {logs.length === 0
                    ? 'Aktivitas login, pengelolaan pengguna & peran, serta mutasi data akan otomatis direkam di sini.'
                    : 'Ubah kata kunci pencarian, tab kategori, atau filter untuk menampilkan rekaman lainnya.'}
                </p>
              </div>
            ) : (
              <>
                {/* Tabel Desktop */}
                <div className="hidden overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] md:block">
                  <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                        <th className="px-4 py-3 font-semibold">Waktu (WIB)</th>
                        <th className="px-4 py-3 font-semibold">Aktor</th>
                        <th className="px-4 py-3 font-semibold">Aksi</th>
                        <th className="px-4 py-3 font-semibold">Sumber Daya</th>
                        <th className="px-4 py-3 font-semibold">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--warna-border)]">
                      {filtered.map((entry) => {
                        const actionMeta = formatAuditActionMeta(entry);
                        const detailEntries = Object.entries(entry.detail);
                        const detailPreview =
                          detailEntries.length > 0
                            ? detailEntries
                                .slice(0, 3)
                                .map(([k, v]) => `${k}: ${String(v ?? '—')}`)
                                .join(' · ')
                            : '—';
                        return (
                          <tr
                            key={entry.id}
                            data-testid="audit-log-row"
                            className="cursor-pointer transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/55"
                            onClick={() => setSelectedEntry(entry)}
                          >
                            <td className="px-4 py-3 whitespace-nowrap text-[var(--warna-teks-muted)] tabular-nums">
                              {formatTanggalWaktuWib(entry.createdAtIso, {
                                includeSeconds: true,
                                shortMonth: true,
                              })}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[var(--warna-teks-utama)]">
                                {entry.actorEmail ?? 'Anonim'}
                              </p>
                              {entry.actorRole && (
                                <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                                  {getRoleMeta(entry.actorRole).shortLabel}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={badgeVariantFromTone(actionMeta.tone)}>
                                {actionMeta.label}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-[var(--warna-teks-sekunder)]">
                              <p className="font-medium text-[var(--warna-teks-utama)]">
                                {formatAuditResourceLabel(entry.resourceType)}
                              </p>
                              {entry.resourceId && (
                                <p className="mt-0.5 max-w-[200px] truncate font-mono text-[10px] text-[var(--warna-teks-muted)]">
                                  {entry.resourceId}
                                </p>
                              )}
                            </td>
                            <td className="max-w-[280px] px-4 py-3">
                              <p className="truncate font-mono text-[11px] text-[var(--warna-teks-muted)]">
                                {detailPreview}
                              </p>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Daftar Kartu Mobile */}
                <ul className="space-y-2.5 md:hidden">
                  {filtered.map((entry) => {
                    const actionMeta = formatAuditActionMeta(entry);
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(entry)}
                          className="w-full cursor-pointer rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3.5 text-left transition-colors hover:border-[var(--warna-aksen-emas)]/60"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Badge variant={badgeVariantFromTone(actionMeta.tone)}>
                              {actionMeta.label}
                            </Badge>
                            <span className="shrink-0 text-[10px] text-[var(--warna-teks-muted)] tabular-nums">
                              {formatTanggalWaktuWib(entry.createdAtIso, {
                                includeSeconds: false,
                                shortMonth: true,
                              })}
                            </span>
                          </div>
                          <p className="mt-2 truncate text-xs font-semibold text-[var(--warna-teks-utama)]">
                            {entry.actorEmail ?? 'Anonim'}
                            {entry.actorRole
                              ? ` · ${getRoleMeta(entry.actorRole).shortLabel}`
                              : ''}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--warna-teks-sekunder)]">
                            {formatAuditResourceLabel(entry.resourceType)}
                            {entry.resourceId ? ` · ${entry.resourceId}` : ''}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            <p className="text-center text-[11px] text-[var(--warna-teks-muted)]">
              Sumber rekaman:{' '}
              {source === 'gabungan'
                ? 'Database cloud (D1) & catatan sesi lokal'
                : source === 'worker_d1'
                  ? 'Database cloud (D1)'
                  : 'Catatan aktivitas sesi server lokal'}
              . Informasi sensitif seperti kata sandi dan token selalu disaring otomatis.
            </p>
          </div>
        </div>
      </div>

      {/* Modal Detail Entri Audit */}
      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title="Detail Rekaman Audit"
        description={
          selectedEntry
            ? `${formatAuditActionMeta(selectedEntry).label} · ${formatAuditResourceLabel(selectedEntry.resourceType)}`
            : undefined
        }
        size="md"
        showCloseButton
        closeOnBackdrop
        footer={
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setSelectedEntry(null)}
          >
            Tutup
          </Button>
        }
      >
        {selectedEntry && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">Waktu Kejadian</dt>
                <dd className="mt-1 font-medium text-[var(--warna-teks-utama)] tabular-nums">
                  {formatTanggalWaktuWib(selectedEntry.createdAtIso, {
                    includeSeconds: true,
                    shortMonth: true,
                  })}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">Kode Aksi</dt>
                <dd className="mt-1 font-mono font-medium text-[var(--warna-aksen-emas)]">
                  {selectedEntry.action}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">Email Aktor</dt>
                <dd className="mt-1 break-all font-medium text-[var(--warna-teks-utama)]">
                  {selectedEntry.actorEmail ?? 'Anonim'}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">Peran Aktor</dt>
                <dd className="mt-1 font-medium text-[var(--warna-teks-utama)]">
                  {selectedEntry.actorRole
                    ? getRoleMeta(selectedEntry.actorRole).label
                    : '—'}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 sm:col-span-2">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">Sumber Daya &amp; ID</dt>
                <dd className="mt-1 break-all font-mono text-[11px] text-[var(--warna-teks-utama)]">
                  {formatAuditResourceLabel(selectedEntry.resourceType)} ({selectedEntry.resourceType})
                  {selectedEntry.resourceId ? ` · ${selectedEntry.resourceId}` : ''}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[var(--warna-teks-sekunder)]">
                Ringkasan Parameter Aman
              </p>
              {Object.keys(selectedEntry.detail).length === 0 ? (
                <p className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 text-[var(--warna-teks-muted)]">
                  Tidak ada metadata tambahan untuk rekaman ini.
                </p>
              ) : (
                <div className="divide-y divide-[var(--warna-border)] rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)]">
                  {Object.entries(selectedEntry.detail).map(([key, value]) => (
                    <div
                      key={key}
                      className="flex items-start justify-between gap-3 px-3 py-2"
                    >
                      <span className="shrink-0 font-mono text-[11px] text-[var(--warna-teks-muted)]">
                        {key}
                      </span>
                      <span className="break-all text-right font-medium text-[var(--warna-teks-utama)]">
                        {value === null ? '—' : String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
