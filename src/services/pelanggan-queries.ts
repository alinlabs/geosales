import type {
  PelangganProjectKey,
  PelangganProjectProgressLog,
  PelangganProjectStatus,
  PelangganRecord,
} from '@/types/blueprint';
import {
  rowsToDelimitedCsv,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';
import {
  createEmptyProjectsMap,
  getPelangganStatusLabel,
  getPelangganStatusShortLabel,
  PELANGGAN_PROJECT_COLUMNS,
  type PelangganTimelineEntry,
} from './pelanggan-logic.ts';

export function enrichPelangganWithSeedBenchmarks(
  records: readonly PelangganRecord[],
  seedRecords: readonly PelangganRecord[],
): PelangganRecord[] {
  const seedMap = new Map(seedRecords.map((item) => [item.id, item]));
  return records.map((record) => {
    const seed = seedMap.get(record.id);
    if (!seed) return record;
    let changed = false;
    const nextProjects = { ...record.projects };
    for (const col of PELANGGAN_PROJECT_COLUMNS) {
      const currentProj = record.projects?.[col.key];
      const seedProj = seed.projects?.[col.key];
      if (!currentProj || !seedProj) continue;
      if (
        currentProj.informasiPengguna === undefined &&
        seedProj.informasiPengguna !== undefined
      ) {
        nextProjects[col.key] = {
          ...currentProj,
          informasiPengguna: seedProj.informasiPengguna,
        };
        changed = true;
      }
      if (currentProj.riwayat?.length && seedProj.riwayat?.length) {
        const seedLogMap = new Map(seedProj.riwayat.map((l) => [l.id, l]));
        let logChanged = false;
        const nextLogs = currentProj.riwayat.map((log) => {
          const seedLog = seedLogMap.get(log.id);
          if (!seedLog) return log;
          const needsDate = !log.tanggalPenawaran && seedLog.tanggalPenawaran;
          const needsRespon = log.respon === undefined && seedLog.respon !== undefined;
          const needsKegiatan = !log.kegiatan && seedLog.kegiatan;
          if (!needsDate && !needsRespon && !needsKegiatan) return log;
          logChanged = true;
          return {
            ...log,
            ...(needsDate ? { tanggalPenawaran: seedLog.tanggalPenawaran } : {}),
            ...(needsRespon ? { respon: seedLog.respon } : {}),
            ...(needsKegiatan ? { kegiatan: seedLog.kegiatan } : {}),
          };
        });
        if (logChanged) {
          nextProjects[col.key] = {
            ...nextProjects[col.key],
            riwayat: nextLogs,
          };
          changed = true;
        }
      }
    }
    return changed ? { ...record, projects: nextProjects } : record;
  });
}

export function normalizePelangganRecord(record: PelangganRecord): PelangganRecord {
  const baseEmpty = createEmptyProjectsMap(record.createdAtIso || record.updatedAtIso);
  const normalizedProjects = { ...baseEmpty };

  for (const col of PELANGGAN_PROJECT_COLUMNS) {
    const raw = record.projects?.[col.key];
    if (!raw) continue;

    const existingLogs = Array.isArray(raw.riwayat)
      ? [...raw.riwayat].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      : [];

    const hasLegacySnapshotWithoutLog =
      existingLogs.length === 0 &&
      (raw.status !== 'belum' || raw.detailProgress.trim().length > 0);

    const safeRiwayat: PelangganProjectProgressLog[] = hasLegacySnapshotWithoutLog
      ? [
          {
            id: `legacy_${record.id}_${col.key}`,
            status: raw.status,
            detail:
              raw.detailProgress.trim() ||
              `Status tercatat: ${getPelangganStatusLabel(raw.status)}`,
            estimasiNilaiRp: raw.estimasiNilaiRp,
            olehNama: raw.updatedByNama || record.createdByNama || 'Tim Internal',
            createdAtIso: raw.updatedAtIso || record.updatedAtIso,
          },
        ]
      : existingLogs;

    normalizedProjects[col.key] = {
      ...raw,
      key: col.key,
      riwayat: safeRiwayat,
    };
  }

  return {
    ...record,
    projects: normalizedProjects,
  };
}

export function buildPelangganAllProductHistory(
  customer: PelangganRecord,
  filterKey: PelangganProjectKey | 'semua' = 'semua',
): PelangganTimelineEntry[] {
  const entries: PelangganTimelineEntry[] = [];

  for (const col of PELANGGAN_PROJECT_COLUMNS) {
    if (filterKey !== 'semua' && col.key !== filterKey) continue;
    const item = customer.projects?.[col.key];
    if (!item || !Array.isArray(item.riwayat)) continue;

    for (const log of item.riwayat) {
      entries.push({
        ...log,
        projectKey: col.key,
        projectLabel: col.label,
        kategoriProduk: col.kategori,
      });
    }
  }

  return entries.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export function computePelangganTotalHistoryCount(
  customer: PelangganRecord,
): number {
  let total = 0;
  for (const col of PELANGGAN_PROJECT_COLUMNS) {
    total += customer.projects?.[col.key]?.riwayat?.length ?? 0;
  }
  return total;
}

export function findMatchingPelangganRecord(
  records: readonly PelangganRecord[],
  entityName: string,
): PelangganRecord | null {
  const needle = entityName.trim().toLowerCase();
  if (!needle) return null;

  const exact = records.find(
    (r) => r.namaPelanggan.trim().toLowerCase() === needle,
  );
  if (exact) return exact;

  return (
    records.find((r) => {
      const target = r.namaPelanggan.trim().toLowerCase();
      return (
        (target.length >= 5 && needle.includes(target)) ||
        (needle.length >= 5 && target.includes(needle))
      );
    }) ?? null
  );
}

export interface PotensialProdukResult {
  projectKey: PelangganProjectKey;
  label: string;
  interactionCount: number;
  status: PelangganProjectStatus;
  statusLabel: string;
  score: number;
}

const RESPON_POSITIF_RE =
  /setuju|deal|lanjut|tertarik|positif|uji coba|evaluasi|minta|sepakat/;
const RESPON_NEGATIF_RE =
  /ditolak|tolak|batal|tidak butuh|sudah terikat|kontrak vendor/;

export function resolvePotensialProdukKlien(
  customer: PelangganRecord | null | undefined,
): PotensialProdukResult | null {
  if (!customer) return null;

  let best: (PotensialProdukResult & { estNilai: number }) | null = null;

  for (const col of PELANGGAN_PROJECT_COLUMNS) {
    const item = customer.projects?.[col.key];
    if (!item) continue;
    const logs = Array.isArray(item.riwayat) ? item.riwayat : [];
    if (logs.length === 0 && item.status === 'belum') continue;

    let score = logs.length * 10;

    for (const log of logs) {
      if (log.status === 'disetujui') score += 35;
      else if (log.status === 'proses') score += 25;
      else if (log.status === 'ditawarkan') score += 15;
      else if (log.status === 'belum') score += 5;
      else if (log.status === 'ditolak') score -= 25;

      const responText = (log.respon ?? '').toLowerCase();
      if (responText) {
        if (RESPON_POSITIF_RE.test(responText)) score += 8;
        if (RESPON_NEGATIF_RE.test(responText)) score -= 10;
      }
    }

    if (item.status === 'disetujui') score += 30;
    else if (item.status === 'proses') score += 20;
    else if (item.status === 'ditawarkan') score += 10;
    else if (item.status === 'ditolak') score -= 30;

    if (score <= 0) continue;

    const estNilai = item.estimasiNilaiRp ?? 0;
    const candidate: PotensialProdukResult & { estNilai: number } = {
      projectKey: col.key,
      label: col.label,
      interactionCount: logs.length,
      status: item.status,
      statusLabel: getPelangganStatusShortLabel(item.status),
      score,
      estNilai,
    };

    if (
      !best ||
      candidate.score > best.score ||
      (candidate.score === best.score &&
        (candidate.interactionCount > best.interactionCount ||
          (candidate.interactionCount === best.interactionCount &&
            candidate.estNilai > best.estNilai)))
    ) {
      best = candidate;
    }
  }

  if (!best) return null;
  const { estNilai: _est, ...result } = best;
  return result;
}

export interface PelangganDatabaseSummary {
  totalPelanggan: number;
  totalProjectAktif: number;
  ditawarkan: number;
  proses: number;
  disetujui: number;
  ditolak: number;
  belum: number;
  totalEstimasiDealRp: number;
}

export function computePelangganSummary(
  records: readonly PelangganRecord[],
): PelangganDatabaseSummary {
  let ditawarkan = 0;
  let proses = 0;
  let disetujui = 0;
  let ditolak = 0;
  let belum = 0;
  let totalEstimasiDealRp = 0;

  for (const record of records) {
    for (const col of PELANGGAN_PROJECT_COLUMNS) {
      const item = record.projects[col.key];
      if (!item) {
        belum += 1;
        continue;
      }
      if (item.status === 'ditawarkan') ditawarkan += 1;
      else if (item.status === 'proses') proses += 1;
      else if (item.status === 'disetujui') {
        disetujui += 1;
        totalEstimasiDealRp += item.estimasiNilaiRp ?? 0;
      } else if (item.status === 'ditolak') ditolak += 1;
      else belum += 1;
    }
  }

  return {
    totalPelanggan: records.length,
    totalProjectAktif: ditawarkan + proses + disetujui,
    ditawarkan,
    proses,
    disetujui,
    ditolak,
    belum,
    totalEstimasiDealRp,
  };
}

export function sortPelangganLatestFirst(
  records: readonly PelangganRecord[],
): PelangganRecord[] {
  return [...records].sort((a, b) =>
    b.updatedAtIso.localeCompare(a.updatedAtIso),
  );
}

export function filterPelangganRecords(
  records: readonly PelangganRecord[],
  filter: {
    q?: string;
    projectKey?: PelangganProjectKey | 'semua';
    projectStatus?: PelangganProjectStatus | 'semua';
  },
): PelangganRecord[] {
  const q = filter.q?.trim().toLowerCase() ?? '';
  const projectKey = filter.projectKey ?? 'semua';
  const projectStatus = filter.projectStatus ?? 'semua';

  return records.filter((item) => {
    if (projectKey !== 'semua' && projectStatus !== 'semua') {
      if (item.projects[projectKey]?.status !== projectStatus) return false;
    } else if (projectStatus !== 'semua') {
      const hasMatchingStatus = PELANGGAN_PROJECT_COLUMNS.some(
        (col) => item.projects[col.key]?.status === projectStatus,
      );
      if (!hasMatchingStatus) return false;
    } else if (projectKey !== 'semua') {
      const proj = item.projects[projectKey];
      if (!proj || proj.status === 'belum') return false;
    }

    if (q) {
      const baseMatch =
        item.namaPelanggan.toLowerCase().includes(q) ||
        item.industriPerusahaan.toLowerCase().includes(q) ||
        item.kontak.toLowerCase().includes(q) ||
        item.namaPic.toLowerCase().includes(q) ||
        item.jabatanPic.toLowerCase().includes(q) ||
        item.catatanUmum.toLowerCase().includes(q);

      if (baseMatch) return true;

      const projectMatch = PELANGGAN_PROJECT_COLUMNS.some((col) => {
        const proj = item.projects[col.key];
        if (!proj) return false;
        if (proj.detailProgress.toLowerCase().includes(q)) return true;
        return proj.riwayat?.some((log) =>
          log.detail.toLowerCase().includes(q),
        );
      });
      return projectMatch;
    }

    return true;
  });
}

export function buildPelangganCsv(
  records: readonly PelangganRecord[],
  options?: { delimiter?: CsvDelimiter; includeBom?: boolean },
): string {
  const headers = [
    'Nama Pelanggan',
    'Industri Perusahaan',
    'Kontak',
    'Nama PIC',
    'Jabatan PIC',
    ...PELANGGAN_PROJECT_COLUMNS.flatMap((c) => [
      `${c.label} (Status)`,
      `${c.label} (Detail Progress)`,
      `${c.label} (Jumlah Riwayat)`,
      `${c.label} (Estimasi Nilai Rp)`,
      `${c.label} (Kompetitor)`,
      `${c.label} (Update ISO)`,
    ]),
    'ID Pelanggan',
    'Catatan Umum',
    'Dibuat Oleh',
    'Dibuat Pada (ISO)',
    'Diperbarui Pada (ISO)',
  ];

  const rows = records.map((r) => [
    r.namaPelanggan,
    r.industriPerusahaan,
    r.kontak,
    r.namaPic,
    r.jabatanPic,
    ...PELANGGAN_PROJECT_COLUMNS.flatMap((c) => {
      const p = r.projects[c.key];
      const comp = p?.informasiPengguna
        ? [p.informasiPengguna.namaProduk, p.informasiPengguna.provider]
            .filter(Boolean)
            .join(' / ')
        : '';
      return [
        getPelangganStatusLabel(p?.status ?? 'belum'),
        p?.detailProgress ?? '',
        String(p?.riwayat?.length ?? 0),
        p?.estimasiNilaiRp ? String(p.estimasiNilaiRp) : '',
        comp,
        p?.updatedAtIso ?? '',
      ];
    }),
    r.id,
    r.catatanUmum,
    r.createdByNama,
    r.createdAtIso,
    r.updatedAtIso,
  ]);

  return rowsToDelimitedCsv([headers, ...rows], {
    delimiter: options?.delimiter ?? ',',
    includeBom: options?.includeBom ?? false,
    protectFormulas: true,
  });
}
