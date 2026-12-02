// Phone push for the owner through ntfy (https://ntfy.sh): free, no account.
// Set NTFY_TOPIC to a long random string, then the owner installs the ntfy app and subscribes to it.
// Anyone who knows the topic can read the alerts, so the messages never include names or phone numbers.
// If NTFY_TOPIC isn't set this does nothing. A push problem never blocks an order.

export async function pushOrder({ title, message, priority = "high" }) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return { skipped: true };
  const server = (process.env.NTFY_SERVER || "https://ntfy.sh").replace(/\/$/, "");
  try {
    const res = await fetch(`${server}/${encodeURIComponent(topic)}`, {
      method: "POST",
      headers: { Title: title, Priority: priority, Tags: "bell" },
      body: message,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("Push failed", res.status);
    return { ok: res.ok };
  } catch (err) {
    console.error("Push error", err?.message);
    return { ok: false };
  }
}
