import os

def test_arial_typography_prioritized_in_tokens():
    tokens_path = os.path.join(r'E:\kinhthanh', 'css', 'design-tokens.css')
    assert os.path.exists(tokens_path), "design-tokens.css must exist"
    with open(tokens_path, 'r', encoding='utf-8') as f:
        content = f.read()

    # Arial must be the primary prioritized font in key typography variables
    assert "--font-brand: Arial" in content
    assert "--font-heading: Arial" in content
    assert "--font-bible: Arial" in content
    assert "--font-scripture: Arial" in content
    assert "--font-ui: Arial" in content

def test_arial_typography_enforced_in_layout():
    layout_path = os.path.join(r'E:\kinhthanh', 'css', 'layout.css')
    assert os.path.exists(layout_path), "layout.css must exist"
    with open(layout_path, 'r', encoding='utf-8') as f:
        content = f.read()

    assert "GLOBAL ARIAL TYPOGRAPHY OVERRIDE" in content
    assert "font-family: Arial, Helvetica" in content

def test_portal_view_uses_arial():
    comp_path = os.path.join(r'E:\kinhthanh', 'css', 'components.css')
    assert os.path.exists(comp_path), "components.css must exist"
    with open(comp_path, 'r', encoding='utf-8') as f:
        content = f.read()

    assert "font-family: Arial, Helvetica, 'Noto Serif', sans-serif;" in content


def test_zero_arial_black_vietnamese_diacritic_mismatch():
    """Prevent Windows Arial Black (800/900) missing Vietnamese glyphs falling back to serif Playfair Display."""
    import re
    root = r'E:\kinhthanh'

    with open(os.path.join(root, 'css', 'design-tokens.css'), 'r', encoding='utf-8') as f:
        tokens = f.read()
    assert "'Playfair Display'" not in tokens, "--font-brand/--font-heading must not fall back to serif Playfair Display"
    assert "'Be Vietnam Pro'" in tokens, "Vietnamese-complete sans-serif fallback must be present in design tokens"

    for rel in ('css/components.css', 'css/layout.css'):
        with open(os.path.join(root, rel), 'r', encoding='utf-8') as f:
            css = f.read()
        bad = re.findall(r'font-weight:\s*(?:800|900)\b', css)
        assert len(bad) == 0, f"{rel} still contains {len(bad)} occurrences of font-weight 800/900 (triggers Windows Arial Black Vietnamese bug)"
