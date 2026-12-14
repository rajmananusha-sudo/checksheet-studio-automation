const fs = require("fs");
const path = require("path");
const os = require("os");

const STORAGE_ROOT = process.env.CHECKSHEET_STORAGE_DIR
  ? path.resolve(process.env.CHECKSHEET_STORAGE_DIR)
  : path.join(__dirname, "..", "server-storage");

const CHECKSHEETS_DIR = path.join(STORAGE_ROOT, "checksheets");
const PHOTOS_DIR = path.join(STORAGE_ROOT, "photos");
const PDFS_DIR = path.join(STORAGE_ROOT, "pdfs");
const OUTBOX_DIR = path.join(STORAGE_ROOT, "outbox");

function ensureStorageDirs() {
  fs.mkdirSync(CHECKSHEETS_DIR, { recursive: true });
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  fs.mkdirSync(PDFS_DIR, { recursive: true });
  fs.mkdirSync(OUTBOX_DIR, { recursive: true });
}

function sanitizeKey(value) {
  return String(value || "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120);
}

function savePhotoBinary(photoKey, dataUrl) {
  ensureStorageDirs();
  const safeKey = sanitizeKey(photoKey);
  if (!safeKey || !dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const fileName = `${safeKey}.${ext}`;
  const fullPath = path.join(PHOTOS_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, Buffer.from(match[2], "base64"));
  }
  return fileName;
}

function findPhotoFile(photoKey) {
  ensureStorageDirs();
  const safeKey = sanitizeKey(photoKey);
  if (!safeKey) return null;
  for (const ext of ["jpg", "png", "webp"]) {
    const candidate = path.join(PHOTOS_DIR, `${safeKey}.${ext}`);
    if (fs.existsSync(candidate)) {
      return { path: candidate, ext };
    }
  }
  return null;
}

function loadPhotoAsDataUrl(photoKey) {
  const found = findPhotoFile(photoKey);
  if (!found) return "";
  const mime = found.ext === "png" ? "image/png" : found.ext === "webp" ? "image/webp" : "image/jpeg";
  const b64 = fs.readFileSync(found.path).toString("base64");
  return `data:${mime};base64,${b64}`;
}

function extractPhotoKeysFromSubmission(submission) {
  const keys = new Set();
  for (const resp of Object.values(submission?.itemResponses || {})) {
    for (const p of resp?.photos || []) {
      const k = p?.storageKey || p?.id;
      if (k) keys.add(k);
    }
  }
  for (const ev of Object.values(submission?.photoEvidence || {})) {
    for (const p of ev?.photos || []) {
      const k = p?.storageKey || p?.id;
      if (k) keys.add(k);
    }
  }
  return Array.from(keys);
}

function stripInlinePhotoBodies(submission) {
  const clone = JSON.parse(JSON.stringify(submission));
  const stripBucket = (photos = []) =>
    photos.map((p) => {
      if (p?.src) {
        const key = p.storageKey || p.id;
        if (key) savePhotoBinary(key, p.src);
        const copy = { ...p };
        delete copy.src;
        copy.storage = "server";
        return copy;
      }
      return p;
    });

  for (const resp of Object.values(clone.itemResponses || {})) {
    if (Array.isArray(resp.photos)) resp.photos = stripBucket(resp.photos);
  }
  for (const ev of Object.values(clone.photoEvidence || {})) {
    if (Array.isArray(ev.photos)) ev.photos = stripBucket(ev.photos);
  }
  return clone;
}

function saveChecksheetToServer({ submission, photoMap = {}, user, aiAudit = null, pdfFileName = "" }) {
  ensureStorageDirs();
  const safeId = sanitizeKey(submission?.id);
  if (!safeId) throw new Error("Checksheet ID is required.");

  for (const [key, dataUrl] of Object.entries(photoMap || {})) {
    savePhotoBinary(key, dataUrl);
  }

  const cleanSubmission = stripInlinePhotoBodies(submission);
  const filePath = path.join(CHECKSHEETS_DIR, `${safeId}.json`);
  let existing = null;
  if (fs.existsSync(filePath)) {
    try {
      existing = JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch {}
  }

  const indusId = aiAudit?.indusId || extractIndusId(cleanSubmission);
  const siteName = aiAudit?.siteName || extractSiteName(cleanSubmission);
  const photoKeys = extractPhotoKeysFromSubmission(cleanSubmission);

  const record = {
    id: cleanSubmission.id,
    templateId: cleanSubmission.templateId,
    templateName: cleanSubmission.templateSnapshot?.name || "Checksheet",
    title: cleanSubmission.title || cleanSubmission.templateSnapshot?.name || "Untitled audit",
    indusId,
    siteName,
    status: cleanSubmission.finalSubmission ? "submitted" : "draft",
    ownerUserId: existing?.ownerUserId || user.id,
    ownerUsername: existing?.ownerUsername || user.username,
    ownerFullName: existing?.ownerFullName || user.fullName,
    ownerMobile: existing?.ownerMobile || user.mobile || "",
    lastUpdatedByUsername: user.username,
    lastUpdatedByFullName: user.fullName,
    photoCount: photoKeys.length,
    readinessScore: aiAudit?.readinessScore ?? existing?.readinessScore ?? null,
    snagCount: aiAudit?.counts?.snags ?? existing?.snagCount ?? 0,
    pdfFileName: pdfFileName || cleanSubmission.finalSubmission?.pdfFileName || existing?.pdfFileName || "",
    createdAt: existing?.createdAt || cleanSubmission.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    submission: cleanSubmission
  };

  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(record, null, 2), "utf8");
  fs.renameSync(tempPath, filePath);
  return summarizeRecord(record);
}

function extractIndusId(submission) {
  const meta = submission?.meta || {};
  for (const k of ["indus_id", "indus-id", "indus_site_id", "indus-site-id"]) {
    if (meta[k] && String(meta[k]).trim()) return String(meta[k]).trim();
  }
  return "";
}

function extractSiteName(submission) {
  const meta = submission?.meta || {};
  for (const k of ["site_name", "work_location", "site_name_address", "location_of_work"]) {
    if (meta[k] && String(meta[k]).trim()) return String(meta[k]).trim();
  }
  return "";
}

function summarizeRecord(record) {
  return {
    id: record.id,
    templateId: record.templateId,
    templateName: record.templateName,
    title: record.title,
    indusId: record.indusId,
    siteName: record.siteName,
    status: record.status,
    ownerUserId: record.ownerUserId,
    ownerUsername: record.ownerUsername,
    ownerFullName: record.ownerFullName,
    ownerMobile: record.ownerMobile,
    lastUpdatedByFullName: record.lastUpdatedByFullName,
    photoCount: record.photoCount || 0,
    readinessScore: record.readinessScore,
    snagCount: record.snagCount || 0,
    pdfFileName: record.pdfFileName || "",
    mailStatus: record.submission?.finalSubmission?.mailStatus || "",
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

function listChecksheetsFromServer(user) {
  ensureStorageDirs();
  const files = fs.readdirSync(CHECKSHEETS_DIR).filter((f) => f.endsWith(".json"));
  const list = [];
  for (const file of files) {
    try {
      const record = JSON.parse(fs.readFileSync(path.join(CHECKSHEETS_DIR, file), "utf8"));
      if (user.role === "admin" || record.ownerUserId === user.id || record.ownerUsername === user.username) {
        list.push(summarizeRecord(record));
      }
    } catch {}
  }
  list.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  return list;
}

function getChecksheetFromServer(id, user) {
  ensureStorageDirs();
  const safeId = sanitizeKey(id);
  const filePath = path.join(CHECKSHEETS_DIR, `${safeId}.json`);
  if (!fs.existsSync(filePath)) return null;
  const record = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (user.role !== "admin" && record.ownerUserId !== user.id && record.ownerUsername !== user.username) {
    const err = new Error("You do not have access to another user's draft checksheet.");
    err.statusCode = 403;
    throw err;
  }
  const photoKeys = extractPhotoKeysFromSubmission(record.submission);
  const photoMap = {};
  for (const key of photoKeys) {
    const dataUrl = loadPhotoAsDataUrl(key);
    if (dataUrl) photoMap[key] = dataUrl;
  }
  return { record: summarizeRecord(record), submission: record.submission, photoMap };
}

function getDirectorySizeBytes(dirPath) {
  if (!fs.existsSync(dirPath)) return { bytes: 0, count: 0 };
  let bytes = 0;
  let count = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile()) {
      bytes += fs.statSync(full).size;
      count += 1;
    } else if (entry.isDirectory()) {
      const sub = getDirectorySizeBytes(full);
      bytes += sub.bytes;
      count += sub.count;
    }
  }
  return { bytes, count };
}

function getLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        urls.push({ interface: name, url: `http://${net.address}:${port}` });
      }
    }
  }
  return urls;
}

function getStorageStats(port = 4180) {
  ensureStorageDirs();
  let diskTotalBytes = 0;
  let diskFreeBytes = 0;
  try {
    const stat = fs.statfsSync(STORAGE_ROOT);
    diskTotalBytes = Number(stat.blocks) * Number(stat.bsize);
    diskFreeBytes = Number(stat.bavail) * Number(stat.bsize);
  } catch {}

  const checksheets = getDirectorySizeBytes(CHECKSHEETS_DIR);
  const photos = getDirectorySizeBytes(PHOTOS_DIR);
  const pdfs = getDirectorySizeBytes(PDFS_DIR);
  const totalUsedBytes = checksheets.bytes + photos.bytes + pdfs.bytes;

  return {
    storageRoot: STORAGE_ROOT,
    diskTotalGB: Number((diskTotalBytes / 1024 ** 3).toFixed(2)),
    diskFreeGB: Number((diskFreeBytes / 1024 ** 3).toFixed(2)),
    usedMB: Number((totalUsedBytes / 1024 ** 2).toFixed(2)),
    checksheetCount: checksheets.count,
    photoCount: photos.count,
    pdfCount: pdfs.count,
    lanUrls: getLanUrls(port),
    localUrl: `http://localhost:${port}`
  };
}

module.exports = {
  STORAGE_ROOT,
  CHECKSHEETS_DIR,
  PHOTOS_DIR,
  PDFS_DIR,
  OUTBOX_DIR,
  ensureStorageDirs,
  savePhotoBinary,
  loadPhotoAsDataUrl,
  saveChecksheetToServer,
  listChecksheetsFromServer,
  getChecksheetFromServer,
  getStorageStats,
  getLanUrls
};
