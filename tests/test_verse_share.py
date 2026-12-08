# -*- coding: utf-8 -*-
"""
Unit & Integration tests for Verse Share Studio (v5.4.2 - js/verse-share.js).
Verifies:
1. Modal markup, trigger buttons across all reading surfaces, and importmap entry in index.html
2. Clean JS wiring in app.js, bible-engine.js, and reftagger-engine.js
3. Theme-compatible & mobile-safe CSS rules in css/components.css
4. Node.js runtime verification of deep-link generation, citation formatting,
   multi-verse range payloads, link toggling, and multi-platform share URLs.
"""

import json
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_verse_share_html_modal_and_triggers():
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")

    # Modal & controls
    assert 'id="verse-share-modal"' in html
    assert 'id="verse-share-ref-badge"' in html
    assert 'id="verse-share-range-dec"' in html
    assert 'id="verse-share-range-inc"' in html
    assert 'id="verse-share-version-select"' in html
    assert 'id="verse-share-include-link"' in html
    assert 'id="verse-share-preview-text"' in html
    assert 'id="verse-share-link-preview"' in html
    assert 'id="verse-share-native-btn"' in html
    assert 'id="verse-share-copy-all-btn"' in html
    assert 'id="verse-share-copy-link-btn"' in html

    # All social & messaging platforms
    for plat in ("facebook", "zalo", "messenger", "telegram", "threads", "x", "whatsapp", "email"):
        assert f'data-share-platform="{plat}"' in html, f"Missing share platform button: {plat}"

    # Entry-point trigger buttons across views
    assert 'id="drawer-share-verse-btn"' in html
    assert 'id="popout-share-btn"' in html
    assert 'id="portal-devotion-share-btn"' in html

    # ImportMap & cache busting
    assert '"./js/verse-share.js"' in html


def test_verse_share_js_wiring_across_modules():
    share_js = (ROOT_DIR / "js" / "verse-share.js").read_text(encoding="utf-8")
    assert "export function buildVerseDeepLink" in share_js
    assert "export function formatVerseCitation" in share_js
    assert "export function formatSharePayload" in share_js
    assert "export function buildPlatformShareUrls" in share_js
    assert "export const verseShareEngine" in share_js

    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "import { verseShareEngine } from './verse-share.js';" in app_js
    assert "verseShareEngine.init(" in app_js
    assert "verseShareEngine.openShareModal(" in app_js
    assert "drawer-share-verse-btn" in app_js
    assert "popout-share-btn" in app_js
    assert "portal-devotion-share-btn" in app_js
    assert "card-share-btn" in app_js
    assert "verse-share-inline-btn" in app_js
    assert "compare-share-btn" in app_js

    bible_js = (ROOT_DIR / "js" / "bible-engine.js").read_text(encoding="utf-8")
    assert "verse-share-inline-btn" in bible_js
    assert "compare-share-btn" in bible_js

    reftag_js = (ROOT_DIR / "js" / "reftagger-engine.js").read_text(encoding="utf-8")
    assert "reftag-tip-share" in reftag_js
    assert "onShareCallback" in reftag_js


def test_verse_share_css_styles_and_mobile_safety():
    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    for sel in (
        ".verse-share-inline-btn",
        ".card-share-btn",
        ".compare-share-btn",
        ".devotion-share-chip",
        ".reftag-tip-share-btn",
        ".verse-share-modal-card",
        ".verse-share-platforms-grid",
        ".verse-share-plat-btn",
        ".verse-share-copy-row",
        ".verse-share-native-btn",
    ):
        assert sel in comp_css, f"Missing CSS selector: {sel}"

    # Zero-clutter inline share button stays hidden until hover/active
    assert "opacity: 0;" in comp_css
    assert ".verse-item.verse-highlight-active .verse-share-inline-btn" in comp_css


def test_verse_share_node_runtime_payload_and_urls():
    node_script = """
    import('./js/verse-share.js').then(mod => {
      const single = mod.formatSharePayload({
        bookName: 'Giăng',
        bookId: 'JHN',
        chapter: 3,
        verseStart: 16,
        verseEnd: 16,
        versionCode: 'BTT',
        verses: [{ verse_num: 16, text: 'Vì Đức Chúa Trời yêu thương thế gian, đến nỗi đã ban Con một của Ngài.' }],
        includeLink: true
      });

      const rangeNoLink = mod.formatSharePayload({
        bookName: 'Thi-thiên',
        bookId: 'PSA',
        chapter: 23,
        verseStart: 1,
        verseEnd: 2,
        versionCode: 'CGKPV',
        verses: [
          { verse_num: 1, text: 'CHÚA là mục tử chăn dắt tôi, tôi chẳng thiếu thốn gì.' },
          { verse_num: 2, text: 'Trong đồng cỏ xanh tươi, Người cho tôi được nghỉ ngơi.' }
        ],
        includeLink: false
      });

      const desktopUrls = mod.buildPlatformShareUrls(single, false);
      const mobileUrls = mod.buildPlatformShareUrls(single, true);

      console.log(JSON.stringify({ single, rangeNoLink, desktopUrls, mobileUrls }));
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
    assert res.returncode == 0, f"Node runtime error: {res.stderr}"
    data = json.loads(res.stdout.strip())

    # Single verse assertions
    s = data["single"]
    assert s["citation"] == "Giăng 3:16 (BTT)"
    assert s["url"] == "https://kinhthanhlogos.vercel.app/#bible/JHN/3/16?v=BTT"
    assert "Vì Đức Chúa Trời yêu thương thế gian" in s["quoteOnly"]
    assert "— Giăng 3:16 (BTT)" in s["quoteOnly"]
    assert s["url"] in s["text"]

    # Range without link assertions
    r = data["rangeNoLink"]
    assert r["citation"] == "Thi-thiên 23:1–2 (CGKPV)"
    assert "1 CHÚA là mục tử" in r["quoteOnly"]
    assert "2 Trong đồng cỏ xanh tươi" in r["quoteOnly"]
    assert r["url"] not in r["text"]

    # Platform URL assertions
    d_urls = data["desktopUrls"]
    m_urls = data["mobileUrls"]
    assert d_urls["facebook"].startswith("https://www.facebook.com/sharer/sharer.php?u=")
    assert "quote=" in d_urls["facebook"]
    assert d_urls["zalo"] == "https://chat.zalo.me/"
    assert m_urls["zalo"] == "https://zalo.me/"
    assert d_urls["messenger"] == "https://www.messenger.com/"
    assert m_urls["messenger"].startswith("fb-messenger://share/?link=")
    assert d_urls["telegram"].startswith("https://t.me/share/url?url=")
    assert d_urls["threads"].startswith("https://www.threads.net/intent/post?text=")
    assert d_urls["x"].startswith("https://twitter.com/intent/tweet?text=")
    assert d_urls["whatsapp"].startswith("https://wa.me/?text=")
    assert d_urls["email"].startswith("mailto:?subject=")


def test_text_selection_floating_toolbar_and_link_below_verse():
    """Verify v5.4.3 floating selection Copy & Share toolbar, click guards, and web link directly below highlighted verse."""
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    assert 'id="verse-selection-toolbar"' in html
    assert 'id="vst-share-btn"' in html
    assert 'id="vst-copy-btn"' in html
    assert 'id="vst-ref-label"' in html

    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    assert ".verse-selection-toolbar" in comp_css
    assert ".vst-btn-share" in comp_css
    assert ".vst-btn-copy" in comp_css

    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "window.getSelection" in app_js
    assert "getPassageContext" in app_js

    share_js = (ROOT_DIR / "js" / "verse-share.js").read_text(encoding="utf-8")
    assert "bindSelectionToolbarEvents" in share_js
    assert "extractSelectionContext" in share_js
    assert "showSelectionToolbar" in share_js

    # Node.js runtime verification for highlighted excerpt + link positioned directly below verse
    node_script = """
    import('./js/verse-share.js').then(mod => {
      const highlighted = mod.formatSharePayload({
        bookName: 'Giăng',
        bookId: 'JHN',
        chapter: 3,
        verseStart: 16,
        verseEnd: 16,
        versionCode: 'BTT',
        customSelectedText: '16   Vì Đức Chúa Trời yêu thương thế gian, đến nỗi đã ban Con một của Ngài',
        includeLink: true
      });
      console.log(JSON.stringify(highlighted));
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
    assert res.returncode == 0, f"Node runtime error: {res.stderr}"
    h = json.loads(res.stdout.strip())
    lines = h["text"].splitlines()
    assert lines[0] == "“Vì Đức Chúa Trời yêu thương thế gian, đến nỗi đã ban Con một của Ngài”"
    assert lines[1] == "— Giăng 3:16 (BTT)"
    assert lines[2] == "https://kinhthanhlogos.vercel.app/#bible/JHN/3/16?v=BTT"

