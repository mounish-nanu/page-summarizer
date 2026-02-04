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

app.post("/summarize", async (req, res) => {
  const { text, title, url } = req.body || {};
  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "Missing or invalid 'text'." });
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

    res.json({ summary });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.listen(8787, () => {
  console.log("Backend running at http://localhost:8787");
});
