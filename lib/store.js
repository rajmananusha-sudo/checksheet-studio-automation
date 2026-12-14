const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "..", "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const OUTBOX_DIR = path.join(DATA_DIR, "outbox");
const PDF_ARCHIVE_DIR = path.join(DATA_DIR, "pdfs");

const DEFAULT_RECIPIENTS = [
  "rajendra.singh1@industowers.com",
  "qesh.uganda@industowers.com"
];

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(OUTBOX_DIR, { recursive: true });
  fs.mkdirSync(PDF_ARCHIVE_DIR, { recursive: true });
}

function hashSecret(secret, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(secret), salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function verifySecret(secret, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, expectedHex] = stored.split(":");
  const actual = crypto.scryptSync(String(secret), salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function createInitialStore() {
  const defaultPin = process.env.ADMIN_DEFAULT_PIN || "2026";
  const adminMobile = normalizeMobile(process.env.ADMIN_MOBILE || "");
  return {
    tokenSecret: crypto.randomBytes(32).toString("hex"),
    users: [
      {
        id: "usr-admin-1",
        username: "admin",
        fullName: "Rajendra Singh (Admin)",
        mobile: adminMobile,
        role: "admin",
        active: true,
        adminPinHash: hashSecret(defaultPin),
        createdAt: new Date().toISOString(),
        createdBy: "system",
        lastLoginAt: null
      }
    ],
    settings: {
      mailRecipients: [...DEFAULT_RECIPIENTS],
      allowedMailPrefix: "UG-",
      requireOtpForUsers: process.env.REQUIRE_OTP_FOR_USERS !== "false",
      smsProvider: process.env.SMS_PROVIDER || "demo",
      africasTalkingUsername: process.env.AT_USERNAME || "",
      africasTalkingApiKey: process.env.AT_API_KEY || "",
      africasTalkingSenderId: process.env.AT_SENDER_ID || "",
      twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || "",
      twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || "",
      twilioFromNumber: process.env.TWILIO_FROM_NUMBER || "",
      smsWebhookUrl: process.env.SMS_WEBHOOK_URL || "",
      smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
      smtpPort: Number(process.env.SMTP_PORT || 587),
      smtpSecure: process.env.SMTP_SECURE === "true",
      smtpUser: process.env.SMTP_USER || "raj.man.anusha@gmail.com",
      smtpPass: process.env.SMTP_PASS || "",
      smtpFrom: process.env.SMTP_FROM || "raj.man.anusha@gmail.com",
      appsScriptWebhookUrl: process.env.APPS_SCRIPT_WEBHOOK_URL || "",
      geminiApiKey: process.env.GEMINI_API_KEY || "",
      geminiModel: process.env.GEMINI_MODEL || "gemini-4-hydrogen"
    },
    submissions: [],
    auditLogs: []
  };
}

function loadStore() {
  ensureDirs();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    const fallback = createInitialStore();
    return {
      tokenSecret: parsed.tokenSecret || fallback.tokenSecret,
      users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : fallback.users,
      settings: { ...fallback.settings, ...(parsed.settings || {}) },
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : []
    };
  } catch {
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }
}

function saveStore(store) {
  ensureDirs();
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tempPath, STORE_PATH);
}

function normalizeMobile(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

function appendAuditLog(store, entry) {
  store.auditLogs.unshift({
    id: `log-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    ...entry
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500;
  }
}

module.exports = {
  DATA_DIR,
  OUTBOX_DIR,
  PDF_ARCHIVE_DIR,
  DEFAULT_RECIPIENTS,
  loadStore,
  saveStore,
  normalizeMobile,
  hashSecret,
  verifySecret,
  appendAuditLog
};
