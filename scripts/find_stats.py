import glob
import sys
import re

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

patterns = ['E:/kinhthanh/*.html', 'E:/kinhthanh/js/*.js', 'E:/kinhthanh/data/tklk/*.json', 'E:/kinhthanh/data/meta/*.json']
files = []
for p in patterns:
    files.extend(glob.glob(p))

for fpath in files:
    try:
        with open(fpath, 'r', encoding='utf-8') as f:
            text = f.read()
    except Exception:
        continue
    
    matches = list(re.finditer(r'[^\n]{0,60}thống kê[^\n]{0,60}', text, re.IGNORECASE))
    if matches:
        print(f'=== Found {len(matches)} in {fpath} ===')
        for m in matches[:10]:
            print('  ', m.group(0).strip())
