"""Regression tests for v5.3.0: Ethnic Minority Orthography Immunity, HTML Entity Sanitization & Dedicated Unicode Font Stack."""

import glob
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_runtime_ede_orthography_and_html_entity_cleaning():
    """Verify via Node.js that cleanScriptureText & parseHTTLVNChapterHtml preserve 'Aê Diê',
    decode &emsp;/&ensp;/&nbsp;/&lang;/&rang;, normalize Eth (Ð->Đ), and still heal Vietnamese VNI."""
    node_script = r"""
import { bibleEngine } from './js/bible-engine.js';

const assert = (cond, msg) => {
  if (!cond) {
    console.error('ASSERT FAILED:', msg);
    process.exit(1);
  }
};

// 1. Ede sacred name 'Aê Diê' MUST NEVER become 'Ă Diê' (with or without versionCode)
const edeSample = 'Ơ Yêhôwa, Aê Diê kơ phung kahan, hlei pô myang msĕ si ih, Ơ Yêhôwa?';
assert(bibleEngine.cleanScriptureText(edeSample, 'EDE') === edeSample, 'EDE cleanScriptureText corrupted Aê Diê');
assert(bibleEngine.cleanScriptureText(edeSample, 'RRB') === edeSample, 'RRB cleanScriptureText corrupted Aê Diê');
assert(bibleEngine.cleanScriptureText(edeSample) === edeSample, 'Default cleanScriptureText corrupted Aê Diê');

// 2. Ethnic versions identified accurately
for (const code of ['EDE', 'RRB', 'JARAI', 'JBSV', 'MNONG', 'BBSV', 'BRU', 'HMONG_W', 'HMOWSV', 'HMONG_B', 'HMOBSV', 'DAO', 'IUMINR']) {
  assert(bibleEngine.isEthnicVersion(code) === true, `Expected ${code} to be ethnic version`);
  assert(bibleEngine.isVietnameseVersion(code) === false, `Expected ${code} NOT to be Vietnamese version`);
}
for (const code of ['BTT', 'VI1934', 'BDM', 'KTHD', 'CGKPV', 'BD2011', 'NVB', 'BPT', 'RVV11']) {
  assert(bibleEngine.isEthnicVersion(code) === false, `Expected ${code} NOT to be ethnic version`);
  assert(bibleEngine.isVietnameseVersion(code) === true, `Expected ${code} to be Vietnamese version`);
}

// 3. Vietnamese VNI auto-healing still works cleanly on Vietnamese versions
assert(bibleEngine.cleanScriptureText('Aên bánh và Eùp-ra-im và Aáy là Oâi', 'BTT') === 'Ăn bánh và Ép-ra-im và Ấy là Ôi', 'Vietnamese VNI healing failed');

// 4. Legacy Eth (Ð/ð -> Đ/đ) normalized across ALL versions (e.g. HTTLVN BD2011)
assert(bibleEngine.cleanScriptureText('\u00d0ức Chúa Trời \u00f0ã phán', 'BD2011') === 'Đức Chúa Trời đã phán', 'BD2011 Eth normalization failed');

// 5. HTML whitespace & angle entities decoded cleanly across ALL versions
const entitySample = '&emsp;&emsp;Ơ Yêhôwa, Aê Diê&emsp;&emsp;&emsp;Klei sĭt suôr&nbsp;&nbsp;&lang;hăl&rang;';
const cleanedEntity = bibleEngine.cleanScriptureText(entitySample, 'EDE');
assert(!cleanedEntity.includes('&emsp;') && !cleanedEntity.includes('&nbsp;') && !cleanedEntity.includes('&lang;'), `Entities remained: ${cleanedEntity}`);
assert(!/\s{2,}/.test(cleanedEntity), `Multiple spaces remained: ${cleanedEntity}`);
assert(cleanedEntity === 'Ơ Yêhôwa, Aê Diê Klei sĭt suôr ‹hăl›', `Unexpected cleaned text: ${cleanedEntity}`);

// 6. Live HTTLVN HTML parser strips &emsp; poetic indentation gaps and preserves 'Aê Diê'
const httlvnHtml = `
<div id="bible-content">
  <span class="verse v_89_7"><sup>7</sup>&emsp;&emsp;Aê Diê jing pô arăng huĩ hlăm klei bi kƀĭn phung doh jăk.</span>
  <span class="verse v_89_8"><sup>8</sup>&emsp;&emsp;Ơ Yêhôwa, Aê Diê kơ phung kahan, hlei pô myang msĕ si ih, Ơ Yêhôwa?<br/>&emsp;&emsp;&emsp;Klei sĭt suôr ih dôk jŭm ih.</span>
</div>
`;
const parsed = bibleEngine.parseHTTLVNChapterHtml(httlvnHtml);
assert(parsed && Object.keys(parsed).length === 2, `Expected 2 verses parsed, got ${parsed ? Object.keys(parsed).length : 0}`);
assert(parsed[7] === 'Aê Diê jing pô arăng huĩ hlăm klei bi kƀĭn phung doh jăk.', `Verse 7 mismatch: ${parsed[7]}`);
assert(parsed[8] === 'Ơ Yêhôwa, Aê Diê kơ phung kahan, hlei pô myang msĕ si ih, Ơ Yêhôwa? Klei sĭt suôr ih dôk jŭm ih.', `Verse 8 mismatch: ${parsed[8]}`);

console.log('ALL_ETHNIC_RUNTIME_CHECKS_PASSED');
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    assert res.returncode == 0, f"Node test failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}"
    assert "ALL_ETHNIC_RUNTIME_CHECKS_PASSED" in res.stdout


def test_static_bible_datasets_zero_raw_html_entities_and_zero_a_die_corruption():
    """Audit all static Bible JSON datasets to ensure 0 raw HTML space/angle entities and 0 'Ă Diê' corruptions."""
    patterns = [
        os.path.join(ROOT, "data", "bibles", "*.json"),
        os.path.join(ROOT, "data", "cgkpv", "*.json"),
        os.path.join(ROOT, "data", "kthd", "*.json"),
        os.path.join(ROOT, "data", "csb", "*.json"),
        os.path.join(ROOT, "data", "httlvn", "*.json"),
        os.path.join(ROOT, "data", "default-bible-passages.json"),
    ]
    bad_entity_re = re.compile(r"&(?:emsp|ensp|nbsp|thinsp|lang|rang|#160|#8194|#8195);", re.IGNORECASE)
    bad_ede_re = re.compile(r"\bĂ\s+Diê\b")

    hits = []
    files_checked = 0
    for pat in patterns:
        for fp in glob.glob(pat):
            files_checked += 1
            with open(fp, "r", encoding="utf-8") as f:
                content = f.read()
            if bad_entity_re.search(content):
                hits.append(f"HTML entity in {os.path.relpath(fp, ROOT)}")
            if bad_ede_re.search(content):
                hits.append(f"'Ă Diê' corruption in {os.path.relpath(fp, ROOT)}")

    assert files_checked >= 66, f"Expected at least 66 static Bible JSON files, checked {files_checked}"
    assert not hits, f"Found residual corruption in static Bible datasets: {hits[:10]}"


def test_dedicated_ethnic_font_stack_and_opentype_mark_positioning():
    """Verify Noto Sans is loaded in index.html, --font-ethnic token is defined, and .ethnic-script-text applies mark/mkmk features."""
    with open(os.path.join(ROOT, "index.html"), "r", encoding="utf-8") as f:
        html = f.read()
    assert "family=Noto+Sans:" in html, "index.html must preload Noto Sans for Central Highlands diacritics"
    assert "css/design-tokens.css?v=5.3.0" in html
    assert "css/layout.css?v=5.3.0" in html
    assert "./js/bible-engine.js?v=5.3.0" in html
    assert "./js/storage.js?v=5.3.0" in html
    assert "js/app.js?v=5.3.0" in html

    with open(os.path.join(ROOT, "css", "design-tokens.css"), "r", encoding="utf-8") as f:
        tokens = f.read()
    assert "--font-ethnic:" in tokens
    assert "'Noto Sans'" in tokens

    with open(os.path.join(ROOT, "css", "layout.css"), "r", encoding="utf-8") as f:
        layout = f.read()
    assert ".ethnic-script-text" in layout
    assert 'var(--font-ethnic' in layout
    assert '"mark" 1, "mkmk" 1' in layout

    # Ensure .ethnic-script-text rule appears AFTER the global Arial override so it takes precedence
    arial_idx = layout.find("GLOBAL ARIAL TYPOGRAPHY OVERRIDE")
    ethnic_idx = layout.find(".ethnic-script-text")
    assert arial_idx != -1 and ethnic_idx > arial_idx, ".ethnic-script-text must be declared after GLOBAL ARIAL TYPOGRAPHY OVERRIDE"


def test_storage_auto_heal_version_flag_present():
    """Ensure storage.js clears stale IndexedDB/localStorage caches for v5.3.0 ethnic text healing."""
    with open(os.path.join(ROOT, "js", "storage.js"), "r", encoding="utf-8") as f:
        storage_js = f.read()
    assert "ethnic_clean_v530" in storage_js
