// =============================================================
// TrustLens – Background Service Worker
// Handles URL analysis, badge updates, caching, and messaging
// =============================================================

const API_ENDPOINT = "http://localhost:8000/analyze-url";
const CACHE_TTL_MS  = 10 * 60 * 1000; // 10 minutes
const DEBOUNCE_MS   = 1500;            // Wait 1.5s before firing analysis
const HIGH_RISK_THRESHOLD = 70;

// In-memory cache: { [url]: { result, timestamp } }
const analysisCache = {};

// Debounce map: { [tabId]: timeoutId }
const debounceMap   = {};

// ─────────────────────────────────────────────
// NAVIGATION LISTENER
// Fires when a tab commits to a new URL
// ─────────────────────────────────────────────
chrome.webNavigation.onCommitted.addListener((details) => {
  // Only handle main frame navigations, skip chrome:// and extension pages
  if (details.frameId !== 0) return;
  if (!details.url.startsWith("http://") && !details.url.startsWith("https://")) return;

  const { tabId, url } = details;

  console.log(`[TrustLens] Navigation detected → Tab ${tabId}: ${url}`);

  // Set badge to scanning state
  setBadge(tabId, "...", "#6366f1");

  // Debounce to avoid hammering API on rapid redirects
  if (debounceMap[tabId]) clearTimeout(debounceMap[tabId]);
  debounceMap[tabId] = setTimeout(() => {
    analyzeUrl(url, tabId);
    delete debounceMap[tabId];
  }, DEBOUNCE_MS);
});

// ─────────────────────────────────────────────
// TAB ACTIVATION LISTENER
// Re-display cached badge when switching tabs
// ─────────────────────────────────────────────
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab?.url) return;

  const cached = getCached(tab.url);
  if (cached) {
    applyBadge(tabId, cached.risk_score);
  }
});

// ─────────────────────────────────────────────
// MESSAGE LISTENER
// Receives messages from content.js and popup.js
// ─────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message;

  // Content script detected suspicious signals
  if (type === "PAGE_SIGNALS") {
    console.log(`[TrustLens] Page signals from Tab ${sender.tab?.id}:`, message.signals);
    // Signals are stored for the next analysis call via storage
    if (sender.tab?.url) {
      chrome.storage.session.set({
        [`signals_${sender.tab.id}`]: message.signals
      });
    }
  }

  // Popup requesting fresh analysis
  if (type === "GET_RESULT") {
    const { url, tabId } = message;
    const cached = getCached(url);
    if (cached) {
      console.log(`[TrustLens] Returning cached result for ${url}`);
      sendResponse({ result: cached, fromCache: true });
    } else {
      analyzeUrl(url, tabId).then((result) => {
        sendResponse({ result, fromCache: false });
      });
      return true; // Keep channel open for async response
    }
  }

  // Popup requesting re-scan (bypass cache)
  if (type === "RESCAN") {
    const { url, tabId } = message;
    delete analysisCache[normalizeUrl(url)];
    analyzeUrl(url, tabId).then((result) => {
      sendResponse({ result });
    });
    return true;
  }
});

// ─────────────────────────────────────────────
// CORE ANALYSIS FUNCTION
// ─────────────────────────────────────────────
async function analyzeUrl(url, tabId) {
  const key = normalizeUrl(url);

  // Check cache first
  const cached = getCached(url);
  if (cached) {
    console.log(`[TrustLens] Cache hit for ${url}`);
    applyBadge(tabId, cached.risk_score);
    return cached;
  }

  console.log(`[TrustLens] Sending to API: ${url}`);

  // Pull any page signals captured by content.js
  const signalData = await chrome.storage.session.get(`signals_${tabId}`);
  const signals = signalData[`signals_${tabId}`] || {};

  let result;
  try {
    const response = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, signals }),
      signal: AbortSignal.timeout(10000) // 10s timeout
    });

    if (!response.ok) throw new Error(`API returned ${response.status}`);
    result = await response.json();
    console.log(`[TrustLens] API result for ${url}:`, result);

  } catch (err) {
    console.warn(`[TrustLens] API error for ${url}:`, err.message);
    result = buildErrorResult(url, err.message);
  }

  // Cache the result
  analysisCache[key] = { result, timestamp: Date.now() };

  // Persist to chrome.storage.local for popup to read
  await chrome.storage.local.set({ [`result_${key}`]: result });

  // Update badge
  applyBadge(tabId, result.risk_score);

  // Inject warning page if high-risk
  if (result.risk_score >= HIGH_RISK_THRESHOLD && result.verdict !== "Error") {
    injectWarningPage(tabId, url, result);
  }

  return result;
}

// ─────────────────────────────────────────────
// WARNING PAGE INJECTION
// Redirects the tab to the warning overlay
// ─────────────────────────────────────────────
function injectWarningPage(tabId, originalUrl, result) {
  const warningUrl = chrome.runtime.getURL("warning/warning.html");
  const params = new URLSearchParams({
    url: originalUrl,
    score: result.risk_score,
    verdict: result.verdict,
    intent: result.intent || "",
    explanation: result.explanation || ""
  });

  chrome.tabs.update(tabId, { url: `${warningUrl}?${params.toString()}` });
  console.log(`[TrustLens] Warning page injected for Tab ${tabId}`);
}

// ─────────────────────────────────────────────
// BADGE HELPERS
// ─────────────────────────────────────────────
function applyBadge(tabId, riskScore) {
  const { color, label } = getBadgeStyle(riskScore);
  setBadge(tabId, label, color);
}

function setBadge(tabId, text, color) {
  chrome.action.setBadgeText({ tabId, text: String(text) });
  chrome.action.setBadgeBackgroundColor({ tabId, color });
}

function getBadgeStyle(score) {
  if (score === null || score === undefined) return { color: "#6b7280", label: "?" };
  if (score >= HIGH_RISK_THRESHOLD) return { color: "#ef4444", label: String(score) };
  if (score >= 40)                  return { color: "#f59e0b", label: String(score) };
  return                                   { color: "#22c55e", label: String(score) };
}

// ─────────────────────────────────────────────
// CACHE HELPERS
// ─────────────────────────────────────────────
function getCached(url) {
  const key   = normalizeUrl(url);
  const entry = analysisCache[key];
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    delete analysisCache[key];
    return null;
  }
  return entry.result;
}

function normalizeUrl(url) {
  try {
    const u = new URL(url);
    // Strip trailing slash and fragments for consistent caching
    return `${u.origin}${u.pathname}`.replace(/\/$/, "");
  } catch {
    return url;
  }
}

// ─────────────────────────────────────────────
// ERROR RESULT BUILDER
// Returns a safe fallback when the API is down
// ─────────────────────────────────────────────
function buildErrorResult(url, errorMsg) {
  return {
    risk_score: null,
    verdict: "Error",
    intent: "Unable to analyze",
    explanation: `TrustLens could not reach the analysis backend. ${errorMsg}`,
    agents: {
      url_agent: "Unavailable",
      domain_agent: "Unavailable",
      ssl_agent: "Unavailable",
      content_agent: "Unavailable"
    }
  };
}
