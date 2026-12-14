const crypto = require("crypto");
const {
  normalizeMobile,
  hashSecret,
  verifySecret,
  appendAuditLog,
  saveStore
} = require("./store");

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const pendingOtps = new Map();

function maskMobile(mobile) {
  const str = String(mobile || "");
  if (str.length <= 4) return str;
  return `${str.slice(0, Math.min(4, str.length - 4))}${"*".repeat(Math.max(2, str.length - 7))}${str.slice(-3)}`;
}

function findAuthorizedUser(store, identifier) {
  const raw = String(identifier || "").trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const normalizedDigits = normalizeMobile(raw).replace(/\D/g, "");

  return store.users.find((user) => {
    if (String(user.username || "").trim().toLowerCase() === lower) return true;
    const userDigits = normalizeMobile(user.mobile).replace(/\D/g, "");
    if (!normalizedDigits || !userDigits) return false;
    if (userDigits === normalizedDigits) return true;
    // Match last 9 digits for local vs international format (e.g. 077... vs +25677...)
    return userDigits.length >= 9 && normalizedDigits.length >= 9 && userDigits.slice(-9) === normalizedDigits.slice(-9);
  }) || null;
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    mobile: user.mobile,
    maskedMobile: maskMobile(user.mobile),
    role: user.role,
    active: Boolean(user.active),
    createdAt: user.createdAt,
    createdBy: user.createdBy,
    lastLoginAt: user.lastLoginAt
  };
}

function signToken(user, secret) {
  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  return `${payloadB64}.${sig}`;
}

function verifyToken(token, store) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  const expectedSig = crypto.createHmac("sha256", store.tokenSecret).update(payloadB64).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() > payload.exp) return null;
    const user = store.users.find((candidate) => candidate.id === payload.sub && candidate.active);
    return user || null;
  } catch {
    return null;
  }
}

async function dispatchSmsOtp(user, otp, settings) {
  const message = `Your Civil Checksheet Studio OTP is ${otp}. Valid for 5 minutes. Do not share this code.`;
  const provider = (settings.smsProvider || "demo").toLowerCase();

  if (provider === "africastalking" && settings.africasTalkingUsername && settings.africasTalkingApiKey) {
    const body = new URLSearchParams({
      username: settings.africasTalkingUsername,
      to: user.mobile,
      message,
      ...(settings.africasTalkingSenderId ? { from: settings.africasTalkingSenderId } : {})
    });
    const endpoint = settings.africasTalkingUsername === "sandbox"
      ? "https://api.sandbox.africastalking.com/version1/messaging"
      : "https://api.africastalking.com/version1/messaging";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        apiKey: settings.africasTalkingApiKey
      },
      body: body.toString()
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Africa's Talking SMS failed (${response.status}): ${text}`);
    }
    return { provider: "africastalking", delivered: true };
  }

  if (provider === "twilio" && settings.twilioAccountSid && settings.twilioAuthToken && settings.twilioFromNumber) {
    const auth = Buffer.from(`${settings.twilioAccountSid}:${settings.twilioAuthToken}`).toString("base64");
    const body = new URLSearchParams({
      To: user.mobile,
      From: settings.twilioFromNumber,
      Body: message
    });
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(settings.twilioAccountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: body.toString()
      }
    );
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Twilio SMS failed (${response.status}): ${text}`);
    }
    return { provider: "twilio", delivered: true };
  }

  if (provider === "webhook" && settings.smsWebhookUrl) {
    const response = await fetch(settings.smsWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: user.mobile, username: user.username, fullName: user.fullName, otp, message })
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`SMS webhook failed (${response.status}): ${text}`);
    }
    return { provider: "webhook", delivered: true };
  }

  console.log(`[OTP-DEMO] User=${user.username} Mobile=${user.mobile} OTP=${otp}`);
  return { provider: "demo", delivered: true, sandboxOtp: otp };
}

async function requestOtpForUser(store, identifier) {
  const user = findAuthorizedUser(store, identifier);
  if (!user) {
    appendAuditLog(store, {
      type: "otp_denied",
      identifier: String(identifier || "").trim(),
      reason: "User not registered by Admin"
    });
    saveStore(store);
    return {
      ok: false,
      status: 403,
      error: "Access denied. Only usernames or mobile numbers added by Admin can access this app."
    };
  }
  if (!user.active) {
    return {
      ok: false,
      status: 403,
      error: "This user account has been disabled by Admin."
    };
  }
  if (store.settings?.requireOtpForUsers === false) {
    user.lastLoginAt = new Date().toISOString();
    appendAuditLog(store, {
      type: "login_easy_registered",
      username: user.username,
      role: user.role
    });
    saveStore(store);
    const token = signToken(user, store.tokenSecret);
    return {
      ok: true,
      status: 200,
      directLogin: true,
      token,
      user: sanitizeUser(user)
    };
  }
  if (!user.mobile) {
    return {
      ok: false,
      status: 400,
      error: "No mobile number is registered for this account. Ask Admin to update your mobile number (or use Admin PIN if you are Admin)."
    };
  }

  const existing = pendingOtps.get(user.id);
  if (existing && Date.now() - existing.createdAt < OTP_COOLDOWN_MS) {
    const waitSeconds = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - existing.createdAt)) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Please wait ${waitSeconds}s before requesting another OTP.`
    };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const delivery = await dispatchSmsOtp(user, otp, store.settings);
  pendingOtps.set(user.id, {
    otpHash: hashSecret(otp),
    createdAt: Date.now(),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0
  });

  appendAuditLog(store, {
    type: "otp_sent",
    username: user.username,
    mobile: maskMobile(user.mobile),
    provider: delivery.provider
  });
  saveStore(store);

  return {
    ok: true,
    status: 200,
    username: user.username,
    fullName: user.fullName,
    maskedMobile: maskMobile(user.mobile),
    provider: delivery.provider,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    ...(delivery.sandboxOtp ? { sandboxOtp: delivery.sandboxOtp } : {})
  };
}

function verifyOtpForUser(store, identifier, otp) {
  const user = findAuthorizedUser(store, identifier);
  if (!user || !user.active) {
    return { ok: false, status: 403, error: "Access denied. User is not authorized." };
  }
  const record = pendingOtps.get(user.id);
  if (!record) {
    return { ok: false, status: 400, error: "No active OTP found. Please request a new OTP." };
  }
  if (Date.now() > record.expiresAt) {
    pendingOtps.delete(user.id);
    return { ok: false, status: 400, error: "OTP has expired. Please request a new OTP." };
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    pendingOtps.delete(user.id);
    return { ok: false, status: 429, error: "Too many invalid OTP attempts. Please request a new OTP." };
  }
  record.attempts += 1;
  if (!verifySecret(String(otp || "").trim(), record.otpHash)) {
    return { ok: false, status: 401, error: "Invalid OTP code. Please check and try again." };
  }

  pendingOtps.delete(user.id);
  user.lastLoginAt = new Date().toISOString();
  appendAuditLog(store, {
    type: "login_otp",
    username: user.username,
    role: user.role
  });
  saveStore(store);

  const token = signToken(user, store.tokenSecret);
  return { ok: true, status: 200, token, user: sanitizeUser(user) };
}

function loginAdminWithPin(store, identifier, pin) {
  const user = findAuthorizedUser(store, identifier);
  if (!user || user.role !== "admin" || !user.active) {
    return { ok: false, status: 403, error: "Admin account not found or disabled." };
  }
  if (!verifySecret(String(pin || "").trim(), user.adminPinHash)) {
    appendAuditLog(store, {
      type: "admin_pin_failed",
      username: user.username
    });
    saveStore(store);
    return { ok: false, status: 401, error: "Incorrect Admin PIN." };
  }
  user.lastLoginAt = new Date().toISOString();
  appendAuditLog(store, {
    type: "login_admin_pin",
    username: user.username
  });
  saveStore(store);

  const token = signToken(user, store.tokenSecret);
  return { ok: true, status: 200, token, user: sanitizeUser(user) };
}

module.exports = {
  maskMobile,
  findAuthorizedUser,
  sanitizeUser,
  verifyToken,
  requestOtpForUser,
  verifyOtpForUser,
  loginAdminWithPin
};
