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


def test_abbreviated_book_search_alone_and_with_verses():
    """Verify v5.4.6 abbreviated book search works both alone (stk, tv, cv, rm, 1cr, kh, gd...)
    and combined with chapter/verse (including Roman numerals I Co 13:4, II Ti 3:16) and in Book Picker."""
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "bibleEngine.matchBooksByQuery(searchQuery)" in app_js

    node_script = """
    import fs from 'fs';
    import { BibleEngine } from './js/bible-engine.js';

    const booksMeta = JSON.parse(fs.readFileSync('./data/books-metadata.json', 'utf8'));
    const engine = new BibleEngine();
    engine.books = booksMeta.books || booksMeta;

    // 1. Abbreviated book names alone (no chapter/verse)
    const bookOnlyQueries = [
      ['stk', 'GEN'],
      ['xh', 'EXO'],
      ['ptl', 'DEU'],
      ['tv', 'PSA'],
      ['cn', 'PRO'],
      ['es', 'ISA'],
      ['gr', 'JER'],
      ['dn', 'DAN'],
      ['mt', 'MAT'],
      ['mc', 'MRK'],
      ['lc', 'LUK'],
      ['gi', 'JHN'],
      ['cv', 'ACT'],
      ['rm', 'ROM'],
      ['1co', '1CO'],
      ['1cr', '1CO'],
      ['2cr', '2CO'],
      ['gl', 'GAL'],
      ['eph', 'EPH'],
      ['pl', 'PHP'],
      ['cl', 'COL'],
      ['1tx', '1TH'],
      ['2tm', '2TI'],
      ['dt', 'HEB'],
      ['gc', 'JAS'],
      ['1pr', '1PE'],
      ['gd', 'JUD'],
      ['kh', 'REV']
    ];

    const bookOnlyResults = bookOnlyQueries.map(([q, exp]) => {
      const res = engine.searchScripture(q, []);
      const firstCoord = res.find(r => r.type === 'coordinate');
      const picker = engine.matchBooksByQuery(q);
      return {
        q,
        exp,
        searchId: firstCoord ? firstCoord.book_id : null,
        pickerId: picker.length > 0 ? picker[0].id : null
      };
    });

    // 2. Abbreviated book + verse (including Roman numerals)
    const abbrRefs = [
      ['stk 1:1', 'GEN', 1, 1],
      ['tv 23:1', 'PSA', 23, 1],
      ['cn 3:5', 'PRO', 3, 5],
      ['mt 5:3', 'MAT', 5, 3],
      ['mc 10:45', 'MRK', 10, 45],
      ['lc 2:11', 'LUK', 2, 11],
      ['cv 1:8', 'ACT', 1, 8],
      ['rm 8:28', 'ROM', 8, 28],
      ['1cr 13:4', '1CO', 13, 4],
      ['I Co 13:4', '1CO', 13, 4],
      ['II Ti 3:16', '2TI', 3, 16],
      ['pl 4:13', 'PHP', 4, 13],
      ['cl 3:23', 'COL', 3, 23],
      ['dt 11:1', 'HEB', 11, 1],
      ['1pr 5:7', '1PE', 5, 7],
      ['1v 18:21', '1KI', 18, 21],
      ['1ch 4:10', '1CH', 4, 10],
      ['rev 21:4', 'REV', 21, 4],
      ['gd 3', 'JUD', 1, 3],
      ['kh 21:4', 'REV', 21, 4]
    ];

    const abbrRefResults = abbrRefs.map(([q, id, ch, v]) => {
      const p = engine.parseReference(q);
      return {
        q,
        exp: [id, ch, v],
        got: p ? [p.book.id, p.chapter, p.verseStart] : null,
        hasV: p ? p.hasExplicitVerse : false
      };
    });

    console.log(JSON.stringify({ bookOnlyResults, abbrRefResults }));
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

    for row in data["bookOnlyResults"]:
        assert row["searchId"] == row["exp"], f"Book-only search failed for {row['q']}: got {row['searchId']}, expected {row['exp']}"
        assert row["pickerId"] == row["exp"], f"Book Picker search failed for {row['q']}: got {row['pickerId']}, expected {row['exp']}"

    for row in data["abbrRefResults"]:
        assert row["got"] == row["exp"], f"Abbreviated ref failed for {row['q']}: got {row['got']}, expected {row['exp']}"
        assert row["hasV"] is True, f"Expected explicit verse for {row['q']}"

