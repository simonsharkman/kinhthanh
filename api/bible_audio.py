# -*- coding: utf-8 -*-
"""
Vercel Serverless Function: /api/bible_audio
Resolves authentic human-narrated chapter MP3 URLs and real per-verse
timestamps (timings) from https://kinhthanh.com/ for all 14 matching Bible
translations in Kinh Thánh Logos.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from typing import Callable, Optional
from urllib.parse import parse_qs, urlparse

try:
    from api._kinhthanh_audio_catalog import KINHTHANH_AUDIO_CATALOG, NT_BOOK_IDS
except ImportError:
    _API_DIR = os.path.dirname(os.path.abspath(__file__))
    if _API_DIR not in sys.path:
        sys.path.insert(0, _API_DIR)
    from _kinhthanh_audio_catalog import KINHTHANH_AUDIO_CATALOG, NT_BOOK_IDS

VERSION_ALIASES = {
    # Logos state.js alternate codes -> canonical Logos ID
    "VI1934": "BTT",
    "RVV11": "BTHD",
    "NVB": "BDM",
    "RRB": "EDE",
    "JBSV": "JARAI",
    "HMOWSV": "HMONG_W",
    "IUMINR": "DAO",
    # kinhthanh.com codes -> canonical Logos ID
    "VIE1925": "BTT",
    "OVCB": "KTHD",
    "VIE2010": "BTHD",
    "KTCG": "CGKPV",
    "HWB": "HMONG_W",
}

_AUDIO_SRC_RE = re.compile(r"audioSrc\s*:\s*['\"]([^'\"]*)['\"]")
_NEXT_AUDIO_RE = re.compile(r"nextAudio\s*:\s*['\"]([^'\"]*)['\"]")
_TIMINGS_JSON_PARSE_RE = re.compile(r"timings\s*:\s*JSON\.parse\(\s*['\"]([^'\"]+)['\"]\s*\)")
_TIMINGS_OBJECT_RE = re.compile(r"timings\s*:\s*(\{[^{}]+\})")


def normalize_version_id(version_id: str) -> str:
    clean = str(version_id or "").strip().upper()
    return VERSION_ALIASES.get(clean, clean)


def _unescape_js_url(raw: str) -> Optional[str]:
    if not raw:
        return None
    url = raw.replace("\\/", "/").strip()
    if url.startswith("https://kinhthanh.com/") or url.startswith("http://kinhthanh.com/"):
        return url
    return None


def _normalize_timings_dict(data: object) -> Optional[dict[str, float]]:
    if not isinstance(data, dict) or not data:
        return None
    items: list[tuple[int, float]] = []
    for k, v in data.items():
        try:
            verse_num = int(str(k).strip())
            sec = float(v)
        except (ValueError, TypeError):
            continue
        if verse_num > 0 and sec >= 0:
            items.append((verse_num, round(sec, 3)))
    if not items:
        return None
    items.sort(key=lambda pair: pair[0])
    return {str(k): v for k, v in items}


def parse_kinhthanh_chapter_html(html: str) -> dict:
    """Extract audioSrc, nextAudio, and per-verse timings from chapter HTML."""
    if not html:
        return {"audio_url": None, "next_audio_url": None, "timings": None}

    audio_match = _AUDIO_SRC_RE.search(html)
    audio_url = _unescape_js_url(audio_match.group(1)) if audio_match else None

    next_match = _NEXT_AUDIO_RE.search(html)
    next_audio_url = _unescape_js_url(next_match.group(1)) if next_match else None

    timings: Optional[dict[str, float]] = None
    t_match = _TIMINGS_JSON_PARSE_RE.search(html)
    if t_match:
        raw_t = t_match.group(1)
        try:
            decoded = raw_t.replace("\\u0022", '"').replace("\\/", "/")
            if "\\u" in decoded or "\\x" in decoded:
                decoded = decoded.encode("utf-8").decode("unicode_escape")
            timings = _normalize_timings_dict(json.loads(decoded))
        except Exception:
            timings = None
    else:
        obj_match = _TIMINGS_OBJECT_RE.search(html)
        if obj_match:
            try:
                raw_obj = obj_match.group(1)
                raw_obj = re.sub(r"([{,]\s*)(\d+)\s*:", r'\1"\2":', raw_obj)
                raw_obj = raw_obj.replace("'", '"')
                timings = _normalize_timings_dict(json.loads(raw_obj))
            except Exception:
                timings = None

    return {
        "audio_url": audio_url,
        "next_audio_url": next_audio_url,
        "timings": timings,
    }


def _default_fetcher(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "vi,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def resolve_kinhthanh_chapter(
    version_id: str,
    book_id: str,
    chapter: int,
    fetcher: Optional[Callable[[str], str]] = None,
) -> tuple[int, dict]:
    """Resolve chapter MP3 URL and real timings for (version_id, book_id, chapter)."""
    raw_ver = str(version_id or "").strip().upper()
    canon_ver = normalize_version_id(raw_ver)
    canon_book = str(book_id or "").strip().upper()

    if not canon_ver:
        return 400, {"ok": False, "error": "Missing version parameter"}

    if not canon_book:
        return 400, {"ok": False, "error": "Missing book parameter"}

    try:
        ch_num = int(chapter)
    except (ValueError, TypeError):
        return 400, {"ok": False, "error": "Invalid chapter parameter"}

    if ch_num < 1 or ch_num > 150:
        return 400, {"ok": False, "error": "Chapter out of range (1-150)"}

    sample_books = KINHTHANH_AUDIO_CATALOG["BTT"]["books"]
    if canon_book not in sample_books:
        return 400, {"ok": False, "error": f"Unknown USFM book id: {canon_book}"}

    entry = KINHTHANH_AUDIO_CATALOG.get(canon_ver)
    if not entry:
        return 200, {
            "ok": True,
            "available": False,
            "reason": "version_not_supported",
            "version": raw_ver,
            "book": canon_book,
            "chapter": ch_num,
        }

    if entry["scope"] == "nt" and canon_book not in NT_BOOK_IDS:
        return 200, {
            "ok": True,
            "available": False,
            "reason": "nt_only",
            "version": canon_ver,
            "kt_version": entry["kt_code"],
            "label": entry["label"],
            "book": canon_book,
            "chapter": ch_num,
        }

    slug = entry["books"].get(canon_book)
    if not slug:
        return 400, {"ok": False, "error": f"Missing slug for {canon_ver}/{canon_book}"}

    page_url = f"https://kinhthanh.com/{entry['kt_code']}/{slug}/{ch_num}"
    fetch_fn = fetcher or _default_fetcher

    try:
        html = fetch_fn(page_url)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return 200, {
                "ok": True,
                "available": False,
                "reason": "chapter_audio_missing",
                "version": canon_ver,
                "kt_version": entry["kt_code"],
                "label": entry["label"],
                "book": canon_book,
                "chapter": ch_num,
                "page_url": page_url,
            }
        return 502, {
            "ok": False,
            "available": False,
            "error": f"Upstream HTTP {exc.code}",
            "version": canon_ver,
            "book": canon_book,
            "chapter": ch_num,
        }
    except Exception as exc:
        return 502, {
            "ok": False,
            "available": False,
            "error": str(exc),
            "version": canon_ver,
            "book": canon_book,
            "chapter": ch_num,
        }

    parsed = parse_kinhthanh_chapter_html(html)
    if not parsed["audio_url"]:
        return 200, {
            "ok": True,
            "available": False,
            "reason": "chapter_audio_missing",
            "version": canon_ver,
            "kt_version": entry["kt_code"],
            "label": entry["label"],
            "book": canon_book,
            "chapter": ch_num,
            "page_url": page_url,
        }

    return 200, {
        "ok": True,
        "available": True,
        "version": canon_ver,
        "kt_version": entry["kt_code"],
        "label": entry["label"],
        "book": canon_book,
        "chapter": ch_num,
        "page_url": page_url,
        "audio_url": parsed["audio_url"],
        "next_audio_url": parsed["next_audio_url"],
        "timings": parsed["timings"],
        "source": "kinhthanh.com",
    }


class handler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        version = (qs.get("version") or [""])[0]
        book = (qs.get("book") or [""])[0]
        chapter_raw = (qs.get("chapter") or ["1"])[0]

        try:
            chapter = int(chapter_raw)
        except ValueError:
            status, payload = 400, {"ok": False, "error": "Invalid chapter parameter"}
        else:
            status, payload = resolve_kinhthanh_chapter(version, book, chapter)

        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if status == 200 and payload.get("available"):
            self.send_header(
                "Cache-Control",
                "public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000",
            )
        elif status == 200:
            self.send_header("Cache-Control", "public, max-age=1800, s-maxage=86400")
        else:
            self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)
