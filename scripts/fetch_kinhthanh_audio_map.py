# -*- coding: utf-8 -*-
"""
Fetch verified 66-book URL slug catalogs for all 14 audio-enabled Bible
translations on https://kinhthanh.com/ matching E:\\kinhthanh\\js\\state.js.

Outputs:
  - E:\\kinhthanh\\data\\kinhthanh-audio-catalog.json
  - E:\\kinhthanh\\api\\_kinhthanh_audio_catalog.py
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSON_OUT = os.path.join(REPO_ROOT, "data", "kinhthanh-audio-catalog.json")
PY_OUT = os.path.join(REPO_ROOT, "api", "_kinhthanh_audio_catalog.py")

CANONICAL_66_USFM = [
    # Old Testament (39)
    "GEN", "EXO", "LEV", "NUM", "DEU",
    "JOS", "JDG", "RUT", "1SA", "2SA",
    "1KI", "2KI", "1CH", "2CH", "EZR",
    "NEH", "EST", "JOB", "PSA", "PRO",
    "ECC", "SNG", "ISA", "JER", "LAM",
    "EZK", "DAN", "HOS", "JOL", "AMO",
    "OBA", "JON", "MIC", "NAH", "HAB",
    "ZEP", "HAG", "ZEC", "MAL",
    # New Testament (27)
    "MAT", "MRK", "LUK", "JHN", "ACT",
    "ROM", "1CO", "2CO", "GAL", "EPH",
    "PHP", "COL", "1TH", "2TH", "1TI",
    "2TI", "TIT", "PHM", "HEB", "JAS",
    "1PE", "2PE", "1JN", "2JN", "3JN",
    "JUD", "REV",
]

NT_BOOK_IDS = CANONICAL_66_USFM[39:]

KTCG_DEUTEROCANON_SLUGS = {
    "sach-to-bi-a",
    "sach-giu-di-tha",
    "sach-ma-ca-be-1",
    "sach-ma-ca-be-2",
    "sach-khon-ngoan",
    "sach-huan-ca",
    "sach-ba-ruc",
}

IGNORED_SLUGS = {"tim-kiem", "search", "audio", "nghe"}

TRANSLATION_CONFIGS = [
    {
        "id": "BTT",
        "kt_code": "VIE1925",
        "label": "Bản Truyền Thống 1925",
        "short_label": "BTT 1925",
        "category": "Tiếng Việt",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "KTHD",
        "kt_code": "OVCB",
        "label": "Kinh Thánh Hiện Đại (KTHD)",
        "short_label": "KTHD",
        "category": "Tiếng Việt",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "BTHD",
        "kt_code": "VIE2010",
        "label": "Bản Truyền Thống Hiệu Đính 2010",
        "short_label": "BTHD 2010",
        "category": "Tiếng Việt",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "BDM",
        "kt_code": "NVB",
        "label": "Bản Dịch Mới 2002",
        "short_label": "BDM 2002",
        "category": "Tiếng Việt",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "CGKPV",
        "kt_code": "KTCG",
        "label": "Bản Công Giáo (CGKPV)",
        "short_label": "CGKPV",
        "category": "Tiếng Việt",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "EDE",
        "kt_code": "RRB",
        "label": "Klei Aê Diê Blŭ 2015 (Ê-đê — Tân Ước)",
        "short_label": "Ê-đê (TƯ)",
        "category": "Sắc Tộc",
        "scope": "nt",
        "has_timings": True,
    },
    {
        "id": "JARAI",
        "kt_code": "JBSV",
        "label": "Hră Ơi Adai Pơhiăp 2016 (Gia-rai)",
        "short_label": "Gia-rai",
        "category": "Sắc Tộc",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "BRU",
        "kt_code": "BRU",
        "label": "Parnai Yiang Sursĩ (Bru-Vân Kiều — Tân Ước)",
        "short_label": "Bru (TƯ)",
        "category": "Sắc Tộc",
        "scope": "nt",
        "has_timings": True,
    },
    {
        "id": "HMONG_W",
        "kt_code": "HWB",
        "label": "Vajtswv Txojlus (H’Mông Trắng)",
        "short_label": "H’Mông Trắng",
        "category": "Sắc Tộc",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "DAO",
        "kt_code": "IUMINR",
        "label": "Ging-Sou (Tiếng Dao / Iu Mien)",
        "short_label": "Dao",
        "category": "Sắc Tộc",
        "scope": "all",
        "has_timings": True,
    },
    {
        "id": "NKJV",
        "kt_code": "NKJV",
        "label": "New King James Version (NKJV)",
        "short_label": "NKJV",
        "category": "Quốc Tế",
        "scope": "all",
        "has_timings": False,
    },
    {
        "id": "NIV",
        "kt_code": "NIV",
        "label": "New International Version (NIV)",
        "short_label": "NIV",
        "category": "Quốc Tế",
        "scope": "all",
        "has_timings": False,
    },
    {
        "id": "RCUV",
        "kt_code": "RCUV",
        "label": "和合本修訂版 (Hoa Phồn Thể)",
        "short_label": "RCUV",
        "category": "Quốc Tế",
        "scope": "all",
        "has_timings": False,
    },
    {
        "id": "RCUVSS",
        "kt_code": "RCUVSS",
        "label": "和合本修订版 (Hoa Giản Thể)",
        "short_label": "RCUVSS",
        "category": "Quốc Tế",
        "scope": "all",
        "has_timings": False,
    },
]

KTCG_ANCHORS = {
    "GEN": "sach-sang-the",
    "EST": "sach-et-te",
    "JOB": "sach-giop",
    "PSA": "sach-thanh-vinh",
    "ISA": "sach-ngon-su-i-sai-a",
    "EZK": "sach-ngon-su-e-de-ki-en",
    "MAT": "tin-mung-theo-thanh-mat-theu",
    "JHN": "tin-mung-theo-thanh-gio-an",
    "REV": "sach-khai-huyen",
}


def fetch_book_slugs(kt_code: str) -> list[str]:
    url = f"https://kinhthanh.com/{kt_code}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
            "Accept-Language": "vi,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        html = resp.read().decode("utf-8", errors="ignore")

    pattern = rf'href=["\'](?:https?://kinhthanh\.com)?/{re.escape(kt_code)}/([^/"\'?#]+)(?:/(\d+))?["\']'
    matches = re.findall(pattern, html)
    slugs: list[str] = []
    for slug, _ch in matches:
        clean = slug.strip()
        if clean and clean not in IGNORED_SLUGS and clean not in slugs:
            slugs.append(clean)
    return slugs


def build_catalog() -> dict:
    assert len(CANONICAL_66_USFM) == 66
    assert len(NT_BOOK_IDS) == 27

    versions: dict[str, dict] = {}
    for cfg in TRANSLATION_CONFIGS:
        kt_code = cfg["kt_code"]
        slugs = fetch_book_slugs(kt_code)

        if kt_code == "KTCG":
            if len(slugs) != 73:
                raise RuntimeError(f"Expected 73 Catholic slugs for KTCG, got {len(slugs)}: {slugs}")
            filtered = [s for s in slugs if s not in KTCG_DEUTEROCANON_SLUGS]
            if len(filtered) != 66:
                removed = [s for s in slugs if s in KTCG_DEUTEROCANON_SLUGS]
                raise RuntimeError(
                    f"Expected 66 slugs after filtering KTCG Deuterocanon, got {len(filtered)} (removed={removed})"
                )
            slugs = filtered
        else:
            if len(slugs) != 66:
                raise RuntimeError(f"Expected 66 slugs for {kt_code}, got {len(slugs)}: {slugs}")

        books = dict(zip(CANONICAL_66_USFM, slugs))

        if kt_code == "KTCG":
            for usfm_id, expected_slug in KTCG_ANCHORS.items():
                actual = books[usfm_id]
                if actual != expected_slug:
                    raise RuntimeError(
                        f"KTCG anchor mismatch for {usfm_id}: expected {expected_slug!r}, got {actual!r}"
                    )

        versions[cfg["id"]] = {
            "id": cfg["id"],
            "kt_code": kt_code,
            "label": cfg["label"],
            "short_label": cfg["short_label"],
            "category": cfg["category"],
            "scope": cfg["scope"],
            "has_timings": cfg["has_timings"],
            "books": books,
        }
        print(f"  [OK] {cfg['id']:8s} ({kt_code:6s}): {len(books)} books | scope={cfg['scope']:3s} | GEN={books['GEN']} | JHN={books['JHN']}")

    return {
        "source": "https://kinhthanh.com",
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "version_count": len(versions),
        "nt_book_ids": NT_BOOK_IDS,
        "versions": versions,
    }


def write_outputs(catalog: dict) -> None:
    os.makedirs(os.path.dirname(JSON_OUT), exist_ok=True)
    os.makedirs(os.path.dirname(PY_OUT), exist_ok=True)

    with open(JSON_OUT, "w", encoding="utf-8") as jf:
        json.dump(catalog, jf, ensure_ascii=False, indent=2)
        jf.write("\n")

    nt_json = json.dumps(catalog["nt_book_ids"], ensure_ascii=False, indent=4)
    versions_json = json.dumps(catalog["versions"], ensure_ascii=False, indent=4)
    # Convert JSON booleans to Python literals cleanly while preserving UTF-8 strings
    versions_py = (
        versions_json
        .replace(": true", ": True")
        .replace(": false", ": False")
        .replace(": null", ": None")
    )

    py_content = (
        "# -*- coding: utf-8 -*-\n"
        '"""Auto-generated by scripts/fetch_kinhthanh_audio_map.py. Do not edit manually."""\n\n'
        f"NT_BOOK_IDS = frozenset({nt_json})\n\n"
        f"KINHTHANH_AUDIO_CATALOG = {versions_py}\n"
    )
    with open(PY_OUT, "w", encoding="utf-8") as pf:
        pf.write(py_content)

    print(f"\nWrote JSON: {JSON_OUT} ({os.path.getsize(JSON_OUT):,} bytes)")
    print(f"Wrote PY:   {PY_OUT} ({os.path.getsize(PY_OUT):,} bytes)")


def main() -> None:
    print("Fetching 14-translation book slug catalogs from https://kinhthanh.com/ ...")
    catalog = build_catalog()
    write_outputs(catalog)
    print(f"SUCCESS: {catalog['version_count']}/14 translations mapped (66 books each).")


if __name__ == "__main__":
    main()
