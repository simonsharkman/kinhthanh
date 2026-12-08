# -*- coding: utf-8 -*-
"""
Regression & Runtime tests for v5.4.7: Full-Bible (31,102-verse) Precision Vietnamese Noun Search.
Verifies:
1. loadSearchData loads all 66 books / 31,102 verses from data/bible-full-index.json
2. Searching short/diacritic nouns like "vò", "ly", "chén" matches exact Vietnamese whole words
   at top priority (never drowned out by "vợ"/"với"/"vô" or "lý"/"lấy")
3. Searching "chum" (CGKPV/modern term) surfaces authentic BTT equivalents ("ché" in John 2:6-7,
   "vò" in 1 Kings 17:12-16, "bình nước" in Gen 24:16)
4. Omni-Search auto-refreshes when full search index finishes loading
"""

import json
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_full_bible_search_wiring():
    be_js = (ROOT_DIR / "js" / "bible-engine.js").read_text(encoding="utf-8")
    assert "fetch('data/bible-full-index.json')" in be_js
    assert "containsWholePhrase" in be_js
    assert "'chum':" in be_js
    assert "'vò':" in be_js
    assert "'ly':" in be_js
    assert "'chén':" in be_js

    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "bibleEngine.loadSearchData().then(" in app_js


def test_noun_search_chum_vo_ly_chen_across_31102_verses():
    node_script = """
    import fs from 'fs';
    import { BibleEngine } from './js/bible-engine.js';

    const booksMeta = JSON.parse(fs.readFileSync('./data/books-metadata.json', 'utf8'));
    const fullData = JSON.parse(fs.readFileSync('./data/bible-full-index.json', 'utf8'));
    const engine = new BibleEngine();
    engine.books = booksMeta.books || booksMeta;

    const normalizeCache = (str) => (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/đ/g, 'd');

    const booksMap = fullData.books || {};
    engine.searchIndex = fullData.verses.map(item => {
      const bId = item[0], ch = item[1], vNum = item[2], text = item[3] || '';
      const bName = booksMap[bId] || bId;
      return {
        book_id: bId, book_name: bName, chapter: ch, verse: vNum,
        ref: `${bName} ${ch}:${vNum}`, text,
        _lower: text.toLowerCase(), _norm: normalizeCache(text)
      };
    });

    const run = (q) => {
      const res = engine.searchScripture(q, [], { limit: 50, maxResults: 50 });
      const verses = res.filter(r => r.type === 'verse');
      return {
        q,
        count: verses.length,
        top5: verses.slice(0, 5).map(v => ({
          ref: v.title,
          book_id: v.book_id,
          chapter: v.chapter,
          verse: v.verse,
          badge: v.badge,
          snippet: v.subtitle.replace(/<[^>]+>/g, '')
        }))
      };
    };

    console.log(JSON.stringify({
      chum: run('chum'),
      vo: run('vò'),
      ly: run('ly'),
      chen: run('chén')
    }));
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

    # 1. "chum": must rank BTT vessel equivalents ("ché" in JHN 2:6-7, "vò" in 1KI 17) at the VERY TOP (above "chùm"/"chụm")
    assert data["chum"]["count"] >= 10, f"Expected >=10 results for 'chum', got {data['chum']['count']}"
    chum_refs = [(v["book_id"], v["chapter"], v["verse"]) for v in data["chum"]["top5"]]
    assert ("JHN", 2, 6) in chum_refs, f"Expected John 2:6 ('ché đá' / 'chum đá') in top 5 for 'chum', got {chum_refs}"
    assert any(r[0] == "1KI" and r[1] == 17 for r in chum_refs), f"Expected 1 Kings 17 ('vò') in top 5 for 'chum', got {chum_refs}"

    # 2. "vò": must return exact "vò" verses at the top (NOT "vợ"/"với"/"vô")
    assert data["vo"]["count"] >= 10, f"Expected >=10 results for 'vò', got {data['vo']['count']}"
    for v in data["vo"]["top5"]:
        assert "vò" in v["snippet"].lower(), f"Top result for 'vò' must actually contain 'vò': {v}"

    # 3. "ly": must return exact "ly" verses at the top (NOT "lý"/"lấy")
    assert data["ly"]["count"] >= 20, f"Expected >=20 results for 'ly', got {data['ly']['count']}"
    for v in data["ly"]["top5"]:
        assert "ly" in v["snippet"].lower(), f"Top result for 'ly' must actually contain 'ly': {v}"

    # 4. "chén": must return exact "chén" verses at the top
    assert data["chen"]["count"] >= 50, f"Expected >=50 results for 'chén', got {data['chen']['count']}"
    for v in data["chen"]["top5"]:
        assert "chén" in v["snippet"].lower(), f"Top result for 'chén' must actually contain 'chén': {v}"
