(function () {
  const AUTH_TOKEN_KEY = "civil-checksheet-auth-token-v1";
  let currentUser = null;
  let onAuthChangeCallback = null;
  let authInitialized = false;

  function getToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  }

  function getCurrentUser() {
    return currentUser;
  }

  async function apiFetch(url, options = {}) {
    const token = getToken();
    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && url !== "/api/auth/verify-otp" && url !== "/api/auth/admin-pin-login") {
      logout();
      throw new Error(data.error || "Session expired. Please sign in again.");
    }
    if (!response.ok) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  function showAuthGate() {
    const authGate = document.getElementById("auth-gate");
    const appShell = document.getElementById("app");
    if (authGate) authGate.classList.remove("hidden");
    if (appShell) appShell.classList.add("hidden");
  }

  function showAppShell(user) {
    currentUser = user;
    const authGate = document.getElementById("auth-gate");
    const appShell = document.getElementById("app");
    const badge = document.getElementById("current-user-badge");
    const adminBtn = document.getElementById("nav-admin-btn");
    if (authGate) authGate.classList.add("hidden");
    if (appShell) appShell.classList.remove("hidden");
    if (badge) {
      badge.textContent = `${user.fullName} (${user.role === "admin" ? "Admin" : "User"})`;
    }
    if (adminBtn) {
      adminBtn.classList.toggle("hidden", user.role !== "admin");
    }
    if (window.lucide) window.lucide.createIcons();
  }

  function logout() {
    currentUser = null;
    setToken("");
    showAuthGate();
    const otpBox = document.getElementById("otp-step-box");
    const otpInput = document.getElementById("auth-otp-input");
    const demoBanner = document.getElementById("otp-demo-banner");
    const errEl = document.getElementById("auth-error");
    if (otpBox) otpBox.classList.add("hidden");
    if (otpInput) otpInput.value = "";
    if (demoBanner) demoBanner.classList.add("hidden");
    if (errEl) errEl.classList.add("hidden");
  }

  function setAuthError(msg) {
    const errEl = document.getElementById("auth-error");
    if (!errEl) return;
    if (!msg) {
      errEl.textContent = "";
      errEl.classList.add("hidden");
    } else {
      errEl.textContent = msg;
      errEl.classList.remove("hidden");
    }
  }

  function bindAuthEvents() {
    if (authInitialized) return;
    authInitialized = true;

    const modeBtns = Array.from(document.querySelectorAll("[data-auth-mode]"));
    const otpForm = document.getElementById("otp-login-form");
    const adminForm = document.getElementById("admin-pin-form");
    const sendOtpBtn = document.getElementById("send-otp-btn");
    const identifierInput = document.getElementById("auth-identifier");
    const otpStepBox = document.getElementById("otp-step-box");
    const otpDeliveryInfo = document.getElementById("otp-delivery-info");
    const otpDemoBanner = document.getElementById("otp-demo-banner");
    const otpInput = document.getElementById("auth-otp-input");
    const adminIdentifier = document.getElementById("admin-identifier");
    const adminPinInput = document.getElementById("admin-pin-input");
    const logoutBtn = document.getElementById("logout-btn");

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        setAuthError("");
        const mode = btn.dataset.authMode;
        modeBtns.forEach((b) => b.classList.toggle("active", b === btn));
        otpForm.classList.toggle("hidden", mode !== "otp");
        adminForm.classList.toggle("hidden", mode !== "admin");
      });
    });

    sendOtpBtn?.addEventListener("click", async () => {
      setAuthError("");
      const identifier = (identifierInput?.value || "").trim();
      if (!identifier) {
        setAuthError("Enter your Admin-registered username or mobile number.");
        return;
      }
      sendOtpBtn.disabled = true;
      try {
        const res = await apiFetch("/api/auth/request-otp", {
          method: "POST",
          body: JSON.stringify({ identifier })
        });
        if (res.directLogin && res.token) {
          setToken(res.token);
          showAppShell(res.user);
          onAuthChangeCallback?.(res.user);
          return;
        }
        otpStepBox.classList.remove("hidden");
        otpDeliveryInfo.textContent = `OTP sent to ${res.maskedMobile} for ${res.fullName}. Valid for ${Math.round((res.expiresInSeconds || 300) / 60)} minutes.`;
        if (res.sandboxOtp) {
          otpDemoBanner.textContent = `No-Cost OTP Mode: Your verification OTP is ${res.sandboxOtp}`;
          otpDemoBanner.classList.remove("hidden");
        } else {
          otpDemoBanner.classList.add("hidden");
        }
        otpInput?.focus();
      } catch (error) {
        setAuthError(error.message);
      } finally {
        sendOtpBtn.disabled = false;
      }
    });

    otpForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      setAuthError("");
      const identifier = (identifierInput?.value || "").trim();
      const otp = (otpInput?.value || "").trim();
      if (!identifier || !otp) {
        setAuthError("Enter both your username/mobile and the 6-digit OTP.");
        return;
      }
      try {
        const res = await apiFetch("/api/auth/verify-otp", {
          method: "POST",
          body: JSON.stringify({ identifier, otp })
        });
        setToken(res.token);
        showAppShell(res.user);
        onAuthChangeCallback?.(res.user);
      } catch (error) {
        setAuthError(error.message);
      }
    });

    adminForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      setAuthError("");
      const identifier = (adminIdentifier?.value || "").trim();
      const pin = (adminPinInput?.value || "").trim();
      try {
        const res = await apiFetch("/api/auth/admin-pin-login", {
          method: "POST",
          body: JSON.stringify({ identifier, pin })
        });
        setToken(res.token);
        adminPinInput.value = "";
        showAppShell(res.user);
        onAuthChangeCallback?.(res.user);
      } catch (error) {
        setAuthError(error.message);
      }
    });

    logoutBtn?.addEventListener("click", () => {
      logout();
    });
  }

  async function initAuth(onAuthenticated) {
    onAuthChangeCallback = onAuthenticated;
    bindAuthEvents();
    const token = getToken();
    if (!token) {
      showAuthGate();
      if (window.lucide) window.lucide.createIcons();
      return null;
    }
    try {
      const res = await apiFetch("/api/auth/me");
      showAppShell(res.user);
      onAuthenticated?.(res.user);
      return res.user;
    } catch {
      showAuthGate();
      if (window.lucide) window.lucide.createIcons();
      return null;
    }
  }

  function downloadBase64Pdf(base64, fileName) {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName || "Checksheet.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function downloadProtectedPdf(url, fileName) {
    const token = getToken();
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!response.ok) throw new Error("Could not download PDF file.");
    const blob = await response.blob();
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objUrl;
    link.download = fileName || "Checksheet.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 10000);
  }

  function startVoiceDictation(onTranscript, onError) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onError?.("Voice dictation is not supported in this browser. Try Chrome or Edge.");
      return null;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) onTranscript?.(transcript);
    };
    recognition.onerror = (event) => {
      onError?.(`Voice input error: ${event.error}`);
    };
    recognition.start();
    return recognition;
  }

  async function renderAdminPanel(container, escapeHtml, escapeAttr, toastFn) {
    if (!container) return;
    container.innerHTML = `<div class="panel"><p class="muted">Loading Admin console...</p></div>`;
    try {
      const [usersData, settingsData, storageData, outboxData] = await Promise.all([
        apiFetch("/api/admin/users"),
        apiFetch("/api/admin/settings"),
        apiFetch("/api/admin/storage-stats"),
        apiFetch("/api/admin/outbox")
      ]);
      const users = usersData.users || [];
      const logs = usersData.auditLogs || [];
      const s = settingsData.settings || {};
      const st = storageData.stats || {};
      const outboxItems = outboxData.items || [];

      container.innerHTML = `
        <div class="admin-grid">
          <section class="panel">
            <div class="panel-heading">
              <div>
                <h3>This Computer Server &amp; Central Checksheet Storage</h3>
                <p>All users' filled checksheets, photos, and PDFs are stored centrally in <code>${escapeHtml(st.storageRoot || "server-storage")}</code>.</p>
              </div>
              <button class="ghost-button" type="button" id="admin-refresh-storage-btn">
                <i data-lucide="refresh-cw"></i>
                Refresh
              </button>
            </div>
            <div class="ai-score-grid">
              <div class="ai-stat-card"><strong>${escapeHtml(st.diskFreeGB ?? "-")} GB</strong><span>Free Disk Space (${escapeHtml(st.diskTotalGB ?? "-")} GB total)</span></div>
              <div class="ai-stat-card"><strong>${escapeHtml(st.usedMB ?? 0)} MB</strong><span>Used by Checksheet Storage</span></div>
              <div class="ai-stat-card"><strong>${escapeHtml(st.checksheetCount ?? 0)}</strong><span>Stored Checksheets (All Users)</span></div>
              <div class="ai-stat-card"><strong>${escapeHtml(st.photoCount ?? 0)}</strong><span>Stored Evidence Photos</span></div>
              <div class="ai-stat-card"><strong>${escapeHtml(st.pdfCount ?? 0)}</strong><span>Generated PDF Reports</span></div>
            </div>
            <div style="font-size:13px;color:var(--slate);">
              <strong>Connect Android / iOS / Other PCs on the same Wi-Fi:</strong>
              ${(st.lanUrls || []).map((u) => `<code style="margin-left:8px;">${escapeHtml(u.url)}</code>`).join("") || `<code>${escapeHtml(st.localUrl || "http://localhost:4180")}</code>`}
            </div>
          </section>

          <section class="panel">
            <div class="panel-heading">
              <div>
                <h3>Add Authorized User (Mobile OTP Access)</h3>
                <p>Only users added here by Admin can request an OTP and access the application.</p>
              </div>
            </div>
            <form id="admin-add-user-form" class="admin-form-grid">
              <label class="field-control">
                Username *
                <input type="text" name="username" placeholder="e.g. john.ug" required />
              </label>
              <label class="field-control">
                Full Name *
                <input type="text" name="fullName" placeholder="e.g. John Okello" required />
              </label>
              <label class="field-control">
                Mobile Number (with country code) *
                <input type="tel" name="mobile" placeholder="e.g. +256700123456" required />
              </label>
              <label class="field-control">
                Role
                <select name="role">
                  <option value="user">Field User (OTP only)</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <div class="field-control" style="justify-content:flex-end;">
                <button class="primary-button" type="submit">
                  <i data-lucide="user-plus"></i>
                  Add Authorized User
                </button>
              </div>
            </form>
          </section>

          <section class="panel">
            <div class="panel-heading">
              <div>
                <h3>Authorized Users (${users.length})</h3>
                <p>Manage active mobile OTP users and Admin accounts.</p>
              </div>
            </div>
            <div style="overflow-x:auto;">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Username</th>
                    <th>Full Name</th>
                    <th>Mobile</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Last Login</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${users.map((u) => `
                    <tr>
                      <td><strong>${escapeHtml(u.username)}</strong></td>
                      <td>${escapeHtml(u.fullName)}</td>
                      <td>${escapeHtml(u.mobile || "-")}</td>
                      <td>${escapeHtml(u.role)}</td>
                      <td>${u.active ? '<span class="status-pill status-ok">Active</span>' : '<span class="status-pill status-not-ok">Disabled</span>'}</td>
                      <td>${escapeHtml(u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "Never")}</td>
                      <td class="row-actions">
                        <button class="ghost-button" type="button" data-admin-edit-mobile="${escapeAttr(u.id)}" data-current-mobile="${escapeAttr(u.mobile || "")}">Edit Mobile</button>
                        ${u.id === currentUser?.id ? "" : `
                          <button class="secondary-button" type="button" data-admin-toggle-active="${escapeAttr(u.id)}" data-next-active="${u.active ? "false" : "true"}">${u.active ? "Disable" : "Enable"}</button>
                          <button class="danger-button" type="button" data-admin-delete-user="${escapeAttr(u.id)}">Delete</button>
                        `}
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </section>

          <section class="panel">
            <div class="panel-heading">
              <div>
                <h3>Auto-Mail Setup &amp; Queued Outbox (${outboxItems.length} waiting)</h3>
                <p>UG- checksheets email PDF reports to <code>${escapeHtml((s.mailRecipients || []).join(", "))}</code>. Complete either Option 1 or Option 2 below so live emails send automatically.</p>
              </div>
              ${outboxItems.length ? `
                <button class="primary-button" type="button" id="admin-flush-outbox-btn">
                  <i data-lucide="send"></i>
                  Send ${outboxItems.length} Queued Email${outboxItems.length === 1 ? "" : "s"} Now
                </button>
              ` : ""}
            </div>

            <div class="ug-banner ${s.hasSmtpPass || s.appsScriptWebhookUrl ? "ug-banner-ok" : "ug-banner-skip"}">
              <div>
                <strong>${s.hasSmtpPass || s.appsScriptWebhookUrl ? "Live Auto-Mail Sender Configured" : "Action Needed to Send Live Emails (Choose Option 1 or Option 2)"}</strong>
                <p style="margin:6px 0 0;font-size:13px;line-height:1.5;">
                  <strong>Option 1 (Fastest — Gmail App Password for ${escapeHtml(s.smtpUser || "raj.man.anusha@gmail.com")}):</strong>
                  Open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a>, create an App Password (enable 2-Step Verification if needed), paste the 16 characters into <em>SMTP Password / Gmail App Password</em> below, and click <strong>Save Integration Settings</strong>.<br/>
                  <strong>Option 2 (No Password — Google Apps Script):</strong>
                  Click <button class="mini-ai-btn" type="button" id="admin-copy-apps-script-btn"><i data-lucide="copy"></i> Copy Apps Script Code</button>, paste it at <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a> → <em>Deploy → New deployment → Web app (Anyone)</em>, paste the Web App URL into <em>Google Apps Script Mail Webhook</em> below, and click <strong>Save Integration Settings</strong>.
                </p>
              </div>
            </div>

            ${outboxItems.length ? `
              <div style="margin-bottom:14px;overflow-x:auto;">
                <table class="admin-table">
                  <thead><tr><th>Queued At</th><th>Indus ID</th><th>Subject / PDF</th><th>Recipients</th></tr></thead>
                  <tbody>
                    ${outboxItems.map((item) => `
                      <tr>
                        <td>${escapeHtml(new Date(item.createdAt).toLocaleString())}</td>
                        <td><strong>${escapeHtml(item.indusId)}</strong></td>
                        <td>${escapeHtml(item.pdfFileName)}</td>
                        <td>${escapeHtml((item.recipients || []).join(", "))}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            ` : ""}

            <form id="admin-settings-form" class="admin-form-grid">
              <label class="field-control">
                User Login Mode
                <select name="requireOtpForUsers">
                  <option value="true" ${s.requireOtpForUsers !== false ? "selected" : ""}>Mobile OTP Required (Admin-added users)</option>
                  <option value="false" ${s.requireOtpForUsers === false ? "selected" : ""}>Easy 1-Tap Login (Admin-added users, no OTP)</option>
                </select>
              </label>
              <label class="field-control">
                SMS OTP Provider
                <select name="smsProvider">
                  <option value="demo" ${s.smsProvider === "demo" ? "selected" : ""}>No-Cost Instant OTP (free, no SMS gateway needed)</option>
                  <option value="africastalking" ${s.smsProvider === "africastalking" ? "selected" : ""}>Africa's Talking SMS (Uganda / East Africa)</option>
                  <option value="twilio" ${s.smsProvider === "twilio" ? "selected" : ""}>Twilio SMS</option>
                  <option value="webhook" ${s.smsProvider === "webhook" ? "selected" : ""}>Custom SMS Webhook</option>
                </select>
              </label>
              <label class="field-control">
                Africa's Talking Username
                <input type="text" name="africasTalkingUsername" value="${escapeAttr(s.africasTalkingUsername || "")}" placeholder="sandbox or live username" />
              </label>
              <label class="field-control">
                Africa's Talking API Key ${s.hasAfricasTalkingApiKey ? "(configured)" : ""}
                <input type="password" name="africasTalkingApiKey" placeholder="Leave blank to keep current" />
              </label>
              <label class="field-control">
                Twilio Account SID
                <input type="text" name="twilioAccountSid" value="${escapeAttr(s.twilioAccountSid || "")}" />
              </label>
              <label class="field-control">
                Twilio Auth Token ${s.hasTwilioAuthToken ? "(configured)" : ""}
                <input type="password" name="twilioAuthToken" placeholder="Leave blank to keep current" />
              </label>
              <label class="field-control">
                Twilio From Number
                <input type="text" name="twilioFromNumber" value="${escapeAttr(s.twilioFromNumber || "")}" />
              </label>
              <label class="field-control">
                Custom SMS Webhook URL
                <input type="url" name="smsWebhookUrl" value="${escapeAttr(s.smsWebhookUrl || "")}" />
              </label>
              <label class="field-control">
                SMTP Host (e.g. smtp.gmail.com)
                <input type="text" name="smtpHost" value="${escapeAttr(s.smtpHost || "")}" />
              </label>
              <label class="field-control">
                SMTP Port
                <input type="number" name="smtpPort" value="${escapeAttr(s.smtpPort || 587)}" />
              </label>
              <label class="field-control">
                Basic Sender Email ID (Gmail / SMTP)
                <input type="text" name="smtpUser" value="${escapeAttr(s.smtpUser || "raj.man.anusha@gmail.com")}" placeholder="raj.man.anusha@gmail.com" />
              </label>
              <label class="field-control">
                SMTP Password / Gmail App Password ${s.hasSmtpPass ? "(configured)" : ""}
                <input type="password" name="smtpPass" placeholder="16-char Gmail App Password (keep blank if unchanged)" />
              </label>
              <label class="field-control">
                SMTP From Email
                <input type="text" name="smtpFrom" value="${escapeAttr(s.smtpFrom || "raj.man.anusha@gmail.com")}" placeholder="raj.man.anusha@gmail.com" />
              </label>
              <label class="field-control">
                Google Apps Script Mail Webhook (optional)
                <input type="url" name="appsScriptWebhookUrl" value="${escapeAttr(s.appsScriptWebhookUrl || "")}" placeholder="https://script.google.com/macros/s/.../exec" />
              </label>
              <label class="field-control">
                Gemini AI API Key ${s.hasGeminiApiKey ? "(configured)" : ""}
                <input type="password" name="geminiApiKey" placeholder="For AI Photo Inspection & Executive Summary" />
              </label>
              <label class="field-control">
                Gemini AI Model
                <input type="text" name="geminiModel" value="${escapeAttr(s.geminiModel || "gemini-4-hydrogen")}" />
              </label>
              <div class="field-control" style="justify-content:flex-end;display:flex;flex-direction:row;gap:10px;align-items:flex-end;">
                <button class="primary-button" type="submit">
                  <i data-lucide="save"></i>
                  Save Integration Settings
                </button>
                <button class="secondary-button" type="button" id="admin-test-email-btn">
                  <i data-lucide="mail-check"></i>
                  Test Auto-Mail
                </button>
              </div>
            </form>
          </section>

          <section class="panel">
            <div class="panel-heading">
              <div>
                <h3>Recent Security &amp; Auto-Mail Logs</h3>
                <p>Latest OTP requests, sign-ins, and checksheet dispatches.</p>
              </div>
            </div>
            <div style="overflow-x:auto;">
              <table class="admin-table">
                <thead>
                  <tr><th>Time</th><th>Event</th><th>Details</th></tr>
                </thead>
                <tbody>
                  ${logs.slice(0, 20).map((log) => `
                    <tr>
                      <td>${escapeHtml(new Date(log.timestamp).toLocaleString())}</td>
                      <td><code>${escapeHtml(log.type)}</code></td>
                      <td>${escapeHtml(JSON.stringify({ ...log, id: undefined, timestamp: undefined, type: undefined }))}</td>
                    </tr>
                  `).join("") || '<tr><td colspan="3" class="muted">No audit logs recorded yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      `;

      container.querySelector("#admin-refresh-storage-btn")?.addEventListener("click", () => {
        renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
      });

      container.querySelector("#admin-add-user-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await apiFetch("/api/admin/users", {
            method: "POST",
            body: JSON.stringify({
              username: fd.get("username"),
              fullName: fd.get("fullName"),
              mobile: fd.get("mobile"),
              role: fd.get("role")
            })
          });
          toastFn?.("Authorized user added.");
          renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
        } catch (err) {
          alert(err.message);
        }
      });

      container.querySelectorAll("[data-admin-edit-mobile]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const nextMobile = prompt("Enter updated mobile number (with country code, e.g. +256...):", btn.dataset.currentMobile || "");
          if (nextMobile == null) return;
          try {
            await apiFetch(`/api/admin/users/${encodeURIComponent(btn.dataset.adminEditMobile)}`, {
              method: "PATCH",
              body: JSON.stringify({ mobile: nextMobile })
            });
            toastFn?.("Mobile number updated.");
            renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
          } catch (err) {
            alert(err.message);
          }
        });
      });

      container.querySelectorAll("[data-admin-toggle-active]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await apiFetch(`/api/admin/users/${encodeURIComponent(btn.dataset.adminToggleActive)}`, {
              method: "PATCH",
              body: JSON.stringify({ active: btn.dataset.nextActive === "true" })
            });
            toastFn?.("User status updated.");
            renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
          } catch (err) {
            alert(err.message);
          }
        });
      });

      container.querySelectorAll("[data-admin-delete-user]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Remove this user's access permanently?")) return;
          try {
            await apiFetch(`/api/admin/users/${encodeURIComponent(btn.dataset.adminDeleteUser)}`, {
              method: "DELETE"
            });
            toastFn?.("User removed.");
            renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
          } catch (err) {
            alert(err.message);
          }
        });
      });

      container.querySelector("#admin-settings-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = Object.fromEntries(fd.entries());
        try {
          const res = await apiFetch("/api/admin/settings", {
            method: "PUT",
            body: JSON.stringify(payload)
          });
          if (res.flushResult?.sentCount) {
            toastFn?.(`Settings saved & ${res.flushResult.sentCount} queued email(s) sent!`);
          } else {
            toastFn?.("Integration settings saved.");
          }
          renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
        } catch (err) {
          alert(err.message);
        }
      });

      container.querySelector("#admin-flush-outbox-btn")?.addEventListener("click", async () => {
        try {
          const res = await apiFetch("/api/admin/outbox/flush", { method: "POST" });
          alert(`Sent ${res.sentCount} email(s). Failed: ${res.failedCount}. Remaining in outbox: ${res.remainingCount}.${res.errors?.length ? "\n\nErrors:\n" + res.errors.join("\n") : ""}`);
          renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
        } catch (err) {
          alert(err.message);
        }
      });

      container.querySelector("#admin-copy-apps-script-btn")?.addEventListener("click", async () => {
        try {
          const res = await apiFetch("/api/admin/apps-script-code");
          await navigator.clipboard.writeText(res.code || "");
          toastFn?.("Apps Script code copied! Paste it in script.google.com.");
        } catch (err) {
          alert("Could not copy automatically. Open extras/google-apps-script-mail.gs in the project folder.");
        }
      });

      container.querySelector("#admin-test-email-btn")?.addEventListener("click", async () => {
        try {
          const res = await apiFetch("/api/admin/test-email", { method: "POST" });
          alert(res.message);
        } catch (err) {
          alert(err.message);
        }
      });

      if (window.lucide) window.lucide.createIcons();
    } catch (error) {
      container.innerHTML = `<div class="panel"><p class="auth-error">${escapeHtml(error.message)}</p></div>`;
    }
  }

  function setupInstallPrompt() {
    const installBtn = document.getElementById("install-app-btn");
    if (!installBtn) return;
    let deferredPrompt = null;
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

    if (isIos && !isStandalone) {
      installBtn.classList.remove("hidden");
      installBtn.addEventListener("click", () => {
        alert("To install on iPhone/iPad: tap the Safari Share icon at the bottom, then tap 'Add to Home Screen'.");
      });
    }

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredPrompt = event;
      installBtn.classList.remove("hidden");
    });

    installBtn.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice.catch(() => {});
      deferredPrompt = null;
      installBtn.classList.add("hidden");
    });
  }

  setupInstallPrompt();

  window.ChecksheetAutomation = {
    initAuth,
    logout,
    getCurrentUser,
    apiFetch,
    downloadBase64Pdf,
    downloadProtectedPdf,
    startVoiceDictation,
    renderAdminPanel
  };
})();
