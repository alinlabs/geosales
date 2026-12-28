import { type ChangeEvent, type RefObject } from 'react';
import { Link } from 'react-router';
import { Button, Card } from '@/components';
import {
  formatTanggalSingkatWib,
  formatTanggalWaktuWib,
} from '@/lib/utilitas/tanggal';
import type { AuditLogEntry } from '@/services/audit-log';
import type {
  CatatanUmumRecord,
  DokumenFilingRecord,
  PrincipalRecord,
} from '@/types/blueprint';

export interface DashboardNotesAndFilesProps {
  sortedNotes: CatatanUmumRecord[];
  sortedFiles: DokumenFilingRecord[];
}

export function DashboardNotesAndFilesCards({
  sortedNotes,
  sortedFiles,
}: DashboardNotesAndFilesProps) {
  return (
    <>
      <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
        <div className="flex items-center justify-between pb-1">
          <h2 className="text-sm font-semibold">Catatan Umum Terbaru</h2>
          <Link
            to="/admin/catatan"
            className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Semua →
          </Link>
        </div>
        {sortedNotes.length === 0 ? (
          <p className="py-3 text-xs text-[var(--warna-teks-muted)]">
            Belum ada catatan rapat atau catatan operasional. Buat catatan
            pertama di menu Catatan Umum.
          </p>
        ) : (
          <ul className="space-y-2 text-xs">
            {sortedNotes.slice(0, 3).map((note) => (
              <li key={note.id} className="py-0.5">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/admin/catatan/${note.id}`}
                    className="truncate font-semibold text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)]"
                  >
                    {note.judul}
                  </Link>
                  {note.disematkan && (
                    <span className="shrink-0 text-[10px] font-semibold text-[var(--warna-aksen-emas)]">
                      Prioritas
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                  {note.kategori} ·{' '}
                  {formatTanggalSingkatWib(
                    note.createdAtIso || note.updatedAtIso,
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
        <div className="flex items-center justify-between pb-1">
          <h2 className="text-sm font-semibold">Arsip Berkas Terbaru</h2>
          <Link
            to="/admin/dokumen"
            className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Semua →
          </Link>
        </div>
        {sortedFiles.length === 0 ? (
          <p className="py-3 text-xs text-[var(--warna-teks-muted)]">
            Belum ada berkas filing diarsipkan. Unggah atau daftarkan arsip di
            Berkas &amp; Dokumen.
          </p>
        ) : (
          <ul className="space-y-2 text-xs">
            {sortedFiles.slice(0, 3).map((doc) => (
              <li key={doc.id} className="py-0.5">
                <p className="truncate font-semibold text-[var(--warna-teks-utama)]">
                  {doc.judul}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                  {doc.kategoriRak} · No. {doc.nomorDokumen} (
                  {formatTanggalSingkatWib(doc.tanggalDokumen)})
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

export interface DashboardSecondarySectionsProps {
  stats: {
    produkTotal: number;
    produkAktif: number;
    dokumenTotal: number;
    dokumenTerkirim: number;
    dokumenDraft: number;
  };
  principalList: PrincipalRecord[];
  crmVisibleCount: number | null;
  isExporting: boolean;
  onExportJson: () => void;
  onImportJson: (event: ChangeEvent<HTMLInputElement>) => void;
  importInputRef: RefObject<HTMLInputElement | null>;
  canManageUsers: boolean;
  canReadAudit: boolean;
  filteredAudit: AuditLogEntry[];
}

export function DashboardSecondarySections({
  stats,
  principalList,
  crmVisibleCount,
  isExporting,
  onExportJson,
  onImportJson,
  importInputRef,
  canManageUsers,
  canReadAudit,
  filteredAudit,
}: DashboardSecondarySectionsProps) {
  return (
    <>
      {/* Operasional Komersial & Produk */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Card className="p-3 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
            Daftar Produk
          </p>
          <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
            {stats.produkAktif}/{stats.produkTotal} Aktif
          </p>
          <Link
            to="/admin/penawaran"
            className="mt-2 inline-block text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Buka Penawaran →
          </Link>
        </Card>

        <Card className="p-3 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
            Dokumen Penawaran
          </p>
          <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
            {stats.dokumenTotal} Dokumen · {stats.dokumenTerkirim} Terkirim
          </p>
          <Link
            to="/admin/penawaran"
            className="mt-2 inline-block text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Buka Studio Dokumen →
          </Link>
        </Card>

        <Card className="p-3 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
            Principal &amp; Mitra
          </p>
          <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
            {principalList.length} Principal ·{' '}
            {principalList.reduce((acc, p) => acc + p.produk.length, 0)} Item
          </p>
          <Link
            to="/admin/database?tab=mitra"
            className="mt-2 inline-block text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Kelola Mitra →
          </Link>
        </Card>

        {crmVisibleCount !== null && (
          <Card className="p-3 sm:p-4">
            <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
              Database Klien
            </p>
            <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
              {crmVisibleCount} Entitas
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Link
                to="/admin/database?tab=klien"
                className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
              >
                Buka Klien →
              </Link>
            </div>
          </Card>
        )}
      </div>

      {/* Cadangan & Persiapan Migrasi Cloudflare */}
      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              Cadangan Data &amp; Persiapan Migrasi Cloudflare
            </h2>
            <p className="mt-1 text-xs text-[var(--warna-teks-sekunder)]">
              Seluruh perubahan pada portal disimpan otomatis di browser ini. Unduh cadangan JSON kapan saja untuk arsip atau pemindahan ke Cloudflare D1.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isExporting}
              onClick={onExportJson}
            >
              Ekspor Data (.json)
            </Button>
            <label className="relative inline-flex min-h-9 items-center overflow-hidden rounded-md border border-[var(--warna-border-kuat)] px-3 text-xs font-semibold text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] cursor-pointer">
              <span>Pulihkan JSON</span>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={onImportJson}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </Card>

      {canManageUsers && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                Manajemen Pengguna &amp; Peran Tim Internal
              </h2>
              <p className="text-xs text-[var(--warna-teks-sekunder)]">
                Tambahkan akun tim internal, atur peran
                viewer/editor/admin/super_admin, dan nonaktifkan sesi secara
                langsung.
              </p>
            </div>
            <Link
              to="/admin/pengguna"
              className="inline-flex min-h-10 items-center rounded-md border border-[var(--warna-border-kuat)] px-4 text-xs font-semibold text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
            >
              Kelola Pengguna
            </Link>
          </div>
        </Card>
      )}

      {canReadAudit && (
        <section aria-labelledby="judul-aktivitas-audit" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="judul-aktivitas-audit"
              className="text-base font-semibold text-[var(--warna-teks-utama)]"
            >
              Aktivitas Audit Terbaru
            </h2>
            <Link
              to="/admin/audit-log"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Lihat Semua →
            </Link>
          </div>

          <Card className="overflow-hidden">
            {filteredAudit.length === 0 ? (
              <p className="p-5 text-sm text-[var(--warna-teks-muted)]">
                Belum ada catatan aktivitas yang sesuai dengan pencarian.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                      <th className="px-4 py-3 font-semibold">Waktu</th>
                      <th className="px-4 py-3 font-semibold">Aktor</th>
                      <th className="px-4 py-3 font-semibold">Aksi</th>
                      <th className="px-4 py-3 font-semibold">Sumber Daya</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudit.map((entry) => (
                      <tr
                        key={entry.id}
                        className="border-b border-[var(--warna-border)] last:border-b-0"
                      >
                        <td className="px-4 py-2.5 text-[var(--warna-teks-muted)] whitespace-nowrap">
                          {formatTanggalWaktuWib(entry.createdAtIso, {
                            includeSeconds: true,
                            shortMonth: true,
                          })}
                        </td>
                        <td className="px-4 py-2.5">
                          {entry.actorEmail ?? 'Anonim'}
                          {entry.actorRole ? ` (${entry.actorRole})` : ''}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[var(--warna-teks-utama)]">
                          {entry.action}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--warna-teks-sekunder)]">
                          {entry.resourceType}
                          {entry.resourceId ? ` · ${entry.resourceId}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}
    </>
  );
}
