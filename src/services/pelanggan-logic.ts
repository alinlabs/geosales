import type {
  PelangganCompetitorInfo,
  PelangganHistoryKegiatan,
  PelangganProjectItem,
  PelangganProjectKey,
  PelangganProjectProgressLog,
  PelangganProjectStatus,
  PelangganRecord,
} from '@/types/blueprint';
import {
  rowsToDelimitedCsv,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';

export interface PelangganTimelineEntry extends PelangganProjectProgressLog {
  projectKey: PelangganProjectKey;
  projectLabel: string;
  kategoriProduk: 'Software & Sistem' | 'Hardware & Produksi';
}

export const PELANGGAN_PROJECT_COLUMNS: readonly {
  key: PelangganProjectKey;
  label: string;
  shortLabel: string;
  kategori: 'Software & Sistem' | 'Hardware & Produksi';
  deskripsi: string;
}[] = [
  {
    key: 'finance',
    label: 'DMS',
    shortLabel: 'DMS',
    kategori: 'Software & Sistem',
    deskripsi:
      'Digital Management System — sistem internal web custom yang dapat disesuaikan kebutuhan perusahaan, mencakup gabungan CRM, HRIS, Finance, dan modul operasional lainnya.',
  },
  {
    key: 'crm',
    label: 'SMS',
    shortLabel: 'SMS',
    kategori: 'Software & Sistem',
    deskripsi:
      'Sales Management System — solusi direct sales & marketing terintegrasi digital dengan skema hybrid (tim sales offline & sistem online).',
  },
  {
    key: 'hris',
    label: 'HRIS',
    shortLabel: 'HRIS',
    kategori: 'Software & Sistem',
    deskripsi:
      'Sistem HRIS khusus dan terpisah untuk pengelolaan SDM/HR yang kompleks secara menyeluruh.',
  },
  {
    key: 'it_produk',
    label: 'IT Produk',
    shortLabel: 'IT Produk',
    kategori: 'Hardware & Produksi',
    deskripsi:
      'Penjualan PC All In One dan Interactive Flat Panel (IFP), termasuk opsi TKDN maupun OEM.',
  },
  {
    key: 'cetakan',
    label: 'Cetakan',
    shortLabel: 'Cetakan',
    kategori: 'Hardware & Produksi',
    deskripsi:
      'Layanan percetakan custom terpadu (kemasan, brosur, katalog, stiker branding, dan materi cetak korporat) langsung melalui GMG.',
  },
  {
    key: 'printing_mesin',
    label: 'Printing & Toner',
    shortLabel: 'Printing & Toner',
    kategori: 'Hardware & Produksi',
    deskripsi:
      'Penjualan mesin printing baru maupun bekas serta pasokan toner untuk kebutuhan operasional kantor dan bisnis.',
  },
] as const;

export const PELANGGAN_STATUS_OPTIONS: readonly {
  value: PelangganProjectStatus;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'belum', label: 'Belum Ditawarkan', shortLabel: 'Belum' },
  { value: 'ditawarkan', label: 'Sudah Ditawarkan', shortLabel: 'Ditawarkan' },
  { value: 'proses', label: 'Dalam Proses', shortLabel: 'Proses' },
  { value: 'disetujui', label: 'Deal / Disetujui', shortLabel: 'Deal' },
  { value: 'ditolak', label: 'Ditolak', shortLabel: 'Ditolak' },
] as const;

export const PELANGGAN_HISTORY_KEGIATAN_OPTIONS: readonly {
  value: PelangganHistoryKegiatan;
  label: string;
}[] = [
  { value: 'penawaran', label: 'Penawaran' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'demo', label: 'Demo / Presentasi' },
  { value: 'follow_up', label: 'Follow Up' },
  { value: 'kunjungan', label: 'Kunjungan Lapangan' },
  { value: 'negosiasi', label: 'Negosiasi' },
  { value: 'lainnya', label: 'Lainnya' },
] as const;

const VALID_PROJECT_KEYS = new Set<PelangganProjectKey>(
  PELANGGAN_PROJECT_COLUMNS.map((c) => c.key),
);

const VALID_PROJECT_STATUSES = new Set<PelangganProjectStatus>(
  PELANGGAN_STATUS_OPTIONS.map((s) => s.value),
);

const VALID_HISTORY_KEGIATAN = new Set<PelangganHistoryKegiatan>(
  PELANGGAN_HISTORY_KEGIATAN_OPTIONS.map((k) => k.value),
);

export function getPelangganHistoryKegiatanLabel(
  kegiatan?: PelangganHistoryKegiatan | string | null,
): string {
  return (
    PELANGGAN_HISTORY_KEGIATAN_OPTIONS.find((k) => k.value === kegiatan)
      ?.label ?? 'Penawaran'
  );
}

export function getPelangganStatusLabel(status: PelangganProjectStatus): string {
  return (
    PELANGGAN_STATUS_OPTIONS.find((s) => s.value === status)?.label ??
    'Belum Ditawarkan'
  );
}

export function getPelangganStatusShortLabel(
  status: PelangganProjectStatus,
): string {
  return (
    PELANGGAN_STATUS_OPTIONS.find((s) => s.value === status)?.shortLabel ??
    'Belum'
  );
}

export function createEmptyProjectsMap(
  nowIso = new Date().toISOString(),
): Record<PelangganProjectKey, PelangganProjectItem> {
  return {
    crm: {
      key: 'crm',
      status: 'belum',
      detailProgress: '',
      updatedAtIso: nowIso,
      updatedByNama: null,
      riwayat: [],
    },
    hris: {
      key: 'hris',
      status: 'belum',
      detailProgress: '',
      updatedAtIso: nowIso,
      updatedByNama: null,
      riwayat: [],
    },
    finance: {
      key: 'finance',
      status: 'belum',
      detailProgress: '',
      updatedAtIso: nowIso,
      updatedByNama: null,
      riwayat: [],
    },
    it_produk: {
      key: 'it_produk',
      status: 'belum',
      detailProgress: '',
      updatedAtIso: nowIso,
      updatedByNama: null,
      riwayat: [],
    },
    cetakan: {
      key: 'cetakan',
      status: 'belum',
      detailProgress: '',
      updatedAtIso: nowIso,
      updatedByNama: null,
      riwayat: [],
    },
    printing_mesin: {
      key: 'printing_mesin',
      status: 'belum',
      detailProgress: '',
      updatedAtIso: nowIso,
      updatedByNama: null,
      riwayat: [],
    },
  };
}

function generateId(prefix: string): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createPelangganRecord(input: {
  id?: string;
  namaPelanggan: string;
  industriPerusahaan: string;
  kontak: string;
  namaPic: string;
  jabatanPic: string;
  catatanUmum?: string;
  createdByNama: string;
  createdAtIso?: string;
}): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  const namaPelanggan = input.namaPelanggan.trim();
  const industriPerusahaan = input.industriPerusahaan.trim();
  const kontak = input.kontak.trim();
  const namaPic = input.namaPic.trim();
  const jabatanPic = input.jabatanPic.trim();

  if (namaPelanggan.length < 2) {
    return {
      ok: false,
      message: 'Nama pelanggan wajib diisi minimal 2 karakter.',
    };
  }
  if (industriPerusahaan.length < 2) {
    return {
      ok: false,
      message: 'Industri perusahaan wajib diisi minimal 2 karakter.',
    };
  }
  if (kontak.length < 3) {
    return {
      ok: false,
      message: 'Kontak pelanggan (telepon/WhatsApp/email) wajib diisi.',
    };
  }
  if (namaPic.length < 2) {
    return {
      ok: false,
      message: 'Nama PIC wajib diisi minimal 2 karakter.',
    };
  }
  if (jabatanPic.length < 2) {
    return {
      ok: false,
      message: 'Jabatan PIC wajib diisi minimal 2 karakter.',
    };
  }

  const nowIso = input.createdAtIso ?? new Date().toISOString();
  const record: PelangganRecord = {
    id: input.id?.trim() || generateId('plg'),
    namaPelanggan,
    industriPerusahaan,
    kontak,
    namaPic,
    jabatanPic,
    catatanUmum: (input.catatanUmum ?? '').trim(),
    projects: createEmptyProjectsMap(nowIso),
    createdByNama: input.createdByNama.trim() || 'Tim Internal',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  return { ok: true, record };
}

export function updatePelangganProfile(
  existing: PelangganRecord,
  input: {
    namaPelanggan: string;
    industriPerusahaan: string;
    kontak: string;
    namaPic: string;
    jabatanPic: string;
    catatanUmum?: string;
  },
): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  const validated = createPelangganRecord({
    id: existing.id,
    namaPelanggan: input.namaPelanggan,
    industriPerusahaan: input.industriPerusahaan,
    kontak: input.kontak,
    namaPic: input.namaPic,
    jabatanPic: input.jabatanPic,
    catatanUmum: input.catatanUmum,
    createdByNama: existing.createdByNama,
    createdAtIso: existing.createdAtIso,
  });

  if (!validated.ok) return validated;

  return {
    ok: true,
    record: {
      ...validated.record,
      projects: existing.projects,
      updatedAtIso: new Date().toISOString(),
    },
  };
}

const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function hasPelangganCompetitorInfo(
  info?: PelangganCompetitorInfo | null,
): boolean {
  if (!info) return false;
  return Boolean(
    info.namaProduk.trim() ||
      info.provider.trim() ||
      info.lamaKontrak.trim() ||
      (typeof info.estHargaRp === 'number' &&
        Number.isFinite(info.estHargaRp) &&
        info.estHargaRp > 0),
  );
}

export function formatCompetitorPriceRp(value?: number): string {
  if (!value || !Number.isFinite(value) || value <= 0) return '-';
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

export function resolveOfferDateIso(
  log: Pick<PelangganProjectProgressLog, 'tanggalPenawaran' | 'createdAtIso'>,
): string {
  const explicit = (log.tanggalPenawaran ?? '').trim();
  if (ISO_DATE_ONLY_RE.test(explicit)) return explicit;
  const created = (log.createdAtIso ?? '').trim();
  if (ISO_DATE_ONLY_RE.test(created)) return created;
  if (created.length >= 10 && ISO_DATE_ONLY_RE.test(created.slice(0, 10))) {
    const parsed = new Date(created);
    if (!Number.isNaN(parsed.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(parsed);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    }
    return created.slice(0, 10);
  }
  return '';
}

export function updatePelangganCompetitorInfo(
  existing: PelangganRecord,
  input: {
    projectKey: PelangganProjectKey;
    namaProduk: string;
    provider: string;
    lamaKontrak: string;
    estHargaRp?: number;
    updatedByNama: string;
    updatedAtIso?: string;
  },
): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  if (!VALID_PROJECT_KEYS.has(input.projectKey)) {
    return { ok: false, message: 'Jenis layanan tidak dikenali.' };
  }

  const namaProduk = input.namaProduk.trim();
  const provider = input.provider.trim();
  const lamaKontrak = input.lamaKontrak.trim();
  const estHargaRp =
    typeof input.estHargaRp === 'number' &&
    Number.isFinite(input.estHargaRp) &&
    input.estHargaRp > 0
      ? Math.round(input.estHargaRp)
      : undefined;

  if (!namaProduk && !provider && !lamaKontrak && !estHargaRp) {
    return {
      ok: false,
      message: 'Isi minimal satu informasi kompetitor (nama produk, provider, lama kontrak, atau est. harga).',
    };
  }

  const nowIso = input.updatedAtIso ?? new Date().toISOString();
  const prevItem =
    existing.projects[input.projectKey] ??
    createEmptyProjectsMap(nowIso)[input.projectKey];
  const actorName = input.updatedByNama.trim() || 'Tim Internal';

  const nextInfo: PelangganCompetitorInfo = {
    namaProduk,
    provider,
    lamaKontrak,
    ...(estHargaRp ? { estHargaRp } : {}),
    updatedAtIso: nowIso,
    updatedByNama: actorName,
  };

  return {
    ok: true,
    record: {
      ...existing,
      projects: {
        ...existing.projects,
        [input.projectKey]: {
          ...prevItem,
          informasiPengguna: nextInfo,
          updatedAtIso: nowIso,
          updatedByNama: actorName,
        },
      },
      updatedAtIso: nowIso,
    },
  };
}

export function updatePelangganProjectProgress(
  existing: PelangganRecord,
  input: {
    projectKey: PelangganProjectKey;
    kegiatan?: PelangganHistoryKegiatan;
    status: PelangganProjectStatus;
    detailProgress: string;
    tanggalPenawaran?: string;
    respon?: string;
    estimasiNilaiRp?: number;
    updatedByNama: string;
    updatedAtIso?: string;
  },
): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  if (!VALID_PROJECT_KEYS.has(input.projectKey)) {
    return { ok: false, message: 'Jenis project tidak dikenali.' };
  }
  if (!VALID_PROJECT_STATUSES.has(input.status)) {
    return { ok: false, message: 'Opsi status project tidak valid.' };
  }

  const cleanKegiatan: PelangganHistoryKegiatan =
    input.kegiatan && VALID_HISTORY_KEGIATAN.has(input.kegiatan)
      ? input.kegiatan
      : 'penawaran';
  const cleanDetail = input.detailProgress.trim();
  const cleanRespon = (input.respon ?? '').trim();
  const rawTanggal = (input.tanggalPenawaran ?? '').trim();
  const cleanTanggal = ISO_DATE_ONLY_RE.test(rawTanggal)
    ? rawTanggal
    : undefined;

  if (input.status !== 'belum' && cleanDetail.length < 5) {
    return {
      ok: false,
      message:
        'Keterangan wajib diisi (minimal 5 karakter) setiap kali memperbarui status atau riwayat aktivitas.',
    };
  }

  const nowIso = input.updatedAtIso ?? new Date().toISOString();
  const prevItem = existing.projects[input.projectKey] ?? createEmptyProjectsMap(nowIso)[input.projectKey];
  const prevHistory = Array.isArray(prevItem.riwayat) ? prevItem.riwayat : [];
  const safeNilai =
    typeof input.estimasiNilaiRp === 'number' &&
    Number.isFinite(input.estimasiNilaiRp) &&
    input.estimasiNilaiRp > 0
      ? Math.round(input.estimasiNilaiRp)
      : undefined;

  // Setiap pembaruan yang disertai keterangan sah selalu ditambahkan ke riwayat (append-only, tidak menimpa histori lama).
  const shouldAppendLog = cleanDetail.length > 0;
  const actorName = input.updatedByNama.trim() || 'Tim Internal';

  const nextLog: PelangganProjectProgressLog[] = shouldAppendLog
    ? [
        {
          id: generateId('plg_log'),
          kegiatan: cleanKegiatan,
          status: input.status,
          previousStatus: prevItem.status,
          detail: cleanDetail,
          ...(cleanTanggal ? { tanggalPenawaran: cleanTanggal } : {}),
          ...(cleanRespon ? { respon: cleanRespon } : {}),
          estimasiNilaiRp: safeNilai,
          previousEstimasiNilaiRp: prevItem.estimasiNilaiRp,
          olehNama: actorName,
          createdAtIso: nowIso,
        },
        ...prevHistory,
      ]
    : prevHistory;

  const nextProject: PelangganProjectItem = {
    ...prevItem,
    key: input.projectKey,
    status: input.status,
    detailProgress: cleanDetail || prevItem.detailProgress,
    estimasiNilaiRp: safeNilai ?? prevItem.estimasiNilaiRp,
    updatedAtIso: nowIso,
    updatedByNama: actorName,
    riwayat: nextLog,
  };

  return {
    ok: true,
    record: {
      ...existing,
      projects: {
        ...existing.projects,
        [input.projectKey]: nextProject,
      },
      updatedAtIso: nowIso,
    },
  };
}

export function updatePelangganProjectHistoryLog(
  existing: PelangganRecord,
  input: {
    projectKey: PelangganProjectKey;
    logId: string;
    kegiatan?: PelangganHistoryKegiatan;
    status: PelangganProjectStatus;
    detailProgress: string;
    tanggalPenawaran?: string;
    respon?: string;
    updatedByNama: string;
    updatedAtIso?: string;
  },
): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  if (!VALID_PROJECT_KEYS.has(input.projectKey)) {
    return { ok: false, message: 'Jenis project tidak dikenali.' };
  }
  if (!VALID_PROJECT_STATUSES.has(input.status)) {
    return { ok: false, message: 'Opsi status project tidak valid.' };
  }

  const cleanDetail = input.detailProgress.trim();
  const cleanRespon = (input.respon ?? '').trim();
  const rawTanggal = (input.tanggalPenawaran ?? '').trim();
  const cleanTanggal = ISO_DATE_ONLY_RE.test(rawTanggal)
    ? rawTanggal
    : undefined;

  if (cleanDetail.length < 5) {
    return {
      ok: false,
      message: 'Keterangan wajib diisi minimal 5 karakter.',
    };
  }

  const prevItem = existing.projects[input.projectKey];
  if (!prevItem || !Array.isArray(prevItem.riwayat)) {
    return { ok: false, message: 'Riwayat aktivitas tidak ditemukan.' };
  }

  const targetIndex = prevItem.riwayat.findIndex((item) => item.id === input.logId);
  if (targetIndex < 0) {
    return { ok: false, message: 'Data riwayat aktivitas tidak ditemukan.' };
  }

  const nowIso = input.updatedAtIso ?? new Date().toISOString();
  const actorName = input.updatedByNama.trim() || 'Tim Internal';
  const prevLog = prevItem.riwayat[targetIndex]!;
  const cleanKegiatan: PelangganHistoryKegiatan =
    input.kegiatan && VALID_HISTORY_KEGIATAN.has(input.kegiatan)
      ? input.kegiatan
      : (prevLog.kegiatan ?? 'penawaran');
  const updatedLog: PelangganProjectProgressLog = {
    ...prevLog,
    kegiatan: cleanKegiatan,
    status: input.status,
    detail: cleanDetail,
    ...(cleanTanggal ? { tanggalPenawaran: cleanTanggal } : {}),
    respon: cleanRespon || undefined,
    olehNama: actorName,
  };

  const nextHistory = prevItem.riwayat.map((item, idx) =>
    idx === targetIndex ? updatedLog : item,
  );
  const latestLog = nextHistory[0];

  return {
    ok: true,
    record: {
      ...existing,
      projects: {
        ...existing.projects,
        [input.projectKey]: {
          ...prevItem,
          status: latestLog ? latestLog.status : prevItem.status,
          detailProgress: latestLog ? latestLog.detail : prevItem.detailProgress,
          updatedAtIso: nowIso,
          updatedByNama: actorName,
          riwayat: nextHistory,
        },
      },
      updatedAtIso: nowIso,
    },
  };
}

export function deletePelangganProjectHistoryLog(
  existing: PelangganRecord,
  input: {
    projectKey: PelangganProjectKey;
    logId: string;
    updatedByNama: string;
    updatedAtIso?: string;
  },
): { ok: true; record: PelangganRecord } | { ok: false; message: string } {
  if (!VALID_PROJECT_KEYS.has(input.projectKey)) {
    return { ok: false, message: 'Jenis project tidak dikenali.' };
  }

  const prevItem = existing.projects[input.projectKey];
  if (!prevItem || !Array.isArray(prevItem.riwayat)) {
    return { ok: false, message: 'Riwayat penawaran tidak ditemukan.' };
  }

  const exists = prevItem.riwayat.some((item) => item.id === input.logId);
  if (!exists) {
    return { ok: false, message: 'Data riwayat penawaran tidak ditemukan.' };
  }

  const nowIso = input.updatedAtIso ?? new Date().toISOString();
  const actorName = input.updatedByNama.trim() || 'Tim Internal';
  const nextHistory = prevItem.riwayat.filter((item) => item.id !== input.logId);
  const latestLog = nextHistory[0];

  return {
    ok: true,
    record: {
      ...existing,
      projects: {
        ...existing.projects,
        [input.projectKey]: {
          ...prevItem,
          status: latestLog ? latestLog.status : 'belum',
          detailProgress: latestLog ? latestLog.detail : '',
          updatedAtIso: nowIso,
          updatedByNama: actorName,
          riwayat: nextHistory,
        },
      },
      updatedAtIso: nowIso,
    },
  };
}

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
