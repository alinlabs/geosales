import type { Route } from './+types/route';
import {
  adminNoIndexHeaders,
  requireAdminAction,
} from '@/lib/keamanan/admin-route-guard';
import {
  assertAdminPermission,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import {
  clearTrafficEvents,
  getTrafficSnapshot,
  updateTrafficControls,
} from '@/services/traffic-monitor';

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: adminNoIndexHeaders({
      'Content-Type': 'application/json; charset=utf-8',
    }),
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = verifyAdminSessionFromRequest(request);
  const perm = assertAdminPermission(session, 'traffic:read');
  if (!perm.ok) {
    return jsonResponse({ ok: false, message: perm.message }, perm.status);
  }

  const url = new URL(request.url);
  const windowMinutes = Number(url.searchParams.get('window') ?? 60);
  const hostFilter = url.searchParams.get('host') ?? 'semua';
  const statusFilter = url.searchParams.get('status') ?? 'semua';
  const search = url.searchParams.get('q') ?? '';
  const recentLimit = Number(url.searchParams.get('limit') ?? 80);

  const snapshot = getTrafficSnapshot({
    windowMinutes,
    hostFilter,
    statusFilter,
    search,
    recentLimit,
  });

  return jsonResponse({ ok: true, snapshot });
}

export async function action({ request }: Route.ActionArgs) {
  const gate = requireAdminAction(request, 'traffic:manage');
  if (!gate.ok) {
    return jsonResponse({ ok: false, message: gate.message }, gate.status);
  }

  let body: Record<string, unknown> | null = null;
  try {
    const parsed = (await request.json()) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    body = null;
  }

  if (!body) {
    return jsonResponse(
      { ok: false, message: 'Format payload JSON tidak valid.' },
      400,
    );
  }

  const intent = String(body.intent ?? '').trim();

  if (intent === 'update_controls') {
    const controls = updateTrafficControls(
      {
        ...(typeof body.trackingEnabled === 'boolean'
          ? { trackingEnabled: body.trackingEnabled }
          : {}),
        ...(typeof body.maintenanceOfficial === 'boolean'
          ? { maintenanceOfficial: body.maintenanceOfficial }
          : {}),
        ...(typeof body.maintenanceSales === 'boolean'
          ? { maintenanceSales: body.maintenanceSales }
          : {}),
        ...(typeof body.maintenanceAdmin === 'boolean'
          ? { maintenanceAdmin: body.maintenanceAdmin }
          : {}),
        ...(typeof body.maintenanceMessage === 'string'
          ? { maintenanceMessage: body.maintenanceMessage }
          : {}),
        ...(typeof body.slowThresholdMs === 'number'
          ? { slowThresholdMs: body.slowThresholdMs }
          : {}),
      },
      {
        id: gate.session.user.id,
        email: gate.session.user.email,
        role: gate.session.user.role,
      },
    );

    return jsonResponse({
      ok: true,
      message: 'Pengaturan kontrol domain dan traffic berhasil diperbarui.',
      controls,
    });
  }

  if (intent === 'clear_events') {
    const cleared = clearTrafficEvents({
      id: gate.session.user.id,
      email: gate.session.user.email,
      role: gate.session.user.role,
    });
    return jsonResponse({
      ok: true,
      message: `${cleared} catatan log traffic berhasil dibersihkan.`,
      cleared,
    });
  }

  return jsonResponse(
    { ok: false, message: 'Aksi kontrol traffic tidak dikenali.' },
    400,
  );
}
