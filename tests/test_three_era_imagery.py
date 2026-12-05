import json
import os
import subprocess
from pathlib import Path

ROOT = Path(r"E:\kinhthanh")


def test_metaphors_database_has_three_eras_and_clean_spelling():
    db_path = ROOT / "data" / "metaphors-database.json"
    data = json.loads(db_path.read_text(encoding="utf-8"))
    assert isinstance(data, list) and len(data) >= 17
    raw_text = db_path.read_text(encoding="utf-8")
    assert "rằn chiên" not in raw_text

    for m in data:
        assert "epoch_1_ot" in m and m["epoch_1_ot"].get("description")
        assert "epoch_2_incarnation" in m and m["epoch_2_incarnation"].get("description")
        assert "epoch_3_parousia" in m and m["epoch_3_parousia"].get("description")
        assert isinstance(m.get("search_keywords"), list) and len(m["search_keywords"]) >= 1


def test_ai_assistant_contains_three_era_study_rule():
    ai_js = (ROOT / "js" / "ai-assistant.js").read_text(encoding="utf-8")
    assert "Thời Kỳ Cựu Ước" in ai_js
    assert "Thời Kỳ Giáng Trần" in ai_js
    assert "Thời Kỳ Tái Lâm" in ai_js
    assert "QUY TẮC NGHIÊN CỨU KINH THÁNH TAM KỲ" in ai_js.upper()


def test_app_wires_three_era_imagery_search_and_css():
    app_js = (ROOT / "js" / "app.js").read_text(encoding="utf-8")
    css_text = (ROOT / "css" / "components.css").read_text(encoding="utf-8")
    assert "bindThreeEraImagerySearch(drawerBody" in app_js
    assert "loadFullBibleIndex()" in app_js
    assert "searchImageryAcrossThreeEras(" in app_js
    assert ".three-era-rule-banner" in css_text
    assert ".imagery-3era-search-box" in css_text
    assert ".metaphor-three-eras-stack" in css_text
    assert ".imagery-3era-matrix" in css_text


def test_hermeneutics_three_era_runtime_search_against_full_bible():
    script = r"""
import fs from 'fs';
import { pathToFileURL } from 'url';

const mod = await import(pathToFileURL('E:/kinhthanh/js/hermeneutics-engine.js').href);
const engine = mod.hermeneuticsEngine;
const fullIndex = JSON.parse(fs.readFileSync('E:/kinhthanh/data/bible-full-index.json', 'utf-8'));

// Verify epoch classification
const otEra = engine.classifyVerseEpoch('ISA', 53, 7, 'như chiên con bị dắt đến hàng làm thịt');
const incEra = engine.classifyVerseEpoch('JHN', 1, 29, 'Kìa, Chiên Con của Đức Chúa Trời');
const parEra = engine.classifyVerseEpoch('REV', 5, 6, 'một Chiên Con ở đó, như đã bị giết');

// Verify whole-Bible search for "chiên con" across all 31,102 verses
const res = engine.searchImageryAcrossThreeEras('chiên con', fullIndex, null);
// Verify word-boundary protection for "men" (must not match "a-men" or "mến")
const resMen = engine.searchImageryAcrossThreeEras('men', fullIndex, null);
const menFalsePositive = [...resMen.eras.ot, ...resMen.eras.incarnation, ...resMen.eras.parousia]
  .some(v => !/(?<![a-zA-Z\u00C0-\u1EF9])men(?![a-zA-Z\u00C0-\u1EF9])/i.test(v.text));

const html = engine.renderImagerySearchResultsHTML(res, 'all');
const banner = engine.renderThreeEraRuleBanner();

console.log(JSON.stringify({
  bookCount: Object.keys(fullIndex.books).length,
  indexCount: fullIndex.verses.length,
  otEra,
  incEra,
  parEra,
  total: res.total,
  isAllThreeErasMatched: res.isAllThreeErasMatched,
  counts: res.counts,
  menTotal: resMen.total,
  menFalsePositive,
  hasVerifyBadge: html.includes('Xác nhận Tam Kỳ'),
  hasAllThreeInBanner: banner.includes('Thời Kỳ Cựu Ước') && banner.includes('Thời Kỳ Giáng Trần') && banner.includes('Thời Kỳ Tái Lâm')
}));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    out = json.loads(proc.stdout.strip())
    assert out["bookCount"] == 66
    assert out["indexCount"] == 31102
    assert out["otEra"] == "ot"
    assert out["incEra"] == "incarnation"
    assert out["parEra"] == "parousia"
    assert out["total"] >= 80
    assert out["isAllThreeErasMatched"] is True
    assert out["counts"]["ot"] > 0
    assert out["counts"]["incarnation"] > 0
    assert out["counts"]["parousia"] > 0
    assert out["menTotal"] > 0
    assert out["menFalsePositive"] is False
    assert out["hasVerifyBadge"] is True
    assert out["hasAllThreeInBanner"] is True
