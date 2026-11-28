import re

# 1. Update js/bible-engine.js
with open('E:/kinhthanh/js/bible-engine.js', 'r', encoding='utf-8') as f:
    engine_js = f.read()

old_fetch_httlvn = '''      const versesMap = {};
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');

      const spans = doc.querySelectorAll('span.verse');
      spans.forEach(span => {
        let vNum = null;
        const sup = span.querySelector('sup');
        if (sup) {
          vNum = parseInt(sup.textContent.trim(), 10);
        }
        if (!vNum) {
          const match = span.className.match(/_(\\d+)$/);
          if (match) vNum = parseInt(match[1], 10);
        }
        if (vNum) {
          const clone = span.cloneNode(true);
          clone.querySelectorAll('sup, a, script, style').forEach(el => el.remove());
          let text = clone.textContent.replace(/[\\u2693\\u2694\\u2695\\u2696\\u2697\\u2698\\u2699⚓]/g, '').trim();
          if (text) versesMap[vNum] = text;
        }
      });

      // Regex fallback if DOMParser found nothing
      if (Object.keys(versesMap).length === 0) {
        const regex = /<span class="verse\\s+[^"]*_(\\d+)">(.*?)<\\/span>/gis;
        let m;
        while ((m = regex.exec(htmlText)) !== null) {
          const vNum = parseInt(m[1], 10);
          let text = m[2].replace(/<sup.*?>.*?<\\/sup>/gi, '').replace(/<[^>]+>/g, '').trim();
          text = text.replace(/[\\u2693\\u2694\\u2695\\u2696\\u2697\\u2698\\u2699⚓]/g, '').trim();
          if (text) versesMap[vNum] = text;
        }
      }'''

new_fetch_httlvn = '''      const versesMap = this.parseHTTLVNChapterHtml(htmlText);'''

# Add parseHTTLVNChapterHtml method right before fetchHTTLVNChapter
parse_method = '''  // Robust linear position parser (Immune to unclosed <span> or block <div class="titl"> tags on HTTLVN)
  parseHTTLVNChapterHtml(htmlText) {
    const versesMap = {};
    if (!htmlText || typeof htmlText !== 'string') return versesMap;

    const verseRegex = /<span\\s+class="verse\\s+[^"]*_(\\d+)"[^>]*>/gi;
    let match;
    const positions = [];

    while ((match = verseRegex.exec(htmlText)) !== null) {
      positions.push({
        vNum: parseInt(match[1], 10),
        startIndex: match.index + match[0].length
      });
    }

    for (let i = 0; i < positions.length; i++) {
      const cur = positions[i];
      const nextStart = (i + 1 < positions.length) ? positions[i + 1].startIndex : htmlText.length;
      let segment = htmlText.substring(cur.startIndex, nextStart);

      // Terminate at earliest boundary: </span>, next <span class="verse", or section heading <div class="titl" / <h1..6>
      const endSpanIdx = segment.indexOf('</span>');
      const nextSpanIdx = segment.search(/<span\\s+class="verse\\b/i);
      const titleIdx = segment.search(/<(?:div\\s+class="titl|h[1-6]\\b)/i);

      let stopIdx = -1;
      if (endSpanIdx !== -1) stopIdx = endSpanIdx;
      if (nextSpanIdx !== -1 && (stopIdx === -1 || nextSpanIdx < stopIdx)) stopIdx = nextSpanIdx;
      if (titleIdx !== -1 && (stopIdx === -1 || titleIdx < stopIdx)) stopIdx = titleIdx;
      if (stopIdx !== -1) {
        segment = segment.substring(0, stopIdx);
      }

      // Clean out sup tags, footnote tooltip anchors, html tags, anchor symbols
      segment = segment
        .replace(/<sup\\b[^>]*>[\\s\\S]*?<\\/sup>/gi, ' ')
        .replace(/<a\\b[^>]*>[\\s\\S]*?<\\/a>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[\\u2693\\u2694\\u2695\\u2696\\u2697\\u2698\\u2699⚓]/g, '')
        .replace(/&copy;.*$/gi, '')
        .replace(/\\s+/g, ' ')
        .trim();

      if (segment) {
        versesMap[cur.vNum] = segment;
      }
    }

    // Secondary DOMParser fallback if regex found zero matches
    if (Object.keys(versesMap).length === 0 && typeof DOMParser !== 'undefined') {
      try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');
        const spans = doc.querySelectorAll('span.verse');
        spans.forEach(span => {
          let vNum = null;
          const sup = span.querySelector('sup');
          if (sup) vNum = parseInt(sup.textContent.trim(), 10);
          if (!vNum) {
            const m = span.className.match(/_(\\d+)$/);
            if (m) vNum = parseInt(m[1], 10);
          }
          if (vNum) {
            const clone = span.cloneNode(true);
            clone.querySelectorAll('.verse, div.titl, div.title, h1, h2, h3, h4, sup, a, script, style').forEach(el => el.remove());
            let text = clone.textContent.replace(/[\\u2693\\u2694\\u2695\\u2696\\u2697\\u2698\\u2699⚓]/g, '').trim();
            if (text) versesMap[vNum] = text;
          }
        });
      } catch (err) {
        console.warn('DOMParser fallback error:', err);
      }
    }

    return versesMap;
  }

  // Live fetch chapter from HTTLVN directly with local caching (CORS enabled on HTTLVN)'''

assert '  // Live fetch chapter from HTTLVN directly with local caching (CORS enabled on HTTLVN)' in engine_js, "Live fetch comment not found in bible-engine.js"
engine_js = engine_js.replace(
    '  // Live fetch chapter from HTTLVN directly with local caching (CORS enabled on HTTLVN)',
    parse_method,
    1
)

# Normalize CRLF
engine_js_norm = engine_js.replace('\r\n', '\n')
old_fetch_norm = old_fetch_httlvn.replace('\r\n', '\n')
assert old_fetch_norm in engine_js_norm, "old_fetch_httlvn block not found in bible-engine.js"
engine_js_norm = engine_js_norm.replace(old_fetch_norm, new_fetch_httlvn, 1)

with open('E:/kinhthanh/js/bible-engine.js', 'w', encoding='utf-8') as f:
    f.write(engine_js_norm)
print("Updated js/bible-engine.js successfully!")

# 2. Update js/storage.js with cache auto-healing
with open('E:/kinhthanh/js/storage.js', 'r', encoding='utf-8') as f:
    storage_js = f.read()

storage_js_norm = storage_js.replace('\r\n', '\n')

old_storage_init = '''  constructor() {
    this.db = null;
    this.initIndexedDB();
  }'''

new_storage_init = '''  constructor() {
    this.db = null;
    this.initIndexedDB();
    this.autoHealCorruptedCache();
  }

  autoHealCorruptedCache() {
    if (!this.getPreference('bdy_clean_v474', false)) {
      try {
        if (this.db && this.db.objectStoreNames && this.db.objectStoreNames.contains(STORE_PASSAGES)) {
          const tx = this.db.transaction([STORE_PASSAGES], 'readwrite');
          tx.objectStore(STORE_PASSAGES).clear();
        }
        if (typeof localStorage !== 'undefined') {
          Object.keys(localStorage).forEach(k => {
            if (k.includes('cache_MRK') || k.includes('cache_')) {
              localStorage.removeItem(k);
            }
          });
        }
        this.savePreference('bdy_clean_v474', true);
      } catch (e) {
        console.warn('Auto heal cache cleanup error:', e);
      }
    }
  }'''

old_onsuccess = '''    request.onsuccess = (event) => {
      this.db = event.target.result;
    };'''

new_onsuccess = '''    request.onsuccess = (event) => {
      this.db = event.target.result;
      this.autoHealCorruptedCache();
    };'''

assert old_storage_init in storage_js_norm, "old_storage_init not found in storage.js"
storage_js_norm = storage_js_norm.replace(old_storage_init, new_storage_init, 1)
assert old_onsuccess in storage_js_norm, "old_onsuccess not found in storage.js"
storage_js_norm = storage_js_norm.replace(old_onsuccess, new_onsuccess, 1)

with open('E:/kinhthanh/js/storage.js', 'w', encoding='utf-8') as f:
    f.write(storage_js_norm)
print("Updated js/storage.js successfully!")

# 3. Update js/app.js (TKLK Cựu Ước label & book_id matching)
with open('E:/kinhthanh/js/app.js', 'r', encoding='utf-8') as f:
    app_js = f.read()

app_js_norm = app_js.replace('\r\n', '\n')

old_tklk_find = "const tklkBookChapter = (this.tklkIndex || []).find(x => x.book_id === currentBookId);"
new_tklk_find = """const tklkBookChapter = (this.tklkIndex || []).find(x => {
          if (x.book_id === currentBookId) return true;
          if (x.book_id && x.book_id.includes(currentBookId)) return true;
          if (currentBookId === 'NAH' && x.book_id === 'NAM') return true;
          return false;
        });"""

assert old_tklk_find in app_js_norm, "old_tklk_find not found in app.js"
app_js_norm = app_js_norm.replace(old_tklk_find, new_tklk_find, 1)

old_cat_ot = "{ id: 'ot', label: 'Cựu Ước (38)' },"
new_cat_ot = "{ id: 'ot', label: 'Cựu Ước: 38 chương (39 sách)' },"

assert old_cat_ot in app_js_norm, "old_cat_ot not found in app.js"
app_js_norm = app_js_norm.replace(old_cat_ot, new_cat_ot, 1)

old_tklk_sub = "subEl.textContent = 'Khảo cứu 114 chương: Bối cảnh lịch sử, khảo cổ học, lịch sử hội thánh & lược khảo 66 sách Thánh Kinh';"
new_tklk_sub = "subEl.textContent = 'Khảo cứu 114 chương: Bối cảnh lịch sử, khảo cổ học, lịch sử hội thánh & lược khảo 66 sách Thánh Kinh (Cựu Ước 39 sách trong 38 chương; Tân Ước 27 sách)';"

assert old_tklk_sub in app_js_norm, "old_tklk_sub not found in app.js"
app_js_norm = app_js_norm.replace(old_tklk_sub, new_tklk_sub, 1)

with open('E:/kinhthanh/js/app.js', 'w', encoding='utf-8') as f:
    f.write(app_js_norm)
print("Updated js/app.js successfully!")

# 4. Update index.html
with open('E:/kinhthanh/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

html_norm = html.replace('\r\n', '\n')
old_pill_ot = '<button type="button" class="survey-cat-pill" data-cat="ot" style="padding: 0.25rem 0.65rem; font-size: 0.78rem;">Cựu Ước (4-41)</button>'
new_pill_ot = '<button type="button" class="survey-cat-pill" data-cat="ot" style="padding: 0.25rem 0.65rem; font-size: 0.78rem;">Cựu Ước: 38 chương (Ch. 4-41 / 39 sách)</button>'

assert old_pill_ot in html_norm, "old_pill_ot not found in index.html"
html_norm = html_norm.replace(old_pill_ot, new_pill_ot, 1)

with open('E:/kinhthanh/index.html', 'w', encoding='utf-8') as f:
    f.write(html_norm)
print("Updated index.html successfully!")
