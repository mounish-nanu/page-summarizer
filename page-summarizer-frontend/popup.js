const statusEl = document.getElementById("status");
const outEl = document.getElementById("output");
const btn = document.getElementById("summarizeBtn");

btn.addEventListener("click", async () => {
  outEl.textContent = "";
  statusEl.textContent = "Reading page…";

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    statusEl.textContent = "No active tab found.";
    return;
  }

  statusEl.textContent = "Extracting content…";

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const article = document.querySelector("article");
      const base = article || document.body;

      const clone = base.cloneNode(true);
      clone.querySelectorAll("script, style, nav, footer, header, aside, noscript")
        .forEach(n => n.remove());

      const text = (clone.innerText || "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      return text.slice(0, 20000);
    }
  });

  const pageText = result || "";
  if (pageText.length < 200) {
    statusEl.textContent = "Not enough readable text found on this page.";
    return;
  }

  statusEl.textContent = "Summarizing…";

  try {
    const resp = await chrome.runtime.sendMessage({
      type: "SUMMARIZE",
      payload: { text: pageText, title: tab.title, url: tab.url }
    });

    if (!resp?.ok) throw new Error(resp?.error || "Unknown error");
    statusEl.textContent = "Done ✅";
    outEl.textContent = resp.summary +
      (typeof resp.remaining === "number"
        ? `\n\nRemaining today: ${resp.remaining}/${resp.limit}`
        : "");
  } catch (e) {
    statusEl.textContent = "Failed ❌";
    outEl.textContent = String(e?.message || e);
  }
});
