// =============================================================
// TrustLens – Content Script
// Runs on every page. Detects suspicious signals and reports
// them to the background service worker for richer analysis.
// =============================================================

(function () {
  "use strict";

  // Avoid double-injection in SPAs
  if (window.__trustlens_injected) return;
  window.__trustlens_injected = true;

  console.log("[TrustLens Content] Scanning page signals...");

  // ── Run detection after DOM is ready ──────────────────────
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", detectAndReport);
  } else {
    detectAndReport();
  }

  // Also observe DOM mutations for SPAs that load content dynamically
  const observer = new MutationObserver(debounce(detectAndReport, 1500));
  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true
  });

  // ─────────────────────────────────────────────
  // MAIN DETECTION FUNCTION
  // ─────────────────────────────────────────────
  function detectAndReport() {
    const signals = {
      hasLoginForm:         detectLoginForm(),
      hasHiddenIframes:     detectHiddenIframes(),
      hasSuspiciousLinks:   detectSuspiciousLinks(),
      hasObfuscatedScripts: detectObfuscatedScripts(),
      hasPasswordField:     detectPasswordField(),
      externalFormAction:   detectExternalFormAction(),
      pageTitle:            document.title,
      metaDescription:      getMetaDescription(),
      linkCount:            document.querySelectorAll("a").length,
      scriptCount:          document.querySelectorAll("script").length
    };

    console.log("[TrustLens Content] Signals detected:", signals);

    // Send to background worker
    chrome.runtime.sendMessage({ type: "PAGE_SIGNALS", signals });
  }

  // ─────────────────────────────────────────────
  // DETECTORS
  // ─────────────────────────────────────────────

  /** Checks for standard login form patterns */
  function detectLoginForm() {
    const inputs = document.querySelectorAll('input[type="email"], input[name*="email"], input[name*="user"], input[name*="login"]');
    return inputs.length > 0;
  }

  /** Checks for password input fields */
  function detectPasswordField() {
    return document.querySelectorAll('input[type="password"]').length > 0;
  }

  /** Looks for hidden iframes – common in clickjacking */
  function detectHiddenIframes() {
    const iframes = document.querySelectorAll("iframe");
    for (const iframe of iframes) {
      const style = window.getComputedStyle(iframe);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        parseInt(style.width) === 0 ||
        parseInt(style.height) === 0
      ) {
        return true;
      }
    }
    return false;
  }

  /** Detects links pointing to clearly different domains */
  function detectSuspiciousLinks() {
    const currentHost = location.hostname;
    const links = document.querySelectorAll("a[href]");
    let suspiciousCount = 0;
    for (const link of links) {
      try {
        const href = new URL(link.href);
        if (href.hostname && href.hostname !== currentHost &&
            href.hostname.includes(currentHost.split(".").slice(-2).join("."))) {
          suspiciousCount++;
        }
      } catch { /* ignore invalid hrefs */ }
    }
    return suspiciousCount > 3;
  }

  /** Detects heavily obfuscated inline scripts */
  function detectObfuscatedScripts() {
    const scripts = document.querySelectorAll("script:not([src])");
    for (const script of scripts) {
      const content = script.textContent || "";
      // Check for eval, base64 blobs, or excessive escape sequences
      if (
        /eval\s*\(/.test(content) ||
        /atob\s*\(/.test(content) ||
        (content.match(/\\x[0-9a-f]{2}/gi) || []).length > 20
      ) {
        return true;
      }
    }
    return false;
  }

  /** Checks if a form submits data to an external domain */
  function detectExternalFormAction() {
    const forms = document.querySelectorAll("form[action]");
    const currentHost = location.hostname;
    for (const form of forms) {
      try {
        const action = new URL(form.action, location.href);
        if (action.hostname && action.hostname !== currentHost) {
          return action.hostname;
        }
      } catch { /* ignore */ }
    }
    return null;
  }

  /** Extracts the meta description tag content */
  function getMetaDescription() {
    const meta = document.querySelector('meta[name="description"]');
    return meta ? meta.content.slice(0, 200) : null;
  }

  // ─────────────────────────────────────────────
  // UTILITY: Simple debounce
  // ─────────────────────────────────────────────
  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }
})();
