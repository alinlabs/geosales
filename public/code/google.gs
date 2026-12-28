// Google Apps Script tunggal untuk GMG Portal (public/code/google.gs)
// Cukup salin seluruh isi file ini ke editor Google Apps Script (Code.gs).

// --- BAGIAN 1: Konfigurasi & Utilitas Umum ---
/**
 * ============================================================================
 * 00 — Konfigurasi, Autentikasi Token & Utilitas Umum (GMG Portal)
 * ============================================================================
 *
 * Seluruh rahasia disimpan di Project Settings -> Script Properties:
 * - GOOGLE_DRIVE_FOLDER_ID   : ID folder induk Google Drive (opsional; bisa diteruskan dari Cloudflare Worker)
 * - GOOGLE_APPS_SCRIPT_TOKEN : Token opsional (jika diisi, wajib dikirim oleh server/Worker)
 * - GMG_EMBED_ACCESS         : PRIVATE (default) | ANYONE_VIEW | ANYONE_EDIT
 * - GMG_MIRROR_SHEET_ID      : ID Spreadsheet backup tabel admin (opsional)
 * - IMAGEKIT_PRIVATE_KEY     : Private key ImageKit.io (opsional, untuk hapus/audit)
 * - IMAGEKIT_URL_ENDPOINT    : Endpoint ImageKit.io (opsional)
 * - IMAGEKIT_PUBLIC_KEY      : Public key ImageKit.io (opsional, untuk tanda tangan)
 *
 * Jangan pernah menuliskan token atau API key secara langsung di kode ini.
 */

var MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
var DEFAULT_ROOT_FOLDER_NAME = 'GMG Portal G-Drive';
var MIME_GOOGLE_DOCS = 'application/vnd.google-apps.document';
var MIME_GOOGLE_SHEETS = 'application/vnd.google-apps.spreadsheet';
var ALLOWED_UPLOAD_MIME_RE =
  /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|text\/(plain|csv)|image\/(png|jpeg|webp|gif))$/i;

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  var sharedToken = (
    props.getProperty('GOOGLE_APPS_SCRIPT_TOKEN') ||
    props.getProperty('GMG_SHARED_TOKEN') ||
    ''
  ).trim();
  return {
    sharedToken: sharedToken,
    rootFolderId: (props.getProperty('GOOGLE_DRIVE_FOLDER_ID') || '').trim(),
    embedAccess: (props.getProperty('GMG_EMBED_ACCESS') || 'PRIVATE')
      .trim()
      .toUpperCase(),
    mirrorSheetId: (props.getProperty('GMG_MIRROR_SHEET_ID') || '').trim(),
    imagekitPrivateKey: (props.getProperty('IMAGEKIT_PRIVATE_KEY') || '').trim(),
    imagekitPublicKey: (props.getProperty('IMAGEKIT_PUBLIC_KEY') || '').trim(),
    imagekitUrlEndpoint: (props.getProperty('IMAGEKIT_URL_ENDPOINT') || '').trim(),
  };
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function timingSafeEquals_(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  if (!strA || !strB || strA.length !== strB.length) return false;
  var diff = 0;
  for (var i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function authorize_(token) {
  var cfg = getConfig_();
  // Jika GMG_SHARED_TOKEN tidak diisi, izinkan akses dari URL Web App privat.
  // Jika diisi, wajib cocok secara timing-safe.
  if (cfg.sharedToken && !timingSafeEquals_(token, cfg.sharedToken)) {
    return {
      ok: false,
      message: 'Token otorisasi Google Apps Script tidak valid.',
    };
  }
  return { ok: true, config: cfg };
}

function getOrCreateRootFolder_(cfg) {
  if (cfg.rootFolderId) {
    try {
      return DriveApp.getFolderById(cfg.rootFolderId);
    } catch (err) {
      throw new Error(
        'Folder utama GOOGLE_DRIVE_FOLDER_ID tidak ditemukan atau tidak dapat diakses.',
      );
    }
  }
  var existing = DriveApp.getFoldersByName(DEFAULT_ROOT_FOLDER_NAME);
  if (existing.hasNext()) {
    return existing.next();
  }
  return DriveApp.createFolder(DEFAULT_ROOT_FOLDER_NAME);
}

function sanitizeName_(raw, fallback) {
  var cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

function getOrCreateCategoryFolder_(rootFolder, categoryName) {
  var safeCategory = sanitizeName_(categoryName, 'Umum');
  var iter = rootFolder.getFoldersByName(safeCategory);
  if (iter.hasNext()) {
    return iter.next();
  }
  return rootFolder.createFolder(safeCategory);
}

function applyEmbedAccess_(file, embedAccess) {
  if (embedAccess === 'ANYONE_EDIT') {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.EDIT);
  } else if (embedAccess === 'ANYONE_VIEW') {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  }
}

function detectFileKind_(mimeType) {
  if (mimeType === MIME_GOOGLE_DOCS) return 'docs';
  if (mimeType === MIME_GOOGLE_SHEETS) return 'sheets';
  return 'file';
}

function buildUrls_(fileId, kind, fallbackUrl) {
  var thumbnailUrl =
    'https://drive.google.com/thumbnail?id=' +
    encodeURIComponent(fileId) +
    '&sz=w600';
  if (kind === 'docs') {
    return {
      url: 'https://docs.google.com/document/d/' + fileId + '/edit',
      embedUrl: 'https://docs.google.com/document/d/' + fileId + '/edit',
      thumbnailUrl: thumbnailUrl,
    };
  }
  if (kind === 'sheets') {
    return {
      url: 'https://docs.google.com/spreadsheets/d/' + fileId + '/edit',
      embedUrl: 'https://docs.google.com/spreadsheets/d/' + fileId + '/edit',
      thumbnailUrl: thumbnailUrl,
    };
  }
  return {
    url: fallbackUrl || 'https://drive.google.com/file/d/' + fileId + '/view',
    embedUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
    thumbnailUrl: thumbnailUrl,
  };
}

function detectParentCategory_(file, rootFolder, fallback) {
  var rootId = rootFolder.getId();
  var parents = file.getParents();
  while (parents.hasNext()) {
    var parent = parents.next();
    if (parent.getId() === rootId) return 'Umum';
    return parent.getName() || fallback || 'Umum';
  }
  return fallback || 'Umum';
}

function serializeFile_(file, categoryName) {
  var id = file.getId();
  var mimeType = file.getMimeType();
  var kind = detectFileKind_(mimeType);
  var urls = buildUrls_(id, kind, file.getUrl());
  var createdDate = file.getDateCreated();
  var updatedDate = file.getLastUpdated();

  // Mengembalikan baik `id` maupun `fileId` agar kompatibel dengan semua klien
  return {
    id: id,
    fileId: id,
    name: file.getName(),
    mimeType: mimeType,
    kind: kind,
    sizeBytes: kind === 'file' ? file.getSize() : 0,
    category: categoryName || 'Umum',
    url: urls.url,
    embedUrl: urls.embedUrl,
    thumbnailUrl: urls.thumbnailUrl,
    createdAtIso: createdDate
      ? createdDate.toISOString()
      : new Date().toISOString(),
    updatedAtIso: updatedDate
      ? updatedDate.toISOString()
      : new Date().toISOString(),
  };
}

function isFileInsideFolderTree_(file, rootFolder) {
  var rootId = rootFolder.getId();
  var parents = file.getParents();
  while (parents.hasNext()) {
    var parent = parents.next();
    if (parent.getId() === rootId) return true;
    var grandParents = parent.getParents();
    while (grandParents.hasNext()) {
      if (grandParents.next().getId() === rootId) return true;
    }
  }
  return false;
}

function moveFileToFolder_(file, targetFolder) {
  var oldParents = file.getParents();
  while (oldParents.hasNext()) {
    var oldParent = oldParents.next();
    if (oldParent.getId() !== targetFolder.getId()) {
      oldParent.removeFile(file);
    }
  }
  targetFolder.addFile(file);
}

function netralkanFormulaSheet_(nilai) {
  if (typeof nilai !== 'string') return nilai;
  if (/^[=+\-@\t\r]/.test(nilai)) {
    return "'" + nilai;
  }
  return nilai;
}

// --- BAGIAN 2: Operasi CRUD Google Drive, Docs & Sheets ---
/**
 * ============================================================================
 * 01 — CRUD Penuh G-Drive, Google Docs & Google Sheets (GMG Portal)
 * ============================================================================
 * Aksi yang didukung:
 * - ping          : Cek koneksi & folder utama
 * - list_folders  : Daftar semua subfolder kategori aktual di dalam folder utama
 * - list          : Daftar semua berkas (mengembalikan `files`, `items`, & `folders`)
 * - get           : Detail satu berkas berdasarkan `fileId`
 * - thumbnail     : Ambil pratinjau/thumbnail asli (gambar halaman 1 atau cuplikan isi Docs/Sheets/CSV/TXT)
 * - create_folder : Buat / ambil subfolder kategori di dalam folder utama
 * - create_doc    : Buat Google Docs baru (opsional isi awal `content`)
 * - create_sheet  : Buat Google Sheets baru (opsional isi awal `rows`)
 * - read_doc      : Baca teks lengkap Google Docs
 * - update_doc    : Perbarui teks Google Docs (dan opsional `title`)
 * - read_sheet    : Baca seluruh baris Google Sheets
 * - update_sheet  : Perbarui seluruh sel Google Sheets (array 2D `rows`)
 * - upload        : Unggah berkas base64 (PDF/Office/Gambar/CSV/TXT, maks 10 MB)
 * - rename        : Ganti nama berkas (dan otomatis pindah folder jika `category` berubah)
 * - move          : Pindahkan berkas ke folder `category` baru
 * - delete        : Pindahkan berkas ke tempat sampah (trash)
 */

function handlePing_(cfg) {
  var root = getOrCreateRootFolder_(cfg);
  return {
    ok: true,
    action: 'ping',
    rootFolderId: root.getId(),
    rootFolderName: root.getName(),
    rootFolderUrl: root.getUrl(),
    embedAccess: cfg.embedAccess,
  };
}

function listFolderNames_(rootFolder) {
  var names = [];
  var seen = {};
  var subFolders = rootFolder.getFolders();
  while (subFolders.hasNext()) {
    var folder = subFolders.next();
    if (folder.isTrashed()) continue;
    var name = String(folder.getName() || '').trim();
    if (!name) continue;
    var key = name.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    names.push(name);
  }
  names.sort(function (a, b) {
    return a.localeCompare(b);
  });
  return names;
}

function handleListFolders_(cfg) {
  var root = getOrCreateRootFolder_(cfg);
  var folders = listFolderNames_(root);
  var hasRootFiles = false;
  var rootFiles = root.getFiles();
  while (rootFiles.hasNext()) {
    if (!rootFiles.next().isTrashed()) {
      hasRootFiles = true;
      break;
    }
  }
  return {
    ok: true,
    action: 'list_folders',
    rootFolderId: root.getId(),
    rootFolderName: root.getName(),
    folders: folders,
    hasRootFiles: hasRootFiles,
  };
}

function handleList_(cfg) {
  var root = getOrCreateRootFolder_(cfg);
  var items = [];
  var folders = [];
  var seenFolders = {};
  var hasRootFiles = false;

  var rootFiles = root.getFiles();
  while (rootFiles.hasNext()) {
    var rf = rootFiles.next();
    if (!rf.isTrashed()) {
      hasRootFiles = true;
      items.push(serializeFile_(rf, 'Umum'));
    }
  }

  var subFolders = root.getFolders();
  while (subFolders.hasNext()) {
    var folder = subFolders.next();
    if (folder.isTrashed()) continue;
    var folderName = String(folder.getName() || '').trim();
    if (folderName) {
      var folderKey = folderName.toLowerCase();
      if (!seenFolders[folderKey]) {
        seenFolders[folderKey] = true;
        folders.push(folderName);
      }
    }
    var files = folder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      if (!f.isTrashed()) {
        items.push(serializeFile_(f, folderName || 'Umum'));
      }
    }
  }

  folders.sort(function (a, b) {
    return a.localeCompare(b);
  });

  items.sort(function (a, b) {
    return String(b.updatedAtIso).localeCompare(String(a.updatedAtIso));
  });

  // Mengembalikan `files`, `items`, dan `folders` agar kompatibel dengan semua versi klien
  return {
    ok: true,
    action: 'list',
    rootFolderId: root.getId(),
    rootFolderName: root.getName(),
    folders: folders,
    hasRootFiles: hasRootFiles,
    files: items,
    items: items,
  };
}

function handleGet_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) {
    return { ok: false, message: 'ID berkas wajib diisi.' };
  }
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Berkas tidak berada dalam folder GMG.' };
  }
  var category = detectParentCategory_(file, root, 'Umum');
  return {
    ok: true,
    action: 'get',
    file: serializeFile_(file, category),
  };
}

var MAX_THUMBNAIL_IMAGE_BYTES = 2.5 * 1024 * 1024; // 2.5 MB

function handleThumbnail_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) {
    return { ok: false, message: 'ID berkas wajib diisi.' };
  }
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Berkas tidak berada dalam folder GMG.' };
  }

  var mimeType = String(file.getMimeType() || '').toLowerCase();
  var fileName = String(file.getName() || '').toLowerCase();

  // 1. Coba thumbnail asli yang dirender oleh Google Drive (PDF, Docs, Sheets, Slides, Office, gambar)
  try {
    var thumbBlob = file.getThumbnail();
    if (thumbBlob) {
      var thumbBytes = thumbBlob.getBytes();
      var thumbMime = String(thumbBlob.getContentType() || 'image/png').toLowerCase();
      if (
        thumbBytes &&
        thumbBytes.length > 256 &&
        thumbBytes.length <= MAX_THUMBNAIL_IMAGE_BYTES &&
        /^image\/(png|jpeg|webp|gif)$/.test(thumbMime)
      ) {
        return {
          ok: true,
          action: 'thumbnail',
          fileId: fileId,
          contentType: 'image',
          mimeType: thumbMime,
          dataUrl:
            'data:' +
            thumbMime +
            ';base64,' +
            Utilities.base64Encode(thumbBytes),
        };
      }
    }
  } catch (err) {
    // Lanjut ke fallback konten asli
  }

  // 2. Untuk berkas gambar langsung, kirim blob gambar bila ukurannya masih aman
  if (/^image\/(png|jpeg|webp|gif)$/.test(mimeType)) {
    try {
      var size = file.getSize();
      if (size > 0 && size <= MAX_THUMBNAIL_IMAGE_BYTES) {
        var imgBlob = file.getBlob();
        var imgBytes = imgBlob.getBytes();
        if (imgBytes && imgBytes.length > 0 && imgBytes.length <= MAX_THUMBNAIL_IMAGE_BYTES) {
          return {
            ok: true,
            action: 'thumbnail',
            fileId: fileId,
            contentType: 'image',
            mimeType: mimeType,
            dataUrl:
              'data:' +
              mimeType +
              ';base64,' +
              Utilities.base64Encode(imgBytes),
          };
        }
      }
    } catch (err) {
      // Abaikan dan lanjut ke fallback none
    }
  }

  // 3. Fallback cuplikan isi asli untuk Google Sheets
  if (mimeType === MIME_GOOGLE_SHEETS) {
    try {
      var ss = SpreadsheetApp.openById(fileId);
      var sheet = ss.getSheets()[0];
      if (sheet) {
        var lastRow = Math.min(8, Math.max(0, sheet.getLastRow()));
        var lastCol = Math.min(5, Math.max(0, sheet.getLastColumn()));
        if (lastRow > 0 && lastCol > 0) {
          var values = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
          return {
            ok: true,
            action: 'thumbnail',
            fileId: fileId,
            contentType: 'sheet_preview',
            previewRows: values,
          };
        }
      }
    } catch (err) {
      // Abaikan
    }
  }

  // 4. Fallback cuplikan isi asli untuk Google Docs
  if (mimeType === MIME_GOOGLE_DOCS) {
    try {
      var gdoc = DocumentApp.openById(fileId);
      var docText = String(gdoc.getBody().getText() || '').trim().slice(0, 600);
      if (docText) {
        return {
          ok: true,
          action: 'thumbnail',
          fileId: fileId,
          contentType: 'text_preview',
          previewText: docText,
        };
      }
    } catch (err) {
      // Abaikan
    }
  }

  // 5. Fallback cuplikan isi asli untuk berkas TXT / CSV
  if (
    mimeType === 'text/plain' ||
    mimeType === 'text/csv' ||
    fileName.endsWith('.txt') ||
    fileName.endsWith('.csv')
  ) {
    try {
      if (file.getSize() <= 1024 * 1024) {
        var rawStr = String(file.getBlob().getDataAsString('UTF-8') || '')
          .trim()
          .slice(0, 800);
        if (rawStr) {
          return {
            ok: true,
            action: 'thumbnail',
            fileId: fileId,
            contentType:
              mimeType === 'text/csv' || fileName.endsWith('.csv')
                ? 'csv_preview'
                : 'text_preview',
            previewText: rawStr,
          };
        }
      }
    } catch (err) {
      // Abaikan
    }
  }

  return {
    ok: true,
    action: 'thumbnail',
    fileId: fileId,
    contentType: 'none',
  };
}

function handleCreateFolder_(cfg, body) {
  var name = sanitizeName_(body.name || body.category || body.title, 'Umum');
  var root = getOrCreateRootFolder_(cfg);
  var folder = getOrCreateCategoryFolder_(root, name);
  return {
    ok: true,
    action: 'create_folder',
    folder: {
      id: folder.getId(),
      name: folder.getName(),
      url: folder.getUrl(),
    },
  };
}

function handleCreateDoc_(cfg, body) {
  var title = sanitizeName_(body.title, 'Dokumen Tanpa Judul');
  var category = sanitizeName_(body.category, 'Umum');
  var root = getOrCreateRootFolder_(cfg);
  var folder = getOrCreateCategoryFolder_(root, category);

  var doc = DocumentApp.create(title);
  if (typeof body.content === 'string' && body.content.length > 0) {
    doc.getBody().setText(body.content);
  }
  var docId = doc.getId();
  doc.saveAndClose();

  var file = DriveApp.getFileById(docId);
  moveFileToFolder_(file, folder);
  applyEmbedAccess_(file, cfg.embedAccess);

  return {
    ok: true,
    action: 'create_doc',
    file: serializeFile_(file, folder.getName()),
  };
}

function handleReadDoc_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) return { ok: false, message: 'ID dokumen wajib diisi.' };
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Dokumen tidak berada dalam folder GMG.' };
  }
  if (file.getMimeType() !== MIME_GOOGLE_DOCS) {
    return { ok: false, message: 'Berkas ini bukan Google Docs.' };
  }
  var doc = DocumentApp.openById(fileId);
  var content = doc.getBody().getText();
  return {
    ok: true,
    action: 'read_doc',
    file: serializeFile_(file, detectParentCategory_(file, root, 'Umum')),
    content: content,
  };
}

function handleUpdateDoc_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) return { ok: false, message: 'ID dokumen wajib diisi.' };
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Dokumen tidak berada dalam folder GMG.' };
  }
  if (file.getMimeType() !== MIME_GOOGLE_DOCS) {
    return { ok: false, message: 'Berkas ini bukan Google Docs.' };
  }

  var doc = DocumentApp.openById(fileId);
  if (typeof body.content === 'string') {
    doc.getBody().setText(body.content);
  }
  doc.saveAndClose();

  if (typeof body.title === 'string' && body.title.trim()) {
    file.setName(sanitizeName_(body.title, file.getName()));
  }

  return {
    ok: true,
    action: 'update_doc',
    file: serializeFile_(file, detectParentCategory_(file, root, 'Umum')),
  };
}

function handleCreateSheet_(cfg, body) {
  var title = sanitizeName_(body.title, 'Spreadsheet Tanpa Judul');
  var category = sanitizeName_(body.category, 'Umum');
  var root = getOrCreateRootFolder_(cfg);
  var folder = getOrCreateCategoryFolder_(root, category);

  var ss = SpreadsheetApp.create(title);
  if (Array.isArray(body.rows) && body.rows.length > 0) {
    var sheet = ss.getSheets()[0];
    var cleanRows = normalizeSheetRowsForWrite_(body.rows);
    if (cleanRows.length > 0 && cleanRows[0].length > 0) {
      sheet
        .getRange(1, 1, cleanRows.length, cleanRows[0].length)
        .setValues(cleanRows);
    }
  }
  var ssId = ss.getId();
  SpreadsheetApp.flush();

  var file = DriveApp.getFileById(ssId);
  moveFileToFolder_(file, folder);
  applyEmbedAccess_(file, cfg.embedAccess);

  return {
    ok: true,
    action: 'create_sheet',
    file: serializeFile_(file, folder.getName()),
  };
}

function normalizeSheetRowsForWrite_(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  var maxCols = 0;
  for (var i = 0; i < rows.length; i++) {
    if (Array.isArray(rows[i]) && rows[i].length > maxCols) {
      maxCols = rows[i].length;
    }
  }
  if (maxCols === 0) return [];
  var result = [];
  for (var r = 0; r < rows.length; r++) {
    var src = Array.isArray(rows[r]) ? rows[r] : [];
    var row = [];
    for (var c = 0; c < maxCols; c++) {
      var val = c < src.length && src[c] !== null && src[c] !== undefined ? src[c] : '';
      row.push(typeof val === 'string' ? netralkanFormulaSheet_(val) : val);
    }
    result.push(row);
  }
  return result;
}

function handleReadSheet_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) return { ok: false, message: 'ID spreadsheet wajib diisi.' };
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Spreadsheet tidak berada dalam folder GMG.' };
  }
  if (file.getMimeType() !== MIME_GOOGLE_SHEETS) {
    return { ok: false, message: 'Berkas ini bukan Google Sheets.' };
  }
  var ss = SpreadsheetApp.openById(fileId);
  var sheetName = String(body.sheetName || '').trim();
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) {
    return { ok: false, message: 'Tab lembar kerja tidak ditemukan.' };
  }
  var rows = sheet.getDataRange().getDisplayValues();
  return {
    ok: true,
    action: 'read_sheet',
    sheetName: sheet.getName(),
    rows: rows,
    file: serializeFile_(file, detectParentCategory_(file, root, 'Umum')),
  };
}

function handleUpdateSheet_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) return { ok: false, message: 'ID spreadsheet wajib diisi.' };
  if (!Array.isArray(body.rows)) {
    return { ok: false, message: 'Data baris (rows) harus berupa array 2D.' };
  }
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Spreadsheet tidak berada dalam folder GMG.' };
  }
  if (file.getMimeType() !== MIME_GOOGLE_SHEETS) {
    return { ok: false, message: 'Berkas ini bukan Google Sheets.' };
  }

  var ss = SpreadsheetApp.openById(fileId);
  var sheetName = String(body.sheetName || '').trim();
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) {
    sheet = ss.insertSheet(sheetName || 'Sheet1');
  }
  sheet.clearContents();
  var cleanRows = normalizeSheetRowsForWrite_(body.rows);
  if (cleanRows.length > 0 && cleanRows[0].length > 0) {
    sheet
      .getRange(1, 1, cleanRows.length, cleanRows[0].length)
      .setValues(cleanRows);
  }
  SpreadsheetApp.flush();

  if (typeof body.title === 'string' && body.title.trim()) {
    file.setName(sanitizeName_(body.title, file.getName()));
  }

  return {
    ok: true,
    action: 'update_sheet',
    sheetName: sheet.getName(),
    rowCount: cleanRows.length,
    file: serializeFile_(file, detectParentCategory_(file, root, 'Umum')),
  };
}

function inferUploadMimeType_(fileName, rawMime) {
  var clean = String(rawMime || '').trim().toLowerCase().split(';')[0];
  if (clean && ALLOWED_UPLOAD_MIME_RE.test(clean)) return clean;
  var name = String(fileName || '').trim().toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.doc')) return 'application/msword';
  if (name.endsWith('.docx'))
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (name.endsWith('.xlsx'))
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (name.endsWith('.pptx'))
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (name.endsWith('.csv')) return 'text/csv';
  if (name.endsWith('.txt')) return 'text/plain';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.gif')) return 'image/gif';
  return clean || 'application/octet-stream';
}

function handleUpload_(cfg, body) {
  var rawName = sanitizeName_(body.fileName || body.title, 'lampiran');
  var mimeType = inferUploadMimeType_(rawName, body.mimeType);
  if (!ALLOWED_UPLOAD_MIME_RE.test(mimeType)) {
    return {
      ok: false,
      message: 'Format berkas tidak diizinkan untuk diunggah ke Google Drive.',
    };
  }

  var base64Data = String(body.contentBase64 || '').trim();
  if (!base64Data) {
    return { ok: false, message: 'Konten berkas tidak boleh kosong.' };
  }

  var bytes = Utilities.base64Decode(base64Data);
  if (!bytes || bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
    return { ok: false, message: 'Ukuran berkas maksimal 10 MB.' };
  }

  var category = sanitizeName_(body.category, 'Umum');
  var displayTitle = sanitizeName_(body.title, rawName);
  var root = getOrCreateRootFolder_(cfg);
  var folder = getOrCreateCategoryFolder_(root, category);

  var blob = Utilities.newBlob(bytes, mimeType, rawName);
  var file = folder.createFile(blob);
  if (displayTitle && displayTitle !== file.getName()) {
    file.setName(displayTitle);
  }
  applyEmbedAccess_(file, cfg.embedAccess);

  return {
    ok: true,
    action: 'upload',
    file: serializeFile_(file, folder.getName()),
  };
}

function handleRename_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  var newName = sanitizeName_(body.title, '');
  if (!fileId || !newName) {
    return { ok: false, message: 'ID berkas dan judul baru wajib diisi.' };
  }

  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Berkas tidak berada dalam folder GMG.' };
  }

  file.setName(newName);
  var finalCategory = detectParentCategory_(file, root, 'Umum');
  if (typeof body.category === 'string' && body.category.trim()) {
    var targetFolder = getOrCreateCategoryFolder_(root, body.category);
    moveFileToFolder_(file, targetFolder);
    finalCategory = targetFolder.getName();
  }

  return {
    ok: true,
    action: 'rename',
    file: serializeFile_(file, finalCategory),
  };
}

function handleMove_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  var category = sanitizeName_(body.category, '');
  if (!fileId || !category) {
    return {
      ok: false,
      message: 'ID berkas dan kategori folder tujuan wajib diisi.',
    };
  }
  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Berkas tidak berada dalam folder GMG.' };
  }
  var targetFolder = getOrCreateCategoryFolder_(root, category);
  moveFileToFolder_(file, targetFolder);

  return {
    ok: true,
    action: 'move',
    file: serializeFile_(file, targetFolder.getName()),
  };
}

function handleDelete_(cfg, body) {
  var fileId = String(body.fileId || '').trim();
  if (!fileId) {
    return { ok: false, message: 'ID berkas wajib diisi.' };
  }

  var root = getOrCreateRootFolder_(cfg);
  var file = DriveApp.getFileById(fileId);
  if (!isFileInsideFolderTree_(file, root)) {
    return { ok: false, message: 'Berkas tidak berada dalam folder GMG.' };
  }
  file.setTrashed(true);
  return {
    ok: true,
    action: 'delete',
    fileId: fileId,
  };
}

// --- BAGIAN 3: Pendamping ImageKit ---
/**
 * ============================================================================
 * 02 — Pendamping ImageKit.io (Signature Unggah & Hapus Berkas)
 * ============================================================================
 * Digunakan opsional bila Apps Script perlu membuat parameter tanda tangan
 * unggah langsung atau menghapus berkas bukti transaksi/catatan di ImageKit.io.
 *
 * Pastikan properti berikut sudah diatur di Script Properties:
 * - IMAGEKIT_PRIVATE_KEY
 * - IMAGEKIT_PUBLIC_KEY
 * - IMAGEKIT_URL_ENDPOINT
 */

function handleImageKitStatus_(cfg) {
  return {
    ok: true,
    action: 'imagekit_status',
    configured: Boolean(cfg.imagekitPrivateKey),
    publicKeyConfigured: Boolean(cfg.imagekitPublicKey),
    urlEndpoint: cfg.imagekitUrlEndpoint || null,
  };
}

function handleImageKitAuthParams_(cfg) {
  if (!cfg.imagekitPrivateKey || !cfg.imagekitPublicKey) {
    return {
      ok: false,
      message:
        'IMAGEKIT_PRIVATE_KEY dan IMAGEKIT_PUBLIC_KEY belum diatur di Script Properties.',
    };
  }
  var token = Utilities.getUuid();
  var expire = Math.floor(Date.now() / 1000) + 600; // 10 menit
  var sigBytes = Utilities.computeHmacSignature(
    Utilities.MacAlgorithm.HMAC_SHA_1,
    token + String(expire),
    cfg.imagekitPrivateKey,
  );
  var signature = sigBytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');

  return {
    ok: true,
    action: 'imagekit_auth',
    token: token,
    expire: expire,
    signature: signature,
    publicKey: cfg.imagekitPublicKey,
    urlEndpoint: cfg.imagekitUrlEndpoint || null,
  };
}

function handleImageKitDelete_(cfg, body) {
  if (!cfg.imagekitPrivateKey) {
    return {
      ok: false,
      message: 'IMAGEKIT_PRIVATE_KEY belum diatur di Script Properties.',
    };
  }
  var fileId = String(body.fileId || body.id_berkas_imagekit || '').trim();
  if (!/^[a-zA-Z0-9_-]{6,120}$/.test(fileId)) {
    return { ok: false, message: 'ID berkas ImageKit tidak valid.' };
  }
  var authHeader =
    'Basic ' + Utilities.base64Encode(cfg.imagekitPrivateKey + ':');
  var response = UrlFetchApp.fetch(
    'https://api.imagekit.io/v1/files/' + encodeURIComponent(fileId),
    {
      method: 'delete',
      headers: { Authorization: authHeader },
      muteHttpExceptions: true,
    },
  );
  var status = response.getResponseCode();
  if (status >= 200 && status < 300) {
    return { ok: true, action: 'imagekit_delete', fileId: fileId };
  }
  if (status === 404) {
    return {
      ok: true,
      action: 'imagekit_delete',
      fileId: fileId,
      note: 'Berkas sudah tidak ada di ImageKit.',
    };
  }
  return {
    ok: false,
    message: 'Gagal menghapus berkas dari ImageKit.io (HTTP ' + status + ').',
  };
}

// --- BAGIAN 4: Sinkronisasi Cadangan Google Sheets ---
/**
 * ============================================================================
 * 03 — Sinkronisasi Cadangan Database Admin ke Google Sheets (Bahasa Indonesia)
 * ============================================================================
 * Opsional: menyimpan salinan cadangan (mirror) tabel-tabel portal admin GMG
 * ke dalam satu Google Spreadsheet dengan kolom berbahasa Indonesia yang
 * selaras dengan `public/code/cloudflare/schema.sql`.
 *
 * Atur `GMG_MIRROR_SHEET_ID` di Script Properties.
 */

var TABEL_CADANGAN_DIIZINKAN = {
  pengguna: ['id', 'email', 'nama_lengkap', 'peran', 'aktif', 'diperbarui_pada'],
  log_audit: [
    'id',
    'email_pelaku',
    'peran_pelaku',
    'aksi',
    'jenis_sumber_daya',
    'id_sumber_daya',
    'dibuat_pada',
  ],
  pencapaian: [
    'id',
    'fase',
    'judul',
    'penanggung_jawab',
    'target_waktu',
    'status',
    'progres_persen',
    'diperbarui_pada',
  ],
  keuangan: [
    'id',
    'tanggal',
    'jenis',
    'kategori_pos',
    'divisi',
    'deskripsi',
    'nominal_rp',
    'url_bukti_imagekit',
    'id_berkas_imagekit',
    'dicatat_oleh_nama',
  ],
  rencana_anggaran: [
    'id',
    'pos_anggaran',
    'tipe',
    'anggaran_rp',
    'bulan_1_rp',
    'bulan_2_rp',
    'bulan_3_rp',
  ],
  catatan: [
    'id',
    'judul',
    'kategori',
    'status',
    'disematkan',
    'nama_penulis',
    'diperbarui_pada',
  ],
  dokumen_gdrive: [
    'id',
    'judul',
    'kategori_rak',
    'tipe_dokumen',
    'id_berkas_google',
    'url_berkas',
    'status_arsip',
    'diperbarui_pada',
  ],
  klien: [
    'id',
    'nama_lokasi',
    'kategori',
    'industri',
    'kota_provinsi',
    'status_pipeline',
    'estimasi_nilai_juta_rp',
    'nama_pic',
    'diperbarui_pada',
  ],
  mitra: [
    'id',
    'nama_mitra',
    'kategori_utama',
    'tingkat_kemitraan',
    'status_kerjasama',
    'kota_negara',
    'diperbarui_pada',
  ],
};

function getMirrorSpreadsheet_(cfg) {
  if (!cfg.mirrorSheetId) {
    throw new Error(
      'GMG_MIRROR_SHEET_ID belum dikonfigurasi pada Script Properties.',
    );
  }
  return SpreadsheetApp.openById(cfg.mirrorSheetId);
}

function handleSheetBackupList_(cfg, body) {
  var tableName = String(body.tabel || '').trim().toLowerCase();
  var cols = TABEL_CADANGAN_DIIZINKAN[tableName];
  if (!cols) {
    return {
      ok: false,
      message: 'Nama tabel cadangan tidak dikenali: ' + tableName,
    };
  }
  var ss = getMirrorSpreadsheet_(cfg);
  var sheet = ss.getSheetByName(tableName);
  if (!sheet) {
    return { ok: true, action: 'backup_list', tabel: tableName, data: [] };
  }
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return { ok: true, action: 'backup_list', tabel: tableName, data: [] };
  }
  var header = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var c = 0; c < header.length; c++) {
      obj[String(header[c])] = values[i][c];
    }
    rows.push(obj);
  }
  return { ok: true, action: 'backup_list', tabel: tableName, data: rows };
}

function handleSheetBackupReplace_(cfg, body) {
  var tableName = String(body.tabel || '').trim().toLowerCase();
  var cols = TABEL_CADANGAN_DIIZINKAN[tableName];
  if (!cols) {
    return {
      ok: false,
      message: 'Nama tabel cadangan tidak dikenali: ' + tableName,
    };
  }
  var records = Array.isArray(body.data) ? body.data : [];
  var ss = getMirrorSpreadsheet_(cfg);
  var sheet = ss.getSheetByName(tableName) || ss.insertSheet(tableName);
  sheet.clearContents();

  var matrix = [cols];
  for (var i = 0; i < records.length; i++) {
    var rec = records[i] || {};
    var row = [];
    for (var c = 0; c < cols.length; c++) {
      var val = rec[cols[c]];
      if (val === undefined || val === null) {
        row.push('');
      } else if (typeof val === 'string') {
        row.push(netralkanFormulaSheet_(val));
      } else {
        row.push(val);
      }
    }
    matrix.push(row);
  }
  sheet.getRange(1, 1, matrix.length, cols.length).setValues(matrix);
  SpreadsheetApp.flush();

  return {
    ok: true,
    action: 'backup_replace',
    tabel: tableName,
    jumlah_baris: records.length,
  };
}

// --- BAGIAN 5: Router Utama (doGet & doPost) ---
/**
 * ============================================================================
 * 04 — Router Utama Web App Google Apps Script (`doGet` & `doPost`)
 * ============================================================================
 * Deploy sebagai Web App:
 * - Execute as     : Me
 * - Who has access : Anyone (GMG_SHARED_TOKEN di Script Properties bersifat opsional)
 */

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'ping';
    var token = (e && e.parameter && e.parameter.token) || '';
    var auth = authorize_(token);
    if (!auth.ok) return jsonOut_(auth);
    var reqRootFolderId =
      e && e.parameter && e.parameter.rootFolderId
        ? String(e.parameter.rootFolderId).trim()
        : '';
    if (
      reqRootFolderId &&
      /^[a-zA-Z0-9_-]{10,120}$/.test(reqRootFolderId)
    ) {
      auth.config.rootFolderId = reqRootFolderId;
    }

    if (action === 'ping') return jsonOut_(handlePing_(auth.config));
    if (action === 'list_folders') {
      return jsonOut_(handleListFolders_(auth.config));
    }
    if (action === 'list') return jsonOut_(handleList_(auth.config));
    if (action === 'imagekit_status') {
      return jsonOut_(handleImageKitStatus_(auth.config));
    }

    return jsonOut_({
      ok: false,
      message: 'Gunakan metode POST untuk aksi "' + action + '".',
    });
  } catch (err) {
    return jsonOut_({
      ok: false,
      message:
        err && err.message
          ? err.message
          : 'Terjadi kesalahan di Google Apps Script.',
    });
  }
}

function doPost(e) {
  try {
    var rawBody =
      e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(rawBody);
    var auth = authorize_(body.token);
    if (!auth.ok) return jsonOut_(auth);
    var reqRootFolderId = body.rootFolderId
      ? String(body.rootFolderId).trim()
      : '';
    if (
      reqRootFolderId &&
      /^[a-zA-Z0-9_-]{10,120}$/.test(reqRootFolderId)
    ) {
      auth.config.rootFolderId = reqRootFolderId;
    }

    var action = String(body.action || '').trim().toLowerCase();

    // G-Drive, Google Docs & Google Sheets CRUD penuh
    if (action === 'ping') return jsonOut_(handlePing_(auth.config));
    if (action === 'list_folders') {
      return jsonOut_(handleListFolders_(auth.config));
    }
    if (action === 'list') return jsonOut_(handleList_(auth.config));
    if (action === 'get') return jsonOut_(handleGet_(auth.config, body));
    if (action === 'thumbnail') {
      return jsonOut_(handleThumbnail_(auth.config, body));
    }
    if (action === 'create_folder') {
      return jsonOut_(handleCreateFolder_(auth.config, body));
    }
    if (action === 'create_doc') {
      return jsonOut_(handleCreateDoc_(auth.config, body));
    }
    if (action === 'read_doc') {
      return jsonOut_(handleReadDoc_(auth.config, body));
    }
    if (action === 'update_doc') {
      return jsonOut_(handleUpdateDoc_(auth.config, body));
    }
    if (action === 'create_sheet') {
      return jsonOut_(handleCreateSheet_(auth.config, body));
    }
    if (action === 'read_sheet') {
      return jsonOut_(handleReadSheet_(auth.config, body));
    }
    if (action === 'update_sheet') {
      return jsonOut_(handleUpdateSheet_(auth.config, body));
    }
    if (action === 'upload') return jsonOut_(handleUpload_(auth.config, body));
    if (action === 'rename') return jsonOut_(handleRename_(auth.config, body));
    if (action === 'move') return jsonOut_(handleMove_(auth.config, body));
    if (action === 'delete') return jsonOut_(handleDelete_(auth.config, body));

    // Pendamping ImageKit.io
    if (action === 'imagekit_status') {
      return jsonOut_(handleImageKitStatus_(auth.config));
    }
    if (action === 'imagekit_auth') {
      return jsonOut_(handleImageKitAuthParams_(auth.config));
    }
    if (action === 'imagekit_delete') {
      return jsonOut_(handleImageKitDelete_(auth.config, body));
    }

    // Cadangan Tabel Admin ke Google Sheets
    if (action === 'backup_list') {
      return jsonOut_(handleSheetBackupList_(auth.config, body));
    }
    if (action === 'backup_replace') {
      return jsonOut_(handleSheetBackupReplace_(auth.config, body));
    }

    return jsonOut_({
      ok: false,
      message: 'Aksi Google Apps Script tidak dikenali: ' + action,
    });
  } catch (err) {
    return jsonOut_({
      ok: false,
      message:
        err && err.message
          ? err.message
          : 'Permintaan Google Apps Script gagal diproses.',
    });
  }
}
