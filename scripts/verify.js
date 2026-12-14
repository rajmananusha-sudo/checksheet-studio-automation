const assert = require("assert");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const PORT = 4199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const STORAGE_DIR = path.join(ROOT, "server-storage-test");

async function waitForHealth(retries = 25) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Server did not become healthy in time");
}

async function api(pathUrl, options = {}) {
  const res = await fetch(`${BASE_URL}${pathUrl}`, options);
  const contentType = res.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await res.json()
    : Buffer.from(await res.arrayBuffer());
  return { status: res.status, body, headers: res.headers };
}

async function run() {
  if (fs.existsSync(DATA_DIR)) fs.rmSync(DATA_DIR, { recursive: true, force: true });
  if (fs.existsSync(STORAGE_DIR)) fs.rmSync(STORAGE_DIR, { recursive: true, force: true });

  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      ADMIN_DEFAULT_PIN: "2026",
      CHECKSHEET_STORAGE_DIR: STORAGE_DIR
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  try {
    const health = await waitForHealth();
    assert.strictEqual(health.ok, true);
    assert.strictEqual(health.openAccess, true);
    console.log("1. Health check passed (openAccess=true).");

    // 2. Admin settings remain protected without Admin PIN
    const lockedAdmin = await api("/api/admin/settings");
    assert.strictEqual(lockedAdmin.status, 401);
    console.log("2. Admin settings protected by Admin PIN (401 without PIN).");

    // 3. Open AI Remark Polish & Readiness Audit (NO login / NO OTP)
    const polishRes = await api("/api/ai/polish-remark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "ppe ok and ptw verified on site",
        checkpointTitle: "Safety Compliance"
      })
    });
    assert.strictEqual(polishRes.status, 200);
    assert.ok(polishRes.body.remark.includes("PPE") && polishRes.body.remark.includes("PTW"));

    const sampleSubmissionBase = {
      id: "audit-open-1",
      templateId: "tpl-c2-civil-stage-audit-r1",
      templateSnapshot: {
        name: "Civil Installation (C-2) Stage Audit Check Sheet",
        siteFields: [
          { id: "indus_id", label: "Indus ID", type: "text", required: true },
          { id: "site_name", label: "Site Name", type: "text", required: true }
        ],
        sections: [
          {
            id: "sec-1",
            title: "1. Excavation & Foundation",
            items: [
              { id: "1.1", item: "Pit Dimensions", criteria: "As per drawing", mandatory: true },
              { id: "1.2", item: "Earthing Pit Continuity", criteria: "< 2 Ohm", mandatory: true }
            ]
          }
        ],
        photoRequirements: [
          { id: "p1", title: "Photograph 1 - In Time Photo", requirement: "Site selfie with PPE" }
        ]
      },
      meta: {
        indus_id: "UG-10452",
        site_name: "Kampala North",
        audit_engineer: "Samuel Kato"
      },
      itemResponses: {
        "1.1": { status: "OK", remarks: "Verified 3m x 3m pit", photos: [] },
        "1.2": { status: "Not OK", remarks: "Strip clamp loose", photos: [] }
      },
      photoEvidence: {
        p1: {
          photos: [
            { id: "ph1", location: { latitude: 0.347596, longitude: 32.58252 } },
            { id: "ph2", location: { latitude: 0.45, longitude: 32.65 } }
          ]
        }
      }
    };

    const readiness = await api("/api/ai/readiness", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submission: sampleSubmissionBase, useGemini: false })
    });
    assert.strictEqual(readiness.status, 200);
    assert.strictEqual(readiness.body.audit.ugEligible, true);
    assert.strictEqual(readiness.body.audit.snags.length, 1);
    assert.ok(readiness.body.audit.warnings.some((w) => w.includes("AI GPS Check")));
    console.log("3. Open AI Readiness, Snag CAPA, Remark Polish & GPS Geofence passed without login.");

    // 4. Open Final Submit for UG- site
    const ugSubmit = await api("/api/submissions/final-submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        submission: sampleSubmissionBase,
        photoMap: {},
        submittedBy: "Samuel Kato",
        finalRemarks: "Handover pending clamp tightening"
      })
    });
    assert.strictEqual(ugSubmit.status, 200);
    assert.ok(ugSubmit.body.pdfBase64.length > 500);
    assert.deepStrictEqual(ugSubmit.body.mailResult.recipients, [
      "rajendra.singh1@industowers.com",
      "qesh.uganda@industowers.com"
    ]);
    console.log("4. Open UG- Final Submission + PDF generation passed.");

    // 5. Non-UG site blocked (403)
    const zmSub = JSON.parse(JSON.stringify(sampleSubmissionBase));
    zmSub.id = "audit-open-2";
    zmSub.meta.indus_id = "ZM-9999";
    const zmSubmit = await api("/api/submissions/final-submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submission: zmSub, photoMap: {} })
    });
    assert.strictEqual(zmSubmit.status, 403);
    console.log("5. Non-UG (ZM-9999) Final Submission blocked (403).");

    // 6. Open Central Server Storage (sync draft + photo, list, get, PDF)
    const tinyPngBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const draftPayload = JSON.parse(JSON.stringify(sampleSubmissionBase));
    draftPayload.id = "draft-open-sync-1";
    draftPayload.meta.indus_id = "UG-77889";
    draftPayload.meta.site_name = "Entebbe Tower";
    draftPayload.photoEvidence.p1.photos = [{ id: "photo-sync-1", storageKey: "photo-sync-1", location: { latitude: 0.05, longitude: 32.46 } }];

    const syncRes = await api(`/api/checksheets/${draftPayload.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submission: draftPayload, photoMap: { "photo-sync-1": tinyPngBase64 } })
    });
    assert.strictEqual(syncRes.status, 200);

    const openList = await api("/api/checksheets");
    assert.strictEqual(openList.status, 200);
    assert.ok(openList.body.checksheets.some((c) => c.id === draftPayload.id));

    const openGet = await api(`/api/checksheets/${draftPayload.id}`);
    assert.strictEqual(openGet.status, 200);
    assert.ok(openGet.body.photoMap["photo-sync-1"].startsWith("data:image/png;base64,"));

    const pdfRes = await api(ugSubmit.body.pdfDownloadUrl);
    assert.strictEqual(pdfRes.status, 200);
    assert.ok(pdfRes.body.subarray(0, 4).toString() === "%PDF");
    console.log("6. Open Central Server Storage & PDF download verified.");

    // 7. Admin PIN unlock -> storage stats & outbox
    const adminLogin = await api("/api/auth/admin-pin-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "admin", pin: "2026" })
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    const statsRes = await api("/api/admin/storage-stats", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(statsRes.status, 200);
    assert.ok(statsRes.body.stats.diskFreeGB > 0);
    console.log(`7. Admin PIN unlock & storage stats verified (${statsRes.body.stats.diskFreeGB} GB free).`);

    console.log("ALL 7 OPEN-ACCESS VERIFICATION CHECKS PASSED!");
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
    if (fs.existsSync(DATA_DIR)) fs.rmSync(DATA_DIR, { recursive: true, force: true });
    if (fs.existsSync(STORAGE_DIR)) fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
