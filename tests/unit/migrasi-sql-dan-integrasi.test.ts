import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      all: (...params: unknown[]) => Record<string, unknown>[];
      get: (...params: unknown[]) => Record<string, unknown> | undefined;
    };
    close: () => void;
  };
};

const ROOT = process.cwd();
const CF_DIR = path.join(ROOT, 'public/code/cloudflare');
const TEST_JSON_DIR = path.join(ROOT, 'public/code/test');
const GAS_BUNDLE = path.join(ROOT, 'public/code/google.gs');

const ORDERED_SEEDS = [
  'mitra',
  'pengguna',
  'log-audit',
  'pencapaian',
  'keuangan',
  'rencana-anggaran',
  'catatan',
  'dokumen-gdrive',
  'legalitas',
  'klien',
  'layanan-pelanggan',
  'sales-presensi',
  'sales-kunjungan',
  'sales-gps-trail',
  'keuangan-invoice',
  'keuangan-akun-neraca',
] as const;

test('tidak ada file migrasi-*.sql tersisa dan jumlah/nama seed-*.sql sama persis 1:1 dengan file *.json di public/code/test', () => {
  const migrasiFiles = fs
    .readdirSync(CF_DIR)
    .filter((name) => name.startsWith('migrasi-') && name.endsWith('.sql'));
  assert.deepEqual(
    migrasiFiles,
    [],
    `Tidak boleh ada file migrasi-*.sql tersisa: ${migrasiFiles.join(', ')}`,
  );

  const sqlSeeds = fs
    .readdirSync(CF_DIR)
    .filter((name) => name.startsWith('seed-') && name.endsWith('.sql'))
    .map((name) => name.slice('seed-'.length, -'.sql'.length))
    .sort();

  const jsonFiles = fs
    .readdirSync(TEST_JSON_DIR)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort();

  assert.equal(sqlSeeds.length, 16, 'Harus ada tepat 16 file seed-*.sql');
  assert.deepEqual(sqlSeeds, jsonFiles);
});

test('schema.sql memiliki mitra_id di seluruh tabel & 16 seed-*.sql lolos eksekusi SQLite dengan foreign key aktif & cocok dengan JSON', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    const schemaSql = fs.readFileSync(path.join(CF_DIR, 'schema.sql'), 'utf8');
    db.exec(schemaSql);

    for (const seedName of ORDERED_SEEDS) {
      const seedSql = fs.readFileSync(
        path.join(CF_DIR, `seed-${seedName}.sql`),
        'utf8',
      );
      db.exec(seedSql);
    }

    const fkViolations = db.prepare('PRAGMA foreign_key_check;').all();
    assert.equal(
      fkViolations.length,
      0,
      `Ditemukan pelanggaran foreign key: ${JSON.stringify(fkViolations)}`,
    );

    const allTables = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
      )
      .all()
      .map((r) => String(r.name));
    assert.ok(allTables.length >= 25, `Diharapkan minimal 25 tabel, ditemukan ${allTables.length}`);
    for (const tbl of allTables) {
      const cols = db
        .prepare(`PRAGMA table_info(${tbl});`)
        .all()
        .map((row) => String(row.name));
      assert.ok(
        cols.includes('mitra_id'),
        `Tabel "${tbl}" wajib memiliki kolom mitra_id untuk isolasi multi-tenant`,
      );
    }

    // Bandingkan setiap tabel JSON terhadap tabel SQLite
    for (const seedName of ORDERED_SEEDS) {
      const jsonObj = JSON.parse(
        fs.readFileSync(path.join(TEST_JSON_DIR, `${seedName}.json`), 'utf8'),
      ) as Record<string, unknown>;

      for (const [key, value] of Object.entries(jsonObj)) {
        if (!Array.isArray(value)) continue;
        const countRow = db
          .prepare(`SELECT COUNT(*) AS jumlah FROM ${key}`)
          .get();
        const dbCount = Number(countRow?.jumlah ?? -1);
        assert.equal(
          dbCount,
          value.length,
          `Jumlah baris tabel "${key}" (${seedName}) tidak cocok: SQLite=${dbCount}, JSON=${value.length}`,
        );

        if (value.length > 0) {
          const sample = value[0] as Record<string, unknown>;
          const cols = db
            .prepare(`PRAGMA table_info(${key});`)
            .all()
            .map((row) => String(row.name));
          assert.deepEqual(
            Object.keys(sample).sort(),
            cols.sort(),
            `Kolom JSON dan SQLite untuk tabel "${key}" tidak identik`,
          );
        }
      }
    }
  } finally {
    db.close();
  }
});

test('tidak ada kredensial rahasia atau kata sandi teks biasa yang tertanam di artefak migrasi', () => {
  const dirsToCheck = [CF_DIR, TEST_JSON_DIR];
  const files: string[] = [GAS_BUNDLE];
  const codeExt = new Set(['.sql', '.json', '.js', '.gs', '.toml']);
  for (const dir of dirsToCheck) {
    for (const entry of fs.readdirSync(dir)) {
      if (codeExt.has(path.extname(entry))) {
        files.push(path.join(dir, entry));
      }
    }
  }

  const forbiddenPatterns = [
    /private_[a-zA-Z0-9]{16,}/,
    /AIza[0-9A-Za-z_-]{20,}/,
    /sk-[a-zA-Z0-9]{20,}/,
    /"kata_sandi"\s*:/,
    /GMG_SHARED_TOKEN\s*=\s*['"][^'"]+['"]/,
  ];

  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Ditemukan pola sensitif (${pattern}) di ${path.relative(ROOT, filePath)}`,
      );
    }
  }
});

test('worker.js dan paket Google Apps Script memiliki seluruh aksi CRUD G-Drive & kompatibilitas id/fileId + items/files', () => {
  const workerSource = fs.readFileSync(path.join(CF_DIR, 'worker.js'), 'utf8');
  assert.match(workerSource, /\/api\/auth\/bootstrap/);
  assert.match(workerSource, /\/api\/auth\/login/);
  assert.match(workerSource, /\/api\/media\/imagekit/);
  assert.match(workerSource, /\/api\/gdrive/);
  assert.match(workerSource, /PBKDF2/);

  const allGsFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith('.gs')) {
        allGsFiles.push(path.relative(ROOT, fullPath));
      }
    }
  };
  walk(path.join(ROOT, 'public/code'));
  assert.deepEqual(
    allGsFiles,
    [path.join('public', 'code', 'google.gs')],
    'Harus ada tepat 1 file .gs di public/code/, yaitu google.gs',
  );

  const bundle = fs.readFileSync(GAS_BUNDLE, 'utf8');
  const requiredActions = [
    'ping',
    'list',
    'get',
    'create_folder',
    'create_doc',
    'read_doc',
    'update_doc',
    'create_sheet',
    'read_sheet',
    'update_sheet',
    'upload',
    'rename',
    'move',
    'delete',
  ];
  for (const act of requiredActions) {
    assert.ok(
      bundle.includes(`'${act}'`),
      `Aksi "${act}" tidak ditemukan di public/code/google.gs`,
    );
  }
  assert.match(bundle, /fileId:\s*id/);
  assert.match(bundle, /files:\s*items/);
  assert.match(bundle, /items:\s*items/);
});

test('wrangler.toml bebas secret dan selaras dengan database-gmg / binding D1 / web.pt-gmg-id.workers.dev', async () => {
  const wranglerContent = fs.readFileSync(
    path.join(CF_DIR, 'wrangler.toml'),
    'utf8',
  );
  assert.equal(/IMAGEKIT[-_]PRIVATE[-_]KEY["']?\s*=/.test(wranglerContent), false);
  assert.equal(/SESSION_SECRET\s*=/.test(wranglerContent), false);
  assert.equal(/SESSION-SECRET/.test(wranglerContent), false);
  assert.equal(/GOOGLE_APPS_SCRIPT_TOKEN\s*=/.test(wranglerContent), false);
  assert.equal(/EMAIL_PROVIDER_API_KEY\s*=/.test(wranglerContent), false);
  assert.match(wranglerContent, /name\s*=\s*"web"/);
  assert.match(wranglerContent, /binding\s*=\s*"D1"/);
  assert.match(wranglerContent, /database_name\s*=\s*"database-gmg"/);
  assert.match(
    wranglerContent,
    /database_id\s*=\s*"d8b2e011-e16e-4c31-a43f-0dfabb3c9598"/,
  );
  assert.match(wranglerContent, /ALLOWED_ORIGINS\s*=/);
  assert.match(wranglerContent, /https:\/\/(?:geomitrasales|pt-gmg)\.vercel\.app/);

  const workerSource = fs.readFileSync(path.join(CF_DIR, 'worker.js'), 'utf8');
  assert.match(workerSource, /env\.D1\.prepare/);
  assert.equal(/env\.DB\b/.test(workerSource), false, 'Tidak boleh ada sisa env.DB di worker.js');
  assert.match(workerSource, /\/api\/kontak/);
  assert.match(workerSource, /\/api\/status-integrasi/);

  const {
    DEFAULT_CLOUDFLARE_WORKER_URL,
    validateCloudflareWorkerUrl,
    buildWorkerEndpointUrl,
  } = await import('../../src/lib/cloudflare/worker-client');
  assert.equal(
    DEFAULT_CLOUDFLARE_WORKER_URL,
    'https://web.pt-gmg-id.workers.dev',
  );
  assert.equal(
    validateCloudflareWorkerUrl('https://web.pt-gmg-id.workers.dev/'),
    'https://web.pt-gmg-id.workers.dev',
  );
  assert.equal(
    validateCloudflareWorkerUrl('http://localhost:8787/'),
    'http://localhost:8787',
  );
  assert.equal(validateCloudflareWorkerUrl('http://api.pt-gmg.com'), null);
  assert.equal(validateCloudflareWorkerUrl('javascript:alert(1)'), null);
  assert.equal(
    buildWorkerEndpointUrl('/api/kesehatan', 'https://web.pt-gmg-id.workers.dev/'),
    'https://web.pt-gmg-id.workers.dev/api/kesehatan',
  );
});

test('seluruh nomor telepon JSON & SQL berupa digit murni 62xxx dan nominal/persen berupa angka murni tanpa simbol', () => {
  const phoneRegex = /^62\d{7,18}$/;

  for (const seedName of ['klien', 'mitra'] as const) {
    const jsonObj = JSON.parse(
      fs.readFileSync(path.join(TEST_JSON_DIR, `${seedName}.json`), 'utf8'),
    ) as Record<string, Record<string, unknown>[]>;
    const rows = jsonObj[seedName] ?? [];
    assert.ok(rows.length > 0);
    for (const row of rows) {
      for (const field of [
        'telepon_perusahaan',
        'whatsapp_perusahaan',
        'whatsapp_pic',
      ]) {
        const val = row[field];
        if (val !== null && val !== undefined && val !== '') {
          assert.match(
            String(val),
            phoneRegex,
            `${seedName}.${field} harus digit murni 62xxx, ditemukan: ${String(val)}`,
          );
        }
      }
      if (seedName === 'mitra' && typeof row.kontak_ringkas === 'string') {
        const phonePart = row.kontak_ringkas.split(' / ')[0] ?? '';
        if (/\d/.test(phonePart)) {
          assert.match(phonePart, phoneRegex);
        }
      }
    }
  }

  for (const seedName of ORDERED_SEEDS) {
    const jsonObj = JSON.parse(
      fs.readFileSync(path.join(TEST_JSON_DIR, `${seedName}.json`), 'utf8'),
    ) as Record<string, unknown>;
    for (const [tableName, value] of Object.entries(jsonObj)) {
      if (!Array.isArray(value)) continue;
      for (const row of value as Record<string, unknown>[]) {
        for (const [col, cell] of Object.entries(row)) {
          if (
            cell !== null &&
            /(^nominal_rp$|_rp$|_persen$|progres_sebelumnya)/.test(col)
          ) {
            assert.equal(
              typeof cell,
              'number',
              `${tableName}.${col} harus number murni tanpa titik/simbol`,
            );
            assert.equal(Number.isFinite(cell), true);
          }
        }
      }
    }
  }
});

test('preview root GET / pada worker.js menampilkan status D1 database-gmg dan seluruh tabel beserta jumlah baris tanpa membocorkan secret', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(CF_DIR, 'schema.sql'), 'utf8'));
    for (const seedName of ORDERED_SEEDS) {
      db.exec(
        fs.readFileSync(path.join(CF_DIR, `seed-${seedName}.sql`), 'utf8'),
      );
    }

    const d1Shim = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return {
              first: async () => db.prepare(sql).get(...params) ?? null,
              all: async () => ({ results: db.prepare(sql).all(...params) }),
              run: async () => ({ success: true }),
            };
          },
          first: async () => db.prepare(sql).get() ?? null,
          all: async () => ({ results: db.prepare(sql).all() }),
          run: async () => ({ success: true }),
        };
      },
    };

    const workerUrl = pathToFileURL(path.join(CF_DIR, 'worker.js')).href;
    const workerMod = (await import(workerUrl)) as {
      default: {
        fetch: (req: Request, env: Record<string, unknown>) => Promise<Response>;
      };
    };

    const secretSentinel = 'RAHASIAPALSU_JANGAN_TAMPIL_987654';
    const env = {
      D1: d1Shim,
      SESSION_SECRET: 'rahasia-sesi-worker-uji-minimal-16',
      ALLOWED_ORIGINS: 'https://pt-gmg.vercel.app',
      IMAGEKIT_PRIVATE_KEY: secretSentinel,
      IMAGEKIT_PUBLIC_KEY: 'public_uji',
      IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/GANTI_ID_IMAGEKIT_ANDA',
      IMAGEKIT_UPLOAD_FOLDER: '/gmg-portal',
      GOOGLE_APPS_SCRIPT_URL:
        'https://script.google.com/macros/s/AKfycbTestDeployId12345/exec',
      GOOGLE_DRIVE_FOLDER_ID: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
    };

    const htmlRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/'),
      env,
    );
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('Content-Type') ?? '', /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /database-gmg/);
    assert.match(html, /env\.D1/);
    assert.match(html, /d8b2e011-e16e-4c31-a43f-0dfabb3c9598/);
    assert.match(html, /Terhubung/);
    assert.match(html, /pengguna/);
    assert.match(html, /klien/);
    assert.match(html, /mitra/);
    assert.match(html, /keuangan/);
    assert.equal(html.includes(secretSentinel), false);

    const healthRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/kesehatan'),
      env,
    );
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(health.database_siap, true);
    assert.equal(health.session_secret_siap, true);
    assert.equal(health.allowed_origins_siap, true);
    assert.equal(health.imagekit_siap, true);
    assert.equal(health.imagekit_public_key_siap, true);
    assert.equal(health.imagekit_url_endpoint_siap, false);
    assert.equal(health.imagekit_upload_folder_siap, true);
    assert.equal(health.gdrive_siap, true);
    assert.equal(health.gdrive_folder_id_siap, true);

    const jsonRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/?format=json'),
      env,
    );
    assert.equal(jsonRes.status, 200);
    const payload = (await jsonRes.json()) as {
      ok: boolean;
      d1: {
        binding: string;
        nama_database: string;
        terhubung: boolean;
        jumlah_tabel: number;
        tabel: { nama: string; jumlah: number }[];
      };
    };
    assert.equal(payload.ok, true);
    assert.equal(payload.d1.binding, 'D1');
    assert.equal(payload.d1.nama_database, 'database-gmg');
    assert.equal(payload.d1.terhubung, true);
    assert.ok(payload.d1.jumlah_tabel >= 11);
    assert.ok(payload.d1.tabel.some((t) => t.nama === 'klien' && t.jumlah === 6));

    const missingD1Res = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/'),
      {},
    );
    assert.equal(missingD1Res.status, 503);
    const missingHtml = await missingD1Res.text();
    assert.match(missingHtml, /Belum Terhubung/);
  } finally {
    db.close();
  }
});

test('akun login utama tepat 2 (gmg@admin & gmg@sales) ter-hash PBKDF2 di pengguna.json & seed-pengguna.sql dan dapat login via username maupun email di worker.js serta admin-auth.ts tanpa teks biasa', async () => {
  const penggunaJson = fs.readFileSync(
    path.join(TEST_JSON_DIR, 'pengguna.json'),
    'utf8',
  );
  const seedPenggunaSql = fs.readFileSync(
    path.join(CF_DIR, 'seed-pengguna.sql'),
    'utf8',
  );
  assert.equal(penggunaJson.includes('pt.gmg.id2026!'), false);
  assert.equal(seedPenggunaSql.includes('pt.gmg.id2026!'), false);
  assert.match(penggunaJson, /pt\.gmg\.id@gmail\.com/);
  assert.match(penggunaJson, /sales\.gmg\.id@gmail\.com/);
  assert.match(penggunaJson, /gmg@admin/);
  assert.match(penggunaJson, /gmg@sales/);
  assert.match(seedPenggunaSql, /pt\.gmg\.id@gmail\.com/);
  assert.match(seedPenggunaSql, /sales\.gmg\.id@gmail\.com/);
  assert.match(seedPenggunaSql, /gmg@admin/);
  assert.match(seedPenggunaSql, /gmg@sales/);

  const parsedUsers = JSON.parse(penggunaJson) as {
    pengguna: { email: string; username: string; kata_sandi_hash: string; peran: string }[];
  };
  assert.equal(parsedUsers.pengguna.length, 2, 'Harus ada tepat 2 akun login di pengguna.json');

  const adminUser = parsedUsers.pengguna.find((u) => u.email === 'pt.gmg.id@gmail.com');
  const salesUser = parsedUsers.pengguna.find((u) => u.email === 'sales.gmg.id@gmail.com');
  assert.ok(adminUser, 'Akun pt.gmg.id@gmail.com wajib ada di pengguna.json');
  assert.ok(salesUser, 'Akun sales.gmg.id@gmail.com wajib ada di pengguna.json');
  assert.equal(adminUser.username, 'gmg@admin');
  assert.equal(adminUser.peran, 'super_admin');
  assert.equal(salesUser.username, 'gmg@sales');
  assert.equal(salesUser.peran, 'sales');
  assert.match(adminUser.kata_sandi_hash, /^pbkdf2_sha256\$100000\$/);
  assert.match(salesUser.kata_sandi_hash, /^pbkdf2_sha256\$100000\$/);

  const { authenticateAdminCredentials, verifyPasswordHash } = await import(
    '../../src/services/admin-auth'
  );
  assert.equal(verifyPasswordHash('pt.gmg.id2026!', adminUser.kata_sandi_hash), true);
  assert.equal(verifyPasswordHash('pt.gmg.id2026!', salesUser.kata_sandi_hash), true);
  assert.equal(verifyPasswordHash('salah-password', adminUser.kata_sandi_hash), false);
  assert.equal(verifyPasswordHash('salah-password', salesUser.kata_sandi_hash), false);

  const localAdminAuth = authenticateAdminCredentials({
    email: 'gmg@admin',
    identifier: 'gmg@admin',
    password: 'pt.gmg.id2026!',
    clientKey: 'unit-test-admin-username',
  });
  assert.equal(localAdminAuth.ok, true);
  if (localAdminAuth.ok) {
    assert.equal(localAdminAuth.user.email, 'pt.gmg.id@gmail.com');
    assert.equal(localAdminAuth.user.role, 'super_admin');
  }

  const localSalesAuth = authenticateAdminCredentials({
    email: 'gmg@sales',
    identifier: 'gmg@sales',
    password: 'pt.gmg.id2026!',
    clientKey: 'unit-test-sales-username',
  });
  assert.equal(localSalesAuth.ok, true);
  if (localSalesAuth.ok) {
    assert.equal(localSalesAuth.user.email, 'sales.gmg.id@gmail.com');
    assert.equal(localSalesAuth.user.role, 'sales');
  }

  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(CF_DIR, 'schema.sql'), 'utf8'));
    db.exec(seedPenggunaSql);

    const d1Shim = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return {
              first: async () => db.prepare(sql).get(...params) ?? null,
              all: async () => ({ results: db.prepare(sql).all(...params) }),
              run: async () => ({ success: true }),
            };
          },
          first: async () => db.prepare(sql).get() ?? null,
          all: async () => ({ results: db.prepare(sql).all() }),
          run: async () => ({ success: true }),
        };
      },
    };

    const workerUrl = pathToFileURL(path.join(CF_DIR, 'worker.js')).href;
    const workerMod = (await import(workerUrl)) as {
      default: {
        fetch: (req: Request, env: Record<string, unknown>) => Promise<Response>;
      };
    };

    for (const [identifier, expectedEmail, expectedRole] of [
      ['pt.gmg.id@gmail.com', 'pt.gmg.id@gmail.com', 'super_admin'],
      ['gmg@admin', 'pt.gmg.id@gmail.com', 'super_admin'],
      ['sales.gmg.id@gmail.com', 'sales.gmg.id@gmail.com', 'sales'],
      ['gmg@sales', 'sales.gmg.id@gmail.com', 'sales'],
    ] as const) {
      const loginOk = await workerMod.default.fetch(
        new Request('https://web.pt-gmg-id.workers.dev/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier,
            kata_sandi: 'pt.gmg.id2026!',
          }),
        }),
        { D1: d1Shim },
      );
      assert.equal(loginOk.status, 200, `Login gagal untuk ${identifier}`);
      const bodyOk = (await loginOk.json()) as {
        ok: boolean;
        pengguna: { email: string; peran: string };
      };
      assert.equal(bodyOk.ok, true);
      assert.equal(bodyOk.pengguna.email, expectedEmail);
      assert.equal(bodyOk.pengguna.peran, expectedRole);
    }

    const loginFail = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: 'gmg@admin',
          kata_sandi: 'sandi-salah',
        }),
      }),
      { D1: d1Shim },
    );
    assert.equal(loginFail.status, 401);
  } finally {
    db.close();
  }
});

test('seed-catatan, seed-log-audit, dan seed-keuangan fleksibel tanpa error FOREIGN KEY saat dijalankan tanpa seed-pengguna dan menjaga lampiran saat dijalankan ulang', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(CF_DIR, 'schema.sql'), 'utf8'));

    const seedCatatan = fs.readFileSync(path.join(CF_DIR, 'seed-catatan.sql'), 'utf8');
    const seedAudit = fs.readFileSync(path.join(CF_DIR, 'seed-log-audit.sql'), 'utf8');
    const seedKeuangan = fs.readFileSync(path.join(CF_DIR, 'seed-keuangan.sql'), 'utf8');
    const seedPengguna = fs.readFileSync(path.join(CF_DIR, 'seed-pengguna.sql'), 'utf8');

    // 1. Jalankan tanpa seed-pengguna terlebih dahulu — tidak boleh error FK
    db.exec(seedCatatan);
    db.exec(seedAudit);
    db.exec(seedKeuangan);

    const catBefore = db
      .prepare("SELECT id, id_penulis FROM catatan WHERE id = 'cat-seed-001'")
      .get();
    assert.equal(catBefore?.id, 'cat-seed-001');
    assert.equal(catBefore?.id_penulis, null);

    const audBefore = db
      .prepare("SELECT id, id_pelaku FROM log_audit WHERE id = 'aud-seed-001'")
      .get();
    assert.equal(audBefore?.id_pelaku, null);

    // Tambah lampiran gambar untuk memastikan re-seed tidak menghapus child (ON DELETE CASCADE)
    db.exec(
      "INSERT INTO lampiran_gambar_catatan (id, id_catatan, nama_berkas, tipe_mime, ukuran_byte, diunggah_pada) VALUES ('lmp-keep-1', 'cat-seed-001', 'foto.webp', 'image/webp', 1200, '2026-12-19T08:00:00.000Z')",
    );

    // 2. Jalankan seed-pengguna lalu jalankan ulang seed-catatan & seed-log-audit
    db.exec(seedPengguna);
    db.exec(seedCatatan);
    db.exec(seedAudit);

    const catAfter = db
      .prepare("SELECT id, id_penulis FROM catatan WHERE id = 'cat-seed-001'")
      .get();
    assert.equal(catAfter?.id_penulis, 'usr-gmg-direktur');

    const audAfter = db
      .prepare("SELECT id, id_pelaku FROM log_audit WHERE id = 'aud-seed-001'")
      .get();
    assert.equal(audAfter?.id_pelaku, 'usr-gmg-direktur');

    const lmpCheck = db
      .prepare("SELECT COUNT(*) AS jumlah FROM lampiran_gambar_catatan WHERE id = 'lmp-keep-1'")
      .get();
    assert.equal(Number(lmpCheck?.jumlah ?? 0), 1);
  } finally {
    db.close();
  }
});

test('worker.js hanya menerima nama variabel/secret bergaris bawah (_), menolak tanda hubung (-), memvalidasi variasi URL Apps Script, dan membedakan Kosong vs Format tidak valid tanpa membocorkan secret', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(CF_DIR, 'schema.sql'), 'utf8'));

    const d1Shim = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return {
              first: async () => db.prepare(sql).get(...params) ?? null,
              all: async () => ({ results: db.prepare(sql).all(...params) }),
              run: async () => ({ success: true }),
            };
          },
          first: async () => db.prepare(sql).get() ?? null,
          all: async () => ({ results: db.prepare(sql).all() }),
          run: async () => ({ success: true }),
        };
      },
    };

    const workerUrl = pathToFileURL(path.join(CF_DIR, 'worker.js')).href;
    const workerMod = (await import(workerUrl)) as {
      default: {
        fetch: (req: Request, env: Record<string, unknown>) => Promise<Response>;
      };
    };

    const secretSentinel = 'RAHASIAPALSU_UNDERSCORE_99887766';
    const sessionSentinel = 'kunci-sesi-underscore-super-aman-2026';

    // 1. Nama bertanda hubung (-) wajib diabaikan (terbaca kosong)
    const envHyphenOnly = {
      D1: d1Shim,
      'ALLOWED-ORIGINS': 'https://pt-gmg.vercel.app',
      'GOOGLE-APPS-SCRIPT-URL':
        'https://script.google.com/macros/s/AKfycbHyphenIgnored123/exec',
      'GOOGLE-DRIVE-FOLDER-ID': '1Uq_WcPDDtxH7eZnM-CngHoibY93GpXtd',
      'IMAGEKIT-PRIVATE-KEY': secretSentinel,
      'IMAGEKIT-PUBLIC-KEY': 'public_uji',
      'IMAGEKIT-UPLOAD-FOLDER': '/gmg-portal',
      'IMAGEKIT-URL-ENDPOINT': 'https://ik.imagekit.io/gmg',
      'SESSION-SECRET': sessionSentinel,
    };
    const healthHyphenRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/kesehatan'),
      envHyphenOnly,
    );
    assert.equal(healthHyphenRes.status, 200);
    const healthHyphen = (await healthHyphenRes.json()) as Record<string, unknown>;
    assert.equal(healthHyphen.allowed_origins_siap, false);
    assert.equal(healthHyphen.gdrive_siap, false);
    assert.equal(healthHyphen.gdrive_terisi, false);
    assert.equal(healthHyphen.gdrive_folder_id_siap, false);
    assert.equal(healthHyphen.imagekit_siap, false);
    assert.equal(healthHyphen.imagekit_public_key_siap, false);
    assert.equal(healthHyphen.imagekit_upload_folder_siap, false);
    assert.equal(healthHyphen.imagekit_url_endpoint_siap, false);
    assert.equal(healthHyphen.session_secret_siap, false);

    // 2. Nama standar underscore (_) dengan kutip/spasi & trailing slash /exec/ diterima
    const envUnderscore = {
      D1: d1Shim,
      ALLOWED_ORIGINS: 'https://pt-gmg.vercel.app,https://pt-gmg.my.id',
      GOOGLE_APPS_SCRIPT_URL:
        '  "https://script.google.com/macros/s/AKfycbUnderscoreSecret123/exec/"  ',
      GOOGLE_DRIVE_FOLDER_ID: '1Uq_WcPDDtxH7eZnM-CngHoibY93GpXtd',
      IMAGEKIT_PRIVATE_KEY: secretSentinel,
      IMAGEKIT_PUBLIC_KEY: 'public_1FPC+FAwVCWFSr7pY2G6VjRnQaY=',
      IMAGEKIT_UPLOAD_FOLDER: 'gmg-image-drive',
      IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/gmg',
      SESSION_SECRET: sessionSentinel,
    };
    const healthOkRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/kesehatan'),
      envUnderscore,
    );
    assert.equal(healthOkRes.status, 200);
    const healthOk = (await healthOkRes.json()) as Record<string, unknown>;
    assert.equal(healthOk.allowed_origins_siap, true);
    assert.equal(healthOk.gdrive_siap, true);
    assert.equal(healthOk.gdrive_terisi, true);
    assert.equal(healthOk.gdrive_folder_id_siap, true);
    assert.equal(healthOk.imagekit_siap, true);
    assert.equal(healthOk.imagekit_public_key_siap, true);
    assert.equal(healthOk.imagekit_upload_folder_siap, true);
    assert.equal(healthOk.imagekit_url_endpoint_siap, true);
    assert.equal(healthOk.session_secret_siap, true);

    const htmlOkRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/'),
      envUnderscore,
    );
    const htmlOk = await htmlOkRes.text();
    assert.match(htmlOk, /GOOGLE_APPS_SCRIPT_URL/);
    assert.match(htmlOk, /Terisi/);
    assert.doesNotMatch(htmlOk, /Format tidak valid/);
    assert.doesNotMatch(htmlOk, /dibaca dari/);
    assert.equal(htmlOk.includes(secretSentinel), false);
    assert.equal(htmlOk.includes(sessionSentinel), false);
    assert.equal(htmlOk.includes('AKfycbUnderscoreSecret123'), false);

    // 3. Google Workspace /a/macros/<domain>/s/.../exec diterima
    const wsRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/?format=json'),
      {
        D1: d1Shim,
        GOOGLE_APPS_SCRIPT_URL:
          'https://script.google.com/a/macros/pt-gmg.com/s/AKfycbWorkspaceDeploy/exec',
      },
    );
    const wsJson = (await wsRes.json()) as {
      integrasi: Record<string, boolean>;
      detail_integrasi: Record<string, { siap: boolean; terisi: boolean }>;
    };
    assert.equal(wsJson.integrasi.GOOGLE_APPS_SCRIPT_URL, true);
    assert.equal(wsJson.detail_integrasi.GOOGLE_APPS_SCRIPT_URL?.terisi, true);

    // 4. URL Apps Script /dev atau tidak valid -> tampil "Format tidak valid" (bukan "Kosong")
    const envInvalid = {
      D1: d1Shim,
      GOOGLE_APPS_SCRIPT_URL:
        'https://script.google.com/macros/s/AKfycbRahasiaDev999/dev',
      SESSION_SECRET: 'pendek',
      IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/GANTI_ID_IMAGEKIT_ANDA',
      GOOGLE_DRIVE_FOLDER_ID: 'abc',
    };
    const htmlInvalidRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/'),
      envInvalid,
    );
    const htmlInvalid = await htmlInvalidRes.text();
    assert.match(htmlInvalid, /Format tidak valid/);
    assert.match(htmlInvalid, /bukan \/dev/);
    assert.match(htmlInvalid, /Minimal 16 karakter/);
    assert.match(htmlInvalid, /GANTI_ID_IMAGEKIT_ANDA/);
    assert.equal(htmlInvalid.includes('AKfycbRahasiaDev999'), false);
    assert.equal(htmlInvalid.includes('pendek'), false);

    // 5. URL redirect script.googleusercontent.com, editor, & http ditolak dengan alasan aman
    for (const [label, badUrl] of [
      ['googleusercontent', 'https://script.googleusercontent.com/macros/echo?user=1'],
      ['editor', 'https://script.google.com/home/projects/12345/edit'],
      ['http', 'http://script.google.com/macros/s/AKfycb123/exec'],
    ] as const) {
      const res = await workerMod.default.fetch(
        new Request('https://web.pt-gmg-id.workers.dev/api/kesehatan'),
        { D1: d1Shim, GOOGLE_APPS_SCRIPT_URL: badUrl },
      );
      const data = (await res.json()) as {
        gdrive_siap: boolean;
        gdrive_terisi: boolean;
        gdrive_alasan?: string;
      };
      assert.equal(data.gdrive_siap, false, `Case ${label} seharusnya invalid`);
      assert.equal(data.gdrive_terisi, true, `Case ${label} seharusnya terisi`);
      assert.ok(data.gdrive_alasan, `Case ${label} wajib menyertakan alasan aman`);
    }

    // 6. Benar-benar kosong -> gdrive_terisi false
    const emptyRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/kesehatan'),
      { D1: d1Shim },
    );
    const emptyData = (await emptyRes.json()) as {
      gdrive_siap: boolean;
      gdrive_terisi: boolean;
    };
    assert.equal(emptyData.gdrive_siap, false);
    assert.equal(emptyData.gdrive_terisi, false);
  } finally {
    db.close();
  }
});

test('isolasi multi-tenant mitra_id, endpoint /api/mitra-perusahaan, dan pembatasan folderScope G-Drive di worker.js berjalan akurat', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(fs.readFileSync(path.join(CF_DIR, 'schema.sql'), 'utf8'));
    db.exec(fs.readFileSync(path.join(CF_DIR, 'seed-mitra.sql'), 'utf8'));
    db.exec(fs.readFileSync(path.join(CF_DIR, 'seed-pengguna.sql'), 'utf8'));
    db.exec(fs.readFileSync(path.join(CF_DIR, 'seed-catatan.sql'), 'utf8'));

    const d1Shim = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return {
              first: async () => db.prepare(sql).get(...params) ?? null,
              all: async () => ({ results: db.prepare(sql).all(...params) }),
              run: async () => {
                (db.prepare(sql) as unknown as { run: (...p: unknown[]) => unknown }).run(...params);
                return { success: true };
              },
            };
          },
          first: async () => db.prepare(sql).get() ?? null,
          all: async () => ({ results: db.prepare(sql).all() }),
          run: async () => {
            (db.prepare(sql) as unknown as { run: () => unknown }).run();
            return { success: true };
          },
        };
      },
      batch: async (stmts: { run: () => Promise<unknown> }[]) => {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        return out;
      },
    };

    const workerUrl = pathToFileURL(path.join(CF_DIR, 'worker.js')).href;
    const workerMod = (await import(workerUrl)) as {
      default: {
        fetch: (req: Request, env: Record<string, unknown>) => Promise<Response>;
      };
    };

    const env = {
      D1: d1Shim,
      SESSION_SECRET: 'kunci-sesi-multi-tenant-uji-minimal-16',
      GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbTestMultiTenant/exec',
    };

    const loginAdmin = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'gmg@admin', kata_sandi: 'pt.gmg.id2026!' }),
      }),
      env,
    );
    assert.equal(loginAdmin.status, 200);
    const adminBody = (await loginAdmin.json()) as {
      token: string;
      pengguna: { mitra_id: string };
    };
    assert.equal(adminBody.pengguna.mitra_id, 'mitra-gmg');

    // Buat tenant kedua via /api/mitra-perusahaan
    const createMitraRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/mitra-perusahaan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBody.token}`,
        },
        body: JSON.stringify({
          id: 'mitra-uji',
          kode_mitra: 'UJI',
          nama_mitra: 'PT Uji Isolasi Multi-Tenant',
          folder_id_management: 'https://drive.google.com/drive/folders/1MgmtFolderUji12345',
          folder_id_sales: '1SalesFolderUji12345',
        }),
      }),
      env,
    );
    assert.equal(createMitraRes.status, 201);
    const mitraRow = db
      .prepare('SELECT id, folder_id_management, folder_id_sales FROM mitra WHERE id = ?')
      .get('mitra-uji');
    assert.equal(mitraRow?.folder_id_management, '1MgmtFolderUji12345');
    assert.equal(mitraRow?.folder_id_sales, '1SalesFolderUji12345');

    // Sisipkan catatan milik tenant kedua dan pastikan tenant pertama (mitra-gmg) tidak melihatnya
    db.exec(
      `INSERT INTO catatan (id, mitra_id, judul, kategori, isi, nama_penulis, dibuat_pada, diperbarui_pada)
       VALUES ('cat-uji-1', 'mitra-uji', 'Rahasia Tenant Uji', 'Umum', 'Tidak boleh bocor', 'Admin Uji', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
    );
    const catatanGmgRes = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/catatan', {
        headers: { Authorization: `Bearer ${adminBody.token}` },
      }),
      env,
    );
    assert.equal(catatanGmgRes.status, 200);
    const catatanGmg = (await catatanGmgRes.json()) as { data: { id: string }[] };
    assert.equal(
      catatanGmg.data.some((c) => c.id === 'cat-uji-1'),
      false,
      'Data tenant mitra-uji tidak boleh bocor ke sesi mitra-gmg',
    );

    // Login akun sales & pastikan ditolak 403 saat meminta folderScope management
    const loginSales = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'gmg@sales', kata_sandi: 'pt.gmg.id2026!' }),
      }),
      env,
    );
    assert.equal(loginSales.status, 200);
    const salesBody = (await loginSales.json()) as { token: string };
    const salesMgmtDenied = await workerMod.default.fetch(
      new Request('https://web.pt-gmg-id.workers.dev/api/gdrive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${salesBody.token}`,
        },
        body: JSON.stringify({ action: 'list', folderScope: 'management' }),
      }),
      env,
    );
    assert.equal(salesMgmtDenied.status, 403);
  } finally {
    db.close();
  }
});
