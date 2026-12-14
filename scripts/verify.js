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
  if (fs.existsSync(DATA_DIR)) {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
  if (fs.existsSync(STORAGE_DIR)) {
    fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
  }

  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      SMS_PROVIDER: "demo",
      ADMIN_DEFAULT_PIN: "2026",
      CHECKSHEET_STORAGE_DIR: STORAGE_DIR
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  try {
    const health = await waitForHealth();
    assert.strictEqual(health.ok, true, "Health check failed");
    console.log("1. Health check passed.");

    // 2. Unregistered user OTP request must fail with 403
    const denied = await api("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "unknown.user" })
    });
    assert.strictEqual(denied.status, 403, "Unregistered user should be rejected");
    console.log("2. Unregistered user blocked (403) as expected.");

    // 3. Admin PIN login
    const adminLogin = await api("/api/auth/admin-pin-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "admin", pin: "2026" })
    });
    assert.strictEqual(adminLogin.status, 200, "Admin PIN login failed");
    const adminToken = adminLogin.body.token;
    assert.ok(adminToken, "Admin token missing");
    console.log("3. Admin PIN login passed.");

    // 4. Admin adds authorized user
    const addUser = await api("/api/admin/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        username: "john.ug",
        fullName: "John Okello",
        mobile: "+256700123456",
        role: "user"
      })
    });
    assert.strictEqual(addUser.status, 201, "Failed to create user");
    const createdUserId = addUser.body.user.id;
    console.log("4. Admin added user john.ug (+256700123456).");

    // 5. User requests OTP by mobile number & verifies OTP
    const otpReq = await api("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "+256700123456" })
    });
    assert.strictEqual(otpReq.status, 200, "OTP request failed");
    assert.ok(/^\d{6}$/.test(otpReq.body.sandboxOtp), "Demo OTP should be 6 digits");

    const otpVerify = await api("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "john.ug", otp: otpReq.body.sandboxOtp })
    });
    assert.strictEqual(otpVerify.status, 200, "OTP verification failed");
    const userToken = otpVerify.body.token;
    assert.strictEqual(otpVerify.body.user.username, "john.ug");
    console.log("5. Mobile OTP request & verification passed.");

    // 6. AI Remark Polish & Readiness Audit
    const polishRes = await api("/api/ai/polish-remark", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({
        text: "ppe ok and ptw verified on site",
        checkpointTitle: "Safety Compliance"
      })
    });
    assert.strictEqual(polishRes.status, 200);
    assert.ok(polishRes.body.remark.includes("PPE") && polishRes.body.remark.includes("PTW"));

    const sampleSubmissionBase = {
      id: "audit-test-1",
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
        site_name: "Kampala North"
      },
      itemResponses: {
        "1.1": { status: "OK", remarks: "Verified 3m x 3m pit", photos: [] },
        "1.2": { status: "Not OK", remarks: "Strip clamp loose", photos: [] }
      },
      photoEvidence: {
        p1: { photos: [] }
      }
    };

    const readiness = await api("/api/ai/readiness", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({ submission: sampleSubmissionBase, useGemini: false })
    });
    assert.strictEqual(readiness.status, 200);
    assert.strictEqual(readiness.body.audit.ugEligible, true);
    assert.strictEqual(readiness.body.audit.snags.length, 1);
    console.log("6. AI Readiness Audit, Snag CAPA & Remark Polish passed.");

    // 7. Final Submit for UG- site
    const ugSubmit = await api("/api/submissions/final-submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({
        submission: sampleSubmissionBase,
        photoMap: {},
        finalRemarks: "Handover pending clamp tightening"
      })
    });
    assert.strictEqual(ugSubmit.status, 200, "UG- final submit failed");
    assert.ok(ugSubmit.body.pdfBase64.length > 500, "PDF base64 unexpectedly small");
    assert.deepStrictEqual(ugSubmit.body.mailResult.recipients, [
      "rajendra.singh1@industowers.com",
      "qesh.uganda@industowers.com"
    ]);
    assert.ok(["queued_outbox", "sent_smtp", "sent_webhook"].includes(ugSubmit.body.mailResult.status));
    console.log(`7. UG- Final Submission passed (PDF generated, mail status=${ugSubmit.body.mailResult.status}).`);

    // 8. Final Submit for Non-UG site (ZM-9999) must be blocked (403)
    const zmSubmission = JSON.parse(JSON.stringify(sampleSubmissionBase));
    zmSubmission.id = "audit-test-2";
    zmSubmission.meta.indus_id = "ZM-9999";
    zmSubmission.meta.site_name = "Lusaka Central";

    const zmSubmit = await api("/api/submissions/final-submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({ submission: zmSubmission, photoMap: {}, finalRemarks: "" })
    });
    assert.strictEqual(zmSubmit.status, 403, "Non-UG final submit should be blocked with 403");
    console.log("8. Non-UG (ZM-9999) Final Submission blocked (403) as required.");

    // 8b. AI GPS geofence check (>2km spread warning)
    const geoSub = JSON.parse(JSON.stringify(sampleSubmissionBase));
    geoSub.photoEvidence.p1.photos = [
      { id: "ph1", location: { latitude: 0.347596, longitude: 32.58252 } },
      { id: "ph2", location: { latitude: 0.45, longitude: 32.65 } }
    ];
    const geoAudit = await api("/api/ai/readiness", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({ submission: geoSub, useGemini: false })
    });
    assert.strictEqual(geoAudit.status, 200);
    assert.ok(geoAudit.body.audit.warnings.some((w) => w.includes("AI GPS Check")), "Expected AI GPS geofence warning");
    console.log("8b. AI GPS geofence spread warning verified.");

    // 9. Protected PDF Download endpoint
    const pdfRes = await api(ugSubmit.body.pdfDownloadUrl, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    assert.strictEqual(pdfRes.status, 200);
    assert.ok(pdfRes.body.subarray(0, 4).toString() === "%PDF", "Downloaded file is not a valid PDF");
    console.log("9. Protected PDF download verified (%PDF header).");

    // 10. Disabling user blocks access
    const disableRes = await api(`/api/admin/users/${createdUserId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ active: false })
    });
    assert.strictEqual(disableRes.status, 200);
    const blockedOtp = await api("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "john.ug" })
    });
    assert.strictEqual(blockedOtp.status, 403);
    console.log("10. Disabled user blocked from OTP login.");

    // 11. Easy 1-Tap Login mode (requireOtpForUsers: false) for Admin-added users
    await api(`/api/admin/users/${createdUserId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ active: true })
    });
    const setEasyRes = await api("/api/admin/settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ requireOtpForUsers: false })
    });
    assert.strictEqual(setEasyRes.status, 200);
    const easyLogin = await api("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "john.ug" })
    });
    assert.strictEqual(easyLogin.status, 200);
    assert.strictEqual(easyLogin.body.directLogin, true);
    assert.ok(easyLogin.body.token);
    console.log("11. Easy 1-Tap Login mode verified for Admin-added user.");

    // 12. Central Server Storage: field user syncs draft + photo, Admin lists, opens & exports PDF
    const tinyPngBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const draftPayload = JSON.parse(JSON.stringify(sampleSubmissionBase));
    draftPayload.id = "draft-user-sync-1";
    draftPayload.meta.indus_id = "UG-77889";
    draftPayload.meta.site_name = "Entebbe Tower";
    draftPayload.photoEvidence.p1.photos = [{ id: "photo-sync-1", storageKey: "photo-sync-1", location: { latitude: 0.05, longitude: 32.46 } }];

    const syncRes = await api(`/api/checksheets/${draftPayload.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${easyLogin.body.token}`
      },
      body: JSON.stringify({
        submission: draftPayload,
        photoMap: { "photo-sync-1": tinyPngBase64 }
      })
    });
    assert.strictEqual(syncRes.status, 200);
    assert.strictEqual(syncRes.body.checksheet.photoCount, 1);

    const adminList = await api("/api/checksheets", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(adminList.status, 200);
    assert.ok(adminList.body.checksheets.some((c) => c.id === draftPayload.id && c.ownerUsername === "john.ug"));

    const adminGet = await api(`/api/checksheets/${draftPayload.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(adminGet.status, 200);
    assert.ok(adminGet.body.photoMap["photo-sync-1"].startsWith("data:image/png;base64,"));

    const adminPdf = await api(`/api/checksheets/${draftPayload.id}/pdf`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(adminPdf.status, 200);
    assert.ok(adminPdf.body.subarray(0, 4).toString() === "%PDF");

    const storageStats = await api("/api/admin/storage-stats", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(storageStats.status, 200);
    assert.ok(storageStats.body.stats.diskFreeGB > 0);
    assert.ok(storageStats.body.stats.checksheetCount >= 2);
    console.log(`12. Central Server Storage verified (${storageStats.body.stats.diskFreeGB} GB free, ${storageStats.body.stats.checksheetCount} checksheets stored).`);

    // 13. Outbox queue & Apps Script endpoint verified
    const outboxRes = await api("/api/admin/outbox", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(outboxRes.status, 200);
    assert.strictEqual(outboxRes.body.items.length, 1);
    const gsRes = await api("/api/admin/apps-script-code", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(gsRes.status, 200);
    assert.ok(gsRes.body.code.includes("MailApp.sendEmail"));
    console.log("13. Outbox queue & Apps Script code endpoints verified.");

    console.log("ALL 13 VERIFICATION CHECKS PASSED!");
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
    if (fs.existsSync(DATA_DIR)) {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    }
    if (fs.existsSync(STORAGE_DIR)) {
      fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
    }
  }
}

run().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
