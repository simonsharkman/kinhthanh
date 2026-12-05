#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Clean and heal all remaining orthography/spelling/data defects across Logos Bible database:
1. Full uppercase VNI-Windows vowel-diacritic artifacts (e.g. Eùp-ra-im -> Ép-ra-im, Oâi -> Ôi,
   Oâng -> Ông, Eân-ca-na -> Ên-ca-na, Aït-nôn -> Ạt-nôn, Oát-ni-ên -> Ốt-ni-ên, Aét -> Ắt,
   Aên -> Ăn, Uùt-xơ -> Út-xơ, Uûa -> Ủa, Aán-độ -> Ấn-độ, Eát-rê-i -> Ết-rê-i, etc.).
2. Legacy corrupted start `è Giê-su-run` -> `Ồ Giê-su-run` (Deuteronomy 33:26, HTTLVN VI1934).
3. Strip Next.js RSC payload garbage (`28:["$...`, `29:["$...`) leaked into 32 CGKPV verses.
4. Insert missing space after sentence/clause punctuation (e.g. `máu;Chưa` -> `máu; Chưa`,
   `tuyết.Dù` -> `tuyết. Dù`, `nghe?Và` -> `nghe? Và`, `nữa!Ta` -> `nữa! Ta`).
5. Fix common Vietnamese spelling typos (e.g. `thẵm` -> `thẫm`).
6. Sync clean text across data/bibles/, data/cgkpv/, data/default-bible-passages.json,
   and data/bible-search-index.json.
"""

import os
import re
import json

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE, 'data')
BIBLES_DIR = os.path.join(DATA_DIR, 'bibles')
CGKPV_DIR = os.path.join(DATA_DIR, 'cgkpv')
DEFAULT_PASSAGES = os.path.join(DATA_DIR, 'default-bible-passages.json')
SEARCH_INDEX = os.path.join(DATA_DIR, 'bible-search-index.json')

# Exact VNI-Windows uppercase 2-char encodings -> Unicode precomposed Vietnamese uppercase vowels.
# Note: Never includes valid Vietnamese pairs like Yê (Yên) or lowercase giùm.
VNI_UPPER_MAP = [
    # Circumflex + tones (must come before plain circumflex)
    ('Aá', 'Ấ'), ('Aà', 'Ầ'), ('Aả', 'Ẩ'), ('Aã', 'Ẫ'), ('Aạ', 'Ậ'), ('Aä', 'Ậ'), ('Aå', 'Ẩ'),
    ('Aâ', 'Â'),
    # Breve + tones
    ('Aé', 'Ắ'), ('Aè', 'Ằ'), ('Aẻ', 'Ẳ'), ('Aẽ', 'Ẵ'), ('Aë', 'Ặ'), ('Aê', 'Ă'),
    # Plain A + tones
    ('Aù', 'Á'), ('Aø', 'À'), ('Aû', 'Ả'), ('Aõ', 'Ã'), ('Aï', 'Ạ'),
    # E circumflex + tones
    ('Eá', 'Ế'), ('Eà', 'Ề'), ('Eả', 'Ể'), ('Eã', 'Ễ'), ('Eạ', 'Ệ'), ('Eä', 'Ệ'), ('Eå', 'Ể'),
    ('Eâ', 'Ê'),
    # Plain E + tones
    ('Eù', 'É'), ('Eø', 'È'), ('Eû', 'Ẻ'), ('Eõ', 'Ẽ'), ('Eï', 'Ẹ'),
    # O circumflex + tones
    ('Oá', 'Ố'), ('Oà', 'Ồ'), ('Oả', 'Ổ'), ('Oã', 'Ỗ'), ('Oạ', 'Ộ'), ('Oä', 'Ộ'), ('Oå', 'Ổ'),
    ('Oâ', 'Ô'),
    # Plain O + tones
    ('Où', 'Ó'), ('Oø', 'Ò'), ('Oû', 'Ỏ'), ('Oõ', 'Õ'), ('Oï', 'Ọ'),
    # U + tones
    ('Uù', 'Ú'), ('Uø', 'Ù'), ('Uû', 'Ủ'), ('Uõ', 'Ũ'), ('Uï', 'Ụ'),
    # I + tones
    ('Iù', 'Í'), ('Iø', 'Ì'), ('Iû', 'Ỉ'), ('Iõ', 'Ĩ'), ('Iï', 'Ị'),
]

RSC_PAYLOAD_RE = re.compile(r'\s*\d+:\["\$[\s\S]*$')
GLUED_PUNCT_RE = re.compile(r'([a-zà-ỹđ])([.;?!:])([A-ZÀ-ỸĐ][a-zà-ỹđ])')
O_TILDE_PREFIX_RE = re.compile(r'\bỗ([a-zà-ỹ\-]+)')
VI_VERSIONS = {'primary', 'BTT', 'BDM', 'KTHD', 'CGKPV', 'BDY', 'BPT', 'BD2011', 'BTHD', 'RVV11', 'NVB', 'VI1934'}

# Exact authentic BTT 1925 (HTTLVN VI1934) fixes for 4 CP1258-corrupted verses
EXACT_VERSE_FIXES = {
    ('GEN', '40', 12): 'Giô-sép nói: Ý nghĩa chiêm bao đó là thể nầy: Ba nhánh nho tức là ba ngày.',
    ('GEN', '40', 18): 'Giô-sép đáp rằng: Ý nghĩa chiêm bao nầy là: ba giỏ, tức là ba ngày.',
    ('ISA', '55', 8): 'Đức Giê-hô-va phán: Ý tưởng ta chẳng phải ý tưởng các ngươi, đường lối các ngươi chẳng phải đường lối ta.',
    ('MAT', '6', 10): 'Nước Cha được đến; ý Cha được nên, ở đất như trời!',
}


def heal_vietnamese_text(text: str, coord=None, tid=None) -> tuple[str, int]:
    if not isinstance(text, str) or not text:
        return text, 0
    orig = text
    changes = 0

    # 0. Exact BTT/primary fixes for CP1258-corrupted verses
    if coord in EXACT_VERSE_FIXES and tid in ('primary', 'BTT', 'BDM'):
        if any(ch in text for ch in ('Þ', 'Ì', 'Ò', 'ýì', 'đýõ', 'týõ')):
            return EXACT_VERSE_FIXES[coord], 1

    # 1. Strip Next.js RSC payload garbage (e.g. 28:["$","div",...])
    if ':["$' in text:
        new_t = RSC_PAYLOAD_RE.sub('', text).strip()
        if new_t != text:
            text = new_t
            changes += 1

    # 2. Fix uppercase VNI vowel artifacts
    for bad, good in VNI_UPPER_MAP:
        if bad in text:
            text = text.replace(bad, good)
            changes += 1

    # 2b. Fix corrupted prefix `ỗ` -> `Í` (e.g. ỗch-ma-ên -> Ích-ma-ên, ỗch-ca-ri-ốt -> Ích-ca-ri-ốt, ỗt -> Ít)
    new_t = O_TILDE_PREFIX_RE.sub(r'Í\1', text)
    if new_t != text:
        text = new_t
        changes += 1

    # 3. Fix DEU 33:26 legacy 'è Giê-su-run' -> 'Ồ Giê-su-run'
    if text.startswith('è Giê-su-run'):
        text = 'Ồ Giê-su-run' + text[len('è Giê-su-run'):]
        changes += 1

    # 4. Fix glued punctuation without space (e.g. máu;Chưa -> máu; Chưa, nhau:Dù -> nhau: Dù)
    new_t = GLUED_PUNCT_RE.sub(r'\1\2 \3', text)
    if new_t != text:
        text = new_t
        changes += 1

    # 5. Fix common Vietnamese spelling typos
    if 'thẵm' in text:
        text = text.replace('thẵm', 'thẫm')
        changes += 1
    if 'hết hảy' in text:
        text = text.replace('hết hảy', 'hết thảy')
        changes += 1

    # 6. Normalize ETH Ð/ð just in case
    if '\u00d0' in text or '\u00f0' in text:
        text = text.replace('\u00d0', 'Đ').replace('\u00f0', 'đ')
        changes += 1

    return text, (1 if text != orig else 0)


def main():
    total_bible_fixes = 0
    total_cgkpv_fixes = 0
    total_default_fixes = 0
    total_index_fixes = 0

    # 1. Clean data/bibles/*.json
    for fn in sorted(os.listdir(BIBLES_DIR)):
        if not fn.endswith('.json'):
            continue
        fp = os.path.join(BIBLES_DIR, fn)
        with open(fp, 'r', encoding='utf-8') as f:
            data = json.load(f)

        bid = fn[:-5]
        file_changed = False
        for ch, verses in data.get('chapters', {}).items():
            for v in verses:
                coord = (bid, str(ch), v.get('verse_num'))
                if isinstance(v.get('text_primary'), str):
                    healed, chg = heal_vietnamese_text(v['text_primary'], coord=coord, tid='primary')
                    if chg:
                        v['text_primary'] = healed
                        total_bible_fixes += 1
                        file_changed = True
                trans = v.get('translations')
                if isinstance(trans, dict):
                    for tid, val in list(trans.items()):
                        if tid in VI_VERSIONS and isinstance(val, str):
                            healed, chg = heal_vietnamese_text(val, coord=coord, tid=tid)
                            if chg:
                                trans[tid] = healed
                                total_bible_fixes += 1
                                file_changed = True

        if file_changed:
            with open(fp, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2)

    # 2. Clean data/cgkpv/*.json
    if os.path.exists(CGKPV_DIR):
        for fn in sorted(os.listdir(CGKPV_DIR)):
            if not fn.endswith('.json'):
                continue
            fp = os.path.join(CGKPV_DIR, fn)
            with open(fp, 'r', encoding='utf-8') as f:
                data = json.load(f)
            file_changed = False
            for ch, vmap in data.get('chapters', {}).items():
                if isinstance(vmap, dict):
                    for vn, val in list(vmap.items()):
                        if isinstance(val, str):
                            healed, chg = heal_vietnamese_text(val)
                            if chg:
                                vmap[vn] = healed
                                total_cgkpv_fixes += 1
                                file_changed = True
            if file_changed:
                with open(fp, 'w', encoding='utf-8') as f:
                    json.dump(data, f, ensure_ascii=False, indent=2)

    # 3. Clean data/default-bible-passages.json
    if os.path.exists(DEFAULT_PASSAGES):
        with open(DEFAULT_PASSAGES, 'r', encoding='utf-8') as f:
            passages = json.load(f)
        changed = False
        for key, passage in passages.items():
            bid = passage.get('book_id')
            ch_s = str(passage.get('chapter_num'))
            for v in passage.get('verses', []):
                coord = (bid, ch_s, v.get('verse_num'))
                if isinstance(v.get('text_primary'), str):
                    healed, chg = heal_vietnamese_text(v['text_primary'], coord=coord, tid='primary')
                    if chg:
                        v['text_primary'] = healed
                        total_default_fixes += 1
                        changed = True
                trans = v.get('translations')
                if isinstance(trans, dict):
                    for tid, val in list(trans.items()):
                        if tid in VI_VERSIONS and isinstance(val, str):
                            healed, chg = heal_vietnamese_text(val, coord=coord, tid=tid)
                            if chg:
                                trans[tid] = healed
                                total_default_fixes += 1
                                changed = True
        if changed:
            with open(DEFAULT_PASSAGES, 'w', encoding='utf-8') as f:
                json.dump(passages, f, ensure_ascii=False, indent=2)

    # 4. Clean data/bible-search-index.json
    if os.path.exists(SEARCH_INDEX):
        with open(SEARCH_INDEX, 'r', encoding='utf-8') as f:
            idx_data = json.load(f)
        changed = False
        if isinstance(idx_data, list):
            for item in idx_data:
                if isinstance(item, dict) and isinstance(item.get('text'), str):
                    coord = (item.get('book_id'), str(item.get('chapter')), item.get('verse'))
                    healed, chg = heal_vietnamese_text(item['text'], coord=coord, tid='primary')
                    if chg:
                        item['text'] = healed
                        total_index_fixes += 1
                        changed = True
        if changed:
            with open(SEARCH_INDEX, 'w', encoding='utf-8') as f:
                json.dump(idx_data, f, ensure_ascii=False)

    print(f"Healed entries -> bibles: {total_bible_fixes}, cgkpv: {total_cgkpv_fixes}, defaults: {total_default_fixes}, search_index: {total_index_fixes}")


if __name__ == '__main__':
    main()
