/* ==========================================================================
   LOGOS MULTIVERSE - VERSE SHARE ENGINE (v5.4.3)
   Chia sẻ câu Kinh Thánh bất kỳ (Văn bản trích dẫn + Deep Link chuẩn)
   ra đa nền tảng: Facebook, Zalo, Messenger, Telegram, Threads, X, WhatsApp,
   Email & Web Share API gốc trên điện thoại.
   Hỗ trợ thanh nổi Chia Sẻ & Copy tức thì khi người dùng bôi đen bất kỳ
   câu Kinh Thánh nào (luôn kèm đường link web ngay dưới câu chia sẻ).
   ========================================================================== */

import { state, ALL_TRANSLATIONS } from './state.js';
import { bibleEngine } from './bible-engine.js';

export const CANONICAL_SITE_URL = 'https://kinhthanhlogos.vercel.app';
export const MAX_SHARE_VERSE_SPAN = 10;

/**
 * Xác định origin chuẩn để dựng link chia sẻ.
 * Khi chạy local/file:// sẽ tự chuyển về tên miền chính thức kinhthanhlogos.vercel.app
 * để người nhận luôn mở được câu Kinh Thánh.
 */
export function resolveShareOrigin(baseUrl = null) {
  if (baseUrl && typeof baseUrl === 'string') {
    return baseUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, origin } = window.location;
    const isLocal =
      protocol === 'file:' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '';
    if (!isLocal && origin && /^https?:\/\//i.test(origin)) {
      return origin.replace(/\/+$/, '');
    }
  }
  return CANONICAL_SITE_URL;
}

/**
 * Dựng đường dẫn sâu (SPA Deep Link) mở thẳng câu & bản dịch tương ứng.
 */
export function buildVerseDeepLink({
  bookId,
  chapter,
  verseStart,
  versionCode = 'BTT',
  baseUrl = null
}) {
  const origin = resolveShareOrigin(baseUrl);
  const b = String(bookId || 'JHN').trim().toUpperCase();
  const c = Math.max(1, parseInt(chapter, 10) || 1);
  const v = Math.max(1, parseInt(verseStart, 10) || 1);
  const ver = String(versionCode || 'BTT').trim().toUpperCase();
  const verQuery = ver && ver !== 'INTERLINEAR' ? `?v=${encodeURIComponent(ver)}` : '';
  return `${origin}/#bible/${encodeURIComponent(b)}/${c}/${v}${verQuery}`;
}

/**
 * Dựng chuỗi địa chỉ trích dẫn chuẩn tiếng Việt (VD: "Giăng 3:16 (BTT)" hoặc "Giăng 3:16–18 (BTT)").
 */
export function formatVerseCitation({
  bookName,
  chapter,
  verseStart,
  verseEnd = null,
  versionCode = 'BTT'
}) {
  const bName = String(bookName || '').trim() || 'Kinh Thánh';
  const c = Math.max(1, parseInt(chapter, 10) || 1);
  const v1 = Math.max(1, parseInt(verseStart, 10) || 1);
  const v2 = Math.max(v1, parseInt(verseEnd, 10) || v1);
  const ver = String(versionCode || 'BTT').trim().toUpperCase();
  const vPart = v2 > v1 ? `${v1}–${v2}` : `${v1}`;
  return `${bName} ${c}:${vPart} (${ver})`;
}

/**
 * Làm sạch đoạn văn bản người dùng vừa bôi đen (bỏ số câu thừa ở đầu nếu kéo qua cột số).
 */
export function normalizeSelectedExcerpt(rawText = '') {
  return String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .replace(/^\d+\s+/, '')
    .trim();
}

/**
 * Định dạng trọn gói văn bản chia sẻ (trích dẫn + địa chỉ + link web ở ngay phía dưới).
 */
export function formatSharePayload({
  bookName,
  bookId,
  chapter,
  verseStart,
  verseEnd = null,
  versionCode = 'BTT',
  verses = [],
  customSelectedText = '',
  includeLink = true,
  baseUrl = null
}) {
  const v1 = Math.max(1, parseInt(verseStart, 10) || 1);
  const v2 = Math.max(v1, parseInt(verseEnd, 10) || v1);
  const citation = formatVerseCitation({
    bookName,
    chapter,
    verseStart: v1,
    verseEnd: v2,
    versionCode
  });
  const url = buildVerseDeepLink({
    bookId,
    chapter,
    verseStart: v1,
    versionCode,
    baseUrl
  });

  const cleanSelected = normalizeSelectedExcerpt(customSelectedText);
  const cleanVerses = (Array.isArray(verses) ? verses : [])
    .map(item => ({
      verse_num: parseInt(item.verse_num, 10) || v1,
      text: String(item.text || '').replace(/\s+/g, ' ').trim()
    }))
    .filter(item => item.text.length > 0);

  let bodyQuote = '';
  if (cleanSelected && v2 === v1) {
    const alreadyQuoted = /^[“"«].*[”"»]$/.test(cleanSelected);
    bodyQuote = alreadyQuoted ? cleanSelected : `“${cleanSelected}”`;
  } else if (cleanVerses.length === 1) {
    const rawSingle = cleanVerses[0].text;
    const alreadyQuoted = /^[“"«].*[”"»]$/.test(rawSingle);
    bodyQuote = alreadyQuoted ? rawSingle : `“${rawSingle}”`;
  } else if (cleanVerses.length > 1) {
    const joined = cleanVerses.map(v => `${v.verse_num} ${v.text}`).join('\n');
    bodyQuote = joined;
  } else if (cleanSelected) {
    const alreadyQuoted = /^[“"«].*[”"»]$/.test(cleanSelected);
    bodyQuote = alreadyQuoted ? cleanSelected : `“${cleanSelected}”`;
  } else {
    bodyQuote = `Đọc Lời Chúa tại ${citation}`;
  }

  const quoteOnly = `${bodyQuote}\n— ${citation}`;
  const text = includeLink ? `${quoteOnly}\n${url}` : quoteOnly;
  const title = `Lời Chúa — ${citation}`;

  return {
    title,
    citation,
    quoteOnly,
    text,
    url,
    includeLink: Boolean(includeLink)
  };
}

/**
 * Tạo danh sách URL chia sẻ chuẩn cho từng nền tảng mạng xã hội & nhắn tin.
 * Mọi nền tảng đều nhận câu Kinh Thánh kèm đường link web ngay bên dưới.
 */
export function buildPlatformShareUrls(payload, isMobile = false) {
  const text = payload?.text || '';
  const quoteOnly = payload?.quoteOnly || text;
  const citation = payload?.citation || 'Kinh Thánh Logos';
  const url = payload?.url || CANONICAL_SITE_URL;
  const shareBodyForLinkPlatforms = payload?.includeLink ? quoteOnly : text;

  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(quoteOnly)}`,
    zalo: isMobile ? 'https://zalo.me/' : 'https://chat.zalo.me/',
    messenger: isMobile
      ? `fb-messenger://share/?link=${encodeURIComponent(url)}`
      : 'https://www.messenger.com/',
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareBodyForLinkPlatforms)}`,
    threads: `https://www.threads.net/intent/post?text=${encodeURIComponent(text)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareBodyForLinkPlatforms)}&url=${encodeURIComponent(url)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`,
    email: `mailto:?subject=${encodeURIComponent(`Lời Chúa: ${citation}`)}&body=${encodeURIComponent(text)}`
  };
}

/**
 * Sao chép chuỗi vào clipboard kèm fallback textarea an toàn cho trình duyệt cũ/HTTP.
 */
export async function copyTextSafe(text) {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    // Fallback below
  }

  try {
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    }
  } catch (err) {
    console.warn('Clipboard fallback failed:', err);
  }
  return false;
}

class VerseShareEngine {
  constructor() {
    this.initialized = false;
    this.onToast = null;
    this.getPassageContext = null;
    this.selectionTimer = null;
    this.activeSelectionCtx = null;
    this.session = {
      bookId: 'JHN',
      bookName: 'Giăng',
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
      maxVerse: 36,
      versionCode: 'BTT',
      includeLink: true,
      customSelectedText: '',
      fallbackText: '',
      passage: null
    };
  }

  init({ onToast = null, getPassageContext = null } = {}) {
    this.onToast = typeof onToast === 'function' ? onToast : null;
    this.getPassageContext = typeof getPassageContext === 'function' ? getPassageContext : null;
    if (this.initialized) return;
    this.initialized = true;
    this.bindModalEvents();
    this.bindSelectionToolbarEvents();
  }

  notify(message, type = 'success') {
    if (this.onToast) {
      this.onToast(message, type);
    }
  }

  isMobileViewport() {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= 991 || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
  }

  getActivePassageContext() {
    if (this.getPassageContext) {
      const ctx = this.getPassageContext();
      if (ctx) return ctx;
    }
    return {
      bookId: state.currentBook || 'JHN',
      chapter: state.currentChapter || 1,
      verseStart: state.currentVerse || 1,
      versionCode: state.primaryVersion || 'BTT'
    };
  }

  /**
   * Phát hiện ngữ cảnh câu Kinh Thánh khi người dùng bôi đen văn bản trên trang.
   */
  extractSelectionContext() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

    const rawSelected = sel.toString().trim();
    if (rawSelected.length < 2) return null;

    const range = sel.getRangeAt(0);
    const getEl = (node) => (node && node.nodeType === 1 ? node : node?.parentElement || null);
    const startEl = getEl(range.startContainer);
    const endEl = getEl(range.endContainer);
    const commonEl = getEl(range.commonAncestorContainer);
    if (!startEl || !endEl) return null;

    // Không bật thanh bôi đen bên trong các ô nhập liệu hoặc bên trong chính hộp thoại chia sẻ
    if (
      startEl.closest('input, textarea, select, [contenteditable="true"], #verse-share-modal, #verse-selection-toolbar') ||
      endEl.closest('input, textarea, select, [contenteditable="true"], #verse-share-modal, #verse-selection-toolbar')
    ) {
      return null;
    }

    const baseCtx = this.getActivePassageContext();
    let bookId = baseCtx.bookId || state.currentBook || 'JHN';
    let chapter = parseInt(baseCtx.chapter || state.currentChapter, 10) || 1;
    let verseStart = parseInt(baseCtx.verseStart || state.currentVerse, 10) || 1;
    let verseEnd = verseStart;
    let versionCode = baseCtx.versionCode || state.primaryVersion || 'BTT';
    let matched = false;

    // 1. Màn hình đọc chính (#focus-reader hoặc #portal-reader-chapter-container): .verse-item
    const startVerseItem = startEl.closest('.verse-item');
    const endVerseItem = endEl.closest('.verse-item');
    if (startVerseItem || endVerseItem) {
      matched = true;
      const v1 = parseInt((startVerseItem || endVerseItem)?.dataset?.verse, 10) || verseStart;
      const v2 = parseInt((endVerseItem || startVerseItem)?.dataset?.verse, 10) || v1;
      verseStart = Math.min(v1, v2);
      verseEnd = Math.min(verseStart + MAX_SHARE_VERSE_SPAN - 1, Math.max(v1, v2));
      const shareBtn = (startVerseItem || endVerseItem)?.querySelector('.verse-share-inline-btn');
      if (shareBtn?.dataset?.book) bookId = shareBtn.dataset.book;
      if (shareBtn?.dataset?.ch) chapter = parseInt(shareBtn.dataset.ch, 10) || chapter;
      const textSpan = (startVerseItem || endVerseItem)?.querySelector('.verse-text');
      if (textSpan?.dataset?.versionCode) versionCode = textSpan.dataset.versionCode;
    }

    // 2. Chế độ đối chiếu trực tiếp: .verse-compare-card / .compare-trans-row
    if (!matched) {
      const startCompare = startEl.closest('.verse-compare-card');
      const endCompare = endEl.closest('.verse-compare-card');
      if (startCompare || endCompare) {
        matched = true;
        const v1 = parseInt((startCompare || endCompare)?.dataset?.verse, 10) || verseStart;
        const v2 = parseInt((endCompare || startCompare)?.dataset?.verse, 10) || v1;
        verseStart = Math.min(v1, v2);
        verseEnd = Math.min(verseStart + MAX_SHARE_VERSE_SPAN - 1, Math.max(v1, v2));
        const row = startEl.closest('.compare-trans-row') || endEl.closest('.compare-trans-row');
        if (row?.dataset?.vid) versionCode = row.dataset.vid;
      }
    }

    // 3. Thẻ bản dịch trong bảng Đối Chiếu (#drawer-body .parallel-verse-card)
    if (!matched) {
      const parallelCard = startEl.closest('.parallel-verse-card') || endEl.closest('.parallel-verse-card');
      if (parallelCard) {
        matched = true;
        verseStart = state.currentVerse || verseStart;
        verseEnd = verseStart;
        if (parallelCard.dataset?.version && parallelCard.dataset.version !== 'INTERLINEAR') {
          versionCode = parallelCard.dataset.version;
        }
      }
    }

    // 4. Cửa sổ đọc Popout (#popout-reader-body .popout-verse-item)
    if (!matched) {
      const startPop = startEl.closest('.popout-verse-item');
      const endPop = endEl.closest('.popout-verse-item');
      if (startPop || endPop) {
        matched = true;
        const popModal = document.getElementById('popout-reader-modal');
        if (popModal?.dataset?.currentBook) bookId = popModal.dataset.currentBook;
        if (popModal?.dataset?.currentChapter) chapter = parseInt(popModal.dataset.currentChapter, 10) || chapter;
        if (popModal?.dataset?.currentVersion && popModal.dataset.currentVersion !== 'INTERLINEAR') {
          versionCode = popModal.dataset.currentVersion;
        }
        const v1 = parseInt((startPop || endPop)?.dataset?.verse, 10) || verseStart;
        const v2 = parseInt((endPop || startPop)?.dataset?.verse, 10) || v1;
        verseStart = Math.min(v1, v2);
        verseEnd = Math.min(verseStart + MAX_SHARE_VERSE_SPAN - 1, Math.max(v1, v2));
      }
    }

    // 5. Câu Gốc Hôm Nay trên Cổng Tĩnh Nguyện (#portal-devotion-verse-box)
    if (!matched) {
      const devotionBox = startEl.closest('#portal-devotion-verse-box') || endEl.closest('#portal-devotion-verse-box') || commonEl?.closest?.('#portal-devotion-verse-box');
      if (devotionBox) {
        matched = true;
        const refLink = devotionBox.querySelector('.devotion-ref-tag');
        if (refLink?.dataset?.book) bookId = refLink.dataset.book;
        if (refLink?.dataset?.ch) chapter = parseInt(refLink.dataset.ch, 10) || chapter;
        if (refLink?.dataset?.v) {
          verseStart = parseInt(refLink.dataset.v, 10) || verseStart;
          verseEnd = verseStart;
        }
      }
    }

    if (!matched) return null;

    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;

    const bookObj = bibleEngine.getBookById(bookId);
    const cleanedExcerpt = normalizeSelectedExcerpt(rawSelected);
    if (!cleanedExcerpt) return null;

    return {
      bookId: String(bookId).toUpperCase(),
      bookName: bookObj ? bookObj.name_vi : String(bookId).toUpperCase(),
      chapter,
      verseStart,
      verseEnd,
      versionCode: String(versionCode || 'BTT').toUpperCase(),
      selectedText: cleanedExcerpt,
      rect
    };
  }

  showSelectionToolbar(ctx) {
    const bar = document.getElementById('verse-selection-toolbar');
    if (!bar || !ctx || !ctx.rect) return;

    this.activeSelectionCtx = ctx;
    const refTag = document.getElementById('vst-ref-label');
    if (refTag) {
      const vPart = ctx.verseEnd > ctx.verseStart ? `${ctx.verseStart}–${ctx.verseEnd}` : `${ctx.verseStart}`;
      refTag.textContent = `${ctx.bookName} ${ctx.chapter}:${vPart}`;
    }

    bar.classList.remove('hidden');

    // Tính vị trí nổi ngay phía trên đoạn bôi đen (lật xuống dưới nếu sát mép trên)
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const barW = bar.offsetWidth || 220;
    const barH = bar.offsetHeight || 40;
    const margin = 10;

    let left = Math.round(ctx.rect.left + ctx.rect.width / 2 - barW / 2);
    if (left < margin) left = margin;
    if (left + barW > vw - margin) left = vw - barW - margin;

    let top = Math.round(ctx.rect.top - barH - 10);
    let flipped = false;
    if (top < 58) {
      top = Math.round(ctx.rect.bottom + 10);
      flipped = true;
    }
    if (top + barH > vh - margin) {
      top = Math.max(margin, vh - barH - margin);
    }

    bar.style.left = `${left}px`;
    bar.style.top = `${top}px`;
    bar.classList.toggle('vst-flipped', flipped);
  }

  hideSelectionToolbar() {
    const bar = document.getElementById('verse-selection-toolbar');
    if (bar) bar.classList.add('hidden');
    this.activeSelectionCtx = null;
  }

  scheduleSelectionCheck(delayMs = 80) {
    clearTimeout(this.selectionTimer);
    this.selectionTimer = setTimeout(() => {
      const ctx = this.extractSelectionContext();
      if (ctx) {
        this.showSelectionToolbar(ctx);
      } else {
        this.hideSelectionToolbar();
      }
    }, delayMs);
  }

  bindSelectionToolbarEvents() {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('verse-selection-toolbar');
    if (!bar) return;

    // Giữ nguyên vùng bôi đen khi người dùng bấm nút trên thanh nổi
    bar.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    bar.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    // Nút Copy tức thì: chép đoạn bôi đen + địa chỉ + link web ở ngay bên dưới
    document.getElementById('vst-copy-btn')?.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ctx = this.activeSelectionCtx || this.extractSelectionContext();
      if (!ctx) return;

      const payload = formatSharePayload({
        bookName: ctx.bookName,
        bookId: ctx.bookId,
        chapter: ctx.chapter,
        verseStart: ctx.verseStart,
        verseEnd: ctx.verseEnd,
        versionCode: ctx.versionCode,
        customSelectedText: ctx.selectedText,
        includeLink: true
      });
      const ok = await copyTextSafe(payload.text);
      this.notify(
        ok ? `Đã sao chép ${payload.citation} kèm link web!` : 'Không thể truy cập bộ nhớ tạm.',
        ok ? 'success' : 'warning'
      );
      this.hideSelectionToolbar();
      try { window.getSelection()?.removeAllRanges(); } catch (err) {}
    });

    // Nút Chia Sẻ: mở hộp thoại chọn nền tảng kèm sẵn câu bôi đen + link web ở dưới
    document.getElementById('vst-share-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ctx = this.activeSelectionCtx || this.extractSelectionContext();
      if (!ctx) return;
      this.hideSelectionToolbar();
      this.openShareModal({
        bookId: ctx.bookId,
        chapter: ctx.chapter,
        verseStart: ctx.verseStart,
        verseEnd: ctx.verseEnd,
        versionCode: ctx.versionCode,
        selectedText: ctx.selectedText,
        fallbackText: ctx.selectedText
      });
    });

    // Theo dõi bôi đen trên cả chuột (Desktop), cảm ứng (Mobile) và bàn phím
    document.addEventListener('mouseup', (e) => {
      if (e.target?.closest?.('#verse-selection-toolbar')) return;
      this.scheduleSelectionCheck(30);
    });
    document.addEventListener('touchend', (e) => {
      if (e.target?.closest?.('#verse-selection-toolbar')) return;
      this.scheduleSelectionCheck(160);
    });
    document.addEventListener('keyup', (e) => {
      if (e.key === 'Escape') {
        this.hideSelectionToolbar();
        return;
      }
      if (e.shiftKey || e.key.startsWith('Arrow')) {
        this.scheduleSelectionCheck(60);
      }
    });
    document.addEventListener('selectionchange', () => {
      this.scheduleSelectionCheck(140);
    });

    // Ẩn thanh nổi khi cuộn trang hoặc nhấp ra ngoài
    window.addEventListener('scroll', () => {
      if (this.activeSelectionCtx) this.hideSelectionToolbar();
    }, { passive: true });
    document.addEventListener('mousedown', (e) => {
      if (!e.target?.closest?.('#verse-selection-toolbar')) {
        const sel = window.getSelection?.();
        if (!sel || sel.isCollapsed) this.hideSelectionToolbar();
      }
    });
  }

  /**
   * Mở hộp thoại chia sẻ cho bất kỳ câu / dải câu Kinh Thánh nào.
   */
  async openShareModal({
    bookId,
    chapter,
    verseStart = 1,
    verseEnd = null,
    versionCode = null,
    selectedText = '',
    fallbackText = ''
  } = {}) {
    const modal = document.getElementById('verse-share-modal');
    if (!modal) return;

    this.hideSelectionToolbar();

    const targetBook = String(bookId || state.currentBook || 'JHN').toUpperCase();
    const targetCh = Math.max(1, parseInt(chapter, 10) || state.currentChapter || 1);
    const vStart = Math.max(1, parseInt(verseStart, 10) || state.currentVerse || 1);
    const vEndRaw = parseInt(verseEnd, 10) || vStart;
    const vEnd = Math.max(vStart, Math.min(vStart + MAX_SHARE_VERSE_SPAN - 1, vEndRaw));

    let targetVer = String(versionCode || state.primaryVersion || 'BTT').toUpperCase();
    if (targetVer === 'INTERLINEAR') targetVer = 'BTT';

    const bookObj = bibleEngine.getBookById(targetBook);
    this.session = {
      bookId: targetBook,
      bookName: bookObj ? bookObj.name_vi : targetBook,
      chapter: targetCh,
      verseStart: vStart,
      verseEnd: vEnd,
      maxVerse: Math.max(vEnd, 1),
      versionCode: targetVer,
      includeLink: true,
      customSelectedText: vEnd === vStart ? normalizeSelectedExcerpt(selectedText) : '',
      fallbackText: String(fallbackText || selectedText || '').trim(),
      passage: null
    };

    this.populateVersionSelect(targetVer);

    const linkToggle = document.getElementById('verse-share-include-link');
    if (linkToggle) linkToggle.checked = true;

    // Ẩn/hiện nút Web Share API gốc theo hỗ trợ của thiết bị
    const nativeBtn = document.getElementById('verse-share-native-btn');
    if (nativeBtn) {
      const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
      nativeBtn.classList.toggle('hidden', !supportsNativeShare);
    }

    modal.classList.remove('hidden');
    await this.loadSessionPassageAndRender();
  }

  closeShareModal() {
    document.getElementById('verse-share-modal')?.classList.add('hidden');
  }

  populateVersionSelect(selectedVersion) {
    const select = document.getElementById('verse-share-version-select');
    if (!select) return;
    const shareableVersions = ALL_TRANSLATIONS.filter(t => t.id !== 'INTERLINEAR');
    select.innerHTML = shareableVersions.map(t => {
      const label = `${t.id} — ${t.name}`;
      return `<option value="${t.id}" ${t.id === selectedVersion ? 'selected' : ''}>${label}</option>`;
    }).join('');
    if (!shareableVersions.some(t => t.id === selectedVersion)) {
      select.value = 'BTT';
      this.session.versionCode = 'BTT';
    } else {
      select.value = selectedVersion;
    }
  }

  async loadSessionPassageAndRender() {
    const previewEl = document.getElementById('verse-share-preview-text');
    if (previewEl && !this.session.passage) {
      previewEl.innerHTML = '<span class="verse-share-loading"><i class="fa-solid fa-spinner fa-spin"></i> Đang chuẩn bị nội dung câu Kinh Thánh...</span>';
    }

    const { bookId, chapter, versionCode } = this.session;
    try {
      const passage = await bibleEngine.loadPassage(bookId, chapter);
      if (versionCode && versionCode !== 'BTT') {
        await bibleEngine.ensurePassageTranslations(bookId, chapter, [versionCode]);
      }
      this.session.passage = passage;
      if (passage && Array.isArray(passage.verses) && passage.verses.length > 0) {
        const lastNum = passage.verses[passage.verses.length - 1].verse_num || passage.verses.length;
        this.session.maxVerse = Math.max(this.session.verseStart, lastNum);
        if (this.session.verseEnd > this.session.maxVerse) {
          this.session.verseEnd = this.session.maxVerse;
        }
      }
    } catch (err) {
      console.warn('VerseShare load passage warning:', err);
    }

    this.renderPreview();
  }

  collectSelectedVerses() {
    const { passage, bookId, chapter, verseStart, verseEnd, versionCode, fallbackText } = this.session;
    const bookObj = bibleEngine.getBookById(bookId) || { id: bookId, name_vi: this.session.bookName };

    if (passage && Array.isArray(passage.verses) && passage.verses.length > 0) {
      const matched = passage.verses.filter(v => v.verse_num >= verseStart && v.verse_num <= verseEnd);
      if (matched.length > 0) {
        return matched.map(v => {
          let rawText = '';
          if (v.translations && v.translations[versionCode]) {
            rawText = v.translations[versionCode];
          } else if (versionCode === 'BTT') {
            rawText = v.text_primary || '';
          } else {
            rawText = bibleEngine.generateVerseTranslation(v, versionCode, bookObj, chapter);
          }
          const clean = bibleEngine.cleanScriptureText(String(rawText || '').replace(/^\[.*?\]\s*/, ''), versionCode);
          return { verse_num: v.verse_num, text: clean };
        });
      }
    }

    if (fallbackText) {
      return [{ verse_num: verseStart, text: bibleEngine.cleanScriptureText(fallbackText, versionCode) }];
    }
    return [];
  }

  getCurrentPayload() {
    const verses = this.collectSelectedVerses();
    return formatSharePayload({
      bookName: this.session.bookName,
      bookId: this.session.bookId,
      chapter: this.session.chapter,
      verseStart: this.session.verseStart,
      verseEnd: this.session.verseEnd,
      versionCode: this.session.versionCode,
      verses,
      customSelectedText: this.session.customSelectedText,
      includeLink: this.session.includeLink
    });
  }

  renderPreview() {
    const payload = this.getCurrentPayload();
    const { verseStart, verseEnd, maxVerse, versionCode } = this.session;

    const badgeEl = document.getElementById('verse-share-ref-badge');
    if (badgeEl) badgeEl.textContent = payload.citation;

    const rangeLabelEl = document.getElementById('verse-share-range-label');
    if (rangeLabelEl) {
      rangeLabelEl.textContent = verseEnd > verseStart ? `Câu ${verseStart}–${verseEnd}` : `Câu ${verseStart}`;
    }

    const decBtn = document.getElementById('verse-share-range-dec');
    const incBtn = document.getElementById('verse-share-range-inc');
    const maxAllowedEnd = Math.min(maxVerse, verseStart + MAX_SHARE_VERSE_SPAN - 1);
    if (decBtn) decBtn.disabled = verseEnd <= verseStart;
    if (incBtn) incBtn.disabled = verseEnd >= maxAllowedEnd;

    const previewEl = document.getElementById('verse-share-preview-text');
    if (previewEl) {
      const isEthnic = bibleEngine.isEthnicVersion(versionCode);
      previewEl.classList.toggle('ethnic-script-text', isEthnic);
      previewEl.textContent = payload.quoteOnly;
    }

    const linkPreviewEl = document.getElementById('verse-share-link-preview');
    if (linkPreviewEl) {
      linkPreviewEl.textContent = payload.url;
      linkPreviewEl.classList.toggle('hidden', !this.session.includeLink);
    }
  }

  async shareToPlatform(platform) {
    const payload = this.getCurrentPayload();
    const urls = buildPlatformShareUrls(payload, this.isMobileViewport());

    if (platform === 'native') {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          // Truyền payload.text (đã gồm câu Kinh Thánh + link web ngay bên dưới) để mọi app (Zalo, Messenger, SMS...) đều hiển thị trọn vẹn cả câu và link
          await navigator.share({
            title: payload.title,
            text: payload.text
          });
          this.notify(`Đã chia sẻ ${payload.citation}!`, 'success');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      const copied = await copyTextSafe(payload.text);
      this.notify(copied ? `Đã sao chép ${payload.citation} kèm link để bạn dán chia sẻ!` : 'Không thể sao chép tự động.', copied ? 'success' : 'warning');
      return;
    }

    if (platform === 'copy_all') {
      const ok = await copyTextSafe(payload.text);
      this.notify(ok ? `Đã sao chép ${payload.citation}${payload.includeLink ? ' kèm link web' : ''}!` : 'Không thể truy cập bộ nhớ tạm.', ok ? 'success' : 'warning');
      return;
    }

    if (platform === 'copy_link') {
      const ok = await copyTextSafe(payload.url);
      this.notify(ok ? `Đã sao chép đường link ${payload.citation}!` : 'Không thể truy cập bộ nhớ tạm.', ok ? 'success' : 'warning');
      return;
    }

    if (platform === 'email') {
      window.location.href = urls.email;
      this.notify(`Đang mở ứng dụng Email với ${payload.citation}...`, 'info');
      return;
    }

    // Với Zalo, Messenger và Facebook: luôn tự động sao chép sẵn văn bản + link web vào clipboard
    // để người dùng dán (Ctrl+V / Giữ chọn Dán) là có ngay câu Kinh Thánh + link web bên dưới.
    if (platform === 'zalo' || platform === 'messenger' || platform === 'facebook') {
      await copyTextSafe(payload.text);
    }

    const targetUrl = urls[platform];
    if (!targetUrl) return;

    const popupFeatures = 'noopener,noreferrer,width=640,height=680';
    if (platform === 'messenger' && this.isMobileViewport()) {
      window.location.href = targetUrl;
    } else {
      window.open(targetUrl, '_blank', popupFeatures);
    }

    const hints = {
      facebook: `Đã mở Facebook & chép sẵn ${payload.citation} kèm link web (bấm Dán vào bài viết nếu cần).`,
      zalo: `Đã chép sẵn ${payload.citation} kèm link web & mở Zalo — chỉ cần Dán để gửi!`,
      messenger: `Đã chép sẵn ${payload.citation} kèm link web & mở Messenger — chỉ cần Dán để gửi!`,
      telegram: `Đang mở Telegram chia sẻ ${payload.citation} kèm link web...`,
      threads: `Đang mở Threads chia sẻ ${payload.citation} kèm link web...`,
      x: `Đang mở X (Twitter) chia sẻ ${payload.citation} kèm link web...`,
      whatsapp: `Đang mở WhatsApp chia sẻ ${payload.citation} kèm link web...`
    };
    this.notify(hints[platform] || `Đang chia sẻ ${payload.citation}...`, 'success');
  }

  bindModalEvents() {
    const modal = document.getElementById('verse-share-modal');
    if (!modal) return;

    // Đóng khi nhấp nền ngoài hoặc nút đóng
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        this.closeShareModal();
      }
    });

    modal.querySelectorAll('.verse-share-close-btn').forEach(btn => {
      btn.addEventListener('click', () => this.closeShareModal());
    });

    // Nút giảm / tăng dải câu (khi đổi phạm vi sẽ chuyển sang toàn văn các câu trong phạm vi)
    document.getElementById('verse-share-range-dec')?.addEventListener('click', () => {
      if (this.session.verseEnd > this.session.verseStart) {
        this.session.verseEnd -= 1;
        this.session.customSelectedText = '';
        this.renderPreview();
      }
    });

    document.getElementById('verse-share-range-inc')?.addEventListener('click', () => {
      const maxAllowedEnd = Math.min(this.session.maxVerse, this.session.verseStart + MAX_SHARE_VERSE_SPAN - 1);
      if (this.session.verseEnd < maxAllowedEnd) {
        this.session.verseEnd += 1;
        this.session.customSelectedText = '';
        this.renderPreview();
      }
    });

    // Đổi bản dịch ngay trong hộp thoại chia sẻ
    document.getElementById('verse-share-version-select')?.addEventListener('change', async (e) => {
      this.session.versionCode = e.target.value || 'BTT';
      this.session.customSelectedText = '';
      await this.loadSessionPassageAndRender();
    });

    // Bật/tắt kèm link web
    document.getElementById('verse-share-include-link')?.addEventListener('change', (e) => {
      this.session.includeLink = Boolean(e.target.checked);
      this.renderPreview();
    });

    // Sự kiện nút chia sẻ các nền tảng
    modal.querySelectorAll('[data-share-platform]').forEach(btn => {
      btn.addEventListener('click', () => {
        const platform = btn.dataset.sharePlatform;
        this.shareToPlatform(platform);
      });
    });

    // Phím Esc đóng hộp thoại chia sẻ
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        this.closeShareModal();
      }
    });
  }
}

export const verseShareEngine = new VerseShareEngine();
