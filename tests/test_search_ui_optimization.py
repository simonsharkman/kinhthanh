# -*- coding: utf-8 -*-
"""
Regression tests for v5.4.17:
Search UI optimization — portaled #search-dropdown escaping #main-header stacking
context, dimming backdrop, viewport-clamped positioning, sticky topbar, WCAG AA
badge/highlight contrast across all themes, and maximized #httlvn-search-modal.
"""

import re
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_search_dropdown_portal_backdrop_and_topbar():
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")

    # HTML retains #search-dropdown for backwards compatibility
    assert 'id="search-dropdown"' in html
    assert re.search(r"css/components\.css\?v=5\.4\.(?:1[7-9]|[2-9]\d)", html)
    assert re.search(r"js/app\.js\?v=5\.4\.(?:1[7-9]|[2-9]\d)", html)

    # Runtime portaling & viewport clamping in app.js
    assert "search-dropdown-backdrop" in app_js
    assert "document.body.appendChild(searchDropdown)" in app_js
    assert "searchDropdown.classList.add('is-portaled')" in app_js
    assert "positionSearchDropdown" in app_js
    assert "showSearchDropdown" in app_js
    assert "hideSearchDropdown" in app_js
    assert "search-dropdown-topbar" in app_js
    assert "search-dropdown-close-btn" in app_js
    assert "search-dropdown-expand-btn" in app_js
    assert "search-dropdown-list" in app_js
    assert "isPointerDownInDropdown" in app_js

    # CSS layering above overlays (#portal-audio-player-bar is z-index 2000)
    assert ".search-dropdown-backdrop" in css
    assert "z-index: 2350" in css
    assert ".search-dropdown.is-portaled" in css
    assert "z-index: 2400" in css
    assert ".modal-overlay" in css
    assert re.search(r"\.modal-overlay\s*\{[^}]*z-index:\s*2500\b", css, re.DOTALL)
    assert ".search-dropdown-topbar" in css
    assert ".search-dropdown-list" in css


def test_search_badge_highlight_and_modal_readability():
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
    css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")

    # Light-theme badge & highlight contrast rules
    assert '[data-theme="light"] .search-item-badge.ai-badge' in css
    assert '[data-theme="light"] .search-item-badge.verse-badge' in css
    assert '[data-theme="light"] .httlvn-search-hint code' in css
    assert '[data-theme="light"] .stats-tab.active' in css
    assert '[data-theme="light"] .httlvn-result-ref' in css

    # Modal expanded size, auto-collapsing hint, and mobile full-bleed rules
    assert "max-width: 980px !important;" in css
    assert ".httlvn-search-card.has-results .httlvn-search-hint" in css
    assert "classList.add('has-results')" in app_js
    assert "100dvh" in css
    assert "badge-coord-tag" in css

    # Guardrails: zero forbidden font weights or muddy dark literals
    assert "rgba(20, 20, 28" not in css
    assert "rgba(30, 30, 42" not in css
    assert not re.search(r"font-weight:\s*(?:800|900)\b", css)
