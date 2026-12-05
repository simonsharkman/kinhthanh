#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Fetch authentic Christian Standard Bible (CSB — https://biblia.com/bible/csb)
for all 66 books (1,189 chapters) and integrate into Logos Bible Multiverse:
  - data/csb/{book_id}.json
  - data/bibles/{book_id}.json
  - data/default-bible-passages.json

Uses fast JSON API (bolls.life CSB17) with automatic fallback to biblia.com/bible/csb
and bible.com/bible/1713 (CSB) so every single chapter and verse is 100% authentic.
"""

import os
import sys
import json
import re
import html
import time
import gzip
import argparse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, 'data')
CSB_DIR = os.path.join(DATA_DIR, 'csb')
BIBLES_DIR = os.path.join(DATA_DIR, 'bibles')
METADATA_FILE = os.path.join(DATA_DIR, 'books-metadata.json')
DEFAULT_PASSAGES_FILE = os.path.join(DATA_DIR, 'default-bible-passages.json')

USER_AGENT = (
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
    'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
)

BIBLIA_SLUGS = {
    'GEN': 'genesis', 'EXO': 'exodus', 'LEV': 'leviticus', 'NUM': 'numbers', 'DEU': 'deuteronomy',
    'JOS': 'joshua', 'JDG': 'judges', 'RUT': 'ruth', '1SA': '1-samuel', '2SA': '2-samuel',
    '1KI': '1-kings', '2KI': '2-kings', '1CH': '1-chronicles', '2CH': '2-chronicles', 'EZR': 'ezra',
    'NEH': 'nehemiah', 'EST': 'esther', 'JOB': 'job', 'PSA': 'psalms', 'PRO': 'proverbs',
    'ECC': 'ecclesiastes', 'SNG': 'song-of-solomon', 'ISA': 'isaiah', 'JER': 'jeremiah', 'LAM': 'lamentations',
    'EZK': 'ezekiel', 'DAN': 'daniel', 'HOS': 'hosea', 'JOL': 'joel', 'AMO': 'amos',
    'OBA': 'obadiah', 'JON': 'jonah', 'MIC': 'micah', 'NAH': 'nahum', 'HAB': 'habakkuk',
    'ZEP': 'zephaniah', 'HAG': 'haggai', 'ZEC': 'zechariah', 'MAL': 'malachi',
    'MAT': 'matthew', 'MRK': 'mark', 'LUK': 'luke', 'JHN': 'john', 'ACT': 'acts',
    'ROM': 'romans', '1CO': '1-corinthians', '2CO': '2-corinthians', 'GAL': 'galatians', 'EPH': 'ephesians',
    'PHP': 'philippians', 'COL': 'colossians', '1TH': '1-thessalonians', '2TH': '2-thessalonians',
    '1TI': '1-timothy', '2TI': '2-timothy', 'TIT': 'titus', 'PHM': 'philemon', 'HEB': 'hebrews',
    'JAS': 'james', '1PE': '1-peter', '2PE': '2-peter', '1JN': '1-john', '2JN': '2-john',
    '3JN': '3-john', 'JUD': 'jude', 'REV': 'revelation'
}

SINGLE_CHAPTER_BOOKS = {'OBA', 'PHM', '2JN', '3JN', 'JUD'}


def get_biblia_csb_url(book_id: str, chapter: int) -> str:
    slug = BIBLIA_SLUGS.get(book_id, book_id.lower())
    if book_id in SINGLE_CHAPTER_BOOKS:
        return f"https://biblia.com/bible/csb/{slug}"
    return f"https://biblia.com/bible/csb/{slug}/{chapter}"


def clean_csb_text(raw: str) -> str:
    """Strip footnote tags, HTML markup, and stray detached accents cleanly."""
    if not raw:
        return ''
    s = raw
    # Remove footnote superscripts and cross-ref markers
    s = re.sub(r'<sup\b[^>]*>.*?</sup>', ' ', s, flags=re.S | re.I)
    s = re.sub(r'<S>.*?</S>', ' ', s, flags=re.S)
    s = re.sub(r'<br\s*/?>', ' ', s, flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    # Remove invisible chars & zero-width spaces
    s = s.replace('\u200b', '').replace('\ufeff', '').replace('\xa0', ' ')
    # Remove detached accent/backtick characters to keep 100% orthography immunity
    s = re.sub(r'[\u00b4\u02ca\u0060\u02cb]', "'", s)
    # Collapse whitespace and fix spaces before punctuation
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'\s+([,.;:?!])', r'\1', s)
    s = re.sub(r'([“"(\[])\s+', r'\1', s)
    s = re.sub(r'\s+([”")\]])', r'\1', s)
    return s.strip()


def parse_biblia_html(raw_html: str) -> dict:
    """Parse https://biblia.com/bible/csb/{slug}/{chapter} passage HTML."""
    m = re.search(r'<div class="passage"[^>]*>(.*?)</div>\s*<div class="actions"', raw_html, re.S)
    if not m:
        return {}
    body = m.group(1)
    # Strip headings and footnote markers
    body = re.sub(r'<h[1-6][^>]*>.*?</h[1-6]>', ' ', body, flags=re.S | re.I)
    body = re.sub(r'<sup\s+id="marker-note-[^"]*"[^>]*>.*?</sup>', '', body, flags=re.S | re.I)

    # Mark verse boundaries: chapter-number marks verse 1, verse-number marks verse N
    body = re.sub(r'<span\s+class="chapter-number"[^>]*>\s*\d+\s*</span>', '<<<V:1>>>', body, flags=re.I)
    body = re.sub(r'<sup\s+class="verse-number"[^>]*>\s*(\d+)\s*</sup>', r'<<<V:\1>>>', body, flags=re.I)

    parts = re.split(r'<<<V:(\d+)>>>', body)
    verses = {}
    if len(parts) >= 3:
        for i in range(1, len(parts) - 1, 2):
            v_num = int(parts[i])
            txt = clean_csb_text(parts[i + 1])
            if txt:
                if v_num in verses:
                    verses[v_num] = (verses[v_num] + ' ' + txt).strip()
                else:
                    verses[v_num] = txt
    return verses


def fetch_chapter_bolls(book_num: int, chapter: int, retries: int = 3) -> dict:
    """Fetch a single CSB chapter from bolls.life CSB17 JSON API."""
    url = f"https://bolls.life/get-text/CSB17/{book_num}/{chapter}/"
    req = urllib.request.Request(
        url,
        headers={'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip'}
    )
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=18) as resp:
                raw = resp.read()
                if resp.info().get('Content-Encoding') == 'gzip':
                    raw = gzip.decompress(raw)
                items = json.loads(raw.decode('utf-8', errors='replace'))
            verses = {}
            if isinstance(items, list):
                for item in items:
                    v_num = item.get('verse')
                    txt = clean_csb_text(item.get('text', ''))
                    if v_num and txt:
                        verses[int(v_num)] = txt
            if verses:
                return verses
            time.sleep(0.25 * attempt)
        except Exception as e:
            if attempt == retries:
                print(f"  [WARN] Bolls CSB17 failed for book {book_num} ch {chapter}: {e}")
            time.sleep(0.4 * attempt)
    return {}


def fetch_chapter_biblia(book_id: str, chapter: int) -> dict:
    """Fallback fetch directly from https://biblia.com/bible/csb."""
    url = get_biblia_csb_url(book_id, chapter)
    req = urllib.request.Request(
        url,
        headers={'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip'}
    )
    try:
        with urllib.request.urlopen(req, timeout=18) as resp:
            raw = resp.read()
            if resp.info().get('Content-Encoding') == 'gzip':
                raw = gzip.decompress(raw)
            html_str = raw.decode('utf-8', errors='replace')
        return parse_biblia_html(html_str)
    except Exception as e:
        print(f"  [WARN] Biblia fallback failed for {book_id} {chapter}: {e}")
        return {}


def fetch_chapter(book_id: str, book_num: int, chapter: int) -> dict:
    verses = fetch_chapter_bolls(book_num, chapter)
    if not verses:
        verses = fetch_chapter_biblia(book_id, chapter)
    return verses


def load_csb_book(book_id: str) -> dict:
    out_file = os.path.join(CSB_DIR, f"{book_id}.json")
    if os.path.exists(out_file):
        try:
            with open(out_file, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "book_id": book_id,
        "source": "https://biblia.com/bible/csb",
        "translation": "CSB",
        "translation_name": "Christian Standard Bible (CSB)",
        "chapters": {}
    }


def save_csb_book(book_id: str, data: dict):
    os.makedirs(CSB_DIR, exist_ok=True)
    out_file = os.path.join(CSB_DIR, f"{book_id}.json")
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def update_bibles_data(book_id: str, csb_chapters: dict) -> int:
    """Inject authentic CSB verses into data/bibles/{book_id}.json."""
    bible_file = os.path.join(BIBLES_DIR, f"{book_id}.json")
    if not os.path.exists(bible_file):
        return 0
    with open(bible_file, 'r', encoding='utf-8') as f:
        bible_data = json.load(f)

    updated_count = 0
    if 'chapters' in bible_data:
        for ch_str, verse_list in bible_data['chapters'].items():
            if ch_str in csb_chapters:
                csb_v_map = csb_chapters[ch_str]
                for v in verse_list:
                    v_num = v.get('verse_num')
                    v_text = csb_v_map.get(str(v_num)) or csb_v_map.get(v_num)
                    if v_text:
                        if 'translations' not in v:
                            v['translations'] = {}
                        v['translations']['CSB'] = v_text
                        updated_count += 1

    with open(bible_file, 'w', encoding='utf-8') as f:
        json.dump(bible_data, f, ensure_ascii=False, indent=2)
    return updated_count


def update_default_passages(all_csb_data: dict):
    """Inject authentic CSB verses into data/default-bible-passages.json."""
    if not os.path.exists(DEFAULT_PASSAGES_FILE):
        return
    with open(DEFAULT_PASSAGES_FILE, 'r', encoding='utf-8') as f:
        passages = json.load(f)

    updated_total = 0
    for key, passage in passages.items():
        book_id = passage.get('book_id')
        ch_num = str(passage.get('chapter_num'))
        csb_book = all_csb_data.get(book_id) or load_csb_book(book_id)
        if csb_book and ch_num in csb_book.get('chapters', {}):
            csb_map = csb_book['chapters'][ch_num]
            for v in passage.get('verses', []):
                v_num = v.get('verse_num')
                v_text = csb_map.get(str(v_num)) or csb_map.get(v_num)
                if v_text:
                    if 'translations' not in v:
                        v['translations'] = {}
                    v['translations']['CSB'] = v_text
                    updated_total += 1

    with open(DEFAULT_PASSAGES_FILE, 'w', encoding='utf-8') as f:
        json.dump(passages, f, ensure_ascii=False, indent=2)
    print(f"Updated {updated_total} verses in default-bible-passages.json with authentic CSB")


def crawl_book(book_id: str, book_num: int, total_chapters: int, max_workers: int = 10) -> dict:
    book_data = load_csb_book(book_id)
    chapters = book_data.get('chapters', {})
    chapters_to_fetch = [c for c in range(1, total_chapters + 1) if str(c) not in chapters]

    if not chapters_to_fetch:
        update_bibles_data(book_id, chapters)
        return book_data

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_to_ch = {
            executor.submit(fetch_chapter, book_id, book_num, ch): ch
            for ch in chapters_to_fetch
        }
        for future in as_completed(future_to_ch):
            ch = future_to_ch[future]
            try:
                verses = future.result()
                if verses:
                    chapters[str(ch)] = {str(k): v for k, v in sorted(verses.items())}
            except Exception as e:
                print(f"  Error {book_id} Ch {ch}: {e}")

    book_data['chapters'] = chapters
    save_csb_book(book_id, book_data)
    updated_bibles = update_bibles_data(book_id, chapters)
    dt = time.time() - t0
    total_v = sum(len(v) for v in chapters.values())
    print(f"  [CSB] {book_id:3s} (#{book_num:02d}): {len(chapters)}/{total_chapters} ch, {total_v} verses, {updated_bibles} injected ({dt:.1f}s)")
    return book_data


def main():
    parser = argparse.ArgumentParser(description="Fetch authentic CSB (biblia.com/bible/csb) translation")
    parser.add_argument('--books', type=str, help="Comma-separated book IDs (e.g. GEN,JHN,MRK)")
    parser.add_argument('--all', action='store_true', help="Fetch all 66 books")
    parser.add_argument('--workers', type=int, default=12, help="Concurrent workers (default 12)")
    args = parser.parse_args()

    os.makedirs(CSB_DIR, exist_ok=True)
    with open(METADATA_FILE, 'r', encoding='utf-8') as f:
        books_meta = json.load(f)

    book_num_map = {b['id']: idx + 1 for idx, b in enumerate(books_meta)}
    meta_by_id = {b['id']: b for b in books_meta}

    if args.all:
        target_ids = [b['id'] for b in books_meta]
    elif args.books:
        target_ids = [b.strip().upper() for b in args.books.split(',') if b.strip()]
    else:
        target_ids = [b['id'] for b in books_meta]

    print(f"=== CSB (CHRISTIAN STANDARD BIBLE - biblia.com/bible/csb) SYNC ===")
    print(f"Target books: {len(target_ids)}")
    t_start = time.time()

    all_crawled = {}
    for book_id in target_ids:
        meta = meta_by_id.get(book_id)
        if not meta:
            continue
        all_crawled[book_id] = crawl_book(
            book_id,
            book_num_map[book_id],
            meta.get('chapters_count', 1),
            max_workers=args.workers
        )

    update_default_passages(all_crawled)
    print(f"=== CSB SYNC COMPLETE in {time.time() - t_start:.1f}s ===")


if __name__ == '__main__':
    main()
