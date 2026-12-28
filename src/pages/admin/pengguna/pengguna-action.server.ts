import type { Route } from './+types/route';
import {
  createMitraPerusahaanWithWorkerSync,
  deleteAdminUserWithWorkerSync,
  deleteMitraPerusahaanWithWorkerSync,
  updateAdminUserWithWorkerSync,
  updateMitraPerusahaanWithWorkerSync,
} from '@/lib/cloudflare/admin-directory-client';
import {
  adminNoIndexHeaders,
  requireAdminAction,
} from '@/lib/keamanan/admin-route-guard';
import type { PeranAdmin } from '@/types/domain';

export async function penggunaRouteAction({ request }: Route.ActionArgs) {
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

  if (intent === 'update' || intent === 'edit') {
    const targetUserId = String(form.get('targetUserId') ?? '').trim();
    const mitraIdRaw = form.get('mitraId');
    const namaRaw = form.get('nama');
    const usernameRaw = form.get('username');
    const roleRaw = form.get('role');
    const aktifRaw = form.get('aktif');
    const gasUrlRaw = form.get('gasUrl');
    const passwordRaw = form.get('newPassword');

    const res = await updateAdminUserWithWorkerSync({
      request,
      session: gate.session,
      targetUserId,
      mitraId: mitraIdRaw !== null ? String(mitraIdRaw) : undefined,
      nama: namaRaw !== null ? String(namaRaw) : undefined,
      username: usernameRaw !== null ? String(usernameRaw) : undefined,
      role: roleRaw ? (String(roleRaw) as PeranAdmin) : undefined,
      aktif: aktifRaw !== null ? String(aktifRaw) === 'true' : undefined,
      gasUrl: gasUrlRaw !== null ? String(gasUrlRaw) : undefined,
      newPassword:
        passwordRaw !== null && String(passwordRaw).length > 0
          ? String(passwordRaw)
          : undefined,
    });
    return {
      ok: res.ok,
      intent,
      message: res.message,
    };
  }

  if (intent === 'delete') {
    const targetUserId = String(form.get('targetUserId') ?? '').trim();
    const res = await deleteAdminUserWithWorkerSync({
      request,
      session: gate.session,
      targetUserId,
    });
    return {
      ok: res.ok,
      intent,
      message: res.message,
    };
  }

  if (intent === 'mitra_create') {
    const res = await createMitraPerusahaanWithWorkerSync({
      request,
      session: gate.session,
      id: String(form.get('id') ?? ''),
      kodeMitra: String(form.get('kodeMitra') ?? ''),
      namaMitra: String(form.get('namaMitra') ?? ''),
      folderIdManagement: String(form.get('folderIdManagement') ?? ''),
      folderIdSales: String(form.get('folderIdSales') ?? ''),
      kotaNegara: String(form.get('kotaNegara') ?? ''),
      emailPerusahaan: String(form.get('emailPerusahaan') ?? ''),
      namaPic: String(form.get('namaPic') ?? ''),
      whatsappPic: String(form.get('whatsappPic') ?? ''),
      catatanUmum: String(form.get('catatanUmum') ?? ''),
    });
    return { ok: res.ok, intent, message: res.message };
  }

  if (intent === 'mitra_update') {
    const res = await updateMitraPerusahaanWithWorkerSync({
      request,
      session: gate.session,
      id: String(form.get('id') ?? ''),
      kodeMitra: String(form.get('kodeMitra') ?? ''),
      namaMitra: String(form.get('namaMitra') ?? ''),
      statusKerjasama: String(form.get('statusKerjasama') ?? 'aktif'),
      folderIdManagement: String(form.get('folderIdManagement') ?? ''),
      folderIdSales: String(form.get('folderIdSales') ?? ''),
      kotaNegara: String(form.get('kotaNegara') ?? ''),
      emailPerusahaan: String(form.get('emailPerusahaan') ?? ''),
      namaPic: String(form.get('namaPic') ?? ''),
      whatsappPic: String(form.get('whatsappPic') ?? ''),
      catatanUmum: String(form.get('catatanUmum') ?? ''),
    });
    return { ok: res.ok, intent, message: res.message };
  }

  if (intent === 'mitra_delete') {
    const res = await deleteMitraPerusahaanWithWorkerSync({
      request,
      session: gate.session,
      id: String(form.get('id') ?? ''),
    });
    return { ok: res.ok, intent, message: res.message };
  }

  return {
    ok: false,
    intent,
    message: 'Aksi manajemen pengguna tidak dikenali.',
  };
}
