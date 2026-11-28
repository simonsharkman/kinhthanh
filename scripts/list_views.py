import re

with open('E:/kinhthanh/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

for m in re.finditer(r'id="([^"]*view[^"]*)"', html):
    print(m.group(1))
