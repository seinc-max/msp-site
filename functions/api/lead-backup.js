/* Same-site backup for the lead form (board card #191).
   The page calls this only when the HubSpot send fails. It keeps the lead in the
   existing private R2 bucket trueline-relay (binding LEAD_BACKUP), under the
   lead-backup/ folder, so nobody's message is lost. A bucket rule deletes
   anything in lead-backup/ after 30 days.
   No binding means no backup: it answers 503 and the page shows its usual
   "call or email us" message. */
const MAX = { firstname: 100, email: 254, page: 500, gclid: 200 };
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const ALLOWED_HOST = /^(www\.)?truelineit\.com$|\.msp-site\.pages\.dev$|^msp-site\.pages\.dev$/;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export async function onRequestPost({ request, env }) {
  let origin = "";
  try { origin = new URL(request.headers.get("origin") || "").hostname; } catch (_) {}
  if (!ALLOWED_HOST.test(origin)) return json(403, { ok: false, error: "origin" });
  if (!env.LEAD_BACKUP) return json(503, { ok: false, error: "backup not configured" });

  let d;
  try { d = await request.json(); } catch (_) { return json(400, { ok: false, error: "bad json" }); }
  const clean = {};
  for (const k of Object.keys(MAX)) {
    const v = typeof d[k] === "string" ? d[k].trim() : "";
    if (v.length > MAX[k]) return json(400, { ok: false, error: "too long: " + k });
    clean[k] = v;
  }
  if (!clean.firstname || !EMAIL.test(clean.email)) return json(400, { ok: false, error: "name and email needed" });

  const rec = { ...clean, received: new Date().toISOString() };
  const key = "lead-backup/" + rec.received + "-" + crypto.randomUUID() + ".json";
  await env.LEAD_BACKUP.put(key, JSON.stringify(rec), {
    httpMetadata: { contentType: "application/json" },
  });
  return json(200, { ok: true });
}

export async function onRequest() {
  return json(405, { ok: false, error: "POST only" });
}
