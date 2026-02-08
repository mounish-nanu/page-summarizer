import express from "express";

const app = express();
app.use(express.json({ limit: "2mb" }));

// CORS so the extension can call your backend
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// #####################################

const DAILY_LIMIT = 5;

// Map<installId, { date: "YYYY-MM-DD", count: number }>
const usageByInstall = new Map();

function todayKey() {
  // server timezone; fine for now. Later you can use user timezone if needed.
  return new Date().toISOString().slice(0, 10);
}

function checkAndIncrementUsage(installId) {
  const today = todayKey();
  const entry = usageByInstall.get(installId);

  if (!entry || entry.date !== today) {
    usageByInstall.set(installId, { date: today, count: 1 });
    return { allowed: true, remaining: DAILY_LIMIT - 1 };
  }

  if (entry.count >= DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }

  entry.count += 1;
  usageByInstall.set(installId, entry);
  return { allowed: true, remaining: DAILY_LIMIT - entry.count };
}

// ########################################

app.post("/summarize", async (req, res) => {
  const { text, title, url, installId } = req.body || {};
  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "Missing or invalid 'text'." });
  }

  if (!installId || typeof installId !== "string") {
  return res.status(400).json({ error: "Missing or invalid 'installId'." });
  }

  const usage = checkAndIncrementUsage(installId);

  if (!usage.allowed) {
    return res.status(429).json({
      error: `Daily limit reached (max ${DAILY_LIMIT} summaries per day).`,
      limit: DAILY_LIMIT,
      remaining: usage.remaining
    });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "OPENAI_API_KEY is not set in environment." });
  }

  // Safety limit to keep requests small
  const clipped = text.slice(0, 20000);

  try {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        input: [
          {
            role: "system",
            content:
              "Summarize the webpage for a human in simple language. Use bullets. Avoid jargon. " +
              "Do not invent facts; if unclear, say so."
          },
          {
            role: "user",
            content:
              `Title: ${title || ""}\nURL: ${url || ""}\n\n` +
              `Webpage text:\n${clipped}\n\n` +
              "Return:\n1) 5 bullet summary\n2) Key terms (max 6)\n3) One-line takeaway"
          }
        ]
      })
    });

    if (!r.ok) {
      const errText = await r.text();
      return res.status(r.status).json({ error: errText || `HTTP ${r.status}` });
    }

    const data = await r.json();
    const summary =
      data?.output?.[0]?.content?.map(c => c?.text).filter(Boolean).join("\n") ||
      "No summary returned.";

    res.json({ summary, remaining: usage.remaining, limit: DAILY_LIMIT });
  } catch (e) {
    const remain = usageByInstall.get(installId);
    remain.count -= 1
    usageByInstall.set(installId,remain)
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.listen(8787, () => {
  console.log("Backend running at http://localhost:8787");
});
