# -*- coding: utf-8 -*-
"""
Unit tests for Soulful Neural TTS & TKLK Voice Selector Fix (v4.8.0).
Verifies:
1. Vercel Serverless /api/tts endpoint prosody computation & sanitization
2. vercel.json does not rewrite /api/* to index.html
3. js/soulful-tts-engine.js expressive phrasing (headings, quotes, questions, exclamations, pauses)
4. Voice selector synchronization & hidden-modal override bug fix in js/app.js
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


def test_vercel_tts_api_and_routing():
    api_file = ROOT_DIR / "api" / "tts.py"
    assert api_file.exists(), "Missing Vercel serverless endpoint api/tts.py"
    req_file = ROOT_DIR / "requirements.txt"
    assert req_file.exists() and "edge-tts" in req_file.read_text(encoding="utf-8")

    vercel_cfg = json.loads((ROOT_DIR / "vercel.json").read_text(encoding="utf-8"))
    api_rewrites = [r for r in vercel_cfg.get("rewrites", []) if "/api/" in r.get("source", "")]
    assert api_rewrites, "vercel.json must route /api/* before catch-all index.html"
    assert "api/tts.py" in vercel_cfg.get("functions", {}), "vercel.json must exclude large data/ from api/tts.py lambda"

    from api.tts import compute_prosody, sanitize_tts_text
    v_alden, r_alden, p_alden = compute_prosody("alden", "heading", 1.0)
    assert v_alden == "vi-VN-NamMinhNeural"
    assert r_alden.startswith("-") and p_alden.endswith("Hz")

    v_hm, r_hm, p_hm = compute_prosody("hoaimy", "quote", 1.0)
    assert v_hm == "vi-VN-HoaiMyNeural"
    assert p_hm == "-1Hz"

    v_soft, r_soft, _ = compute_prosody("hoaimy_soft", "normal", 1.0)
    assert v_soft == "vi-VN-HoaiMyNeural"
    assert r_soft == "-13%"

    assert sanitize_tts_text("\u00d0ức Chúa Trời  \u200b ") == "Đức Chúa Trời"


def test_soulful_tts_node_phrasing_and_profiles():
    node_script = """
    import('./js/soulful-tts-engine.js').then(mod => {
      const heading = mod.segmentParagraphIntoSoulfulPhrases('Đức Chúa Giê-xu là Con Đức Chúa Trời', 'H2');
      const body = mod.segmentParagraphIntoSoulfulPhrases(
        'Tại sao Giăng viết sách Phúc Âm này? Ngài phán: "Ta là đường đi, chân lý và sự sống!" Hãy tin nhận Ngài ngay hôm nay.',
        'P'
      );
      console.log(JSON.stringify({
        profiles: Object.keys(mod.SOULFUL_VOICE_PROFILES),
        heading,
        body
      }));
    }).catch(e => { console.error(e); process.exit(1); });
    """
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8"
    )
    assert res.returncode == 0, f"Node error: {res.stderr}"
    out = json.loads(res.stdout.strip())
    assert set(out["profiles"]) >= {"alden", "namminh", "hoaimy", "hoaimy_soft"}
    assert out["heading"][0]["mood"] == "heading"
    assert out["heading"][0]["pauseAfterMs"] >= 500
    moods = [p["mood"] for p in out["body"]]
    assert "question" in moods
    assert "exclaim" in moods or "quote" in moods


def test_app_js_voice_selector_bug_fixed():
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "syncSurveyVoiceUI(voiceId)" in app_js
    assert "const isModalReader = contentSelector === '#tklk-reader-content';" in app_js
    assert "this.syncSurveyVoiceUI(chosenVoice);" in app_js
    assert "soulfulTTSEngine.speakPhrases(" in app_js
    assert "soulfulTTSEngine.stop();" in app_js

    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    assert '"./js/soulful-tts-engine.js": "./js/soulful-tts-engine.js?v=4.8.0"' in html
