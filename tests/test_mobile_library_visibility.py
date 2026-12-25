# -*- coding: utf-8 -*-
"""
Regression tests for v5.4.19:
Christian Library (Thư Viện Cơ Đốc) & Bible Audio visibility on mobile phone views.
"""

import re
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
LIB_URL = "https://thuviencodoclogos.vercel.app"


def test_mobile_library_and_audio_markup_in_index_html():
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")

    # All 4 mobile / portal surfaces link to Thư Viện Cơ Đốc Logos
    for el_id in (
        "mobile-header-library-btn",
        "mobile-dash-library-card",
        "portal-item-library",
        "mobile-menu-library-btn",
    ):
        m = re.search(rf'<a\b(?=[^>]*\bid="{el_id}")(?=[^>]*\bhref="{re.escape(LIB_URL)}")[^>]*>', html)
        assert m is not None, f"Missing or wrong href for #{el_id}"

    # Audio shortcuts present on mobile dashboard and drawer
    assert 'id="mobile-dash-audio-card"' in html
    assert 'id="mobile-menu-audio-btn"' in html
    assert 'data-action="audio"' in html
    assert 'data-nav="audio"' in html

    # Cache bust bumped to v5.4.19+
    assert re.search(r"css/layout\.css\?v=5\.4\.(?:19|[2-9]\d)", html)
    assert re.search(r"css/components\.css\?v=5\.4\.(?:19|[2-9]\d)", html)
    assert re.search(r"js/app\.js\?v=5\.4\.(?:19|[2-9]\d)", html)


def test_mobile_library_js_wiring():
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    assert "action === 'audio'" in app_js
    assert "targetNav === 'audio'" in app_js
    assert "document.getElementById('search-modal')" not in app_js
    assert "this.openHTTLVNSearchModal();" in app_js


def test_mobile_library_css_desktop_and_phone_rules():
    layout_css = (ROOT_DIR / "css" / "layout.css").read_text(encoding="utf-8")
    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")

    # Desktop hides mobile-only header pill; mobile shows it inline-flex
    desk_start = layout_css.find("@media (min-width: 992px)")
    mob_start = layout_css.find("@media (max-width: 991px)")
    assert desk_start != -1 and mob_start != -1
    assert "#mobile-header-library-btn" in layout_css[desk_start:mob_start]
    mob_block = layout_css[mob_start:]
    assert re.search(r"#mobile-header-library-btn\s*\{[^}]*display:\s*inline-flex\s*!important", mob_block, re.DOTALL)

    # Components styles + top-level Safari-safe keyframes
    assert "a.mobile-dash-card" in comp_css
    assert ".mobile-dash-card.card-amber" in comp_css
    assert ".mobile-dash-card.card-emerald" in comp_css
    assert "a.mobile-drawer-library-link" in comp_css
    assert ".mobile-drawer-audio-btn" in comp_css
    kf_pos = comp_css.find("@keyframes slideDrawerFromLeft")
    assert kf_pos != -1 and kf_pos < comp_css.find("@media (max-width: 991px) {\n  /* 1. Lưới Thẻ Thao Tác Nhanh")

    assert not re.search(r"font-weight:\s*(?:800|900)\b", comp_css)


def test_mobile_header_high_contrast_on_olive_bg():
    layout_css = (ROOT_DIR / "css" / "layout.css").read_text(encoding="utf-8")
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    assert re.search(r"css/layout\.css\?v=5\.4\.(?:2[0-9]|[3-9]\d)", html)

    # Crisp light-on-dark rules for olive #main-header across all 7 themes
    assert re.search(r"\.mobile-drawer-toggle-btn\s*\{[^}]*color:\s*#ffffff", layout_css, re.DOTALL)
    assert re.search(r"\.mobile-header-search-btn\s*\{[^}]*color:\s*#ffffff", layout_css, re.DOTALL)
    assert re.search(r"\.mobile-header-search-btn\s+i\s*\{[^}]*color:\s*#fde68a", layout_css, re.DOTALL)
    assert re.search(r"#main-header\s+#primary-version-trigger\s*\{[^}]*border:\s*1px\s+solid\s+#f7e07b", layout_css, re.DOTALL)
    assert re.search(r"#mobile-header-compare-btn\s*\{[^}]*background:\s*#f5d162", layout_css, re.DOTALL)
    assert re.search(r"#book-nav-trigger\s*\{[^}]*flex:\s*0\s+0\s+auto\s*!important", layout_css, re.DOTALL)
    assert not re.search(r"font-weight:\s*(?:800|900)\b", layout_css)
