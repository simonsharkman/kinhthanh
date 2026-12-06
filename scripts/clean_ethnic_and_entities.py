"""
Clean HTML space/punctuation entities (&emsp;, &ensp;, &nbsp;, &lang;, &rang;),
Unicode em/en spaces, and legacy Eth (Ð/ð -> Đ/đ) across all static Bible JSON
files while strictly preserving all authentic Ede, Jarai, Mnong, Bru, Hmong,
Vietnamese, and English diacritics (including 'Aê Diê', 'ơ̆', 'ư̆', 'ƀ', 'č', 'ñ').
"""
import html
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(r"E:\kinhthanh")
TARGET_DIRS = [
    ROOT / "data" / "bibles",
    ROOT / "data" / "httlvn",
    ROOT / "data" / "cgkpv",
    ROOT / "data" / "kthd",
    ROOT / "data" / "csb",
]
TARGET_FILES = [
    ROOT / "data" / "default-bible-passages.json",
]

HTML_ENTITY_RE = re.compile(r"&(?:nbsp|ensp|emsp|thinsp|lang|rang|ldquo|rdquo|lsquo|rsquo|mdash|ndash|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);")
UNICODE_SPACES_RE = re.compile(r"[\u00a0\u2002-\u200a\u202f\u205f\u3000]+")


def clean_str(s: str) -> str:
    if not isinstance(s, str) or not s:
        return s
    orig = s
    if HTML_ENTITY_RE.search(s):
        s = re.sub(r"&(?:nbsp|ensp|emsp|thinsp|#160|#8194|#8195|#8201);", " ", s, flags=re.I)
        s = s.replace("&lang;", "‹").replace("&rang;", "›")
        s = html.unescape(s)
    s = s.replace("\u00d0", "Đ").replace("\u00f0", "đ")
    s = UNICODE_SPACES_RE.sub(" ", s)
    s = s.replace("\u200b", "").replace("\ufeff", "")
    s = re.sub(r"[ \t]{2,}", " ", s).strip()
    s = unicodedata.normalize("NFC", s)
    return s if s != orig else orig


def walk_and_clean(obj, stats):
    if isinstance(obj, str):
        cleaned = clean_str(obj)
        if cleaned != obj:
            stats["changed"] += 1
        return cleaned
    if isinstance(obj, list):
        return [walk_and_clean(x, stats) for x in obj]
    if isinstance(obj, dict):
        return {k: walk_and_clean(v, stats) for k, v in obj.items()}
    return obj


def main():
    total_files_modified = 0
    total_strings_cleaned = 0

    all_files = []
    for d in TARGET_DIRS:
        if d.exists():
            all_files.extend(sorted(d.glob("*.json")))
    for f in TARGET_FILES:
        if f.exists():
            all_files.append(f)

    for fp in all_files:
        raw = fp.read_text(encoding="utf-8")
        data = json.loads(raw)
        stats = {"changed": 0}
        cleaned = walk_and_clean(data, stats)
        if stats["changed"] > 0:
            fp.write_text(json.dumps(cleaned, ensure_ascii=False, indent=2), encoding="utf-8")
            total_files_modified += 1
            total_strings_cleaned += stats["changed"]
            print(f"  [CLEANED] {fp.relative_to(ROOT)} ({stats['changed']} strings)")

    print(f"\nDONE! Modified {total_files_modified} files, cleaned {total_strings_cleaned} strings.")


if __name__ == "__main__":
    main()
