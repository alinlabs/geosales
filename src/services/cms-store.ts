import crypto from 'node:crypto';
import {
  loadBeritaJson,
  loadLayananJson,
  loadPortofolioJson,
  loadTaksonomiBeritaJson,
} from '@/data/loader';
import {
  assertParameterizedSql,
  createD1ClientFromEnv,
  D1_STATEMENTS,
} from '@/lib/cloudflare/d1';
import {
  buildR2PresignedGetUrl,
  canRoleAccessR2Scope,
  generateRandomR2ObjectKey,
  readR2ConfigFromEnv,
  validateR2UploadCandidate,
  type BucketScope,
  type MediaObjectRecord,
} from '@/lib/cloudflare/r2';
import {
  assertAdminPermission,
  type VerifiedAdminSession,
} from '@/services/admin-auth';
import { recordAuditLog } from '@/services/audit-log';
import {
  canTransitionBeritaStatus,
  validatePublishReadiness,
} from '@/services/editorial-workflow';
import type { Berita, Portofolio, StatusPublikasi } from '@/types/domain';

interface StoredMediaItem extends MediaObjectRecord {
  devBytes?: Uint8Array;
}

const globalCmsStore = globalThis as unknown as {
  __gmgBeritaStore?: Berita[];
  __gmgPortofolioStore?: Portofolio[];
  __gmgMediaStore?: StoredMediaItem[];
};

function getBeritaStore(): Berita[] {
  if (!globalCmsStore.__gmgBeritaStore) {
    globalCmsStore.__gmgBeritaStore = [...loadBeritaJson()];
  }
  return globalCmsStore.__gmgBeritaStore;
}

function getPortofolioStore(): Portofolio[] {
  if (!globalCmsStore.__gmgPortofolioStore) {
    globalCmsStore.__gmgPortofolioStore = [...loadPortofolioJson()];
  }
  return globalCmsStore.__gmgPortofolioStore;
}

function getMediaStore(): StoredMediaItem[] {
  if (!globalCmsStore.__gmgMediaStore) {
    globalCmsStore.__gmgMediaStore = [];
  }
  return globalCmsStore.__gmgMediaStore;
}

export function slugifyText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function readBeritaFromCmsStore(): Berita[] {
  return getBeritaStore().map((item) => ({ ...item }));
}

export function readPortofolioFromCmsStore(): Portofolio[] {
  return getPortofolioStore().map((item) => ({ ...item }));
}

export async function listBeritaForAdmin(
  session: VerifiedAdminSession | null,
  filter?: { status?: string; search?: string },
): Promise<
  | { ok: true; items: Berita[] }
  | { ok: false; status: 401 | 403; message: string }
> {
  const perm = assertAdminPermission(session, 'berita:read');
  if (!perm.ok) return perm;

  const q = filter?.search?.trim().toLowerCase() ?? '';
  const st = filter?.status?.trim() ?? '';

  const items = getBeritaStore()
    .filter((item) => {
      if (st && item.status !== st) return false;
      if (
        q &&
        !item.judul.toLowerCase().includes(q) &&
        !item.slug.toLowerCase().includes(q) &&
        !item.kategori.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) =>
      (b.tanggalPembaruan ?? b.tanggalPublikasi ?? '').localeCompare(
        a.tanggalPembaruan ?? a.tanggalPublikasi ?? '',
      ),
    );

  return { ok: true, items };
}

export interface UpsertBeritaInput {
  id?: string;
  judul: string;
  slug?: string;
  ringkasan: string;
  isi: string;
  kategoriSlug: string;
  tags: string[];
  penulis: string;
  editor?: string | null;
  gambarUtamaUrl?: string | null;
  gambarAlt?: string | null;
  status: StatusPublikasi;
  tanggalKejadian?: string | null;
  tanggalPublikasi?: string | null;
  tanggalTerjadwal?: string | null;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl?: string | null;
}

export async function upsertBeritaFromAdmin(
  session: VerifiedAdminSession | null,
  input: UpsertBeritaInput,
): Promise<
  | { ok: true; artikel: Berita }
  | { ok: false; status: 400 | 401 | 403 | 404 | 409; message: string }
> {
  const store = getBeritaStore();
  const existing = input.id
    ? store.find((item) => item.id === input.id)
    : undefined;

  if (input.id && !existing) {
    return { ok: false, status: 404, message: 'Artikel tidak ditemukan.' };
  }

  const fromStatus: StatusPublikasi = existing?.status ?? 'draft';
  const targetStatus: StatusPublikasi = input.status;

  // Check baseline write permission first
  const writePerm = assertAdminPermission(session, 'berita:write_draft');
  if (!writePerm.ok) return writePerm;

  // Enforce transition & RBAC policy
  const taksonomi = loadTaksonomiBeritaJson();
  const kategori = taksonomi.kategori.find(
    (k) => k.slug === input.kategoriSlug.trim(),
  );
  if (!kategori) {
    return {
      ok: false,
      status: 400,
      message: 'Kategori berita tidak ditemukan dalam taksonomi aktif.',
    };
  }

  const normalizedSlug = slugifyText(input.slug?.trim() || input.judul);
  if (!normalizedSlug) {
    return {
      ok: false,
      status: 400,
      message: 'Slug URL tidak valid atau kosong.',
    };
  }

  const slugConflict = store.find(
    (item) => item.slug === normalizedSlug && item.id !== existing?.id,
  );
  if (slugConflict) {
    return {
      ok: false,
      status: 409,
      message: `Slug "${normalizedSlug}" sudah digunakan artikel lain.`,
    };
  }

  const candidate: Berita = {
    id: existing?.id ?? `brt_${crypto.randomUUID()}`,
    slug: normalizedSlug,
    slugLama: existing
      ? existing.slug !== normalizedSlug
        ? Array.from(new Set([...(existing.slugLama ?? []), existing.slug]))
        : existing.slugLama
      : undefined,
    judul: input.judul.trim(),
    ringkasan: input.ringkasan.trim(),
    isi: input.isi.trim(),
    kategori: kategori.nama,
    kategoriSlug: kategori.slug,
    tags: input.tags.map((t) => t.trim()).filter(Boolean),
    penulis: input.penulis.trim() || writePerm.session.user.nama,
    editor:
      input.editor?.trim() ||
      (targetStatus === 'published' || targetStatus === 'approved'
        ? writePerm.session.user.nama
        : existing?.editor ?? null),
    gambarUtamaUrl: input.gambarUtamaUrl?.trim() || null,
    gambarAlt: input.gambarAlt?.trim() || null,
    ogImageUrl: null,
    status: targetStatus,
    tanggalKejadian: input.tanggalKejadian?.trim() || null,
    tanggalPublikasi:
      targetStatus === 'published'
        ? input.tanggalPublikasi?.trim() ||
          existing?.tanggalPublikasi ||
          new Date().toISOString().slice(0, 10)
        : input.tanggalPublikasi?.trim() || existing?.tanggalPublikasi || null,
    tanggalTerjadwal:
      targetStatus === 'scheduled'
        ? input.tanggalTerjadwal?.trim() || null
        : null,
    tanggalPembaruan: existing ? new Date().toISOString().slice(0, 10) : null,
    seoTitle: input.seoTitle.trim() || input.judul.trim(),
    seoDescription: input.seoDescription.trim() || input.ringkasan.trim(),
    canonicalUrl: input.canonicalUrl?.trim() || null,
    referensiSumber: existing?.referensiSumber ?? [],
  };

  if (fromStatus !== targetStatus || targetStatus === 'published' || targetStatus === 'approved' || targetStatus === 'scheduled') {
    if (
      targetStatus === 'approved' ||
      targetStatus === 'scheduled' ||
      targetStatus === 'published' ||
      targetStatus === 'archived'
    ) {
      const pubPerm = assertAdminPermission(session, 'berita:publish');
      if (!pubPerm.ok) return pubPerm;
    }

    const transitionCheck = canTransitionBeritaStatus({
      peran: writePerm.session.user.role,
      dari: fromStatus,
      ke: targetStatus,
      artikel: candidate,
    });
    if (!transitionCheck.diizinkan) {
      return {
        ok: false,
        status: 403,
        message:
          transitionCheck.alasan ??
          'Perubahan status tidak diizinkan untuk peran akun Anda.',
      };
    }
  } else {
    const basicIssues = validatePublishReadiness(candidate, targetStatus);
    if (basicIssues.length > 0) {
      return { ok: false, status: 400, message: basicIssues.join(' ') };
    }
    if (!candidate.judul || !candidate.ringkasan || !candidate.isi) {
      return {
        ok: false,
        status: 400,
        message: 'Judul, ringkasan, dan isi artikel wajib diisi.',
      };
    }
  }

  // Optional parameterized Cloudflare D1 sync when configured
  const d1 = createD1ClientFromEnv();
  if (d1) {
    const nowIso = new Date().toISOString();
    const sqlParams = [
      candidate.id,
      candidate.slug,
      JSON.stringify(candidate.slugLama ?? []),
      candidate.judul,
      candidate.ringkasan,
      candidate.isi,
      candidate.kategori,
      candidate.kategoriSlug,
      candidate.penulis,
      candidate.editor,
      candidate.gambarUtamaUrl,
      candidate.gambarAlt,
      candidate.ogImageUrl ?? null,
      candidate.status,
      candidate.tanggalKejadian ?? null,
      candidate.tanggalPublikasi,
      candidate.tanggalTerjadwal ?? null,
      candidate.tanggalPembaruan,
      candidate.seoTitle,
      candidate.seoDescription,
      candidate.canonicalUrl,
      writePerm.session.user.id,
      writePerm.session.user.id,
      nowIso,
      nowIso,
    ];
    assertParameterizedSql(D1_STATEMENTS.upsertBerita, sqlParams);
    await d1.execute(D1_STATEMENTS.upsertBerita, sqlParams);
  }

  if (existing) {
    const idx = store.findIndex((item) => item.id === existing.id);
    store[idx] = candidate;
  } else {
    store.unshift(candidate);
  }

  recordAuditLog({
    actorUserId: writePerm.session.user.id,
    actorEmail: writePerm.session.user.email,
    actorRole: writePerm.session.user.role,
    action: existing ? 'PERBARUI_BERITA' : 'BUAT_BERITA',
    resourceType: 'berita',
    resourceId: candidate.id,
    detail: { status: candidate.status, slug: candidate.slug },
  });

  return { ok: true, artikel: candidate };
}

export async function deleteBeritaFromAdmin(
  session: VerifiedAdminSession | null,
  id: string,
): Promise<{ ok: true } | { ok: false; status: 401 | 403 | 404; message: string }> {
  const perm = assertAdminPermission(session, 'berita:publish');
  if (!perm.ok) return perm;

  const store = getBeritaStore();
  const idx = store.findIndex((item) => item.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, message: 'Artikel tidak ditemukan.' };
  }

  const d1 = createD1ClientFromEnv();
  if (d1) {
    assertParameterizedSql(D1_STATEMENTS.deleteBerita, [id]);
    await d1.execute(D1_STATEMENTS.deleteBerita, [id]);
  }

  const [removed] = store.splice(idx, 1);
  recordAuditLog({
    actorUserId: perm.session.user.id,
    actorEmail: perm.session.user.email,
    actorRole: perm.session.user.role,
    action: 'HAPUS_BERITA',
    resourceType: 'berita',
    resourceId: id,
    detail: { slug: removed?.slug ?? '' },
  });
  return { ok: true };
}

export async function listPortofolioForAdmin(
  session: VerifiedAdminSession | null,
  filter?: { status?: string; search?: string },
): Promise<
  | { ok: true; items: Portofolio[] }
  | { ok: false; status: 401 | 403; message: string }
> {
  const perm = assertAdminPermission(session, 'portofolio:read');
  if (!perm.ok) return perm;

  const q = filter?.search?.trim().toLowerCase() ?? '';
  const st = filter?.status?.trim() ?? '';

  const items = getPortofolioStore().filter((item) => {
    if (st && item.status !== st) return false;
    if (
      q &&
      !item.judul.toLowerCase().includes(q) &&
      !item.kategoriIndustri.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return { ok: true, items };
}

export interface UpsertPortofolioInput {
  id?: string;
  judul: string;
  slug?: string;
  layananSlug: string;
  kategoriIndustri: string;
  ringkasanKebutuhan: string;
  lingkupPekerjaan: string;
  hasilTerverifikasi: string;
  periode?: string | null;
  namaKlien?: string | null;
  izinPublikasi: boolean;
  gambarUtamaUrl?: string | null;
  gambarAlt?: string | null;
  status: StatusPublikasi;
  seoTitle: string;
  seoDescription: string;
}

export async function upsertPortofolioFromAdmin(
  session: VerifiedAdminSession | null,
  input: UpsertPortofolioInput,
): Promise<
  | { ok: true; portofolio: Portofolio }
  | { ok: false; status: 400 | 401 | 403 | 404 | 409; message: string }
> {
  const writePerm = assertAdminPermission(session, 'portofolio:write');
  if (!writePerm.ok) return writePerm;

  if (input.status === 'published' || input.izinPublikasi) {
    const pubPerm = assertAdminPermission(session, 'portofolio:publish');
    if (!pubPerm.ok) return pubPerm;
  }

  const layananList = loadLayananJson();
  if (!layananList.some((l) => l.slug === input.layananSlug.trim())) {
    return {
      ok: false,
      status: 400,
      message: 'Pilar layanan terkait portofolio tidak valid.',
    };
  }

  const store = getPortofolioStore();
  const existing = input.id
    ? store.find((item) => item.id === input.id)
    : undefined;
  if (input.id && !existing) {
    return { ok: false, status: 404, message: 'Portofolio tidak ditemukan.' };
  }

  const normalizedSlug = slugifyText(input.slug?.trim() || input.judul);
  if (!normalizedSlug) {
    return { ok: false, status: 400, message: 'Slug portofolio tidak valid.' };
  }

  if (
    store.some(
      (item) => item.slug === normalizedSlug && item.id !== existing?.id,
    )
  ) {
    return {
      ok: false,
      status: 409,
      message: `Slug "${normalizedSlug}" sudah dipakai entri portofolio lain.`,
    };
  }

  if (
    !input.judul.trim() ||
    !input.kategoriIndustri.trim() ||
    !input.ringkasanKebutuhan.trim() ||
    !input.lingkupPekerjaan.trim() ||
    !input.hasilTerverifikasi.trim()
  ) {
    return {
      ok: false,
      status: 400,
      message:
        'Judul, kategori industri, ringkasan kebutuhan, lingkup pekerjaan, dan hasil terverifikasi wajib diisi.',
    };
  }

  if (input.gambarUtamaUrl?.trim() && !input.gambarAlt?.trim()) {
    return {
      ok: false,
      status: 400,
      message: 'Gambar utama wajib memiliki teks alternatif (alt text).',
    };
  }

  const candidate: Portofolio = {
    id: existing?.id ?? `prt_${crypto.randomUUID()}`,
    slug: normalizedSlug,
    judul: input.judul.trim(),
    layananSlug: input.layananSlug.trim(),
    kategoriIndustri: input.kategoriIndustri.trim(),
    ringkasanKebutuhan: input.ringkasanKebutuhan.trim(),
    lingkupPekerjaan: input.lingkupPekerjaan.trim(),
    hasilTerverifikasi: input.hasilTerverifikasi.trim(),
    periode: input.periode?.trim() || null,
    namaKlien: input.namaKlien?.trim() || null,
    izinPublikasi: Boolean(input.izinPublikasi),
    gambarUtamaUrl: input.gambarUtamaUrl?.trim() || null,
    gambarAlt: input.gambarAlt?.trim() || null,
    status: input.status,
    seoTitle: input.seoTitle.trim() || `${input.judul.trim()} — Portofolio GMG`,
    seoDescription:
      input.seoDescription.trim() || input.ringkasanKebutuhan.trim(),
  };

  const d1 = createD1ClientFromEnv();
  if (d1) {
    const nowIso = new Date().toISOString();
    const sqlParams = [
      candidate.id,
      candidate.slug,
      candidate.judul,
      candidate.layananSlug,
      candidate.kategoriIndustri,
      candidate.ringkasanKebutuhan,
      candidate.lingkupPekerjaan,
      candidate.hasilTerverifikasi,
      candidate.periode,
      candidate.namaKlien,
      candidate.izinPublikasi ? 1 : 0,
      candidate.gambarUtamaUrl,
      candidate.gambarAlt,
      candidate.status,
      candidate.seoTitle,
      candidate.seoDescription,
      nowIso,
    ];
    assertParameterizedSql(D1_STATEMENTS.upsertPortofolio, sqlParams);
    await d1.execute(D1_STATEMENTS.upsertPortofolio, sqlParams);
  }

  if (existing) {
    const idx = store.findIndex((item) => item.id === existing.id);
    store[idx] = candidate;
  } else {
    store.unshift(candidate);
  }

  recordAuditLog({
    actorUserId: writePerm.session.user.id,
    actorEmail: writePerm.session.user.email,
    actorRole: writePerm.session.user.role,
    action: existing ? 'PERBARUI_PORTOFOLIO' : 'BUAT_PORTOFOLIO',
    resourceType: 'portofolio',
    resourceId: candidate.id,
    detail: {
      status: candidate.status,
      izinPublikasi: candidate.izinPublikasi,
    },
  });

  return { ok: true, portofolio: candidate };
}

export async function deletePortofolioFromAdmin(
  session: VerifiedAdminSession | null,
  id: string,
): Promise<{ ok: true } | { ok: false; status: 401 | 403 | 404; message: string }> {
  const perm = assertAdminPermission(session, 'portofolio:publish');
  if (!perm.ok) return perm;

  const store = getPortofolioStore();
  const idx = store.findIndex((item) => item.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, message: 'Portofolio tidak ditemukan.' };
  }

  const d1 = createD1ClientFromEnv();
  if (d1) {
    assertParameterizedSql(D1_STATEMENTS.deletePortofolio, [id]);
    await d1.execute(D1_STATEMENTS.deletePortofolio, [id]);
  }

  const [removed] = store.splice(idx, 1);
  recordAuditLog({
    actorUserId: perm.session.user.id,
    actorEmail: perm.session.user.email,
    actorRole: perm.session.user.role,
    action: 'HAPUS_PORTOFOLIO',
    resourceType: 'portofolio',
    resourceId: id,
    detail: { slug: removed?.slug ?? '' },
  });
  return { ok: true };
}

export async function uploadMediaFromAdmin(params: {
  session: VerifiedAdminSession | null;
  scope: BucketScope;
  originalName: string;
  declaredMime: string;
  altText: string;
  bytes: Uint8Array;
}): Promise<
  | { ok: true; media: MediaObjectRecord }
  | { ok: false; status: 400 | 401 | 403; message: string }
> {
  if (!params.session) {
    return {
      ok: false,
      status: 401,
      message: 'Autentikasi diperlukan untuk mengunggah berkas.',
    };
  }

  if (!canRoleAccessR2Scope(params.session.user.role, params.scope, 'write')) {
    return {
      ok: false,
      status: 403,
      message: `Peran "${params.session.user.role}" tidak diizinkan menulis ke bucket ${params.scope}.`,
    };
  }

  const validated = validateR2UploadCandidate({
    scope: params.scope,
    declaredMime: params.declaredMime,
    bytes: params.bytes,
  });
  if (!validated.ok || !validated.mimeType || !validated.extension) {
    return {
      ok: false,
      status: 400,
      message: validated.error ?? 'Berkas unggahan tidak valid.',
    };
  }

  const objectKey = generateRandomR2ObjectKey(params.scope, validated.extension);
  const r2Cfg = readR2ConfigFromEnv();
  const id = `med_${crypto.randomUUID()}`;

  const publicUrl =
    params.scope === 'public'
      ? r2Cfg?.publicBaseUrl
        ? `${r2Cfg.publicBaseUrl}/${objectKey}`
        : `/api/admin/media/${id}`
      : null;

  const record: StoredMediaItem = {
    id,
    bucketScope: params.scope,
    objectKey,
    originalName: params.originalName.slice(0, 120),
    mimeType: validated.mimeType,
    byteSize: params.bytes.byteLength,
    altText: params.altText.trim(),
    uploadedBy: params.session.user.id,
    createdAtIso: new Date().toISOString(),
    storageBackend: r2Cfg ? 'cloudflare_r2' : 'development_memory',
    publicUrl,
    devBytes: params.bytes,
  };

  const d1 = createD1ClientFromEnv();
  if (d1) {
    const sqlParams = [
      record.id,
      record.bucketScope,
      record.objectKey,
      record.originalName,
      record.mimeType,
      record.byteSize,
      record.altText,
      record.uploadedBy,
      record.createdAtIso,
    ];
    assertParameterizedSql(D1_STATEMENTS.insertMedia, sqlParams);
    await d1.execute(D1_STATEMENTS.insertMedia, sqlParams);
  }

  getMediaStore().unshift(record);

  recordAuditLog({
    actorUserId: params.session.user.id,
    actorEmail: params.session.user.email,
    actorRole: params.session.user.role,
    action: 'UNGGAH_MEDIA',
    resourceType: 'media',
    resourceId: record.id,
    detail: { scope: params.scope, mimeType: record.mimeType },
  });

  const { devBytes: _omit, ...publicRecord } = record;
  return { ok: true, media: publicRecord };
}

export async function listMediaForAdmin(
  session: VerifiedAdminSession | null,
): Promise<
  | { ok: true; items: MediaObjectRecord[] }
  | { ok: false; status: 401 | 403; message: string }
> {
  const perm = assertAdminPermission(session, 'media:read_public');
  if (!perm.ok) return perm;

  const canSeePrivate = canRoleAccessR2Scope(
    perm.session.user.role,
    'private',
    'read',
  );

  const items = getMediaStore()
    .filter((item) => item.bucketScope === 'public' || canSeePrivate)
    .map(({ devBytes: _omit, ...rest }) => rest);

  return { ok: true, items };
}

export async function resolveMediaAccessForAdmin(
  session: VerifiedAdminSession | null,
  mediaId: string,
): Promise<
  | {
      ok: true;
      media: MediaObjectRecord;
      presignedUrl: string | null;
      bytes?: Uint8Array;
    }
  | { ok: false; status: 401 | 403 | 404; message: string }
> {
  if (!session) {
    return {
      ok: false,
      status: 401,
      message: 'Autentikasi diperlukan untuk mengakses berkas.',
    };
  }

  const found = getMediaStore().find((item) => item.id === mediaId);
  if (!found) {
    return { ok: false, status: 404, message: 'Media tidak ditemukan.' };
  }

  if (
    !canRoleAccessR2Scope(session.user.role, found.bucketScope, 'read')
  ) {
    return {
      ok: false,
      status: 403,
      message: 'Akses ditolak: Anda tidak berwenang membuka berkas bucket privat.',
    };
  }

  const r2Cfg = readR2ConfigFromEnv();
  const { devBytes, ...cleanMeta } = found;
  if (r2Cfg) {
    const bucket =
      found.bucketScope === 'public'
        ? r2Cfg.publicBucket
        : r2Cfg.privateBucket;
    const presignedUrl = buildR2PresignedGetUrl({
      config: r2Cfg,
      bucketName: bucket,
      objectKey: found.objectKey,
      expiresInSeconds: 120,
    });
    return { ok: true, media: cleanMeta, presignedUrl };
  }

  return {
    ok: true,
    media: cleanMeta,
    presignedUrl: null,
    bytes: devBytes,
  };
}

export function resetCmsStoreForTest(): void {
  globalCmsStore.__gmgBeritaStore = undefined;
  globalCmsStore.__gmgPortofolioStore = undefined;
  globalCmsStore.__gmgMediaStore = undefined;
}
