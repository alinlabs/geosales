import { Fragment } from 'react';
import { Building2, Check, FolderOpen, Minus, Pencil, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components';
import type { MitraPerusahaanEntry } from '@/lib/cloudflare/admin-directory-client';
import {
  ROLE_METADATA,
  type RolePermissionMatrixSection,
} from '@/lib/keamanan/audit-and-role-helpers';
import type { PeranAdmin } from '@/types/domain';

export interface PenggunaMitraTabProps {
  mitraList: MitraPerusahaanEntry[];
  onEditMitra: (item: MitraPerusahaanEntry) => void;
  onDeleteMitra: (item: MitraPerusahaanEntry) => void;
}

export function PenggunaMitraTab({
  mitraList,
  onEditMitra,
  onDeleteMitra,
}: PenggunaMitraTabProps) {
  return (
    <div className="space-y-4" data-testid="mitra-perusahaan-section">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {mitraList.map((m) => (
          <div
            key={m.id}
            data-testid={`mitra-card-${m.id}`}
            className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2
                      className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <h3 className="truncate text-sm font-bold text-[var(--warna-teks-utama)]">
                      {m.namaMitra}
                    </h3>
                    <Badge variant={m.statusKerjasama === 'aktif' ? 'success' : 'default'}>
                      {m.statusKerjasama}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[var(--warna-teks-muted)]">
                    ID: {m.id} {m.kodeMitra ? `· Kode: ${m.kodeMitra}` : ''} · {m.jumlahPengguna} akun
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--warna-teks-sekunder)]">
                    <FolderOpen
                      className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    Folder G-Drive Management
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--warna-teks-utama)]">
                    {m.folderIdManagement || 'Belum diatur (default server)'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--warna-teks-sekunder)]">
                    <FolderOpen className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    Folder G-Drive Sales
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--warna-teks-utama)]">
                    {m.folderIdSales || 'Belum diatur (default server)'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--warna-border)] pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onEditMitra(m)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit &amp; Folder G-Drive</span>
              </Button>
              {m.id !== 'mitra-gmg' && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => onDeleteMitra(m)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hapus</span>
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="text-center text-[11px] text-[var(--warna-teks-muted)]">
        Setiap akun dan data bisnis diisolasi berdasarkan{' '}
        <span className="font-mono">mitra_id</span>. Akun Sales hanya mengakses folder
        G-Drive Sales milik perusahaannya; Admin/Manajemen dapat mengakses keduanya.
      </p>
    </div>
  );
}

export interface PenggunaMatrixTabProps {
  byRole: Record<PeranAdmin, number>;
  permissionMatrix: RolePermissionMatrixSection[];
}

export function PenggunaMatrixTab({
  byRole,
  permissionMatrix,
}: PenggunaMatrixTabProps) {
  return (
    <div className="space-y-5" data-testid="pengguna-role-matrix">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {ROLE_METADATA.map((meta) => (
          <div
            key={meta.role}
            className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
              <span className="text-xs font-semibold text-[var(--warna-teks-sekunder)] tabular-nums">
                {byRole[meta.role]} akun
              </span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--warna-teks-muted)]">
              {meta.description}
            </p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
              <th className="px-4 py-3 font-semibold">Kemampuan / Hak Akses</th>
              <th className="w-20 px-2 py-3 text-center font-semibold">Sales</th>
              <th className="w-20 px-2 py-3 text-center font-semibold">Viewer</th>
              <th className="w-20 px-2 py-3 text-center font-semibold">Editor</th>
              <th className="w-20 px-2 py-3 text-center font-semibold">Admin</th>
              <th className="w-24 px-2 py-3 text-center font-semibold">Super Admin</th>
              <th className="w-24 px-2 py-3 text-center font-semibold">Developer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--warna-border)]">
            {permissionMatrix.map((section) => (
              <Fragment key={section.group}>
                <tr className="bg-[var(--warna-latar)]/60">
                  <td
                    colSpan={7}
                    className="px-4 py-2 text-[11px] font-semibold tracking-wide text-[var(--warna-aksen-emas)] uppercase"
                  >
                    {section.group}
                  </td>
                </tr>
                {section.rows.map((row) => (
                  <tr key={row.action}>
                    <td className="px-4 py-2.5 text-[var(--warna-teks-utama)]">
                      {row.label}
                    </td>
                    {(['sales', 'viewer', 'editor', 'admin', 'super_admin', 'developer'] as const).map(
                      (roleKey) => (
                        <td key={roleKey} className="px-3 py-2.5 text-center">
                          {row.permissions[roleKey] ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" aria-label="Diizinkan" />
                            </span>
                          ) : (
                            <span className="inline-flex h-5 w-5 items-center justify-center text-[var(--warna-teks-muted)]/50">
                              <Minus className="h-3.5 w-3.5" aria-label="Tidak diizinkan" />
                            </span>
                          )}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
