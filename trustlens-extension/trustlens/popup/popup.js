// =============================================================
// TrustLens – Popup Script
// Renders the security dashboard for the active tab
// =============================================================

const ARC_LENGTH = 173; // SVG arc path length in px

// Loading messages to cycle through
const LOADING_MESSAGES = [
  "Inspecting URL structure...",
  "Checking domain reputation...",
  "Verifying SSL certificate...",
  "Analyzing page content...",
  "Consulting AI agents..."
];

let loadingInterval = null;

// ─────────────────────────────────────────────
// INIT – Runs when popup opens
// ─────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.url || !tab.url.startsWith("http")) {
    showError("No scannable page is open.");
    return;
  }

  // Show URL in header
  displayUrl(tab.url);

  // Show loading state immediately
  showLoading();

  // Request result from background
  chrome.runtime.sendMessage(
    { type: "GET_RESULT", url: tab.url, tabId: tab.id },
    (response) => {
      if (chrome.runtime.lastError) {
        showError("Extension error: " + chrome.runtime.lastError.message);
        return;
      }
      if (!response?.result) {
        showError("No analysis result returned.");
        return;
      }
      renderResult(response.result);
    }
  );

  // Re-scan button
  document.getElementById("rescanBtn").addEventListener("click", () => {
    showLoading();
    chrome.runtime.sendMessage(
      { type: "RESCAN", url: tab.url, tabId: tab.id },
      (response) => {
        if (response?.result) renderResult(response.result);
        else showError("Re-scan failed.");
      }
    );
  });
});

// ─────────────────────────────────────────────
// DISPLAY URL
// ─────────────────────────────────────────────
function displayUrl(url) {
  const el = document.getElementById("urlDisplay");
  try {
    const u = new URL(url);
    el.textContent = u.hostname + u.pathname.slice(0, 30);
    el.title = url;
  } catch {
    el.textContent = url.slice(0, 50);
  }
}

// ─────────────────────────────────────────────
// SHOW LOADING STATE
// ─────────────────────────────────────────────
function showLoading() {
  document.getElementById("loadingState").classList.remove("hidden");
  document.getElementById("resultState").classList.add("hidden");
  document.getElementById("errorState").classList.add("hidden");

  let i = 0;
  const subEl = document.getElementById("loadingSubText");
  subEl.textContent = LOADING_MESSAGES[0];

  clearInterval(loadingInterval);
  loadingInterval = setInterval(() => {
    i = (i + 1) % LOADING_MESSAGES.length;
    subEl.textContent = LOADING_MESSAGES[i];
  }, 900);
}

// ─────────────────────────────────────────────
// RENDER RESULT
// ─────────────────────────────────────────────
function renderResult(result) {
  clearInterval(loadingInterval);

  document.getElementById("loadingState").classList.add("hidden");
  document.getElementById("errorState").classList.add("hidden");
  document.getElementById("resultState").classList.remove("hidden");

  const score   = result.risk_score;
  const verdict = result.verdict || "Unknown";

  // ── Risk Score Arc ──────────────────────────
  const arcEl = document.getElementById("arcFill");
  const scoreEl = document.getElementById("riskScore");

  if (score !== null && score !== undefined) {
    scoreEl.textContent = score;
    const fraction = Math.min(score / 100, 1);
    const dashLen  = fraction * ARC_LENGTH;
    arcEl.style.strokeDasharray = `${dashLen} ${ARC_LENGTH}`;
    arcEl.style.stroke = scoreToColor(score);
    scoreEl.style.color = scoreToColor(score);
  } else {
    scoreEl.textContent = "N/A";
    arcEl.style.strokeDasharray = "0 173";
  }

  // ── Verdict Pill ────────────────────────────
  const pill = document.getElementById("verdictPill");
  const verdictText = document.getElementById("verdictText");
  const verdictIcon = document.getElementById("verdictIcon");

  pill.className = "verdict-pill";
  verdictText.textContent = verdict;

  if (verdict === "Safe") {
    pill.classList.add("safe");
    verdictIcon.textContent = "✓";
  } else if (verdict === "Suspicious") {
    pill.classList.add("warn");
    verdictIcon.textContent = "⚠";
  } else if (verdict === "Malicious") {
    pill.classList.add("danger");
    verdictIcon.textContent = "✕";
  } else {
    verdictIcon.textContent = "●";
  }

  // ── Intent & Explanation ────────────────────
  document.getElementById("intentText").textContent =
    result.intent || "—";
  document.getElementById("explanationText").textContent =
    result.explanation || "No additional details available.";

  // ── Agent Cards ─────────────────────────────
  const agents = result.agents || {};
  setAgentCard("agent-url",     agents.url_agent     || "No data", score);
  setAgentCard("agent-domain",  agents.domain_agent  || "No data", score);
  setAgentCard("agent-ssl",     agents.ssl_agent     || "No data", score);
  setAgentCard("agent-content", agents.content_agent || "No data", score);
}

// ─────────────────────────────────────────────
// SET AGENT CARD
// Colors the card based on text sentiment
// ─────────────────────────────────────────────
function setAgentCard(cardId, text, overallScore) {
  const card   = document.getElementById(cardId);
  const textEl = document.getElementById(`${cardId}-text`);
  textEl.textContent = text;

  card.className = "agent-card"; // reset

  const lower = text.toLowerCase();
  if (
    lower.includes("suspicious") ||
    lower.includes("fake") ||
    lower.includes("self-signed") ||
    lower.includes("phish") ||
    lower.includes("malicious") ||
    lower.includes("detected")
  ) {
    card.classList.add("flagged");
  } else if (
    lower.includes("recent") ||
    lower.includes("short") ||
    lower.includes("warning") ||
    lower.includes("unusual")
  ) {
    card.classList.add("warning");
  } else if (
    lower.includes("valid") ||
    lower.includes("clean") ||
    lower.includes("safe") ||
    lower.includes("trusted")
  ) {
    card.classList.add("clean");
  }
}

// ─────────────────────────────────────────────
// SHOW ERROR STATE
// ─────────────────────────────────────────────
function showError(message) {
  clearInterval(loadingInterval);
  document.getElementById("loadingState").classList.add("hidden");
  document.getElementById("resultState").classList.add("hidden");
  const errEl = document.getElementById("errorState");
  errEl.classList.remove("hidden");
  if (message) {
    errEl.querySelector(".error-sub").textContent = message;
  }
}

// ─────────────────────────────────────────────
// UTILITY
// ─────────────────────────────────────────────
function scoreToColor(score) {
  if (score >= 70) return "#ef4444";
  if (score >= 40) return "#f59e0b";
  return "#22c55e";
}
