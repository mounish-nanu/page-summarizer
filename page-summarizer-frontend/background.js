chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg?.type !== "SUMMARIZE") return;

    try {
      const r = await fetch("http://localhost:8787/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msg.payload || {})
      });

      if (!r.ok) {
        const t = await r.text();
        return sendResponse({ ok: false, error: t || `HTTP ${r.status}` });
      }

      const data = await r.json();
      return sendResponse({ ok: true, summary: data.summary });
    } catch (e) {
      return sendResponse({ ok: false, error: String(e?.message || e) });
    }
  })();

  return true;
});
