import glob
import json
import sys
import re

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

for fpath in glob.glob('E:/kinhthanh/data/tklk/chapters/*.json'):
    try:
        with open(fpath, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except Exception:
        continue
    
    content = data.get('content_html', '')
    title = data.get('title', '')
    text = content + ' ' + title
    
    matches = list(re.finditer(r'[^\n]{0,80}thống kê[^\n]{0,80}', text, re.IGNORECASE))
    if matches:
        print(f"=== {fpath} (Ch {data.get('id')}): {title} ===")
        for m in matches[:10]:
            print("  ", m.group(0).strip())
