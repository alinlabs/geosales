import type {
  GeoMarketingPin,
  PelangganRecord,
  PrincipalRecord,
} from '@/types/blueprint';
import type { UnifiedMapPin } from '@/services/geomarketing-logic';
import {
  triggerCsvDownload,
  triggerXlsxDownload,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';
import { exportTablesToPdf } from '@/lib/utilitas/pdf-table-export';
import {
  saveLocalGeoMarketingPin,
  saveLocalPelanggan,
  saveLocalPrincipal,
} from '@/services/local-portal-db';
import {
  getPrincipalStatusMeta,
  sortPrincipalLatestFirst,
} from '@/services/principal-logic';
import { resolveNamaKota } from './address-helpers';
import {
  buildDatabaseCombinedWorkbookBuffer,
  buildKlienTemplateWorkbookBuffer,
  buildKlienWorkbookBuffer,
  buildMitraTemplateWorkbookBuffer,
  buildMitraWorkbookBuffer,
  parseDatabaseXlsxBuffer,
} from './database-excel';
import {
  buildKlienCsv,
  buildKlienJson,
  buildMitraCsv,
  buildMitraJson,
  parseKlienImportFile,
  parseMitraImportFile,
} from './database-import-export';
import type { DatabaseTabId } from './database-tabs';
import { getKlienKategoriMeta } from './klien-kategori';

export type DatabaseFeedbackPayload = {
  ok: boolean;
  message: string;
  title?: string;
  mediaKind?: 'create' | 'update' | 'delete' | 'upload' | 'download' | 'sync';
  fileName?: string;
};

function upsertById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

function triggerDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDatabaseCsv(params: {
  activeTab: DatabaseTabId;
  delimiter: CsvDelimiter;
  filteredPrincipals: PrincipalRecord[];
  filteredKlienPins: UnifiedMapPin[];
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const { activeTab, delimiter, filteredPrincipals, filteredKlienPins, pushFeedback } = params;
  const stamp = new Date().toISOString().slice(0, 10);
  const suffix = delimiter === ';' ? '-excel-id' : '';
  const sepLabel = delimiter === ';' ? 'titik koma ;' : 'koma ,';
  if (activeTab === 'mitra') {
    const fileName = `database-mitra-gmg-${stamp}${suffix}.csv`;
    const csv = buildMitraCsv(filteredPrincipals, { delimiter, includeBom: true });
    triggerCsvDownload(csv, fileName, { addBom: false });
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'CSV Mitra Diunduh',
      message: `Berhasil mengunduh ${filteredPrincipals.length} data mitra (CSV ${sepLabel}).`,
    });
    return;
  }
  const fileName = `database-klien-gmg-${stamp}${suffix}.csv`;
  const csv = buildKlienCsv(filteredKlienPins, { delimiter, includeBom: true });
  triggerCsvDownload(csv, fileName, { addBom: false });
  pushFeedback({
    ok: true,
    mediaKind: 'download',
    fileName,
    title: 'CSV Klien Diunduh',
    message: `Berhasil mengunduh ${filteredKlienPins.length} data klien (CSV ${sepLabel}).`,
  });
}

export async function downloadDatabaseXlsx(params: {
  activeTab: DatabaseTabId;
  filteredPrincipals: PrincipalRecord[];
  filteredKlienPins: UnifiedMapPin[];
  pelangganRecords: PelangganRecord[];
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const { activeTab, filteredPrincipals, filteredKlienPins, pelangganRecords, pushFeedback } = params;
  const stamp = new Date().toISOString().slice(0, 10);
  try {
    if (activeTab === 'mitra') {
      const fileName = `database-mitra-gmg-${stamp}.xlsx`;
      const buffer = await buildMitraWorkbookBuffer(filteredPrincipals);
      triggerXlsxDownload(buffer, fileName);
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'Excel Mitra Diunduh',
        message: `Berhasil mengunduh ${filteredPrincipals.length} mitra lengkap dengan produk, rumus margin, riwayat & dokumen.`,
      });
      return;
    }
    const fileName = `database-klien-gmg-${stamp}.xlsx`;
    const buffer = await buildKlienWorkbookBuffer(filteredKlienPins, pelangganRecords);
    triggerXlsxDownload(buffer, fileName);
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'Excel Klien Diunduh',
      message: `Berhasil mengunduh ${filteredKlienPins.length} klien lengkap dengan riwayat, dokumen & ${pelangganRecords.length} layanan pelanggan.`,
    });
  } catch {
    pushFeedback({
      ok: false,
      message: 'Gagal membuat berkas Excel (.xlsx). Silakan coba lagi.',
    });
  }
}

export async function downloadDatabaseCombinedXlsx(params: {
  allKlienPins: UnifiedMapPin[];
  principalRecords: PrincipalRecord[];
  pelangganRecords: PelangganRecord[];
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const { allKlienPins, principalRecords, pelangganRecords, pushFeedback } = params;
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `database-lengkap-gmg-${stamp}.xlsx`;
  try {
    const buffer = await buildDatabaseCombinedWorkbookBuffer(
      allKlienPins,
      principalRecords,
      pelangganRecords,
    );
    triggerXlsxDownload(buffer, fileName);
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'Excel Gabungan Diunduh',
      message: `Berhasil mengunduh ${allKlienPins.length} klien, ${pelangganRecords.length} layanan pelanggan & ${principalRecords.length} mitra dalam satu file Excel.`,
    });
  } catch {
    pushFeedback({
      ok: false,
      message: 'Gagal membuat berkas Excel gabungan (.xlsx).',
    });
  }
}

export async function downloadDatabaseTemplateXlsx(params: {
  activeTab: DatabaseTabId;
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const { activeTab, pushFeedback } = params;
  try {
    if (activeTab === 'mitra') {
      const fileName = 'template-impor-mitra-gmg.xlsx';
      const buffer = await buildMitraTemplateWorkbookBuffer();
      triggerXlsxDownload(buffer, fileName);
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'Template Excel Mitra Diunduh',
        message: 'Template siap diisi manual lengkap dengan dropdown & rumus otomatis.',
      });
      return;
    }
    const fileName = 'template-impor-klien-gmg.xlsx';
    const buffer = await buildKlienTemplateWorkbookBuffer();
    triggerXlsxDownload(buffer, fileName);
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'Template Excel Klien Diunduh',
      message: 'Template siap diisi manual lengkap dengan dropdown & format teks aman.',
    });
  } catch {
    pushFeedback({
      ok: false,
      message: 'Gagal membuat template Excel (.xlsx).',
    });
  }
}

export function downloadDatabaseJson(params: {
  activeTab: DatabaseTabId;
  filteredPrincipals: PrincipalRecord[];
  filteredKlienPins: UnifiedMapPin[];
  pelangganRecords: PelangganRecord[];
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const { activeTab, filteredPrincipals, filteredKlienPins, pelangganRecords, pushFeedback } = params;
  const stamp = new Date().toISOString().slice(0, 10);
  if (activeTab === 'mitra') {
    const fileName = `database-mitra-gmg-${stamp}.json`;
    const json = buildMitraJson(filteredPrincipals);
    triggerDownload(json, fileName, 'application/json;charset=utf-8;');
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'JSON Mitra Diunduh',
      message: `Berhasil mengunduh ${filteredPrincipals.length} data mitra (JSON).`,
    });
    return;
  }
  const fileName = `database-klien-gmg-${stamp}.json`;
  const json = buildKlienJson(filteredKlienPins, pelangganRecords);
  triggerDownload(json, fileName, 'application/json;charset=utf-8;');
  pushFeedback({
    ok: true,
    mediaKind: 'download',
    fileName,
    title: 'JSON Klien Diunduh',
    message: `Berhasil mengunduh ${filteredKlienPins.length} data klien (JSON).`,
  });
}

export async function downloadDatabasePdf(params: {
  activeTab: DatabaseTabId;
  filteredPrincipals: PrincipalRecord[];
  filteredKlienPins: GeoMarketingPin[];
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const { activeTab, filteredPrincipals, filteredKlienPins, pushFeedback } = params;
  const stamp = new Date().toISOString().slice(0, 10);
  try {
    if (activeTab === 'mitra') {
      const fileName = `database-mitra-gmg-${stamp}.pdf`;
      await exportTablesToPdf({
        title: 'Database Mitra',
        subtitle: `${filteredPrincipals.length} data mitra`,
        fileName,
        sections: [
          {
            title: 'Daftar Mitra',
            headers: ['Nama Mitra', 'Kategori', 'Kota / Negara', 'PIC', 'Tier', 'Status'],
            rows: filteredPrincipals.map((p) => [
              p.namaPrincipal,
              p.kategoriUtama,
              resolveNamaKota(p.alamatLengkap, p.kotaNegara),
              p.namaPic,
              p.tierKemitraan,
              getPrincipalStatusMeta(p.statusKerjasama).label,
            ]),
          },
        ],
      });
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'PDF Mitra Diunduh',
        message: `Berhasil mengunduh ${filteredPrincipals.length} data mitra (PDF).`,
      });
      return;
    }
    const fileName = `database-klien-gmg-${stamp}.pdf`;
    await exportTablesToPdf({
      title: 'Database Klien',
      subtitle: `${filteredKlienPins.length} data klien`,
      fileName,
      sections: [
        {
          title: 'Daftar Klien',
          headers: ['Nama Klien', 'Kategori', 'Industri', 'Kota', 'PIC', 'Est. Nilai (Jt)'],
          rows: filteredKlienPins.map((pin) => [
            pin.namaLokasi,
            getKlienKategoriMeta(pin.kategori).label,
            pin.industri || '-',
            resolveNamaKota(pin.alamatLengkap, pin.kotaProvinsi),
            pin.kontakPic || '-',
            pin.estimasiNilaiJutaRp,
          ]),
        },
      ],
    });
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'PDF Klien Diunduh',
      message: `Berhasil mengunduh ${filteredKlienPins.length} data klien (PDF).`,
    });
  } catch {
    pushFeedback({ ok: false, message: 'Gagal mengekspor PDF.' });
  }
}

export async function importDatabaseXlsxFile(params: {
  file: File;
  activeTab: DatabaseTabId;
  actorName: string;
  setSavedGeoPins: (fn: (prev: GeoMarketingPin[]) => GeoMarketingPin[]) => void;
  setPelangganRecords: (fn: (prev: PelangganRecord[]) => PelangganRecord[]) => void;
  setPrincipalRecords: (fn: (prev: PrincipalRecord[]) => PrincipalRecord[]) => void;
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const {
    file, activeTab, actorName, setSavedGeoPins, setPelangganRecords, setPrincipalRecords, pushFeedback,
  } = params;
  const buffer = await file.arrayBuffer();
  const parsed = await parseDatabaseXlsxBuffer(file.name, buffer, actorName, {
    preferEntity: activeTab === 'mitra' ? 'mitra' : 'klien',
  });
  if (!parsed.ok) {
    pushFeedback({ ok: false, fileName: file.name, message: parsed.message });
    return;
  }

  const summaryParts: string[] = [];
  if (parsed.pins.length > 0) {
    await Promise.all(parsed.pins.map((pin) => saveLocalGeoMarketingPin(pin)));
    setSavedGeoPins((prev) => upsertById(prev, parsed.pins));
    const totalRiwayat = parsed.pins.reduce((s, p) => s + (p.riwayat?.length ?? 0), 0);
    const totalDoc = parsed.pins.reduce((s, p) => s + (p.berkasTerkirim?.length ?? 0), 0);
    summaryParts.push(
      `${parsed.pins.length} klien` +
        (totalRiwayat > 0 ? ` (${totalRiwayat} riwayat)` : '') +
        (totalDoc > 0 ? ` (${totalDoc} dokumen)` : ''),
    );
  }
  if (parsed.pelanggan.length > 0) {
    await Promise.all(parsed.pelanggan.map((p) => saveLocalPelanggan(p)));
    setPelangganRecords((prev) => upsertById(prev, parsed.pelanggan));
    summaryParts.push(`${parsed.pelanggan.length} layanan pelanggan`);
  }
  if (parsed.principals.length > 0) {
    await Promise.all(parsed.principals.map((item) => saveLocalPrincipal(item)));
    setPrincipalRecords((prev) =>
      sortPrincipalLatestFirst(upsertById(prev, parsed.principals)),
    );
    const totalProduk = parsed.principals.reduce((s, m) => s + m.produk.length, 0);
    const totalRiwayat = parsed.principals.reduce((s, m) => s + m.riwayat.length, 0);
    summaryParts.push(
      `${parsed.principals.length} mitra` +
        (totalProduk > 0 ? ` (${totalProduk} produk)` : '') +
        (totalRiwayat > 0 ? ` (${totalRiwayat} riwayat)` : ''),
    );
  }

  pushFeedback({
    ok: true,
    mediaKind: 'upload',
    fileName: file.name,
    title: 'Impor Excel Berhasil',
    message: `Berhasil mengimpor ${summaryParts.join(', ')} dari ${file.name}.`,
  });
}

export async function importDatabaseTextFile(params: {
  file: File;
  activeTab: DatabaseTabId;
  actorName: string;
  setSavedGeoPins: (fn: (prev: GeoMarketingPin[]) => GeoMarketingPin[]) => void;
  setPelangganRecords: (fn: (prev: PelangganRecord[]) => PelangganRecord[]) => void;
  setPrincipalRecords: (fn: (prev: PrincipalRecord[]) => PrincipalRecord[]) => void;
  pushFeedback: (p: DatabaseFeedbackPayload) => void;
}) {
  const {
    file, activeTab, actorName, setSavedGeoPins, setPelangganRecords, setPrincipalRecords, pushFeedback,
  } = params;
  const text = await file.text();
  if (activeTab === 'mitra') {
    const parsed = parseMitraImportFile(file.name, text, actorName);
    if (!parsed.ok) {
      pushFeedback({ ok: false, fileName: file.name, message: parsed.message });
      return;
    }
    await Promise.all(parsed.principals.map((item) => saveLocalPrincipal(item)));
    setPrincipalRecords((prev) =>
      sortPrincipalLatestFirst(upsertById(prev, parsed.principals)),
    );
    pushFeedback({
      ok: true,
      mediaKind: 'upload',
      fileName: file.name,
      title: 'Impor Mitra Berhasil',
      message: `Berhasil mengimpor ${parsed.principals.length} data mitra dari ${file.name}.`,
    });
    return;
  }

  const parsed = parseKlienImportFile(file.name, text, actorName);
  if (!parsed.ok) {
    pushFeedback({ ok: false, fileName: file.name, message: parsed.message });
    return;
  }
  await Promise.all(parsed.pins.map((pin) => saveLocalGeoMarketingPin(pin)));
  setSavedGeoPins((prev) => upsertById(prev, parsed.pins));
  const importedPelanggan = parsed.pelanggan ?? [];
  if (importedPelanggan.length > 0) {
    await Promise.all(importedPelanggan.map((p) => saveLocalPelanggan(p)));
    setPelangganRecords((prev) => upsertById(prev, importedPelanggan));
  }
  pushFeedback({
    ok: true,
    mediaKind: 'upload',
    fileName: file.name,
    title: 'Impor Klien Berhasil',
    message:
      `Berhasil mengimpor ${parsed.pins.length} data klien` +
      (importedPelanggan.length > 0
        ? ` & ${importedPelanggan.length} layanan pelanggan`
        : '') +
      ` dari ${file.name}.`,
  });
}
