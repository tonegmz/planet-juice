// Optional text messages through Twilio's REST API. Skipped (not an error) unless these are set in Netlify:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM (a Twilio number, +1734...) or TWILIO_MESSAGING_SERVICE_SID
// Only used for customers who ticked "Text me" at checkout. A text problem never blocks anything.

export const smsConfigured = () =>
  !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID));

export const toE164 = (phone) => {
  const d = String(phone ?? "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+1${d}` : null;
};

export async function sendSms(phone, text) {
  const to = toE164(phone);
  if (!smsConfigured() || !to) return { skipped: true };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const form = new URLSearchParams({ To: to, Body: text });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) form.set("MessagingServiceSid", process.env.TWILIO_MESSAGING_SERVICE_SID);
  else form.set("From", process.env.TWILIO_FROM);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("SMS failed", res.status, (await res.text()).slice(0, 300));
    return { ok: res.ok };
  } catch (err) {
    console.error("SMS error", err?.message);
    return { ok: false };
  }
}
