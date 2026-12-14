const { GoogleGenAI } = require("@google/genai");

function getIndusIdFromSubmission(submission) {
  const meta = submission?.meta || {};
  const candidates = ["indus_id", "indus-id", "indus_site_id", "indus-site-id"];
  for (const key of candidates) {
    if (meta[key] && String(meta[key]).trim()) return String(meta[key]).trim();
  }
  const fields = submission?.templateSnapshot?.siteFields || [];
  for (const field of fields) {
    const identity = `${field.id || ""} ${field.label || ""}`.toLowerCase();
    if (/indus\s*(site)?\s*id/.test(identity) && meta[field.id]) {
      return String(meta[field.id]).trim();
    }
  }
  return "";
}

function getSiteNameFromSubmission(submission) {
  const meta = submission?.meta || {};
  const candidates = ["site_name", "work_location", "site_name_address", "location_of_work"];
  for (const key of candidates) {
    if (meta[key] && String(meta[key]).trim()) return String(meta[key]).trim();
  }
  return "";
}

function isUgIndusId(indusId) {
  return String(indusId || "").trim().toUpperCase().startsWith("UG-");
}

function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function classifySnagSeverity(item, status) {
  const text = `${item.item || ""} ${item.criteria || ""}`.toLowerCase();
  if (status === "Fail" || item.mandatory || /safety|earthing|ground|fire|ppe|ptw|structural|concrete|rebar|foundation|anchor|tower|electrical/.test(text)) {
    return "High";
  }
  return "Medium";
}

function suggestCorrectiveAction(item, status, remarks) {
  const text = `${item.item || ""} ${item.criteria || ""}`.toLowerCase();
  if (/earthing|ground|ohm|resistance/.test(text)) {
    return "Re-verify earth pit connections, GI/AL strip continuity, and re-measure earth resistance to meet threshold.";
  }
  if (/concrete|grade|slump|cube|curing|rebound/.test(text)) {
    return "Verify mix ratio/curing schedule, conduct non-destructive rebound test or cube verification, and attach updated evidence.";
  }
  if (/ppe|safety|harness|helmet|barricad|ptw|permit/.test(text)) {
    return "Halt unsafe activity immediately, enforce full PPE & valid signed PTW, and upload compliant site safety photo.";
  }
  if (/bolt|torque|plumb|vertical|tower|anchor|weld/.test(text)) {
    return "Re-torque/re-align structural fasteners per tower design spec and document final inspection photo.";
  }
  if (/photo|image|picture/.test(text)) {
    return "Capture a clear, geo-tagged photograph meeting the checkpoint acceptance criteria.";
  }
  if (remarks && remarks.trim()) {
    return `Rectify reported issue ("${remarks.trim()}") and re-inspect before closure.`;
  }
  return `Address non-conformity (${status}) against acceptance criteria and attach photographic closure proof.`;
}

function buildLocalAiAudit(submission) {
  const template = submission?.templateSnapshot || {};
  const meta = submission?.meta || {};
  const itemResponses = submission?.itemResponses || {};
  const photoEvidence = submission?.photoEvidence || {};
  const sections = template.sections || [];
  const siteFields = template.siteFields || [];
  const photoRequirements = template.photoRequirements || [];

  const indusId = getIndusIdFromSubmission(submission);
  const siteName = getSiteNameFromSubmission(submission);
  const ugEligible = isUgIndusId(indusId);

  const missingRequiredFields = siteFields
    .filter((field) => field.required && !String(meta[field.id] || "").trim())
    .map((field) => field.label);

  const allItems = sections.flatMap((section) =>
    (section.items || []).map((item) => ({ ...item, sectionTitle: section.title }))
  );
  const statusItems = allItems.filter((item) => !item.commentOnly && !item.hideStatus && !item.excludeFromStats);

  let okCount = 0;
  let snagCount = 0;
  let naCount = 0;
  let pendingCount = 0;
  let snagsWithoutRemarks = 0;
  const snags = [];

  for (const item of statusItems) {
    const resp = itemResponses[item.id] || { status: "Pending", remarks: "", photos: [] };
    if (item.readingCount) {
      const vals = Array.isArray(resp.readings) ? resp.readings : [];
      const filled = vals.length === Number(item.readingCount) && vals.every((v) => v !== "" && v != null && Number.isFinite(Number(v)));
      if (filled) okCount += 1;
      else pendingCount += 1;
      continue;
    }

    const status = resp.status || "Pending";
    if (["OK", "Pass", "Yes"].includes(status)) {
      okCount += 1;
    } else if (["Not OK", "Defect", "Fail", "No"].includes(status)) {
      snagCount += 1;
      const remarks = String(resp.remarks || "").trim();
      if (!remarks) snagsWithoutRemarks += 1;
      snags.push({
        id: template.hoto ? (item.displayNumber || item.id) : item.id,
        section: item.sectionTitle,
        checkpoint: item.item,
        status,
        severity: classifySnagSeverity(item, status),
        remarks: remarks || "No remarks entered",
        recommendedAction: suggestCorrectiveAction(item, status, remarks)
      });
    } else if (status === "N/A") {
      naCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  let totalPhotos = 0;
  let missingPhotoPoints = 0;
  let missingGeoTags = 0;
  const geoPoints = [];

  for (const item of allItems) {
    const photos = itemResponses[item.id]?.photos || [];
    totalPhotos += photos.length;
    if (item.photoRequired && !photos.length) missingPhotoPoints += 1;
    for (const p of photos) {
      if (!p?.location || !Number.isFinite(Number(p.location.latitude)) || !Number.isFinite(Number(p.location.longitude))) {
        missingGeoTags += 1;
      } else {
        geoPoints.push({ lat: Number(p.location.latitude), lng: Number(p.location.longitude) });
      }
    }
  }

  for (const req of photoRequirements) {
    const photos = photoEvidence[req.id]?.photos || [];
    totalPhotos += photos.length;
    if (!photos.length) missingPhotoPoints += 1;
    for (const p of photos) {
      if (!p?.location || !Number.isFinite(Number(p.location.latitude)) || !Number.isFinite(Number(p.location.longitude))) {
        missingGeoTags += 1;
      } else {
        geoPoints.push({ lat: Number(p.location.latitude), lng: Number(p.location.longitude) });
      }
    }
  }

  let maxGeoSpreadKm = 0;
  if (geoPoints.length > 1) {
    const base = geoPoints[0];
    for (let i = 1; i < geoPoints.length; i += 1) {
      const dist = haversineDistanceKm(base.lat, base.lng, geoPoints[i].lat, geoPoints[i].lng);
      if (dist > maxGeoSpreadKm) maxGeoSpreadKm = dist;
    }
  }

  const totalCheckpoints = statusItems.length || 1;
  const completedCount = okCount + snagCount + naCount;
  const completionRatio = completedCount / totalCheckpoints;
  const photoDenom = photoRequirements.length || 0;
  const photoRatio = photoDenom > 0 ? Math.max(0, (photoDenom - missingPhotoPoints) / photoDenom) : 1;
  const metaPenalty = Math.min(20, missingRequiredFields.length * 5);
  const remarkPenalty = Math.min(10, snagsWithoutRemarks * 3);
  const snagPenalty = Math.min(20, snagCount * 4);

  const rawScore = Math.round(completionRatio * 65 + photoRatio * 35 - metaPenalty - remarkPenalty - snagPenalty * 0.4);
  const readinessScore = Math.max(0, Math.min(100, rawScore));

  const riskLevel = snagCount >= 3 || missingRequiredFields.length > 0 || pendingCount > Math.ceil(totalCheckpoints * 0.25)
    ? "High"
    : snagCount > 0 || missingPhotoPoints > 0 || pendingCount > 0
      ? "Medium"
      : "Low";

  const warnings = [];
  if (!indusId) {
    warnings.push("Indus ID is missing. Enter an Indus ID starting with UG- to enable auto-mail.");
  } else if (!ugEligible) {
    warnings.push(`Indus ID "${indusId}" does not start with UG-. Final PDF will be saved locally without auto-email.`);
  }
  if (missingRequiredFields.length) {
    warnings.push(`Missing required site fields: ${missingRequiredFields.join(", ")}.`);
  }
  if (pendingCount > 0) {
    warnings.push(`${pendingCount} checkpoint(s) are still Pending.`);
  }
  if (snagsWithoutRemarks > 0) {
    warnings.push(`${snagsWithoutRemarks} snag/defect item(s) have no remarks explaining the observation.`);
  }
  if (missingPhotoPoints > 0) {
    warnings.push(`${missingPhotoPoints} photographic documentation point(s) have no attached photos.`);
  }
  if (missingGeoTags > 0) {
    warnings.push(`${missingGeoTags} photo(s) are missing GPS coordinates.`);
  }
  if (maxGeoSpreadKm > 2) {
    warnings.push(`AI GPS Check: Photos span ${maxGeoSpreadKm.toFixed(1)} km apart (> 2 km). Verify all photos were captured at the same site.`);
  }

  const executiveSummary = [
    `${template.name || "Checksheet"} for ${siteName || "Unnamed Site"} (${indusId || "No Indus ID"}) achieved a ${readinessScore}% readiness score (${riskLevel} risk).`,
    `Out of ${statusItems.length} checkpoints: ${okCount} compliant, ${snagCount} snag/non-OK, ${naCount} N/A, ${pendingCount} pending, with ${totalPhotos} geo-tagged photo(s) attached.`,
    ugEligible
      ? "Site qualifies under UG- policy for automatic PDF dispatch to rajendra.singh1@industowers.com and qesh.uganda@industowers.com."
      : "Site does not start with UG-; auto-mail will not be triggered on submission."
  ].join(" ");

  return {
    indusId,
    siteName,
    ugEligible,
    readinessScore,
    riskLevel,
    counts: {
      total: statusItems.length,
      ok: okCount,
      snags: snagCount,
      na: naCount,
      pending: pendingCount,
      photos: totalPhotos,
      missingPhotoPoints
    },
    missingRequiredFields,
    warnings,
    snags,
    executiveSummary,
    source: "built-in-ai"
  };
}

async function enhanceSummaryWithGemini(submission, localAudit, settings) {
  const apiKey = settings?.geminiApiKey;
  if (!apiKey) return localAudit;
  const model = settings.geminiModel || "gemini-4-hydrogen";
  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "You are a senior telecom infrastructure QA/QESH auditor reviewing a site checksheet.",
      "Provide a concise 3-sentence executive audit summary covering overall quality status, critical snags (if any), and readiness for handover/sign-off.",
      `Checklist: ${submission?.templateSnapshot?.name || "Checksheet"}`,
      `Indus ID: ${localAudit.indusId || "N/A"}, Site: ${localAudit.siteName || "N/A"}`,
      `Counts: ${JSON.stringify(localAudit.counts)}`,
      `Snags: ${JSON.stringify(localAudit.snags.slice(0, 10))}`,
      `Warnings: ${JSON.stringify(localAudit.warnings)}`
    ].join("\n");

    const interaction = await ai.interactions.create({
      model,
      input: prompt
    });
    const text = interaction.output_text?.trim();
    if (text) {
      return {
        ...localAudit,
        executiveSummary: text,
        source: `gemini:${model}`
      };
    }
  } catch (error) {
    console.warn("Gemini summary enhancement failed, using built-in AI:", error.message);
  }
  return localAudit;
}

async function inspectPhotoWithGemini({ imageDataUrl, checkpointTitle, criteria, settings }) {
  const apiKey = settings?.geminiApiKey;
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      error: "Gemini API key is not configured. Admin can add a GEMINI_API_KEY in the Admin Panel -> Integration Settings."
    };
  }
  const match = String(imageDataUrl || "").match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) {
    return { ok: false, configured: true, error: "Invalid image payload." };
  }
  const mimeType = match[1];
  const base64Data = match[2];
  const model = settings.geminiModel || "gemini-4-hydrogen";

  const ai = new GoogleGenAI({ apiKey });
  const prompt = [
    "You are a telecom tower / civil & QESH site inspection AI assistant.",
    `Checkpoint/Photo Point: ${checkpointTitle || "Site Evidence Photo"}`,
    criteria ? `Acceptance Criteria: ${criteria}` : "",
    "Analyze this site photo and respond strictly in JSON with keys:",
    '{"verdict": "OK" | "Not OK" | "Needs Review", "confidence": "High" | "Medium" | "Low", "observations": "2 concise bullet points or sentences", "suggestedRemark": "1 crisp QA engineering remark suitable for the audit sheet"}'
  ].filter(Boolean).join("\n");

  const interaction = await ai.interactions.create({
    model,
    input: [
      { type: "text", text: prompt },
      { type: "image", data: base64Data, mime_type: mimeType }
    ]
  });

  const rawText = (interaction.output_text || "").trim();
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return { ok: true, configured: true, model, ...parsed };
    } catch {
      // fall through to plain text wrapper
    }
  }
  return {
    ok: true,
    configured: true,
    model,
    verdict: "Needs Review",
    confidence: "Medium",
    observations: rawText || "Inspection completed.",
    suggestedRemark: rawText || "Verified against uploaded site evidence."
  };
}

async function polishRemarkText({ text, checkpointTitle, criteria, settings }) {
  const raw = String(text || "").trim();
  if (!raw) return { ok: false, error: "Enter a note or voice transcript first." };

  const apiKey = settings?.geminiApiKey;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const model = settings.geminiModel || "gemini-4-hydrogen";
      const interaction = await ai.interactions.create({
        model,
        input: [
          "Rewrite this field engineer note into 1 concise, professional QA audit remark (no markdown, max 35 words).",
          `Checkpoint: ${checkpointTitle || "General"}`,
          criteria ? `Criteria: ${criteria}` : "",
          `Field note: ${raw}`
        ].filter(Boolean).join("\n")
      });
      const out = interaction.output_text?.trim();
      if (out) return { ok: true, remark: out, source: `gemini:${model}` };
    } catch (error) {
      console.warn("Gemini remark polish failed, using offline formatter:", error.message);
    }
  }

  // Deterministic offline engineering remark normalizer
  let cleaned = raw
    .replace(/\s+/g, " ")
    .replace(/\bi\b/g, "I")
    .replace(/\bok\b/gi, "OK")
    .replace(/\bptw\b/gi, "PTW")
    .replace(/\bppe\b/gi, "PPE")
    .replace(/\bgi\b/gi, "GI")
    .replace(/\bsmps\b/gi, "SMPS")
    .replace(/\bdg\b/gi, "DG")
    .trim();
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (!/[.!?]$/.test(cleaned)) cleaned += ".";
  return { ok: true, remark: cleaned, source: "built-in-ai" };
}

module.exports = {
  getIndusIdFromSubmission,
  getSiteNameFromSubmission,
  isUgIndusId,
  buildLocalAiAudit,
  enhanceSummaryWithGemini,
  inspectPhotoWithGemini,
  polishRemarkText
};
