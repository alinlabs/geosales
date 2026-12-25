import { computeTrailDistanceKm, getTodayWibDateIso } from '@/services/sales-logic';
import type { AdminUserDirectoryEntry } from '@/lib/keamanan/audit-and-role-helpers';
import type {
  CrmRecord,
  PricingRequestRecord,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

export interface SalesTeamMemberSummary {
  id: string;
  email: string;
  username?: string;
  nama: string;
  mitraId?: string;
  namaMitra?: string;
  kodeMitra?: string;
  aktif: boolean;
  gasUrl?: string;
  createdAtIso?: string;
  hasDirectoryAccount: boolean;
  source: 'worker_d1' | 'lokal' | 'aktivitas';
  presensiMasukAtIso: string | null;
  presensiPulangAtIso: string | null;
  presensiCountToday: number;
  latestStatusKerja: SalesPresensiRecord['statusKerja'] | null;
  latestLokasiRingkas: string;
  visitsTotalToday: number;
  visitsDoneToday: number;
  visitsTotalAll: number;
  gpsPointCountToday: number;
  distanceKmToday: number;
  crmCount: number;
  pricingCount: number;
}

export interface SalesTeamAggregateStats {
  totalSales: number;
  aktifSales: number;
  nonaktifSales: number;
  hadirHariIni: number;
  totalKunjunganSelesai: number;
  totalKunjunganHariIni: number;
}

function normalizeEmailKey(email: string | undefined | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function mergeSalesTeamProfiles(params: {
  directoryUsers: readonly AdminUserDirectoryEntry[];
  presensi: readonly SalesPresensiRecord[];
  visits: readonly SalesVisitRecord[];
  gpsPoints: readonly SalesGpsPointRecord[];
  crmRecords?: readonly CrmRecord[];
  pricingRequests?: readonly PricingRequestRecord[];
  targetDate?: string;
}): SalesTeamMemberSummary[] {
  const targetDate = params.targetDate || getTodayWibDateIso();
  const byId = new Map<string, SalesTeamMemberSummary>();
  const emailToId = new Map<string, string>();

  const ensureEntry = (seed: {
    id: string;
    email: string;
    username?: string;
    nama: string;
    mitraId?: string;
    namaMitra?: string;
    kodeMitra?: string;
    aktif?: boolean;
    gasUrl?: string;
    createdAtIso?: string;
    hasDirectoryAccount?: boolean;
    source?: 'worker_d1' | 'lokal' | 'aktivitas';
  }): SalesTeamMemberSummary => {
    const cleanEmail = normalizeEmailKey(seed.email);
    const existingById = byId.get(seed.id);
    if (existingById) return existingById;

    const existingIdByEmail = cleanEmail ? emailToId.get(cleanEmail) : undefined;
    if (existingIdByEmail && byId.has(existingIdByEmail)) {
      return byId.get(existingIdByEmail)!;
    }

    const created: SalesTeamMemberSummary = {
      id: seed.id,
      email: seed.email,
      username: seed.username,
      nama: seed.nama || seed.email || seed.id,
      mitraId: seed.mitraId,
      namaMitra: seed.namaMitra,
      kodeMitra: seed.kodeMitra,
      aktif: seed.aktif ?? true,
      gasUrl: seed.gasUrl,
      createdAtIso: seed.createdAtIso,
      hasDirectoryAccount: seed.hasDirectoryAccount ?? false,
      source: seed.source ?? 'aktivitas',
      presensiMasukAtIso: null,
      presensiPulangAtIso: null,
      presensiCountToday: 0,
      latestStatusKerja: null,
      latestLokasiRingkas: '',
      visitsTotalToday: 0,
      visitsDoneToday: 0,
      visitsTotalAll: 0,
      gpsPointCountToday: 0,
      distanceKmToday: 0,
      crmCount: 0,
      pricingCount: 0,
    };
    byId.set(seed.id, created);
    if (cleanEmail) {
      emailToId.set(cleanEmail, seed.id);
    }
    return created;
  };

  for (const user of params.directoryUsers) {
    if (user.role !== 'sales') continue;
    ensureEntry({
      id: user.id,
      email: user.email,
      username: user.username,
      nama: user.nama,
      mitraId: user.mitraId,
      namaMitra: user.namaMitra,
      kodeMitra: user.kodeMitra,
      aktif: user.aktif,
      gasUrl: user.gasUrl,
      createdAtIso: user.createdAtIso,
      hasDirectoryAccount: true,
      source: user.source,
    });
  }

  const latestPresensiTs = new Map<string, number>();
  for (const p of params.presensi) {
    const member = ensureEntry({
      id: p.userId,
      email: p.userEmail,
      nama: p.userNama,
    });
    if (p.tanggal !== targetDate) continue;
    member.presensiCountToday += 1;
    if (p.tipe === 'masuk') {
      if (!member.presensiMasukAtIso || p.timestampIso < member.presensiMasukAtIso) {
        member.presensiMasukAtIso = p.timestampIso;
      }
    } else if (p.tipe === 'pulang') {
      if (!member.presensiPulangAtIso || p.timestampIso > member.presensiPulangAtIso) {
        member.presensiPulangAtIso = p.timestampIso;
      }
    }
    const ts = Date.parse(p.timestampIso);
    const prevTs = latestPresensiTs.get(member.id) ?? -Infinity;
    if (Number.isFinite(ts) && ts >= prevTs) {
      latestPresensiTs.set(member.id, ts);
      member.latestStatusKerja = p.statusKerja;
      member.latestLokasiRingkas = p.alamatRingkas || '';
    }
  }

  for (const v of params.visits) {
    const member = ensureEntry({
      id: v.userId,
      email: '',
      nama: v.userNama,
    });
    member.visitsTotalAll += 1;
    if (v.jadwalTanggal !== targetDate) continue;
    member.visitsTotalToday += 1;
    if (v.status === 'selesai') {
      member.visitsDoneToday += 1;
    }
  }

  const gpsByUserToday = new Map<string, SalesGpsPointRecord[]>();
  for (const g of params.gpsPoints) {
    const member = ensureEntry({
      id: g.userId,
      email: '',
      nama: g.userNama,
    });
    if (g.tanggal !== targetDate) continue;
    const list = gpsByUserToday.get(member.id) ?? [];
    list.push(g);
    gpsByUserToday.set(member.id, list);
  }

  for (const [memberId, pts] of gpsByUserToday.entries()) {
    const member = byId.get(memberId);
    if (!member) continue;
    member.gpsPointCountToday = pts.length;
    member.distanceKmToday = computeTrailDistanceKm(pts);
  }

  for (const crm of params.crmRecords ?? []) {
    const owner = byId.get(crm.createdByUserId);
    if (owner) owner.crmCount += 1;
  }

  for (const req of params.pricingRequests ?? []) {
    const owner = byId.get(req.submittedByUserId);
    if (owner) owner.pricingCount += 1;
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;
    if (Boolean(a.presensiMasukAtIso) !== Boolean(b.presensiMasukAtIso)) {
      return a.presensiMasukAtIso ? -1 : 1;
    }
    return a.nama.localeCompare(b.nama, 'id');
  });
}

export function filterSalesTeamProfiles(
  profiles: readonly SalesTeamMemberSummary[],
  filters: {
    q?: string;
    statusAktif?: 'semua' | 'aktif' | 'nonaktif';
    kehadiran?: 'semua' | 'hadir' | 'belum';
  },
): SalesTeamMemberSummary[] {
  const q = (filters.q ?? '').trim().toLowerCase();
  const statusAktif = filters.statusAktif ?? 'semua';
  const kehadiran = filters.kehadiran ?? 'semua';

  return profiles.filter((member) => {
    if (statusAktif === 'aktif' && !member.aktif) return false;
    if (statusAktif === 'nonaktif' && member.aktif) return false;
    const hasAttendance =
      Boolean(member.presensiMasukAtIso) || member.presensiCountToday > 0;
    if (kehadiran === 'hadir' && !hasAttendance) return false;
    if (kehadiran === 'belum' && hasAttendance) return false;

    if (!q) return true;
    const haystack = [
      member.nama,
      member.email,
      member.username ?? '',
      member.namaMitra ?? '',
      member.kodeMitra ?? '',
      member.latestLokasiRingkas,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function computeSalesTeamSummaryStats(
  profiles: readonly SalesTeamMemberSummary[],
): SalesTeamAggregateStats {
  let aktifSales = 0;
  let hadirHariIni = 0;
  let totalKunjunganSelesai = 0;
  let totalKunjunganHariIni = 0;

  for (const member of profiles) {
    if (member.aktif) aktifSales += 1;
    if (member.presensiMasukAtIso || member.presensiCountToday > 0) {
      hadirHariIni += 1;
    }
    totalKunjunganSelesai += member.visitsDoneToday;
    totalKunjunganHariIni += member.visitsTotalToday;
  }

  return {
    totalSales: profiles.length,
    aktifSales,
    nonaktifSales: profiles.length - aktifSales,
    hadirHariIni,
    totalKunjunganSelesai,
    totalKunjunganHariIni,
  };
}

export function formatSalesIdentityMeta(member: {
  username?: string;
  email?: string;
  kodeMitra?: string;
  namaMitra?: string;
}): string {
  const parts: string[] = [];
  if (member.username?.trim()) {
    parts.push(`@${member.username.trim()}`);
  }
  if (member.email?.trim()) {
    parts.push(member.email.trim());
  }
  const mitraLabel = member.kodeMitra?.trim() || member.namaMitra?.trim();
  if (mitraLabel) {
    parts.push(mitraLabel);
  }
  return parts.join(' · ') || 'Akun Lapangan';
}
