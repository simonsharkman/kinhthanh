# -*- coding: utf-8 -*-
"""
Regression tests for v5.4.11: Default Pure-Light Theme (White Page, Ink-Black Text)
and WCAG AA contrast polish across layout, components, and state defaults.
"""

import re
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_index_html_defaults_to_light_white_theme():
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    head = html.split("</head>")[0]

    assert 'data-theme="light"' in head
    assert "background-color:#ffffff" in head
    assert "color-scheme:light" in head
    assert "var theme = raw ? JSON.parse(raw) : 'light';" in head
    assert '<meta name="theme-color" content="#ffffff">' in head
    assert '<span id="current-theme-label">Trắng</span>' in html


def test_state_js_defaults_to_light_with_empty_storage():
    result = subprocess.run(
        [
            "node",
            "-e",
            """
            global.window = { innerWidth: 1440, scrollTo: () => {}, pageYOffset: 0 };
            global.document = {
              documentElement: { setAttribute: () => {}, scrollTop: 0 },
              getElementById: () => null,
              querySelectorAll: () => [],
              body: { classList: { toggle: () => {} } }
            };
            global.localStorage = {
              _data: {},
              getItem(k) { return this._data[k] || null; },
              setItem(k, v) { this._data[k] = v; },
              removeItem(k) { delete this._data[k]; }
            };
            import('./js/state.js').then(({ state, THEMES_LIST }) => {
              if (state.currentTheme !== 'light') process.exit(1);
              if (THEMES_LIST[0].id !== 'light') process.exit(2);
              console.log('DEFAULT_LIGHT_OK');
            }).catch(err => { console.error(err); process.exit(3); });
            """,
        ],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert "DEFAULT_LIGHT_OK" in result.stdout


def test_design_tokens_and_light_contrast_rules():
    tokens = (ROOT_DIR / "css" / "design-tokens.css").read_text(encoding="utf-8")
    root_block = tokens.split('[data-theme="dark"]')[0]
    assert "--bg-primary: #ffffff;" in root_block
    assert "--text-primary: #111111;" in root_block
    assert '[data-theme="dark"]' in tokens
    assert "--bg-primary: #0c1018;" in tokens.split('[data-theme="dark"]')[1]

    layout_css = (ROOT_DIR / "css" / "layout.css").read_text(encoding="utf-8")
    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")

    for selector in (
        ".admin-banner",
        ".genre-pill.active",
        ".drawer-tab-btn.active",
    ):
        assert selector in layout_css

    for selector in (
        ".parallel-verse-card",
        ".portal-audio-player-bar",
        ".mobile-dash-card",
        ".mobile-drawer-sheet",
        ".app-toast",
        ".parallel-add-versions-btn",
    ):
        assert selector in comp_css

    assert len(re.findall(r"font-weight:\s*(?:800|900)\b", layout_css)) == 0
    assert len(re.findall(r"font-weight:\s*(?:800|900)\b", comp_css)) == 0


def test_portal_sidebar_sticky_on_desktop():
    comp_css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")
    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")

    match = re.search(
        r"@media\s*\(min-width:\s*992px\)\s*\{[^}]*\.portal-sidebar\s*\{([^}]*)\}",
        comp_css,
        re.DOTALL,
    )
    assert match, "Desktop @media (min-width: 992px) .portal-sidebar rule must exist"
    sidebar_rule = match.group(1)
    assert "position: sticky;" in sidebar_rule
    assert "top: 72px;" in sidebar_rule
    assert "max-height: calc(100vh - 84px);" in sidebar_rule
    assert "overflow-y: auto;" in sidebar_rule

    assert '[data-theme="light"] #portal-reader-chapter-container' in comp_css
    assert "css/components.css?v=5.4.12" in html
