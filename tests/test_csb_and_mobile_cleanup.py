# -*- coding: utf-8 -*-
"""
Unit tests for:
1. Christian Standard Bible (CSB — https://biblia.com/bible/csb) full 66-book integration
2. Scripture orthography, VNI/CP1258 healing, and CGKPV RSC garbage immunity
3. Mobile display anti-clipping & anti-overflow architecture
"""

import os
import re
import sys
import json
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


def test_csb_wired_across_frontend():
    state_js = (ROOT_DIR / "js" / "state.js").read_text(encoding="utf-8")
    assert "id: 'CSB'" in state_js
    assert "Christian Standard Bible (CSB)" in state_js
    assert "csb_auto_added_v1" in state_js

    engine_js = (ROOT_DIR / "js" / "bible-engine.js").read_text(encoding="utf-8")
    assert "case 'CSB':" in engine_js
    assert "async fetchCSBChapter(bookId, chapterNum)" in engine_js
    assert "data/csb/${bookId}.json" in engine_js
    assert "transObj.code !== 'CSB'" in engine_js
    assert 'class="chapter-footer-indicator"' in engine_js
    assert 'class="chapter-footer- indicator"' not in engine_js

    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    assert 'value="CSB"' in html
    assert "Christian Standard Bible (CSB" in html

    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    assert '.parallel-verse-card[data-version="CSB"]' in comp_css
    assert ".compare-trans-pill.trans-csb" in comp_css


def test_csb_all_66_books_and_authentic_text():
    books_meta = json.loads((ROOT_DIR / "data" / "books-metadata.json").read_text(encoding="utf-8"))
    assert len(books_meta) == 66

    csb_dir = ROOT_DIR / "data" / "csb"
    assert csb_dir.exists()

    for book in books_meta:
        bid = book["id"]
        fp = csb_dir / f"{bid}.json"
        assert fp.exists(), f"Missing CSB file for {bid}"
        data = json.loads(fp.read_text(encoding="utf-8"))
        assert data.get("translation") == "CSB"
        assert data.get("source") == "https://biblia.com/bible/csb"
        chapters = data.get("chapters", {})
        assert len(chapters) == book["chapters_count"], f"CSB {bid} has {len(chapters)}/{book['chapters_count']} chapters"

    # Spot-check authentic CSB verses in data/bibles/ and defaults
    gen = json.loads((ROOT_DIR / "data" / "bibles" / "GEN.json").read_text(encoding="utf-8"))
    gen_1_1 = gen["chapters"]["1"][0]["translations"].get("CSB", "")
    assert "In the beginning God created the heavens and the earth." in gen_1_1

    jhn = json.loads((ROOT_DIR / "data" / "bibles" / "JHN.json").read_text(encoding="utf-8"))
    jhn_3_16 = next(v for v in jhn["chapters"]["3"] if v["verse_num"] == 16)["translations"].get("CSB", "")
    assert "For God loved the world in this way" in jhn_3_16

    defaults = json.loads((ROOT_DIR / "data" / "default-bible-passages.json").read_text(encoding="utf-8"))
    assert "CSB" in defaults["JHN.1"]["verses"][0]["translations"]
    assert "In the beginning was the Word" in defaults["JHN.1"]["verses"][0]["translations"]["CSB"]


def test_zero_rsc_garbage_and_vni_cp1258_spelling_defects():
    # Verify specific healed verses
    mat = json.loads((ROOT_DIR / "data" / "bibles" / "MAT.json").read_text(encoding="utf-8"))
    mat_6_10 = next(v for v in mat["chapters"]["6"] if v["verse_num"] == 10)["text_primary"]
    assert mat_6_10 == "Nước Cha được đến; ý Cha được nên, ở đất như trời!"

    deu = json.loads((ROOT_DIR / "data" / "bibles" / "DEU.json").read_text(encoding="utf-8"))
    deu_33_17 = next(v for v in deu["chapters"]["33"] if v["verse_num"] == 17)["text_primary"]
    assert "Ép-ra-im" in deu_33_17 and "Eùp-ra-im" not in deu_33_17
    deu_33_26 = next(v for v in deu["chapters"]["33"] if v["verse_num"] == 26)["text_primary"]
    assert deu_33_26.startswith("Ồ Giê-su-run")

    ch1 = json.loads((ROOT_DIR / "data" / "bibles" / "1CH.json").read_text(encoding="utf-8"))
    ch1_1_28 = next(v for v in ch1["chapters"]["1"] if v["verse_num"] == 28)["text_primary"]
    assert "Ích-ma-ên" in ch1_1_28 and "ỗch-ma-ên" not in ch1_1_28

    # Ensure zero Next.js RSC garbage in data/cgkpv and data/bibles
    for sub in ("cgkpv", "bibles"):
        d = ROOT_DIR / "data" / sub
        for fp in d.glob("*.json"):
            raw = fp.read_text(encoding="utf-8")
            assert ':["$"' not in raw and ':["$' not in raw, f"RSC garbage found in {fp}"
            assert "Eùp-ra-im" not in raw, f"VNI Eùp-ra-im found in {fp}"
            assert "ỗch-ma-ên" not in raw, f"Corrupted ỗch-ma-ên found in {fp}"


def test_mobile_anti_clipping_and_overflow_css():
    layout_css = (ROOT_DIR / "css" / "layout.css").read_text(encoding="utf-8")
    assert ".chapter-title-book-btn" in layout_css
    assert ".chapter-header .chapter-step-btn span" in layout_css
    assert "#book-nav-trigger #current-passage-label" in layout_css
    assert ".chapter-footer-indicator" in layout_css

    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    assert "repeat(2, minmax(0, 1fr))" in comp_css
    assert ".portal-main-tabs .portal-main-tab" in comp_css
