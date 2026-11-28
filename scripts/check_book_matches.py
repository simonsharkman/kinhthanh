import json
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

with open('E:/kinhthanh/data/books-metadata.json', 'r', encoding='utf-8') as f:
    books = json.load(f)

with open('E:/kinhthanh/data/tklk/tklk-index.json', 'r', encoding='utf-8') as f:
    tklk = json.load(f)

tklk_books = {it.get('book_id'): it for it in tklk if it.get('book_id')}

print(f"Total books in books-metadata.json: {len(books)}")
for b in books:
    bid = b['id']
    match = tklk_books.get(bid)
    if not match:
        contained = [it for it in tklk if it.get('book_id') and bid in it['book_id']]
        if contained:
            print(f"  PARTIAL: {bid} ({b['name_vi']}) -> {contained[0]['book_id']} (Ch {contained[0]['id']}: {contained[0]['title']})")
        else:
            print(f"  MISSING: {bid} ({b['name_vi']}) -> NO MATCH!")
