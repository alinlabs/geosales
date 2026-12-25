/**
 * Mapper dua-arah murni antara baris SQL Cloudflare D1 (snake_case Bahasa Indonesia)
 * dan model TypeScript aplikasi (camelCase).
 * Tanpa efek samping & tanpa dependensi browser/Node sehingga mudah diuji unit test.
 */

import type {
  AlamatHirarki,
  BlueprintDivisiId,
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumGambar,
  CatatanUmumKategori,
  CatatanUmumRecord,
  CatatanUmumStatus,
  CrmKategoriRecord,
  CrmRecord,
  DokumenFilingRecord,
  DokumenFilingStatus,
  DokumenFilingTipe,
  EntityHistoryNote,
  GeoMarketingPin,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  MilestoneFase,
  MilestoneHistoryEntry,
  MilestoneStatus,
  MitraSpesialisasi,
  PelangganProjectItem,
  PelangganProjectKey,
  PelangganProjectProgressLog,
  PelangganProjectStatus,
  PelangganRecord,
  PrincipalHistoryEntry,
  PrincipalHistoryKategori,
  PrincipalProductItem,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
  SentDocumentKategori,
  SentDocumentRecord,
} from '@/types/blueprint';

type SqlRow = Record<string, unknown>;

function str(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

function optStr(val: unknown): string | undefined {
  const s = typeof val === 'string' ? val.trim() : '';
  return s ? s : undefined;
}

function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function optNum(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function bool(val: unknown): boolean {
  return val === true || val === 1 || val === '1';
}

function parseJsonSafe<T>(raw: unknown): T | undefined {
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

function parseAlamatFromRow(row: SqlRow): AlamatHirarki | undefined {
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

function serializeAlamatToRow(alamat?: AlamatHirarki): Record<string, string | null> {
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

// ============================================================================
// 7. KLIEN (GEOMARKETING PINS + RIWAYAT + DOKUMEN TERKIRIM)
// ============================================================================

function sqlRowToSentDoc(doc: SqlRow): SentDocumentRecord {
  return {
    id: str(doc.id),
    namaBerkas: str(doc.nama_berkas),
    kategoriDokumen: (str(doc.kategori_dokumen, 'Lainnya') as SentDocumentKategori),
    tanggalKirim: str(doc.tanggal_kirim),
    catatan: str(doc.catatan),
    tautanEksternal: optStr(doc.tautan_eksternal),
    fileName: optStr(doc.nama_berkas_lampiran),
    mimeType: optStr(doc.tipe_mime),
    sizeBytes: optNum(doc.ukuran_byte),
    dikirimOlehNama: str(doc.dikirim_oleh_nama, 'Tim Internal'),
    createdAtIso: str(doc.dibuat_pada, new Date().toISOString()),
  };
}

function sentDocToSqlRow(doc: SentDocumentRecord): SqlRow {
  return {
    id: doc.id,
    nama_berkas: doc.namaBerkas,
    kategori_dokumen: doc.kategoriDokumen || 'Lainnya',
    tanggal_kirim: doc.tanggalKirim,
    catatan: doc.catatan ?? '',
    tautan_eksternal: doc.tautanEksternal || null,
    nama_berkas_lampiran: doc.fileName || null,
    tipe_mime: doc.mimeType || null,
    ukuran_byte: doc.sizeBytes ?? null,
    dikirim_oleh_nama: doc.dikirimOlehNama || 'Tim Internal',
    dibuat_pada: doc.createdAtIso,
  };
}

export function sqlRowToGeoMarketingPin(row: SqlRow): GeoMarketingPin {
  const alamatLengkap = parseAlamatFromRow(row);
  const kontakPerusahaan = {
    ...(optStr(row.situs_web) ? { website: optStr(row.situs_web) } : {}),
    ...(optStr(row.telepon_perusahaan) ? { telepon: optStr(row.telepon_perusahaan) } : {}),
    ...(optStr(row.whatsapp_perusahaan) ? { whatsapp: optStr(row.whatsapp_perusahaan) } : {}),
    ...(optStr(row.email_perusahaan) ? { email: optStr(row.email_perusahaan) } : {}),
  };
  const pic = {
    ...(optStr(row.nama_pic) ? { nama: optStr(row.nama_pic) } : {}),
    ...(optStr(row.jabatan_pic) ? { jabatan: optStr(row.jabatan_pic) } : {}),
    ...(optStr(row.whatsapp_pic) ? { whatsapp: optStr(row.whatsapp_pic) } : {}),
    ...(optStr(row.email_pic) ? { email: optStr(row.email_pic) } : {}),
  };
  const rawRiwayat = Array.isArray(row.riwayat_klien)
    ? (row.riwayat_klien as SqlRow[])
    : [];
  const riwayat: EntityHistoryNote[] = rawRiwayat.map((r) => ({
    id: str(r.id),
    judul: str(r.judul),
    detail: str(r.detail),
    kategori: str(r.kategori, 'Catatan Aktivitas'),
    tanggal: optStr(r.tanggal),
    respon: optStr(r.respon),
    olehNama: str(r.oleh_nama, 'Tim Internal'),
    createdAtIso: str(r.dibuat_pada, new Date().toISOString()),
  }));
  const rawDocs = Array.isArray(row.dokumen_terkirim_klien)
    ? (row.dokumen_terkirim_klien as SqlRow[])
    : [];
  const berkasTerkirim = rawDocs.map(sqlRowToSentDoc);
  const nowIso = new Date().toISOString();

  return {
    id: str(row.id),
    namaLokasi: str(row.nama_lokasi),
    kategori: (str(row.kategori, 'lead') as CrmKategoriRecord),
    industri: str(row.industri, 'Umum'),
    kotaProvinsi: str(row.kota_provinsi, '-'),
    alamatSingkat: str(row.alamat_singkat),
    ...(alamatLengkap ? { alamatLengkap } : {}),
    kontakPic: str(row.kontak_pic_ringkas),
    ...(Object.keys(kontakPerusahaan).length > 0 ? { kontakPerusahaan } : {}),
    ...(Object.keys(pic).length > 0 ? { pic } : {}),
    divisiMinat: (str(row.divisi_minat, 'gmg_technology') as BlueprintDivisiId),
    statusPipeline: (str(row.status_pipeline, 'prospek_baru') as CrmRecord['statusPipeline']),
    estimasiNilaiJutaRp: num(row.estimasi_nilai_juta_rp, 0),
    latitude: num(row.garis_lintang, -6.2),
    longitude: num(row.garis_bujur, 106.816666),
    catatanLapangan: str(row.catatan_lapangan),
    ...(riwayat.length > 0 ? { riwayat } : {}),
    ...(berkasTerkirim.length > 0 ? { berkasTerkirim } : {}),
    createdByNama: str(row.dibuat_oleh_nama, 'Tim Internal'),
    createdAtIso: str(row.dibuat_pada, nowIso),
    updatedAtIso: str(row.diperbarui_pada, nowIso),
  };
}

export function geoMarketingPinToSqlRow(pin: GeoMarketingPin): SqlRow {
  return {
    id: pin.id,
    nama_lokasi: pin.namaLokasi,
    kategori: pin.kategori,
    industri: pin.industri || 'Umum',
    kota_provinsi: pin.kotaProvinsi || '-',
    alamat_singkat: pin.alamatSingkat ?? '',
    ...serializeAlamatToRow(pin.alamatLengkap),
    kontak_pic_ringkas: pin.kontakPic ?? '',
    situs_web: pin.kontakPerusahaan?.website || null,
    telepon_perusahaan: pin.kontakPerusahaan?.telepon || null,
    whatsapp_perusahaan: pin.kontakPerusahaan?.whatsapp || null,
    email_perusahaan: pin.kontakPerusahaan?.email || null,
    nama_pic: pin.pic?.nama || null,
    jabatan_pic: pin.pic?.jabatan || null,
    whatsapp_pic: pin.pic?.whatsapp || null,
    email_pic: pin.pic?.email || null,
    divisi_minat: pin.divisiMinat || 'gmg_technology',
    status_pipeline: pin.statusPipeline || 'prospek_baru',
    estimasi_nilai_juta_rp: Math.max(0, Math.round(pin.estimasiNilaiJutaRp || 0)),
    garis_lintang: Number.isFinite(pin.latitude) ? pin.latitude : null,
    garis_bujur: Number.isFinite(pin.longitude) ? pin.longitude : null,
    catatan_lapangan: pin.catatanLapangan ?? '',
    dibuat_oleh_nama: pin.createdByNama || 'Tim Internal',
    dibuat_pada: pin.createdAtIso,
    diperbarui_pada: pin.updatedAtIso,
    riwayat_klien: (pin.riwayat ?? []).map((r) => ({
      id: r.id,
      judul: r.judul,
      detail: r.detail,
      kategori: r.kategori,
      tanggal: r.tanggal || null,
      respon: r.respon || null,
      oleh_nama: r.olehNama,
      dibuat_pada: r.createdAtIso,
    })),
    dokumen_terkirim_klien: (pin.berkasTerkirim ?? []).map(sentDocToSqlRow),
  };
}

// ============================================================================
// 8. LAYANAN PELANGGAN (MATRIKS 6 LINI SOLUSI)
// ============================================================================

const PELANGGAN_KEYS: readonly PelangganProjectKey[] = [
  'crm',
  'hris',
  'finance',
  'it_produk',
  'cetakan',
  'printing_mesin',
];

function createEmptyProjectItem(key: PelangganProjectKey, nowIso: string): PelangganProjectItem {
  return {
    key,
    status: 'belum',
    detailProgress: '',
    updatedAtIso: nowIso,
    updatedByNama: null,
    riwayat: [],
  };
}

export function sqlRowToPelanggan(row: SqlRow): PelangganRecord {
  const nowIso = new Date().toISOString();
  const projects: Record<PelangganProjectKey, PelangganProjectItem> = {
    crm: createEmptyProjectItem('crm', nowIso),
    hris: createEmptyProjectItem('hris', nowIso),
    finance: createEmptyProjectItem('finance', nowIso),
    it_produk: createEmptyProjectItem('it_produk', nowIso),
    cetakan: createEmptyProjectItem('cetakan', nowIso),
    printing_mesin: createEmptyProjectItem('printing_mesin', nowIso),
  };

  const rawLayanan = Array.isArray(row.layanan) ? (row.layanan as SqlRow[]) : [];
  for (const l of rawLayanan) {
    const kunci = str(l.kunci_layanan) as PelangganProjectKey;
    if (!PELANGGAN_KEYS.includes(kunci)) continue;
    const rawRiwayat = Array.isArray(l.riwayat) ? (l.riwayat as SqlRow[]) : [];
    const riwayat: PelangganProjectProgressLog[] = rawRiwayat.map((r) => ({
      id: str(r.id),
      kegiatan: optStr(r.kegiatan) as PelangganProjectProgressLog['kegiatan'],
      status: str(r.status, 'belum') as PelangganProjectStatus,
      previousStatus: optStr(r.status_sebelumnya) as PelangganProjectStatus | undefined,
      detail: str(r.detail),
      tanggalPenawaran: optStr(r.tanggal_penawaran),
      respon: optStr(r.respon),
      estimasiNilaiRp: optNum(r.estimasi_nilai_rp),
      previousEstimasiNilaiRp: optNum(r.estimasi_nilai_sebelumnya_rp),
      olehNama: str(r.oleh_nama, 'Tim Internal'),
      createdAtIso: str(r.dibuat_pada, nowIso),
    }));

    const hasCompetitor =
      Boolean(optStr(l.kompetitor_nama_produk)) ||
      Boolean(optStr(l.kompetitor_penyedia)) ||
      Boolean(optStr(l.kompetitor_lama_kontrak)) ||
      optNum(l.kompetitor_estimasi_harga_rp) !== undefined;

    projects[kunci] = {
      key: kunci,
      status: str(l.status, 'belum') as PelangganProjectStatus,
      detailProgress: str(l.detail_progres),
      estimasiNilaiRp: optNum(l.estimasi_nilai_rp),
      ...(hasCompetitor
        ? {
            informasiPengguna: {
              namaProduk: str(l.kompetitor_nama_produk),
              provider: str(l.kompetitor_penyedia),
              lamaKontrak: str(l.kompetitor_lama_kontrak),
              estHargaRp: optNum(l.kompetitor_estimasi_harga_rp),
            },
          }
        : {}),
      updatedAtIso: str(l.diperbarui_pada, nowIso),
      updatedByNama: optStr(l.diperbarui_oleh_nama) ?? null,
      riwayat,
    };
  }

  return {
    id: str(row.id),
    namaPelanggan: str(row.nama_pelanggan),
    industriPerusahaan: str(row.industri_perusahaan, 'Umum'),
    kontak: str(row.kontak),
    namaPic: str(row.nama_pic),
    jabatanPic: str(row.jabatan_pic),
    catatanUmum: str(row.catatan_umum),
    projects,
    createdByNama: str(row.dibuat_oleh_nama, 'Tim Internal'),
    createdAtIso: str(row.dibuat_pada, nowIso),
    updatedAtIso: str(row.diperbarui_pada, nowIso),
  };
}

export function pelangganToSqlRow(rec: PelangganRecord): SqlRow {
  return {
    id: rec.id,
    nama_pelanggan: rec.namaPelanggan,
    industri_perusahaan: rec.industriPerusahaan || 'Umum',
    kontak: rec.kontak ?? '',
    nama_pic: rec.namaPic ?? '',
    jabatan_pic: rec.jabatanPic ?? '',
    catatan_umum: rec.catatanUmum ?? '',
    dibuat_oleh_nama: rec.createdByNama || 'Tim Internal',
    dibuat_pada: rec.createdAtIso,
    diperbarui_pada: rec.updatedAtIso,
    layanan: PELANGGAN_KEYS.map((key) => {
      const item = rec.projects?.[key];
      return {
        id: `${rec.id}__${key}`,
        kunci_layanan: key,
        status: item?.status ?? 'belum',
        detail_progres: item?.detailProgress ?? '',
        estimasi_nilai_rp: item?.estimasiNilaiRp ?? null,
        kompetitor_nama_produk: item?.informasiPengguna?.namaProduk || null,
        kompetitor_penyedia: item?.informasiPengguna?.provider || null,
        kompetitor_lama_kontrak: item?.informasiPengguna?.lamaKontrak || null,
        kompetitor_estimasi_harga_rp: item?.informasiPengguna?.estHargaRp ?? null,
        diperbarui_oleh_nama: item?.updatedByNama || rec.createdByNama || 'Tim Internal',
        diperbarui_pada: item?.updatedAtIso || rec.updatedAtIso,
        riwayat: (item?.riwayat ?? []).map((r) => ({
          id: r.id,
          kegiatan: r.kegiatan || null,
          status: r.status,
          status_sebelumnya: r.previousStatus || null,
          detail: r.detail,
          tanggal_penawaran: r.tanggalPenawaran || null,
          respon: r.respon || null,
          estimasi_nilai_rp: r.estimasiNilaiRp ?? null,
          estimasi_nilai_sebelumnya_rp: r.previousEstimasiNilaiRp ?? null,
          oleh_nama: r.olehNama,
          dibuat_pada: r.createdAtIso,
        })),
      };
    }),
  };
}

// ============================================================================
// 9. MITRA / PRINSIPAL
// ============================================================================

export function sqlRowToPrincipal(row: SqlRow): PrincipalRecord {
  const nowIso = new Date().toISOString();
  const alamatLengkap = parseAlamatFromRow(row);
  const kontakPerusahaan = {
    ...(optStr(row.situs_web) ? { website: optStr(row.situs_web) } : {}),
    ...(optStr(row.telepon_perusahaan) ? { telepon: optStr(row.telepon_perusahaan) } : {}),
    ...(optStr(row.whatsapp_perusahaan) ? { whatsapp: optStr(row.whatsapp_perusahaan) } : {}),
    ...(optStr(row.email_perusahaan) ? { email: optStr(row.email_perusahaan) } : {}),
  };
  const pic = {
    ...(optStr(row.nama_pic) ? { nama: optStr(row.nama_pic) } : {}),
    ...(optStr(row.jabatan_pic) ? { jabatan: optStr(row.jabatan_pic) } : {}),
    ...(optStr(row.whatsapp_pic) ? { whatsapp: optStr(row.whatsapp_pic) } : {}),
    ...(optStr(row.email_pic) ? { email: optStr(row.email_pic) } : {}),
  };

  const rawProduk = Array.isArray(row.produk_mitra) ? (row.produk_mitra as SqlRow[]) : [];
  const produk: PrincipalProductItem[] = rawProduk.map((p) => ({
    id: str(p.id),
    namaProduk: str(p.nama_produk),
    sku: str(p.kode_sku, '-'),
    spesialisasi: optStr(p.spesialisasi) as MitraSpesialisasi | undefined,
    kategoriProduk: str(p.kategori_produk, 'Umum'),
    satuan: str(p.satuan, 'unit'),
    minimumOrder: num(p.minimal_order, 1),
    hargaPrincipalRp: num(p.harga_mitra_rp, 0),
    hargaJualRp: num(p.harga_jual_rp, 0),
    garansiSla: str(p.garansi_sla),
    spesifikasi: str(p.spesifikasi),
    aktif: bool(p.aktif),
    updatedAtIso: str(p.diperbarui_pada, nowIso),
    updatedByNama: str(p.diperbarui_oleh_nama, 'Tim Internal'),
  }));

  const rawRiwayat = Array.isArray(row.riwayat_mitra) ? (row.riwayat_mitra as SqlRow[]) : [];
  const riwayat: PrincipalHistoryEntry[] = rawRiwayat.map((r) => ({
    id: str(r.id),
    kategori: str(r.kategori, 'pendaftaran') as PrincipalHistoryKategori,
    tanggal: optStr(r.tanggal),
    judul: str(r.judul),
    detail: str(r.detail),
    respon: optStr(r.respon),
    produkId: optStr(r.id_produk),
    produkNama: optStr(r.nama_produk),
    hargaLamaRp: optNum(r.harga_lama_rp),
    hargaBaruRp: optNum(r.harga_baru_rp),
    statusLama: optStr(r.status_lama) as PrincipalStatus | undefined,
    statusBaru: optStr(r.status_baru) as PrincipalStatus | undefined,
    olehNama: str(r.oleh_nama, 'Tim Internal'),
    createdAtIso: str(r.dibuat_pada, nowIso),
  }));

  const rawDocs = Array.isArray(row.dokumen_terkirim_mitra)
    ? (row.dokumen_terkirim_mitra as SqlRow[])
    : [];
  const berkasTerkirim = rawDocs.map(sqlRowToSentDoc);

  return {
    id: str(row.id),
    namaPrincipal: str(row.nama_mitra),
    kategoriUtama: str(row.kategori_utama, 'IT & Infrastruktur'),
    tierKemitraan: str(row.tingkat_kemitraan, 'supplier_langsung') as PrincipalTier,
    statusKerjasama: str(row.status_kerjasama, 'lead') as PrincipalStatus,
    kotaNegara: str(row.kota_negara, '-'),
    ...(alamatLengkap ? { alamatLengkap } : {}),
    latitude: optNum(row.garis_lintang),
    longitude: optNum(row.garis_bujur),
    website: str(row.situs_web),
    namaPic: str(row.nama_pic),
    jabatanPic: str(row.jabatan_pic),
    kontak: str(row.kontak_ringkas),
    ...(Object.keys(kontakPerusahaan).length > 0 ? { kontakPerusahaan } : {}),
    ...(Object.keys(pic).length > 0 ? { pic } : {}),
    catatanUmum: str(row.catatan_umum),
    produk,
    riwayat,
    ...(berkasTerkirim.length > 0 ? { berkasTerkirim } : {}),
    createdByNama: str(row.dibuat_oleh_nama, 'Tim Internal'),
    createdAtIso: str(row.dibuat_pada, nowIso),
    updatedAtIso: str(row.diperbarui_pada, nowIso),
  };
}

export function principalToSqlRow(rec: PrincipalRecord): SqlRow {
  return {
    id: rec.id,
    nama_mitra: rec.namaPrincipal,
    kategori_utama: rec.kategoriUtama || 'IT & Infrastruktur',
    tingkat_kemitraan: rec.tierKemitraan || 'supplier_langsung',
    status_kerjasama: rec.statusKerjasama || 'lead',
    kota_negara: rec.kotaNegara || '-',
    ...serializeAlamatToRow(rec.alamatLengkap),
    garis_lintang: Number.isFinite(rec.latitude) ? rec.latitude : null,
    garis_bujur: Number.isFinite(rec.longitude) ? rec.longitude : null,
    situs_web: rec.kontakPerusahaan?.website || rec.website || null,
    telepon_perusahaan: rec.kontakPerusahaan?.telepon || null,
    whatsapp_perusahaan: rec.kontakPerusahaan?.whatsapp || null,
    email_perusahaan: rec.kontakPerusahaan?.email || null,
    nama_pic: rec.pic?.nama || rec.namaPic || null,
    jabatan_pic: rec.pic?.jabatan || rec.jabatanPic || null,
    whatsapp_pic: rec.pic?.whatsapp || null,
    email_pic: rec.pic?.email || null,
    kontak_ringkas: rec.kontak ?? '',
    catatan_umum: rec.catatanUmum ?? '',
    dibuat_oleh_nama: rec.createdByNama || 'Tim Internal',
    dibuat_pada: rec.createdAtIso,
    diperbarui_pada: rec.updatedAtIso,
    produk_mitra: (rec.produk ?? []).map((p) => ({
      id: p.id,
      nama_produk: p.namaProduk,
      kode_sku: p.sku || '-',
      spesialisasi: p.spesialisasi || null,
      kategori_produk: p.kategoriProduk || 'Umum',
      satuan: p.satuan || 'unit',
      minimal_order: Math.max(1, Math.round(p.minimumOrder ?? 1)),
      harga_mitra_rp: Math.max(0, Math.round(p.hargaPrincipalRp || 0)),
      harga_jual_rp: Math.max(0, Math.round(p.hargaJualRp || 0)),
      garansi_sla: p.garansiSla ?? '',
      spesifikasi: p.spesifikasi ?? '',
      aktif: p.aktif ? 1 : 0,
      diperbarui_oleh_nama: p.updatedByNama || rec.createdByNama || 'Tim Internal',
      diperbarui_pada: p.updatedAtIso || rec.updatedAtIso,
    })),
    riwayat_mitra: (rec.riwayat ?? []).map((r) => ({
      id: r.id,
      kategori: r.kategori || 'pendaftaran',
      tanggal: r.tanggal || null,
      judul: r.judul,
      detail: r.detail,
      respon: r.respon || null,
      id_produk: r.produkId || null,
      nama_produk: r.produkNama || null,
      harga_lama_rp: r.hargaLamaRp ?? null,
      harga_baru_rp: r.hargaBaruRp ?? null,
      status_lama: r.statusLama || null,
      status_baru: r.statusBaru || null,
      oleh_nama: r.olehNama,
      dibuat_pada: r.createdAtIso,
    })),
    dokumen_terkirim_mitra: (rec.berkasTerkirim ?? []).map(sentDocToSqlRow),
  };
}
