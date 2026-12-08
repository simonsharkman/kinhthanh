# -*- coding: utf-8 -*-
"""
Regression tests for v5.4.4: Zero White Flash (FOUC Immunity) on Initial Page Load.
Verifies:
1. Core CSS (design-tokens, layout, components) load synchronously as standard <link rel="stylesheet">
   so the browser never renders an unstyled white flash before styles arrive.
2. Critical inline CSS includes `.hidden` rule and dark initial background matching :root.
3. Synchronous theme pre-boot script runs in <head> before first paint for all 7 themes.
"""

from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_core_stylesheets_load_synchronously_to_prevent_white_fouc():
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")

    # Core stylesheets must be synchronous <link rel="stylesheet"> (not async rel="preload")
    assert '<link rel="stylesheet" href="css/design-tokens.css' in html
    assert '<link rel="stylesheet" href="css/layout.css' in html
    assert '<link rel="stylesheet" href="css/components.css' in html

    assert 'rel="preload" href="css/design-tokens.css' not in html
    assert 'rel="preload" href="css/layout.css' not in html
    assert 'rel="preload" href="css/components.css' not in html


def test_critical_inline_css_and_theme_preboot_in_head():
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    head = html.split("</head>")[0]

    # Root element has immediate dark background & color-scheme before CSS parses
    assert 'background-color:#0c1018' in head
    assert 'color-scheme:dark' in head

    # Critical inline CSS hides .hidden modals/views immediately
    assert '.hidden, [hidden] { display: none !important; }' in head

    # Synchronous pre-boot script restores saved theme from localStorage before first paint
    assert 'id="logos-theme-preboot"' in head
    assert "localStorage.getItem('logos_pref_theme')" in head
    for theme_id in ("dark", "midnight", "sage", "parchment", "sepia", "light", "classic-httlvn"):
        assert f"'{theme_id}'" in head
