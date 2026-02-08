async function getOrCreateInstallId() {
  const key = "installId";

  const stored = await chrome.storage.local.get(key);
  if (stored[key]) return stored[key];

  const newId = crypto.randomUUID();
  await chrome.storage.local.set({ [key]: newId });
  return newId;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg?.type !== "SUMMARIZE") return;

    try {
      const installId = await getOrCreateInstallId();

      const payload = {
          ...msg.payload,
          installId
        };


      const r = await fetch("http://localhost:8787/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!r.ok) {
        const t = await r.text();
        return sendResponse({ ok: false, error: t || `HTTP ${r.status}` });
      }

      const data = await r.json();
      return sendResponse({ ok: true, 
                            summary: data.summary,  
                            remaining: data.remaining, 
                            limit: data.limit });
    } catch (e) {
      return sendResponse({ ok: false, error: String(e?.message || e) });
    }
  })();

  return true;
});
