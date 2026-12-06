"""Regression tests for v5.4.0: Content-First Compact Reading Layout & Text-Color Verse Highlight."""

import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_highlight_verse_text_tokens_defined_for_all_themes():
    """Every theme (default + 6 alternates) must define --highlight-verse-text for crisp text-color highlighting."""
    with open(os.path.join(ROOT, "css", "design-tokens.css"), "r", encoding="utf-8") as f:
        tokens = f.read()

    occurrences = re.findall(r"--highlight-verse-text\s*:", tokens)
    assert len(occurrences) >= 7, f"Expected --highlight-verse-text across all 7 themes, found {len(occurrences)}"

    # Tighter default line-height for compact content-first reading (<= 1.7)
    m = re.search(r"--bible-line-height\s*:\s*([0-9.]+)", tokens)
    assert m and float(m.group(1)) <= 1.7, f"Expected compact --bible-line-height <= 1.7, got {m.group(1) if m else None}"


def test_verse_highlight_shifts_text_color_without_heavy_glow_box():
    """Highlighted verses must change text & verse-number color cleanly without bulky box-shadow glow."""
    with open(os.path.join(ROOT, "css", "layout.css"), "r", encoding="utf-8") as f:
        layout = f.read()

    assert "color: var(--highlight-verse-text, var(--accent-gold)) !important;" in layout
    assert ".verse-item.verse-highlight-active .verse-text" in layout
    assert ".verse-item.verse-highlight-active .verse-number" in layout

    # Ensure compact verse list gap (<= 0.4rem) & verse item column gap (<= 0.75rem)
    m_list_gap = re.search(r"\.chapter-verses-list\s*\{[^}]*gap:\s*([0-9.]+)rem", layout)
    assert m_list_gap and float(m_list_gap.group(1)) <= 0.4, "Verse list gap must be compact (<= 0.4rem)"

    m_item_gap = re.search(r"\.verse-item\s*\{[^}]*gap:\s*([0-9.]+)rem", layout)
    assert m_item_gap and float(m_item_gap.group(1)) <= 0.75, "Verse item gap must be compact (<= 0.75rem)"

    # Desktop drawer tabs must sit on a single horizontal row (flex-wrap: nowrap)
    m_tabs = re.search(r"\.drawer-tabs\s*\{([^}]*)\}", layout)
    assert m_tabs and "flex-wrap: nowrap" in m_tabs.group(1), "Desktop .drawer-tabs must be a single compact row"

    # Drawer header info must sit inline on 1 row
    m_hdr_info = re.search(r"\.drawer-header-info\s*\{([^}]*)\}", layout)
    assert m_hdr_info and "display: flex" in m_hdr_info.group(1), ".drawer-header-info must keep title + badge inline"


def test_parallel_cards_zero_wasted_whitespace():
    """Parallel translation cards inside Drawer must have zero double-stacked margins and tight header-to-text spacing."""
    with open(os.path.join(ROOT, "css", "components.css"), "r", encoding="utf-8") as f:
        comp = f.read()

    m_grid = re.search(r"\.parallel-grid\s*\{[^}]*gap:\s*([0-9.]+)rem", comp)
    assert m_grid and float(m_grid.group(1)) <= 0.5, "Parallel grid gap must be compact (<= 0.5rem)"

    m_drawer_card = re.search(r"#drawer-inspector\s+\.parallel-verse-card\s*\{([^}]*)\}", comp)
    assert m_drawer_card and "margin-bottom: 0;" in m_drawer_card.group(1), "Drawer parallel cards must not double-stack margin-bottom"

    m_drawer_hdr = re.search(r"#drawer-inspector\s+\.parallel-card-header\s*\{([^}]*)\}", comp)
    assert m_drawer_hdr, "#drawer-inspector .parallel-card-header missing"
    mb = re.search(r"margin-bottom:\s*([0-9.]+)rem", m_drawer_hdr.group(1))
    assert mb and float(mb.group(1)) <= 0.25, "Drawer card header margin-bottom must be <= 0.25rem"

    # Audio reading active verse also shifts text color cleanly
    m_read = re.search(r"\.verse-item\.verse-reading-active\s+\.verse-text\s*\{([^}]*)\}", comp)
    assert m_read and "--highlight-verse-text" in m_read.group(1)
