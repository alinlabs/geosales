import type { Route } from './+types/route';
import {
  DEFAULT_SANDBOX_CRM_RECORDS,
  DEFAULT_SANDBOX_PRICING_REQUESTS,
  DEFAULT_SANDBOX_SALES_DIRECTORY_USERS,
} from '@/data/default-enterprise-catalog';
import {
  createAdminUserWithWorkerSync,
  fetchAdminUsersDirectory,
  fetchMitraPerusahaanList,
  updateAdminUserWithWorkerSync,
} from '@/lib/cloudflare/admin-directory-client';
import { isTempDevSandboxUser } from '@/lib/dev-sandbox/sandbox-config';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  adminNoIndexHeaders,
  requireAdminAction,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  listCrmForAdmin,
  listPricingRequestsForAdmin,
} from '@/services/blueprint-portal-store';

export async function salesTeamLoader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'presensi:read_all');
  const canManageUsers = canPerformAdminAction(session.user, 'users:manage');

  const [dir, mitraRes] = await Promise.all([
    fetchAdminUsersDirectory({ request, session }),
    fetchMitraPerusahaanList({ request, session }),
  ]);

  const crmRes = canPerformAdminAction(session.user, 'crm:read_all')
    ? listCrmForAdmin(session, {})
    : null;
  const pricingRes = canPerformAdminAction(session.user, 'pricing:approve')
    ? listPricingRequestsForAdmin(session)
    : null;

  const isSandbox = isTempDevSandboxUser(session.user);
  const directoryUsers = isSandbox
    ? [
        ...dir.users,
        ...DEFAULT_SANDBOX_SALES_DIRECTORY_USERS.filter(
          (su) => !dir.users.some((du) => du.id === su.id || du.email === su.email),
        ),
      ]
    : dir.users;
  const baseCrm = crmRes && crmRes.ok ? crmRes.items : [];
  const crmRecords = isSandbox
    ? [
        ...baseCrm,
        ...DEFAULT_SANDBOX_CRM_RECORDS.filter(
          (sc) => !baseCrm.some((bc) => bc.id === sc.id),
        ),
      ]
    : baseCrm;
  const basePricing = pricingRes && pricingRes.ok ? pricingRes.items : [];
  const pricingRequests = isSandbox
    ? [
        ...basePricing,
        ...DEFAULT_SANDBOX_PRICING_REQUESTS.filter(
          (sp) => !basePricing.some((bp) => bp.id === sp.id),
        ),
      ]
    : basePricing;

  return {
    user: session.user,
    canManageUsers,
    directoryUsers,
    mitraList: mitraRes.mitraList,
    crmRecords,
    pricingRequests,
  };
}

export async function salesTeamAction({ request }: Route.ActionArgs) {
  const gate = requireAdminAction(request, 'users:manage');
  if (!gate.ok) {
    return new Response(
      JSON.stringify({ ok: false, message: gate.message }),
      {
        status: gate.status,
        headers: adminNoIndexHeaders({
          'Content-Type': 'application/json; charset=utf-8',
        }),
      },
    );
  }

  const form = await request.formData();
  const intent = String(form.get('intent') ?? '').trim();

  if (intent === 'create_sales_user') {
    const res = await createAdminUserWithWorkerSync({
      request,
      session: gate.session,
      mitraId: String(form.get('mitraId') ?? ''),
      nama: String(form.get('nama') ?? ''),
      email: String(form.get('email') ?? ''),
      username: String(form.get('username') ?? ''),
      password: String(form.get('password') ?? ''),
      role: 'sales',
      gasUrl: String(form.get('gasUrl') ?? ''),
    });
    if (!res.ok) {
      return { ok: false, intent, message: res.message };
    }
    return {
      ok: true,
      intent,
      createdUserId: res.user.id,
      message: `Akun sales ${res.user.nama} (${res.user.username ? `@${res.user.username}` : res.user.email}) berhasil dibuat.`,
    };
  }

  if (intent === 'toggle_sales_active') {
    const targetUserId = String(form.get('targetUserId') ?? '').trim();
    const aktif = String(form.get('aktif') ?? '') === 'true';
    const res = await updateAdminUserWithWorkerSync({
      request,
      session: gate.session,
      targetUserId,
      aktif,
    });
    return { ok: res.ok, intent, message: res.message };
  }

  return { ok: false, intent, message: 'Aksi Sales Team tidak dikenali.' };
}
