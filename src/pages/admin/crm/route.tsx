import { redirect } from 'react-router';
import type { Route } from './+types/route';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminAction,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { upsertCrmRecordFromAdmin } from '@/services/blueprint-portal-store';
import { parseCoordinatePair } from '@/services/geomarketing-logic';
import type {
  BlueprintDivisiId,
  CrmKategoriRecord,
  CrmRecord,
  SkemaKomersialId,
} from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Mengalihkan ke Database...');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  requireAdminLoader(request, 'crm:read_own');
  return redirect('/admin/database?tab=klien', {
    headers: adminNoIndexHeaders(),
  });
}

export async function action({ request }: Route.ActionArgs) {
  const gate = requireAdminAction(request, 'crm:write');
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
  const rawLat = String(form.get('latitude') ?? '').trim();
  const rawLng = String(form.get('longitude') ?? '').trim();

  let parsedCoords: { latitude: number; longitude: number } | undefined;
  if (rawLat || rawLng) {
    const coordCheck = parseCoordinatePair(rawLat, rawLng);
    if (!coordCheck.ok) {
      return {
        ok: false,
        message: coordCheck.message,
      };
    }
    parsedCoords = {
      latitude: coordCheck.latitude,
      longitude: coordCheck.longitude,
    };
  }

  const res = upsertCrmRecordFromAdmin(gate.session, {
    id: String(form.get('id') ?? '').trim() || undefined,
    kategori: String(
      form.get('kategori') ?? 'lead',
    ) as CrmKategoriRecord,
    namaEntitas: String(form.get('namaEntitas') ?? ''),
    industri: String(form.get('industri') ?? ''),
    kotaProvinsi: String(form.get('kotaProvinsi') ?? ''),
    kontakPic: String(form.get('kontakPic') ?? ''),
    divisiMinat: String(
      form.get('divisiMinat') ?? 'gmg_technology',
    ) as BlueprintDivisiId,
    skemaMinat: String(
      form.get('skemaMinat') ?? 'jual_putus_tender',
    ) as SkemaKomersialId,
    statusPipeline: String(
      form.get('statusPipeline') ?? 'prospek_baru',
    ) as CrmRecord['statusPipeline'],
    estimasiNilaiJutaRp: Number(form.get('estimasiNilaiJutaRp') ?? 0),
    historyKerjasama: String(form.get('historyKerjasama') ?? ''),
    isPerusahaanBesar: form.get('isPerusahaanBesar') === 'on',
    apnNote: String(form.get('apnNote') ?? ''),
    dukunganMitra: String(form.get('dukunganMitra') ?? ''),
    ...(parsedCoords ?? {}),
  });

  return {
    ok: res.ok,
    message: res.ok
      ? `Data prospek "${res.record.namaEntitas}" berhasil disimpan.`
      : res.message,
  };
}

export default function AdminCrmRedirectPage() {
  return null;
}
