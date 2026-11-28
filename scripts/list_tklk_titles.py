import json
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

with open('E:/kinhthanh/data/tklk/tklk-index.json', 'r', encoding='utf-8') as f:
    items = json.load(f)

for it in items:
    print(f"Ch {it['id']:3d}: [{it.get('category')}] {it['title']}")
