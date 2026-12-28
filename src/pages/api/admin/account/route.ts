import type { Route } from './+types/route';
import { adminNoIndexHeaders } from '@/lib/keamanan/admin-route-guard';
import {
  buildRefreshedSessionCredentials,
  changeOwnAdminPassword,
  updateOwnAdminProfile,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: adminNoIndexHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    }),
  });
}

export async function loader() {
  return jsonResponse(
    { ok: false, message: 'Gunakan metode POST untuk mengelola akun.' },
    405,
    { Allow: 'POST' },
  );
}

export async function action({ request }: Route.ActionArgs) {
  if (!verifySameOriginRequest(request)) {
    return jsonResponse(
      { ok: false, message: 'Origin permintaan tidak valid.' },
      403,
    );
  }

  const session = verifyAdminSessionFromRequest(request);
  if (!session) {
    return jsonResponse(
      { ok: false, message: 'Sesi admin tidak valid atau sudah berakhir.' },
      401,
    );
  }

  let payload: Record<string, unknown> | null = null;
  try {
    const parsed = (await request.json()) as unknown;
    if (parsed && typeof parsed === 'object') {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = null;
  }

  if (!payload) {
    return jsonResponse(
      { ok: false, message: 'Format data permintaan tidak valid.' },
      400,
    );
  }

  const intent = String(payload.intent ?? '').trim();

  if (intent === 'update_profile') {
    const nama = typeof payload.nama === 'string' ? payload.nama : '';
    const username =
      typeof payload.username === 'string' ? payload.username : undefined;
    const gasUrl =
      typeof payload.gasUrl === 'string' ? payload.gasUrl : undefined;
    const result = updateOwnAdminProfile({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      nama,
      username,
      gasUrl,
    });

    if (!result.ok) {
      return jsonResponse({ ok: false, message: result.message }, result.status);
    }

    const { signedCookieHeader, clientToken } = buildRefreshedSessionCredentials(
      { ...session, user: result.user },
      request,
    );

    return jsonResponse(
      {
        ok: true,
        message: 'Profil akun dan URL GAS berhasil diperbarui.',
        user: result.user,
        token: clientToken,
        workerSynced: false,
      },
      200,
      { 'Set-Cookie': signedCookieHeader },
    );
  }

  if (intent === 'change_password') {
    const currentPassword =
      typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
    const newPassword =
      typeof payload.newPassword === 'string' ? payload.newPassword : '';
    const confirmPassword =
      typeof payload.confirmPassword === 'string' ? payload.confirmPassword : '';

    if (newPassword !== confirmPassword) {
      return jsonResponse(
        {
          ok: false,
          message: 'Konfirmasi kata sandi baru tidak sama.',
        },
        400,
      );
    }

    const result = changeOwnAdminPassword({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      currentPassword,
      newPassword,
    });

    if (!result.ok) {
      return jsonResponse({ ok: false, message: result.message }, result.status);
    }

    const workerLinked = Boolean(session.workerToken);
    return jsonResponse(
      {
        ok: true,
        message: workerLinked
          ? 'Kata sandi lokal berhasil diperbarui. Catatan: sinkronisasi kata sandi ke Cloudflare Worker D1 belum didukung endpoint Worker saat ini.'
          : 'Kata sandi akun berhasil diperbarui.',
        updatedAtIso: result.updatedAtIso,
        workerSynced: false,
        workerLinked,
      },
      200,
    );
  }

  return jsonResponse(
    { ok: false, message: 'Aksi akun tidak dikenali.' },
    400,
  );
}
