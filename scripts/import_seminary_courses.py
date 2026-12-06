"""
Import all linked Seminary textbooks from codocnhandn into local JSON files
under E:/kinhthanh/data/seminary/courses/{course_id}.json so learners read
everything directly inside Kinh Thanh Logos with ZERO external redirects.
"""
import concurrent.futures
import html as html_lib
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(r"E:\kinhthanh")
OUT_DIR = ROOT / "data" / "seminary" / "courses"
OUT_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR = Path(r"C:\Users\Admin\.gemini\antigravity\brain\76ece833-3e94-448f-b30d-436134bd1bd9\scratch\seminary_crawl")
CACHE_DIR.mkdir(parents=True, exist_ok=True)

PROGRAMS_PATH = ROOT / "data" / "seminary-programs.json"


def normalize_url(url: str) -> str:
    """Percent-encode non-ASCII path parts safely for urllib."""
    parsed = urllib.parse.urlsplit(url)
    path = urllib.parse.quote(urllib.parse.unquote(parsed.path), safe="/:@!$&'()*+,;=-._~")
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, path, parsed.query, ""))


def fetch_html(url: str, cache_name: str = None) -> str:
    if cache_name:
        cf = CACHE_DIR / cache_name
        if cf.exists():
            return cf.read_text(encoding="utf-8")
    norm = normalize_url(url)
    req = urllib.request.Request(norm, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=25) as r:
        raw = r.read().decode("utf-8", errors="replace")
    if cache_name:
        (CACHE_DIR / cache_name).write_text(raw, encoding="utf-8")
    return raw


def clean_text(s: str) -> str:
    s = html_lib.unescape(s or "")
    s = s.replace("\u00a0", " ").replace("\u200b", "").replace("\ufeff", "")
    # Clean legacy VNI artifacts & detached accents (Orthography Immunity)
    s = re.sub(r"\bAáy\b", "Ấy", s)
    s = re.sub(r"\baáy\b", "ấy", s)
    s = re.sub(r"[\u00b4\u02ca\u0060\u02cb]", "", s)
    # Fix stray spaces inside Vietnamese words caused by broken inline spans
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


def extract_blocks_from_html(raw_html: str) -> list[dict]:
    """Extract clean ordered heading/paragraph blocks from Google Sites <section>s."""
    sections = re.findall(r"<section\b[^>]*>([\s\S]*?)</section>", raw_html, flags=re.I)
    blocks = []
    seen_title_once = set()

    for sec in sections:
        # Remove scripts/styles/svg
        s = re.sub(r"<script[\s\S]*?</script>", " ", sec, flags=re.I)
        s = re.sub(r"<style[\s\S]*?</style>", " ", s, flags=re.I)
        s = re.sub(r"<svg[\s\S]*?</svg>", " ", s, flags=re.I)

        # Replace <br> with newline inside paragraphs so lines stay tidy
        s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)

        # Find block elements: h1..h4, p, li
        tokens = re.findall(r"<(h[1-4]|p|li)\b[^>]*>([\s\S]*?)</\1>", s, flags=re.I)
        for tag, inner in tokens:
            tag = tag.lower()
            text = re.sub(r"<[^>]+>", "", inner)
            # Split multi-line paragraphs cleanly
            sub_lines = [clean_text(ln) for ln in text.splitlines() if clean_text(ln)]
            for ln in sub_lines:
                if len(ln) <= 1 and not ln.isdigit():
                    continue
                if ln in ("Tiếp Theo ==>", "Quay lại", "Trở về", "Embedded Files"):
                    continue
                btype = "h2" if tag in ("h1", "h2") else ("h3" if tag in ("h3", "h4") else ("li" if tag == "li" else "p"))
                # Avoid duplicate banner title right at top
                if len(blocks) < 3 and ln.lower() in seen_title_once:
                    continue
                if len(blocks) < 3:
                    seen_title_once.add(ln.lower())
                blocks.append({"type": btype, "text": ln})

    return blocks


def extract_sublinks(raw_html: str, base_url: str) -> list[tuple[str, str]]:
    """Extract ordered internal codocnhandn sub-links from <section> content."""
    sections = re.findall(r"<section\b[^>]*>([\s\S]*?)</section>", raw_html, flags=re.I)
    base_norm = urllib.parse.unquote(base_url).rstrip("/").lower()
    links = []
    seen = {base_norm}
    for s in sections:
        for m in re.finditer(r'<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)</a>', s, flags=re.I):
            href = html_lib.unescape(m.group(1))
            label = clean_text(re.sub(r"<[^>]+>", " ", m.group(2)))
            if not href.startswith("/site/codocnhandn/"):
                continue
            full_u = "https://sites.google.com" + href
            key = urllib.parse.unquote(full_u).rstrip("/").lower()
            if key in seen or not label:
                continue
            # Ignore generic site-wide navigation links if any
            if any(x in key for x in ["/giới-thiệu/viện-thần-học/giáo-trình-"]):
                if "phúc-âm-cộng-quan" not in key and "nhập-môn-quản-trị-học" not in key:
                    continue
            seen.add(key)
            links.append((label, full_u))
    return links


CHAPTER_HEADING_RE = re.compile(
    r"^(?:"
    r"(?:CHƯƠNG|Chương|BÀI|Bài|PHẦN|Phần)\s+(?:THỨ\s+)?(?:[0-9]+|[IVXLCDM]+|MỘT|HAI|BA|BỐN|NĂM|SÁU|BẢY|TÁM|CHÍN|MƯỜI|NHẤT|NHÌ)"
    r"|(?:[IVXLCDM]+)\.\s+[A-ZÀ-Ỹ]"
    r")",
    re.UNICODE,
)


def split_blocks_into_chapters(blocks: list[dict], default_title: str) -> list[dict]:
    """Split a long single-page textbook into clean navigable chapters."""
    total_chars = sum(len(b["text"]) for b in blocks)
    if total_chars < 22000 or len(blocks) < 25:
        return [{"id": "ch-1", "title": default_title, "blocks": blocks}]

    # Try heading-based split first
    chapters = []
    cur_title = "Giới Thiệu & Mở Đầu"
    cur_blocks = []

    for b in blocks:
        txt = b["text"]
        is_chap_header = (
            len(txt) <= 130
            and (
                CHAPTER_HEADING_RE.match(txt)
                or (b["type"] == "h2" and sum(len(x["text"]) for x in cur_blocks) > 4000)
            )
        )
        if is_chap_header and cur_blocks and sum(len(x["text"]) for x in cur_blocks) > 1800:
            chapters.append({"title": cur_title, "blocks": cur_blocks})
            cur_title = txt[:110]
            cur_blocks = [{"type": "h2", "text": txt}]
        else:
            cur_blocks.append(b)

    if cur_blocks:
        chapters.append({"title": cur_title, "blocks": cur_blocks})

    # If heading split didn't break up giant chunks (>45k chars), further chunk nicely
    final_chapters = []
    for ch in chapters:
        ch_chars = sum(len(b["text"]) for b in ch["blocks"])
        if ch_chars <= 48000:
            final_chapters.append(ch)
        else:
            part_idx = 1
            buf = []
            buf_len = 0
            for b in ch["blocks"]:
                buf.append(b)
                buf_len += len(b["text"])
                if buf_len >= 28000:
                    final_chapters.append({
                        "title": f"{ch['title']} (Phần {part_idx})",
                        "blocks": buf,
                    })
                    buf = []
                    buf_len = 0
                    part_idx += 1
            if buf:
                final_chapters.append({
                    "title": f"{ch['title']} (Phần {part_idx})" if part_idx > 1 else ch["title"],
                    "blocks": buf,
                })

    # Assign sequential IDs
    for idx, ch in enumerate(final_chapters, 1):
        ch["id"] = f"ch-{idx}"
    return final_chapters


def detect_author(blocks: list[dict]) -> str:
    for b in blocks[:12]:
        m = re.search(r"(?:Tác giả|Soạn giả|Biên soạn)\s*[:\-]\s*(.+)", b["text"], flags=re.I)
        if m:
            return m.group(1).strip()[:100]
    return ""


# Courses whose sub-links are actual chapters to crawl and embed
MULTI_CHAPTER_COURSES = {
    "bth-107",  # Chứng Đạo Cá Nhân + 2 giáo trình phụ
    "bth-108",  # Biện Giáo (Phần I, II, III, IV)
    "bth-203",  # Đạo Đức Cơ Đốc - William Barclay (9 chương)
    "bth-205",  # Mục Vụ Tư Vấn (sub-pages)
    "bth-401",  # Thánh Kinh Nhập Môn (10 chương)
    "bth-507",  # Phúc Âm Cộng Quan (sub-pages)
    "bth-510",  # Phúc Âm Lu-ca (Giới thiệu + Phần 1 + Lược khảo)
}


def crawl_course(course: dict) -> dict | None:
    cid = course["id"]
    url = course.get("resource_url")
    if not url or "tailieu.vn" in url:
        return None

    try:
        raw = fetch_html(url, f"{cid}.html")
    except Exception as e:
        print(f"  [SKIP] {cid}: fetch error {e}")
        return None

    main_blocks = extract_blocks_from_html(raw)
    main_chars = sum(len(b["text"]) for b in main_blocks)
    if main_chars < 150:
        print(f"  [EMPTY] {cid} ({course['title_vi']}): only {main_chars} chars on source page")
        return None

    chapters = []
    if cid in MULTI_CHAPTER_COURSES:
        # Keep main overview page as Chapter 1 if substantial
        if main_chars >= 400:
            chapters.append({
                "id": "ch-1",
                "title": f"Tổng Quan — {course['title_vi']}",
                "blocks": main_blocks,
            })

        # Crawl sublinks (and for bth-108 check 1 extra depth for Phần II/III/IV)
        sublinks = extract_sublinks(raw, url)
        visited = {urllib.parse.unquote(url).rstrip("/").lower()}
        queue = list(sublinks)
        sub_idx = 0
        while queue and sub_idx < 25:
            label, sub_url = queue.pop(0)
            key = urllib.parse.unquote(sub_url).rstrip("/").lower()
            if key in visited:
                continue
            visited.add(key)
            sub_idx += 1
            try:
                sub_raw = fetch_html(sub_url, f"{cid}_sub_{sub_idx}.html")
                sub_blocks = extract_blocks_from_html(sub_raw)
                sub_chars = sum(len(b["text"]) for b in sub_blocks)
                if sub_chars >= 200:
                    sub_chaps = split_blocks_into_chapters(sub_blocks, label)
                    for sc in sub_chaps:
                        if len(sub_chaps) == 1:
                            sc["title"] = label
                        chapters.append(sc)
                # For Biện Giáo / Lu-ca, follow next-part links (Phần II, III, IV...)
                if cid in ("bth-108", "bth-510", "bth-205"):
                    for nxt_label, nxt_url in extract_sublinks(sub_raw, sub_url):
                        nxt_key = urllib.parse.unquote(nxt_url).rstrip("/").lower()
                        if nxt_key not in visited and any(
                            k in nxt_key for k in ("biện-giáo/", "phúc-âm-lu-ca/", "mục-vụ-tư-vấn/")
                        ):
                            queue.append((nxt_label, nxt_url))
            except Exception as e:
                print(f"    [SUB-ERR] {cid} {label}: {e}")

        for i, ch in enumerate(chapters, 1):
            ch["id"] = f"ch-{i}"
    else:
        chapters = split_blocks_into_chapters(main_blocks, course["title_vi"])

    all_text = " ".join(b["text"] for ch in chapters for b in ch["blocks"])
    word_count = len(all_text.split())
    author = detect_author(main_blocks)

    payload = {
        "id": cid,
        "title_vi": course["title_vi"],
        "title_en": course.get("title_en", ""),
        "author": author,
        "word_count": word_count,
        "chapter_count": len(chapters),
        "chapters": chapters,
    }
    out_file = OUT_DIR / f"{cid}.json"
    out_file.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = out_file.stat().st_size / 1024
    print(f"  [OK] {cid} | {course['title_vi']} | {len(chapters)} chs | {word_count:,} words | {size_kb:.1f} KB")
    return {
        "id": cid,
        "author": author,
        "word_count": word_count,
        "chapter_count": len(chapters),
        "course_file": f"data/seminary/courses/{cid}.json",
    }


def main():
    db = json.loads(PROGRAMS_PATH.read_text(encoding="utf-8"))
    target_courses = []
    for p in db["programs"]:
        for g in p["groups"]:
            for c in g["courses"]:
                if c.get("resource_url"):
                    target_courses.append(c)

    imported = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futs = {ex.submit(crawl_course, c): c["id"] for c in target_courses}
        for f in concurrent.futures.as_completed(futs):
            res = f.result()
            if res:
                imported[res["id"]] = res

    # Cross-link shared local textbooks to matching M.Div., M.A.M., D.Min., D.C.E. courses!
    SHARED_MAP = {
        "bth-104": ["tôn giáo đối chiếu", "các tôn giáo tại việt nam"],
        "bth-108": ["biện giáo", "biện giải"],
        "bth-202": ["quản trị hội thánh", "lãnh đạo và điều hành hội thánh", "lãnh đạo tổ chức", "lãnh đạo thuộc linh"],
        "bth-203": ["đạo đức cơ đốc", "đạo đức cơ đốc giáo", "đạo đức người hầu việc chúa"],
        "bth-205": ["mục vụ tư vấn", "tư vấn mục vụ", "tâm vấn mục vụ", "tâm vấn kinh thánh"],
        "bth-206": ["phương pháp hướng dẫn học kinh thánh", "giải nghĩa kinh thánh", "giải kinh nâng cao", "thông diễn kinh thánh"],
        "bth-210": ["công tác mục sư", "chức vụ chăn bầy", "thánh chức mục vụ"],
        "bth-304": ["phương pháp viết luận văn", "phương pháp viết khảo luận", "phương pháp nghiên cứu thần học"],
        "bth-305": ["lịch sử cơ đốc giáo tại việt nam"],
        "bth-306": ["lược sử hội thánh", "lịch sử cơ đốc giáo", "lịch sử cơ đốc thế giới"],
        "bth-307": ["đại cương cơ đốc giáo dục", "cơ đốc giáo dục", "cơ đốc giáo dục mục vụ"],
        "bth-510": ["phúc âm lu-ca", "lu-ca & công-vụ"],
        "bth-512": ["công vụ các sứ đồ"],
    }

    # Remove ALL external URLs (source_url, resource_url) and attach local_course metadata!
    db["institution"].pop("source_url", None)
    linked_total = 0
    for p in db["programs"]:
        p.pop("source_url", None)
        for g in p["groups"]:
            for c in g["courses"]:
                c.pop("resource_url", None)
                meta = imported.get(c["id"])
                if not meta:
                    t_low = c["title_vi"].strip().lower()
                    for src_id, aliases in SHARED_MAP.items():
                        if src_id in imported and t_low in aliases:
                            meta = imported[src_id]
                            break
                if meta:
                    c["local_course_id"] = meta["id"]
                    c["course_file"] = meta["course_file"]
                    c["chapter_count"] = meta["chapter_count"]
                    c["word_count"] = meta["word_count"]
                    if meta["author"]:
                        c["author"] = meta["author"]
                    linked_total += 1

    PROGRAMS_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total_mb = sum(f.stat().st_size for f in OUT_DIR.glob("*.json")) / (1024 * 1024)
    print(f"\nDONE! Imported {len(imported)} unique textbooks ({total_mb:.2f} MB), linked to {linked_total} courses across all 5 programs. ZERO external links remain!")


if __name__ == "__main__":
    main()
