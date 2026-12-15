# -*- coding: utf-8 -*-
"""
Regression tests for v5.4.10:
1. Omni-Search persistent event delegation, AI Topic Study Modal & AI Copilot Modal fallback
2. Theme-safe contrast on .search-item-ai cards (Parchment / Light / Sepia / Classic HTTLVN)
3. Portal Reader method and element ID integrity (no broken this.loadPassage or #portal-tab-reader)
4. All topics in data/ai-theological-topics.json map to valid Bible book files
"""

import json
import re
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_app_js_omni_search_delegation_and_modals():
    app_js = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")

    # Persistent delegation on searchDropdown
    assert "searchDropdown.addEventListener('click'" in app_js
    assert "e.target.closest('.ai-passage-chip')" in app_js
    assert "e.target.closest('.search-item')" in app_js
    assert "isPointerDownInDropdown" in app_js

    # AI Topic & AI Copilot modals wired cleanly
    assert "async openAITopicModal(topicId)" in app_js
    assert "this.openAITopicModal(item.dataset.topicId)" in app_js
    assert "async openAICopilotModal(initialQuery = null)" in app_js
    assert "this.openAICopilotModal(query)" in app_js
    assert "ai-modal-input" in app_js
    assert "ai-modal-output" in app_js

    # Broken Portal Reader references eradicated
    assert "this.loadPassage(" not in app_js
    assert "getElementById('portal-tab-reader')" not in app_js
    assert "getElementById('portal-tab-reader-panel')" in app_js


def test_components_css_ai_card_theme_contrast_and_cache_bust():
    css = (ROOT_DIR / "css" / "components.css").read_text(encoding="utf-8")

    assert "rgba(20, 20, 28" not in css
    assert "rgba(30, 30, 42" not in css
    assert '[data-theme="parchment"] .search-item-ai' in css
    assert '[data-theme="light"] .search-item-ai' in css
    assert '[data-theme="sepia"] .search-item-ai' in css
    assert '[data-theme="classic-httlvn"] .search-item-ai' in css
    assert ".ai-topic-open-hint" in css
    assert ".ai-study-passage-card" in css
    assert ".ai-copilot-modal-wrap" in css

    # Verify zero font-weight 800/900 regression
    assert len(re.findall(r"font-weight:\s*(?:800|900)\b", css)) == 0

    html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    assert re.search(r"css/components\.css\?v=5\.4\.(?:1[0-9]|[2-9]\d)", html)
    assert re.search(r"js/app\.js\?v=5\.4\.(?:1[0-9]|[2-9]\d)", html)


def test_ai_theological_topics_data_integrity():
    topics_path = ROOT_DIR / "data" / "ai-theological-topics.json"
    assert topics_path.exists()
    topics = json.loads(topics_path.read_text(encoding="utf-8"))
    assert isinstance(topics, list) and len(topics) >= 15

    for topic in topics:
        assert topic.get("id"), f"Topic missing id: {topic}"
        assert topic.get("title"), f"Topic {topic.get('id')} missing title"
        assert topic.get("ai_insight"), f"Topic {topic.get('id')} missing ai_insight"
        passages = topic.get("passages")
        assert isinstance(passages, list) and len(passages) >= 1, f"Topic {topic.get('id')} has no passages"
        for p in passages:
            assert p.get("ref"), f"Passage missing ref in {topic.get('id')}"
            assert p.get("book_id"), f"Passage missing book_id in {topic.get('id')}"
            book_file = ROOT_DIR / "data" / "bibles" / f"{p['book_id']}.json"
            assert book_file.exists(), f"Missing Bible book file {book_file} for topic {topic.get('id')}"
