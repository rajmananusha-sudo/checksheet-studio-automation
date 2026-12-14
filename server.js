require("dotenv").config();
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const {
  PDF_ARCHIVE_DIR,
  DEFAULT_RECIPIENTS,
  loadStore,
  saveStore,
  normalizeMobile,
  hashSecret,
  appendAuditLog
} = require("./lib/store");
const {
  sanitizeUser,
  verifyToken,
  requestOtpForUser,
  verifyOtpForUser,
  loginAdminWithPin
} = require("./lib/auth");
const {
  buildLocalAiAudit,
  enhanceSummaryWithGemini,
  inspectPhotoWithGemini,
  polishRemarkText
} = require("./lib/ai");
const { safeFilenameBase, generateChecksheetPdfBuffer } = require("./lib/pdf");
const {
  normalizeSmtpPass,
  createSmtpTransporter,
  isMailConfigured,
  dispatchSubmissionEmail,
  listOutboxItems,
  flushOutboxQueue
} = require("./lib/mailer");
const {
  PDFS_DIR,
  ensureStorageDirs,
  saveChecksheetToServer,
  listChecksheetsFromServer,
  getChecksheetFromServer,
  getStorageStats,
  getLanUrls
} = require("./lib/storage");

const PORT = Number(process.env.PORT || 4180);
const HOST = process.env.HOST || "0.0.0.0";
const app = express();

app.set("trust proxy", 1);
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "60mb" }));

function getBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}

function attachOpenContext(req, _res, next) {
  const store = loadStore();
  const token = getBearerToken(req);
  const adminUser = token ? verifyToken(token, store) : null;
  if (adminUser) {
    req.store = store;
    req.user = adminUser;
    return next();
  }
  const meta = req.body?.submission?.meta || {};
  const engineerName = String(
    req.body?.submittedBy || meta.audit_engineer || meta.auditer_name || "Field Engineer"
  ).trim() || "Field Engineer";
  req.store = store;
  req.user = {
    id: "open-user",
    username: engineerName.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "") || "field.user",
    fullName: engineerName,
    mobile: "",
    role: "user"
  };
  next();
}

function requireAdmin(req, res, next) {
  const store = loadStore();
  const token = getBearerToken(req);
  const user = verifyToken(token, store);
  if (!user || user.role !== "admin") {
    return res.status(401).json({ error: "Enter Admin PIN to unlock Admin Settings." });
  }
  req.store = store;
  req.user = user;
  next();
}

// --- Public Health & Admin PIN Unlock ---
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "Civil Checksheet Studio Automation", openAccess: true, timestamp: new Date().toISOString() });
});

app.post("/api/auth/admin-pin-login", (req, res) => {
  const store = loadStore();
  const { identifier, pin } = req.body || {};
  const result = loginAdminWithPin(store, identifier || "admin", pin);
  res.status(result.status).json(result);
});

app.get("/api/auth/me", requireAdmin, (req, res) => {
  res.json({ ok: true, user: sanitizeUser(req.user) });
});

// --- Admin Settings & Audit Endpoints ---
app.get("/api/admin/users", requireAdmin, (req, res) => {
  res.json({
    ok: true,
    users: req.store.users.map(sanitizeUser),
    auditLogs: req.store.auditLogs.slice(0, 50)
  });
});

app.post("/api/admin/users", requireAdmin, (req, res) => {
  const store = req.store;
  const { username, fullName, mobile, role } = req.body || {};
  const cleanUsername = String(username || "").trim();
  const cleanFullName = String(fullName || "").trim();
  const cleanMobile = normalizeMobile(mobile);
  const cleanRole = role === "admin" ? "admin" : "user";

  if (!cleanUsername || !cleanFullName || !cleanMobile) {
    return res.status(400).json({ error: "Username, full name, and mobile number are required." });
  }
  if (cleanMobile.replace(/\D/g, "").length < 8) {
    return res.status(400).json({ error: "Enter a valid mobile number with country code (e.g. +256700000000)." });
  }
  const duplicate = store.users.find(
    (u) =>
      u.username.toLowerCase() === cleanUsername.toLowerCase() ||
      (u.mobile && normalizeMobile(u.mobile).replace(/\D/g, "") === cleanMobile.replace(/\D/g, ""))
  );
  if (duplicate) {
    return res.status(409).json({ error: "A user with this username or mobile number already exists." });
  }

  const newUser = {
    id: `usr-${crypto.randomUUID()}`,
    username: cleanUsername,
    fullName: cleanFullName,
    mobile: cleanMobile,
    role: cleanRole,
    active: true,
    ...(cleanRole === "admin" ? { adminPinHash: hashSecret(process.env.ADMIN_DEFAULT_PIN || "2026") } : {}),
    createdAt: new Date().toISOString(),
    createdBy: req.user.username,
    lastLoginAt: null
  };
  store.users.push(newUser);
  appendAuditLog(store, {
    type: "admin_create_user",
    actor: req.user.username,
    targetUser: cleanUsername,
    role: cleanRole
  });
  saveStore(store);
  res.status(201).json({ ok: true, user: sanitizeUser(newUser) });
});

app.patch("/api/admin/users/:id", requireAdmin, (req, res) => {
  const store = req.store;
  const target = store.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: "User not found." });

  const { fullName, mobile, active, role, adminPin } = req.body || {};
  if (fullName !== undefined) target.fullName = String(fullName).trim() || target.fullName;
  if (mobile !== undefined) target.mobile = normalizeMobile(mobile);
  if (active !== undefined) {
    if (target.id === req.user.id && !active) {
      return res.status(400).json({ error: "You cannot disable your own active Admin account." });
    }
    target.active = Boolean(active);
  }
  if (role === "admin" || role === "user") {
    if (target.id === req.user.id && role !== "admin") {
      return res.status(400).json({ error: "You cannot remove your own Admin role." });
    }
    target.role = role;
  }
  if (adminPin && target.role === "admin") {
    target.adminPinHash = hashSecret(String(adminPin).trim());
  }

  appendAuditLog(store, {
    type: "admin_update_user",
    actor: req.user.username,
    targetUser: target.username
  });
  saveStore(store);
  res.json({ ok: true, user: sanitizeUser(target) });
});

app.delete("/api/admin/users/:id", requireAdmin, (req, res) => {
  const store = req.store;
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: "You cannot delete your own Admin account." });
  }
  const index = store.users.findIndex((u) => u.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "User not found." });
  const [removed] = store.users.splice(index, 1);
  appendAuditLog(store, {
    type: "admin_delete_user",
    actor: req.user.username,
    targetUser: removed.username
  });
  saveStore(store);
  res.json({ ok: true });
});

app.get("/api/admin/settings", requireAdmin, (req, res) => {
  const s = req.store.settings;
  res.json({
    ok: true,
    settings: {
      mailRecipients: s.mailRecipients || DEFAULT_RECIPIENTS,
      allowedMailPrefix: s.allowedMailPrefix || "UG-",
      requireOtpForUsers: s.requireOtpForUsers !== false,
      smsProvider: s.smsProvider || "demo",
      africasTalkingUsername: s.africasTalkingUsername || "",
      africasTalkingSenderId: s.africasTalkingSenderId || "",
      hasAfricasTalkingApiKey: Boolean(s.africasTalkingApiKey),
      twilioAccountSid: s.twilioAccountSid || "",
      twilioFromNumber: s.twilioFromNumber || "",
      hasTwilioAuthToken: Boolean(s.twilioAuthToken),
      smsWebhookUrl: s.smsWebhookUrl || "",
      smtpHost: s.smtpHost || "",
      smtpPort: s.smtpPort || 587,
      smtpSecure: Boolean(s.smtpSecure),
      smtpUser: s.smtpUser || "",
      smtpFrom: s.smtpFrom || "",
      hasSmtpPass: Boolean(s.smtpPass),
      appsScriptWebhookUrl: s.appsScriptWebhookUrl || "",
      geminiModel: s.geminiModel || "gemini-4-hydrogen",
      hasGeminiApiKey: Boolean(s.geminiApiKey)
    }
  });
});

app.put("/api/admin/settings", requireAdmin, async (req, res) => {
  const store = req.store;
  const body = req.body || {};
  const s = store.settings;

  const stringFields = [
    "smsProvider",
    "africasTalkingUsername",
    "africasTalkingSenderId",
    "twilioAccountSid",
    "twilioFromNumber",
    "smsWebhookUrl",
    "smtpHost",
    "smtpUser",
    "smtpFrom",
    "appsScriptWebhookUrl",
    "geminiModel"
  ];
  for (const field of stringFields) {
    if (body[field] !== undefined) s[field] = String(body[field]).trim();
  }
  if (body.smtpPort !== undefined) s.smtpPort = Number(body.smtpPort) || 587;
  if (body.smtpSecure !== undefined) s.smtpSecure = Boolean(body.smtpSecure);
  if (body.requireOtpForUsers !== undefined) {
    s.requireOtpForUsers = body.requireOtpForUsers === true || body.requireOtpForUsers === "true";
  }

  // Only overwrite secret fields when non-empty
  if (body.africasTalkingApiKey) s.africasTalkingApiKey = String(body.africasTalkingApiKey).trim();
  if (body.twilioAuthToken) s.twilioAuthToken = String(body.twilioAuthToken).trim();
  if (body.smtpPass) s.smtpPass = normalizeSmtpPass(s.smtpHost, body.smtpPass);
  if (body.geminiApiKey) s.geminiApiKey = String(body.geminiApiKey).trim();

  appendAuditLog(store, {
    type: "admin_update_settings",
    actor: req.user.username
  });
  saveStore(store);

  let flushResult = null;
  if (isMailConfigured(s) && listOutboxItems().length > 0) {
    flushResult = await flushOutboxQueue(s);
  }
  res.json({ ok: true, flushResult });
});

app.get("/api/admin/outbox", requireAdmin, (_req, res) => {
  res.json({ ok: true, items: listOutboxItems() });
});

app.post("/api/admin/outbox/flush", requireAdmin, async (req, res) => {
  const result = await flushOutboxQueue(req.store.settings);
  if (result.sentCount > 0) {
    appendAuditLog(req.store, {
      type: "outbox_flushed",
      actor: req.user.username,
      sentCount: result.sentCount
    });
    saveStore(req.store);
  }
  res.status(result.configured ? 200 : 400).json(result);
});

app.get("/api/admin/apps-script-code", requireAdmin, (_req, res) => {
  const gsPath = path.join(__dirname, "extras", "google-apps-script-mail.gs");
  const code = fs.existsSync(gsPath) ? fs.readFileSync(gsPath, "utf8") : "";
  res.json({ ok: true, code });
});

app.post("/api/admin/test-email", requireAdmin, async (req, res) => {
  try {
    const s = req.store.settings;
    const recipients = Array.isArray(s.mailRecipients) && s.mailRecipients.length
      ? s.mailRecipients
      : DEFAULT_RECIPIENTS;
    const hasSmtp = Boolean(s.smtpHost && s.smtpUser && normalizeSmtpPass(s.smtpHost, s.smtpPass));
    if (hasSmtp) {
      const transporter = createSmtpTransporter(s);
      const info = await transporter.sendMail({
        from: s.smtpFrom || s.smtpUser,
        to: recipients.join(", "),
        subject: "[Test] Civil Checksheet Studio Auto-Mail Configuration",
        text: `This is a test email from Civil Checksheet Studio using sender ${s.smtpUser} to confirm automated PDF delivery for UG- Indus IDs.`
      });
      return res.json({ ok: true, message: `Test email sent from ${s.smtpUser} to ${recipients.join(" and ")}.`, messageId: info.messageId });
    }
    if (s.appsScriptWebhookUrl) {
      const resp = await fetch(s.appsScriptWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients,
          indusId: "UG-TEST",
          siteName: "Test Site",
          checklistName: "Auto-Mail Check",
          subject: "[Test] Civil Checksheet Studio Auto-Mail Configuration",
          htmlBody: `<p>Test email from Civil Checksheet Studio via Google Apps Script.</p>`,
          pdfFileName: "UG-TEST_Verification.pdf",
          pdfBase64: Buffer.from("%PDF-1.4\n%Test\n").toString("base64")
        })
      });
      if (!resp.ok) throw new Error(`Apps Script returned ${resp.status}`);
      return res.json({ ok: true, message: `Test email sent via Apps Script to ${recipients.join(" and ")}.` });
    }
    return res.status(400).json({
      ok: false,
      error: `Enter the 16-char Gmail App Password for ${s.smtpUser || "raj.man.anusha@gmail.com"} (or paste a Google Apps Script Webhook URL) and click Save first.`
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: `Test email failed: ${error.message}` });
  }
});

// --- AI Features (Open Access) ---
app.post("/api/ai/readiness", attachOpenContext, async (req, res) => {
  try {
    const { submission, useGemini } = req.body || {};
    if (!submission) return res.status(400).json({ error: "Submission data is required." });
    const localAudit = buildLocalAiAudit(submission);
    const audit = useGemini
      ? await enhanceSummaryWithGemini(submission, localAudit, req.store.settings)
      : localAudit;
    res.json({ ok: true, audit });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message || "AI audit failed." });
  }
});

app.post("/api/ai/inspect-photo", attachOpenContext, async (req, res) => {
  try {
    const { imageDataUrl, checkpointTitle, criteria } = req.body || {};
    const result = await inspectPhotoWithGemini({
      imageDataUrl,
      checkpointTitle,
      criteria,
      settings: req.store.settings
    });
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message || "AI photo inspection failed." });
  }
});

app.post("/api/ai/polish-remark", attachOpenContext, async (req, res) => {
  try {
    const { text, checkpointTitle, criteria } = req.body || {};
    const result = await polishRemarkText({
      text,
      checkpointTitle,
      criteria,
      settings: req.store.settings
    });
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message || "Failed to polish remark." });
  }
});

// --- Final Checksheet Submission + PDF + Auto-Mail (Open Access, UG- enforced) ---
app.post("/api/submissions/final-submit", attachOpenContext, async (req, res) => {
  try {
    const store = req.store;
    const { submission, photoMap = {}, finalRemarks = "" } = req.body || {};
    if (!submission || !submission.templateSnapshot) {
      return res.status(400).json({ error: "Valid checksheet submission payload is required." });
    }

    const receiptId = `SUB-${Date.now().toString(36).toUpperCase()}`;
    const submittedAt = new Date().toISOString();
    const enrichedSubmission = {
      ...submission,
      finalSubmission: {
        receiptId,
        submittedAt,
        submittedById: req.user.id,
        submittedByUsername: req.user.username,
        submittedByName: req.user.fullName,
        submittedByMobile: req.user.mobile,
        finalRemarks: String(finalRemarks || "").trim()
      }
    };

    const localAudit = buildLocalAiAudit(enrichedSubmission);
    if (!localAudit.ugEligible) {
      return res.status(403).json({
        ok: false,
        error: `Final Checksheet Submission is disabled for non-UG Indus IDs ("${localAudit.indusId || "empty"}"). Indus ID must start with UG-.`
      });
    }
    const aiAudit = await enhanceSummaryWithGemini(enrichedSubmission, localAudit, store.settings);
    const pdfFileName = `${safeFilenameBase(enrichedSubmission)}.pdf`;
    const pdfBuffer = await generateChecksheetPdfBuffer(enrichedSubmission, aiAudit, photoMap);

    let mailResult;
    try {
      mailResult = await dispatchSubmissionEmail({
        submission: enrichedSubmission,
        aiAudit,
        pdfBuffer,
        pdfFileName,
        settings: store.settings
      });
    } catch (mailError) {
      mailResult = {
        sent: false,
        status: "mail_error",
        recipients: store.settings.mailRecipients || DEFAULT_RECIPIENTS,
        pdfFileName,
        message: `PDF generated, but auto-mail failed: ${mailError.message}`
      };
    }

    const record = {
      id: enrichedSubmission.id,
      receiptId,
      indusId: aiAudit.indusId,
      siteName: aiAudit.siteName,
      templateId: enrichedSubmission.templateId,
      templateName: enrichedSubmission.templateSnapshot?.name || "Checksheet",
      submittedAt,
      submittedBy: req.user.fullName,
      submittedByUsername: req.user.username,
      readinessScore: aiAudit.readinessScore,
      snagCount: aiAudit.counts?.snags || 0,
      ugEligible: aiAudit.ugEligible,
      pdfFileName,
      mailResult
    };

    const existingIdx = store.submissions.findIndex((item) => item.id === record.id);
    if (existingIdx >= 0) store.submissions[existingIdx] = record;
    else store.submissions.unshift(record);

    // Persist full checksheet + photos into central high-capacity server storage
    saveChecksheetToServer({
      submission: enrichedSubmission,
      photoMap,
      user: req.user,
      aiAudit,
      pdfFileName
    });

    appendAuditLog(store, {
      type: "final_submission",
      actor: req.user.username,
      indusId: aiAudit.indusId || "-",
      ugEligible: aiAudit.ugEligible,
      mailStatus: mailResult.status,
      pdfFileName
    });
    saveStore(store);

    res.json({
      ok: true,
      finalSubmission: enrichedSubmission.finalSubmission,
      aiAudit,
      mailResult,
      pdfFileName,
      pdfDownloadUrl: `/api/submissions/pdf/${encodeURIComponent(pdfFileName)}`,
      pdfBase64: pdfBuffer.toString("base64")
    });
  } catch (error) {
    console.error("Final submit error:", error);
    res.status(500).json({ ok: false, error: error.message || "Final submission failed." });
  }
});

app.get("/api/submissions/history", attachOpenContext, (req, res) => {
  res.json({ ok: true, submissions: req.store.submissions });
});

app.get("/api/submissions/pdf/:fileName", attachOpenContext, (req, res) => {
  ensureStorageDirs();
  const safeName = path.basename(req.params.fileName || "");
  const fullPath = path.join(PDFS_DIR, safeName);
  if (!safeName.endsWith(".pdf") || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: "PDF file not found." });
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  fs.createReadStream(fullPath).pipe(res);
});

// --- Central Server Checksheet Storage (Open Access, All Users) ---
app.put("/api/checksheets/:id", attachOpenContext, (req, res) => {
  try {
    const { submission, photoMap = {} } = req.body || {};
    if (!submission || !submission.id) {
      return res.status(400).json({ error: "Valid checksheet payload is required." });
    }
    if (submission.id !== req.params.id) {
      submission.id = req.params.id;
    }
    const aiAudit = buildLocalAiAudit(submission);
    const saved = saveChecksheetToServer({
      submission,
      photoMap,
      user: req.user,
      aiAudit
    });
    res.json({ ok: true, checksheet: saved });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message || "Failed to save checksheet to server storage." });
  }
});

app.get("/api/checksheets", attachOpenContext, (_req, res) => {
  const checksheets = listChecksheetsFromServer({ role: "admin" });
  res.json({ ok: true, checksheets });
});

app.get("/api/checksheets/:id", attachOpenContext, (req, res) => {
  try {
    const data = getChecksheetFromServer(req.params.id, { role: "admin" });
    if (!data) return res.status(404).json({ error: "Checksheet not found on server." });
    res.json({ ok: true, ...data });
  } catch (error) {
    res.status(error.statusCode || 500).json({ ok: false, error: error.message });
  }
});

app.post("/api/checksheets/:id/pdf", attachOpenContext, async (req, res) => {
  try {
    const data = getChecksheetFromServer(req.params.id, { role: "admin" });
    if (!data) return res.status(404).json({ error: "Checksheet not found on server." });
    const aiAudit = buildLocalAiAudit(data.submission);
    const pdfFileName = `${safeFilenameBase(data.submission)}.pdf`;
    const pdfBuffer = await generateChecksheetPdfBuffer(data.submission, aiAudit, data.photoMap);
    ensureStorageDirs();
    fs.writeFileSync(path.join(PDFS_DIR, pdfFileName), pdfBuffer);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${pdfFileName}"`);
    res.send(pdfBuffer);
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message || "Failed to generate PDF." });
  }
});

app.get("/api/admin/storage-stats", requireAdmin, (_req, res) => {
  res.json({ ok: true, stats: getStorageStats(PORT) });
});

// Serve static frontend files
app.use(express.static(path.join(__dirname), { index: "index.html" }));

app.listen(PORT, HOST, () => {
  loadStore();
  ensureStorageDirs();
  const stats = getStorageStats(PORT);
  console.log(`Civil Checksheet Studio Server running on http://localhost:${PORT}`);
  getLanUrls(PORT).forEach((entry) => {
    console.log(`  LAN (${entry.interface}): ${entry.url}`);
  });
  console.log(`  Central Storage: ${stats.storageRoot} (${stats.diskFreeGB} GB free on drive)`);
});
