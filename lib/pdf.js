const PDFDocument = require("pdfkit");
const { getIndusIdFromSubmission, getSiteNameFromSubmission, isUgIndusId } = require("./ai");

function decodeDataUrlToBuffer(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase();
  if (ext === "webp") return null; // pdfkit supports png/jpeg natively
  try {
    return Buffer.from(match[2], "base64");
  } catch {
    return null;
  }
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function safeFilenameBase(submission) {
  const indusId = getIndusIdFromSubmission(submission) || "UnknownIndusID";
  const siteName = getSiteNameFromSubmission(submission) || "UnknownSite";
  const checklistName = String(submission?.templateSnapshot?.name || "Checksheet")
    .replace(/^Civil Installation \(C-2\) Stage Audit Check Sheet$/i, "Civil installation (C2)")
    .replace(/^Civil Installation \(C-3\) Stage Audit Check Sheet$/i, "Civil installation (C3)");
  return [indusId, siteName, checklistName]
    .map((part) =>
      String(part || "")
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
        .replace(/\s+/g, " ")
        .replace(/^[. ]+|[. ]+$/g, "")
        .slice(0, 80) || "Unknown"
    )
    .join("_");
}

function generateChecksheetPdfBuffer(submission, aiAudit, photoMap = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      bufferPages: true,
      info: {
        Title: safeFilenameBase(submission),
        Author: submission?.finalSubmission?.submittedByName || "Civil Checksheet Studio",
        Subject: submission?.templateSnapshot?.name || "Final Checksheet Report"
      }
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 80;
    const template = submission?.templateSnapshot || {};
    const meta = submission?.meta || {};
    const itemResponses = submission?.itemResponses || {};
    const photoEvidence = submission?.photoEvidence || {};
    const indusId = getIndusIdFromSubmission(submission);
    const siteName = getSiteNameFromSubmission(submission);
    const ugEligible = isUgIndusId(indusId);

    const ensureSpace = (heightNeeded = 80) => {
      if (doc.y + heightNeeded > doc.page.height - 50) {
        doc.addPage();
      }
    };

    const drawSectionHeader = (title) => {
      ensureSpace(44);
      doc.moveDown(0.5);
      const y = doc.y;
      doc.rect(40, y, pageWidth, 22).fill("#0f766e");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(10.5).text(title, 48, y + 6, {
        width: pageWidth - 16
      });
      doc.fillColor("#17202a");
      doc.y = y + 28;
    };

    // Cover / Title Header
    doc.rect(40, 40, pageWidth, 64).fill("#17324d");
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(15).text(template.name || "Final Checksheet Report", 52, 50, {
      width: pageWidth - 24
    });
    doc.font("Helvetica").fontSize(9.5).fillColor("#cbd5e1").text(
      `Indus ID: ${indusId || "-"}  |  Site: ${siteName || "-"}  |  Receipt: ${submission?.finalSubmission?.receiptId || "-"}`,
      52,
      80,
      { width: pageWidth - 24 }
    );
    doc.fillColor("#17202a");
    doc.y = 116;

    // AI Readiness & Submission Summary Box
    if (aiAudit) {
      const boxY = doc.y;
      const boxHeight = 84;
      doc.roundedRect(40, boxY, pageWidth, boxHeight, 6).fillAndStroke("#f0fdfa", "#99f6e4");
      doc.fillColor("#0f766e").font("Helvetica-Bold").fontSize(10).text(
        `AI Readiness Score: ${aiAudit.readinessScore}%  |  Risk: ${aiAudit.riskLevel}  |  Auto-Mail Policy: ${
          ugEligible ? "UG- Eligible (Shared)" : "Non-UG (Local Only)"
        }`,
        50,
        boxY + 10,
        { width: pageWidth - 20 }
      );
      doc.fillColor("#17202a").font("Helvetica").fontSize(8.8).text(aiAudit.executiveSummary || "", 50, boxY + 26, {
        width: pageWidth - 20,
        height: 50
      });
      doc.y = boxY + boxHeight + 10;
    }

    // Site & Audit Details
    drawSectionHeader("Site & Audit Details");
    const fields = template.siteFields || [];
    for (const field of fields) {
      if (field.type === "personnel") {
        const people = Array.isArray(meta[field.id]) ? meta[field.id] : [];
        const filled = people.filter((p) => [p.name, p.trained, p.trainingName, p.certificateNumber].some((v) => String(v || "").trim()));
        ensureSpace(26);
        doc.font("Helvetica-Bold").fontSize(9).text(`${field.label}:`, 42, doc.y);
        if (!filled.length) {
          doc.font("Helvetica").fontSize(9).text("  -");
        } else {
          for (const p of filled) {
            ensureSpace(18);
            doc.font("Helvetica").fontSize(8.5).text(
              `  • ${p.name || "-"} | Trained: ${p.trained || "-"} | ${p.trainingName || "-"} | Cert: ${p.certificateNumber || "-"}`,
              48,
              doc.y,
              { width: pageWidth - 16 }
            );
          }
        }
        continue;
      }
      ensureSpace(18);
      const val = meta[field.id] || "-";
      const rowY = doc.y;
      doc.font("Helvetica-Bold").fontSize(8.8).text(`${field.label}:`, 42, rowY, { width: 170 });
      doc.font("Helvetica").fontSize(8.8).text(String(val), 215, rowY, { width: pageWidth - 175 });
      doc.y = Math.max(doc.y, rowY + 14);
    }

    // AI Snag / CAPA Table
    if (aiAudit?.snags?.length) {
      drawSectionHeader(`AI Snag & Corrective Action Plan (${aiAudit.snags.length})`);
      for (const snag of aiAudit.snags) {
        ensureSpace(46);
        const sy = doc.y;
        doc.font("Helvetica-Bold").fontSize(8.8).fillColor("#b91c1c").text(
          `[${snag.severity}] ${snag.id} — ${snag.checkpoint} (${snag.status})`,
          42,
          sy,
          { width: pageWidth - 8 }
        );
        doc.fillColor("#17202a").font("Helvetica").fontSize(8.3).text(`Observation: ${snag.remarks}`, 48, doc.y, {
          width: pageWidth - 16
        });
        doc.fillColor("#334155").font("Helvetica-Oblique").fontSize(8.3).text(`Recommended Action: ${snag.recommendedAction}`, 48, doc.y, {
          width: pageWidth - 16
        });
        doc.fillColor("#17202a");
        doc.moveDown(0.35);
      }
    }

    // Checklist Sections
    for (const section of template.sections || []) {
      drawSectionHeader(section.title || "Section");
      if (section.description) {
        doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(section.description, 42, doc.y, { width: pageWidth - 8 });
        doc.fillColor("#17202a");
        doc.moveDown(0.3);
      }
      if (section.informational) {
        for (const line of section.prefixLines || []) {
          ensureSpace(16);
          doc.font("Helvetica").fontSize(8.5).text(line, 44, doc.y, { width: pageWidth - 8 });
        }
        continue;
      }

      for (const item of section.items || []) {
        const resp = itemResponses[item.id] || {};
        ensureSpace(48);
        const serial = template.hoto ? (item.displayNumber || item.id) : item.id;
        const statusText = item.commentOnly || item.hideStatus ? "-" : (resp.status || "Pending");
        const headerY = doc.y;

        doc.font("Helvetica-Bold").fontSize(8.8).text(`${serial}. ${item.item || ""}`, 42, headerY, {
          width: pageWidth - 90
        });
        const statusColor = ["OK", "Pass", "Yes"].includes(statusText)
          ? "#15803d"
          : ["Not OK", "Defect", "Fail", "No"].includes(statusText)
            ? "#b91c1c"
            : "#64748b";
        doc.fillColor(statusColor).font("Helvetica-Bold").fontSize(8.8).text(statusText, 40 + pageWidth - 82, headerY, {
          width: 80,
          align: "right"
        });
        doc.fillColor("#17202a");

        if (item.criteria) {
          doc.font("Helvetica").fontSize(8).fillColor("#475569").text(item.criteria, 48, doc.y, { width: pageWidth - 16 });
          doc.fillColor("#17202a");
        }
        if (item.readingCount) {
          const readings = Array.isArray(resp.readings) ? resp.readings : [];
          const nums = readings.map(Number).filter(Number.isFinite);
          const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : "-";
          doc.font("Helvetica").fontSize(8.2).text(
            `Readings: ${readings.map((v, i) => `R${i + 1}:${v || "-"}`).join(", ")} | Average: ${avg} | Curve: ${resp.curveValue || "-"}`,
            48,
            doc.y,
            { width: pageWidth - 16 }
          );
        }
        if (resp.value) {
          doc.font("Helvetica").fontSize(8.3).text(`Recorded Value: ${resp.value}`, 48, doc.y, { width: pageWidth - 16 });
        }
        const combinedRemarks = [resp.description ? `Description: ${resp.description}` : "", resp.remarks || ""]
          .filter(Boolean)
          .join(" | ");
        if (combinedRemarks) {
          doc.font("Helvetica").fontSize(8.3).text(`Remarks: ${combinedRemarks}`, 48, doc.y, { width: pageWidth - 16 });
        }
        doc.moveTo(42, doc.y + 3).lineTo(40 + pageWidth, doc.y + 3).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
        doc.y += 7;
      }
    }

    // Photographic Documentation
    const photoGroups = [];
    if (template.hoto) {
      for (const section of template.sections || []) {
        for (const item of section.items || []) {
          const photos = itemResponses[item.id]?.photos || [];
          if (photos.length) {
            photoGroups.push({
              title: `${item.displayNumber || item.id}. ${item.item}`,
              requirement: item.criteria || "",
              description: "",
              photos
            });
          }
        }
      }
    }
    for (const req of template.photoRequirements || []) {
      const ev = photoEvidence[req.id] || { photos: [] };
      photoGroups.push({
        title: req.title,
        requirement: req.requirement || "",
        description: ev.description || "",
        photos: ev.photos || []
      });
    }

    if (photoGroups.length) {
      drawSectionHeader("Photographic Documentation");
      for (const group of photoGroups) {
        ensureSpace(60);
        doc.font("Helvetica-Bold").fontSize(9).text(group.title, 42, doc.y, { width: pageWidth - 8 });
        if (group.requirement) {
          doc.font("Helvetica").fontSize(8).fillColor("#475569").text(group.requirement, 42, doc.y, { width: pageWidth - 8 });
          doc.fillColor("#17202a");
        }
        if (group.description) {
          doc.font("Helvetica").fontSize(8.2).text(`Description: ${group.description}`, 42, doc.y, { width: pageWidth - 8 });
        }
        if (!group.photos.length) {
          doc.font("Helvetica-Oblique").fontSize(8).fillColor("#64748b").text("No photos attached.", 48, doc.y);
          doc.fillColor("#17202a");
          doc.moveDown(0.3);
          continue;
        }

        const colWidth = (pageWidth - 14) / 2;
        const imgHeight = 140;
        let col = 0;
        let rowY = doc.y + 4;
        for (const photo of group.photos) {
          if (col === 0) {
            if (rowY + imgHeight + 24 > doc.page.height - 50) {
              doc.addPage();
              rowY = 50;
            }
          }
          const key = photo.storageKey || photo.id;
          const rawSrc = photo.src || photoMap[key] || "";
          const buf = decodeDataUrlToBuffer(rawSrc);
          const x = 42 + col * (colWidth + 14);
          if (buf) {
            try {
              doc.image(buf, x, rowY, { fit: [colWidth, imgHeight], align: "center", valign: "center" });
            } catch {
              doc.rect(x, rowY, colWidth, imgHeight).stroke("#cbd5e1");
              doc.fontSize(8).text("Image preview unavailable", x + 8, rowY + 60);
            }
          } else {
            doc.rect(x, rowY, colWidth, imgHeight).stroke("#cbd5e1");
            doc.fontSize(8).text("Photo stored offline", x + 8, rowY + 60);
          }
          const lat = photo.location?.latitude;
          const lng = photo.location?.longitude;
          const caption = [
            photo.capturedAt ? formatDateTime(photo.capturedAt) : "",
            Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? `Lat ${Number(lat).toFixed(5)}, Long ${Number(lng).toFixed(5)}` : ""
          ].filter(Boolean).join(" · ");
          if (caption) {
            doc.font("Helvetica").fontSize(7.5).fillColor("#475569").text(caption, x, rowY + imgHeight + 3, {
              width: colWidth
            });
            doc.fillColor("#17202a");
          }
          col += 1;
          if (col === 2) {
            col = 0;
            rowY += imgHeight + 22;
          }
        }
        doc.y = col === 1 ? rowY + imgHeight + 24 : rowY + 6;
      }
    }

    // Final Submission Sign-Off
    if (submission?.finalSubmission) {
      drawSectionHeader("Final Checksheet Sign-Off");
      const f = submission.finalSubmission;
      ensureSpace(64);
      doc.font("Helvetica").fontSize(9).text(`Submitted By: ${f.submittedByName || "-"} (${f.submittedByMobile || "-"})`, 42, doc.y);
      doc.text(`Submitted At: ${formatDateTime(f.submittedAt)}`, 42, doc.y);
      doc.text(`Final Remarks: ${f.finalRemarks || "-"}`, 42, doc.y, { width: pageWidth - 8 });
    }

    doc.end();
  });
}

module.exports = {
  safeFilenameBase,
  generateChecksheetPdfBuffer
};
