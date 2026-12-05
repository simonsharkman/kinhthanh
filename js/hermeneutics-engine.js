/* ==========================================================================
   LOGOS MULTIVERSE - HERMENEUTICS & TYPOLOGY ENGINE
   Metaphor Deconstruction, Biblical Genre Rules & Historical Context
   ========================================================================== */

export class HermeneuticsEngine {
  static THREE_ERA_STUDY_RULE = {
    title: 'QUY TẮC NGHIÊN CỨU KINH THÁNH TAM KỲ',
    statement: 'Kinh Thánh đang học phải đúng và nhất quán với cả 3 thời kỳ: Thời Kỳ Cựu Ước, Thời Kỳ Giáng Trần và Thời Kỳ Tái Lâm. Khi nghiên cứu bất kỳ hình ảnh nào, hãy tìm kiếm và truy xuất hình ảnh đó trong toàn bộ 66 sách Kinh Thánh để đối chiếu rõ ràng.',
    eras: [
      { id: 'ot', num: '1', name: 'Thời Kỳ Cựu Ước', subtitle: 'Hình Bóng & Lời Hứa Tiên Tri (39 sách Cựu Ước)', icon: 'fa-scroll', color: '#f59e0b' },
      { id: 'incarnation', num: '2', name: 'Thời Kỳ Giáng Trần', subtitle: 'Nhập Thể, Thập Tự Giá & Ứng Nghiệm (Phúc Âm – Thư Tín)', icon: 'fa-cross', color: '#10b981' },
      { id: 'parousia', num: '3', name: 'Thời Kỳ Tái Lâm', subtitle: 'Vinh Hiển Đời Đời & Hoàn Tất (Cánh Chung & Khải Huyền)', icon: 'fa-crown', color: '#c084fc' }
    ]
  };

  static OT_BOOK_IDS = new Set([
    'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA',
    '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO',
    'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO',
    'OBA', 'JON', 'MIC', 'NAH', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'
  ]);

  static PAROUSIA_PASSAGES = {
    MAT: new Set([24, 25]),
    MRK: new Set([13]),
    LUK: new Set([21]),
    '1CO': new Set([15]),
    '1TH': new Set([4, 5]),
    '2TH': new Set([1, 2]),
    '2PE': new Set([3]),
    REV: 'ALL'
  };

  static PAROUSIA_KEYWORDS = [
    'tái lâm', 'ngày sau rốt', 'ngày của chúa', 'ngày đức chúa', 'chúa giê-xu đến',
    'đến trên mây', 'đến giữa đám mây', 'ngự trên mây', 'trời mới đất mới',
    'giê-ru-sa-lem mới', 'tiệc cưới chiên con', 'ngàn năm', 'kèn chót', 'kèn sau cùng',
    'phán xét cuối cùng', 'ngày phán xét', 'lần thứ hai', 'khi ngài hiện ra',
    'hồ lửa', 'sách sự sống', 'sống lại trong ngày sau rốt', 'nước đời đời'
  ];

  static METAPHOR_SIGNATURES = {
    lamb_of_god: {
      id: 'lamb_of_god',
      bookPassages: [
        { book: 'JHN', chapters: [1] },
        { book: 'ISA', chapters: [53] },
        { book: 'EXO', chapters: [12] },
        { book: 'LEV', chapters: [16] },
        { book: 'REV', chapters: [5, 7, 14, 19, 21, 22] },
        { book: '1CO', chapters: [5] },
        { book: '1PE', chapters: [1] },
        { book: 'GEN', chapters: [4, 22] },
        { book: 'ACT', chapters: [8] }
      ],
      keywords: [
        'chiên con của đức chúa trời',
        'chiên con',
        'huyết chiên con',
        'chiên của lễ',
        'chiên lễ vượt qua',
        'của lễ chiên',
        'chiên câm trước kẻ hớt lông',
        'chiên bị đem đi hàng làm thịt',
        'chiên con đã chịu giết',
        'chiên đực thế cho y-sác'
      ]
    },
    true_vine: {
      id: 'true_vine',
      bookPassages: [
        { book: 'JHN', chapters: [15] },
        { book: 'PSA', chapters: [80] },
        { book: 'ISA', chapters: [5] },
        { book: 'JER', chapters: [2] },
        { book: 'ROM', chapters: [11] },
        { book: 'MAT', chapters: [20, 21] },
        { book: 'MRK', chapters: [12] }
      ],
      keywords: [
        'cây nho thật',
        'ta là gốc nho',
        'ta là cây nho',
        'gốc nho và nhánh',
        'cây nho và nhánh nho',
        'vườn nho của chúa',
        'người trồng nho',
        'nhánh nào trong ta'
      ]
    },
    bread_of_life: {
      id: 'bread_of_life',
      bookPassages: [
        { book: 'JHN', chapters: [6] },
        { book: 'EXO', chapters: [16] },
        { book: 'LEV', chapters: [24] },
        { book: '1CO', chapters: [11] },
        { book: 'MAT', chapters: [26] },
        { book: 'MRK', chapters: [14] },
        { book: 'LUK', chapters: [22] },
        { book: 'DEU', chapters: [8] }
      ],
      keywords: [
        'bánh sự sống',
        'bánh của sự sống',
        'bánh hằng sống',
        'bánh từ trời',
        'bánh ma-na',
        'bánh trần thiết',
        'thịt ta thật là đồ ăn',
        'bánh của đức chúa trời'
      ]
    },
    salt_and_light: {
      id: 'salt_and_light',
      bookPassages: [
        { book: 'MAT', chapters: [5] },
        { book: 'LUK', chapters: [14] },
        { book: 'PSA', chapters: [119] },
        { book: 'ISA', chapters: [60] },
        { book: 'PHP', chapters: [2] },
        { book: 'LEV', chapters: [2] }
      ],
      keywords: [
        'muối của đất',
        'ánh sáng của thế gian',
        'sự sáng của thế gian',
        'muối mất mặn',
        'giao ước muối',
        'sự sáng soi trong tối tăm',
        'ngọn đèn cho chân tôi'
      ],
      excludeKeywords: [
        'sa-tan',
        'quỉ sa-tan',
        'thiên sứ sáng',
        'thiên thần sáng',
        'sáng chói',
        'sáng láng'
      ]
    },
    living_water: {
      id: 'living_water',
      bookPassages: [
        { book: 'JHN', chapters: [4, 7] },
        { book: 'EXO', chapters: [17] },
        { book: 'NUM', chapters: [20] },
        { book: 'JER', chapters: [2, 17] },
        { book: 'EZK', chapters: [47] },
        { book: 'REV', chapters: [7, 21, 22] },
        { book: '1CO', chapters: [10] },
        { book: 'ISA', chapters: [12, 55] }
      ],
      keywords: [
        'nước sống',
        'nước hằng sống',
        'sông nước sự sống',
        'sông nước sống',
        'mạch nước sống',
        'mạch nước hằng sống',
        'nguồn nước sống',
        'hòn đá hô-rếp phun nước',
        'uống nước ta cho'
      ]
    },
    leaven: {
      id: 'leaven',
      bookPassages: [
        { book: 'EXO', chapters: [12, 13] },
        { book: 'LEV', chapters: [2, 23] },
        { book: 'MAT', chapters: [13, 16] },
        { book: 'MRK', chapters: [8] },
        { book: 'LUK', chapters: [12, 13] },
        { book: '1CO', chapters: [5] },
        { book: 'GAL', chapters: [5] }
      ],
      keywords: [
        'bánh không men',
        'lễ bánh không men',
        'men của người pha-ri-si',
        'men pha-ri-si',
        'men sa-đu-sê',
        'men của sa-đu-sê',
        'một chút men làm dậy',
        'tẩy trừ men cũ',
        'bột mới không men',
        'men cũ'
      ]
    },
    fire: {
      id: 'fire',
      bookPassages: [
        { book: 'EXO', chapters: [3, 13, 19] },
        { book: '1KI', chapters: [18] },
        { book: 'ISA', chapters: [6] },
        { book: 'ACT', chapters: [2] },
        { book: 'HEB', chapters: [12] },
        { book: '1PE', chapters: [1] },
        { book: 'MAL', chapters: [3] },
        { book: 'DAN', chapters: [3] }
      ],
      keywords: [
        'bụi gai cháy',
        'trụ lửa',
        'than hồng trên bàn thờ',
        'than hồng chạm miệng',
        'lửa từ trời giáng xuống',
        'lửa luyện bạc',
        'vàng thử lửa',
        'lưỡi như bằng lửa',
        'lửa thánh linh',
        'đám lửa thiêu đốt'
      ]
    },
    cornerstone: {
      id: 'cornerstone',
      bookPassages: [
        { book: 'PSA', chapters: [118] },
        { book: 'ISA', chapters: [28] },
        { book: 'DAN', chapters: [2] },
        { book: 'MAT', chapters: [21] },
        { book: 'MRK', chapters: [12] },
        { book: 'LUK', chapters: [20] },
        { book: 'ACT', chapters: [4] },
        { book: 'EPH', chapters: [2] },
        { book: '1PE', chapters: [2] }
      ],
      keywords: [
        'đá góc nhà',
        'hòn đá góc nhà',
        'đá góc',
        'hòn đá góc',
        'đá vấp chân',
        'hòn đá thợ xây loại ra',
        'hòn đá thử nghiệm',
        'đá góc móng'
      ]
    }
  };

  constructor() {
    this.metaphors = [];
    this.genres = {};
    this.epistles = {};
    this.isLoaded = false;
  }

  async init() {
    await Promise.all([
      this.loadMetaphors(),
      this.loadGenres(),
      this.loadEpistles()
    ]);
    this.isLoaded = true;
  }

  async loadEpistles() {
    try {
      if (typeof window === 'undefined') {
        try {
          const fs = await import('fs');
          const data = fs.readFileSync('data/epistles-deep-context.json', 'utf8');
          this.epistles = JSON.parse(data);
          return this.epistles;
        } catch (err) {}
      }
      const res = await fetch('data/epistles-deep-context.json');
      this.epistles = await res.json();
      return this.epistles;
    } catch (e) {
      console.error('Failed to load epistles deep context:', e);
      return {};
    }
  }

  getEpistleContext(bookId) {
    if (!bookId) return null;
    const key = String(bookId).toUpperCase();
    if (this.epistles && this.epistles[key]) {
      return this.epistles[key];
    }
    return null;
  }

  async loadMetaphors() {
    try {
      const res = await fetch('data/metaphors-database.json');
      this.metaphors = await res.json();
      return this.metaphors;
    } catch (e) {
      console.error('Failed to load metaphors database:', e);
      return [];
    }
  }

  async loadGenres() {
    try {
      const res = await fetch('data/genre-guides.json');
      this.genres = await res.json();
      return this.genres;
    } catch (e) {
      console.error('Failed to load genre guides:', e);
      return {};
    }
  }

  getMetaphorById(metaphorId) {
    return this.metaphors.find(m => m.id === metaphorId) || null;
  }

  getGenreGuide(genreId) {
    return this.genres[genreId] || null;
  }

  // Chuẩn hóa tiếng Việt không dấu để tìm kiếm hình ảnh linh hoạt
  normalizeVietnamese(str) {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Phân loại chính xác câu Kinh Thánh thuộc 1 trong 3 Thời Kỳ: 'ot' | 'incarnation' | 'parousia'
  classifyVerseEpoch(bookId, chapterNum, verseNum = 1, text = '') {
    const bId = String(bookId || '').toUpperCase();
    const ch = parseInt(chapterNum, 10) || 1;
    const v = parseInt(verseNum, 10) || 1;

    // 1. Thời Kỳ Cựu Ước (39 sách Cựu Ước)
    if (HermeneuticsEngine.OT_BOOK_IDS.has(bId)) {
      return 'ot';
    }

    // 3. Thời Kỳ Tái Lâm (Khải Huyền + các phân đoạn Cánh Chung / Tái Lâm trong Tân Ước)
    const pRule = HermeneuticsEngine.PAROUSIA_PASSAGES[bId];
    if (pRule === 'ALL' || (pRule instanceof Set && pRule.has(ch))) {
      return 'parousia';
    }
    if (
      (bId === 'JHN' && ch === 14 && v <= 3) ||
      (bId === 'ACT' && ch === 1 && v === 11) ||
      (bId === 'MAT' && ch === 16 && v === 27) ||
      (bId === 'MAT' && ch === 26 && (v === 29 || v === 64)) ||
      (bId === 'HEB' && ch === 9 && v === 28) ||
      (bId === 'JUD' && ch === 1 && (v === 14 || v === 15))
    ) {
      return 'parousia';
    }
    const lowerText = (text || '').toLowerCase();
    if (HermeneuticsEngine.PAROUSIA_KEYWORDS.some(kw => lowerText.includes(kw))) {
      return 'parousia';
    }

    // 2. Thời Kỳ Giáng Trần (Phúc Âm, Công Vụ, Thư Tín ứng nghiệm lần thứ nhất)
    return 'incarnation';
  }

  // Tìm kiếm và truy xuất bất kỳ hình ảnh nào trong TOÀN BỘ 66 sách Kinh Thánh và đối chiếu theo 3 Thời Kỳ
  searchImageryAcrossThreeEras(query, searchIndex = [], matchedMetaphor = null, options = {}) {
    const rawQ = (query || '').trim();
    const maxPerEra = options.maxPerEra || 80;
    const empty = {
      query: rawQ,
      termsUsed: [],
      matchedMetaphor: matchedMetaphor || null,
      total: 0,
      isAllThreeErasMatched: false,
      eras: { ot: [], incarnation: [], parousia: [] },
      counts: { ot: 0, incarnation: 0, parousia: 0 }
    };
    const isCompactPayload = searchIndex && !Array.isArray(searchIndex) && Array.isArray(searchIndex.verses);
    const rows = isCompactPayload ? searchIndex.verses : (Array.isArray(searchIndex) ? searchIndex : []);
    const booksMap = isCompactPayload ? (searchIndex.books || {}) : {};
    if (!rawQ || rows.length === 0) return empty;

    // Hỗ trợ nhiều từ khóa phân tách bởi dấu phẩy hoặc mở rộng theo từ khóa biểu tượng
    const qLower = rawQ.toLowerCase();
    const qNorm = this.normalizeVietnamese(rawQ);
    const allowAccentInsensitive = (qLower === qNorm) && qNorm.length >= 4;

    const searchTerms = new Set([qLower]);
    const searchTermsNorm = new Set([qNorm]);

    if (rawQ.includes(',')) {
      rawQ.split(',').map(s => s.trim()).filter(s => s.length >= 2).forEach(t => {
        searchTerms.add(t.toLowerCase());
        searchTermsNorm.add(this.normalizeVietnamese(t));
      });
    } else if (matchedMetaphor && Array.isArray(matchedMetaphor.search_keywords)) {
      matchedMetaphor.search_keywords.forEach(kw => {
        if (kw && kw.trim().length >= 2) {
          searchTerms.add(kw.trim().toLowerCase());
          searchTermsNorm.add(this.normalizeVietnamese(kw));
        }
      });
    }

    const termsArr = Array.from(searchTerms).filter(t => t.length >= 2);
    const termsNormArr = Array.from(searchTermsNorm).filter(t => t.length >= 2);

    const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const vnBoundary = '[a-zA-Z\\u00C0-\\u1EF9\\-]';
    const matchRegexes = termsArr.map(term => new RegExp(`(?<!${vnBoundary})${escapeReg(term)}(?!${vnBoundary})`, 'i'));
    const matchNormRegexes = allowAccentInsensitive
      ? termsNormArr.map(term => new RegExp(`(?<![a-z])${escapeReg(term)}(?![a-z])`, 'i'))
      : [];

    const highlightTerms = Array.from(new Set(termsArr)).sort((a, b) => b.length - a.length);
    const hlRegex = highlightTerms.length > 0
      ? new RegExp(`(?<!${vnBoundary})(${highlightTerms.map(escapeReg).join('|')})(?!${vnBoundary})`, 'gi')
      : null;

    const highlightText = (txt) => {
      if (!txt || !hlRegex) return txt || '';
      return txt.replace(hlRegex, '<mark class="imagery-match-hl">$1</mark>');
    };

    const eras = { ot: [], incarnation: [], parousia: [] };
    const counts = { ot: 0, incarnation: 0, parousia: 0 };

    for (let i = 0; i < rows.length; i++) {
      const item = rows[i];
      if (!item) continue;
      const bookId = isCompactPayload ? item[0] : item.book_id;
      const chapter = isCompactPayload ? item[1] : item.chapter;
      const verse = isCompactPayload ? item[2] : item.verse;
      const text = isCompactPayload ? item[3] : item.text;
      if (!text) continue;

      let matched = matchRegexes.some(re => re.test(text));
      if (!matched && matchNormRegexes.length > 0) {
        const tNorm = this.normalizeVietnamese(text);
        matched = matchNormRegexes.some(re => re.test(tNorm));
      }
      if (!matched) continue;

      const era = this.classifyVerseEpoch(bookId, chapter, verse, text);
      counts[era]++;
      if (eras[era].length < maxPerEra) {
        const ref = isCompactPayload ? `${booksMap[bookId] || bookId} ${chapter}:${verse}` : item.ref;
        eras[era].push({
          book_id: bookId,
          chapter,
          verse,
          ref,
          text,
          highlighted: highlightText(text),
          era
        });
      }
    }

    const total = counts.ot + counts.incarnation + counts.parousia;
    const isAllThreeErasMatched = counts.ot > 0 && counts.incarnation > 0 && counts.parousia > 0;

    return {
      query: rawQ,
      termsUsed: highlightTerms,
      matchedMetaphor: matchedMetaphor || null,
      total,
      isAllThreeErasMatched,
      eras,
      counts
    };
  }

  // Render Khung Quy Tắc Nghiên Cứu Kinh Thánh Tam Kỳ (3 Thời Kỳ)
  renderThreeEraRuleBanner() {
    const rule = HermeneuticsEngine.THREE_ERA_STUDY_RULE;
    const eraPills = rule.eras.map(e => `
      <div class="three-era-pill era-${e.id}" style="--era-color: ${e.color};">
        <span class="era-num-badge">${e.num}</span>
        <div class="era-pill-info">
          <strong><i class="fa-solid ${e.icon}"></i> ${e.name}</strong>
          <span>${e.subtitle}</span>
        </div>
      </div>
    `).join('');

    return `
      <div class="three-era-rule-banner" id="three-era-study-rule-banner">
        <div class="three-era-rule-header">
          <span class="three-era-rule-badge"><i class="fa-solid fa-scale-balanced"></i> ${rule.title}</span>
        </div>
        <p class="three-era-rule-statement">
          Kinh Thánh đang học phải đúng và nhất quán với cả <strong>3 Thời Kỳ</strong>:
          <strong>Thời Kỳ Cựu Ước</strong> → <strong>Thời Kỳ Giáng Trần</strong> → <strong>Thời Kỳ Tái Lâm</strong>.
        </p>
        <div class="three-era-pills-grid">
          ${eraPills}
        </div>
      </div>
    `;
  }

  // Render Hộp Tìm Kiếm & Truy Xuất Hình Ảnh Xuyên Suốt Toàn Bộ 66 Sách Kinh Thánh
  renderImagerySearchBox(activeMetaphor = null, currentQuery = '') {
    const quickChips = [
      { q: 'chiên con', label: 'Chiên Con' },
      { q: 'cây nho', label: 'Cây Nho' },
      { q: 'bánh', label: 'Bánh' },
      { q: 'nước sống', label: 'Nước Sống' },
      { q: 'men', label: 'Men' },
      { q: 'ánh sáng', label: 'Ánh Sáng' },
      { q: 'lửa', label: 'Lửa' },
      { q: 'đá góc nhà', label: 'Đá Góc Nhà' },
      { q: 'đền thờ', label: 'Đền Thờ' },
      { q: 'sư tử', label: 'Sư Tử' },
      { q: 'rắn', label: 'Con Rắn' },
      { q: 'mây', label: 'Đám Mây' }
    ].map(c => `<button type="button" class="imagery-quick-chip" data-imagery-q="${c.q}">${c.label}</button>`).join('');

    const placeholder = activeMetaphor
      ? `Nhập hình ảnh cần truy xuất toàn Kinh Thánh (vd: ${(activeMetaphor.search_keywords || ['chiên con'])[0]})...`
      : 'Nhập bất kỳ hình ảnh nào (vd: chiên con, nước sống, men, cây nho, lửa...)';

    return `
      <div class="imagery-3era-search-box" id="imagery-3era-search-box">
        <div class="imagery-search-title">
          <i class="fa-solid fa-magnifying-glass-chart"></i>
          <span>Truy Xuất Hình Ảnh Trong Toàn Bộ 66 Sách &amp; Đối Chiếu 3 Thời Kỳ</span>
        </div>
        <div class="imagery-search-input-row">
          <input
            type="text"
            id="imagery-3era-search-input"
            class="imagery-3era-input"
            value="${(currentQuery || '').replace(/"/g, '&quot;')}"
            placeholder="${placeholder}"
            aria-label="Tìm kiếm và truy xuất hình ảnh trong toàn bộ Kinh Thánh theo 3 thời kỳ"
            autocomplete="off"
          >
          <button type="button" id="imagery-3era-search-btn" class="imagery-3era-submit-btn">
            <i class="fa-solid fa-magnifying-glass"></i> Truy xuất
          </button>
        </div>
        <div class="imagery-quick-chips-row">
          <span class="imagery-quick-label">Gợi ý nhanh:</span>
          ${quickChips}
        </div>
        <div id="imagery-3era-results-container" class="imagery-3era-results-container"></div>
      </div>
    `;
  }

  // Render Kết Quả Truy Xuất Hình Ảnh Đối Chiếu Rõ Ràng Theo 3 Thời Kỳ
  renderImagerySearchResultsHTML(result, activeEraFilter = 'all') {
    if (!result || !result.query) return '';

    const { query, total, isAllThreeErasMatched, eras, counts, termsUsed } = result;

    if (total === 0) {
      return `
        <div class="imagery-empty-result">
          <i class="fa-solid fa-circle-info"></i>
          Không tìm thấy câu nào chứa hình ảnh <strong>"${query}"</strong> trong 66 sách Kinh Thánh. Hãy thử từ khóa ngắn gọn hơn (ví dụ: <em>chiên, nho, nước, bánh, lửa, đá, mây, đền thờ</em>).
        </div>
      `;
    }

    const statusHTML = isAllThreeErasMatched
      ? `<div class="imagery-verify-badge verified"><i class="fa-solid fa-circle-check"></i> Xác nhận Tam Kỳ: Hình ảnh <strong>"${query}"</strong> xuất hiện xuyên suốt và nhất quán cả 3 Thời Kỳ (Cựu Ước • Giáng Trần • Tái Lâm)</div>`
      : `<div class="imagery-verify-badge partial"><i class="fa-solid fa-compass"></i> Đã truy xuất <strong>${total}</strong> câu chứa <strong>"${query}"</strong> — Đối chiếu hiện diện: ${counts.ot > 0 ? '✓ Cựu Ước' : '○ Cựu Ước (0)'} • ${counts.incarnation > 0 ? '✓ Giáng Trần' : '○ Giáng Trần (0)'} • ${counts.parousia > 0 ? '✓ Tái Lâm' : '○ Tái Lâm (0)'}</div>`;

    const termsHint = (termsUsed && termsUsed.length > 1)
      ? `<div class="imagery-terms-hint"><i class="fa-solid fa-tags"></i> Từ khóa mở rộng: ${termsUsed.slice(0, 6).map(t => `<span>${t}</span>`).join('')}</div>`
      : '';

    const renderEraGroup = (eraId, title, badgeText, icon, items, totalCount) => {
      if (activeEraFilter !== 'all' && activeEraFilter !== eraId) return '';
      const displayLimit = activeEraFilter === 'all' ? 8 : 50;
      const shown = items.slice(0, displayLimit);
      const bodyRows = shown.length > 0
        ? shown.map(v => `
            <div class="imagery-verse-row" data-book="${v.book_id}" data-ch="${v.chapter}" data-v="${v.verse}">
              <div class="imagery-verse-head">
                <button type="button" class="imagery-verse-ref-btn" data-book="${v.book_id}" data-ch="${v.chapter}" data-v="${v.verse}" title="Mở đọc ${v.ref}">
                  <i class="fa-solid fa-book-open"></i> ${v.ref}
                </button>
                <span class="imagery-era-mini-tag era-${eraId}">${badgeText}</span>
              </div>
              <p class="imagery-verse-text">${v.highlighted}</p>
            </div>
          `).join('')
        : `<p class="imagery-era-empty">Chưa ghi nhận câu chứa từ khóa trực tiếp ở thời kỳ này — có thể thử mở rộng từ đồng nghĩa.</p>`;

      const moreBtn = (activeEraFilter === 'all' && totalCount > displayLimit)
        ? `<button type="button" class="imagery-show-all-era-btn" data-era-filter="${eraId}">Xem thêm tất cả ${totalCount} câu ${title} <i class="fa-solid fa-chevron-right"></i></button>`
        : '';

      return `
        <div class="imagery-era-column era-${eraId}">
          <div class="imagery-era-col-header">
            <span><i class="fa-solid ${icon}"></i> ${title}</span>
            <span class="imagery-era-count-badge">${totalCount} câu</span>
          </div>
          <div class="imagery-era-verses-list">
            ${bodyRows}
          </div>
          ${moreBtn}
        </div>
      `;
    };

    return `
      <div class="imagery-results-panel animate-fade-in">
        ${statusHTML}
        ${termsHint}
        <div class="imagery-era-filter-tabs" role="tablist">
          <button type="button" class="imagery-era-tab ${activeEraFilter === 'all' ? 'active' : ''}" data-era-filter="all">
            Tất cả (${total})
          </button>
          <button type="button" class="imagery-era-tab era-ot ${activeEraFilter === 'ot' ? 'active' : ''}" data-era-filter="ot">
            ① Cựu Ước (${counts.ot})
          </button>
          <button type="button" class="imagery-era-tab era-incarnation ${activeEraFilter === 'incarnation' ? 'active' : ''}" data-era-filter="incarnation">
            ② Giáng Trần (${counts.incarnation})
          </button>
          <button type="button" class="imagery-era-tab era-parousia ${activeEraFilter === 'parousia' ? 'active' : ''}" data-era-filter="parousia">
            ③ Tái Lâm (${counts.parousia})
          </button>
        </div>

        <div class="imagery-3era-matrix ${activeEraFilter === 'all' ? 'mode-compare' : 'mode-single'}">
          ${renderEraGroup('ot', '① Thời Kỳ Cựu Ước', 'Cựu Ước', 'fa-scroll', eras.ot, counts.ot)}
          ${renderEraGroup('incarnation', '② Thời Kỳ Giáng Trần', 'Giáng Trần', 'fa-cross', eras.incarnation, counts.incarnation)}
          ${renderEraGroup('parousia', '③ Thời Kỳ Tái Lâm', 'Tái Lâm', 'fa-crown', eras.parousia, counts.parousia)}
        </div>
      </div>
    `;
  }

  // Tự động nhận diện biểu tượng theo sách, chương và câu đang mở
  detectPassageMetaphors({ book, chapterNum, verses = [], selectedVerseNum = null, preferredMetaphorId = null }) {
    const bookId = ((book && (book.id || book.book_id)) || '').toUpperCase();
    const chapter = parseInt(chapterNum, 10);
    const selectedV = selectedVerseNum != null ? parseInt(selectedVerseNum, 10) : null;

    const matchesMap = new Map();

    const addMatch = (mId, verseNum, reason) => {
      const metaphor = this.getMetaphorById(mId);
      if (!metaphor) return;
      if (!matchesMap.has(mId)) {
        matchesMap.set(mId, {
          metaphor,
          matchedVerses: new Set(),
          isExplicit: false,
          isChapterMatch: false
        });
      }
      const entry = matchesMap.get(mId);
      if (verseNum != null) entry.matchedVerses.add(verseNum);
      if (reason === 'explicit') entry.isExplicit = true;
      if (reason === 'chapter') entry.isChapterMatch = true;
    };

    // 1. Quét từng câu để tìm thẻ metaphor_id hoặc từ khóa trong tiếng Việt (chống khớp sai từ vựng tiếng Anh như countrymen -> men)
    verses.forEach(v => {
      const vNum = parseInt(v.verse_num || v.verse, 10);
      if (v.metaphor_id) {
        addMatch(v.metaphor_id, vNum, 'explicit');
      }

      // Quét các bản dịch tiếng Việt của câu
      const viParts = [
        v.text_primary,
        v.text,
        v.translations?.BTT,
        v.translations?.BDM,
        v.translations?.KTHD,
        v.translations?.CGKPV
      ].filter(Boolean);
      const viText = viParts.join(' ').toLowerCase();

      Object.keys(HermeneuticsEngine.METAPHOR_SIGNATURES).forEach(mId => {
        const sig = HermeneuticsEngine.METAPHOR_SIGNATURES[mId];

        // Loại trừ nếu câu có chứa các từ khóa tiêu cực hoặc sai ngữ cảnh (ví dụ: Satan giả làm thiên sứ sáng)
        if (sig.excludeKeywords && sig.excludeKeywords.some(ex => viText.includes(ex))) {
          return;
        }

        const hasKeyword = sig.keywords.some(kw => viText.includes(kw));
        if (hasKeyword) {
          addMatch(mId, vNum, 'keyword');
        }
      });
    });

    // 2. Quét đặc trưng sách & chương (passage signature)
    Object.keys(HermeneuticsEngine.METAPHOR_SIGNATURES).forEach(mId => {
      const sig = HermeneuticsEngine.METAPHOR_SIGNATURES[mId];
      const foundPassage = sig.bookPassages.find(p => p.book === bookId && p.chapters.includes(chapter));
      if (foundPassage) {
        addMatch(mId, null, 'chapter');
      }
    });

    // Chuyển kết quả sang mảng
    const detectedList = Array.from(matchesMap.values()).map(item => ({
      metaphor: item.metaphor,
      matchedVerses: Array.from(item.matchedVerses).sort((a, b) => a - b),
      isExplicit: item.isExplicit,
      isChapterMatch: item.isChapterMatch
    }));

    // Sắp xếp độ ưu tiên:
    // 1. Ưu tiên preferredMetaphorId do người dùng vừa bấm chọn
    // 2. Ưu tiên biểu tượng có chứa câu đang chọn (selectedVerseNum)
    // 3. Ưu tiên biểu tượng có thẻ gán chính thức (isExplicit)
    // 4. Ưu tiên biểu tượng có nhiều câu xuất hiện nhất
    detectedList.sort((a, b) => {
      if (preferredMetaphorId) {
        if (a.metaphor.id === preferredMetaphorId) return -1;
        if (b.metaphor.id === preferredMetaphorId) return 1;
      }
      if (selectedV != null) {
        const aHasV = a.matchedVerses.includes(selectedV);
        const bHasV = b.matchedVerses.includes(selectedV);
        if (aHasV && !bHasV) return -1;
        if (!aHasV && bHasV) return 1;
      }
      if (a.isExplicit && !b.isExplicit) return -1;
      if (!a.isExplicit && b.isExplicit) return 1;
      return b.matchedVerses.length - a.matchedVerses.length;
    });

    let activeMetaphor = null;
    let isFallback = false;

    if (detectedList.length > 0) {
      activeMetaphor = detectedList[0].metaphor;
    } else {
      isFallback = true;
      activeMetaphor = (preferredMetaphorId && this.getMetaphorById(preferredMetaphorId)) || this.metaphors[0] || null;
    }

    return {
      detected: detectedList,
      activeMetaphor,
      isFallback,
      allMetaphors: this.metaphors
    };
  }

  // Render toàn bộ giao diện Tab Ẩn Dụ & Biểu Tượng đồng bộ động
  renderTypologyTabHTML(result, { bookName, chapterNum, selectedVerseNum }) {
    const { detected, activeMetaphor, isFallback, allMetaphors } = result;

    let headerHTML = '';

    if (!isFallback && detected.length > 0) {
      const chipsHTML = detected.map(item => {
        const isActive = activeMetaphor && item.metaphor.id === activeMetaphor.id;
        const versesStr = item.matchedVerses.length > 0 ? ` (câu ${item.matchedVerses.join(', ')})` : '';
        return `
          <button class="metaphor-tab-chip ${isActive ? 'active' : ''}" data-metaphor-id="${item.metaphor.id}" title="Xem giải nghĩa ${item.metaphor.title_vi}">
            <i class="fa-solid ${item.metaphor.icon || 'fa-dove'}"></i>
            <span>${item.metaphor.title_vi.split('(')[0].trim()}${versesStr}</span>
          </button>
        `;
      }).join('');

      headerHTML = `
        <div class="passage-typology-banner">
          <div class="typology-banner-header">
            <span class="badge-gold"><i class="fa-solid fa-sparkles"></i> ĐỒNG BỘ THEO NỘI DUNG ĐANG MỞ</span>
            <h4>${bookName} • Đoạn ${chapterNum}</h4>
          </div>
          <p class="typology-banner-desc">
            Phát hiện <strong>${detected.length}</strong> hình ảnh biểu tượng trọng tâm trong phân đoạn này:
          </p>
          <div class="typology-chips-bar">
            ${chipsHTML}
          </div>
        </div>
      `;
    } else {
      // Phân đoạn không có biểu tượng ẩn dụ trực tiếp
      const allChipsHTML = (allMetaphors || []).map(m => {
        const isActive = activeMetaphor && m.id === activeMetaphor.id;
        return `
          <button class="metaphor-tab-chip ${isActive ? 'active' : ''}" data-metaphor-id="${m.id}" title="Xem giải nghĩa ${m.title_vi}">
            <i class="fa-solid ${m.icon || 'fa-dove'}"></i>
            <span>${m.title_vi.split('(')[0].trim()}</span>
          </button>
        `;
      }).join('');

      headerHTML = `
        <div class="passage-typology-banner fallback-notice">
          <div class="typology-banner-header">
            <span class="badge-muted"><i class="fa-solid fa-circle-info"></i> THÔNG BÁO BỐI CẢNH</span>
            <h4>${bookName} ${chapterNum}:${selectedVerseNum}</h4>
          </div>
          <p class="typology-banner-desc">
            Phân đoạn hiện tại tập trung vào bối cảnh/giáo lý mà không có biểu tượng ẩn dụ cốt lõi trong từ điển trọng tâm.
            <br>
            Bạn có thể nhấp chọn bất kỳ hình ảnh nào bên dưới để tra cứu biểu tượng thần học:
          </p>
          <div class="typology-chips-bar">
            ${allChipsHTML}
          </div>
        </div>
      `;
    }

    const ruleBannerHTML = this.renderThreeEraRuleBanner();
    const imagerySearchHTML = this.renderImagerySearchBox(activeMetaphor);
    const cardHTML = this.renderMetaphorCard(activeMetaphor);

    // Khu vực khám phá các biểu tượng khác
    let exploreOthersHTML = '';
    if (!isFallback && detected.length > 0) {
      const otherMetaphors = (allMetaphors || []).filter(m => !detected.some(d => d.metaphor.id === m.id));
      if (otherMetaphors.length > 0) {
        const otherChipsHTML = otherMetaphors.map(m => `
          <button class="metaphor-tab-chip" data-metaphor-id="${m.id}" style="font-size: 0.78rem;">
            <i class="fa-solid ${m.icon || 'fa-dove'}"></i>
            <span>${m.title_vi.split('(')[0].trim()}</span>
          </button>
        `).join('');

        exploreOthersHTML = `
          <div class="typology-explore-others">
            <div class="explore-others-title">
              <i class="fa-solid fa-book-atlas"></i> Tra Cứu Các Biểu Tượng Khác Xuyên Suốt Kinh Thánh:
            </div>
            <div class="typology-chips-bar" style="margin-top: 0.5rem;">
              ${otherChipsHTML}
            </div>
          </div>
        `;
      }
    }

    return `
      <div class="passage-metaphors-wrapper animate-fade-in">
        ${ruleBannerHTML}
        ${imagerySearchHTML}
        ${headerHTML}
        ${cardHTML}
        ${exploreOthersHTML}
      </div>
    `;
  }

  // Render Metaphor Breakdown Card (3-Era Typology: Cựu Ước -> Giáng Trần -> Tái Lâm)
  renderMetaphorCard(metaphor) {
    if (!metaphor) {
      return `
        <div class="empty-state">
          <i class="fa-solid fa-dove" style="font-size: 2rem; color: var(--text-muted); margin-bottom: 0.5rem;"></i>
          <p>Chọn câu có ký hiệu ✦ hoặc tra cứu từ khóa ẩn dụ để xem giải nghĩa chuyên sâu theo 3 Thời Kỳ.</p>
        </div>
      `;
    }

    const renderEpochPassages = (list = []) => (list || []).map(p =>
      `<span class="crossref-pill" data-passage="${p}"><i class="fa-solid fa-bookmark"></i> ${p}</span>`
    ).join(' ');

    const keyPassagesHTML = renderEpochPassages(metaphor.key_passages || []);
    const primaryKeyword = (metaphor.search_keywords && metaphor.search_keywords[0]) || metaphor.title_vi.split('(')[0].trim();

    const hasThreeEpochs = metaphor.epoch_1_ot && metaphor.epoch_2_incarnation && metaphor.epoch_3_parousia;
    const epochsHTML = hasThreeEpochs ? `
      <div class="metaphor-three-eras-stack">
        <div class="metaphor-epoch-block era-ot">
          <div class="metaphor-epoch-head">
            <span class="era-step-circle">1</span>
            <div>
              <div class="metaphor-epoch-title"><i class="fa-solid fa-scroll"></i> ${metaphor.epoch_1_ot.name || 'Thời Kỳ Cựu Ước'}</div>
              <div class="metaphor-epoch-sub">${metaphor.epoch_1_ot.phase_type || 'Hình Bóng & Lời Hứa Tiên Tri'}</div>
            </div>
          </div>
          <p class="metaphor-epoch-desc">${metaphor.epoch_1_ot.description}</p>
          <div class="metaphor-epoch-passages">${renderEpochPassages(metaphor.epoch_1_ot.passages)}</div>
        </div>

        <div class="metaphor-epoch-block era-incarnation">
          <div class="metaphor-epoch-head">
            <span class="era-step-circle">2</span>
            <div>
              <div class="metaphor-epoch-title"><i class="fa-solid fa-cross"></i> ${metaphor.epoch_2_incarnation.name || 'Thời Kỳ Giáng Trần'}</div>
              <div class="metaphor-epoch-sub">${metaphor.epoch_2_incarnation.phase_type || 'Nhập Thể, Thập Tự & Ứng Nghiệm'}</div>
            </div>
          </div>
          <p class="metaphor-epoch-desc">${metaphor.epoch_2_incarnation.description}</p>
          <div class="metaphor-epoch-passages">${renderEpochPassages(metaphor.epoch_2_incarnation.passages)}</div>
        </div>

        <div class="metaphor-epoch-block era-parousia">
          <div class="metaphor-epoch-head">
            <span class="era-step-circle">3</span>
            <div>
              <div class="metaphor-epoch-title"><i class="fa-solid fa-crown"></i> ${metaphor.epoch_3_parousia.name || 'Thời Kỳ Tái Lâm'}</div>
              <div class="metaphor-epoch-sub">${metaphor.epoch_3_parousia.phase_type || 'Vinh Hiển Đời Đời & Hoàn Tất'}</div>
            </div>
          </div>
          <p class="metaphor-epoch-desc">${metaphor.epoch_3_parousia.description}</p>
          <div class="metaphor-epoch-passages">${renderEpochPassages(metaphor.epoch_3_parousia.passages)}</div>
        </div>
      </div>
    ` : `
        <div class="metaphor-section">
          <div class="metaphor-section-label">
            <i class="fa-solid fa-scroll"></i> Hình Bóng Cựu Ước (Old Testament Shadow)
          </div>
          <p style="color: var(--text-secondary); line-height: 1.7;">${metaphor.ot_shadow || ''}</p>
        </div>

        <div class="metaphor-section">
          <div class="metaphor-section-label">
            <i class="fa-solid fa-sun"></i> Ứng Nghiệm Tân Ước (New Testament Fulfillment)
          </div>
          <p style="color: var(--text-secondary); line-height: 1.7;">${metaphor.nt_fulfillment || ''}</p>
        </div>
    `;

    return `
      <div class="metaphor-card animate-fade-in">
        <div class="metaphor-card-top-bar">
          <h4 class="metaphor-card-title">
            <i class="fa-solid ${metaphor.icon || 'fa-dove'}"></i>
            <span>${metaphor.title_vi}</span>
          </h4>
          <button type="button" class="btn-trace-imagery-whole-bible" data-metaphor-id="${metaphor.id}" data-imagery-q="${primaryKeyword.replace(/"/g, '&quot;')}">
            <i class="fa-solid fa-magnifying-glass-chart"></i> Truy Xuất Toàn Bộ Kinh Thánh
          </button>
        </div>
        <span class="banner-badge" style="margin-bottom: 0.75rem; display: inline-block;">
          Phân loại: ${metaphor.symbol_category}
        </span>

        <div class="metaphor-section">
          <div class="metaphor-section-label">
            <i class="fa-solid fa-cross"></i> Ý Nghĩa Thần Học Cốt Lõi
          </div>
          <p style="color: var(--text-primary); line-height: 1.7;">${metaphor.theological_meaning}</p>
        </div>

        <div class="metaphor-section">
          <div class="metaphor-section-label">
            <i class="fa-solid fa-layer-group"></i> Đối Chiếu Xuyên Suốt 3 Thời Kỳ (Cựu Ước → Giáng Trần → Tái Lâm)
          </div>
          ${epochsHTML}
        </div>

        <div class="metaphor-section">
          <div class="metaphor-section-label">
            <i class="fa-solid fa-triangle-exclamation"></i> Lưu Ý Giải Kinh (Hermeneutics Note)
          </div>
          <p style="color: var(--accent-gold-light); font-style: italic; font-size: 0.88rem;">${metaphor.hermeneutical_notes}</p>
        </div>

        <div class="metaphor-section">
          <div class="metaphor-section-label">
            <i class="fa-solid fa-book-open"></i> Các Phân Đoạn Trọng Tâm
          </div>
          <div style="margin-top: 0.4rem;">${keyPassagesHTML}</div>
        </div>
      </div>
    `;
  }

  // Render Genre & Historical Context Guide
  renderGenreGuideHTML(genreId, bookMetadata = null) {
    const genre = this.getGenreGuide(genreId);
    if (!genre) return '<p>Chưa có dữ liệu thể loại.</p>';

    const principlesList = genre.hermeneutical_principles.map(p =>
      `<li style="margin-bottom: 0.5rem; line-height: 1.6;">${p}</li>`
    ).join('');

    let bookContextHTML = '';
    const bookId = ((bookMetadata && (bookMetadata.id || bookMetadata.book_id)) || '').toUpperCase();
    const epCtx = this.getEpistleContext(bookId);

    if (epCtx) {
      const problemsList = (epCtx.core_problems || []).map(prob =>
        `<li style="margin-bottom: 0.45rem; line-height: 1.6;">${prob}</li>`
      ).join('');

      bookContextHTML = `
        <div class="epistle-context-dossier metaphor-card" style="border-color: var(--border-medium); border-left: 4px solid var(--accent-gold); margin-bottom: 1.25rem; background: var(--bg-card); padding: 1.15rem 1.35rem;">
          <!-- Dossier Header -->
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.75rem; margin-bottom: 1rem; flex-wrap: wrap; gap: 0.5rem;">
            <h4 style="font-family: var(--font-brand); color: var(--accent-gold); margin: 0; font-size: 1.22rem; display: flex; align-items: center; gap: 0.5rem;">
              <i class="fa-solid fa-scroll" style="color: var(--accent-gold);"></i> Bối Cảnh Thư Tín: ${bookMetadata.name_vi}
            </h4>
            <span style="font-size: 0.74rem; padding: 0.2rem 0.6rem; border-radius: 999px; background: rgba(37, 99, 235, 0.15); color: #60a5fa; border: 1px solid rgba(37, 99, 235, 0.3); font-weight: 700; display: inline-flex; align-items: center; gap: 0.35rem;">
              <i class="fa-solid fa-envelope-open-text"></i> THƯ TÍN TÂN ƯỚC
            </span>
          </div>

          <!-- Key Badges Grid: Tác Giả, Người Nhận, Vị Trí, Niên Đại -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.75rem; margin-bottom: 1.15rem;">
            <div style="background: rgba(255,255,255,0.025); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 0.65rem 0.85rem;">
              <span style="font-size: 0.74rem; color: var(--text-muted); text-transform: uppercase; display: block; margin-bottom: 0.2rem;">
                <i class="fa-solid fa-crown" style="color: var(--accent-gold);"></i> Tác Giả Tối Thượng
              </span>
              <strong style="font-size: 0.88rem; color: var(--accent-gold-light);">Đức Chúa Trời</strong>
              <span style="font-size: 0.75rem; color: var(--text-muted); display: block;">(Thánh Linh soi dẫn — 2 Ti-mô-thê 3:16)</span>
            </div>

            <div style="background: rgba(255,255,255,0.025); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 0.65rem 0.85rem;">
              <span style="font-size: 0.74rem; color: var(--text-muted); text-transform: uppercase; display: block; margin-bottom: 0.2rem;">
                <i class="fa-solid fa-pen-nib" style="color: var(--accent-gold);"></i> Thư ai viết (Trước giả)?
              </span>
              <strong style="font-size: 0.88rem; color: var(--text-primary);">${epCtx.author_human}</strong>
              <span style="font-size: 0.75rem; color: var(--text-muted); display: block;">${epCtx.date_and_place}</span>
            </div>

            <div style="background: rgba(255,255,255,0.025); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 0.65rem 0.85rem;">
              <span style="font-size: 0.74rem; color: var(--text-muted); text-transform: uppercase; display: block; margin-bottom: 0.2rem;">
                <i class="fa-solid fa-users" style="color: var(--accent-gold);"></i> Viết cho ai?
              </span>
              <strong style="font-size: 0.88rem; color: var(--text-primary);">${epCtx.recipient}</strong>
            </div>

            <div style="background: rgba(255,255,255,0.025); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 0.65rem 0.85rem;">
              <span style="font-size: 0.74rem; color: var(--text-muted); text-transform: uppercase; display: block; margin-bottom: 0.2rem;">
                <i class="fa-solid fa-location-dot" style="color: #ef4444;"></i> Hội Thánh ở đâu?
              </span>
              <strong style="font-size: 0.88rem; color: var(--text-primary);">${epCtx.location_short}</strong>
            </div>
          </div>

          <!-- Section 1: Hoàn cảnh trước giả khi viết -->
          <div class="epistle-section" style="margin-bottom: 0.9rem; padding: 0.75rem 0.95rem; background: rgba(255,255,255,0.02); border-radius: 6px; border-left: 3px solid var(--accent-gold);">
            <div style="color: var(--accent-gold); font-size: 0.85rem; font-weight: 700; margin-bottom: 0.3rem; display: flex; align-items: center; gap: 0.45rem;">
              <i class="fa-solid fa-feather-pointed"></i> 1. Hoàn Cảnh Trước Giả Khi Viết Thư:
            </div>
            <p style="font-size: 0.88rem; line-height: 1.65; color: var(--text-secondary); margin: 0;">
              ${epCtx.author_context}
            </p>
          </div>

          <!-- Section 2: Vị trí địa lý & Địa danh Hội Thánh -->
          <div class="epistle-section" style="margin-bottom: 0.9rem; padding: 0.75rem 0.95rem; background: rgba(255,255,255,0.02); border-radius: 6px; border-left: 3px solid #38bdf8;">
            <div style="color: #38bdf8; font-size: 0.85rem; font-weight: 700; margin-bottom: 0.3rem; display: flex; align-items: center; gap: 0.45rem;">
              <i class="fa-solid fa-map-location-dot"></i> 2. Vị Trí Địa Lý & Địa Danh Hội Thánh:
            </div>
            <p style="font-size: 0.88rem; line-height: 1.65; color: var(--text-secondary); margin: 0;">
              ${epCtx.location}
            </p>
          </div>

          <!-- Section 3: Bối cảnh chính trị - xã hội -->
          <div class="epistle-section" style="margin-bottom: 0.9rem; padding: 0.75rem 0.95rem; background: rgba(255,255,255,0.02); border-radius: 6px; border-left: 3px solid #a855f7;">
            <div style="color: #c084fc; font-size: 0.85rem; font-weight: 700; margin-bottom: 0.3rem; display: flex; align-items: center; gap: 0.45rem;">
              <i class="fa-solid fa-landmark-dome"></i> 3. Bối Cảnh Chính Trị - Xã Hội Thời Bấy Giờ:
            </div>
            <p style="font-size: 0.88rem; line-height: 1.65; color: var(--text-secondary); margin: 0;">
              ${epCtx.political_context}
            </p>
          </div>

          <!-- Section 4: Tình hình Hội Thánh lúc bấy giờ -->
          <div class="epistle-section" style="margin-bottom: 0.9rem; padding: 0.75rem 0.95rem; background: rgba(255,255,255,0.02); border-radius: 6px; border-left: 3px solid #f59e0b;">
            <div style="color: #fbbf24; font-size: 0.85rem; font-weight: 700; margin-bottom: 0.3rem; display: flex; align-items: center; gap: 0.45rem;">
              <i class="fa-solid fa-church"></i> 4. Tình Hình Đời Sống & Đức Tin Hội Thánh:
            </div>
            <p style="font-size: 0.88rem; line-height: 1.65; color: var(--text-secondary); margin: 0;">
              ${epCtx.church_situation}
            </p>
          </div>

          <!-- Section 5: Tại sao viết thư & Nan đề cốt lõi là gì? -->
          <div class="epistle-section" style="margin-bottom: 0.9rem; background: rgba(239, 68, 68, 0.06); border: 1px solid rgba(239, 68, 68, 0.25); border-left: 4px solid #ef4444; border-radius: 8px; padding: 0.85rem 1rem;">
            <div style="color: #fca5a5; font-size: 0.88rem; margin-bottom: 0.45rem; display: flex; align-items: center; gap: 0.45rem; font-weight: 700;">
              <i class="fa-solid fa-triangle-exclamation" style="color: #ef4444;"></i> 5. Tại Sao Viết Thư & Nan Đề Cốt Lõi Là Gì?
            </div>
            <p style="font-size: 0.88rem; line-height: 1.65; color: var(--text-primary); margin-bottom: 0.55rem;">
              <strong>Lý do thôi thúc cấp bách:</strong> ${epCtx.why_written}
            </p>
            <div style="font-weight: 700; color: #fca5a5; font-size: 0.82rem; margin-bottom: 0.35rem;">Các nan đề then chốt:</div>
            <ul style="margin: 0; padding-left: 1.25rem; font-size: 0.86rem; color: var(--text-secondary); line-height: 1.6;">
              ${problemsList}
            </ul>
          </div>

          <!-- Section 6: Giải pháp & Sứ điệp trọng tâm của Sứ đồ -->
          <div class="epistle-section" style="background: rgba(16, 185, 129, 0.06); border: 1px solid rgba(16, 185, 129, 0.25); border-left: 4px solid #10b981; border-radius: 8px; padding: 0.85rem 1rem;">
            <div style="color: #6ee7b7; font-size: 0.88rem; margin-bottom: 0.45rem; display: flex; align-items: center; gap: 0.45rem; font-weight: 700;">
              <i class="fa-solid fa-shield-halved" style="color: #10b981;"></i> 6. Sứ Điệp Giải Pháp Thần Học & Mục Vụ Của Sứ Đồ:
            </div>
            <p style="font-size: 0.88rem; line-height: 1.65; color: var(--text-primary); margin: 0;">
              ${epCtx.solution_and_message}
            </p>
          </div>
        </div>
      `;
    } else if (bookMetadata) {
      bookContextHTML = `
        <div class="metaphor-card" style="border-color: var(--border-medium); margin-bottom: 1rem;">
          <h4 style="font-family: var(--font-brand); color: var(--accent-gold); margin-bottom: 0.65rem; display: flex; align-items: center; gap: 0.5rem;">
            <i class="fa-solid fa-book-bookmark"></i> Bối Cảnh Sách: ${bookMetadata.name_vi}
          </h4>
          <p style="font-size: 0.88rem; margin-bottom: 0.35rem; color: var(--accent-gold-light);">
            <strong>Tác Giả Tối Thượng:</strong> Đức Chúa Trời (Thánh Linh soi dẫn — 2 Ti-mô-thê 3:16)
          </p>
          <p style="font-size: 0.88rem; margin-bottom: 0.35rem;">
            <strong>Trước giả (Người được cảm thúc chép lại):</strong> ${bookMetadata.author}
          </p>
          <p style="font-size: 0.88rem; margin-bottom: 0.35rem;"><strong>Niên đại:</strong> ${bookMetadata.date_written}</p>
          <p style="font-size: 0.88rem; margin-bottom: 0.35rem;"><strong>Chủ đề:</strong> ${bookMetadata.theme}</p>
          <p style="font-size: 0.88rem;"><strong>Bối cảnh lịch sử & địa lý:</strong> ${bookMetadata.historical_context}</p>
        </div>
      `;
    }

    return `
      <div class="genre-guide-container animate-fade-in">
        ${this.renderThreeEraRuleBanner()}
        ${bookContextHTML}

        <div class="metaphor-card" style="border-left: 4px solid ${genre.color};">
          <h4 class="metaphor-card-title" style="display: flex; align-items: center; gap: 0.65rem; color: var(--accent-gold-light); font-family: var(--font-brand); font-size: 1.15rem; margin-bottom: 0.75rem;">
            <i class="fa-solid ${genre.icon}" style="color: ${genre.color}; font-size: 1.3rem;"></i>
            <span>Quy Chuẩn Giải Kinh: <span style="color: ${genre.color}; font-weight: 700;">Thể Loại ${genre.name_vi}</span></span>
          </h4>
          <p style="font-size: 0.92rem; color: var(--text-secondary); margin-bottom: 1rem; line-height: 1.6;">
            ${genre.core_definition}
          </p>

          <div class="metaphor-section-label" style="color: var(--accent-gold); font-size: 0.88rem; font-weight: 700; margin-top: 0.85rem; margin-bottom: 0.4rem; display: flex; align-items: center; gap: 0.4rem;">
            <i class="fa-solid fa-compass" style="color: ${genre.color};"></i> Các Nguyên Tắc Giải Nghĩa Cốt Lõi:
          </div>
          <ul style="padding-left: 1.25rem; font-size: 0.88rem; color: var(--text-primary); margin-top: 0.4rem; line-height: 1.6;">
            ${principlesList}
          </ul>

          <div class="metaphor-section" style="margin-top: 1.25rem; padding: 0.9rem 1.15rem; background: rgba(217, 119, 6, 0.08); border-radius: 8px; border: 1px solid var(--border-subtle); border-left: 4px solid var(--accent-gold);">
            <div style="font-weight: 700; color: var(--accent-gold-light); font-size: 0.82rem; text-transform: uppercase; display: flex; align-items: center; gap: 0.45rem; margin-bottom: 0.35rem;">
              <i class="fa-solid fa-triangle-exclamation"></i> Cạm Bẫy Giải Kinh Cần Tránh:
            </div>
            <p style="font-size: 0.88rem; color: var(--text-secondary); line-height: 1.6; margin: 0;">
              ${genre.common_pitfalls}
            </p>
          </div>
        </div>
      </div>
    `;
  }
}

export const hermeneuticsEngine = new HermeneuticsEngine();
