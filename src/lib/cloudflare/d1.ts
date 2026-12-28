export type SqlParam = string | number | null;

export interface D1QueryResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: {
    changes?: number;
    last_row_id?: number;
  };
}

export interface D1Client {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: SqlParam[],
  ): Promise<D1QueryResult<T>>;
  execute(sql: string, params?: SqlParam[]): Promise<D1QueryResult>;
}

export interface D1HttpConfig {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export function readD1ConfigFromEnv(): D1HttpConfig | null {
  if (typeof process === 'undefined' || !process.env) return null;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !databaseId || !apiToken) {
    return null;
  }

  return { accountId, databaseId, apiToken };
}

export function assertParameterizedSql(
  sql: string,
  params: SqlParam[],
): void {
  const trimmed = sql.trim();
  if (!trimmed) {
    throw new Error('Pernyataan SQL D1 tidak boleh kosong.');
  }

  const placeholderCount = (trimmed.match(/\?/g) ?? []).length;
  if (placeholderCount !== params.length) {
    throw new Error(
      `Jumlah parameter terikat (${params.length}) tidak cocok dengan placeholder SQL (${placeholderCount}).`,
    );
  }
}

export class CloudflareD1HttpClient implements D1Client {
  private readonly config: D1HttpConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: D1HttpConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<D1QueryResult<T>> {
    assertParameterizedSql(sql, params);

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.config.accountId)}/d1/database/${encodeURIComponent(this.config.databaseId)}/query`;

    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sql,
        params,
      }),
    });

    if (!response.ok) {
      throw new Error(`Permintaan Cloudflare D1 gagal dengan status HTTP ${response.status}.`);
    }

    const parsed = (await response.json()) as {
      success?: boolean;
      result?: Array<D1QueryResult<T>>;
    };

    const first = parsed.result?.[0];
    if (!parsed.success || !first) {
      throw new Error('Respons query Cloudflare D1 tidak valid.');
    }

    return first;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<D1QueryResult> {
    return this.query(sql, params);
  }
}

export function createD1ClientFromEnv(): CloudflareD1HttpClient | null {
  const cfg = readD1ConfigFromEnv();
  if (!cfg) return null;
  return new CloudflareD1HttpClient(cfg);
}

/**
 * Kumpulan kueri terparameterisasi siap pakai untuk adapter Cloudflare D1.
 */
export const D1_STATEMENTS = {
  selectPublishedBerita:
    'SELECT id, slug, slug_lama_json, judul, ringkasan, isi, kategori, kategori_slug, penulis, editor, gambar_utama_url, gambar_alt, og_image_url, status, tanggal_kejadian, tanggal_publikasi, tanggal_terjadwal, tanggal_pembaruan, seo_title, seo_description, canonical_url FROM berita WHERE status = ? ORDER BY tanggal_publikasi DESC',
  upsertBerita:
    'INSERT INTO berita (id, slug, slug_lama_json, judul, ringkasan, isi, kategori, kategori_slug, penulis, editor, gambar_utama_url, gambar_alt, og_image_url, status, tanggal_kejadian, tanggal_publikasi, tanggal_terjadwal, tanggal_pembaruan, seo_title, seo_description, canonical_url, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, slug_lama_json = excluded.slug_lama_json, judul = excluded.judul, ringkasan = excluded.ringkasan, isi = excluded.isi, kategori = excluded.kategori, kategori_slug = excluded.kategori_slug, penulis = excluded.penulis, editor = excluded.editor, gambar_utama_url = excluded.gambar_utama_url, gambar_alt = excluded.gambar_alt, og_image_url = excluded.og_image_url, status = excluded.status, tanggal_kejadian = excluded.tanggal_kejadian, tanggal_publikasi = excluded.tanggal_publikasi, tanggal_terjadwal = excluded.tanggal_terjadwal, tanggal_pembaruan = excluded.tanggal_pembaruan, seo_title = excluded.seo_title, seo_description = excluded.seo_description, canonical_url = excluded.canonical_url, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
  deleteBerita: 'DELETE FROM berita WHERE id = ?',
  selectPublishedPortofolio:
    'SELECT id, slug, judul, layanan_slug, kategori_industri, ringkasan_kebutuhan, lingkup_pekerjaan, hasil_terverifikasi, periode, nama_klien, izin_publikasi, gambar_utama_url, gambar_alt, status, seo_title, seo_description FROM portofolio WHERE status = ? AND izin_publikasi = 1',
  upsertPortofolio:
    'INSERT INTO portofolio (id, slug, judul, layanan_slug, kategori_industri, ringkasan_kebutuhan, lingkup_pekerjaan, hasil_terverifikasi, periode, nama_klien, izin_publikasi, gambar_utama_url, gambar_alt, status, seo_title, seo_description, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, judul = excluded.judul, layanan_slug = excluded.layanan_slug, kategori_industri = excluded.kategori_industri, ringkasan_kebutuhan = excluded.ringkasan_kebutuhan, lingkup_pekerjaan = excluded.lingkup_pekerjaan, hasil_terverifikasi = excluded.hasil_terverifikasi, periode = excluded.periode, nama_klien = excluded.nama_klien, izin_publikasi = excluded.izin_publikasi, gambar_utama_url = excluded.gambar_utama_url, gambar_alt = excluded.gambar_alt, status = excluded.status, seo_title = excluded.seo_title, seo_description = excluded.seo_description, updated_at = excluded.updated_at',
  deletePortofolio: 'DELETE FROM portofolio WHERE id = ?',
  insertMedia:
    'INSERT INTO media (id, bucket_scope, object_key, original_name, mime_type, byte_size, alt_text, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  insertKontakMasuk:
    'INSERT INTO kontak_masuk (id, nama, organisasi, email, telepon, layanan_slug, layanan_nama, fitur_spesifik, ringkasan_kebutuhan, persetujuan_privasi, status, waktu_masuk, catatan_internal) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  insertAuditLog:
    'INSERT INTO audit_log (id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
} as const;
