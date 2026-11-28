import json
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

with open('E:/kinhthanh/data/tklk/tklk-index.json', 'r', encoding='utf-8') as f:
    items = json.load(f)

print(f"Total TKLK chapters: {len(items)}")

ot_books_66 = [
    "GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
    "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
    "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
    "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL"
]
print(f"Total OT standard books: {len(ot_books_66)}")

ot_tklk = [it for it in items if it.get('category') == 'ot']
print(f"Total OT TKLK chapters: {len(ot_tklk)}")

ot_found_books = set()
for it in ot_tklk:
    b = it.get('book_id')
    if b:
        ot_found_books.add(b)
    print(f"  Ch {it['id']}: book={b} - {it['title']}")

missing_ot = [b for b in ot_books_66 if b not in ot_found_books]
print("\nMissing OT books in 'ot' category:", missing_ot)
