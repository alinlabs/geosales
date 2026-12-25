import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ExternalLink, Pencil } from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Badge,
  BrandLazyLoader,
  buttonVariants,
  Card,
  useToast,
  type RichFeedbackPayload,
} from '@/components';
import {
  d1RealtimeCache,
  useSqlRealtimeSubscription,
} from '@/lib/cloudflare/d1-realtime-cache';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
  resolveAdminBackTarget,
} from '@/lib/keamanan/admin-route-guard';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { getFinanceSnapshotForAdmin } from '@/services/blueprint-portal-store';
import {
  computeRencanaRealisasiMap,
  loadOrSeedFinanceEntries,
  sanitizeSafeImageUrl,
} from '@/services/local-portal-db';
import type { LeanFinanceEntry } from '@/types/blueprint';
import { BuktiTransaksiPreviewModal } from '../components/pengeluaran-extras';

export function meta() {
  return adminNoIndexMeta('Detail Transaksi Keuangan');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'finance:read');
  const snap = getFinanceSnapshotForAdmin(session);
  return {
    user: session.user,
    canWrite: canPerformAdminAction(session.user, 'finance:write'),
    entries: snap.ok ? snap.entries : [],
  };
}

export default function AdminKeuanganDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, canWrite, entries: initialSeed } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const backTarget = resolveAdminBackTarget({
    state: location.state,
    fallbackHref: '/admin/keuangan',
    fallbackLabel: 'Kembali ke Keuangan Umum',
    allowedPrefix: '/admin/keuangan',
  });

  const { pushFeedback } = useToast();
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<LeanFinanceEntry[]>(initialSeed);
  const [buktiPreviewTarget, setBuktiPreviewTarget] =
    useState<LeanFinanceEntry | null>(null);

  useEffect(() => {
    const state = location.state as {
      feedback?: RichFeedbackPayload;
    } | null;
    if (state?.feedback) {
      pushFeedback(state.feedback);
      if (window.history.state) {
        window.history.replaceState({ ...window.history.state, usr: null }, '');
      }
    }
  }, [location.state, pushFeedback]);

  useEffect(() => {
    let active = true;
    loadOrSeedFinanceEntries(initialSeed)
      .then((loaded) => {
        if (!active) return;
        setEntries(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        pushFeedback({
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Gagal memuat detail keuangan dari SQL D1.',
        });
      });
    return () => {
      active = false;
    };
  }, [initialSeed, pushFeedback]);

  useSqlRealtimeSubscription(['keuangan'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('keuangan');
    if (snap) {
      setEntries(snap);
    }
  });

  const entry = useMemo(
    () => entries.find((item) => item.id === id) ?? null,
    [entries, id],
  );
  const rencanaMap = useMemo(
    () => computeRencanaRealisasiMap(entries),
    [entries],
  );
  const safeBuktiUrl = entry ? sanitizeSafeImageUrl(entry.buktiUrl) : '';
  const rencanaInfo =
    entry && entry.jenis === 'rencana' ? rencanaMap[entry.id] : undefined;

  const isRencana = entry?.jenis === 'rencana';

  return (
    <AdminLayout
      user={user}
      backHref={backTarget.href}
      backLabel={backTarget.label}
      title={entry ? entry.deskripsi : 'Detail Transaksi'}
      subtitle={
        entry
          ? `${formatTanggalSingkatWib(entry.tanggal)} · ${entry.kategoriPos || '-'}`
          : 'Rincian transaksi, realisasi rencana & bukti gambar'
      }
      fullWidth
      actions={
        !loading && entry && isRencana && canWrite ? (
          <Link
            to={`/admin/keuangan/ubah/${entry.id}`}
            state={{
              backTo: `/admin/keuangan/${entry.id}`,
              backLabel: 'Kembali ke Detail Rencana',
            }}
            className={buttonVariants({ variant: 'primary', size: 'sm' })}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ubah</span>
          </Link>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex min-h-[240px] flex-1 items-center justify-center">
          <BrandLazyLoader mode="block" size="md" label="Memuat detail transaksi..." />
        </div>
      ) : !entry ? (
        <Card className="space-y-4 p-8 text-center">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Transaksi keuangan tidak ditemukan atau sudah dihapus.
          </p>
          <div>
            <Link
              to="/admin/keuangan"
              className={buttonVariants({ variant: 'outline' })}
            >
              Kembali ke Keuangan Umum
            </Link>
          </div>
        </Card>
      ) : !isRencana ? (
        <Card className="space-y-4 p-8 text-center">
          <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Detail Hanya Tersedia untuk Rencana
          </p>
          <p className="text-xs text-[var(--warna-teks-sekunder)]">
            Jenis transaksi ini tidak memiliki riwayat realisasi sehingga tidak memiliki halaman detail.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/admin/keuangan"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Kembali ke Keuangan Umum
            </Link>
            {safeBuktiUrl && (
              <a
                href={safeBuktiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Buka Bukti Transaksi</span>
              </a>
            )}
            {canWrite && (
              <Link
                to={`/admin/keuangan/ubah/${entry.id}`}
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ubah Transaksi</span>
              </Link>
            )}
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-1">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                  {entry.kategoriPos || '-'}
                </p>
                <h2 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
                  {entry.deskripsi}
                </h2>
              </div>
              <Badge variant="accent" size="md">
                Rencana
              </Badge>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                  Tanggal
                </dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                  {formatTanggalSingkatWib(entry.tanggal)}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                  Kategori
                </dt>
                <dd className="mt-1 font-semibold text-[var(--warna-teks-utama)]">
                  {entry.kategoriPos || '-'}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                  Anggaran Awal
                </dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--warna-aksen-emas)]">
                  Rp {(rencanaInfo?.anggaranAwalRp ?? entry.nominalRp).toLocaleString('id-ID')}
                </dd>
              </div>
            </dl>

            {rencanaInfo && (
              <dl className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-2 tabular-nums">
                <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                    Total Realisasi
                  </dt>
                  <dd className="mt-1 font-semibold text-[var(--warna-error)]">
                    Rp {rencanaInfo.totalRealisasiRp.toLocaleString('id-ID')}
                  </dd>
                </div>
                <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                    Sisa Rencana
                  </dt>
                  <dd className="mt-1 font-semibold text-[var(--warna-aksen-emas)]">
                    Rp {rencanaInfo.sisaRp.toLocaleString('id-ID')}
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          {isRencana && rencanaInfo && (
            <section
              aria-labelledby="judul-riwayat-realisasi"
              className="space-y-3"
            >
              <h2
                id="judul-riwayat-realisasi"
                className="text-sm font-semibold text-[var(--warna-teks-utama)]"
              >
                Riwayat Realisasi ({rencanaInfo.items.length})
              </h2>

              <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
                <table
                  className="w-full min-w-[600px] border-collapse text-left text-xs tabular-nums"
                  data-testid="rencana-realisasi-table"
                >
                  <thead>
                    <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">
                        Tanggal
                      </th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">
                        Kategori
                      </th>
                      <th className="px-4 py-3 font-semibold">Keterangan</th>
                      <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                        Nominal
                      </th>
                      <th className="w-16 px-4 py-3 font-semibold text-right whitespace-nowrap">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rencanaInfo.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-xs text-[var(--warna-teks-muted)]"
                        >
                          Belum ada pengeluaran yang direalisasikan dari rencana ini.
                        </td>
                      </tr>
                    ) : (
                      rencanaInfo.items.map((realisasi) => {
                        const hasProof = Boolean(
                          sanitizeSafeImageUrl(realisasi.buktiUrl),
                        );
                        const realisasiActionItems = canWrite
                          ? [
                              {
                                label: 'Ubah',
                                href: `/admin/keuangan/ubah/${realisasi.id}`,
                                state: {
                                  backTo: `/admin/keuangan/${entry.id}`,
                                  backLabel: 'Kembali ke Detail Rencana',
                                },
                                icon: Pencil,
                              },
                            ]
                          : [];
                        return (
                          <tr
                            key={realisasi.id}
                            className="border-b border-[var(--warna-border)] last:border-b-0"
                          >
                            <td className="px-4 py-3 whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                              {formatTanggalSingkatWib(realisasi.tanggal)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                              {realisasi.kategoriPos || '-'}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[var(--warna-teks-utama)]">
                                {realisasi.deskripsi}
                              </p>
                              {hasProof && (
                                <button
                                  type="button"
                                  onClick={() => setBuktiPreviewTarget(realisasi)}
                                  className="mt-0.5 inline-block cursor-pointer text-[11px] font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] hover:underline"
                                >
                                  Lihat Bukti Transaksi
                                </button>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-[var(--warna-error)]">
                              - Rp {realisasi.nominalRp.toLocaleString('id-ID')}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              {realisasiActionItems.length > 0 && (
                                <ActionMenu
                                  ariaLabel={`Aksi untuk ${realisasi.deskripsi}`}
                                  items={realisasiActionItems}
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

        </div>
      )}

      <BuktiTransaksiPreviewModal
        entry={buktiPreviewTarget}
        onClose={() => setBuktiPreviewTarget(null)}
      />
    </AdminLayout>
  );
}
