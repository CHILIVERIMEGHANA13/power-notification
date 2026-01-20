// utils/sendSMS.js
// SMS sender with Twilio + safe mock mode.
// - Mock mode (default) logs to console
// - Live mode when TWILIO_ACTIVE=true
// - Normalizes phone numbers to E.164 (defaults to India +91)

require("dotenv").config();


const ACTIVE = String(process.env.TWILIO_ACTIVE).toLowerCase() === "true";
const DEFAULT_COUNTRY = (process.env.TWILIO_DEFAULT_COUNTRY || "IN").toUpperCase();

let client = null;
if (ACTIVE) {
  const twilio = require("twilio");
  const sid = process.env.TWILIO_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) {
    console.warn("⚠️  TWILIO_ACTIVE=true but SID/TOKEN missing. Falling back to mock.");
  } else {
    client = twilio(sid, token);
  }
}

/**
 * Normalize a phone number to E.164.
 * - If it starts with '+', assume it's already E.164.
 * - If it's 10 digits and country IN, prefix +91 (default).
 * - If it's 10 digits and country US, prefix +1.
 * - Else, try best-effort: add '+' if missing and looks like country+number.
 */
function normalizePhone(raw, country = DEFAULT_COUNTRY) {
  if (!raw) return null;
  const trimmed = String(raw).trim();

  if (trimmed.startsWith("+")) return trimmed;

  // remove non-digits
  const digits = trimmed.replace(/\D/g, "");

  if (country === "IN") {
    // Handle leading 0, 10-digit typical mobile
    const d = digits.replace(/^0+/, "");
    if (d.length === 10) return `+91${d}`;
    if (d.length === 12 && d.startsWith("91")) return `+${d}`;
  }

  if (country === "US") {
    const d = digits.replace(/^1/, ""); // tolerate leading 1
    if (d.length === 10) return `+1${d}`;
    if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  }

  // Fallback: if it already looks like CC+number without '+'
  if (/^\d{11,15}$/.test(digits)) return `+${digits}`;

  return null;
}

/**
 * Send an SMS.
 * @param {string} phone - recipient (can be 10-digit IN, or full E.164)
 * @param {string} message - text to send
 * @param {object} [opts] - { country?: 'IN' | 'US', from?: string }
 * @returns {Promise<{status:string, sid?:string, error?:string}>}
 */
async function sendSMS(phone, message, opts = {}) {
  const country = (opts.country || DEFAULT_COUNTRY).toUpperCase();
  const from = opts.from || process.env.TWILIO_FROM;

  // Basic guards
  if (!phone) return { status: "error", error: "Missing phone" };
  if (!message) return { status: "error", error: "Missing message" };

  const to = normalizePhone(phone, country);
  if (!to) {
    console.error("❌ SMS normalize error. Raw phone:", phone, "country:", country);
    return { status: "error", error: "Invalid phone number format" };
  }

  // Mock mode or missing client/from → log only
  if (!ACTIVE || !client || !from) {
    console.log(`📩 [Mock SMS] to=${to} from=${from || "(mock-from)"} :: ${message}`);
    return { status: "mock", to, message };
  }

  try {
    const res = await client.messages.create({
      to,
      from,
      body: message,
    });
    console.log(`✅ SMS sent SID=${res.sid} to=${to}`);
    return { status: "sent", sid: res.sid };
  } catch (err) {
    // Common Twilio trial errors: unverified number, invalid from, geo restrictions, etc.
    console.error("❌ Twilio SMS error:", err && (err.message || err));
    return { status: "error", error: err && (err.message || String(err)) };
  }
}

module.exports = sendSMS;
