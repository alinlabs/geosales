/**
 * Helper primitif dan mapper SQL D1 (core/operasional):
 * Pencapaian, Keuangan, Anggaran, Catatan, Dokumen Drive, dan Legalitas.
 */

import type {
  AlamatHirarki,
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumGambar,
  CatatanUmumKategori,
  CatatanUmumRecord,
  CatatanUmumStatus,
  DokumenFilingRecord,
  DokumenFilingStatus,
  DokumenFilingTipe,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  MilestoneFase,
  MilestoneHistoryEntry,
  MilestoneStatus,
} from '@/types/blueprint';

export type SqlRow = Record<string, unknown>;

export function str(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

export function optStr(val: unknown): string | undefined {
  const s = typeof val === 'string' ? val.trim() : '';
  return s ? s : undefined;
}

export function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function optNum(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

export function bool(val: unknown): boolean {
  return val === true || val === 1 || val === '1';
}

export function parseJsonSafe<T>(raw: unknown): T | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function parseAlamatFromRow(row: SqlRow): AlamatHirarki | undefined {
  const fields = {
    provinsiId: optStr(row.provinsi_id),
    provinsi: str(row.provinsi),
    kotaKabId: optStr(row.kota_kab_id),
    kotaKab: str(row.kota_kab),
    kecamatanId: optStr(row.kecamatan_id),
    kecamatan: str(row.kecamatan),
    desaKelurahanId: optStr(row.desa_kelurahan_id),
    desaKelurahan: str(row.desa_kelurahan),
    detailJalan: str(row.detail_jalan),
    rt: str(row.rt),
    rw: str(row.rw),
    kodePos: str(row.kode_pos),
  };
  const hasAny =
    fields.provinsi ||
    fields.kotaKab ||
    fields.kecamatan ||
    fields.desaKelurahan ||
    fields.detailJalan ||
    fields.rt ||
    fields.rw ||
    fields.kodePos;
  return hasAny ? fields : undefined;
}

export function serializeAlamatToRow(alamat?: AlamatHirarki): Record<string, string | null> {
  return {
    provinsi_id: alamat?.provinsiId || null,
    provinsi: alamat?.provinsi || null,
    kota_kab_id: alamat?.kotaKabId || null,
    kota_kab: alamat?.kotaKab || null,
    kecamatan_id: alamat?.kecamatanId || null,
    kecamatan: alamat?.kecamatan || null,
    desa_kelurahan_id: alamat?.desaKelurahanId || null,
    desa_kelurahan: alamat?.desaKelurahan || null,
    detail_jalan: alamat?.detailJalan || null,
    rt: alamat?.rt || null,
    rw: alamat?.rw || null,
    kode_pos: alamat?.kodePos || null,
  };
}

// ============================================================================
// 1. PENCAPAIAN (MILESTONE)
// ============================================================================

export function sqlRowToMilestone(row: SqlRow): MilestoneChecklistItem {
  const rawRiwayat = Array.isArray(row.riwayat_pencapaian)
    ? (row.riwayat_pencapaian as SqlRow[])
    : [];
  const riwayat: MilestoneHistoryEntry[] = rawRiwayat.map((r) => ({
    id: str(r.id),
    progresPersen: num(r.progres_persen, 0),
    previousProgresPersen: optNum(r.progres_sebelumnya),
    status: (str(r.status, 'belum') as MilestoneStatus),
    previousStatus: optStr(r.status_sebelumnya) as MilestoneStatus | undefined,
    catatanPencapaian: str(r.catatan_pencapaian),
    olehNama: str(r.oleh_nama, 'Tim Internal'),
    createdAtIso: str(r.dibuat_pada, new Date().toISOString()),
  }));

  const nowIso = new Date().toISOString();
  return {
    id: str(row.id),
    fase: (str(row.fase, 'Target Internal') as MilestoneFase),
    judul: str(row.judul),
    deskripsi: str(row.deskripsi),
    pic: str(row.penanggung_jawab, 'Tim Internal'),
    targetWaktu: str(row.target_waktu),
    status: (str(row.status, 'belum') as MilestoneStatus),
    progresPersen: num(row.progres_persen, 0),
    buktiPencapaian: str(row.bukti_pencapaian),
    custom: bool(row.kustom),
    hasBeenUpdated: bool(row.pernah_diperbarui) || riwayat.length > 0,
    updatedByNama: optStr(row.diperbarui_oleh_nama) ?? null,
    createdAtIso: optStr(row.dibuat_pada),
    updatedAtIso: str(row.diperbarui_pada, nowIso),
    ...(riwayat.length > 0 ? { riwayat } : {}),
  };
}

export function milestoneToSqlRow(item: MilestoneChecklistItem): SqlRow {
  return {
    id: item.id,
    fase: item.fase,
    judul: item.judul,
    deskripsi: item.deskripsi,
    penanggung_jawab: item.pic,
    target_waktu: item.targetWaktu,
    status: item.status,
    progres_persen: Math.max(0, Math.min(100, Math.round(item.progresPersen || 0))),
    bukti_pencapaian: item.buktiPencapaian ?? '',
    kustom: item.custom ? 1 : 0,
    pernah_diperbarui: item.hasBeenUpdated ? 1 : 0,
    diperbarui_oleh_nama: item.updatedByNama ?? null,
    dibuat_pada: item.createdAtIso ?? item.updatedAtIso,
    diperbarui_pada: item.updatedAtIso,
    riwayat_pencapaian: (item.riwayat ?? []).map((r) => ({
      id: r.id,
      progres_persen: r.progresPersen,
      progres_sebelumnya: r.previousProgresPersen ?? null,
      status: r.status,
      status_sebelumnya: r.previousStatus ?? null,
      catatan_pencapaian: r.catatanPencapaian,
      oleh_nama: r.olehNama,
      dibuat_pada: r.createdAtIso,
    })),
  };
}

// ============================================================================
// 2. KEUANGAN UMUM
// ============================================================================

export function sqlRowToFinanceEntry(row: SqlRow): LeanFinanceEntry {
  const jenisRaw = str(row.jenis, 'pengeluaran');
  const jenis: LeanFinanceEntry['jenis'] =
    jenisRaw === 'rencana' || jenisRaw === 'pemasukan' ? jenisRaw : 'pengeluaran';
  const divRaw = str(row.divisi, 'korporat');
  const divisi: LeanFinanceEntry['divisi'] =
    divRaw === 'gmg_technology' || divRaw === 'ruangkarya' ? divRaw : 'korporat';

  return {
    id: str(row.id),
    tanggal: str(row.tanggal),
    jenis,
    kategoriPos: str(row.kategori_pos),
    divisi,
    deskripsi: str(row.deskripsi),
    nominalRp: num(row.nominal_rp, 0),
    referensiDokumen: str(row.referensi_dokumen),
    rencanaId: optStr(row.id_rencana),
    buktiUrl: optStr(row.url_bukti_imagekit),
    buktiFileName: optStr(row.nama_berkas_bukti),
    buktiFileId: optStr(row.id_berkas_imagekit),
    recordedByNama: str(row.dicatat_oleh_nama, 'Tim Internal'),
    createdAtIso: str(row.dibuat_pada, str(row.diperbarui_pada, new Date().toISOString())),
  };
}

export function financeEntryToSqlRow(entry: LeanFinanceEntry): SqlRow {
  return {
    id: entry.id,
    tanggal: entry.tanggal,
    jenis: entry.jenis,
    kategori_pos: entry.kategoriPos.trim() || 'Umum',
    divisi: entry.divisi || 'korporat',
    deskripsi: entry.deskripsi,
    nominal_rp: Math.max(1, Math.round(entry.nominalRp || 0)),
    referensi_dokumen: entry.referensiDokumen ?? '',
    id_rencana: entry.rencanaId || null,
    url_bukti_imagekit: entry.buktiUrl || null,
    nama_berkas_bukti: entry.buktiFileName || null,
    id_berkas_imagekit: entry.buktiFileId || null,
    dicatat_oleh_nama: entry.recordedByNama || 'Tim Internal',
    dibuat_pada: entry.createdAtIso,
  };
}

// ============================================================================
// 3. RENCANA ANGGARAN
// ============================================================================

export function sqlRowToBudgetPlan(row: SqlRow): BudgetPlanRow {
  const b1 = num(row.bulan_1_rp, 0);
  const b2 = num(row.bulan_2_rp, 0);
  const b3 = num(row.bulan_3_rp, 0);
  const total = optNum(row.anggaran_rp);
  return {
    id: str(row.id),
    pos: str(row.pos_anggaran),
    tipe: str(row.tipe, 'biaya') === 'target_omzet' ? 'target_omzet' : 'biaya',
    keterangan: str(row.keterangan),
    anggaranRp: total !== undefined ? total : b1 + b2 + b3,
    bulan1Rp: b1,
    bulan2Rp: b2,
    bulan3Rp: b3,
    custom: bool(row.kustom),
    updatedAtIso: optStr(row.diperbarui_pada),
  };
}

export function budgetPlanToSqlRow(row: BudgetPlanRow): SqlRow {
  const amount =
    typeof row.anggaranRp === 'number' && Number.isFinite(row.anggaranRp)
      ? Math.max(0, Math.round(row.anggaranRp))
      : Math.max(0, Math.round((row.bulan1Rp || 0) + (row.bulan2Rp || 0) + (row.bulan3Rp || 0)));
  return {
    id: row.id,
    pos_anggaran: row.pos,
    tipe: row.tipe === 'target_omzet' ? 'target_omzet' : 'biaya',
    keterangan: row.keterangan ?? '',
    anggaran_rp: amount,
    bulan_1_rp: Math.max(0, Math.round(row.bulan1Rp || 0)),
    bulan_2_rp: Math.max(0, Math.round(row.bulan2Rp || 0)),
    bulan_3_rp: Math.max(0, Math.round(row.bulan3Rp || 0)),
    kustom: row.custom === false ? 0 : 1,
    diperbarui_pada: row.updatedAtIso ?? new Date().toISOString(),
  };
}

// ============================================================================
// 4. CATATAN UMUM & LAMPIRAN GAMBAR
// ============================================================================

export function sqlRowToNote(row: SqlRow): CatatanUmumRecord {
  const rawImgs = Array.isArray(row.lampiran_gambar)
    ? (row.lampiran_gambar as SqlRow[])
    : [];
  const gambar: CatatanUmumGambar[] = rawImgs.map((g) => ({
    id: str(g.id),
    fileName: str(g.nama_berkas, 'lampiran.jpg'),
    mimeType: str(g.tipe_mime, 'image/jpeg'),
    sizeBytes: num(g.ukuran_byte, 0),
    url: optStr(g.url_imagekit),
    fileId: optStr(g.id_berkas_imagekit),
    mediaId: optStr(g.id_media_lokal),
    uploadedAtIso: str(g.diunggah_pada, new Date().toISOString()),
  }));

  const statusRaw = str(row.status, 'terbuka');
  const status: CatatanUmumStatus =
    statusRaw === 'selesai' || statusRaw === 'arsip' ? statusRaw : 'terbuka';
  const nowIso = new Date().toISOString();

  return {
    id: str(row.id),
    judul: str(row.judul),
    kategori: (str(row.kategori, 'Umum') as CatatanUmumKategori),
    isi: str(row.isi),
    disematkan: bool(row.disematkan),
    status,
    ...(gambar.length > 0 ? { gambar } : {}),
    ditulisOlehUserId: str(row.id_penulis),
    ditulisOlehNama: str(row.nama_penulis, 'Tim Internal'),
    createdAtIso: str(row.dibuat_pada, nowIso),
    updatedAtIso: str(row.diperbarui_pada, nowIso),
  };
}

export function noteToSqlRow(note: CatatanUmumRecord): SqlRow {
  return {
    id: note.id,
    judul: note.judul,
    kategori: note.kategori || 'Umum',
    isi: note.isi,
    disematkan: note.disematkan ? 1 : 0,
    status: note.status || 'terbuka',
    id_penulis: note.ditulisOlehUserId || null,
    nama_penulis: note.ditulisOlehNama || 'Tim Internal',
    dibuat_pada: note.createdAtIso,
    diperbarui_pada: note.updatedAtIso,
    lampiran_gambar: (note.gambar ?? []).map((g) => ({
      id: g.id,
      nama_berkas: g.fileName,
      tipe_mime: g.mimeType,
      ukuran_byte: Math.max(0, Math.round(g.sizeBytes || 0)),
      url_imagekit: g.url || null,
      id_berkas_imagekit: g.fileId || null,
      id_media_lokal: g.mediaId || null,
      diunggah_pada: g.uploadedAtIso,
    })),
  };
}

// ============================================================================
// 5. DOKUMEN GOOGLE DRIVE
// ============================================================================

export function sqlRowToFilingDoc(row: SqlRow): DokumenFilingRecord {
  const divRaw = str(row.divisi, 'korporat');
  const divisi: DokumenFilingRecord['divisi'] =
    divRaw === 'gmg_technology' || divRaw === 'ruangkarya' ? divRaw : 'korporat';
  const tipeRaw = str(row.tipe_dokumen, 'file');
  const tipe: DokumenFilingTipe =
    tipeRaw === 'docs' || tipeRaw === 'sheets' ? tipeRaw : 'file';
  const statusRaw = str(row.status_arsip, 'aktif');
  const statusFiling: DokumenFilingStatus =
    statusRaw === 'verifikasi' || statusRaw === 'arsip' ? statusRaw : 'aktif';
  const parsedSheet = parseJsonSafe<string[][]>(row.konten_sheet_json);
  const nowIso = new Date().toISOString();

  return {
    id: str(row.id),
    judul: str(row.judul),
    kategoriRak: str(row.kategori_rak, 'Umum'),
    nomorDokumen: str(row.nomor_dokumen, '-'),
    tanggalDokumen: str(row.tanggal_dokumen, nowIso.slice(0, 10)),
    divisi,
    ringkasan: str(row.ringkasan),
    namaFile: optStr(row.nama_berkas) ?? null,
    ukuranByte: optNum(row.ukuran_byte) ?? null,
    mimeType: optStr(row.tipe_mime) ?? null,
    mediaId: null,
    urlBerkas: optStr(row.url_berkas) ?? null,
    statusFiling,
    diarsipOlehNama: str(row.diarsipkan_oleh_nama, 'Tim Internal'),
    tipe,
    googleFileId: optStr(row.id_berkas_google) ?? null,
    googleEmbedUrl: optStr(row.url_sematan_google) ?? null,
    kontenDocs: typeof row.konten_docs === 'string' ? row.konten_docs : undefined,
    kontenSheet: Array.isArray(parsedSheet) ? parsedSheet : undefined,
    sumber: str(row.sumber, 'google_apps_script') === 'lokal' ? 'lokal' : 'google_apps_script',
    createdAtIso: str(row.dibuat_pada, nowIso),
    updatedAtIso: str(row.diperbarui_pada, nowIso),
  };
}

export function filingDocToSqlRow(doc: DokumenFilingRecord): SqlRow {
  return {
    id: doc.id,
    judul: doc.judul,
    kategori_rak: doc.kategoriRak || 'Umum',
    nomor_dokumen: doc.nomorDokumen || '-',
    tanggal_dokumen: doc.tanggalDokumen,
    divisi: doc.divisi || 'korporat',
    ringkasan: doc.ringkasan ?? '',
    tipe_dokumen: doc.tipe ?? 'file',
    nama_berkas: doc.namaFile ?? null,
    ukuran_byte: doc.ukuranByte ?? null,
    tipe_mime: doc.mimeType ?? null,
    url_berkas: doc.urlBerkas ?? null,
    id_berkas_google: doc.googleFileId ?? null,
    url_sematan_google: doc.googleEmbedUrl ?? null,
    konten_docs: doc.kontenDocs ?? null,
    konten_sheet_json: doc.kontenSheet ? JSON.stringify(doc.kontenSheet) : null,
    sumber: doc.sumber ?? 'google_apps_script',
    status_arsip: doc.statusFiling || 'aktif',
    diarsipkan_oleh_nama: doc.diarsipOlehNama || 'Tim Internal',
    dibuat_pada: doc.createdAtIso,
    diperbarui_pada: doc.updatedAtIso,
  };
}

// ============================================================================
// 6. DAFTAR PERIKSA LEGALITAS
// ============================================================================

export function sqlRowToLegalChecklist(row: SqlRow): BlueprintLegalChecklistItem {
  const statusRaw = str(row.status, 'belum');
  const status: BlueprintLegalChecklistItem['status'] =
    statusRaw === 'proses' || statusRaw === 'selesai' ? statusRaw : 'belum';
  const tenggatRaw = str(row.tenggat_waktu, 'Minggu 1');
  const tenggatWaktu: BlueprintLegalChecklistItem['tenggatWaktu'] =
    tenggatRaw === 'Minggu 2' ? 'Minggu 2' : 'Minggu 1';

  return {
    id: str(row.id),
    komponen: str(row.komponen),
    targetTindakan: str(row.target_tindakan),
    pic: str(row.penanggung_jawab),
    tenggatWaktu,
    kondisiAwal: str(row.kondisi_awal),
    kondisiSaatIni: str(row.kondisi_saat_ini),
    status,
    catatan: str(row.catatan),
    updatedAtIso: str(row.diperbarui_pada, new Date().toISOString()),
    updatedByEmail: optStr(row.diperbarui_oleh_email) ?? null,
  };
}

export function legalChecklistToSqlRow(item: BlueprintLegalChecklistItem): SqlRow {
  return {
    id: item.id,
    komponen: item.komponen,
    target_tindakan: item.targetTindakan,
    penanggung_jawab: item.pic,
    tenggat_waktu: item.tenggatWaktu,
    kondisi_awal: item.kondisiAwal,
    kondisi_saat_ini: item.kondisiSaatIni,
    status: item.status,
    catatan: item.catatan ?? '',
    diperbarui_oleh_email: item.updatedByEmail ?? null,
    diperbarui_pada: item.updatedAtIso,
  };
}
