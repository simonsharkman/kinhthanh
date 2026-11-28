import re
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

with open('E:/kinhthanh/js/app.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

patterns = [
    r'66\s*sách',
    r'39\s*sách',
    r'27\s*sách',
    r'lược khảo',
    r'thánh kinh lược khảo',
    r'bối cảnh',
    r'thống kê'
]

for i, line in enumerate(lines):
    for p in patterns:
        if re.search(p, line, re.IGNORECASE):
            # print line number and line
            if any(k in line.lower() for k in ['stat', 'tổng', 'đếm', 'số lượng', 'thống kê', 'phân loại', 'danh mục', 'toát yếu', 'khảo']):
                print(f"{i+1}: {line.strip()[:100]}")
            break
