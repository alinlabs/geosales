import { useEffect, useState } from 'react';
import type { Route } from './+types/route';
import { AdminLayout } from '@/components';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { TabAkun } from '@/pages/admin/pengaturan/components/tab-akun';

export function meta() {
  return adminNoIndexMeta('Pengaturan Akun — Developer GMS');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'developer:access');
  return {
    user: session.user,
    workerLinked: Boolean(session.workerToken),
    canManageUsers: canPerformAdminAction(session.user, 'users:manage'),
    canReadAudit: canPerformAdminAction(session.user, 'audit:read'),
  };
}

export default function DeveloperPengaturanRoute({
  loaderData,
}: Route.ComponentProps) {
  const { user: initialUser, workerLinked, canManageUsers, canReadAudit } = loaderData;
  const [userName, setUserName] = useState(initialUser.nama);
  const [userUsername, setUserUsername] = useState(initialUser.username);
  const [userGasUrl, setUserGasUrl] = useState(initialUser.gasUrl);

  useEffect(() => {
    setUserName(initialUser.nama);
    setUserUsername(initialUser.username);
    setUserGasUrl(initialUser.gasUrl);
  }, [initialUser.nama, initialUser.username, initialUser.gasUrl]);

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
      subtitle="Profil & akses"
    >
      <TabAkun
        user={activeUser}
        workerLinked={workerLinked}
        infraLoading={false}
        canManageUsers={canManageUsers}
        canReadAudit={canReadAudit}
        onUserNameUpdated={setUserName}
        onProfileUpdated={(patch) => {
          setUserName(patch.nama);
          setUserUsername(patch.username);
          setUserGasUrl(patch.gasUrl);
        }}
      />
    </AdminLayout>
  );
}
