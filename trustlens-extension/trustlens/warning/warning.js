// =============================================================
// TrustLens – Warning Page Script
// Reads URL params and populates the warning page
// =============================================================

document.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);

  const originalUrl  = params.get("url")         || "Unknown URL";
  const score        = params.get("score")        || "—";
  const verdict      = params.get("verdict")      || "Malicious";
  const intent       = params.get("intent")       || "Unknown Intent";
  const explanation  = params.get("explanation")  || "This website was flagged by TrustLens AI agents.";

  // Populate fields
  document.getElementById("blockedUrl").textContent     = originalUrl;
  document.getElementById("riskScore").textContent      = score + (score !== "—" ? "/100" : "");
  document.getElementById("verdictDisplay").textContent = verdict;
  document.getElementById("intentDisplay").textContent  = intent;
  document.getElementById("explanationText").textContent = explanation;

  // Color the score by severity
  const scoreEl = document.getElementById("riskScore");
  const s = parseInt(score);
  if (s >= 70)      scoreEl.className = "stat-value danger";
  else if (s >= 40) scoreEl.className = "stat-value warn";
  else              scoreEl.className = "stat-value safe";

  // ── Go Back button ─────────────────────────
  document.getElementById("goBackBtn").addEventListener("click", () => {
    chrome.tabs.goBack?.() || history.back();
    // Fallback: close tab if it was freshly opened
    setTimeout(() => window.close(), 300);
  });

  // ── Continue button ────────────────────────
  document.getElementById("continueBtn").addEventListener("click", () => {
    const confirmed = confirm(
      "⚠️ WARNING\n\nYou are about to visit a website flagged as potentially malicious.\n\nProceed only if you understand the risks.\n\nContinue?"
    );
    if (confirmed) {
      window.location.href = originalUrl;
    }
  });
});
