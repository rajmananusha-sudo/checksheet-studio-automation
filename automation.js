(function () {
  const ADMIN_TOKEN_KEY = "civil-checksheet-auth-token-v1";
  const OPEN_USER = {
    id: "open-user",
    username: "field.user",
    fullName: "Field Engineer",
    mobile: "",
    role: "open"
  };

  function getToken() {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
    else localStorage.removeItem(ADMIN_TOKEN_KEY);
  }

  function getCurrentUser() {
    return OPEN_USER;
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
    if (!response.ok) {
      const err = new Error(data.error || `Request failed (${response.status})`);
      err.status = response.status;
      throw err;
    }
    return data;
  }

  async function initAuth(onReady) {
    const appShell = document.getElementById("app");
    if (appShell) appShell.classList.remove("hidden");
    onReady?.(OPEN_USER);
    if (window.lucide) window.lucide.createIcons();
    return OPEN_USER;
  }

  function logout() {
    setToken("");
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

  function renderAdminUnlockCard(container, escapeHtml, toastFn) {
    container.innerHTML = `
      <section class="panel" style="max-width:460px;">
        <div class="panel-heading">
          <div>
            <h3>Unlock Admin Settings</h3>
            <p>Normal field usage is open to everyone without login. Enter Admin PIN to manage server storage, email settings, and Gemini AI.</p>
          </div>
        </div>
        <form id="admin-unlock-form" class="auth-form">
          <label class="field-control">
            Admin PIN
            <input id="admin-unlock-pin" type="password" inputmode="numeric" placeholder="Default PIN: 2026" required />
          </label>
          <button class="primary-button" type="submit">
            <i data-lucide="lock-open"></i>
            Unlock Admin Settings
          </button>
          <p id="admin-unlock-error" class="auth-error hidden"></p>
        </form>
      </section>
    `;
    container.querySelector("#admin-unlock-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pin = container.querySelector("#admin-unlock-pin")?.value || "";
      const errEl = container.querySelector("#admin-unlock-error");
      try {
        const res = await apiFetch("/api/auth/admin-pin-login", {
          method: "POST",
          body: JSON.stringify({ identifier: "admin", pin })
        });
        setToken(res.token);
        toastFn?.("Admin Settings unlocked.");
        renderAdminPanel(container, escapeHtml, escapeHtml, toastFn);
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message;
          errEl.classList.remove("hidden");
        }
      }
    });
    if (window.lucide) window.lucide.createIcons();
  }

  async function renderAdminPanel(container, escapeHtml, escapeAttr, toastFn) {
    if (!container) return;
    if (!getToken()) {
      renderAdminUnlockCard(container, escapeHtml, toastFn);
      return;
    }

    container.innerHTML = `<div class="panel"><p class="muted">Loading Admin Settings...</p></div>`;
    try {
      const [usersData, settingsData, storageData, outboxData] = await Promise.all([
        apiFetch("/api/admin/users"),
        apiFetch("/api/admin/settings"),
        apiFetch("/api/admin/storage-stats"),
        apiFetch("/api/admin/outbox")
      ]);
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
                <p>Open-access checksheets, photos, and PDFs from all users are stored centrally in <code>${escapeHtml(st.storageRoot || "server-storage")}</code>.</p>
              </div>
              <div class="inline-actions">
                <button class="ghost-button" type="button" id="admin-refresh-storage-btn">
                  <i data-lucide="refresh-cw"></i>
                  Refresh
                </button>
                <button class="ghost-button" type="button" id="admin-lock-btn">
                  <i data-lucide="lock"></i>
                  Lock Admin
                </button>
              </div>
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
                <h3>Auto-Mail Setup &amp; Queued Outbox (${outboxItems.length} waiting)</h3>
                <p>UG- checksheets automatically email PDF reports to <code>${escapeHtml((s.mailRecipients || []).join(", "))}</code>.</p>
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
                <strong>${s.hasSmtpPass || s.appsScriptWebhookUrl ? "Live Auto-Mail Sender Active" : "Action Needed to Send Live Emails"}</strong>
                <p style="margin:6px 0 0;font-size:13px;line-height:1.5;">
                  <strong>Option 1 (Gmail App Password for ${escapeHtml(s.smtpUser || "raj.man.anusha@gmail.com")}):</strong>
                  Create an App Password at <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a> and save it below.<br/>
                  <strong>Option 2 (Google Apps Script):</strong>
                  <button class="mini-ai-btn" type="button" id="admin-copy-apps-script-btn"><i data-lucide="copy"></i> Copy Apps Script Code</button> and deploy as Web App at <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a>.
                </p>
              </div>
            </div>

            <form id="admin-settings-form" class="admin-form-grid">
              <label class="field-control">
                SMTP Host (e.g. smtp.gmail.com)
                <input type="text" name="smtpHost" value="${escapeAttr(s.smtpHost || "smtp.gmail.com")}" />
              </label>
              <label class="field-control">
                SMTP Port
                <input type="number" name="smtpPort" value="${escapeAttr(s.smtpPort || 587)}" />
              </label>
              <label class="field-control">
                Basic Sender Email ID (Gmail / SMTP)
                <input type="text" name="smtpUser" value="${escapeAttr(s.smtpUser || "raj.man.anusha@gmail.com")}" />
              </label>
              <label class="field-control">
                SMTP Password / Gmail App Password ${s.hasSmtpPass ? "(configured)" : ""}
                <input type="password" name="smtpPass" placeholder="Leave blank to keep current" />
              </label>
              <label class="field-control">
                SMTP From Email
                <input type="text" name="smtpFrom" value="${escapeAttr(s.smtpFrom || "raj.man.anusha@gmail.com")}" />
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
                  Save Settings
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
                <h3>Recent Submissions &amp; Auto-Mail Logs</h3>
                <p>Latest checksheet submissions and mail dispatch events.</p>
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
                  `).join("") || '<tr><td colspan="3" class="muted">No logs recorded yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      `;

      container.querySelector("#admin-refresh-storage-btn")?.addEventListener("click", () => {
        renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
      });

      container.querySelector("#admin-lock-btn")?.addEventListener("click", () => {
        setToken("");
        renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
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
            toastFn?.("Settings saved.");
          }
          renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
        } catch (err) {
          alert(err.message);
        }
      });

      container.querySelector("#admin-flush-outbox-btn")?.addEventListener("click", async () => {
        try {
          const res = await apiFetch("/api/admin/outbox/flush", { method: "POST" });
          alert(`Sent ${res.sentCount} email(s). Failed: ${res.failedCount}. Remaining in outbox: ${res.remainingCount}.`);
          renderAdminPanel(container, escapeHtml, escapeAttr, toastFn);
        } catch (err) {
          alert(err.message);
        }
      });

      container.querySelector("#admin-copy-apps-script-btn")?.addEventListener("click", async () => {
        try {
          const res = await apiFetch("/api/admin/apps-script-code");
          await navigator.clipboard.writeText(res.code || "");
          toastFn?.("Apps Script code copied!");
        } catch {
          alert("Open extras/google-apps-script-mail.gs in the project folder.");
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
      if (error.status === 401 || error.status === 403) {
        setToken("");
        renderAdminUnlockCard(container, escapeHtml, toastFn);
        return;
      }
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
