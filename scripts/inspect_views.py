import re

with open('E:/kinhthanh/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

for v in ['tsk-view', 'survey-view']:
    m = re.search(rf'<div\s+id="{v}"[^>]*>([\s\S]*?)</div>\s*<!--\s*View', html)
    if m:
        print(f"=== {v} ===")
        print(m.group(0)[:500])
        print("...\n")
    else:
        # fallback
        m2 = re.search(rf'<div\s+id="{v}"[^>]*>([\s\S]*?)(?=<div\s+id="[a-z]+-view)', html)
        if m2:
            print(f"=== {v} ===")
            print(m2.group(0)[:500])
            print("...\n")
