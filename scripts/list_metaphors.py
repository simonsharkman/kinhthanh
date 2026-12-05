import json
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

with open('E:/kinhthanh/data/metaphors-database.json', 'r', encoding='utf-8') as f:
    items = json.load(f)

for it in items:
    print(f"- {it['id']}: {it['title_vi']}")
    print(f"  OT: {it.get('ot_shadow', '')[:80]}...")
    print(f"  NT: {it.get('nt_fulfillment', '')[:80]}...")
