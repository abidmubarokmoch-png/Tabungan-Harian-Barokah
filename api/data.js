const crypto = require("crypto");

const env = re => { const k = Object.keys(process.env).find(n => re.test(n)); return k ? process.env[k] : undefined; };
const DB_URL = env(/KV_REST_API_URL$/) || env(/UPSTASH_REDIS_REST_URL$/);
const DB_TOKEN = env(/KV_REST_API_TOKEN$/) || env(/UPSTASH_REDIS_REST_TOKEN$/);
const PIN = process.env.APP_PIN || "";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function R(...cmd) {
  const r = await fetch(DB_URL, { method: "POST", headers: { Authorization: "Bearer " + DB_TOKEN }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const h = v => crypto.createHash("sha256").update(String(v || "")).digest();

function clean(d) {
  if (!d || typeof d !== "object") return null;
  const amount = +d.amount, target = Math.floor(+d.target);
  if (!DATE.test(d.start) || !(amount >= 0 && amount <= 1e9) || !(target >= 1 && target <= 3650)) return null;
  const log = {};
  for (const [k, v] of Object.entries(d.log || {})) {
    if (DATE.test(k) && v && typeof v === "object") log[k] = { done: !!v.done, note: String(v.note || "").slice(0, 500) };
  }
  return { start: d.start, amount, target, log, u: Number(d.u) || Date.now() };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!DB_URL || !DB_TOKEN) return res.status(500).json({ error: "Database Redis belum terhubung ke project" });
  if (PIN.length < 4) return res.status(500).json({ error: "APP_PIN belum diatur (minimal 4 karakter)" });
  if (!crypto.timingSafeEqual(h(req.headers["x-pin"]), h(PIN))) return res.status(401).json({ error: "PIN salah" });
  try {
    if (req.method === "GET") {
      const raw = await R("GET", "tabungan");
      return res.json({ data: raw ? JSON.parse(raw) : null });
    }
    if (req.method === "PUT") {
      const d = clean((req.body || {}).data);
      if (!d) return res.status(400).json({ error: "Data tidak valid" });
      await R("SET", "tabungan", JSON.stringify(d));
      return res.json({ ok: true });
    }
    res.status(405).end();
  } catch (e) {
    res.status(500).json({ error: "Gagal mengakses database" });
  }
};
