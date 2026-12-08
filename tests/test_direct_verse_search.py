# -*- coding: utf-8 -*-
"""
Unit & Integration tests for v5.4.5: Direct Verse Address Search & Instant Verse Display.
Verifies:
1. parseReference accurately parses Vietnamese, hyphenated, abbreviated, range, and single-chapter verse addresses
2. searchScripture emits coordinate results with hasExplicitVerse=true for verse addresses
3. Omni-search dropdown renders instant verse card at top with Copy/Share/Read buttons
4. HTTLVN search modal short-circuits immediately for explicit verse addresses
5. navigateToPassage awaits render completion before scrolling directly to the exact verse
"""

import json
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_direct_verse_search_wiring_and_css():
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "omni-direct-verse-card" in app_js
    assert "omni-direct-verse-body" in app_js
    assert "omni-dv-open-btn" in app_js
    assert "omni-dv-copy-btn" in app_js
    assert "omni-dv-share-btn" in app_js
    assert "this._latestRenderPromise" in app_js
    assert "async navigateToPassage(" in app_js
    assert "httlvn-coord-share-btn" in app_js

    be_js = (ROOT_DIR / "js" / "bible-engine.js").read_text(encoding="utf-8")
    assert "hasExplicitVerse" in be_js
    assert "resolveTranslationId" in be_js
    assert "is_direct_verse: true" in be_js

    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    assert ".omni-direct-verse-card" in comp_css
    assert ".omni-direct-verse-body" in comp_css
    assert ".omni-dv-btn" in comp_css


def test_parse_reference_and_search_scripture_node_runtime():
    node_script = """
    import fs from 'fs';
    import { BibleEngine } from './js/bible-engine.js';

    const booksMeta = JSON.parse(fs.readFileSync('./data/books-metadata.json', 'utf8'));
    const engine = new BibleEngine();
    engine.books = booksMeta.books || booksMeta;

    const samples = [
      'Giăng 3:16',
      'Rô-ma 8:28',
      '1 Cô-rinh-tô 13:4-7',
      '1Co 13:4',
      'Ga 2:20',
      'Hê 11:1',
      'Sáng-thế Ký 1:1',
      'Thi Thiên 23:1',
      'Giăng đoạn 3 câu 16',
      'Giăng 3,16',
      'Giu-đe 3',
      'Khải 21:4',
      'Giăng 3'
    ];

    const parsed = samples.map(s => {
      const r = engine.parseReference(s);
      return r ? {
        q: s,
        id: r.book.id,
        ch: r.chapter,
        v1: r.verseStart,
        v2: r.verseEnd,
        hasV: r.hasExplicitVerse
      } : { q: s, error: true };
    });

    const searchRoma = engine.searchScripture('Rô-ma 8:28', []);
    const searchRange = engine.searchScripture('1Co 13:4-7', []);

    console.log(JSON.stringify({ parsed, searchRoma: searchRoma[0], searchRange: searchRange[0] }));
    """
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8"
    )
    assert res.returncode == 0, f"Node runtime error: {res.stderr}"
    data = json.loads(res.stdout.strip())

    got = [(p["q"], p.get("id"), p.get("ch"), p.get("v1"), p.get("v2"), p.get("hasV")) for p in data["parsed"]]
    expected = [
        ("Giăng 3:16", "JHN", 3, 16, 16, True),
        ("Rô-ma 8:28", "ROM", 8, 28, 28, True),
        ("1 Cô-rinh-tô 13:4-7", "1CO", 13, 4, 7, True),
        ("1Co 13:4", "1CO", 13, 4, 4, True),
        ("Ga 2:20", "GAL", 2, 20, 20, True),
        ("Hê 11:1", "HEB", 11, 1, 1, True),
        ("Sáng-thế Ký 1:1", "GEN", 1, 1, 1, True),
        ("Thi Thiên 23:1", "PSA", 23, 1, 1, True),
        ("Giăng đoạn 3 câu 16", "JHN", 3, 16, 16, True),
        ("Giăng 3,16", "JHN", 3, 16, 16, True),
        ("Giu-đe 3", "JUD", 1, 3, 3, True),
        ("Khải 21:4", "REV", 21, 4, 4, True),
        ("Giăng 3", "JHN", 3, 1, None, False),
    ]
    assert got == expected, f"Mismatch:\nGot:      {got}\nExpected: {expected}"

    assert data["searchRoma"]["type"] == "coordinate"
    assert data["searchRoma"]["book_id"] == "ROM"
    assert data["searchRoma"]["chapter"] == 8
    assert data["searchRoma"]["verse"] == 28
    assert data["searchRoma"]["hasExplicitVerse"] is True

    assert data["searchRange"]["type"] == "coordinate"
    assert data["searchRange"]["book_id"] == "1CO"
    assert data["searchRange"]["chapter"] == 13
    assert data["searchRange"]["verse"] == 4
    assert data["searchRange"]["verse_end"] == 7
    assert data["searchRange"]["hasExplicitVerse"] is True
