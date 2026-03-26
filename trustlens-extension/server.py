from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import google.generativeai as genai
import json
import re

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

GEMINI_API_KEY = "AIzaSyBBwxnjiG3GdPecbnWypKT5Wbh37pSro6M"   # ← paste your NEW key

genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel("gemini-2.5-flash")  # ← updated to working model

class URLRequest(BaseModel):
    url: str
    signals: dict = {}

PROMPT_TEMPLATE = """
You are TrustLens, an expert AI cybersecurity analyst.

Analyze this URL for phishing, malware, and scam threats.
URL: {url}

Page signals: {signals}

Respond ONLY with raw JSON. No markdown. No code blocks. No extra text.

{{
  "risk_score": <integer 0-100>,
  "verdict": "<Safe | Suspicious | Malicious>",
  "intent": "<short intent label>",
  "explanation": "<2-3 sentence explanation>",
  "agents": {{
    "url_agent": "<URL structure finding>",
    "domain_agent": "<domain reputation finding>",
    "ssl_agent": "<SSL certificate finding>",
    "content_agent": "<page content finding>"
  }}
}}

Risk guide:
0-39 = Safe, 40-69 = Suspicious, 70-100 = Malicious
"""

@app.post("/analyze-url")
async def analyze_url(req: URLRequest):
    print(f"[TrustLens] Analyzing: {req.url}")

    prompt = PROMPT_TEMPLATE.format(
        url=req.url,
        signals=req.signals if req.signals else "None detected"
    )

    try:
        response = model.generate_content(prompt)
        raw = response.text.strip()
        print(f"[TrustLens] Gemini response: {raw}")

        cleaned = re.sub(r"```json|```", "", raw).strip()
        result = json.loads(cleaned)

        result.setdefault("risk_score", 50)
        result.setdefault("verdict", "Suspicious")
        result.setdefault("intent", "Unknown")
        result.setdefault("explanation", "Analysis completed.")
        result.setdefault("agents", {
            "url_agent": "Analysis complete",
            "domain_agent": "Analysis complete",
            "ssl_agent": "Analysis complete",
            "content_agent": "Analysis complete"
        })

        print(f"[TrustLens] Result: risk={result['risk_score']} verdict={result['verdict']}")
        return result

    except json.JSONDecodeError as e:
        print(f"[TrustLens] JSON parse error: {e}")
        return {
            "risk_score": 50,
            "verdict": "Suspicious",
            "intent": "Parse Error",
            "explanation": "Could not parse AI response. Try rescanning.",
            "agents": {
                "url_agent": "Parse error",
                "domain_agent": "Parse error",
                "ssl_agent": "Parse error",
                "content_agent": "Parse error"
            }
        }

    except Exception as e:
        print(f"[TrustLens] Error: {e}")
        return {
            "risk_score": None,
            "verdict": "Error",
            "intent": "Server Error",
            "explanation": f"Unexpected backend error: {str(e)}",
            "agents": {
                "url_agent": "Unavailable",
                "domain_agent": "Unavailable",
                "ssl_agent": "Unavailable",
                "content_agent": "Unavailable"
            }
        }

@app.get("/health")
def health():
    return {"status": "TrustLens backend running", "model": "gemini-2.0-flash"}