import {
  canPerformAdminAction,
  isValidAdminRole,
  type AdminPermissionAction,
  type AdminUserPublic,
} from './admin-permissions.ts';
import { validateGoogleAppsScriptUrl } from '../utilitas/google-workspace.ts';
import type { PeranAdmin } from '../../types/domain.ts';

export interface AuditLogViewEntry {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: PeranAdmin | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  detail: Record<string, string | number | boolean | null>;
  createdAtIso: string;
  source?: 'worker_d1' | 'lokal';
}

export interface AdminUserDirectoryEntry extends AdminUserPublic {
  updatedAtIso?: string;
  source?: 'worker_d1' | 'lokal';
}

export type AuditActionCategory =
  | 'auth'
  | 'akses'
  | 'data'
  | 'sistem'
  | 'lainnya';

export const SENSITIVE_AUDIT_KEY_PATTERN =
  /password|passcode|kata_sandi|token|secret|authorization|cookie|hash/i;

export function sanitizeAuditDetailRecord(
  rawDetail?: Record<string, unknown> | null,
): Record<string, string | number | boolean | null> {
  if (!rawDetail || typeof rawDetail !== 'object') return {};
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, val] of Object.entries(rawDetail)) {
    if (SENSITIVE_AUDIT_KEY_PATTERN.test(key)) {
      continue;
    }
    if (
      val === null ||
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean'
    ) {
      clean[key] =
        typeof val === 'string' && val.length > 200 ? val.slice(0, 200) : val;
    } else if (Array.isArray(val)) {
      const joined = val
        .filter(
          (item) =>
            typeof item === 'string' ||
            typeof item === 'number' ||
            typeof item === 'boolean',
        )
        .map(String)
        .join(', ');
      if (joined) {
        clean[key] = joined.length > 200 ? joined.slice(0, 200) : joined;
      }
    }
  }
  return clean;
}

export function normalizeWorkerAuditLogRow(
  raw: unknown,
): AuditLogViewEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : '';
  const action =
    typeof row.aksi === 'string' && row.aksi.trim()
      ? row.aksi.trim()
      : typeof row.action === 'string' && row.action.trim()
        ? row.action.trim()
        : '';
  if (!id || !action) return null;

  let parsedDetail: Record<string, unknown> | null = null;
  const rawDetailJson = row.detail_json ?? row.detail;
  if (typeof rawDetailJson === 'string' && rawDetailJson.trim()) {
    try {
      const parsed = JSON.parse(rawDetailJson) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedDetail = parsed as Record<string, unknown>;
      }
    } catch {
      parsedDetail = { ringkasan: rawDetailJson.slice(0, 200) };
    }
  } else if (
    rawDetailJson &&
    typeof rawDetailJson === 'object' &&
    !Array.isArray(rawDetailJson)
  ) {
    parsedDetail = rawDetailJson as Record<string, unknown>;
  }

  const rawRole = row.peran_pelaku ?? row.actorRole;
  const actorRole: PeranAdmin | null = isValidAdminRole(rawRole)
    ? rawRole
    : null;

  const rawCreated = row.dibuat_pada ?? row.createdAtIso;
  const createdAtIso =
    typeof rawCreated === 'string' && !Number.isNaN(Date.parse(rawCreated))
      ? rawCreated
      : new Date().toISOString();

  const actorUserId =
    typeof row.id_pelaku === 'string' && row.id_pelaku.trim()
      ? row.id_pelaku.trim()
      : typeof row.actorUserId === 'string' && row.actorUserId.trim()
        ? row.actorUserId.trim()
        : null;

  const actorEmail =
    typeof row.email_pelaku === 'string' && row.email_pelaku.trim()
      ? row.email_pelaku.trim().toLowerCase()
      : typeof row.actorEmail === 'string' && row.actorEmail.trim()
        ? row.actorEmail.trim().toLowerCase()
        : null;

  const resourceType =
    typeof row.jenis_sumber_daya === 'string' && row.jenis_sumber_daya.trim()
      ? row.jenis_sumber_daya.trim()
      : typeof row.resourceType === 'string' && row.resourceType.trim()
        ? row.resourceType.trim()
        : 'sistem';

  const resourceId =
    typeof row.id_sumber_daya === 'string' && row.id_sumber_daya.trim()
      ? row.id_sumber_daya.trim()
      : typeof row.resourceId === 'string' && row.resourceId.trim()
        ? row.resourceId.trim()
        : null;

  return {
    id,
    actorUserId,
    actorEmail,
    actorRole,
    action,
    resourceType,
    resourceId,
    detail: sanitizeAuditDetailRecord(parsedDetail),
    createdAtIso,
    source: 'worker_d1',
  };
}

export function mergeAuditLogs(
  primary: readonly AuditLogViewEntry[],
  secondary: readonly AuditLogViewEntry[],
  limit = 200,
): AuditLogViewEntry[] {
  const byId = new Map<string, AuditLogViewEntry>();
  for (const item of primary) {
    if (!item?.id) continue;
    byId.set(item.id, item);
  }
  for (const item of secondary) {
    if (!item?.id || byId.has(item.id)) continue;
    byId.set(item.id, item);
  }
  const merged = Array.from(byId.values());
  merged.sort((a, b) => {
    const tA = Date.parse(a.createdAtIso);
    const tB = Date.parse(b.createdAtIso);
    const validA = Number.isNaN(tA) ? 0 : tA;
    const validB = Number.isNaN(tB) ? 0 : tB;
    return validB - validA;
  });
  return merged.slice(0, Math.max(1, limit));
}

export function classifyAuditLogEntry(
  entry: Pick<AuditLogViewEntry, 'action' | 'resourceType'>,
): AuditActionCategory {
  const action = entry.action.toLowerCase();
  const resource = entry.resourceType.toLowerCase();

  if (
    action.includes('login') ||
    action.includes('logout') ||
    action.includes('masuk') ||
    action.includes('keluar') ||
    action.includes('sandi') ||
    action.includes('bootstrap') ||
    resource.includes('sesi')
  ) {
    return 'auth';
  }
  if (
    action.includes('peran') ||
    action.includes('pengguna') ||
    action.includes('profil') ||
    resource === 'pengguna' ||
    resource === 'pengguna_admin'
  ) {
    return 'akses';
  }
  if (action.includes('sinkron') || resource.includes('d1_sync')) {
    return 'sistem';
  }
  if (
    action.includes('tambah') ||
    action.includes('ubah') ||
    action.includes('hapus') ||
    action.includes('create') ||
    action.includes('update') ||
    action.includes('delete') ||
    action.includes('upload') ||
    action.includes('unggah') ||
    action.includes('publikasi')
  ) {
    return 'data';
  }
  return 'lainnya';
}

export interface AuditActionMeta {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'info' | 'default';
  category: AuditActionCategory;
}

const KNOWN_ACTION_META: Record<string, Omit<AuditActionMeta, 'category'>> = {
  LOGIN_BERHASIL: { label: 'Login Berhasil', tone: 'success' },
  masuk: { label: 'Login Berhasil', tone: 'success' },
  LOGIN_GAGAL: { label: 'Login Gagal', tone: 'danger' },
  LOGOUT: { label: 'Keluar Sesi', tone: 'default' },
  keluar: { label: 'Keluar Sesi', tone: 'default' },
  BOOTSTRAP_SUPER_ADMIN: { label: 'Aktivasi Super Admin', tone: 'info' },
  TAMBAH_PENGGUNA_ADMIN: { label: 'Tambah Pengguna', tone: 'success' },
  UBAH_PERAN_PENGGUNA: { label: 'Ubah Peran / Status', tone: 'warning' },
  UBAH_PROFIL_PENGGUNA: { label: 'Ubah Profil Pengguna', tone: 'warning' },
  HAPUS_PENGGUNA_ADMIN: { label: 'Hapus Pengguna', tone: 'danger' },
  UBAH_PROFIL_SENDIRI: { label: 'Ubah Profil Sendiri', tone: 'info' },
  GANTI_SANDI_BERHASIL: { label: 'Ganti Kata Sandi', tone: 'success' },
  GANTI_SANDI_GAGAL: { label: 'Ganti Sandi Gagal', tone: 'danger' },
  tambah: { label: 'Tambah Data', tone: 'success' },
  ubah: { label: 'Ubah Data', tone: 'warning' },
  hapus: { label: 'Hapus Data', tone: 'danger' },
  sinkron_batch: { label: 'Sinkronisasi Batch D1', tone: 'info' },
};

export function formatAuditActionMeta(
  entry: Pick<AuditLogViewEntry, 'action' | 'resourceType'>,
): AuditActionMeta {
  const category = classifyAuditLogEntry(entry);
  const exact =
    KNOWN_ACTION_META[entry.action] ??
    KNOWN_ACTION_META[entry.action.toLowerCase()];
  if (exact) {
    return { ...exact, category };
  }
  const lower = entry.action.toLowerCase();
  const tone: AuditActionMeta['tone'] =
    lower.includes('gagal') || lower.includes('hapus') || lower.includes('error')
      ? 'danger'
      : lower.includes('ubah') || lower.includes('edit') || lower.includes('peran')
        ? 'warning'
        : lower.includes('tambah') || lower.includes('berhasil') || lower.includes('unggah')
          ? 'success'
          : 'info';
  const label = entry.action
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { label: label || entry.action, tone, category };
}

export function formatAuditResourceLabel(resourceType: string): string {
  const key = resourceType.trim().toLowerCase();
  const map: Record<string, string> = {
    sesi_admin: 'Sesi Admin',
    pengguna_admin: 'Pengguna & Peran',
    pengguna: 'Pengguna & Peran',
    d1_sync: 'Sinkronisasi D1',
    pencapaian: 'Milestone',
    keuangan: 'Keuangan',
    rencana_anggaran: 'Rencana Anggaran',
    catatan: 'Catatan',
    dokumen_gdrive: 'Dokumen G-Drive',
    legalitas: 'Legalitas',
    klien: 'Database Klien',
    mitra: 'Database Mitra',
    layanan_pelanggan: 'Layanan Pelanggan',
    berita: 'Berita',
    portofolio: 'Portofolio',
    media: 'Media R2',
  };
  return (
    map[key] ??
    resourceType
      .replace(/[_-]+/g, ' ')
      .trim()
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

function escapeCsvCell(raw: unknown): string {
  let str = raw === null || raw === undefined ? '' : String(raw);
  // Protect spreadsheets from formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAuditLogCsv(
  entries: readonly AuditLogViewEntry[],
  options?: { delimiter?: ',' | ';' },
): string {
  const delimiter = options?.delimiter ?? ',';
  const headers = [
    'ID',
    'Waktu ISO',
    'Email Aktor',
    'Peran Aktor',
    'Aksi',
    'Sumber Daya',
    'ID Sumber Daya',
    'Detail',
    'Sumber Log',
  ];
  const lines = [headers.map(escapeCsvCell).join(delimiter)];
  for (const item of entries) {
    const detailStr =
      Object.keys(item.detail).length > 0 ? JSON.stringify(item.detail) : '';
    lines.push(
      [
        item.id,
        item.createdAtIso,
        item.actorEmail ?? 'Anonim',
        item.actorRole ?? '',
        item.action,
        item.resourceType,
        item.resourceId ?? '',
        detailStr,
        item.source ?? 'lokal',
      ]
        .map((val) => {
          let str = val === null || val === undefined ? '' : String(val);
          if (/^[=+\-@\t\r]/.test(str)) {
            str = `'${str}`;
          }
          if (delimiter === ';') {
            if (/[";\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
            return str;
          }
          if (/[",\r\n]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        })
        .join(delimiter),
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export async function buildAuditLogWorkbookBuffer(
  entries: readonly AuditLogViewEntry[],
): Promise<ArrayBuffer> {
  const {
    GMG_EXCEL_THEME,
    addPanduanWorksheet,
    addStyledWorksheet,
    loadExcelJs,
  } = await import('@/lib/utilitas/spreadsheet-io');
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  const kategoriLabelMap: Record<AuditActionCategory, string> = {
    auth: 'Autentikasi & Sesi',
    akses: 'Pengguna & Akses',
    data: 'Mutasi Data',
    sistem: 'Sinkronisasi & Sistem',
    lainnya: 'Lainnya',
  };

  const rows = entries.map((item, idx) => {
    const meta = formatAuditActionMeta(item);
    const cat = classifyAuditLogEntry(item);
    const detailPairs = Object.entries(item.detail)
      .map(([k, v]) => `${k}: ${v === null ? '—' : String(v)}`)
      .join(' | ');
    const roleLabel = item.actorRole ? getRoleMeta(item.actorRole).shortLabel : '';
    const waktuWib = (() => {
      try {
        return new Date(item.createdAtIso).toLocaleString('id-ID', {
          timeZone: 'Asia/Jakarta',
          year: 'numeric',
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
      } catch {
        return item.createdAtIso;
      }
    })();

    return {
      no: idx + 1,
      id: item.id,
      waktuWib,
      createdAtIso: item.createdAtIso,
      actorEmail: item.actorEmail ?? 'Anonim',
      actorRole: roleLabel,
      kategori: kategoriLabelMap[cat],
      actionLabel: meta.label,
      actionCode: item.action,
      resourceLabel: formatAuditResourceLabel(item.resourceType),
      resourceType: item.resourceType,
      resourceId: item.resourceId ?? '',
      detailReadable: detailPairs,
      detailJson:
        Object.keys(item.detail).length > 0 ? JSON.stringify(item.detail) : '',
      source: item.source ?? 'lokal',
    };
  });

  addStyledWorksheet(workbook, {
    name: 'Audit Log',
    tabColor: 'FF2E6F95',
    columns: [
      { header: 'No', key: 'no', width: 6, minWidth: 5, kind: 'int', align: 'center' },
      { header: 'ID Audit', key: 'id', width: 22, kind: 'text' },
      { header: 'Waktu (WIB)', key: 'waktuWib', width: 22, kind: 'date' },
      { header: 'Waktu ISO', key: 'createdAtIso', width: 25, kind: 'date' },
      { header: 'Email Aktor', key: 'actorEmail', width: 26, kind: 'text' },
      { header: 'Peran Aktor', key: 'actorRole', width: 15, kind: 'text' },
      { header: 'Kategori', key: 'kategori', width: 22, kind: 'text' },
      { header: 'Label Aksi', key: 'actionLabel', width: 26, kind: 'text' },
      { header: 'Kode Aksi', key: 'actionCode', width: 24, kind: 'text' },
      { header: 'Sumber Daya', key: 'resourceLabel', width: 20, kind: 'text' },
      { header: 'Kode Sumber Daya', key: 'resourceType', width: 19, kind: 'text' },
      { header: 'ID Sumber Daya', key: 'resourceId', width: 22, kind: 'text' },
      { header: 'Ringkasan Detail', key: 'detailReadable', width: 42, kind: 'text', wrap: true },
      { header: 'Detail JSON', key: 'detailJson', width: 38, kind: 'text', wrap: true },
      { header: 'Sumber Log', key: 'source', width: 14, kind: 'text', align: 'center' },
    ],
    rows,
    showGroupBanner: false,
  });

  const lastRow = Math.max(2, entries.length + 1);
  addPanduanWorksheet(
    workbook,
    'Ringkasan Audit',
    'PT Galaksi Mitra Gemilang (GMG) — Ringkasan Audit Log',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · ${entries.length} rekaman aktivitas.`,
    [
      {
        title: 'RINGKASAN BERDASARKAN KATEGORI',
        headers: ['Kategori', 'Jumlah'],
        rows: [
          ['Total Aktivitas', { formula: `COUNTA('Audit Log'!B2:B${lastRow})`, result: entries.length }],
          ['Autentikasi & Sesi', { formula: `COUNTIF('Audit Log'!G2:G${lastRow},"Autentikasi & Sesi")`, result: rows.filter((r) => r.kategori === 'Autentikasi & Sesi').length }],
          ['Pengguna & Akses', { formula: `COUNTIF('Audit Log'!G2:G${lastRow},"Pengguna & Akses")`, result: rows.filter((r) => r.kategori === 'Pengguna & Akses').length }],
          ['Mutasi Data', { formula: `COUNTIF('Audit Log'!G2:G${lastRow},"Mutasi Data")`, result: rows.filter((r) => r.kategori === 'Mutasi Data').length }],
          ['Sinkronisasi & Sistem', { formula: `COUNTIF('Audit Log'!G2:G${lastRow},"Sinkronisasi & Sistem")`, result: rows.filter((r) => r.kategori === 'Sinkronisasi & Sistem').length }],
          ['Lainnya', { formula: `COUNTIF('Audit Log'!G2:G${lastRow},"Lainnya")`, result: rows.filter((r) => r.kategori === 'Lainnya').length }],
        ],
        colWidths: [34, 20, 40, 20],
      },
      {
        title: 'RINGKASAN BERDASARKAN PERAN AKTOR',
        headers: ['Peran', 'Jumlah'],
        rows: (['Super Admin', 'Admin', 'Editor', 'Viewer'] as const).map((label) => [
          label,
          {
            formula: `COUNTIF('Audit Log'!F2:F${lastRow},"${label}")`,
            result: rows.filter((r) => r.actorRole === label).length,
          },
        ]),
      },
    ],
  );

  // Keep reference to avoid unused import warnings if tree-shaken
  void GMG_EXCEL_THEME;

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export function normalizeWorkerUserRow(
  raw: unknown,
): AdminUserDirectoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : '';
  const email =
    typeof row.email === 'string' && row.email.trim()
      ? row.email.trim().toLowerCase()
      : '';
  const roleRaw = row.peran ?? row.role;
  if (!id || !email || !isValidAdminRole(roleRaw)) return null;

  const nama =
    typeof row.nama_lengkap === 'string' && row.nama_lengkap.trim()
      ? row.nama_lengkap.trim()
      : typeof row.nama === 'string' && row.nama.trim()
        ? row.nama.trim()
        : email;

  const aktifRaw = row.aktif;
  const aktif =
    typeof aktifRaw === 'boolean'
      ? aktifRaw
      : Number(aktifRaw ?? 0) === 1;

  const createdRaw = row.dibuat_pada ?? row.createdAtIso;
  const createdAtIso =
    typeof createdRaw === 'string' && !Number.isNaN(Date.parse(createdRaw))
      ? createdRaw
      : new Date().toISOString();

  const updatedRaw = row.diperbarui_pada ?? row.updatedAtIso;
  const updatedAtIso =
    typeof updatedRaw === 'string' && !Number.isNaN(Date.parse(updatedRaw))
      ? updatedRaw
      : undefined;

  const rawUsername =
    typeof row.username === 'string' && row.username.trim()
      ? row.username.trim().replace(/^@+/, '').toLowerCase()
      : typeof row.nama_pengguna === 'string' && row.nama_pengguna.trim()
        ? row.nama_pengguna.trim().replace(/^@+/, '').toLowerCase()
        : undefined;

  const rawGasUrl =
    row.gas_url ?? row.gasUrl ?? row.apps_script_url ?? row.appsScriptUrl;
  const gasUrl = validateGoogleAppsScriptUrl(rawGasUrl);

  const mitraId =
    typeof row.mitra_id === 'string' && row.mitra_id.trim()
      ? row.mitra_id.trim()
      : typeof row.mitraId === 'string' && row.mitraId.trim()
        ? row.mitraId.trim()
        : undefined;
  const namaMitra =
    typeof row.nama_mitra === 'string' && row.nama_mitra.trim()
      ? row.nama_mitra.trim()
      : typeof row.namaMitra === 'string' && row.namaMitra.trim()
        ? row.namaMitra.trim()
        : undefined;
  const kodeMitra =
    typeof row.kode_mitra === 'string' && row.kode_mitra.trim()
      ? row.kode_mitra.trim()
      : typeof row.kodeMitra === 'string' && row.kodeMitra.trim()
        ? row.kodeMitra.trim()
        : undefined;
  const folderIdManagement =
    typeof row.folder_id_management === 'string' && row.folder_id_management.trim()
      ? row.folder_id_management.trim()
      : typeof row.folderIdManagement === 'string' && row.folderIdManagement.trim()
        ? row.folderIdManagement.trim()
        : undefined;
  const folderIdSales =
    typeof row.folder_id_sales === 'string' && row.folder_id_sales.trim()
      ? row.folder_id_sales.trim()
      : typeof row.folderIdSales === 'string' && row.folderIdSales.trim()
        ? row.folderIdSales.trim()
        : undefined;

  return {
    id,
    ...(mitraId ? { mitraId } : {}),
    ...(namaMitra ? { namaMitra } : {}),
    ...(kodeMitra ? { kodeMitra } : {}),
    ...(folderIdManagement ? { folderIdManagement } : {}),
    ...(folderIdSales ? { folderIdSales } : {}),
    email,
    ...(rawUsername ? { username: rawUsername } : {}),
    nama,
    role: roleRaw,
    aktif,
    ...(gasUrl ? { gasUrl } : {}),
    createdAtIso,
    ...(updatedAtIso ? { updatedAtIso } : {}),
    source: 'worker_d1',
  };
}

export function mergeAdminUsers(
  remoteUsers: readonly AdminUserDirectoryEntry[],
  localUsers: readonly AdminUserDirectoryEntry[],
): AdminUserDirectoryEntry[] {
  const byEmail = new Map<string, AdminUserDirectoryEntry>();
  const usedIds = new Set<string>();
  for (const user of remoteUsers) {
    byEmail.set(user.email.toLowerCase(), { ...user, source: 'worker_d1' });
    usedIds.add(user.id);
  }
  for (const user of localUsers) {
    const key = user.email.toLowerCase();
    const existing = byEmail.get(key);
    if (!existing) {
      const safeId = usedIds.has(user.id) ? `${user.id}__lokal` : user.id;
      usedIds.add(safeId);
      byEmail.set(key, { ...user, id: safeId, source: user.source ?? 'lokal' });
    } else if (!existing.gasUrl && user.gasUrl) {
      byEmail.set(key, { ...existing, gasUrl: user.gasUrl });
    }
  }
  const merged = Array.from(byEmail.values());
  merged.sort((a, b) => {
    const roleOrder: Record<PeranAdmin, number> = {
      developer: 0,
      super_admin: 1,
      admin: 2,
      editor: 3,
      sales: 4,
      viewer: 5,
    };
    const rDiff = roleOrder[a.role] - roleOrder[b.role];
    if (rDiff !== 0) return rDiff;
    return a.nama.localeCompare(b.nama, 'id');
  });
  return merged;
}

export interface RoleMetadataItem {
  role: PeranAdmin;
  label: string;
  shortLabel: string;
  description: string;
  badgeVariant: 'warning' | 'accent' | 'success' | 'default';
}

export const ROLE_METADATA: readonly RoleMetadataItem[] = [
  {
    role: 'super_admin',
    label: 'Direktur / Manajemen Utama',
    shortLabel: 'Manajemen',
    description:
      'Akses penuh portal Manajemen: monitoring & rute sales, keuangan, pengguna & peran, pengaturan sistem, serta audit log.',
    badgeVariant: 'warning',
  },
  {
    role: 'admin',
    label: 'Manajemen',
    shortLabel: 'Manajemen',
    description:
      'Akses operasional & pengawasan Manajemen: monitoring kunjungan & sales route, keuangan, publikasi konten, serta audit log.',
    badgeVariant: 'accent',
  },
  {
    role: 'editor',
    label: 'Editor',
    shortLabel: 'Editor',
    description:
      'Dapat membuat dan mengubah catatan, dokumen, data CRM, serta draf konten tanpa hak keuangan atau manajemen sistem.',
    badgeVariant: 'success',
  },
  {
    role: 'sales',
    label: 'Sales Lapangan',
    shortLabel: 'Sales',
    description:
      'Akses khusus Portal Sales: presensi, rute kunjungan, database klien, dan pengajuan harga.',
    badgeVariant: 'success',
  },
  {
    role: 'viewer',
    label: 'Viewer',
    shortLabel: 'Viewer',
    description:
      'Akses baca terbatas pada dashboard, catatan, dokumen, dan progres milestone internal.',
    badgeVariant: 'default',
  },
  {
    role: 'developer',
    label: 'Developer GMS (Internal)',
    shortLabel: 'Developer',
    description:
      'Akses internal Geo Mitra Sales (dev.geosales.my.id) untuk monitoring traffic, log request, kontrol domain, status layanan, dan audit sistem.',
    badgeVariant: 'accent',
  },
];

export function getRoleMeta(role: PeranAdmin): RoleMetadataItem {
  return (
    ROLE_METADATA.find((item) => item.role === role) ??
    ROLE_METADATA[ROLE_METADATA.length - 1]!
  );
}

export interface RoleCapabilityGroup {
  group: string;
  items: ReadonlyArray<{
    action: AdminPermissionAction;
    label: string;
  }>;
}

export const ROLE_CAPABILITY_GROUPS: readonly RoleCapabilityGroup[] = [
  {
    group: 'Akses & Keamanan',
    items: [
      { action: 'dashboard:view', label: 'Akses Dashboard & Pengaturan' },
      { action: 'audit:read', label: 'Lihat Audit Log Aktivitas' },
      { action: 'users:manage', label: 'Kelola Pengguna & Peran' },
      { action: 'settings:manage', label: 'Pengaturan Sistem Lanjutan' },
      { action: 'developer:access', label: 'Akses Portal Developer Internal GMS' },
      { action: 'traffic:read', label: 'Lihat Traffic & Log Request' },
      { action: 'traffic:manage', label: 'Kontrol Mode Pemeliharaan & Traffic' },
    ],
  },
  {
    group: 'Keuangan & Dokumen',
    items: [
      { action: 'finance:read', label: 'Lihat Transaksi & Rencana Keuangan' },
      { action: 'finance:write', label: 'Catat & Ubah Keuangan' },
      { action: 'filing:read', label: 'Lihat Dokumen G-Drive' },
      { action: 'filing:write', label: 'Unggah & Kelola Dokumen G-Drive' },
      { action: 'notes:read', label: 'Lihat Catatan Internal' },
      { action: 'notes:write', label: 'Buat & Ubah Catatan Internal' },
    ],
  },
  {
    group: 'Operasional, Database & CRM',
    items: [
      { action: 'operations:read', label: 'Lihat Milestone & Legalitas' },
      { action: 'operations:write', label: 'Ubah Milestone & Legalitas' },
      { action: 'crm:read_all', label: 'Lihat Seluruh Database Klien/Mitra' },
      { action: 'crm:write', label: 'Tambah & Ubah Database Klien/Mitra' },
      { action: 'pricing:approve', label: 'Setujui Harga & Penawaran' },
    ],
  },
  {
    group: 'Sales & Presensi Lapangan',
    items: [
      { action: 'sales:access', label: 'Akses Portal Kerja Sales' },
      { action: 'presensi:write', label: 'Presensi GPS & Unggah Foto' },
      { action: 'presensi:read_all', label: 'Monitor Presensi Semua Sales' },
      { action: 'rute:write', label: 'Kelola Rute & Check-in Kunjungan' },
    ],
  },
  {
    group: 'Konten & Media',
    items: [
      { action: 'berita:write_draft', label: 'Tulis Draf Berita' },
      { action: 'berita:publish', label: 'Publikasi Berita' },
      { action: 'portofolio:publish', label: 'Publikasi Portofolio' },
      { action: 'media:access_private', label: 'Akses Berkas Privat R2' },
    ],
  },
];

export function buildRolePermissionMatrix() {
  return ROLE_CAPABILITY_GROUPS.map((group) => ({
    group: group.group,
    rows: group.items.map((item) => ({
      action: item.action,
      label: item.label,
      permissions: {
        sales: canPerformAdminAction('sales', item.action),
        viewer: canPerformAdminAction('viewer', item.action),
        editor: canPerformAdminAction('editor', item.action),
        admin: canPerformAdminAction('admin', item.action),
        super_admin: canPerformAdminAction('super_admin', item.action),
        developer: canPerformAdminAction('developer', item.action),
      } satisfies Record<PeranAdmin, boolean>,
    })),
  }));
}

export function canMutateTargetUser(params: {
  actor: Pick<AdminUserPublic, 'id' | 'role'>;
  target: Pick<AdminUserPublic, 'id' | 'role' | 'aktif'>;
  allUsers: ReadonlyArray<Pick<AdminUserPublic, 'id' | 'role' | 'aktif'>>;
  action: 'update' | 'delete';
  nextRole?: PeranAdmin;
  nextAktif?: boolean;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      allowed: false,
      reason: 'Hanya Super Admin yang berhak mengelola akun dan peran.',
    };
  }

  const isSelf = params.actor.id === params.target.id;
  if (params.action === 'delete' && isSelf) {
    return {
      allowed: false,
      reason: 'Anda tidak dapat menghapus akun yang sedang dipakai.',
    };
  }

  if (params.action === 'update' && isSelf && params.nextAktif === false) {
    return {
      allowed: false,
      reason: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = params.allUsers.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  const targetIsActiveSuperAdmin =
    params.target.role === 'super_admin' && params.target.aktif;

  if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
    if (params.action === 'delete') {
      return {
        allowed: false,
        reason: 'Super Admin aktif terakhir tidak dapat dihapus.',
      };
    }
    if (params.nextAktif === false) {
      return {
        allowed: false,
        reason: 'Super Admin aktif terakhir tidak dapat dinonaktifkan.',
      };
    }
    if (params.nextRole && params.nextRole !== 'super_admin') {
      return {
        allowed: false,
        reason: 'Super Admin aktif terakhir tidak dapat diturunkan perannya.',
      };
    }
  }

  return { allowed: true };
}
