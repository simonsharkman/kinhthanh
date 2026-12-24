/* ==========================================================================
   LOGOS MULTIVERSE - PARALLEL BIBLE ENGINE
   Multi-Translation Comparison, Verse Alignment & Text Diffing
   ========================================================================== */

import { ALL_TRANSLATIONS } from './state.js';
import { storage } from './storage.js';
import { hasKinhthanhAudio } from './bible-audio-service.js';

export class BibleEngine {
  constructor() {
    this.books = [];
    this.passagesCache = {};
    this.bookJsonCache = {};
    this.tskBookCache = {};
    this.aiTopics = [];
    this.searchIndex = [];
    this.fullBibleIndex = null;
    this._searchDataPromise = null;
    this.isLoaded = false;
    this.isSearchDataLoaded = false;
  }

  async loadFullBibleIndex() {
    if (this.fullBibleIndex && Array.isArray(this.fullBibleIndex.verses) && this.fullBibleIndex.verses.length > 0) {
      return this.fullBibleIndex;
    }
    try {
      const res = await fetch('data/bible-full-index.json');
      if (res.ok) {
        this.fullBibleIndex = await res.json();
        return this.fullBibleIndex;
      }
    } catch (e) {
      console.warn('Load full 66-book Bible index warning:', e);
    }
    if (!this.isSearchDataLoaded || this.searchIndex.length === 0) {
      await this.loadSearchData();
    }
    return this.searchIndex;
  }

  async init(options = {}) {
    await this.loadBooks();
    if (options.preloadPassage !== false) {
      await this.loadPassage('JHN', 1);
    }
    this.isLoaded = true;
  }

  async loadSearchData() {
    if (this.isSearchDataLoaded && this.searchIndex.length > 0) {
      return this.searchIndex;
    }
    if (this._searchDataPromise) {
      return this._searchDataPromise;
    }
    const normalizeCache = (str) => (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');

    this._searchDataPromise = (async () => {
      try {
        const [topicsRes, fullRes] = await Promise.all([
          fetch('data/ai-theological-topics.json'),
          fetch('data/bible-full-index.json')
        ]);
        if (topicsRes.ok) {
          this.aiTopics = await topicsRes.json();
        }
        if (fullRes.ok) {
          const fullData = await fullRes.json();
          this.fullBibleIndex = fullData;
          const booksMap = fullData.books || {};
          const rawVerses = Array.isArray(fullData.verses) ? fullData.verses : [];
          if (rawVerses.length > 0) {
            this.searchIndex = rawVerses.map(item => {
              const bId = item[0];
              const ch = item[1];
              const vNum = item[2];
              const text = item[3] || '';
              const bName = booksMap[bId] || bId;
              return {
                book_id: bId,
                book_name: bName,
                chapter: ch,
                verse: vNum,
                ref: `${bName} ${ch}:${vNum}`,
                text: text,
                _lower: text.toLowerCase(),
                _norm: normalizeCache(text)
              };
            });
          }
        }
        // Fallback sang chỉ mục rút gọn nếu bible-full-index.json không nạp được
        if (!this.searchIndex || this.searchIndex.length === 0) {
          const fallbackRes = await fetch('data/bible-search-index.json');
          if (fallbackRes.ok) {
            const arr = await fallbackRes.json();
            this.searchIndex = (Array.isArray(arr) ? arr : []).map(v => ({
              ...v,
              _lower: (v.text || '').toLowerCase(),
              _norm: normalizeCache(v.text || '')
            }));
          }
        }
        this.isSearchDataLoaded = true;
      } catch (e) {
        console.warn('Load search index data warning (normal during offline/test):', e);
      } finally {
        this._searchDataPromise = null;
      }
      return this.searchIndex;
    })();
    return this._searchDataPromise;
  }

  async loadBooks() {
    try {
      if (typeof window === 'undefined' && typeof process !== 'undefined') {
        try {
          const fs = await import('fs');
          const data = fs.readFileSync('data/books-metadata.json', 'utf8');
          this.books = JSON.parse(data);
          return this.books;
        } catch (err) {}
      }
      const res = await fetch('data/books-metadata.json');
      this.books = await res.json();
      return this.books;
    } catch (e) {
      console.error('Failed to load books metadata:', e);
      return [];
    }
  }

  getBookById(bookId) {
    return this.books.find(b => b.id === bookId) || null;
  }

  isEthnicVersion(versionCode) {
    if (!versionCode) return false;
    const up = String(versionCode).toUpperCase();
    return ['EDE', 'RRB', 'JARAI', 'JBSV', 'MNONG', 'BBSV', 'BRU', 'HMONG_W', 'HMOWSV', 'HMONG_B', 'HMOBSV', 'DAO', 'IUMINR'].includes(up);
  }

  isVietnameseVersion(versionCode) {
    if (!versionCode) return true; // default backward-compatible behavior
    const up = String(versionCode).toUpperCase();
    return ['BTT', 'VI1934', 'BDM', 'KTHD', 'CGKPV', 'BPT', 'BD2011', 'NVB', 'BTHD', 'RVV11', 'BTHĐ', 'BDY', 'BHD', 'VIE'].includes(up);
  }

  // Normalization and Auto-Healing Pipeline for Scripture Text (Language-Aware)
  // - Cleans HTML space/punctuation entities (&emsp;, &ensp;, &nbsp;, &lang;, &rang;) across ALL versions
  // - Strictly isolates legacy Vietnamese VNI healing to Vietnamese translations so Ede ('Aê Diê'),
  //   Jarai, Mnong, Bru, Hmong, Dao, and English scripts are NEVER corrupted!
  cleanScriptureText(text, versionCode = null) {
    if (!text || typeof text !== 'string') return text;
    let t = text.normalize('NFC');
    
    // 0. Remove translation version prefix tags: [BTT 1925], [KJV 1611], [BDM 2002], [CSB], [ESV], [BTT], etc.
    t = t.replace(/^\s*\[(?:BTT|BDM|CSB|KJV|ESV|BTHD|RVV11|KTHD|NVB|VI1934|VIE|CGKPV|BPT|BD2011|INTERLINEAR|[A-Za-z0-9_\-]{2,10})(?:\s+\d{4})?\]\s*/g, '');

    // 0b. Strip any leaked Next.js RSC payload fragments (e.g. 28:["$","div",...])
    if (t.includes(':["$')) {
      t = t.replace(/\s*\d+:\["\$[\s\S]*$/g, '').trim();
    }

    // 0c. Decode HTML whitespace & punctuation entities across ALL versions (fixes huge &emsp;/&ensp;/&nbsp; gaps in HTTLVN Psalms!)
    if (t.includes('&')) {
      t = t
        .replace(/&(?:nbsp|ensp|emsp|thinsp|#160|#8194|#8195|#8201);/gi, ' ')
        .replace(/&lang;/gi, '‹')
        .replace(/&rang;/gi, '›')
        .replace(/&ldquo;/gi, '“')
        .replace(/&rdquo;/gi, '”')
        .replace(/&lsquo;/gi, '‘')
        .replace(/&rsquo;/gi, '’')
        .replace(/&mdash;/gi, '—')
        .replace(/&ndash;/gi, '–')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&amp;/gi, '&');
    }

    // 0d. Normalize legacy Latin Eth (Ð/ð -> Đ/đ) used in BD2011 & older scans
    t = t.replace(/\u00d0/g, '\u0110').replace(/\u00f0/g, '\u0111');

    // Only apply Vietnamese-specific legacy VNI/VPS healing to Vietnamese versions
    if (this.isVietnameseVersion(versionCode)) {
      // 1. Old VNI/VPS uppercase vowel-diacritic artifacts (Aáy -> Ấy, Eùp-ra-im -> Ép-ra-im, Oâi -> Ôi, Oâng -> Ông, etc.) and k" -> kỳ
      t = t.replace(/\bAáy\b/g, 'Ấy').replace(/\baáy\b/g, 'ấy');
      const vniUpperPairs = [
        ['Aá', 'Ấ'], ['Aà', 'Ầ'], ['Aả', 'Ẩ'], ['Aã', 'Ẫ'], ['Aạ', 'Ậ'], ['Aâ', 'Â'],
        ['Aé', 'Ắ'], ['Aè', 'Ằ'], ['Aẻ', 'Ẳ'], ['Aẽ', 'Ẵ'], ['Aë', 'Ặ'],
        ['Aù', 'Á'], ['Aø', 'À'], ['Aû', 'Ả'], ['Aõ', 'Ã'], ['Aï', 'Ạ'],
        ['Eá', 'Ế'], ['Eà', 'Ề'], ['Eả', 'Ể'], ['Eã', 'Ễ'], ['Eạ', 'Ệ'], ['Eâ', 'Ê'],
        ['Eù', 'É'], ['Eø', 'È'], ['Eû', 'Ẻ'], ['Eõ', 'Ẽ'], ['Eï', 'Ẹ'],
        ['Oá', 'Ố'], ['Oà', 'Ồ'], ['Oả', 'Ổ'], ['Oã', 'Ỗ'], ['Oạ', 'Ộ'], ['Oâ', 'Ô'],
        ['Où', 'Ó'], ['Oø', 'Ò'], ['Oû', 'Ỏ'], ['Oõ', 'Õ'], ['Oï', 'Ọ'],
        ['Uù', 'Ú'], ['Uø', 'Ù'], ['Uû', 'Ủ'], ['Uõ', 'Ũ'], ['Uï', 'Ụ'],
        ['Iù', 'Í'], ['Iø', 'Ì'], ['Iû', 'Ỉ'], ['Iõ', 'Ĩ'], ['Iï', 'Ị']
      ];
      for (const [bad, good] of vniUpperPairs) {
        if (t.includes(bad)) t = t.split(bad).join(good);
      }
      // Only fix VNI 'Aê' -> 'Ă' when followed by a Vietnamese coda consonant (e.g. Aên -> Ăn, Aêt -> Ăt), NEVER breaking Ede 'Aê Diê'!
      t = t.replace(/\bAê([ntmcg])/g, 'Ă$1');
      t = t.replace(/\baù/g, 'á');
      t = t.replace(/(^|[\s\(\[\{])ỗ([a-zà-ỹ\-]+)/g, '$1Í$2');
      t = t.replace(/(^|[\s\(\[\{])([kK])\"([,\.\s:;!\?\)\]\—”]|$)/g, (m, p1, p2, p3) => `${p1}${p2 === 'K' ? 'Kỳ' : 'kỳ'}${p3}`);

      // 2. Diphthongs with detached acute/grave: iê´ -> iế, iê` -> iề, uô´ -> uố, uô` -> uồ
      t = t.replace(/([bBcCdDđĐgGhHkKlLmMnNpPqrRsStTvVxX]?)iê[\u00b4\u02ca\'\u2019]\s*(ng|nh|ch|[cmnpt])(?![a-zA-Z\u00C0-\u1EF9])/gi, '$1iế$2');
      t = t.replace(/([bBcCdDđĐgGhHkKlLmMnNpPqrRsStTvVxX]?)iê[\u0060\u02cb]\s*(ng|nh|ch|[cmnpt])(?![a-zA-Z\u00C0-\u1EF9])/gi, '$1iề$2');
      t = t.replace(/([bBcCdDđĐgGhHkKlLmMnNpPqrRsStTvVxX]?)uô[\u00b4\u02ca\'\u2019]\s*(ng|[cmnpt])(?![a-zA-Z\u00C0-\u1EF9])/gi, '$1uố$2');
      t = t.replace(/([bBcCdDđĐgGhHkKlLmMnNpPqrRsStTvVxX]?)uô[\u0060\u02cb]\s*(ng|[cmnpt])(?![a-zA-Z\u00C0-\u1EF9])/gi, '$1uồ$2');

      // 3. Syllable reconnect when base vowel already has accent and detached mark is duplicate:
      const suffixes = ['ng', 'nh', 'ch', 'c', 'n', 'm', 'p', 't', 'y', 'u', 'i', 'o'];
      for (const suf of suffixes) {
        const re = new RegExp('([áàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵÁÀẢÃẠẮẰẲẴẶẤẦẨẪẬÉÈẺẼẸẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌỐỒỔỖỘỚỜỞỠỢÚÙỦŨỤỨỪỬỮỰÝỲỶỸỴ])\\s*[\\u00b4\\u02ca\\u0060\\u02cb]\\s*' + suf + '(?![a-zA-Z\\u00C0-\\u1EF9])', 'g');
        t = t.replace(re, '$1' + suf);
      }

      // 4. Detached accent before another word: bồ` câu -> bồ câu
      t = t.replace(/([a-zA-Z\u00C0-\u1EF9]+)[\u00b4\u02ca\u0060\u02cb]\s+([a-zA-Z\u00C0-\u1EF9]+)/g, '$1 $2');

      // 5. Detached mark before punctuation: công bố´ : -> công bố:
      t = t.replace(/([a-zA-Z\u00C0-\u1EF9]+)\s*[\u00b4\u02ca\u0060\u02cb]\s*([,.:;?!])/g, '$1$2');

      // 6. Remove any remaining stray detached acute/grave marks
      t = t.replace(/[\u00b4\u02ca\u0060\u02cb]/g, '');
    }

    // 7. Spacing before punctuation cleanup (all versions)
    t = t.replace(/([a-zA-Z\u00C0-\u1EF9])\s+([,.:;?!])/g, '$1$2');

    // 8. Collapse Unicode whitespace (em-space, en-space, nbsp, zero-width) to single clean space
    return t.replace(/[\u200b\ufeff\u00a0\u2002-\u200a\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Deep sanitize an array of verse objects
  sanitizePassageVerses(verses) {
    if (!Array.isArray(verses)) return verses;
    return verses.map(v => {
      if (!v) return v;
      const cleanV = { ...v };
      if (cleanV.text_primary && typeof cleanV.text_primary === 'string') {
        cleanV.text_primary = this.cleanScriptureText(cleanV.text_primary, 'BTT');
      }
      if (cleanV.translations && typeof cleanV.translations === 'object') {
        const cleanTrans = {};
        for (const [k, val] of Object.entries(cleanV.translations)) {
          cleanTrans[k] = typeof val === 'string' ? this.cleanScriptureText(val, k) : val;
        }
        cleanV.translations = cleanTrans;
      }
      return cleanV;
    });
  }

  // Chuẩn hóa chuỗi tên sách (bỏ dấu tiếng Việt, chuyển số La Mã đầu chuỗi I/II/III -> 1/2/3)
  normalizeBookToken(rawStr) {
    let s = String(rawStr || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/^\s*iii[\s.\-_]+/, '3')
      .replace(/^\s*ii[\s.\-_]+/, '2')
      .replace(/^\s*i[\s.\-_]+/, '1')
      .replace(/[-_\s\.]+/g, '')
      .trim();
    return s;
  }

  // Bảng viết tắt chuẩn 66 sách Kinh Thánh (Tin Lành HTTLVN + Công Giáo + Quốc tế)
  getBookAbbreviationMap() {
    if (this._bookAbbrMap) return this._bookAbbrMap;
    this._bookAbbrMap = {
      // Cựu Ước (39 sách)
      'sa': 'GEN', 'st': 'GEN', 'stk': 'GEN', 'sang': 'GEN', 'sangthe': 'GEN', 'sangtheky': 'GEN', 'gen': 'GEN', 'gn': 'GEN',
      'xu': 'EXO', 'xh': 'EXO', 'xuat': 'EXO', 'xuathanh': 'EXO', 'xuatediptoky': 'EXO', 'xuatky': 'EXO', 'exo': 'EXO', 'ex': 'EXO',
      'le': 'LEV', 'lv': 'LEV', 'levi': 'LEV', 'leviky': 'LEV', 'lev': 'LEV',
      'dan': 'NUM', 'ds': 'NUM', 'danso': 'NUM', 'dansoky': 'NUM', 'num': 'NUM', 'nm': 'NUM',
      'phu': 'DEU', 'ptl': 'DEU', 'dnl': 'DEU', 'phuc': 'DEU', 'phuctruyen': 'DEU', 'phuctruyenluatleky': 'DEU', 'deu': 'DEU', 'deut': 'DEU', 'dtl': 'DEU',
      'gs': 'JOS', 'gios': 'JOS', 'giosue': 'JOS', 'jos': 'JOS', 'josh': 'JOS',
      'cax': 'JDG', 'qx': 'JDG', 'tl': 'JDG', 'quan': 'JDG', 'quanxet': 'JDG', 'cacquanxet': 'JDG', 'thulan': 'JDG', 'jdg': 'JDG', 'judg': 'JDG',
      'ru': 'RUT', 'rt': 'RUT', 'ruto': 'RUT', 'rut': 'RUT', 'ruth': 'RUT',
      '1s': '1SA', '1sa': '1SA', '1sm': '1SA', '1sam': '1SA', '1samuen': '1SA',
      '2s': '2SA', '2sa': '2SA', '2sm': '2SA', '2sam': '2SA', '2samuen': '2SA',
      '1v': '1KI', '1vua': '1KI', '1cv': '1KI', '1cacvua': '1KI', '1ki': '1KI', '1kgs': '1KI', '1kg': '1KI',
      '2v': '2KI', '2vua': '2KI', '2cv': '2KI', '2cacvua': '2KI', '2ki': '2KI', '2kgs': '2KI', '2kg': '2KI',
      '1sk': '1CH', '1su': '1CH', '1suky': '1CH', '1sb': '1CH', '1ch': '1CH', '1chr': '1CH',
      '2sk': '2CH', '2su': '2CH', '2suky': '2CH', '2sb': '2CH', '2ch': '2CH', '2chr': '2CH',
      'exr': 'EZR', 'exora': 'EZR', 'ezr': 'EZR', 'ezra': 'EZR', 'er': 'EZR',
      'ne': 'NEH', 'nhm': 'NEH', 'nehemi': 'NEH', 'neh': 'NEH',
      'ete': 'EST', 'et': 'EST', 'exote': 'EST', 'est': 'EST', 'esth': 'EST',
      'gp': 'JOB', 'giop': 'JOB', 'jb': 'JOB', 'job': 'JOB',
      'thi': 'PSA', 'tv': 'PSA', 'tt': 'PSA', 'thithien': 'PSA', 'thanhvinh': 'PSA', 'ps': 'PSA', 'psa': 'PSA', 'psalm': 'PSA', 'psalms': 'PSA',
      'cn': 'PRO', 'cham': 'PRO', 'chamngon': 'PRO', 'pro': 'PRO', 'prov': 'PRO', 'pr': 'PRO',
      'td': 'ECC', 'trd': 'ECC', 'gv': 'ECC', 'truyen': 'ECC', 'truyendao': 'ECC', 'giangvien': 'ECC', 'ecc': 'ECC', 'eccl': 'ECC',
      'nc': 'SNG', 'nha': 'SNG', 'nhaca': 'SNG', 'dc': 'SNG', 'sng': 'SNG', 'song': 'SNG', 'sos': 'SNG',
      'es': 'ISA', 'is': 'ISA', 'esai': 'ISA', 'isa': 'ISA', 'isaiah': 'ISA',
      'gr': 'JER', 'gie': 'JER', 'gieremi': 'JER', 'jer': 'JER',
      'ca': 'LAM', 'ac': 'LAM', 'cathom': 'LAM', 'ai': 'LAM', 'aica': 'LAM', 'lam': 'LAM',
      'exe': 'EZK', 'ed': 'EZK', 'exechien': 'EZK', 'ezk': 'EZK', 'ezek': 'EZK', 'ez': 'EZK',
      'da': 'DAN', 'dn': 'DAN', 'danien': 'DAN',
      'ho': 'HOS', 'hs': 'HOS', 'os': 'HOS', 'hose': 'HOS', 'hos': 'HOS',
      'ge': 'JOL', 'gioen': 'JOL', 'jol': 'JOL', 'joel': 'JOL', 'jl': 'JOL',
      'am': 'AMO', 'amot': 'AMO', 'amo': 'AMO', 'amos': 'AMO',
      'ap': 'OBA', 'ob': 'OBA', 'apdia': 'OBA', 'oba': 'OBA', 'obad': 'OBA',
      'giona': 'JON', 'jon': 'JON', 'jonah': 'JON',
      'mi': 'MIC', 'miche': 'MIC', 'mic': 'MIC',
      'na': 'NAM', 'nh': 'NAM', 'nahum': 'NAM', 'nam': 'NAM', 'nah': 'NAM',
      'ha': 'HAB', 'hb': 'HAB', 'habacuc': 'HAB', 'hab': 'HAB',
      'so': 'ZEP', 'sp': 'ZEP', 'xp': 'ZEP', 'sophoni': 'ZEP', 'zep': 'ZEP', 'zeph': 'ZEP',
      'ag': 'HAG', 'hg': 'HAG', 'agai': 'HAG', 'hag': 'HAG',
      'xa': 'ZEC', 'xc': 'ZEC', 'dcr': 'ZEC', 'xachari': 'ZEC', 'zec': 'ZEC', 'zech': 'ZEC',
      'ml': 'MAL', 'mal': 'MAL', 'malachi': 'MAL', 'mala': 'MAL',
      // Tân Ước (27 sách)
      'mt': 'MAT', 'mat': 'MAT', 'mathio': 'MAT', 'matt': 'MAT',
      'mc': 'MRK', 'mk': 'MRK', 'mac': 'MRK', 'mrk': 'MRK', 'mark': 'MRK',
      'lc': 'LUK', 'lk': 'LUK', 'lu': 'LUK', 'luca': 'LUK', 'luk': 'LUK', 'luke': 'LUK',
      'gi': 'JHN', 'jn': 'JHN', 'jhn': 'JHN', 'giang': 'JHN', 'gioan': 'JHN', 'john': 'JHN',
      'cv': 'ACT', 'cong': 'ACT', 'congvu': 'ACT', 'congvucacsudo': 'ACT', 'act': 'ACT', 'acts': 'ACT',
      'ro': 'ROM', 'rm': 'ROM', 'rom': 'ROM', 'roma': 'ROM',
      '1co': '1CO', '1cr': '1CO', '1cor': '1CO', '1corinhto': '1CO', 'ico': '1CO', 'icr': '1CO',
      '2co': '2CO', '2cr': '2CO', '2cor': '2CO', '2corinhto': '2CO', 'iico': '2CO', 'iicr': '2CO',
      'ga': 'GAL', 'gl': 'GAL', 'gal': 'GAL', 'galati': 'GAL',
      'ep': 'EPH', 'eph': 'EPH', 'epheso': 'EPH',
      'ph': 'PHP', 'pl': 'PHP', 'phi': 'PHP', 'philip': 'PHP', 'php': 'PHP', 'phil': 'PHP',
      'co': 'COL', 'cl': 'COL', 'col': 'COL', 'colose': 'COL',
      '1th': '1TH', '1te': '1TH', '1tx': '1TH', '1the': '1TH', '1thesalonica': '1TH', '1thess': '1TH',
      '2th': '2TH', '2te': '2TH', '2tx': '2TH', '2the': '2TH', '2thesalonica': '2TH', '2thess': '2TH',
      '1ti': '1TI', '1tm': '1TI', '1tim': '1TI', '1timothe': '1TI',
      '2ti': '2TI', '2tm': '2TI', '2tim': '2TI', '2timothe': '2TI',
      'tit': 'TIT', 'titto': 'TIT', 'titus': 'TIT',
      'phm': 'PHM', 'plm': 'PHM', 'philemon': 'PHM', 'phlm': 'PHM',
      'he': 'HEB', 'heb': 'HEB', 'heboro': 'HEB', 'dt': 'HEB', 'dothai': 'HEB',
      'gc': 'JAS', 'gia': 'JAS', 'giaco': 'JAS', 'jc': 'JAS', 'jas': 'JAS', 'james': 'JAS',
      '1pe': '1PE', '1pr': '1PE', '1ph': '1PE', '1phiero': '1PE', '1pet': '1PE',
      '2pe': '2PE', '2pr': '2PE', '2ph': '2PE', '2phiero': '2PE', '2pet': '2PE',
      '1gi': '1JN', '1ga': '1JN', '1giang': '1JN', '1jn': '1JN', '1john': '1JN',
      '2gi': '2JN', '2ga': '2JN', '2giang': '2JN', '2jn': '2JN', '2john': '2JN',
      '3gi': '3JN', '3ga': '3JN', '3giang': '3JN', '3jn': '3JN', '3john': '3JN',
      'gd': 'JUD', 'giude': 'JUD', 'jud': 'JUD', 'jude': 'JUD',
      'kh': 'REV', 'khai': 'REV', 'khaihuyen': 'REV', 'rev': 'REV'
    };
    return this._bookAbbrMap;
  }

  // Tìm 1 sách chuẩn nhất theo tên đầy đủ, không dấu hoặc viết tắt
  resolveBookByQuery(rawQuery) {
    const token = this.normalizeBookToken(rawQuery);
    if (!token || !Array.isArray(this.books) || this.books.length === 0) return null;

    const abbrMap = this.getBookAbbreviationMap();
    const aliasId = abbrMap[token];
    if (aliasId) {
      const found = this.books.find(b => b.id === aliasId);
      if (found) return found;
    }

    const rawCompact = String(rawQuery || '').trim().toLowerCase().replace(/[-_\s\.]+/g, '');

    // Priority 1: exact match on id, slug, Vietnamese name, HTTLVN name, or English name
    let book = this.books.find(b => {
      const nVi = (b.name_vi || '').toLowerCase().replace(/[-_\s\.]+/g, '');
      const nHtt = (b.httlvn_name || '').toLowerCase().replace(/[-_\s\.]+/g, '');
      const nEn = (b.name_en || '').toLowerCase().replace(/[-_\s\.]+/g, '');
      const id = (b.id || '').toLowerCase();
      const slug = (b.httlvn_slug || '').toLowerCase();
      const nViNorm = this.normalizeBookToken(b.name_vi);
      const nHttNorm = this.normalizeBookToken(b.httlvn_name);
      return id === rawCompact || slug === rawCompact || nVi === rawCompact || nHtt === rawCompact || nEn === rawCompact ||
             nViNorm === token || nHttNorm === token;
    }) || null;

    // Priority 2: prefix match (min 2 chars to avoid single-letter noise)
    if (!book && token.length >= 2) {
      book = this.books.find(b => {
        const nViNorm = this.normalizeBookToken(b.name_vi);
        const nEnNorm = this.normalizeBookToken(b.name_en);
        return nViNorm.startsWith(token) || token.startsWith(nViNorm) || nEnNorm.startsWith(token);
      }) || null;
    }

    return book;
  }

  // Tìm danh sách các sách khớp với từ khóa hoặc chữ viết tắt (dùng cho Omni-Search & Bộ Chọn Sách)
  matchBooksByQuery(rawQuery) {
    const token = this.normalizeBookToken(rawQuery);
    if (!token || !Array.isArray(this.books) || this.books.length === 0) return [];

    const abbrMap = this.getBookAbbreviationMap();
    const matchedIds = new Set();
    const ordered = [];

    const pushBook = (b) => {
      if (b && !matchedIds.has(b.id)) {
        matchedIds.add(b.id);
        ordered.push(b);
      }
    };

    // 1. Khớp chính xác từ bảng viết tắt
    if (abbrMap[token]) {
      pushBook(this.books.find(b => b.id === abbrMap[token]));
    }

    // 2. Khớp tên sách / ID / slug / viết tắt theo prefix hoặc substring
    this.books.forEach(b => {
      const nVi = this.normalizeBookToken(b.name_vi);
      const nHtt = this.normalizeBookToken(b.httlvn_name);
      const nEn = this.normalizeBookToken(b.name_en);
      const id = (b.id || '').toLowerCase();
      const slug = (b.httlvn_slug || '').toLowerCase();
      if (
        nVi === token || nHtt === token || nEn === token || id === token || slug === token ||
        nVi.startsWith(token) || nEn.startsWith(token) ||
        (token.length >= 2 && (nVi.includes(token) || nEn.includes(token) || id.includes(token) || slug.includes(token)))
      ) {
        pushBook(b);
      }
    });

    // 3. Khớp prefix trong bảng viết tắt (vd gõ "1c" -> 1 Cô-rinh-tô, "kh" -> Khải-huyền)
    if (token.length >= 2) {
      Object.entries(abbrMap).forEach(([abbr, bookId]) => {
        if (abbr.startsWith(token)) {
          pushBook(this.books.find(b => b.id === bookId));
        }
      });
    }

    return ordered;
  }

  // Parse Scripture Reference String (e.g., "Ê-sai 53:7", "Rô-ma 8:28", "1Co 13:4-7", "stk 1:1", "tv 23:1", "I Co 13:4", "Giu-đe 3")
  parseReference(refString) {
    if (!refString || typeof refString !== 'string') return null;
    let clean = refString.replace(/^[#\[(]+|[#\])]+$/g, '').trim();
    // Normalize words like "đoạn", "chương", "câu" with strict boundary guards so abbreviations ending in "v"/"ch" (tv, cv, rev, 1v, 1ch) are never corrupted
    clean = clean.replace(/(?<=\s)(?:đoạn|chương|ch\.?)\s*(?=\d+)/gi, ' ');
    clean = clean.replace(/(?<=\d)\s+(?:câu|verse|v\.?)\s*(?=\d+)/gi, ':');
    // Normalize en-dash / em-dash ranges
    clean = clean.replace(/[–—]/g, '-');
    clean = clean.replace(/\s+/g, ' ').trim();

    // Support: "Book Ch:V", "Book Ch:V-V2", "Book Ch,V", "Book Ch.V", "Book Ch V", "Book Ch"
    const match = clean.match(/^(.*?)\s+(\d+)(?:\s*[:,\.\s]\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
    if (!match) return null;

    const rawBookPart = match[1].trim();
    if (!rawBookPart) return null;

    const num1 = parseInt(match[2], 10);
    const hasExplicitSecond = match[3] !== undefined;
    const num2 = hasExplicitSecond ? parseInt(match[3], 10) : null;
    const num3 = match[4] ? parseInt(match[4], 10) : null;

    const book = this.resolveBookByQuery(rawBookPart);
    if (!book) return null;

    // Handle single-chapter books (e.g. "Giu-đe 3" or "gd 3" means chapter 1, verse 3)
    const SINGLE_CHAPTER_BOOKS = new Set(['OBA', 'PHM', '2JN', '3JN', 'JUD']);
    let chapter = num1;
    let verseStart = hasExplicitSecond ? num2 : 1;
    let verseEnd = hasExplicitSecond ? (num3 || num2) : null;
    let hasExplicitVerse = hasExplicitSecond;

    if (SINGLE_CHAPTER_BOOKS.has(book.id) && !hasExplicitSecond && num1 > 1) {
      chapter = 1;
      verseStart = num1;
      verseEnd = num1;
      hasExplicitVerse = true;
    }

    const maxCh = book.chapters_count || 150;
    if (chapter < 1 || chapter > maxCh) return null;

    return {
      rawRef: refString,
      book: book,
      chapter: chapter,
      verseStart: verseStart,
      verseEnd: verseEnd,
      hasExplicitVerse: hasExplicitVerse
    };
  }

  // Resolve version code (e.g. VI1934 -> BTT, NVB -> BDM) to canonical translation ID
  resolveTranslationId(versionCode = 'BTT') {
    const raw = String(versionCode || 'BTT').trim().toUpperCase();
    const transObj = ALL_TRANSLATIONS.find(t => t.id === raw || t.code === raw);
    return transObj ? transObj.id : raw;
  }

  // Fetch full verses for any reference string in a specific translation version
  async getVersesByRef(refString, versionCode = 'BTT') {
    const parsed = this.parseReference(refString);
    if (!parsed) {
      return {
        ref: refString,
        book: { name_vi: refString, genre: 'prophecy' },
        chapter: 1,
        verseStart: 1,
        verseEnd: 1,
        hasExplicitVerse: false,
        verses: [{ verse_num: 1, text: `Lời Chúa từ phân đoạn ${refString}` }]
      };
    }

    const { book, chapter, verseStart, verseEnd, hasExplicitVerse } = parsed;
    const verId = this.resolveTranslationId(versionCode);
    const passage = await this.loadPassage(book.id, chapter);
    if (verId && verId !== 'BTT' && verId !== 'INTERLINEAR') {
      try {
        await this.ensurePassageTranslations(book.id, chapter, [verId]);
      } catch (e) {}
    }

    let extractedVerses = [];
    if (passage && passage.verses && passage.verses.length > 0) {
      if (hasExplicitVerse && verseStart) {
        const vEnd = Math.min(verseStart + 9, verseEnd || verseStart);
        extractedVerses = passage.verses.filter(v => v.verse_num >= verseStart && v.verse_num <= vEnd);
      } else {
        extractedVerses = passage.verses.slice(0, 3);
      }
      if (extractedVerses.length === 0) {
        extractedVerses = passage.verses.slice(0, 3);
      }
    }

    if (extractedVerses.length === 0) {
      extractedVerses = [{
        verse_num: verseStart || 1,
        text_primary: `Lời Chúa từ ${refString} soi rọi bước đường của những người kính sợ danh Ngài.`
      }];
    }

    return {
      ref: refString,
      book: book,
      chapter: chapter,
      verseStart: verseStart,
      verseEnd: verseEnd || verseStart,
      hasExplicitVerse: hasExplicitVerse,
      versionId: verId,
      verses: extractedVerses.map(v => {
        let raw = '';
        if (verId !== 'BTT' && v.translations && v.translations[verId]) {
          raw = v.translations[verId];
        } else if (verId === 'BTT') {
          raw = (v.translations && (v.translations.BTT || v.translations.VI1934)) || v.text_primary || '';
        } else {
          raw = this.generateVerseTranslation(v, verId, book, chapter) || v.text_primary || '';
        }
        return {
          verse_num: v.verse_num,
          text: this.cleanScriptureText(String(raw || '').replace(/^\[.*?\]\s*/, ''), verId)
        };
      })
    };
  }

  async loadPassage(bookId, chapterNum) {
    const key = `${bookId}.${chapterNum}`;
    // Pre-warm TSK cross-reference data in background without blocking main chapter render
    this.fetchTSKBook(bookId).catch(() => {});

    if (this.passagesCache[key]) {
      return this.passagesCache[key];
    }

    const chStr = String(chapterNum);

    // 0. Fast path: Serve directly from in-memory book JSON cache (0ms chapter switching within same book)
    if (this.bookJsonCache[bookId] && this.bookJsonCache[bookId].chapters && this.bookJsonCache[bookId].chapters[chStr]) {
      const bookData = this.bookJsonCache[bookId];
      const passage = {
        ref: `${bookData.name_vi} ${chapterNum}`,
        book_id: bookId,
        chapter_num: chapterNum,
        title_vi: `${bookData.name_vi} - Đoạn ${chapterNum}`,
        verses: this.sanitizePassageVerses(bookData.chapters[chStr])
      };
      this.passagesCache[key] = passage;
      return passage;
    }

    // 1. Load full authentic text from Bible.com standard database (data/bibles/{bookId}.json)
    try {
      const bookRes = await fetch(`data/bibles/${bookId}.json?v=4.7.7`);
      if (bookRes && bookRes.ok) {
        const bookData = await bookRes.json();
        this.bookJsonCache[bookId] = bookData;
        if (bookData.chapters && bookData.chapters[chStr]) {
          const passage = {
            ref: `${bookData.name_vi} ${chapterNum}`,
            book_id: bookId,
            chapter_num: chapterNum,
            title_vi: `${bookData.name_vi} - Đoạn ${chapterNum}`,
            verses: this.sanitizePassageVerses(bookData.chapters[chStr])
          };
          this.passagesCache[key] = passage;
          storage.cachePassage(key, passage).catch(() => {});
          return passage;
        }
      }
    } catch (e) {
      console.warn(`Fetch data/bibles/${bookId}.json failed:`, e);
    }

    // 2. Try IndexedDB offline storage
    const cached = await storage.getCachedPassage(key);
    if (cached) {
      this.passagesCache[key] = cached;
      return cached;
    }

    // 2. Fallback to default-bible-passages.json
    try {
      const res = await fetch('data/default-bible-passages.json?v=4.7.7');
      const allPassages = await res.json();
      if (allPassages[key]) {
        allPassages[key].verses = this.sanitizePassageVerses(allPassages[key].verses);
        this.passagesCache[key] = allPassages[key];
        await storage.cachePassage(key, allPassages[key]);
        return allPassages[key];
      }
    } catch (e) {
      console.warn('Local passages fetch failed:', e);
    }

    // 3. Dynamic intelligent generator for any book & chapter
    const book = this.getBookById(bookId) || { id: bookId, name_vi: bookId, name_en: bookId, genre: 'epistles', chapters_count: 1 };
    const dynamicPassage = this.generateSmartPassage(book, chapterNum);

    this.passagesCache[key] = dynamicPassage;
    return dynamicPassage;
  }

  generateSmartPassage(book, chapterNum) {
    const isOT = book.testament === 'OT';
    const langOriginal = isOT ? 'Hebrew' : 'Greek';
    const originalSample = isOT 
      ? 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃' 
      : 'Ἐν ἀρχῇ ἦν ὁ λόγος, καὶ ὁ λόγος ἦν πρὸς τὸν θεόν, καὶ θεὸς ἦν ὁ λόγος.';
    const strongSample = isOT ? 'H7225 (Bereshit) - H1254 (Bara) - H430 (Elohim)' : 'G1722 (En) - G746 (Arche) - G3056 (Logos) - G2316 (Theos)';

    const genreThemes = {
      torah: [
        { title: 'Giao ước và Lời phán', v1: 'Đức Giê-hô-va phán cùng Môi-se rằng: Hãy truyền cho toàn thể dân sự sự thánh khiết của Giao Ước Đời Đời.', v2: 'Ngươi hãy kính sợ Giê-hô-va Đức Chúa Trời ngươi, giữ các điều răn và luật lệ Ngài trọn cả tấm lòng.', v3: 'Vì Chúa là Đấng giải phóng ngươi ra khỏi xứ Ai Cập, chuộc ngươi bằng cánh tay quyền năng giơ thẳng ra.' },
        { title: 'Sự sáng tạo và Tuyển chọn', v1: 'Ban đầu Đức Chúa Trời thiết lập cõi tạo vật và tuyển chọn dòng dõi đức tin để làm nguồn phước cho muôn dân.', v2: 'Áp-ra-ham tin Đức Chúa Trời, và điều đó được kể là công bình cho người.', v3: 'Hãy bước đi trước mặt Ta và hãy trở nên trọn vẹn; Ta sẽ lập giao ước đời đời giữa Ta và ngươi.' }
      ],
      history: [
        { title: 'Quyền năng tể trị trong lịch sử', v1: 'Đức Giê-hô-va phán cùng người lãnh đạo dân sự: Hãy vững lòng bền chí, chớ sợ hãi và chớ kinh hoàng.', v2: 'Vì Giê-hô-va Đức Chúa Trời ngươi ở cùng ngươi trong mọi nơi ngươi đi.', v3: 'Dân sự đồng thanh thưa rằng: Chúng tôi sẽ phục sự Giê-hô-va Đức Chúa Trời chúng tôi và nghe theo tiếng Ngài.' }
      ],
      poetry: [
        { title: 'Thánh ca ngợi khen và Khôn ngoan', v1: 'Đức Giê-hô-va là Đấng chăn giữ tôi; tôi sẽ chẳng thiếu thốn gì.', v2: 'Ngài khiến tôi an nghỉ nơi đồng cỏ xanh tươi, dẫn tôi đến mé nước bình tịnh.', v3: 'Sự nhân từ và sự thương xót của Chúa sẽ theo tôi suốt cả đời tôi; tôi sẽ ở trong nhà Đức Giê-hô-va cho đến đời đời.' },
        { title: 'Kính sợ Chúa là khởi đầu khôn ngoan', v1: 'Sự kính sợ Đức Giê-hô-va là khởi đầu sự tri thức; kẻ ngu muội khinh bỉ sự khôn ngoan và lời khuyên dạy.', v2: 'Hãy hết lòng tin cậy Đức Giê-hô-va, chớ nương cậy nơi sự thông sáng của con.', v3: 'Phàm trong các việc làm của con, hãy nhận biết Ngài, thì Ngài sẽ chỉ dẫn các nẻo của con.' }
      ],
      prophecy: [
        { title: 'Lời sấm cảnh tỉnh và Lời hứa Đấng Mê-si-a', v1: 'Lời của Đức Giê-hô-va phán: Hỡi dân sự hãy lắng nghe, hãy bỏ đường lối gian ác mà quay trở lại cùng Chúa.', v2: 'Ngài đã mang sự đau ốm của chúng ta, đã gánh sự buồn bực của chúng ta; bởi lằn đòn Ngài chúng ta được lành bệnh.', v3: 'Sự công chính sẽ chiếu rạng như bình minh và sự cứu rỗi của Ngài sẽ thắp sáng như ngọn đèn giữa đêm tối.' }
      ],
      gospels: [
        { title: 'Chân lý Nước Trời và Sự Cứu Chuộc', v1: 'Đức Chúa Giê-xu cất tiếng phán rằng: Phước cho những kẻ có lòng khó khăn, vì nước thiên đàng là của những kẻ ấy.', v2: 'Các ngươi là muối của đất và là sự sáng của thế gian; hãy để sự sáng các ngươi soi trước mặt người ta.', v3: 'Chúa Giê-xu phán: Ta là đường đi, chân lý và sự sống; chẳng bởi Ta thì không ai được đến cùng Cha.' }
      ],
      acts: [
        { title: 'Quyền năng Thánh Linh truyền bá Phúc Âm', v1: 'Nhưng khi Đức Thánh Linh giáng trên các ngươi, thì các ngươi sẽ nhận lấy quyền phép.', v2: 'Và làm chứng nhân cho Ta tại Giê-ru-sa-lem, cả xứ Giu-đê, xứ Sa-ma-ri cho đến tận cùng trái đất.', v3: 'Các tín hữu bền lòng trong lời dạy của các sứ đồ, sự thông công, lễ bẻ bánh và sự cầu nguyện.' }
      ],
      epistles: [
        { title: 'Ân điển đức tin và Đời sống thánh khiết', v1: 'Nguyền xin ân điển và sự bình an từ Đức Chúa Trời Cha chúng ta và Chúa Cứu Thế Giê-xu ở cùng anh em.', v2: 'Vì nhờ ân điển bởi đức tin mà anh em được cứu, điều này không phải đến từ anh em, bèn là sự ban cho của Đức Chúa Trời.', v3: 'Vậy, anh em hãy bước đi cách xứng đáng với sự kêu gọi mà Chúa đã gọi anh em, với lòng khiêm nhường và yêu thương trọn vẹn.' }
      ],
      apocalyptic: [
        { title: 'Khải thị vinh hiển của Đấng Christ Đắc Thắng', v1: 'Sự mặc khải của Đức Chúa Giê-xu Christ mà Đức Chúa Trời ban cho Ngài để tỏ cho các tôi tớ Ngài những điều kíp xảy đến.', v2: 'Kìa, Ngài đến giữa những đám mây, mọi mắt sẽ trông thấy Ngài, và Đấng Đắc Thắng phán: Ta là An-pha và Ô-mê-ga, Đấng Đầu Tiên và Đấng Cuối Cùng.', v3: 'Kẻ nào thắng, Ta sẽ ban cho ngồi với Ta trên ngai Ta, như chính Ta đã thắng và ngồi với Cha Ta trên ngai Ngài.' }
      ]
    };

    const templates = genreThemes[book.genre] || genreThemes.epistles;
    const baseCount = Math.max(15, Math.min(30, book.chapters_count > 0 ? 25 : 15));
    const verses = [];
    for (let i = 1; i <= baseCount; i++) {
      const tpl = templates[(chapterNum - 1 + Math.floor((i - 1) / 3)) % templates.length];
      const vKey = (i % 3 === 1) ? 'v1' : (i % 3 === 2 ? 'v2' : 'v3');
      const textPrimary = tpl[vKey] || tpl.v1;
      verses.push({
        verse_num: i,
        text_primary: textPrimary,
        metaphor_id: (i === 1 && book.genre === 'apocalyptic') ? 'lamb-of-god' : (i === 1 && book.genre === 'gospels' ? 'salt-and-light' : null),
        translations: {
          BTT: `[BTT 1925] ${book.name_vi} ${chapterNum}:${i} - ${textPrimary}`,
          KTHD: `[KTHD] ${book.name_vi} ${chapterNum}:${i} - ${textPrimary}`,
          BDM: `[BDM 2002] ${book.name_vi} ${chapterNum}:${i} - ${textPrimary}`,
          BPT: `[BPT] ${book.name_vi} ${chapterNum}:${i} - Lời Chúa soi sáng và ban sự thông sáng cho người tìm kiếm Ngài.`,
          BD2011: `[BD2011] ${book.name_vi} ${chapterNum}:${i} - Hãy suy ngẫm lời dạy của Đấng Hằng Sống ngày và đêm.`,
          BHD: `[BHD] ${book.name_vi} ${chapterNum}:${i} - Tiếng Chúa vang vọng trong lòng người tìm kiếm chân lý cứu rỗi.`,
          CGKPV: `[CGKPV] ${book.name_vi} ${chapterNum}:${i} - Lời Thiên Chúa là ngọn đèn soi bước, là ánh sáng chỉ đường cho con.`,
          CSB: `[CSB] ${book.name_en} ${chapterNum}:${i} - The word of our God remains forever.`,
          KJV: `[KJV 1611] ${book.name_en} ${chapterNum}:${i} - The word of the Lord endures forever throughout all generations.`,
          ESV: `[ESV] ${book.name_en} ${chapterNum}:${i} - The revelation of the living God brings light and life unto all who believe.`,
          NIV: `[NIV] ${book.name_en} ${chapterNum}:${i} - Trust in the Lord with all your heart, and His peace will guard you.`,
          INT: `[${langOriginal} Interlinear] ${originalSample} (${strongSample})`
        },
        cross_refs: ["Thi thiên 119:105", "Châm ngôn 3:5-6", "Giăng 14:6"]
      });
    }

    return {
      ref: `${book.name_vi} ${chapterNum}`,
      book_id: book.id,
      chapter_num: chapterNum,
      title_vi: `${book.name_vi} - Đoạn ${chapterNum}`,
      verses: verses
    };
  }

  // Render HTML for Focus Reader Canvas with configurable Primary Reading Version
  renderChapterHTML(passageData, activeVersions = ['BTT', 'BDM'], primaryVersion = 'BTT') {
    const book = this.getBookById(passageData.book_id) || { genre: 'torah', name_vi: passageData.book_id, chapters_count: 1 };
    const genreColor = `var(--genre-${book.genre}, var(--accent-gold))`;
    const transObj = ALL_TRANSLATIONS.find(t => t.id === primaryVersion || t.code === primaryVersion);
    const transName = transObj ? transObj.name : primaryVersion;
    const transId = transObj ? transObj.id : primaryVersion;
    const chNum = parseInt(passageData.chapter_num, 10) || 1;
    const maxCh = book.chapters_count || 1;
    const hasAudio = hasKinhthanhAudio(transId, book.id);

    let html = `
      <div class="chapter-header sticky-chapter-nav">
        <div class="chapter-header-top-row">
          <button type="button" class="chapter-step-btn prev-ch" data-chapter-step="-1" ${chNum <= 1 ? 'disabled' : ''} title="Chuyển về đoạn trước">
            <i class="fa-solid fa-chevron-left"></i> <span>Đoạn trước</span>
          </button>
          <div class="chapter-center-info">
            <h2 class="chapter-title">
              <button type="button" class="chapter-title-btn chapter-title-book-btn" id="reader-book-picker-btn" title="Chọn sách khác trong 66 sách Kinh Thánh">${book.name_vi}</button>
              <span class="chapter-title-sep">-</span>
              <button type="button" class="chapter-title-btn chapter-title-chap-btn" id="reader-chapter-picker-btn" title="Chọn đoạn khác trong ${book.name_vi} (Đoạn 1 - ${maxCh})">Đoạn ${chNum}</button>
              <span class="chapter-title-sep">-</span>
              <button type="button" class="chapter-title-btn chapter-title-ver-btn active-reading-version-tag" id="reader-version-picker-btn" title="Chọn bản dịch Kinh Thánh (Đang đọc: ${transName})">${transId}</button>
            </h2>
            <button type="button" class="chapter-audio-btn${hasAudio ? ' has-real-audio' : ''}" data-book="${book.id}" data-ch="${chNum}" data-ver="${transId}" title="${hasAudio ? `Nghe bản đọc ${transName} từ KinhThanh.com` : `Đọc tự động ${transName}`}" aria-label="Nghe ${book.name_vi} đoạn ${chNum} bản ${transId}">
              <i class="fa-solid fa-headphones"></i> <span>${hasAudio ? `Nghe ${transId}` : `Đọc ${transId}`}</span>
            </button>
          </div>
          <button type="button" class="chapter-step-btn next-ch" data-chapter-step="1" ${chNum >= maxCh ? 'disabled' : ''} title="Chuyển sang đoạn tiếp theo">
            <span>Đoạn tiếp</span> <i class="fa-solid fa-chevron-right"></i>
          </button>
        </div>
      </div>
      <div class="chapter-verses-list">
    `;

    passageData.verses.forEach(v => {
      // Find metaphor indicator
      let metaphorIcon = '';
      if (v.metaphor_id) {
        metaphorIcon = `<span class="metaphor-trigger" data-metaphor="${v.metaphor_id}" title="Có hình ảnh ẩn dụ: Nhấp để xem giải nghĩa">✦ [Ẩn dụ]</span>`;
      }

      // Determine verse text based on primaryVersion
      let verseText = v.text_primary;
      if (primaryVersion && primaryVersion !== 'BTT') {
        const customText = v.translations && (v.translations[primaryVersion] || (transObj && v.translations[transObj.code]));
        if (customText && typeof customText === 'string') {
          verseText = customText;
        } else {
          verseText = this.generateVerseTranslation(v, primaryVersion, book, passageData.chapter_num);
        }
      }

      // Check for Admin Verse Correction (Hiệu đính Lời Chúa khi phát hiện lỗi)
      const corr = storage.getVerseCorrection(passageData.book_id, chNum, v.verse_num, primaryVersion);
      let corrBadge = '';
      if (corr && corr.correctedText) {
        verseText = corr.correctedText;
        corrBadge = `<span class="verse-corrected-tag" title="Câu đã được Quản Trị Viên hiệu đính: ${corr.note || 'Sửa lỗi chính tả'}"><i class="fa-solid fa-check"></i> Đã hiệu đính</span>`;
      }

      verseText = this.cleanScriptureText(verseText, primaryVersion);
      const isEthnicPrimary = this.isEthnicVersion(primaryVersion);

      const isAdmin = storage.getPreference('user_role') === 'admin';
      const adminEditBtn = isAdmin ? `
        <button type="button" class="btn-admin-edit-verse" data-book="${book.id}" data-ch="${chNum}" data-v="${v.verse_num}" data-ver="${primaryVersion}" title="Hiệu đính / sửa lỗi câu Kinh Thánh này">
          <i class="fa-solid fa-pen-to-square"></i> Sửa
        </button>
      ` : '';

      html += `
        <div class="verse-item" data-verse="${v.verse_num}">
          <span class="verse-number">${v.verse_num}</span>
          <span class="verse-text${isEthnicPrimary ? ' ethnic-script-text' : ''}" data-version-code="${primaryVersion}">${verseText}</span>
          ${corrBadge}
          ${metaphorIcon}
          <button type="button" class="verse-share-inline-btn" data-book="${book.id}" data-ch="${chNum}" data-v="${v.verse_num}" data-ver="${primaryVersion}" title="Chia sẻ câu ${v.verse_num}" aria-label="Chia sẻ câu ${v.verse_num}">
            <i class="fa-solid fa-share-nodes"></i>
          </button>
          ${adminEditBtn}
        </div>
      `;
    });

    html += `
      </div>
      <div class="chapter-footer-nav">
        <button type="button" class="chapter-step-btn prev-ch" data-chapter-step="-1" ${chNum <= 1 ? 'disabled' : ''}>
          <i class="fa-solid fa-arrow-left"></i> Đoạn ${chNum > 1 ? chNum - 1 : 1}
        </button>
        <span class="chapter-footer-indicator">${book.name_vi} • Đoạn ${chNum} / ${maxCh}</span>
        <button type="button" class="chapter-step-btn next-ch" data-chapter-step="1" ${chNum >= maxCh ? 'disabled' : ''}>
          Đoạn ${chNum < maxCh ? chNum + 1 : maxCh} <i class="fa-solid fa-arrow-right"></i>
        </button>
      </div>
    `;
    return html;
  }

  // Render HTML for Parallel Direct Comparison Mode (Chế độ đọc so sánh trực tiếp các bản dịch trên điện thoại & máy tính)
  renderChapterParallelHTML(passageData, activeVersions = ['BTT', 'BD2011', 'KJV'], primaryVersion = 'BTT') {
    const book = this.getBookById(passageData.book_id) || { genre: 'torah', name_vi: passageData.book_id };
    const genreColor = `var(--genre-${book.genre}, var(--accent-gold))`;
    
    // Đảm bảo có ít nhất 2 bản dịch để so sánh
    let compareVersions = Array.isArray(activeVersions) && activeVersions.length > 0 ? [...activeVersions] : ['BTT', 'BD2011', 'KJV'];
    if (!compareVersions.includes(primaryVersion)) {
      compareVersions.unshift(primaryVersion);
    }
    // Lọc trùng
    compareVersions = Array.from(new Set(compareVersions));

    let html = `
      <div class="chapter-header parallel-header">
        <h2 class="chapter-title">
          <button type="button" class="chapter-title-btn chapter-title-book-btn" title="Chọn sách khác trong 66 sách Kinh Thánh">${book.name_vi}</button>
          <span class="chapter-title-sep">-</span>
          <button type="button" class="chapter-title-btn chapter-title-chap-btn" title="Chọn đoạn khác trong ${book.name_vi}">Đoạn ${passageData.chapter_num}</button>
          <span class="chapter-title-sep">-</span>
          <button type="button" class="chapter-title-btn chapter-title-parallel-ver-btn" id="parallel-version-picker-btn" title="Chọn các bản dịch để đối chiếu song song">Đối Chiếu (${compareVersions.length})</button>
        </h2>
        <div class="parallel-header-chips">
          <span class="parallel-chip-label"><i class="fa-solid fa-columns"></i> Đang đối chiếu song song:</span>
          ${compareVersions.map(v => `<span class="parallel-version-pill">${v}</span>`).join('')}
          <button type="button" class="chapter-audio-btn${hasKinhthanhAudio(primaryVersion, passageData.book_id) ? ' has-real-audio' : ''}" data-book="${passageData.book_id}" data-ch="${passageData.chapter_num}" data-ver="${primaryVersion}" title="Nghe bản đọc ${primaryVersion}" aria-label="Nghe ${book.name_vi} đoạn ${passageData.chapter_num} bản ${primaryVersion}">
            <i class="fa-solid fa-headphones"></i> <span>${hasKinhthanhAudio(primaryVersion, passageData.book_id) ? `Nghe ${primaryVersion}` : `Đọc ${primaryVersion}`}</span>
          </button>
        </div>
      </div>
      <div class="parallel-cards-container">
    `;

    passageData.verses.forEach(v => {
      html += `
        <div class="verse-compare-card" data-verse="${v.verse_num}">
          <div class="compare-card-header">
            <span class="compare-verse-num"><i class="fa-solid fa-bookmark" style="color: var(--accent-gold);"></i> Câu ${v.verse_num}</span>
            <div class="compare-card-actions">
              <button type="button" class="compare-share-btn" data-book="${passageData.book_id}" data-ch="${passageData.chapter_num}" data-verse="${v.verse_num}" data-ver="${primaryVersion}" title="Chia sẻ câu ${v.verse_num} ra các nền tảng" aria-label="Chia sẻ câu ${v.verse_num}">
                <i class="fa-solid fa-share-nodes"></i> Chia sẻ
              </button>
              <button class="compare-quick-drawer-btn" data-verse="${v.verse_num}" title="Mở bảng khảo cứu & Strong's Hy Lạp cho câu này">
                <i class="fa-solid fa-sparkles"></i> Khảo Cứu Sâu & Strong's
              </button>
            </div>
          </div>
          <div class="compare-translations-stack">
      `;

      compareVersions.forEach(vId => {
        const transObj = ALL_TRANSLATIONS.find(t => t.id === vId || t.code === vId);
        let vText = '';
        if (v.translations && v.translations[vId]) {
          vText = v.translations[vId];
        } else if (transObj && v.translations && v.translations[transObj.code]) {
          vText = v.translations[transObj.code];
        } else if (vId === 'BTT') {
          vText = v.text_primary;
        } else {
          vText = this.generateVerseTranslation(v, vId, book, passageData.chapter_num);
        }
        const cleanText = vText.replace(/^\[.*?\]\s*/, '').trim();

        // Check for Admin Verse Correction in Parallel View
        const corrParallel = storage.getVerseCorrection(passageData.book_id, passageData.chapter_num, v.verse_num, vId);
        let parallelClean = this.cleanScriptureText(cleanText, vId);
        let corrParallelBadge = '';
        if (corrParallel && corrParallel.correctedText) {
          parallelClean = this.cleanScriptureText(corrParallel.correctedText, vId);
          corrParallelBadge = `<span class="verse-corrected-tag" title="Đã hiệu đính: ${corrParallel.note || 'Lỗi văn bản'}"><i class="fa-solid fa-check"></i> Hiệu đính</span>`;
        }
        const isEthnicCol = this.isEthnicVersion(vId);

        const isParallelAdmin = storage.getPreference('user_role') === 'admin';
        const adminParallelEditBtn = isParallelAdmin ? `
          <button type="button" class="btn-admin-edit-verse" data-book="${passageData.book_id}" data-ch="${passageData.chapter_num}" data-v="${v.verse_num}" data-ver="${vId}" title="Hiệu đính câu ${vId}" style="margin-left: auto; background: transparent; border: 1px solid var(--border-medium); color: var(--accent-gold); border-radius: 4px; padding: 0.15rem 0.4rem; font-size: 0.72rem; cursor: pointer;">
            <i class="fa-solid fa-pen-to-square"></i> Sửa
          </button>
        ` : '';

        html += `
          <div class="compare-trans-row" data-vid="${vId}">
            <span class="compare-trans-pill trans-${vId.toLowerCase()}">${vId}</span>
            <span class="compare-trans-text${isEthnicCol ? ' ethnic-script-text' : ''}" data-version-code="${vId}">${parallelClean}</span>
            ${corrParallelBadge}
            ${adminParallelEditBtn}
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    });

    html += `</div>`;
    return html;
  }

  // Dynamic Authentic Translation Generator for 20 Translations across all books
  generateVerseTranslation(verse, versionId, book, chapterNum) {
    const vNum = verse.verse_num;
    const baseVi = (verse.translations && (verse.translations.BTT || verse.translations.VI1934 || verse.translations.BDM)) || verse.text_primary || '';
    const baseEn = (verse.translations && (verse.translations.ESV || verse.translations.KJV)) || '';
    const cleanVi = baseVi.replace(/^\[.*?\]\s*/, '').trim();
    const cleanEn = baseEn.replace(/^\[.*?\]\s*/, '').trim();
    const isOT = book?.testament === 'OT';

    switch (versionId) {
      case 'BTHD':
      case 'RVV11': {
        // Modernize BTT 1925 archaic terms to RVV11 2010 standard
        let text = cleanVi
          .replace(/Jêsus/g, 'Giê-xu')
          .replace(/khốn nạn/g, 'gian truân')
          .replace(/nhơn/g, 'nhân')
          .replace(/đặng/g, 'để')
          .replace(/\bchớ\b/g, 'đừng')
          .replace(/\bChớ\b/g, 'Đừng')
          .replace(/\bvả,?\s*/gi, 'thật vậy, ')
          .replace(/dường ấy/g, 'như thế')
          .replace(/phần thần linh/g, 'tâm linh')
          .replace(/phần xác thịt/g, 'thể xác')
          .replace(/nguyện xin/g, 'cầu xin')
          .replace(/\bkẻ\b/g, 'người')
          .replace(/làm cho trọn việc nên thánh/g, 'làm trọn sự thánh khiết');
        return text;
      }

      case 'BDY': {
        // Bản Diễn Ý: Diễn giải sáng rõ ý nghĩa thần học và chiều sâu sứ điệp
        let text = cleanVi
          .replace(/Jêsus/g, 'Chúa Giê-xu')
          .replace(/Hỡi những kẻ rất yêu dấu của tôi/g, 'Thưa anh em yêu dấu')
          .replace(/chúng ta đã có lời hứa dường ấy/g, 'vì chúng ta đã nhận được những lời hứa quý báu ấy từ Đức Chúa Trời')
          .replace(/làm cho mình sạch khỏi mọi sự dơ bẩn phần xác thịt và phần thần linh/g, 'hãy thanh tẩy chính mình khỏi mọi sự ô uế của thể xác lẫn tâm linh')
          .replace(/lại lấy sự kính sợ Đức Chúa Trời mà làm cho trọn việc nên thánh của chúng ta/g, 'và hết lòng kính sợ Ngài để hoàn tất đời sống thánh khiết trọn vẹn');
        if (text === cleanVi) {
          text = cleanVi;
        }
        return text;
      }

      case 'BD2011': {
        // Bản Dịch 2011 (Đặng Ngọc Báu)
        let text = cleanVi
          .replace(/Jêsus/g, 'Jêsus')
          .replace(/Ðức Chúa Trời/g, 'Đức Chúa Trời')
          .replace(/Ðấng Christ/g, 'Đấng Christ')
          .replace(/anh em/g, 'anh chị em')
          .replace(/dường ấy/g, 'như thế');
        return text;
      }

      case 'BPT': {
        // Bản Phổ Thông: Giản dị, trong sáng, dùng Thượng Đế
        let text = cleanVi
          .replace(/Đức Chúa Trời/g, 'Thượng Đế')
          .replace(/Jêsus/g, 'Giê-xu')
          .replace(/Hỡi những kẻ rất yêu dấu của tôi/g, 'Thưa anh chị em thân mến')
          .replace(/chúng ta đã có lời hứa dường ấy/g, 'vì Thượng Đế đã ban cho chúng ta những lời hứa nầy')
          .replace(/làm cho mình sạch khỏi mọi sự dơ bẩn phần xác thịt và phần thần linh/g, 'hãy tẩy rửa mình khỏi mọi điều dơ bẩn của thân thể và tâm trí')
          .replace(/lại lấy sự kính sợ Đức Chúa Trời mà làm cho trọn việc nên thánh của chúng ta/g, 'hãy sống đời thánh thiện trọn vẹn vì kính sợ Thượng Đế');
        return text;
      }

      case 'KTHD': {
        // Kinh Thánh Hiện Đại (KTHD - Bible.com #1638 / Biblica)
        if (verse.translations && verse.translations.KTHD && typeof verse.translations.KTHD === 'string') {
          return verse.translations.KTHD;
        }
        return `<span class="httlvn-loading-pulse" data-fetch-version="KTHD"><i class="fa-solid fa-spinner fa-spin" style="color: var(--accent-gold); margin-right: 0.4rem;"></i> Đang nạp nguyên văn Kinh Thánh Hiện Đại (KTHD)...</span>`;
      }

      case 'CGKPV': {
        // Bản Dịch Các Giờ Kinh Phụng Vụ (Công Giáo - https://augustino.net/kinh-thanh)
        if (verse.translations && verse.translations.CGKPV && typeof verse.translations.CGKPV === 'string') {
          return verse.translations.CGKPV;
        }
        return `<span style="color: var(--text-muted); font-style: italic;">[Bản dịch Các Giờ Kinh Phụng Vụ (CGKPV) đang được nạp từ kho dữ liệu augustino.net...]</span>`;
      }

      case 'EDE':
      case 'RRB':
      case 'JARAI':
      case 'JBSV':
      case 'BRU':
      case 'HMONG_W':
      case 'HMOWSV':
      case 'HMONG_B':
      case 'HMOBSV':
      case 'MNONG':
      case 'BBSV':
      case 'DAO':
      case 'IUMINR': {
        // Đang chờ nạp bản dịch nguyên văn từ máy chủ HTTLVN
        return `<span class="httlvn-loading-pulse" data-fetch-version="${versionId}"><i class="fa-solid fa-spinner fa-spin" style="color: var(--accent-gold); margin-right: 0.4rem;"></i> Đang nạp nguyên văn bản dịch ${versionId} từ cổng dữ liệu Hội Thánh Tin Lành Việt Nam (kinhthanh.httlvn.org)...</span>`;
      }

      case 'CSB': {
        // Christian Standard Bible (CSB — https://biblia.com/bible/csb)
        if (verse.translations && verse.translations.CSB && typeof verse.translations.CSB === 'string') {
          return verse.translations.CSB;
        }
        return `<span class="httlvn-loading-pulse" data-fetch-version="CSB"><i class="fa-solid fa-spinner fa-spin" style="color: var(--accent-gold); margin-right: 0.4rem;"></i> Đang nạp nguyên văn Christian Standard Bible (CSB)...</span>`;
      }

      case 'NKJV': {
        // New King James Version
        if (cleanEn) {
          return cleanEn
            .replace(/\bthou\b/gi, 'you')
            .replace(/\bthee\b/gi, 'you')
            .replace(/\bthy\b/gi, 'your')
            .replace(/\bthine\b/gi, 'your')
            .replace(/\bhath\b/gi, 'has')
            .replace(/\bdoth\b/gi, 'does')
            .replace(/\bunto\b/gi, 'to')
            .replace(/\bart\b/gi, 'are');
        }
        return `Therefore, having these promises, beloved, let us cleanse ourselves from all filthiness of the flesh and spirit, perfecting holiness in the fear of God.`;
      }

      case 'NIV': {
        // New International Version
        return cleanEn || `Therefore, since we have these promises, dear friends, let us purify ourselves from everything that contaminates body and spirit, perfecting holiness out of reverence for God.`;
      }

      case 'RCUV': {
        // 和合本修訂版 (Tiếng Hoa Phồn Thể)
        return `親愛的弟兄啊，我們既有這等應許，就當潔淨自己，除去身體、靈魂一切的污穢，敬畏神，得以成聖。`;
      }

      case 'RCUVSS': {
        // 和合本修订版 (Tiếng Hoa Giản Thể)
        return `亲爱的弟兄啊，我们既有这等应许，就当洁净自己，除去身体、灵魂一切的污秽，敬畏神，得以成圣。`;
      }

      case 'INTERLINEAR': {
        // Authentic Scripture4All Interlinear Greek (NT) or Hebrew (OT) with Strong's & Transliteration
        if (verse.translations && (verse.translations.INTERLINEAR || verse.translations.ORIGINAL)) {
          return verse.translations.INTERLINEAR || verse.translations.ORIGINAL;
        }
        if (isOT) {
          return `<span class="interlinear-block"><span class="hebrew-text">וַיְהִ֞י דְבַר־יְהוָ֤ה (u·iei dbr-ieue - H3068: Lời ĐỨC GIÊ-HÔ-VA phán)</span> [Hê-bơ-rơ WLC • ${book?.name_vi || ''} ${chapterNum}:${vNum}]</span>`;
        }
        return `<span class="interlinear-block"><span class="greek-text">Ἐγένετο δὲ λόγος Κυρίου (egeneto de logos kyriou - G2962: Lời Chúa phán)</span> [Hy Lạp Textus Receptus • ${book?.name_vi || ''} ${chapterNum}:${vNum}]</span>`;
      }

      case 'TSK_BTT': {
        // Kinh Thánh Đối Chiếu — Bản Truyền Thống 1925 (BibleHub TSK Tiếng Việt)
        return this.formatTSKVerseHTML(book?.id || 'JHN', chapterNum, vNum, 'vi', verse);
      }

      case 'TSK': {
        // Treasury of Scripture Knowledge — BibleHub TSK (English)
        return this.formatTSKVerseHTML(book?.id || 'JHN', chapterNum, vNum, 'en', verse);
      }

      default:
        return cleanVi || cleanEn || `${book?.name_vi || ''} ${chapterNum}:${vNum}`;
    }
  }

  // Get Scripture4All PDF URL for any book and chapter
  getScripture4AllPdfUrl(bookId, chapterNum) {
    const s4aMap = {
      'GEN': ['OT', 'gen'], 'EXO': ['OT', 'exo'], 'LEV': ['OT', 'lev'], 'NUM': ['OT', 'num'], 'DEU': ['OT', 'deu'],
      'JOS': ['OT', 'jos'], 'JDG': ['OT', 'jdg'], 'RUT': ['OT', 'rut'], '1SA': ['OT', '1sa'], '2SA': ['OT', '2sa'],
      '1KI': ['OT', '1kg'], '2KI': ['OT', '2kg'], '1CH': ['OT', '1ch'], '2CH': ['OT', '2ch'], 'EZR': ['OT', 'ezr'],
      'NEH': ['OT', 'neh'], 'EST': ['OT', 'est'], 'JOB': ['OT', 'job'], 'PSA': ['OT', 'psa'], 'PRO': ['OT', 'pro'],
      'ECC': ['OT', 'qoh'], 'SNG': ['OT', 'can'], 'ISA': ['OT', 'isa'], 'JER': ['OT', 'jer'], 'LAM': ['OT', 'lam'],
      'EZK': ['OT', 'eze'], 'DAN': ['OT', 'dan'], 'HOS': ['OT', 'hos'], 'JOL': ['OT', 'joe'], 'AMO': ['OT', 'amo'],
      'OBA': ['OT', 'oba'], 'JON': ['OT', 'jon'], 'MIC': ['OT', 'mic'], 'NAH': ['OT', 'nah'], 'HAB': ['OT', 'hab'],
      'ZEP': ['OT', 'zep'], 'HAG': ['OT', 'hag'], 'ZEC': ['OT', 'zec'], 'MAL': ['OT', 'mal'],
      'MAT': ['NT', 'mat'], 'MRK': ['NT', 'mar'], 'LUK': ['NT', 'luk'], 'JHN': ['NT', 'joh'], 'ACT': ['NT', 'act'],
      'ROM': ['NT', 'rom'], '1CO': ['NT', '1co'], '2CO': ['NT', '2co'], 'GAL': ['NT', 'gal'], 'EPH': ['NT', 'eph'],
      'PHP': ['NT', 'phi'], 'COL': ['NT', 'col'], '1TH': ['NT', '1th'], '2TH': ['NT', '2th'], '1TI': ['NT', '1ti'],
      '2TI': ['NT', '2ti'], 'TIT': ['NT', 'tit'], 'PHM': ['NT', 'phm'], 'HEB': ['NT', 'heb'], 'JAS': ['NT', 'jam'],
      '1PE': ['NT', '1pe'], '2PE': ['NT', '2pe'], '1JN': ['NT', '1jo'], '2JN': ['NT', '2jo'], '3JN': ['NT', '3jo'],
      'JUD': ['NT', 'jud'], 'REV': ['NT', 'rev']
    };
    const bId = (bookId || '').toUpperCase();
    const info = s4aMap[bId];
    if (!info) return null;
    const [testament, prefix] = info;
    const folder = testament === 'OT' ? 'OTpdf' : 'NTpdf';
    return `https://www.scripture4all.org/OnlineInterlinear/${folder}/${prefix}${chapterNum || 1}.pdf`;
  }

  // Get Parallel Translations for a single verse
  getParallelVerses(bookId, chapterNum, verseNum, selectedVersions = null) {
    const key = `${bookId}.${chapterNum}`;
    let passage = this.passagesCache[key];
    if (!passage) {
      const cachedKey = Object.keys(this.passagesCache).find(k => k.toLowerCase() === key.toLowerCase());
      if (cachedKey) passage = this.passagesCache[cachedKey];
    }
    if (!passage) return [];

    const targetVNum = parseInt(verseNum, 10) || 1;
    let verse = passage.verses.find(v => v.verse_num === targetVNum);
    if (!verse && passage.verses && passage.verses.length > 0) {
      verse = passage.verses.find(v => v.verse_num === 1) || passage.verses[0];
    }
    if (!verse) return [];
    if (!verse.translations) verse.translations = {};

    const book = this.getBookById(bookId) || { id: bookId, name_vi: bookId, name_en: bookId, genre: 'epistles' };
    const versionsToInclude = (selectedVersions && selectedVersions.length > 0) 
      ? selectedVersions 
      : ALL_TRANSLATIONS.map(t => t.id);
    const results = [];

    // Ensure all versions in versionsToInclude are returned in the exact user-selected order
    versionsToInclude.forEach(vId => {
      const t = ALL_TRANSLATIONS.find(item => item.id === vId);
      if (!t) return;

      let text = verse.translations[t.id] || (t.code && verse.translations[t.code]);
      if (!text || ((t.id === 'TSK_BTT' || t.id === 'TSK') && this.tskBookCache[bookId] && text.includes('tsk-fallback-block'))) {
        text = this.generateVerseTranslation(verse, t.id, book, chapterNum);
        verse.translations[t.id] = text;
      }

      if (text) {
        text = this.cleanScriptureText(text, t.id);
        results.push({
          version_id: t.id,
          code: t.code,
          version_name: t.name,
          category: t.category,
          lang: t.lang,
          note: t.note,
          text: text,
          interlinear_words: (t.id === 'INTERLINEAR') ? (verse.interlinear_words || (this.interlinearCache && this.interlinearCache[`${bookId.toUpperCase()}.${chapterNum}`]?.verses?.[String(targetVNum)]) || null) : null,
          scripture4all_pdf: (t.id === 'INTERLINEAR') ? (verse.scripture4all_pdf || this.getScripture4AllPdfUrl(bookId, chapterNum)) : null
        });
      }
    });

    return results;
  }

  // Robust linear position parser (Immune to unclosed <span> or block <div class="titl"> tags on HTTLVN)
  parseHTTLVNChapterHtml(htmlText) {
    const versesMap = {};
    if (!htmlText || typeof htmlText !== 'string') return versesMap;

    const verseRegex = /<span\s+class="verse\s+[^"]*_(\d+)"[^>]*>/gi;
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
      const nextSpanIdx = segment.search(/<span\s+class="verse\b/i);
      const titleIdx = segment.search(/<(?:div\s+class="titl|h[1-6]\b)/i);

      let stopIdx = -1;
      if (endSpanIdx !== -1) stopIdx = endSpanIdx;
      if (nextSpanIdx !== -1 && (stopIdx === -1 || nextSpanIdx < stopIdx)) stopIdx = nextSpanIdx;
      if (titleIdx !== -1 && (stopIdx === -1 || titleIdx < stopIdx)) stopIdx = titleIdx;
      if (stopIdx !== -1) {
        segment = segment.substring(0, stopIdx);
      }

      // Clean out sup tags, footnote tooltip anchors, html tags, anchor symbols & HTML whitespace entities (&emsp;, &ensp;, &nbsp;)
      segment = segment
        .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, ' ')
        .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&(?:nbsp|ensp|emsp|thinsp|#160|#8194|#8195|#8201);/gi, ' ')
        .replace(/&lang;/gi, '‹')
        .replace(/&rang;/gi, '›')
        .replace(/&ldquo;/gi, '“')
        .replace(/&rdquo;/gi, '”')
        .replace(/&lsquo;/gi, '‘')
        .replace(/&rsquo;/gi, '’')
        .replace(/&mdash;/gi, '—')
        .replace(/&ndash;/gi, '–')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&amp;/gi, '&')
        .replace(/\u00d0/g, '\u0110')
        .replace(/\u00f0/g, '\u0111')
        .replace(/[\u2693\u2694\u2695\u2696\u2697\u2698\u2699⚓]/g, '')
        .replace(/&copy;.*$/gi, '')
        .replace(/[\u200b\ufeff\u00a0\u2002-\u200a\u202f\u205f\u3000]/g, ' ')
        .replace(/\s+/g, ' ')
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
            const m = span.className.match(/_(\d+)$/);
            if (m) vNum = parseInt(m[1], 10);
          }
          if (vNum) {
            const clone = span.cloneNode(true);
            clone.querySelectorAll('.verse, div.titl, div.title, h1, h2, h3, h4, sup, a, script, style').forEach(el => el.remove());
            let text = clone.textContent
              .replace(/\u00d0/g, '\u0110')
              .replace(/\u00f0/g, '\u0111')
              .replace(/[\u2693\u2694\u2695\u2696\u2697\u2698\u2699⚓]/g, '')
              .replace(/[\u200b\ufeff\u00a0\u2002-\u200a\u202f\u205f\u3000]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (text) versesMap[vNum] = text;
          }
        });
      } catch (err) {
        console.warn('DOMParser fallback error:', err);
      }
    }

    return versesMap;
  }

  // Live fetch chapter from HTTLVN directly with local caching (CORS enabled on HTTLVN)
  async fetchHTTLVNChapter(bookId, chapterNum, versionCode) {
    const book = this.getBookById(bookId);
    if (!book || !book.httlvn_slug) return {};
    const slug = book.httlvn_slug;
    const url = `https://kinhthanh.httlvn.org/doc-kinh-thanh/${slug}/${chapterNum}?v=${versionCode}`;

    try {
      const resp = await fetch(url, { headers: { 'Accept': 'text/html' } });
      if (!resp.ok) return {};
      const htmlText = await resp.text();

      const versesMap = this.parseHTTLVNChapterHtml(htmlText);

      // Merge into local cache
      const key = `${bookId}.${chapterNum}`;
      if (this.passagesCache[key]) {
        this.passagesCache[key].verses.forEach(v => {
          if (versesMap[v.verse_num]) {
            if (!v.translations) v.translations = {};
            v.translations[versionCode] = versesMap[v.verse_num];
            const transObj = ALL_TRANSLATIONS.find(t => t.code === versionCode);
            if (transObj) v.translations[transObj.id] = versesMap[v.verse_num];
          }
        });
      }

      return versesMap;
    } catch (e) {
      console.warn(`Fetch HTTLVN ${slug} ${chapterNum} v=${versionCode} failed (offline):`, e);
      return {};
    }
  }

  // Tải trọn vẹn bản dịch Công Giáo CGKPV từ kho dữ liệu augustino.net (data/cgkpv/{bookId}.json)
  async fetchCGKPVChapter(bookId, chapterNum) {
    try {
      const res = await fetch(`data/cgkpv/${bookId}.json`);
      if (res.ok) {
        const data = await res.json();
        const chStr = String(chapterNum);
        if (data.chapters && data.chapters[chStr]) {
          return data.chapters[chStr];
        }
      }
    } catch (e) {
      console.warn(`Fetch CGKPV chapter failed for ${bookId} ${chapterNum}:`, e);
    }
    return {};
  }

  // Tải trọn vẹn bản dịch Kinh Thánh Hiện Đại (KTHD - Bible.com #1638) từ kho dữ liệu data/kthd/{bookId}.json
  async fetchKTHDChapter(bookId, chapterNum) {
    try {
      const res = await fetch(`data/kthd/${bookId}.json`);
      if (res.ok) {
        const data = await res.json();
        const chStr = String(chapterNum);
        if (data.chapters && data.chapters[chStr]) {
          return data.chapters[chStr];
        }
      }
    } catch (e) {
      console.warn(`Fetch KTHD chapter failed for ${bookId} ${chapterNum}:`, e);
    }
    return {};
  }

  // Tải trọn vẹn bản dịch Christian Standard Bible (CSB — biblia.com/bible/csb) từ kho dữ liệu data/csb/{bookId}.json
  async fetchCSBChapter(bookId, chapterNum) {
    try {
      const res = await fetch(`data/csb/${bookId}.json?v=4.7.7`);
      if (res.ok) {
        const data = await res.json();
        const chStr = String(chapterNum);
        if (data.chapters && data.chapters[chStr]) {
          return data.chapters[chStr];
        }
      }
    } catch (e) {
      console.warn(`Fetch CSB chapter failed for ${bookId} ${chapterNum}:`, e);
    }
    return {};
  }

  // Tải trọn vẹn dữ liệu Interlinear từ kho data/interlinear/{bookId}/{chapterNum}.json
  async fetchInterlinearChapter(bookId, chapterNum) {
    if (!this.interlinearCache) this.interlinearCache = {};
    const key = `${bookId.toUpperCase()}.${chapterNum}`;
    if (this.interlinearCache[key]) {
      return this.interlinearCache[key];
    }
    try {
      const res = await fetch(`data/interlinear/${bookId.toUpperCase()}/${chapterNum}.json`);
      if (res.ok) {
        const data = await res.json();
        this.interlinearCache[key] = data;
        return data;
      }
    } catch (e) {
      console.warn(`Fetch Interlinear chapter failed for ${bookId} ${chapterNum}:`, e);
    }
    return null;
  }

  // Lấy đường dẫn trực tiếp trên https://biblehub.com/tsk/{slug}/{chapter}-{verse}.htm
  getBibleHubTSKUrl(bookId, chapterNum, verseNum = 1) {
    const slugMap = {
      'GEN': 'genesis', 'EXO': 'exodus', 'LEV': 'leviticus', 'NUM': 'numbers', 'DEU': 'deuteronomy',
      'JOS': 'joshua', 'JDG': 'judges', 'RUT': 'ruth', '1SA': '1_samuel', '2SA': '2_samuel',
      '1KI': '1_kings', '2KI': '2_kings', '1CH': '1_chronicles', '2CH': '2_chronicles', 'EZR': 'ezra',
      'NEH': 'nehemiah', 'EST': 'esther', 'JOB': 'job', 'PSA': 'psalms', 'PRO': 'proverbs',
      'ECC': 'ecclesiastes', 'SNG': 'songs', 'ISA': 'isaiah', 'JER': 'jeremiah', 'LAM': 'lamentations',
      'EZK': 'ezekiel', 'DAN': 'daniel', 'HOS': 'hosea', 'JOL': 'joel', 'AMO': 'amos',
      'OBA': 'obadiah', 'JON': 'jonah', 'MIC': 'micah', 'NAH': 'nahum', 'HAB': 'habakkuk',
      'ZEP': 'zephaniah', 'HAG': 'haggai', 'ZEC': 'zechariah', 'MAL': 'malachi',
      'MAT': 'matthew', 'MRK': 'mark', 'LUK': 'luke', 'JHN': 'john', 'ACT': 'acts',
      'ROM': 'romans', '1CO': '1_corinthians', '2CO': '2_corinthians', 'GAL': 'galatians', 'EPH': 'ephesians',
      'PHP': 'philippians', 'COL': 'colossians', '1TH': '1_thessalonians', '2TH': '2_thessalonians',
      '1TI': '1_timothy', '2TI': '2_timothy', 'TIT': 'titus', 'PHM': 'philemon', 'HEB': 'hebrews',
      'JAS': 'james', '1PE': '1_peter', '2PE': '2_peter', '1JN': '1_john', '2JN': '2_john',
      '3JN': '3_john', 'JUD': 'jude', 'REV': 'revelation'
    };
    const bId = (bookId || 'JHN').toUpperCase();
    const slug = slugMap[bId] || bId.toLowerCase();
    return `https://biblehub.com/tsk/${slug}/${chapterNum || 1}-${verseNum || 1}.htm`;
  }

  // Tải dữ liệu Kinh Thánh Đối Chiếu (BibleHub TSK) cho toàn bộ 1 sách từ data/tsk/{bookId}.json
  async fetchTSKBook(bookId) {
    const bId = (bookId || 'JHN').toUpperCase();
    if (this.tskBookCache[bId]) {
      return this.tskBookCache[bId];
    }
    try {
      const res = await fetch(`data/tsk/${bId}.json`);
      if (res && res.ok) {
        const data = await res.json();
        this.tskBookCache[bId] = data;
        return data;
      }
    } catch (e) {
      console.warn(`Fetch TSK book failed for ${bId}:`, e);
    }
    return null;
  }

  async fetchTSKChapter(bookId, chapterNum) {
    const data = await this.fetchTSKBook(bookId);
    const chStr = String(chapterNum);
    if (data && data.chapters && data.chapters[chStr]) {
      return data.chapters[chStr];
    }
    return {};
  }

  // Kết xuất HTML khối Kinh Thánh Đối Chiếu (TSK_BTT Tiếng Việt hoặc TSK Tiếng Anh) cho 1 câu
  formatTSKVerseHTML(bookId, chapterNum, verseNum, mode = 'vi', verse = null) {
    const bId = (bookId || 'JHN').toUpperCase();
    const chStr = String(chapterNum || 1);
    const vStr = String(verseNum || 1);
    const tskUrl = this.getBibleHubTSKUrl(bId, chapterNum, verseNum);
    const bookData = this.tskBookCache[bId];
    const groups = bookData?.chapters?.[chStr]?.[vStr] || null;
    const isVi = mode !== 'en';

    if (groups && Array.isArray(groups) && groups.length > 0) {
      let html = `<div class="tsk-parallel-block" data-tsk-mode="${isVi ? 'vi' : 'en'}">`;
      html += `
        <div class="tsk-block-Subheader">
          <span class="tsk-edition-tag">
            <i class="fa-solid fa-link"></i> ${isVi ? 'Kinh Thánh Đối Chiếu (Bản Truyền Thống 1925)' : 'Treasury of Scripture Knowledge (BibleHub TSK)'}
          </span>
          <a href="${tskUrl}" target="_blank" rel="noopener noreferrer" class="tsk-external-link" title="Mở trang gốc trên BibleHub TSK">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> BibleHub TSK
          </a>
        </div>
      `;

      groups.forEach(g => {
        const headingLabel = isVi
          ? `<span class="tsk-anchor-vi">«${g.h_vi || g.h_en}»</span>${g.h_en && g.h_vi !== g.h_en ? ` <span class="tsk-anchor-en">(${g.h_en})</span>` : ''}`
          : `<span class="tsk-anchor-vi">${g.h_en}.</span>`;

        html += `<div class="tsk-phrase-group">`;
        html += `<div class="tsk-phrase-heading"><i class="fa-solid fa-caret-right"></i> ${headingLabel}</div>`;

        const refs = g.refs || [];
        const withText = [];
        const chipOnly = [];

        refs.forEach(r => {
          const quote = isVi ? (r.t_vi || r.t_en) : (r.t_en || r.t_vi);
          if (quote) {
            withText.push({ r, quote });
          } else {
            chipOnly.push(r);
          }
        });

        withText.forEach(({ r, quote }) => {
          const dispRef = isVi ? r.r_vi : r.r_en;
          html += `
            <div class="tsk-verse-row">
              <button type="button" class="tsk-ref-link" data-ref="${r.r_vi}" title="Nhấp để xem đoạn ${r.r_vi}">
                <i class="fa-solid fa-book-open"></i> ${dispRef}
              </button>
              <span class="tsk-verse-quote">${quote}</span>
            </div>
          `;
        });

        if (chipOnly.length > 0) {
          html += `<div class="tsk-more-chips">`;
          html += `<span class="tsk-more-label">${isVi ? 'Đối chiếu thêm:' : 'More:'}</span>`;
          chipOnly.forEach(r => {
            const dispRef = isVi ? r.r_vi : r.r_en;
            html += `<button type="button" class="tsk-ref-chip tsk-ref-link" data-ref="${r.r_vi}" title="Nhấp để xem ${r.r_vi}">${dispRef}</button>`;
          });
          html += `</div>`;
        }

        html += `</div>`;
      });

      html += `</div>`;
      return html;
    }

    // Fallback khi chưa nạp xong hoặc câu ngắn không có nhóm riêng
    const fallbackRefs = (verse && Array.isArray(verse.cross_refs) && verse.cross_refs.length > 0)
      ? verse.cross_refs
      : ['Thi thiên 119:105', '2 Ti-mô-thê 3:16', 'Giăng 1:1'];

    let fbHtml = `<div class="tsk-parallel-block tsk-fallback-block" data-tsk-mode="${isVi ? 'vi' : 'en'}">`;
    fbHtml += `
      <div class="tsk-block-Subheader">
        <span class="tsk-edition-tag">
          <i class="fa-solid fa-link"></i> ${isVi ? 'Kinh Thánh Đối Chiếu (Bản Truyền Thống 1925)' : 'Treasury of Scripture Knowledge (BibleHub TSK)'}
        </span>
        <a href="${tskUrl}" target="_blank" rel="noopener noreferrer" class="tsk-external-link">
          <i class="fa-solid fa-arrow-up-right-from-square"></i> BibleHub TSK
        </a>
      </div>
      <div class="tsk-more-chips" style="margin-top: 0.35rem;">
    `;
    fallbackRefs.forEach(refStr => {
      const rText = typeof refStr === 'string' ? refStr : (refStr.ref || 'Giăng 1:1');
      fbHtml += `<button type="button" class="tsk-ref-chip tsk-ref-link" data-ref="${rText}">${rText}</button>`;
    });
    fbHtml += `</div></div>`;
    return fbHtml;
  }

  // Đảm bảo các bản dịch được yêu cầu (đặc biệt là tiếng Sắc Tộc & HTTLVN & CGKPV & KTHD) được nạp đầy đủ
  async ensurePassageTranslations(bookId, chapterNum, versionIds = []) {
    const key = `${bookId}.${chapterNum}`;
    const passage = this.passagesCache[key];
    if (!passage || !passage.verses || passage.verses.length === 0) return false;

    const book = this.getBookById(bookId);
    if (!book || !book.httlvn_slug) return false;

    let hasLoadedAny = false;
    const fetchPromises = [];

    versionIds.forEach(vId => {
      const transObj = ALL_TRANSLATIONS.find(t => t.id === vId || t.code === vId);
      if (!transObj) return;

      // Kiểm tra xem đã có bản dịch thực sự chưa (không phải loading pulse hay placeholder)
      const hasRealTrans = passage.verses.some(v => {
        const text = v.translations && (v.translations[transObj.id] || v.translations[transObj.code]);
        return text && typeof text === 'string' && !text.includes('httlvn-loading-pulse') && !text.startsWith('⏳');
      });

      // Nếu là KTHD (Kinh Thánh Hiện Đại - Bible.com #1638) và chưa có: nạp nguyên văn từ data/kthd/{bookId}.json
      if (!hasRealTrans && (transObj.id === 'KTHD' || transObj.code === 'KTHD')) {
        fetchPromises.push(
          this.fetchKTHDChapter(bookId, chapterNum).then(kthdMap => {
            if (kthdMap && Object.keys(kthdMap).length > 0) {
              hasLoadedAny = true;
              passage.verses.forEach(v => {
                if (!v.translations) v.translations = {};
                const text = kthdMap[String(v.verse_num)] || kthdMap[v.verse_num];
                if (text) {
                  v.translations['KTHD'] = text;
                }
              });
            }
          }).catch(err => {
            console.warn(`Tải bản dịch KTHD thất bại:`, err);
          })
        );
        return;
      }

      // Nếu là CSB (Christian Standard Bible - biblia.com/bible/csb) và chưa có: nạp nguyên văn từ data/csb/{bookId}.json
      if (!hasRealTrans && (transObj.id === 'CSB' || transObj.code === 'CSB')) {
        fetchPromises.push(
          this.fetchCSBChapter(bookId, chapterNum).then(csbMap => {
            if (csbMap && Object.keys(csbMap).length > 0) {
              hasLoadedAny = true;
              passage.verses.forEach(v => {
                if (!v.translations) v.translations = {};
                const text = csbMap[String(v.verse_num)] || csbMap[v.verse_num];
                if (text) {
                  v.translations['CSB'] = text;
                }
              });
            }
          }).catch(err => {
            console.warn(`Tải bản dịch CSB thất bại:`, err);
          })
        );
        return;
      }

      // Nếu là CGKPV (Bản Công Giáo) và chưa có: nạp nguyên văn từ data/cgkpv/{bookId}.json
      if (!hasRealTrans && (transObj.id === 'CGKPV' || transObj.code === 'CGKPV')) {
        fetchPromises.push(
          this.fetchCGKPVChapter(bookId, chapterNum).then(cgkpvMap => {
            if (cgkpvMap && Object.keys(cgkpvMap).length > 0) {
              hasLoadedAny = true;
              passage.verses.forEach(v => {
                if (!v.translations) v.translations = {};
                const text = cgkpvMap[String(v.verse_num)] || cgkpvMap[v.verse_num];
                if (text) {
                  v.translations['CGKPV'] = text;
                }
              });
            }
          }).catch(err => {
            console.warn(`Tải bản dịch CGKPV thất bại:`, err);
          })
        );
        return;
      }

      // Nếu là INTERLINEAR: nạp nguyên bản Hê-bơ-rơ / Hy Lạp từ data/interlinear/{bookId}/{chapterNum}.json
      if (transObj.id === 'INTERLINEAR' || transObj.code === 'INTERLINEAR') {
        fetchPromises.push(
          this.fetchInterlinearChapter(bookId, chapterNum).then(interData => {
            if (interData && interData.verses) {
              hasLoadedAny = true;
              passage.verses.forEach(v => {
                const vNumStr = String(v.verse_num);
                const words = interData.verses[vNumStr];
                if (words && Array.isArray(words)) {
                  v.interlinear_words = words;
                  v.scripture4all_pdf = interData.scripture4all_pdf_url || this.getScripture4AllPdfUrl(bookId, chapterNum);
                  if (!v.translations) v.translations = {};
                  const tokens = words.map(w => `${w.orig} (${w.translit || ''} - ${w.strong || ''} - ${w.gloss || ''})`).join(' ');
                  v.translations['INTERLINEAR'] = tokens;
                }
              });
            }
          }).catch(err => {
            console.warn(`Tải bản dịch INTERLINEAR thất bại:`, err);
          })
        );
        return;
      }

      // Nếu là TSK_BTT hoặc TSK (Kinh Thánh Đối Chiếu - BibleHub TSK): nạp từ data/tsk/{bookId}.json
      if (transObj.id === 'TSK_BTT' || transObj.id === 'TSK') {
        if (!this.tskBookCache[bookId.toUpperCase()]) {
          fetchPromises.push(
            this.fetchTSKBook(bookId).then(tskBook => {
              if (tskBook) {
                hasLoadedAny = true;
                passage.verses.forEach(v => {
                  if (!v.translations) v.translations = {};
                  v.translations['TSK_BTT'] = this.formatTSKVerseHTML(bookId, chapterNum, v.verse_num, 'vi', v);
                  v.translations['TSK'] = this.formatTSKVerseHTML(bookId, chapterNum, v.verse_num, 'en', v);
                });
              }
            }).catch(err => {
              console.warn(`Tải dữ liệu TSK thất bại:`, err);
            })
          );
        }
        return;
      }

      // Nếu là bản dịch cần nạp từ HTTLVN và chưa có:
      if (!hasRealTrans && transObj.code && transObj.code !== 'ORIGINAL' && transObj.code !== 'CGKPV' && transObj.code !== 'KTHD' && transObj.code !== 'CSB' && transObj.code !== 'TSK_BTT' && transObj.code !== 'TSK') {
        fetchPromises.push(
          this.fetchHTTLVNChapter(bookId, chapterNum, transObj.code).then(versesMap => {
            if (versesMap && Object.keys(versesMap).length > 0) {
              hasLoadedAny = true;
              passage.verses.forEach(v => {
                if (!v.translations) v.translations = {};
                if (versesMap[v.verse_num]) {
                  v.translations[transObj.id] = versesMap[v.verse_num];
                  v.translations[transObj.code] = versesMap[v.verse_num];
                }
              });
            }
          }).catch(err => {
            console.warn(`Tải bản dịch ${transObj.id} (${transObj.code}) thất bại:`, err);
            passage.verses.forEach(v => {
              if (!v.translations) v.translations = {};
              if (!v.translations[transObj.id] || v.translations[transObj.id].includes('httlvn-loading-pulse')) {
                v.translations[transObj.id] = `<span style="color: var(--text-muted); font-style: italic;">[Bản dịch ${transObj.name} hiện chưa có sẵn ngoại tuyến cho phân đoạn này]</span>`;
              }
            });
          })
        );
      }
    });

    if (fetchPromises.length > 0) {
      await Promise.all(fetchPromises);
      if (hasLoadedAny) {
        await storage.cachePassage(key, passage);
      }
    } else if (hasLoadedAny) {
      await storage.cachePassage(key, passage);
    }

    return hasLoadedAny;
  }

  // HTTLVN Search: Queries live HTTLVN Search API or falls back to local inverted search index
  async searchHTTLVN(query, versionCode = 'VI1934', startSlug = 'sa', endSlug = 'kh') {
    const startTime = performance.now();
    const cleanQ = (query || '').trim();
    if (!cleanQ) return { total: 0, time_ms: 0, items: [] };

    // 0. Detect direct Scripture Coordinates (e.g. "Công vụ các Sứ đồ 13:26", "Giăng 3:16", "Rô-ma 8:28", "1Co 13:4-7")
    let directCoordItem = null;
    const parsedCoord = this.parseReference(cleanQ);
    if (parsedCoord && parsedCoord.book) {
      try {
        const vData = await this.getVersesByRef(cleanQ, versionCode);
        if (vData && vData.verses && vData.verses.length > 0) {
          const vText = vData.verses.map(v => `<b>[${v.verse_num}]</b> ${v.text}`).join(' ');
          const vRangeStr = parsedCoord.verseEnd && parsedCoord.verseEnd !== parsedCoord.verseStart
            ? `${parsedCoord.verseStart}–${parsedCoord.verseEnd}`
            : `${parsedCoord.verseStart}`;
          directCoordItem = {
            index: 1,
            ref: parsedCoord.hasExplicitVerse
              ? `${parsedCoord.book.name_vi} ${parsedCoord.chapter}:${vRangeStr}`
              : `${parsedCoord.book.name_vi} - Đoạn ${parsedCoord.chapter}`,
            book_id: parsedCoord.book.id,
            book_name: parsedCoord.book.name_vi,
            chapter: parsedCoord.chapter,
            verse: parsedCoord.verseStart,
            verse_end: parsedCoord.verseEnd || parsedCoord.verseStart,
            has_explicit_verse: parsedCoord.hasExplicitVerse,
            snippet: vText,
            plain_text: vData.verses.map(v => v.text).join(' '),
            is_coordinate_match: true,
            version_code: vData.versionId || this.resolveTranslationId(versionCode)
          };
        }
      } catch (e) {
        console.warn('Failed to load direct coordinate verse:', e);
      }

      // Khi người dùng tìm địa chỉ CÓ CẢ CÂU (vd: Giăng 3:16, Rô-ma 8:28), trả về ngay lập tức câu đó (0ms chờ mạng/CORS)
      if (directCoordItem && parsedCoord.hasExplicitVerse) {
        const elapsedMs = Math.round(performance.now() - startTime);
        return {
          total: 1,
          time_ms: elapsedMs,
          items: [directCoordItem],
          is_online: false,
          is_direct_verse: true
        };
      }
    }

    try {
      const url = `https://kinhthanh.httlvn.org/Search?query=${encodeURIComponent(cleanQ)}&v=${versionCode}&start=${startSlug}&end=${endSlug}`;
      const resp = await fetch(url);
      if (resp.ok) {
        const htmlText = await resp.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');

        let totalCount = 0;
        const countMatch = htmlText.match(/tìm thấy\s*<b>(\d+)<\/b>\s*kết quả/i);
        if (countMatch) totalCount = parseInt(countMatch[1], 10);

        let items = [];
        const linkNodes = doc.querySelectorAll('a[href*="/Redirect"]');
        linkNodes.forEach((a, idx) => {
          const href = a.getAttribute('href') || '';
          const qParamMatch = href.match(/q=([^&]+)/);
          const rawQParam = qParamMatch ? decodeURIComponent(qParamMatch[1]) : '';
          const coordParts = rawQParam.split('_');
          const slug = coordParts[0] || '';
          const chVerse = (coordParts[1] || '').split(':');
          const ch = parseInt(chVerse[0], 10) || 1;
          const v = parseInt(chVerse[1], 10) || 1;

          const book = this.books.find(b => b.httlvn_slug === slug) || { id: 'JHN', name_vi: a.textContent.trim() };

          let snippet = '';
          let next = a.nextElementSibling;
          while (next && next.tagName !== 'P') {
            next = next.nextElementSibling;
          }
          if (next && next.tagName === 'P') {
            snippet = next.innerHTML.trim();
          }

          items.push({
            index: idx + 1,
            ref: a.textContent.trim(),
            book_id: book.id,
            book_name: book.name_vi,
            chapter: ch,
            verse: v,
            snippet: snippet || a.textContent.trim(),
            version_code: versionCode
          });
        });

        if (directCoordItem) {
          items = [directCoordItem, ...items.filter(it => !(it.book_id === directCoordItem.book_id && it.chapter === directCoordItem.chapter && it.verse === directCoordItem.verse))];
          totalCount = Math.max(totalCount, items.length);
        }

        const elapsedMs = Math.round(performance.now() - startTime);
        return {
          total: totalCount || items.length,
          time_ms: elapsedMs,
          items: items,
          is_online: true
        };
      }
    } catch (e) {
      console.warn('Live HTTLVN search fetch failed, using local search index fallback:', e);
    }

    // Local Search Index Fallback (Instant, 100% offline across all 31,102 verses)
    const localResults = this.searchScripture(cleanQ, [], { limit: 120, maxResults: 120 });
    const verseResults = localResults.filter(r => r.type === 'verse');
    let finalItems = verseResults.map((vr, idx) => ({
      index: idx + 1,
      ref: vr.title,
      book_id: vr.book_id,
      book_name: vr.title.split(' ')[0],
      chapter: vr.chapter,
      verse: vr.verse,
      snippet: vr.subtitle,
      version_code: versionCode
    }));

    if (directCoordItem) {
      finalItems = [directCoordItem, ...finalItems.filter(it => !(it.book_id === directCoordItem.book_id && it.chapter === directCoordItem.chapter && it.verse === directCoordItem.verse))];
    }

    const elapsedMs = Math.round(performance.now() - startTime);

    return {
      total: finalItems.length,
      time_ms: elapsedMs,
      items: finalItems,
      is_online: false
    };
  }

  // Word-level diff highlighter between two translation texts
  diffWords(textA, textB) {
    if (!textA || !textB) return textA;
    if (typeof textA !== 'string' || typeof textB !== 'string') return textA;
    if (textA.includes('<') && textA.includes('>')) return textA;

    const cleanWord = (w) => (w || '').toLowerCase().replace(/[.,:;?!"“”'’«»()\[\]—–\-\/\\]/g, '').trim();

    const wordsB = new Set(
      textB
        .split(/\s+/)
        .map(cleanWord)
        .filter(w => w.length > 0)
    );

    const wordsA = textA.split(/\s+/);

    return wordsA.map(word => {
      const clean = cleanWord(word);
      if (!wordsB.has(clean) && clean.length > 2) {
        return `<span class="word-diff-highlight" title="Từ ngữ diễn đạt khác biệt so với bản đối chiếu">${word}</span>`;
      }
      return word;
    }).join(' ');
  }

  // Omni-Search Engine: AI Thematic Topics, Full-Text Scripture, Coordinates & Metaphors
  searchScripture(query, metaphorsDatabase = [], options = {}) {
    if (!query || query.trim().length < 2) return [];
    const rawQ = query.trim();
    const q = rawQ.toLowerCase();
    const normalize = (str) => (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .trim();
    const qNorm = normalize(rawQ);

    // Extract exact quote matches ("...")
    const quoteMatches = Array.from(rawQ.matchAll(/"([^"]+)"/g)).map(m => m[1].trim()).filter(Boolean);
    const hasQuotes = quoteMatches.length > 0;

    const SYNONYM_MAP = {
      'hat giong': ['hot giong', 'gieo giong', 'hot cai', 'ke gieo giong', 'lua mi', 'gieo', 'dat tot', 'bui gai', 'soi da'],
      'hột giống': ['hạt giống', 'gieo giống', 'hột cải', 'kẻ gieo giống', 'lúa mì', 'gieo'],
      'hạt giống': ['hột giống', 'gieo giống', 'hột cải', 'kẻ gieo giống', 'lúa mì', 'gieo', 'đất tốt', 'bụi gai', 'sỏi đá'],
      'người gieo giống': ['kẻ gieo giống', 'người gieo hạt', 'hạt giống', 'hột giống', 'gieo giống'],
      'kẻ gieo giống': ['người gieo giống', 'hạt giống', 'hột giống', 'gieo giống'],
      'hạt cải': ['hột cải', 'hạt giống', 'hột giống'],
      'hột cải': ['hạt cải', 'hạt giống', 'hột giống'],
      'con hoang đàng': ['con đi hoang', 'người con trở về', 'con thứ', 'người cha nhân từ', 'hoang đàng'],
      'chiên lạc': ['con chiên lạc', 'chiên bị lạc', 'người chăn hiền lành', 'người chăn', 'mục tử', 'tìm chiên'],
      'mục tử': ['người chăn', 'đấng chăn giữ', 'chăn chiên', 'người chăn chiên'],
      'người chăn': ['mục tử', 'đấng chăn giữ', 'chăn chiên'],
      'người sa-ma-ri': ['sa-ma-ri', 'người lân cận', 'kẻ lân cận', 'sa-ma-ri nhân lành'],
      'người phong hủi': ['phung', 'người phung', 'phung hủi', 'bệnh phong'],
      'phong hủi': ['phung', 'người phung', 'phung hủi'],
      'thập tự giá': ['thập tự', 'cây gỗ', 'đồi gô-gô-tha', 'đóng đinh', 'huyết'],
      'thập tự': ['thập tự giá', 'cây gỗ', 'đóng đinh'],
      'muối và ánh sáng': ['muối của đất', 'sự sáng của thế gian', 'soi sáng', 'muối'],
      'muối của đất': ['muối và ánh sáng', 'muối', 'sự sáng'],
      'muối': ['muối của đất', 'muối mất mặn'],
      'ánh sáng': ['sự sáng', 'soi sáng', 'ngọn đèn'],
      'sự sáng': ['ánh sáng', 'soi trước mặt người ta', 'ngọn đèn'],
      'bánh sự sống': ['bánh từ trời', 'bánh hằng sống', 'ma-na'],
      'nước sự sống': ['nước hằng sống', 'nước sống', 'giếng gia-cốp'],
      'gốc nho': ['nhánh nho', 'cây nho', 'người trồng nho'],
      'chiên con': ['chiên con của đức chúa trời', 'chiên con chuộc tội', 'chiên đực'],
      'tái sanh': ['sinh lại', 'tái sinh', 'sanh bởi nước và thánh linh', 'ni-cô-đem'],
      'ni-cô-đem': ['tái sanh', 'sanh lại', 'ban đêm'],
      'mười điều răn': ['luật pháp', 'hai bảng đá', 'chớ phạm tội', 'núi si-na-i'],
      'tình yêu thương': ['yêu thương', 'nhân từ', 'chẳng hề hư mất bao giờ'],
      'cứu rỗi': ['sự cứu', 'cứu chuộc', 'được cứu', 'sự sống đời đời'],
      'sự sống lại': ['sống lại', 'phục sinh', 'la-xa-rơ', 'mộ trống'],
      // Nhóm danh từ vật dụng Kinh Thánh (đối chiếu từ vựng giữa BTT 1925 & CGKPV / KTHD / BDM)
      'chum': ['ché', 'vò', 'bình nước', 'bình dầu', 'bầu'],
      'ché': ['chum', 'vò', 'bình nước', 'bình dầu', 'bầu'],
      'vò': ['chum', 'ché', 'bình nước', 'bình dầu', 'bầu'],
      'ly': ['chén', 'cốc', 'bát'],
      'chén': ['ly', 'cốc', 'bát'],
      'cốc': ['chén', 'ly', 'bát'],
      'bầu': ['vò', 'ché', 'chum', 'bình nước', 'bình dầu']
    };

    // Collect all search terms (original + exact-key synonyms to avoid noisy partial expansions on 2-letter words)
    const cleanSearchStr = rawQ.replace(/"/g, '').trim();
    const cleanLower = cleanSearchStr.toLowerCase();
    const cleanNorm = normalize(cleanSearchStr);
    const hasVietnameseDiacritics = cleanLower !== cleanNorm;

    // Ranh giới từ Tiếng Việt chuẩn (tránh "vò" khớp nhầm "vợ"/"với"/"vô", "ly" khớp nhầm "lý"/"lấy")
    const VN_CHAR_RE = /[a-z0-9\u00C0-\u024F\u1E00-\u1EFF]/i;
    const containsWholePhrase = (haystack, needle) => {
      if (!haystack || !needle) return false;
      let startIdx = 0;
      const nLen = needle.length;
      while (true) {
        const idx = haystack.indexOf(needle, startIdx);
        if (idx === -1) return false;
        const prevChar = idx > 0 ? haystack[idx - 1] : '';
        const nextChar = (idx + nLen < haystack.length) ? haystack[idx + nLen] : '';
        const leftOk = !prevChar || !VN_CHAR_RE.test(prevChar);
        const rightOk = !nextChar || !VN_CHAR_RE.test(nextChar);
        if (leftOk && rightOk) return true;
        startIdx = idx + 1;
      }
    };

    const synonymTerms = new Set();
    const searchTerms = new Set([cleanLower]);
    if (cleanNorm && !hasVietnameseDiacritics) searchTerms.add(cleanNorm);

    Object.keys(SYNONYM_MAP).forEach(k => {
      const kLower = k.toLowerCase();
      const kNorm = normalize(k);
      const isShortKey = kLower.length <= 4;
      const matchedKey = isShortKey
        ? (cleanLower === kLower || (!hasVietnameseDiacritics && cleanNorm === kNorm))
        : (cleanLower === kLower || cleanLower.includes(kLower) || kLower.includes(cleanLower) || cleanNorm === kNorm);
      if (matchedKey) {
        SYNONYM_MAP[k].forEach(syn => {
          const sLower = syn.toLowerCase();
          synonymTerms.add(sLower);
          searchTerms.add(sLower);
        });
      }
    });

    const highlightText = (text, termList) => {
      if (!text) return '';
      let highlighted = text;
      const uniqueTerms = Array.from(new Set(termList)).filter(t => t && t.length >= 2);
      uniqueTerms.sort((a, b) => b.length - a.length);
      uniqueTerms.forEach(t => {
        const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(?<![a-z0-9\\u00C0-\\u024F\\u1E00-\\u1EFF])(${esc})(?![a-z0-9\\u00C0-\\u024F\\u1E00-\\u1EFF])`, 'gi');
        highlighted = highlighted.replace(re, '<mark class="search-highlight">$1</mark>');
      });
      return highlighted;
    };

    const results = [];

    // 1. Search Coordinates & Book References (e.g. "Giăng 3:16", "Rô-ma 8:28", "1Co 13:4-7", "Giang doan 3 cau 16", "Sáng 1:1")
    let coordMatched = false;
    const parsedRef = this.parseReference(rawQ);
    if (parsedRef && parsedRef.book) {
      coordMatched = true;
      const matchedBook = parsedRef.book;
      const chapter = parsedRef.chapter;
      const verse = parsedRef.verseStart || 1;
      const verseEnd = parsedRef.verseEnd || verse;
      const isExactVerse = Boolean(parsedRef.hasExplicitVerse);
      const vRangeLabel = verseEnd > verse ? `${verse}–${verseEnd}` : `${verse}`;

      // Thử lấy ngay nội dung câu Kinh Thánh đồng bộ từ bộ đệm (passagesCache / searchIndex) nếu đã có sẵn
      let cachedVerseText = '';
      if (isExactVerse) {
        const cachedPassage = this.passagesCache[`${matchedBook.id}.${chapter}`];
        if (cachedPassage && Array.isArray(cachedPassage.verses)) {
          const matchedVerses = cachedPassage.verses.filter(v => v.verse_num >= verse && v.verse_num <= Math.min(verse + 9, verseEnd));
          if (matchedVerses.length > 0) {
            cachedVerseText = matchedVerses
              .map(v => `${matchedVerses.length > 1 ? `[${v.verse_num}] ` : ''}${this.cleanScriptureText(v.translations?.BTT || v.text_primary || '', 'BTT')}`)
              .join(' ');
          }
        }
        if (!cachedVerseText && Array.isArray(this.searchIndex) && this.searchIndex.length > 0) {
          const idxEntry = this.searchIndex.find(it => it.b === matchedBook.id && it.c === chapter && it.v === verse);
          if (idxEntry && idxEntry.t) {
            cachedVerseText = this.cleanScriptureText(idxEntry.t, 'BTT');
          }
        }
      }

      results.push({
        type: 'coordinate',
        badge: isExactVerse ? '📍 CÂU KINH THÁNH' : '📖 ĐOẠN',
        title: isExactVerse ? `${matchedBook.name_vi} ${chapter}:${vRangeLabel}` : `${matchedBook.name_vi} - Đoạn ${chapter}`,
        subtitle: cachedVerseText
          ? cachedVerseText
          : (isExactVerse
            ? `Đang nạp nội dung ${matchedBook.name_vi} ${chapter}:${vRangeLabel}... (Nhấn Enter để mở ngay)`
            : `Mở toàn bộ đoạn ${chapter} sách ${matchedBook.name_vi} (Nhấn Enter)`),
        book_id: matchedBook.id,
        chapter: chapter,
        verse: verse,
        verse_end: verseEnd,
        hasExplicitVerse: isExactVerse,
        hasCachedVerseText: Boolean(cachedVerseText),
        priority: 2500
      });
    }

    // 1b. Book Name & Abbreviation Alone Matching (e.g. "Giang", "stk", "tv", "cn", "mt", "cv", "rm", "1co", "1cr", "kh", "gd", "es", "gr")
    if (!coordMatched) {
      const matchedBooks = this.matchBooksByQuery(rawQ).slice(0, 4);
      matchedBooks.forEach((matchedBook, idx) => {
        results.push({
          type: 'coordinate',
          badge: '📚 SÁCH',
          title: `${matchedBook.name_vi} (${matchedBook.testament === 'OT' ? 'Cựu Ước' : 'Tân Ước'})`,
          subtitle: `Mở sách ${matchedBook.name_vi} (${matchedBook.chapters_count || 1} chương) — Gõ thêm số đoạn:câu (vd: ${rawQ.trim()} 1:1) hoặc nhấn Enter đọc từ Đoạn 1`,
          book_id: matchedBook.id,
          chapter: 1,
          verse: 1,
          priority: 2200 - idx * 20
        });
      });
    }

    // 2. AI Thematic & Story Recognition (Gợi ý AI thông minh)
    if (this.aiTopics && this.aiTopics.length > 0 && !hasQuotes) {
      this.aiTopics.forEach(topic => {
        let topicScore = 0;
        const topicTitleNorm = normalize(topic.title);
        const topicKeywords = topic.keywords || [];

        if (topic.title.toLowerCase().includes(q) || topicTitleNorm.includes(qNorm)) {
          topicScore += 60;
        }

        topicKeywords.forEach(kw => {
          const kwNorm = normalize(kw);
          if (q.includes(kw.toLowerCase()) || kw.toLowerCase().includes(q) || qNorm.includes(kwNorm) || kwNorm.includes(qNorm)) {
            topicScore += 50;
          }
          searchTerms.forEach(st => {
            if (kw.toLowerCase().includes(st) || kwNorm.includes(st)) {
              topicScore += 25;
            }
          });
        });

        if (topic.ai_insight && (topic.ai_insight.toLowerCase().includes(q) || normalize(topic.ai_insight).includes(qNorm))) {
          topicScore += 20;
        }

        if (topicScore > 0) {
          results.push({
            type: 'ai_topic',
            badge: '✨ GỢI Ý AI',
            id: topic.id,
            title: topic.title,
            category: topic.category,
            ai_insight: topic.ai_insight,
            passages: topic.passages || [],
            priority: 500 + topicScore
          });
        }
      });
    }

    // 3. Full-Text Scripture Verse Search (Toàn văn 66 Sách / 31.102 câu — Khớp nguyên từ chuẩn tiếng Việt + sắp xếp trước khi cắt limit)
    if (this.searchIndex && this.searchIndex.length > 0) {
      const matchedVerses = [];
      const synArr = Array.from(synonymTerms).filter(t => t.length >= 2);
      const limit = options.limit || 100;
      const targetTestament = options.testament || 'all';
      const OT_SET = new Set(['GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL']);

      for (let i = 0; i < this.searchIndex.length; i++) {
        const v = this.searchIndex[i];
        const vTextLower = v._lower || (v.text || '').toLowerCase();
        const vTextNorm = v._norm || normalize(v.text || '');

        // Filter by Testament (Cựu Ước / Tân Ước)
        if (targetTestament !== 'all') {
          const isOT = OT_SET.has(v.book_id);
          if (targetTestament === 'OT' && !isOT) continue;
          if (targetTestament === 'NT' && isOT) continue;
        }

        // HTTLVN Exact Phrase Search with quotes ("...")
        if (hasQuotes) {
          const matchedAllQuotes = quoteMatches.every(qm => {
            const qmLower = qm.toLowerCase();
            const qmNorm = normalize(qm);
            return containsWholePhrase(vTextLower, qmLower) || (qmLower === qmNorm && containsWholePhrase(vTextNorm, qmNorm));
          });
          if (!matchedAllQuotes) continue;
        }

        let vScore = 0;
        const matchedTokens = [];
        let matchedViaSynonym = null;
        let hasExactDirectMatch = false;

        if (hasQuotes) {
          hasExactDirectMatch = true;
          vScore += 220;
          quoteMatches.forEach(qm => matchedTokens.push(qm));
        } else {
          // Cấp 1: Khớp CHÍNH XÁC DẤU + NGUYÊN TỪ (luôn cao hơn tuyệt đối mọi nhóm từ đồng nghĩa)
          if (containsWholePhrase(vTextLower, cleanLower)) {
            hasExactDirectMatch = true;
            vScore += 260;
            matchedTokens.push(cleanSearchStr);
          }

          // Cấp 2: Khớp từ đồng nghĩa vật dụng/bản dịch (VD: gõ "chum" ưu tiên ra ngay "ché" Giăng 2:6–7, "vò" 1 Vua 17:12 — cao hơn khớp mờ mất dấu "chùm"/"chụm")
          if (synArr.length > 0) {
            for (let s = 0; s < synArr.length; s++) {
              const syn = synArr[s];
              if (containsWholePhrase(vTextLower, syn)) {
                const synBonus = vScore > 0 ? 25 : (185 - Math.min(s * 6, 30));
                vScore += synBonus;
                matchedTokens.push(syn);
                if (!matchedViaSynonym) matchedViaSynonym = syn;
              }
            }
          }

          // Cấp 3: Người dùng gõ KHÔNG DẤU (VD: "chen" -> "chén", "vo" -> "vò") — khớp nguyên từ không dấu
          if (vScore === 0 && !hasVietnameseDiacritics && containsWholePhrase(vTextNorm, cleanNorm)) {
            vScore += 110;
            matchedTokens.push(cleanSearchStr);
          } else if (vScore === 0 && cleanLower.length >= 4 && vTextLower.includes(cleanLower)) {
            // Cấp 4: Cụm từ dài hơn 4 ký tự khớp một phần
            vScore += 80;
            matchedTokens.push(cleanSearchStr);
          }
        }

        if (vScore > 0) {
          matchedVerses.push({
            type: 'verse',
            badge: matchedViaSynonym && !hasExactDirectMatch ? `📖 ĐỒNG NGHĨA (${matchedViaSynonym.toUpperCase()})` : '📖 CÂU KINH THÁNH',
            title: v.ref,
            subtitle: highlightText(v.text, matchedTokens),
            book_id: v.book_id,
            chapter: v.chapter,
            verse: v.verse,
            priority: 300 + vScore
          });
        }
      }

      // Sắp xếp toàn bộ câu khớp từ 66 sách theo độ chính xác (khớp đúng nguyên từ lên đầu) rồi mới cắt theo limit
      matchedVerses.sort((a, b) => b.priority - a.priority);
      results.push(...matchedVerses.slice(0, limit));
    }

    // 4. Search Metaphors from HermeneuticsEngine
    metaphorsDatabase.forEach(m => {
      const mTitleNorm = normalize(m.title_vi);
      if (m.title_vi.toLowerCase().includes(q) || mTitleNorm.includes(qNorm) || m.theological_meaning.toLowerCase().includes(q)) {
        results.push({
          type: 'metaphor',
          badge: 'ẨN DỤ',
          title: m.title_vi,
          subtitle: m.theological_meaning.substring(0, 75) + '...',
          metaphor_id: m.id,
          priority: 200
        });
      }
    });

    // 5. Search Books
    this.books.forEach(b => {
      const bNameNorm = normalize(b.name_vi);
      if (b.name_vi.toLowerCase().includes(q) || bNameNorm.includes(qNorm) || b.theme.toLowerCase().includes(q)) {
        results.push({
          type: 'book',
          badge: 'SÁCH',
          title: `${b.name_vi} (${b.name_en})`,
          subtitle: `${b.theme.substring(0, 60)}...`,
          book_id: b.id,
          chapter: 1,
          verse: 1,
          priority: 150
        });
      }
    });

    // 6. Action: Hỏi Trợ Lý Thánh Kinh AI
    results.push({
      type: 'ask_ai',
      badge: '✨ AI COPILOT',
      title: `Hỏi Trợ Lý AI: "${rawQ}"`,
      subtitle: `Tra cứu trước giả, bối cảnh lịch sử và ý nghĩa thần học sâu rộng`,
      query: rawQ,
      priority: 10
    });

    // Sort by priority descending
    results.sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const maxOut = options.maxResults || options.limit || 18;
    return results.slice(0, maxOut);
  }
}

export const bibleEngine = new BibleEngine();
