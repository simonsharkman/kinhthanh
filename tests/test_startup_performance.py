from pathlib import Path

ROOT = Path(r"E:\kinhthanh")


def test_bible_engine_defers_heavy_search_index_and_caches_book_json():
    be_js = (ROOT / "js" / "bible-engine.js").read_text(encoding="utf-8")

    # 1. init() must NOT unconditionally fetch 1.33MB bible-search-index.json on boot
    init_start = be_js.find("async init(")
    init_end = be_js.find("async loadSearchData()", init_start)
    init_block = be_js[init_start:init_end]
    assert "loadSearchData()" not in init_block, "bibleEngine.init() must not download 1.33MB search index on boot"
    assert "preloadPassage" in init_block

    # 2. In-memory book JSON cache prevents re-parsing 1.9MB JHN.json on chapter change
    assert "this.bookJsonCache = {};" in be_js
    assert "this.bookJsonCache[bookId]" in be_js

    # 3. loadPassage() must NOT block main chapter render waiting for TSK cross-refs
    lp_start = be_js.find("async loadPassage(")
    lp_end = be_js.find("// 2. Try IndexedDB", lp_start)
    lp_block = be_js[lp_start:lp_end]
    assert "await tskPromise" not in lp_block


def test_app_init_uses_critical_path_and_idle_deferral():
    app_js = (ROOT / "js" / "app.js").read_text(encoding="utf-8")

    assert "ensureSecondaryEnginesLoaded()" in app_js
    assert "scheduleIdleTask(" in app_js
    assert "bibleEngine.init({ preloadPassage: false })" in app_js

    # Portal view must not silently fetch 1.93MB JHN.json when Devotion tab is active
    rp_start = app_js.find("renderPortalView()")
    rp_end = app_js.find("updateAdminBannerUI(", rp_start)
    rp_block = app_js[rp_start:rp_end]
    assert "isReaderTabVisible" in rp_block
