# TrustLens – AI Website Security

TrustLens is a Chrome extension that provides real-time AI-powered malicious website detection using multi-agent analysis. It consists of a frontend Chrome extension and a backend Python server powered by Google's Gemini AI.

## Project Structure

*   **`trustlens-extension/server.py`**: The backend API server (built with FastAPI) that connects to Google's Gemini API to analyze URLs and page signals.
*   **`trustlens-extension/trustlens/`**: The frontend Chrome Extension containing the manifest, background service worker, content scripts, popup dashboard UI, and warning pages.

## Features

*   **Real-Time Navigation Scanning**: Detects website navigation and passively analyzes threats.
*   **Multi-Agent Engine**: Breaks down analysis into multiple specialized agents examining the URL structure, domain, SSL, and page content (like hidden iframes or fake login forms).
*   **Actionable Toolbar Badge**: Quickly view the live site's risk score color-coded directly in your Chrome toolbar.
*   **Comprehensive Dashboard**: Click the extension icon to view a detailed breakdown, showing the risk score, verdict, intent, and AI explanations for any given page.
*   **Warning Page Guard**: Preemptively stops and warns users when attempting to visit a highly malicious webpage.

## Requirements

*   Python 3.8+
*   Google Chrome (or Chromium-based browser)
*   Google Gemini API Key

## Installation & Setup

### 1. Backend Server Setup

1. Open your terminal and navigate to the directory containing `server.py`:
   ```bash
   cd trustlens-extension
   ```
2. Install the required Python dependencies:
   ```bash
   pip install fastapi uvicorn pydantic google-generativeai
   ```
3. Open `server.py` and update the `GEMINI_API_KEY` variable with your valid active key.
4. Start the FastAPI server using Uvicorn:
   ```bash
   uvicorn server:app --reload
   ```
   *The server will run on `http://localhost:8000` and needs to remain open while validating websites.*

### 2. Chrome Extension Setup

1. Open Google Chrome and go to the extensions management page by entering `chrome://extensions` in the URL bar.
2. Enable **Developer Mode** (usually a toggle in the top right corner).
3. Click the **"Load unpacked"** button.
4. Select the `trustlens` folder located at `trustlens-extension/trustlens`.
5. The extension will install. Pin it to your toolbar to quickly view page threat scores!

---

*Note: There is an additional extension-specific technical README located in the `trustlens-extension/trustlens` folder providing more details about the frontend architecture.*
