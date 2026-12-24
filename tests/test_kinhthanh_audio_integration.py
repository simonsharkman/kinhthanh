# -*- coding: utf-8 -*-
"""
Integration & unit tests for 14-translation Bible Audio from KinhThanh.com.
"""

import json
import os
import re
import subprocess
import sys

import pytest

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

CATALOG_JSON = os.path.join(REPO_ROOT, "data", "kinhthanh-audio-catalog.json")
VERCEL_JSON = os.path.join(REPO_ROOT, "vercel.json")
INDEX_HTML = os.path.join(REPO_ROOT, "index.html")
COMPONENTS_CSS = os.path.join(REPO_ROOT, "css", "components.css")
BIBLE_ENGINE_JS = os.path.join(REPO_ROOT, "js", "bible-engine.js")
APP_JS = os.path.join(REPO_ROOT, "js", "app.js")
AUDIO_SERVICE_JS = os.path.join(REPO_ROOT, "js", "bible-audio-service.js")

EXPECTED_14_IDS = {
    "BTT", "KTHD", "BTHD", "BDM", "CGKPV",
    "EDE", "JARAI", "BRU", "HMONG_W", "DAO",
    "NKJV", "NIV", "RCUV", "RCUVSS",
}

EXPECTED_66_USFM = {
    "GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
    "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
    "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
    "OBA", "JON", "MIC", "NAH", "HAB", "ZEP", "HAG", "ZEC", "MAL",
    "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH",
    "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS",
    "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV",
}

KTCG_EXCLUDED = {
    "sach-to-bi-a", "sach-giu-di-tha", "sach-ma-ca-be-1",
    "sach-ma-ca-be-2", "sach-khon-ngoan", "sach-huan-ca", "sach-ba-ruc",
}


def test_audio_catalog_json_and_python_match():
    assert os.path.exists(CATALOG_JSON), "Missing data/kinhthanh-audio-catalog.json"
    with open(CATALOG_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)

    from api._kinhthanh_audio_catalog import KINHTHANH_AUDIO_CATALOG, NT_BOOK_IDS

    assert set(data["versions"].keys()) == EXPECTED_14_IDS
    assert set(KINHTHANH_AUDIO_CATALOG.keys()) == EXPECTED_14_IDS
    assert len(NT_BOOK_IDS) == 27
    assert "MAT" in NT_BOOK_IDS and "REV" in NT_BOOK_IDS and "GEN" not in NT_BOOK_IDS

    for vid in EXPECTED_14_IDS:
        j_entry = data["versions"][vid]
        p_entry = KINHTHANH_AUDIO_CATALOG[vid]
        assert j_entry == p_entry, f"Catalog mismatch between JSON and PY for {vid}"
        assert set(j_entry["books"].keys()) == EXPECTED_66_USFM
        assert all(isinstance(s, str) and s.strip() for s in j_entry["books"].values())

    assert KINHTHANH_AUDIO_CATALOG["EDE"]["scope"] == "nt"
    assert KINHTHANH_AUDIO_CATALOG["BRU"]["scope"] == "nt"
    assert KINHTHANH_AUDIO_CATALOG["BTT"]["scope"] == "all"
    assert KINHTHANH_AUDIO_CATALOG["CGKPV"]["scope"] == "all"

    cg_books = KINHTHANH_AUDIO_CATALOG["CGKPV"]["books"]
    assert not (set(cg_books.values()) & KTCG_EXCLUDED), "Deuterocanonical slug leaked into CGKPV"
    assert cg_books["GEN"] == "sach-sang-the"
    assert cg_books["EST"] == "sach-et-te"
    assert cg_books["JOB"] == "sach-giop"
    assert cg_books["PSA"] == "sach-thanh-vinh"
    assert cg_books["ISA"] == "sach-ngon-su-i-sai-a"
    assert cg_books["EZK"] == "sach-ngon-su-e-de-ki-en"
    assert cg_books["MAT"] == "tin-mung-theo-thanh-mat-theu"
    assert cg_books["JHN"] == "tin-mung-theo-thanh-gio-an"
    assert cg_books["REV"] == "sach-khai-huyen"


def test_parse_kinhthanh_chapter_html_escaped_and_edge_cases():
    from api.bible_audio import parse_kinhthanh_chapter_html

    sample_html = (
        "<div x-data=\"chapterReader({ "
        "audioSrc: 'https:\\/\\/kinhthanh.com\\/nghe\\/85cecfe61d4a97870034637785c4a998.mp3?v=t6t1oi', "
        "nextAudio: 'https:\\/\\/kinhthanh.com\\/nghe\\/54a78d59406ff8b4971f6920db520f2c.mp3?v=t6t1oj', "
        "timings: JSON.parse('{\\u00222\\u0022:8,\\u00221\\u0022:1.4,\\u00223\\u0022:22.5}') "
        "})\"></div>"
    )
    parsed = parse_kinhthanh_chapter_html(sample_html)
    assert parsed["audio_url"] == "https://kinhthanh.com/nghe/85cecfe61d4a97870034637785c4a998.mp3?v=t6t1oi"
    assert parsed["next_audio_url"] == "https://kinhthanh.com/nghe/54a78d59406ff8b4971f6920db520f2c.mp3?v=t6t1oj"
    assert list(parsed["timings"].items()) == [("1", 1.4), ("2", 8.0), ("3", 22.5)]

    null_timings_html = "audioSrc: 'https:\\/\\/kinhthanh.com\\/nghe\\/abc.mp3?v=1', timings: null"
    p2 = parse_kinhthanh_chapter_html(null_timings_html)
    assert p2["audio_url"] == "https://kinhthanh.com/nghe/abc.mp3?v=1"
    assert p2["timings"] is None

    empty_audio_html = "audioSrc: '', timings: null"
    p3 = parse_kinhthanh_chapter_html(empty_audio_html)
    assert p3["audio_url"] is None
    assert p3["next_audio_url"] is None
    assert p3["timings"] is None


def test_resolve_kinhthanh_chapter_logic():
    from api.bible_audio import resolve_kinhthanh_chapter

    seen_urls = []

    def fake_fetcher(url):
        seen_urls.append(url)
        return (
            "audioSrc: 'https:\\/\\/kinhthanh.com\\/nghe\\/test123.mp3?v=ok', "
            "nextAudio: 'https:\\/\\/kinhthanh.com\\/nghe\\/next456.mp3?v=ok', "
            "timings: JSON.parse('{\\u00221\\u0022:1.2,\\u00222\\u0022:6.5}')"
        )

    # Alias VI1934 -> BTT -> VIE1925
    status, data = resolve_kinhthanh_chapter("VI1934", "JHN", 3, fetcher=fake_fetcher)
    assert status == 200
    assert data["ok"] is True and data["available"] is True
    assert data["version"] == "BTT" and data["kt_version"] == "VIE1925"
    assert data["source"] == "kinhthanh.com"
    assert data["timings"] == {"1": 1.2, "2": 6.5}
    assert seen_urls[-1] == "https://kinhthanh.com/VIE1925/giang/3"

    # KTCG alias -> CGKPV -> KTCG Catholic slug
    status, data = resolve_kinhthanh_chapter("KTCG", "JHN", 3, fetcher=fake_fetcher)
    assert status == 200 and data["version"] == "CGKPV"
    assert seen_urls[-1] == "https://kinhthanh.com/KTCG/tin-mung-theo-thanh-gio-an/3"

    # NT-only guard skips upstream call for EDE / BRU OT
    prev_len = len(seen_urls)
    status, data = resolve_kinhthanh_chapter("EDE", "GEN", 1, fetcher=fake_fetcher)
    assert status == 200 and data["available"] is False and data["reason"] == "nt_only"
    assert len(seen_urls) == prev_len

    status, data = resolve_kinhthanh_chapter("BRU", "PSA", 23, fetcher=fake_fetcher)
    assert status == 200 and data["available"] is False and data["reason"] == "nt_only"
    assert len(seen_urls) == prev_len

    # Unsupported translation returns 200 available=False
    status, data = resolve_kinhthanh_chapter("BD2011", "JHN", 3, fetcher=fake_fetcher)
    assert status == 200 and data["available"] is False and data["reason"] == "version_not_supported"

    # Validation errors -> 400
    assert resolve_kinhthanh_chapter("", "GEN", 1, fetcher=fake_fetcher)[0] == 400
    assert resolve_kinhthanh_chapter("BTT", "XYZ", 1, fetcher=fake_fetcher)[0] == 400
    assert resolve_kinhthanh_chapter("BTT", "GEN", 0, fetcher=fake_fetcher)[0] == 400
    assert resolve_kinhthanh_chapter("BTT", "GEN", 151, fetcher=fake_fetcher)[0] == 400


def test_vercel_json_registers_bible_audio_function():
    with open(VERCEL_JSON, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    funcs = cfg.get("functions", {})
    assert "api/bible_audio.py" in funcs
    assert funcs["api/bible_audio.py"]["maxDuration"] >= 10


def test_client_bible_audio_service_behavior_node():
    node_script = """
    import('./js/bible-audio-service.js').then(async (mod) => {
      if (mod.KINHTHANH_AUDIO_VERSIONS.length !== 14) {
        throw new Error('Expected 14 audio versions, got ' + mod.KINHTHANH_AUDIO_VERSIONS.length);
      }
      if (mod.normalizeAudioVersionId('VI1934') !== 'BTT') throw new Error('Alias VI1934 failed');
      if (mod.normalizeAudioVersionId('OVCB') !== 'KTHD') throw new Error('Alias OVCB failed');
      if (mod.normalizeAudioVersionId('KTCG') !== 'CGKPV') throw new Error('Alias KTCG failed');
      if (mod.hasKinhthanhAudio('EDE', 'GEN') !== false) throw new Error('EDE GEN should be false');
      if (mod.hasKinhthanhAudio('EDE', 'JHN') !== true) throw new Error('EDE JHN should be true');
      if (mod.hasKinhthanhAudio('BRU', 'EXO') !== false) throw new Error('BRU EXO should be false');
      if (mod.hasKinhthanhAudio('BRU', 'REV') !== true) throw new Error('BRU REV should be true');
      if (mod.hasKinhthanhAudio('BD2011', 'JHN') !== false) throw new Error('BD2011 should be false');

      const map = mod.buildRealVerseTimingMap({ '1': 1.4, '2': 8, '3': 16.5 }, [{ verse_num: 1 }, { verse_num: 2 }, { verse_num: 3 }], 25);
      if (map.length !== 3) throw new Error('Expected 3 timing entries');
      if (map[0].startTime !== 1.4 || map[0].endTime !== 8) throw new Error('Timing entry 0 mismatch: ' + JSON.stringify(map[0]));
      if (map[2].startTime !== 16.5 || map[2].endTime !== 25) throw new Error('Timing entry 2 mismatch: ' + JSON.stringify(map[2]));

      const emptyMap = mod.buildRealVerseTimingMap(null, [], 100);
      if (emptyMap.length !== 0) throw new Error('Null timings should produce empty array');

      // Test mocked resolveChapterAudio
      const mockFetch = async () => ({
        ok: true,
        json: async () => ({
          ok: true,
          available: true,
          audio_url: 'https://kinhthanh.com/nghe/mock.mp3?v=1',
          next_audio_url: null,
          timings: { '1': 1.0, '2': 5.0 }
        })
      });
      const res = await mod.resolveChapterAudio('KTHD', 'JHN', 3, { fetchFn: mockFetch, bypassCache: true });
      if (res.mode !== 'mp3' || res.source !== 'kinhthanh.com' || res.url !== 'https://kinhthanh.com/nghe/mock.mp3?v=1') {
        throw new Error('Unexpected resolveChapterAudio result: ' + JSON.stringify(res));
      }
      const otRes = await mod.resolveChapterAudio('EDE', 'GEN', 1, { fetchFn: mockFetch });
      if (otRes.mode !== 'unavailable' || otRes.reason !== 'nt_only') {
        throw new Error('Expected nt_only for EDE GEN 1: ' + JSON.stringify(otRes));
      }
      const ttsRes = await mod.resolveChapterAudio('CSB', 'JHN', 3, { fetchFn: mockFetch });
      if (ttsRes.mode !== 'tts' || ttsRes.lang !== 'en-US') {
        throw new Error('Expected en-US tts for CSB: ' + JSON.stringify(ttsRes));
      }
      const hmongBlueRes = await mod.resolveChapterAudio('HMONG_B', 'JHN', 3, { fetchFn: mockFetch });
      if (hmongBlueRes.mode !== 'unavailable') {
        throw new Error('Expected unavailable for HMONG_B: ' + JSON.stringify(hmongBlueRes));
      }
      console.log('NODE_AUDIO_SERVICE_OK');
    }).catch((err) => {
      console.error(err);
      process.exit(1);
    });
    """
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=REPO_ROOT,
        capture_output=True,
        encoding="utf-8",
    )
    assert res.returncode == 0, f"Node service test failed: {res.stderr}\n{res.stdout}"
    assert "NODE_AUDIO_SERVICE_OK" in res.stdout


def test_ui_and_css_contracts():
    html = open(INDEX_HTML, "r", encoding="utf-8").read()
    css = open(COMPONENTS_CSS, "r", encoding="utf-8").read()
    engine_js = open(BIBLE_ENGINE_JS, "r", encoding="utf-8").read()
    app_js = open(APP_JS, "r", encoding="utf-8").read()

    assert 'id="site-subnav-audio-btn"' in html
    assert 'id="portal-listen-version-select"' in html
    assert 'id="audio-version-select"' in html
    assert '"./js/bible-audio-service.js"' in html
    assert re.search(r"v=5\.4\.(?:1[6-9]|[2-9]\d)", html)

    assert ".nav-btn-audio" in css
    assert ".audio-version-select" in css
    assert ".chapter-audio-btn" in css
    assert ".card-audio-btn" in css
    assert not re.search(r"font-weight\s*:\s*(800|900)\b", css), "Forbidden font-weight 800/900 found"

    assert "hasKinhthanhAudio" in engine_js
    assert "chapter-audio-btn" in engine_js
    assert '<span class="chapter-badge"' not in engine_js

    assert "site-subnav-audio-btn" in app_js
    assert "resolveChapterAudio" in app_js
    assert "buildRealVerseTimingMap" in app_js
    assert "card-audio-btn" in app_js
    assert "audio-version-select" in app_js
    assert "portal-listen-version-select" in app_js
