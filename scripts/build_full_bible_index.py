"""Build compact full 66-book (31,102 verses) Vietnamese BTT index for Whole-Bible 3-Era Imagery Search."""
import json
from pathlib import Path

ROOT = Path(r"E:\kinhthanh")
BOOKS_META_PATH = ROOT / "data" / "books-metadata.json"
BIBLES_DIR = ROOT / "data" / "bibles"
OUT_PATH = ROOT / "data" / "bible-full-index.json"


def main():
    books_meta = json.loads(BOOKS_META_PATH.read_text(encoding="utf-8"))
    book_names = {}
    ordered_ids = []
    for b in books_meta:
        bid = (b.get("id") or b.get("book_id") or "").upper()
        if not bid:
            continue
        ordered_ids.append(bid)
        book_names[bid] = b.get("name_vi") or bid

    rows = []
    books_covered = 0
    for bid in ordered_ids:
        fpath = BIBLES_DIR / f"{bid}.json"
        if not fpath.exists():
            continue
        data = json.loads(fpath.read_text(encoding="utf-8"))
        chapters = data.get("chapters") or {}
        if not chapters:
            continue
        books_covered += 1
        sorted_chs = sorted(chapters.keys(), key=lambda x: int(x) if str(x).isdigit() else 0)
        for ch_key in sorted_chs:
            ch_num = int(ch_key)
            verses = chapters[ch_key]
            if isinstance(verses, dict):
                v_items = sorted(verses.items(), key=lambda kv: int(kv[0]) if str(kv[0]).isdigit() else 0)
                for v_key, v_obj in v_items:
                    v_num = int(v_key)
                    txt = _extract_text(v_obj)
                    if txt:
                        rows.append([bid, ch_num, v_num, txt])
            elif isinstance(verses, list):
                for idx, v_obj in enumerate(verses, 1):
                    v_num = int(v_obj.get("verse_num") or v_obj.get("verse") or idx) if isinstance(v_obj, dict) else idx
                    txt = _extract_text(v_obj)
                    if txt:
                        rows.append([bid, ch_num, v_num, txt])

    payload = {
        "books": book_names,
        "verses": rows,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = OUT_PATH.stat().st_size / (1024 * 1024)
    print(f"Built {OUT_PATH.name}: {books_covered} books, {len(rows)} verses, {size_mb:.2f} MB")


def _extract_text(v_obj):
    if isinstance(v_obj, str):
        return v_obj.strip()
    if not isinstance(v_obj, dict):
        return ""
    trans = v_obj.get("translations") or {}
    for key in ("BTT", "BDM", "KTHD", "CGKPV"):
        val = trans.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    for key in ("text_primary", "text"):
        val = v_obj.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


if __name__ == "__main__":
    main()
