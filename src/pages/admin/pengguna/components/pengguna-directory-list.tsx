import { Pencil, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import { ActionMenu, Badge, Select } from '@/components';
import { canMutateTargetUser } from '@/lib/keamanan/audit-and-role-helpers';
import type { AdminUserPublic } from '@/lib/keamanan/admin-permissions';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import type { PeranAdmin } from '@/types/domain';

export interface PenggunaDirectoryListProps {
  actor: AdminUserPublic;
  users: AdminUserPublic[];
  filteredUsers: AdminUserPublic[];
  mitraLabelMap: Map<string, string>;
  roleSelectOptions: Array<{ value: PeranAdmin; label: string }>;
  isBusy: boolean;
  onRoleChange: (target: AdminUserPublic, nextRole: string) => void;
  onOpenEditModal: (target: AdminUserPublic) => void;
  onToggleActive: (target: AdminUserPublic) => void;
  onRequestDelete: (target: AdminUserPublic) => void;
}

export function PenggunaDirectoryList({
  actor,
  users,
  filteredUsers,
  mitraLabelMap,
  roleSelectOptions,
  isBusy,
  onRoleChange,
  onOpenEditModal,
  onToggleActive,
  onRequestDelete,
}: PenggunaDirectoryListProps) {
  if (filteredUsers.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-6 py-12 text-center">
        <ShieldCheck
          className="mx-auto h-8 w-8 text-[var(--warna-teks-muted)]/70"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-semibold text-[var(--warna-teks-utama)]">
          Tidak ada akun pengguna yang cocok
        </p>
        <p className="mt-1 text-xs text-[var(--warna-teks-muted)]">
          Ubah kata kunci pencarian atau filter status/peran Anda.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Tabel Desktop */}
      <div className="hidden overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] md:block">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
              <th className="px-4 py-3 font-semibold">
                Nama, Username &amp; Email
              </th>
              <th className="px-4 py-3 font-semibold">Peran</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Terdaftar</th>
              <th className="w-24 px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--warna-border)]">
            {filteredUsers.map((item) => {
              const isSelf = item.id === actor.id;
              const canDemoteGuard = canMutateTargetUser({
                actor,
                target: item,
                allUsers: users,
                action: 'update',
                nextRole: 'editor',
              });
              const canDeleteGuard = canMutateTargetUser({
                actor,
                target: item,
                allUsers: users,
                action: 'delete',
              });
              const canToggleGuard = canMutateTargetUser({
                actor,
                target: item,
                allUsers: users,
                action: 'update',
                nextAktif: !item.aktif,
              });

              return (
                <tr
                  key={item.id}
                  data-testid="pengguna-row"
                  className="transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                >
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[var(--warna-teks-utama)]">
                        {item.nama}
                      </p>
                      {isSelf && <Badge variant="accent">Anda</Badge>}
                      <Badge variant="default">
                        {mitraLabelMap.get(item.mitraId || 'mitra-gmg') ||
                          item.mitraId ||
                          'mitra-gmg'}
                      </Badge>
                      {item.gasUrl && <Badge variant="success">GAS Aktif</Badge>}
                    </div>
                    <p className="mt-0.5 text-[var(--warna-teks-muted)]">
                      {item.username ? (
                        <span className="mr-1.5 font-mono text-[11px] font-medium text-[var(--warna-aksen-emas)]">
                          @{item.username}
                        </span>
                      ) : null}
                      <span>{item.email}</span>
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="w-40">
                      <Select
                        size="sm"
                        name={`role-${item.id}`}
                        aria-label={`Ubah peran ${item.email}`}
                        value={item.role}
                        disabled={!canDemoteGuard.allowed || isBusy}
                        onChange={(e) => onRoleChange(item, e.target.value)}
                        options={roleSelectOptions}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={item.aktif ? 'success' : 'danger'}>
                      {item.aktif ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-[var(--warna-teks-muted)] tabular-nums">
                    {formatTanggalWaktuWib(item.createdAtIso, {
                      includeSeconds: false,
                      shortMonth: true,
                    })}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <ActionMenu
                      ariaLabel={`Aksi untuk ${item.email}`}
                      items={[
                        {
                          label: 'Edit Profil & Peran',
                          icon: Pencil,
                          onClick: () => onOpenEditModal(item),
                        },
                        ...(canToggleGuard.allowed
                          ? [
                              {
                                label: item.aktif ? 'Nonaktifkan' : 'Aktifkan',
                                icon: item.aktif ? UserX : UserCheck,
                                variant: item.aktif
                                  ? ('danger' as const)
                                  : ('default' as const),
                                onClick: () => onToggleActive(item),
                              },
                            ]
                          : []),
                        ...(canDeleteGuard.allowed
                          ? [
                              {
                                label: 'Hapus Akun',
                                icon: Trash2,
                                variant: 'danger' as const,
                                onClick: () => onRequestDelete(item),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Kartu Mobile */}
      <ul className="space-y-2.5 md:hidden">
        {filteredUsers.map((item) => {
          const isSelf = item.id === actor.id;
          const canDemoteGuard = canMutateTargetUser({
            actor,
            target: item,
            allUsers: users,
            action: 'update',
            nextRole: 'editor',
          });
          const canDeleteGuard = canMutateTargetUser({
            actor,
            target: item,
            allUsers: users,
            action: 'delete',
          });
          const canToggleGuard = canMutateTargetUser({
            actor,
            target: item,
            allUsers: users,
            action: 'update',
            nextAktif: !item.aktif,
          });

          return (
            <li
              key={item.id}
              className="space-y-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-[var(--warna-teks-utama)]">
                      {item.nama}
                    </p>
                    {isSelf && <Badge variant="accent">Anda</Badge>}
                    <Badge variant="default">
                      {mitraLabelMap.get(item.mitraId || 'mitra-gmg') ||
                        item.mitraId ||
                        'mitra-gmg'}
                    </Badge>
                    {item.gasUrl && <Badge variant="success">GAS Aktif</Badge>}
                  </div>
                  <p className="truncate text-xs text-[var(--warna-teks-muted)]">
                    {item.username ? (
                      <span className="mr-1.5 font-mono text-[11px] font-medium text-[var(--warna-aksen-emas)]">
                        @{item.username}
                      </span>
                    ) : null}
                    <span>{item.email}</span>
                  </p>
                </div>
                <ActionMenu
                  ariaLabel={`Aksi untuk ${item.email}`}
                  items={[
                    {
                      label: 'Edit Profil & Peran',
                      icon: Pencil,
                      onClick: () => onOpenEditModal(item),
                    },
                    ...(canToggleGuard.allowed
                      ? [
                          {
                            label: item.aktif ? 'Nonaktifkan' : 'Aktifkan',
                            icon: item.aktif ? UserX : UserCheck,
                            variant: item.aktif
                              ? ('danger' as const)
                              : ('default' as const),
                            onClick: () => onToggleActive(item),
                          },
                        ]
                      : []),
                    ...(canDeleteGuard.allowed
                      ? [
                          {
                            label: 'Hapus Akun',
                            icon: Trash2,
                            variant: 'danger' as const,
                            onClick: () => onRequestDelete(item),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Select
                    size="sm"
                    aria-label={`Ubah peran ${item.email}`}
                    value={item.role}
                    disabled={!canDemoteGuard.allowed || isBusy}
                    onChange={(e) => onRoleChange(item, e.target.value)}
                    options={roleSelectOptions}
                  />
                </div>
                <Badge variant={item.aktif ? 'success' : 'danger'}>
                  {item.aktif ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
