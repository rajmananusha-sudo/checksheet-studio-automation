const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const { DEFAULT_RECIPIENTS } = require("./store");
const { OUTBOX_DIR, PDFS_DIR, ensureStorageDirs } = require("./storage");
const { getIndusIdFromSubmission, getSiteNameFromSubmission, isUgIndusId } = require("./ai");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmailHtml(submission, aiAudit, pdfFileName) {
  const indusId = getIndusIdFromSubmission(submission);
  const siteName = getSiteNameFromSubmission(submission) || "-";
  const templateName = submission?.templateSnapshot?.name || "Checksheet";
  const finalSub = submission?.finalSubmission || {};
  const counts = aiAudit?.counts || {};
  const snags = aiAudit?.snags || [];

  const snagRows = snags.length
    ? snags
        .slice(0, 15)
        .map(
          (snag) => `
            <tr>
              <td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(snag.id)}</td>
              <td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(snag.checkpoint)}</td>
              <td style="padding:6px 8px;border:1px solid #dbe1e8;color:#b91c1c;font-weight:700;">${escapeHtml(snag.status)} (${escapeHtml(snag.severity)})</td>
              <td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(snag.recommendedAction)}</td>
            </tr>
          `
        )
        .join("")
    : `<tr><td colspan="4" style="padding:8px;border:1px solid #dbe1e8;color:#15803d;">No open snags / non-conformities reported.</td></tr>`;

  return `
    <div style="font-family:Arial,sans-serif;color:#17202a;max-width:740px;margin:0 auto;border:1px solid #dbe1e8;border-radius:8px;overflow:hidden;">
      <div style="background:#17324d;color:#ffffff;padding:18px 22px;">
        <h2 style="margin:0;font-size:18px;">Final Checksheet Submitted — ${escapeHtml(indusId)}</h2>
        <p style="margin:6px 0 0;color:#cbd5e1;font-size:13px;">${escapeHtml(templateName)} · ${escapeHtml(siteName)}</p>
      </div>
      <div style="padding:18px 22px;">
        <p style="margin:0 0 12px;">A final checksheet report has been submitted for a <strong>UG-</strong> Indus ID site. The complete PDF report (<strong>${escapeHtml(pdfFileName)}</strong>) is attached.</p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:13px;">
          <tr><td style="padding:6px 8px;border:1px solid #dbe1e8;background:#f8fafc;width:180px;"><strong>Indus ID</strong></td><td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(indusId)}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #dbe1e8;background:#f8fafc;"><strong>Site Name</strong></td><td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(siteName)}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #dbe1e8;background:#f8fafc;"><strong>Submitted By</strong></td><td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(finalSub.submittedByName || "-")} (${escapeHtml(finalSub.submittedByMobile || "-")})</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #dbe1e8;background:#f8fafc;"><strong>Submitted At</strong></td><td style="padding:6px 8px;border:1px solid #dbe1e8;">${escapeHtml(finalSub.submittedAt || "-")}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #dbe1e8;background:#f8fafc;"><strong>AI Readiness Score</strong></td><td style="padding:6px 8px;border:1px solid #dbe1e8;"><strong>${escapeHtml(aiAudit?.readinessScore ?? "-")}%</strong> (${escapeHtml(aiAudit?.riskLevel || "-")} Risk)</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #dbe1e8;background:#f8fafc;"><strong>Checkpoint Counts</strong></td><td style="padding:6px 8px;border:1px solid #dbe1e8;">OK/Pass: ${counts.ok ?? 0} | Snags: ${counts.snags ?? 0} | Pending: ${counts.pending ?? 0} | Photos: ${counts.photos ?? 0}</td></tr>
        </table>
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:6px;padding:12px;margin-bottom:14px;font-size:13px;">
          <strong style="color:#0f766e;">AI Executive Summary</strong>
          <p style="margin:6px 0 0;">${escapeHtml(aiAudit?.executiveSummary || "")}</p>
        </div>
        <h3 style="margin:12px 0 8px;font-size:14px;">Snag &amp; Corrective Action Highlights</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#f8fafc;">
              <th style="padding:6px 8px;border:1px solid #dbe1e8;text-align:left;">ID</th>
              <th style="padding:6px 8px;border:1px solid #dbe1e8;text-align:left;">Checkpoint</th>
              <th style="padding:6px 8px;border:1px solid #dbe1e8;text-align:left;">Status</th>
              <th style="padding:6px 8px;border:1px solid #dbe1e8;text-align:left;">Recommended Action</th>
            </tr>
          </thead>
          <tbody>${snagRows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function normalizeSmtpPass(host, pass) {
  const raw = String(pass || "").trim();
  if (!raw) return "";
  // Gmail App Passwords are often pasted with spaces (e.g. "abcd efgh ijkl mnop")
  if (String(host || "").toLowerCase().includes("gmail")) {
    return raw.replace(/\s+/g, "");
  }
  return raw;
}

function createSmtpTransporter(settings) {
  const pass = normalizeSmtpPass(settings.smtpHost, settings.smtpPass);
  return nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort || 587),
    secure: Boolean(settings.smtpSecure),
    auth: {
      user: settings.smtpUser,
      pass
    }
  });
}

function isMailConfigured(settings) {
  const hasSmtp = Boolean(settings?.smtpHost && settings?.smtpUser && normalizeSmtpPass(settings.smtpHost, settings.smtpPass));
  const hasWebhook = Boolean(settings?.appsScriptWebhookUrl);
  return hasSmtp || hasWebhook;
}

async function sendPreparedEmail({ recipients, indusId, siteName, checklistName, subject, html, pdfBuffer, pdfFileName, settings }) {
  const hasSmtp = Boolean(settings?.smtpHost && settings?.smtpUser && normalizeSmtpPass(settings.smtpHost, settings.smtpPass));
  if (hasSmtp) {
    const transporter = createSmtpTransporter(settings);
    const info = await transporter.sendMail({
      from: settings.smtpFrom || settings.smtpUser,
      to: recipients.join(", "),
      subject,
      html,
      attachments: [
        {
          filename: pdfFileName,
          content: pdfBuffer,
          contentType: "application/pdf"
        }
      ]
    });
    return {
      sent: true,
      status: "sent_smtp",
      recipients,
      pdfFileName,
      messageId: info.messageId,
      message: `PDF report automatically emailed to ${recipients.join(" and ")}.`
    };
  }

  if (settings?.appsScriptWebhookUrl) {
    const response = await fetch(settings.appsScriptWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipients,
        indusId,
        siteName,
        checklistName,
        subject,
        htmlBody: html,
        pdfFileName,
        pdfBase64: pdfBuffer.toString("base64")
      })
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Apps Script mail webhook failed (${response.status}): ${text}`);
    }
    return {
      sent: true,
      status: "sent_webhook",
      recipients,
      pdfFileName,
      message: `PDF report emailed via Apps Script to ${recipients.join(" and ")}.`
    };
  }

  return null;
}

function isInitialPtwOrBoqSubmission(submission, pdfFileName) {
  const tplId = String(submission?.templateId || "").trim();
  if (/^tpl-(?:ptw-|.*boq)/i.test(tplId)) return true;
  const name = `${submission?.templateSnapshot?.name || ""} ${pdfFileName || ""}`;
  return /(?:work\s*permit|\bptw\b|\bboq\b)/i.test(name);
}

async function dispatchSubmissionEmail({ submission, aiAudit, pdfBuffer, pdfFileName, settings }) {
  ensureStorageDirs();
  const archivedPdfPath = path.join(PDFS_DIR, pdfFileName);
  fs.writeFileSync(archivedPdfPath, pdfBuffer);

  const indusId = getIndusIdFromSubmission(submission);
  if (!isUgIndusId(indusId)) {
    return {
      sent: false,
      status: "skipped_non_ug",
      recipients: [],
      pdfFileName,
      message: `Auto-mail skipped: Indus ID "${indusId || "(empty)"}" does not start with UG-. PDF saved locally.`
    };
  }

  if (isInitialPtwOrBoqSubmission(submission, pdfFileName)) {
    return {
      sent: false,
      status: "skipped_initial_ptw_boq",
      recipients: [],
      pdfFileName,
      message: "Initial PTW/BOQ email skipped: only Final Approved PTW & BOQ emails are sent."
    };
  }

  const recipients = Array.isArray(settings?.mailRecipients) && settings.mailRecipients.length
    ? settings.mailRecipients
    : DEFAULT_RECIPIENTS;
  const siteName = getSiteNameFromSubmission(submission) || "UnknownSite";
  const checklistName = submission?.templateSnapshot?.name || "Checksheet";
  const subject = `[Final Checksheet] ${indusId} - ${siteName} - ${checklistName}`;
  const html = buildEmailHtml(submission, aiAudit, pdfFileName);

  const sentResult = await sendPreparedEmail({
    recipients,
    indusId,
    siteName,
    checklistName,
    subject,
    html,
    pdfBuffer,
    pdfFileName,
    settings
  });
  if (sentResult) return sentResult;

  // Outbox queue when SMTP/Webhook isn't configured yet
  const outboxMetaPath = path.join(OUTBOX_DIR, `${Date.now()}_${pdfFileName}.json`);
  fs.writeFileSync(
    outboxMetaPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        indusId,
        siteName,
        checklistName,
        recipients,
        subject,
        html,
        pdfFileName,
        archivedPdfPath
      },
      null,
      2
    ),
    "utf8"
  );

  return {
    sent: false,
    status: "queued_outbox",
    recipients,
    pdfFileName,
    message: `UG- site verified & PDF saved, but live mail sender is not configured yet. Enter your Gmail App Password for ${settings?.smtpUser || "raj.man.anusha@gmail.com"} (or Apps Script URL) in Admin & Users to send this queued email automatically.`
  };
}

function listOutboxItems() {
  ensureStorageDirs();
  const files = fs.readdirSync(OUTBOX_DIR).filter((f) => f.endsWith(".json")).sort();
  return files.map((file) => {
    try {
      const item = JSON.parse(fs.readFileSync(path.join(OUTBOX_DIR, file), "utf8"));
      return {
        fileName: file,
        createdAt: item.createdAt,
        indusId: item.indusId,
        recipients: item.recipients,
        subject: item.subject,
        pdfFileName: item.pdfFileName,
        pdfExists: Boolean(item.archivedPdfPath && fs.existsSync(item.archivedPdfPath))
      };
    } catch {
      return { fileName: file, corrupted: true };
    }
  });
}

async function flushOutboxQueue(settings) {
  ensureStorageDirs();
  if (!isMailConfigured(settings)) {
    return {
      ok: false,
      configured: false,
      sentCount: 0,
      failedCount: 0,
      remainingCount: listOutboxItems().length,
      error: "Configure Gmail App Password (for raj.man.anusha@gmail.com) or Google Apps Script URL first."
    };
  }

  const files = fs.readdirSync(OUTBOX_DIR).filter((f) => f.endsWith(".json")).sort();
  let sentCount = 0;
  let failedCount = 0;
  const errors = [];

  for (const file of files) {
    const fullPath = path.join(OUTBOX_DIR, file);
    try {
      const item = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (!isUgIndusId(item.indusId)) {
        fs.unlinkSync(fullPath);
        continue;
      }
      const pdfPath = item.archivedPdfPath && fs.existsSync(item.archivedPdfPath)
        ? item.archivedPdfPath
        : path.join(PDFS_DIR, item.pdfFileName || "");
      if (!fs.existsSync(pdfPath)) {
        throw new Error(`PDF missing for ${item.pdfFileName}`);
      }
      const pdfBuffer = fs.readFileSync(pdfPath);
      const html = item.html || `<p>Attached is the Final Checksheet PDF report (<strong>${escapeHtml(item.pdfFileName)}</strong>) for Indus ID <strong>${escapeHtml(item.indusId)}</strong>.</p>`;
      await sendPreparedEmail({
        recipients: item.recipients || DEFAULT_RECIPIENTS,
        indusId: item.indusId,
        siteName: item.siteName || "-",
        checklistName: item.checklistName || "Checksheet",
        subject: item.subject,
        html,
        pdfBuffer,
        pdfFileName: item.pdfFileName,
        settings
      });
      fs.unlinkSync(fullPath);
      sentCount += 1;
    } catch (err) {
      failedCount += 1;
      errors.push(`${file}: ${err.message}`);
    }
  }

  return {
    ok: failedCount === 0,
    configured: true,
    sentCount,
    failedCount,
    remainingCount: listOutboxItems().length,
    errors
  };
}

module.exports = {
  normalizeSmtpPass,
  createSmtpTransporter,
  isMailConfigured,
  dispatchSubmissionEmail,
  listOutboxItems,
  flushOutboxQueue
};
