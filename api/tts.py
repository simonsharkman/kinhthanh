# -*- coding: utf-8 -*-
"""
Vercel Serverless Function: /api/tts
High-fidelity Vietnamese Neural TTS (Microsoft Edge Neural Voices:
vi-VN-NamMinhNeural & vi-VN-HoaiMyNeural) with soulful prosody profiles
for Logos MultiVerse Audiobook (Thánh Kinh Lược Khảo & Kinh Thánh).
"""

import asyncio
import json
import re
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

try:
    import edge_tts
except ImportError:
    edge_tts = None

VOICE_PRESETS = {
    "alden": {
        "voice": "vi-VN-NamMinhNeural",
        "base_rate": -11,
        "base_pitch": -4,
    },
    "namminh": {
        "voice": "vi-VN-NamMinhNeural",
        "base_rate": -5,
        "base_pitch": -2,
    },
    "hoaimy": {
        "voice": "vi-VN-HoaiMyNeural",
        "base_rate": -6,
        "base_pitch": -1,
    },
    "hoaimy_soft": {
        "voice": "vi-VN-HoaiMyNeural",
        "base_rate": -13,
        "base_pitch": -1,
    },
}

MOOD_DELTAS = {
    "heading": {"rate": -5, "pitch": -1},
    "quote": {"rate": -4, "pitch": 0},
    "question": {"rate": -2, "pitch": 0},
    "exclaim": {"rate": 2, "pitch": 0},
    "normal": {"rate": 0, "pitch": 0},
}


_NUMBERED_BOOKS_PATTERN = (
    r"(?:Cô-rinh-tô|Cô-rin-tô|Cô\.?|Sa-mu-ên|Các\s+Vua|Các-Vua|Các-vua|"
    r"Sử\s+Ký|Sử-Ký|Sử-ký|Sử\s+Biên\s+Niên|Tê-sa-lô-ni-ca|Thê-xa-lô-ni-ca|"
    r"Ti-mô-thê|Ti-mô-tê|Phi-e-rơ|Phê-rô|Giăng|Gio-an)"
)
_LEAD_BOUND = r"(^|[\s(\[{<,;:\"'“‘])"
_TRAIL_BOUND = r"(?=$|[\s.,;:!?)\]}\"”’\-–])"
_BOOK_PREFIX_RULES = [
    (re.compile(_LEAD_BOUND + r"(?:III|3)\s*(Giăng|Gio-an)" + _TRAIL_BOUND, re.I), r"\1\2 ba"),
    (re.compile(_LEAD_BOUND + r"(?:II|2)\s*(" + _NUMBERED_BOOKS_PATTERN + r")" + _TRAIL_BOUND, re.I), r"\1\2 nhì"),
    (re.compile(_LEAD_BOUND + r"(?:I|1)\s*(" + _NUMBERED_BOOKS_PATTERN + r")" + _TRAIL_BOUND, re.I), r"\1\2 nhất"),
]


def sanitize_tts_text(raw: str) -> str:
    if not raw:
        return ""
    s = raw.replace("\u00d0", "Đ").replace("\u00f0", "đ")
    s = s.replace("\u200b", "").replace("\ufeff", "").replace("\xa0", " ")
    for pat, repl in _BOOK_PREFIX_RULES:
        s = pat.sub(repl, s)
    s = re.sub(r"(^|[\s(\[{<,;])(\d+)\s*:\s*(\d+)\s*[\-–]\s*(\d+)", r"\1đoạn \2 câu \3 đến \4", s)
    s = re.sub(r"(^|[\s(\[{<,;])(\d+)\s*:\s*(\d+)", r"\1đoạn \2 câu \3", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:900]


def compute_prosody(voice_id: str, mood: str, speed: float):
    preset = VOICE_PRESETS.get(voice_id, VOICE_PRESETS["alden"])
    delta = MOOD_DELTAS.get(mood, MOOD_DELTAS["normal"])

    # Combine user speed multiplier (0.7..1.6) with emotional base rate
    speed_clamped = max(0.7, min(1.6, float(speed)))
    speed_pct = int(round((speed_clamped - 1.0) * 100))
    total_rate = max(-35, min(55, preset["base_rate"] + delta["rate"] + speed_pct))

    # Keep pitch strictly within safe Azure Neural bounds (HoaiMy prefers >= -1Hz)
    raw_pitch = preset["base_pitch"] + delta["pitch"]
    if "HoaiMy" in preset["voice"]:
        total_pitch = max(-1, min(2, raw_pitch))
    else:
        total_pitch = max(-6, min(4, raw_pitch))

    rate_str = f"{total_rate:+d}%"
    pitch_str = f"{total_pitch:+d}Hz"
    return preset["voice"], rate_str, pitch_str


async def synthesize_mp3(text: str, voice_name: str, rate_str: str, pitch_str: str) -> bytes:
    if edge_tts is None:
        raise RuntimeError("edge-tts package is not installed")
    # Attempt 1: Full expressive prosody
    try:
        comm = edge_tts.Communicate(text, voice_name, rate=rate_str, pitch=pitch_str)
        chunks = []
        async for item in comm.stream():
            if item.get("type") == "audio":
                chunks.append(item["data"])
        if chunks:
            return b"".join(chunks)
    except Exception:
        pass

    # Attempt 2: Safe fallback with neutral pitch (+0Hz)
    comm2 = edge_tts.Communicate(text, voice_name, rate=rate_str, pitch="+0Hz")
    chunks2 = []
    async for item in comm2.stream():
        if item.get("type") == "audio":
            chunks2.append(item["data"])
    return b"".join(chunks2)


class handler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def _process(self, text: str, voice_id: str, mood: str, speed: float):
        clean_text = sanitize_tts_text(text)
        if not clean_text:
            self.send_response(400)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Missing text"}).encode("utf-8"))
            return

        voice_name, rate_str, pitch_str = compute_prosody(voice_id, mood, speed)
        try:
            mp3_bytes = asyncio.run(synthesize_mp3(clean_text, voice_name, rate_str, pitch_str))
            if not mp3_bytes:
                raise RuntimeError("Empty audio buffer")
            self.send_response(200)
            self._send_cors()
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(mp3_bytes)))
            self.send_header("Cache-Control", "public, max-age=86400, s-maxage=604800")
            self.send_header("X-Logos-Voice", voice_name)
            self.send_header("X-Logos-Prosody", f"{rate_str}/{pitch_str}/{mood}")
            self.end_headers()
            self.wfile.write(mp3_bytes)
        except Exception as exc:
            self.send_response(502)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(exc)}).encode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        text = (qs.get("text") or [""])[0]
        voice_id = (qs.get("voice") or ["alden"])[0]
        mood = (qs.get("mood") or ["normal"])[0]
        try:
            speed = float((qs.get("speed") or ["1.0"])[0])
        except ValueError:
            speed = 1.0
        self._process(text, voice_id, mood, speed)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(min(length, 8192)) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8", errors="replace"))
        except Exception:
            payload = {}
        text = payload.get("text", "")
        voice_id = payload.get("voice", "alden")
        mood = payload.get("mood", "normal")
        try:
            speed = float(payload.get("speed", 1.0))
        except (ValueError, TypeError):
            speed = 1.0
        self._process(text, voice_id, mood, speed)
