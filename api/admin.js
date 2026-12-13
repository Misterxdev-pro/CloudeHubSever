const crypto = require("crypto");

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_KEY = process.env.ADMIN_KEY;

// ခွင့်ပြုထားတဲ့ function များသာ ခေါ်လို့ရမယ်
const ALLOWED = new Set([
  "admin_customer_delete", "admin_customer_get", "admin_customer_list",
  "admin_customer_messages", "admin_customer_reply", "admin_delete_post",
  "admin_delete_redeem", "admin_redeem_list", "admin_redeem_stats", "admin_set_ban",
  "admin_set_maintenance", "admin_set_premium", "admin_set_update",
  "admin_update_post", "admin_update_redeem", "admin_user_list",
  "create_post", "create_postch", "create_redeem",
]);

// IP တစ်ခုချင်းစီ key မှားတာ ကန့်သတ် (15 မိနစ်အတွင်း ၁၀ ကြိမ်)
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 10;

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "method not allowed" });
  }

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const now = Date.now();
  const rec = fails.get(ip) || { n: 0, t: now };
  if (now - rec.t > WINDOW) { rec.n = 0; rec.t = now; }
  if (rec.n >= MAX_FAILS) {
    return res.status(429).json({ error: "too many attempts" });
  }

  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch (e) {
    return res.status(400).json({ error: "bad json" });
  }
  const { key, action, params } = body;

  if (!safeEqual(key, ADMIN_KEY)) {
    rec.n += 1;
    fails.set(ip, rec);
    return res.status(401).json({ error: "unauthorized" });
  }

  if (!ALLOWED.has(action)) {
    return res.status(400).json({ error: "unknown action" });
  }

  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
      },
      body: JSON.stringify({ ...(params || {}), p_admin_key: ADMIN_KEY }),
    });
    const text = await r.text();
    res.status(r.status).setHeader("Content-Type", "application/json").send(text);
  } catch (e) {
    res.status(502).json({ error: "upstream error" });
  }
};
