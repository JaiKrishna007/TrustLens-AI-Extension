# TrustLens – AI Multi-Agent Malicious Website Detector

A production-grade Chrome Extension that detects malicious, phishing, and scam websites in real time using a multi-agent AI analysis backend.

---

## Folder Structure

```
trustlens-extension/
├── manifest.json         # Chrome Extension Manifest V3 config
├── background.js         # Service worker: analysis, caching, badge, warning
├── content.js            # Page signal detection (forms, iframes, scripts)
├── popup/
│   ├── popup.html        # Popup dashboard UI
│   ├── popup.css         # Dark cybersecurity theme
│   └── popup.js          # Popup logic and result rendering
├── warning/
│   ├── warning.html      # Full-page malicious site warning
│   ├── warning.css       # Warning page styles
│   └── warning.js        # Warning page logic (go back / continue)
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```

---

## How It Works

### 1. Navigation Detection
`background.js` listens to `webNavigation.onCommitted`. When the user opens a new tab or navigates, the URL is debounced (1.5s) and sent to the backend API.

### 2. Page Signal Collection
`content.js` runs on every page and detects:
- Login forms and password fields
- Hidden iframes (clickjacking indicators)
- External form action targets
- Obfuscated/eval-based scripts
- Suspicious cross-domain links

These signals are included in the API request body.

### 3. AI Analysis
The background worker sends a POST to `http://localhost:8000/analyze-url` and receives a structured result with risk score, verdict, intent, explanation, and per-agent findings.

### 4. Badge Update
The toolbar badge shows the risk score (0–100) in color:
- 🟢 Green (0–39) = Safe
- 🟡 Yellow (40–69) = Suspicious
- 🔴 Red (70–100) = Malicious

### 5. Warning Page
If `risk_score >= 70`, the tab is redirected to the TrustLens warning page with a "Go Back" button and a guarded "Proceed Anyway" option.

### 6. Popup Dashboard
Clicking the extension icon shows:
- Animated risk arc meter (0–100)
- Verdict pill with color coding
- Detected intent and AI explanation
- Per-agent result cards (URL, Domain, SSL, Content)

### 7. Caching & Debouncing
- Results are cached for 10 minutes to reduce API calls
- Navigation events are debounced 1.5s to prevent flood on redirects

---

## Installation (Chrome Developer Mode)

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer Mode** (top right toggle)
3. Click **"Load unpacked"**
4. Select the `trustlens-extension/` folder
5. The TrustLens shield icon will appear in your toolbar

---

## Backend API

Start your backend server at `http://localhost:8000`.

### Expected Request
```http
POST /analyze-url
Content-Type: application/json

{
  "url": "https://example.com",
  "signals": {
    "hasLoginForm": true,
    "hasPasswordField": true,
    "hasHiddenIframes": false,
    ...
  }
}
```

### Expected Response
```json
{
  "risk_score": 82,
  "verdict": "Malicious",
  "intent": "Credential Phishing",
  "explanation": "The website mimics a banking login page...",
  "agents": {
    "url_agent": "Suspicious typosquatting detected",
    "domain_agent": "Domain age: 2 days",
    "ssl_agent": "Self-signed certificate",
    "content_agent": "Fake login form detected"
  }
}
```

**Verdict values:** `"Safe"` | `"Suspicious"` | `"Malicious"`

---

## Testing Without a Backend

To test the popup and warning page without a live API:

1. Open `background.js`
2. Find the `analyzeUrl` function
3. Temporarily replace the `fetch` call with a mock result:

```js
result = {
  risk_score: 85,
  verdict: "Malicious",
  intent: "Credential Phishing",
  explanation: "Mock: This is a test malicious site.",
  agents: {
    url_agent: "Suspicious typosquatting detected",
    domain_agent: "Domain age: 2 days",
    ssl_agent: "Self-signed certificate",
    content_agent: "Fake login form detected"
  }
};
```

---

## Future Improvements

- **Allowlist/blocklist**: Let users mark sites as trusted or always-block
- **Notification alerts**: `chrome.notifications` API for background detections
- **History log**: Store analysis history in `chrome.storage.local`
- **Sync settings**: Use `chrome.storage.sync` for cross-device preferences
- **Report false positives**: One-click feedback to backend
- **HTTPS-only mode**: Warn on plain HTTP sites automatically
- **Extension options page**: Let users configure API endpoint, threshold, etc.
- **Multi-language support**: Localize UI via `_locales/`
