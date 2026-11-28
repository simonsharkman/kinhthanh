import re
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

with open('E:/kinhthanh/test_httlvn_mac3.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Let's inspect all <span ...verse...> tags and where they end
print("Searching for verse spans in HTML...")
pos = 0
found = []
for m in re.finditer(r'<span\s+class="([^"]*verse[^"]*)"([^>]*)>', html):
    class_name = m.group(1)
    start = m.start()
    # find where this span closes or next span starts
    snippet = html[start:start+500]
    found.append((class_name, snippet))

print(f"Total verse spans found: {len(found)}")
for i, (cls, snip) in enumerate(found[:10]):
    print(f"\n--- Item {i+1} [class: {cls}] ---")
    print(snip[:300].replace('\n', ' '))
