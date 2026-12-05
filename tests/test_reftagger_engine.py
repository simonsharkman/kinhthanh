# -*- coding: utf-8 -*-
"""
Unit tests for Logos Native Bilingual RefTagger Engine (js/reftagger-engine.js).
Verifies:
1. Module exports, wiring in js/app.js, and responsive styles in css/components.css
2. Zero external RefTagger CDN dependencies (preserves Lighthouse Performance)
3. Accurate Vietnamese + English 66-book Scripture reference extraction via Node.js runtime
4. Zero false positives on invalid chapters or ordinary numbers/times
"""

import json
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_reftagger_wired_and_styled():
    rt_js = (ROOT_DIR / "js" / "reftagger-engine.js").read_text(encoding="utf-8")
    assert "export class LogosRefTagger" in rt_js
    assert "export function extractScriptureReferences" in rt_js
    assert "export const refTaggerEngine" in rt_js
    assert "MutationObserver" in rt_js
    assert "'CSB'" in rt_js
    assert "api.reftagger.com" not in rt_js

    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "import { refTaggerEngine } from './reftagger-engine.js';" in app_js
    assert "refTaggerEngine.init(" in app_js

    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    assert ".logos-reftag" in comp_css
    assert ".logos-reftagger-tooltip" in comp_css
    assert ".reftag-ver-pill" in comp_css


def test_reftagger_node_runtime_bilingual_extraction():
    node_script = """
    import('./js/reftagger-engine.js').then(mod => {
      const sample = 'Xem lời hứa tại Sáng-thế Ký 3:15, Ê-sai 53:5-6, Giăng 3:16, 1 Cô-rinh-tô 13:4-7, ' +
        'Mác đoạn 3 câu 13, Khải-huyền 21:4, John 1:1, Rom. 8:28, và Gen 1:1-3. ' +
        'Không bắt nhầm giờ 8:30 hay năm 2026 hay Giăng 99:1.';
      const refs = mod.extractScriptureReferences(sample);
      console.log(JSON.stringify(refs));
    }).catch(err => {
      console.error(err);
      process.exit(1);
    });
    """
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8"
    )
    assert res.returncode == 0, f"Node error: {res.stderr}"
    refs = json.loads(res.stdout.strip())

    got = [(r["bookId"], r["chapter"], r["verseStart"], r["verseEnd"]) for r in refs]
    expected = [
        ("GEN", 3, 15, 15),
        ("ISA", 53, 5, 6),
        ("JHN", 3, 16, 16),
        ("1CO", 13, 4, 7),
        ("MRK", 3, 13, 13),
        ("REV", 21, 4, 4),
        ("JHN", 1, 1, 1),
        ("ROM", 8, 28, 28),
        ("GEN", 1, 1, 3),
    ]
    assert got == expected, f"Mismatch:\nGot:      {got}\nExpected: {expected}"
