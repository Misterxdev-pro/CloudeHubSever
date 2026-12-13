const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// ဖတ်ခွင့်ပေးမယ့် query များသာ (read-only)
const QUERIES = {
  update: "UPDATE?select=*&order=id.asc&limit=1",
  post: "POST?select=*&order=id.asc",
  postch: "POSTCH?select=*&order=id.asc",
  maintenance: 'MAINTENANCE?select="Reason","ExpireTime","Active"&limit=1',
};

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "method not allowed" });
  }
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return res.status(500).json({ error: "server not configured" });
  }

  const name = String(req.query.q || "");
  let path = QUERIES[name];
  let cache = "s-maxage=15, stale-while-revalidate=30";

  if (name === "ban") {
    const uid = String(req.query.uid || "");
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(uid)) {
      return res.status(400).json({ error: "bad uid" });
    }
    path = `LOGIN?"Uid"=eq.${uid}&select="Uid","Ban"`;
    cache = "no-store";
  }

  if (!path) {
    return res.status(400).json({ error: "unknown query" });
  }

  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
      },
    });
    const text = await r.text();
    res
      .status(r.status)
      .setHeader("Content-Type", "application/json")
      .setHeader("Cache-Control", cache)
      .send(text);
  } catch (e) {
    res.status(502).json({ error: "upstream error" });
  }
};
