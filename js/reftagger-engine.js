/* ==========================================================================
   LOGOS MULTIVERSE - NATIVE BILINGUAL REFTAGGER ENGINE (v4.7.6)
   Inspired by Logos RefTagger (logos.com/reftagger), engineered natively for
   Vietnamese + English 66-book Bible references using 100% local Scripture DB.
   - Zero external script latency (preserves Lighthouse Performance 95+)
   - Keeps readers inside Logos MultiVerse with instant multi-version tooltip
     (BTT, KTHD, CGKPV, CSB, KJV) & one-click navigation to full chapter.
   ========================================================================== */

import { state } from './state.js';
import { bibleEngine } from './bible-engine.js';

const BOOK_ALIASES = {
  GEN: ['Sáng-thế Ký', 'Sáng thế ký', 'Sáng-thế ký', 'Sáng Thế Ký', 'Sáng- thế Ký', 'Sáng thế', 'Sáng-thế', 'Sáng', 'Sáng.', 'Sáng-thế-ký', 'Genesis', 'Gen.', 'Gen'],
  EXO: ['Xuất Ê-díp-tô Ký', 'Xuất Ê-díp-tô ký', 'Xuất Ê-díp- tô Ký', 'Xuất Ê-díp-tô', 'Xuất-ê-díp-tô Ký', 'Xuất Hành', 'Xuất hành', 'Xuất', 'Xuất.', 'Exodus', 'Exod.', 'Exod', 'Ex.'],
  LEV: ['Lê-vi Ký', 'Lê-vi ký', 'Lê vi ký', 'Lê-vi', 'Lê vi', 'Lêvi', 'Leviticus', 'Lev.', 'Lev'],
  NUM: ['Dân-số Ký', 'Dân số ký', 'Dân Số Ký', 'Dân-số', 'Dân số', 'Numbers', 'Num.', 'Num'],
  DEU: ['Phục-truyền Luật-lệ Ký', 'Phục truyền luật lệ ký', 'Phục Truyền Luật Lệ Ký', 'Phục-truyền', 'Phục truyền', 'Đệ Nhị Luật', 'Deuteronomy', 'Deut.', 'Deut'],
  JOS: ['Giô-suê', 'Giô-Suê', 'Giôsuê', 'Joshua', 'Josh.', 'Josh'],
  JDG: ['Các Quan Xét', 'Các Quan-xét', 'Các quan xét', 'Quan Xét', 'Quan xét', 'Thủ Lãnh', 'Judges', 'Judg.', 'Judg'],
  RUT: ['Ru-tơ', 'Ru-Tơ', 'Rut', 'Ruth'],
  '1SA': ['1 Sa-mu-ên', 'I Sa-mu-ên', '1 Sa-mu-en', '1 Sam.', '1 Sam', '1Sa.', '1Sa', '1Sam', '1 Samuel', 'I Samuel'],
  '2SA': ['2 Sa-mu-ên', 'II Sa-mu-ên', '2 Sa-mu-en', '2 Sam.', '2 Sam', '2Sa.', '2Sa', '2Sam', '2 Samuel', 'II Samuel'],
  '1KI': ['1 Các Vua', 'I Các Vua', 'I Các vua', 'ICác Vua', '1 Vua', 'I Vua', '1Vua', '1 Kings', 'I Kings', '1 Kgs.', '1 Kgs', '1Ki.', '1Ki'],
  '2KI': ['2 Các Vua', 'II Các Vua', 'II Các vua', 'IICác Vua', '2 Vua', 'II Vua', '2Vua', '2 Kings', 'II Kings', '2 Kgs.', '2 Kgs', '2Ki.', '2Ki'],
  '1CH': ['1 Sử-ký', 'I Sử-ký', 'ISử- ký', '1 Sử ký', 'I Sử ký', '1 Sử Ký', '1 Chronicles', '1 Chron.', '1 Chr.', '1 Chr', '1Ch.', '1Ch'],
  '2CH': ['2 Sử-ký', 'II Sử-ký', 'IISử- ký', '2 Sử ký', 'II Sử ký', '2 Sử Ký', '2 Chronicles', '2 Chron.', '2 Chr.', '2 Chr', '2Ch.', '2Ch'],
  EZR: ['Ê-xơ-ra', 'Ê-xơ-Ra', 'E-xơ-ra', 'E- xơ-ra', 'Ezra'],
  NEH: ['Nê-hê-mi', 'Nehemiah', 'Neh.', 'Neh'],
  EST: ['Ê-xơ-tê', 'Ê-xơ-Tê', 'Ét-te', 'Esther', 'Esth.', 'Est.'],
  JOB: ['Gióp', 'Giób', 'Job'],
  PSA: ['Thi-thiên', 'Thi- thiên', 'Thi Thiên', 'Thi thiên', 'Thánh Vịnh', 'Thánh vịnh', 'Thi.', 'Thi', 'Psalms', 'Psalm', 'Psa.', 'Ps.', 'Ps'],
  PRO: ['Châm-ngôn', 'Châm- ngôn', 'Châm Ngôn', 'Châm ngôn', 'Châm.', 'Châm', 'Proverbs', 'Prov.', 'Prov'],
  ECC: ['Truyền-đạo', 'Truyền Đạo', 'Truyền đạo', 'Giảng Viên', 'Ecclesiastes', 'Eccl.', 'Eccl'],
  SNG: ['Nhã-ca', 'Nhã Ca của Sa-lô-môn', 'Nhã Ca', 'Nhã ca', 'Diễm Ca', 'Song of Solomon', 'Song of Songs', 'Song'],
  ISA: ['Ê-sai', 'Ê-Sai', 'I-sai-a', 'Isaiah', 'Isa.', 'Isa'],
  JER: ['Giê-rê-mi', 'Giê-Rê-Mi', 'Jeremiah', 'Jer.', 'Jer'],
  LAM: ['Ca-thương', 'Ca Thương', 'Ca thương', 'Ai Ca', 'Lamentations', 'Lam.', 'Lam'],
  EZK: ['Ê-xê-chi-ên', 'Ê-xê-ki-ên', 'Ezekiel', 'Ezek.', 'Ezek'],
  DAN: ['Đa-ni-ên', 'Đa-ni-en', 'Daniel', 'Dan.', 'Dan'],
  HOS: ['Ô-sê', 'Hô-sê', 'Hosea', 'Hos.', 'Hos'],
  JOL: ['Giô-ên', 'Giô-en', 'Joel'],
  AMO: ['A-mốt', 'Amos'],
  OBA: ['Áp-đia', 'Ô-ba-đia', 'Obadiah', 'Obad.', 'Obad'],
  JON: ['Giô-na', 'Jonah', 'Jon.'],
  MIC: ['Mi-chê', 'Mi- chê', 'Micah', 'Mic.', 'Mic'],
  NAH: ['Na-hum', 'Nahum', 'Nah.', 'Nah'],
  HAB: ['Ha-ba-cúc', 'Habakkuk', 'Hab.', 'Hab'],
  ZEP: ['Sô-phô-ni', 'Xô-phô-ni', 'Zephaniah', 'Zeph.', 'Zeph'],
  HAG: ['A-ghê', 'Ha-gai', 'Haggai', 'Hag.', 'Hag'],
  ZEC: ['Xa-cha-ri', 'Da-ca-ri-a', 'Zechariah', 'Zech.', 'Zech'],
  MAL: ['Ma-la-chi', 'Ma-la-khi', 'Malachi', 'Mal.', 'Mal'],
  MAT: ['Ma-thi-ơ', 'Ma-Thi-Ơ', 'Mát-thêu', 'Mat.', 'Mat', 'Matthew', 'Matt.', 'Matt', 'Mt.', 'Mt'],
  MRK: ['Mác', 'Mác-cô', 'Mark', 'Mk.', 'Mk'],
  LUK: ['Lu-ca', 'Lu-Ca', 'Luke', 'Lk.', 'Lk'],
  JHN: ['Giăng', 'Gio-an', 'Gioan', 'John', 'Jn.', 'Jn'],
  ACT: ['Công-vụ các Sứ-đồ', 'Công- vụ các Sứ-đồ', 'Công vụ các Sứ đồ', 'Công vụ các sứ đồ', 'Công Vụ Các Sứ Đồ', 'Công-vụ', 'Công vụ', 'Công Vụ', 'Công.', 'Công', 'Acts'],
  ROM: ['Rô-ma', 'Rô-Ma', 'Rô.', 'Rô', 'Romans', 'Rom.', 'Rom', 'Ro.', 'Ro'],
  '1CO': ['1 Cô-rinh-tô', 'I Cô-rinh-tô', '1 Cô-rin-tô', '1 Cô.', '1Cô', '1 Corinthians', 'I Corinthians', '1 Cor.', '1 Cor', '1Cor.', '1Cor', '1 Co.', '1 Co', '1Co.', '1Co'],
  '2CO': ['2 Cô-rinh-tô', 'II Cô-rinh-tô', '2 Cô-rin-tô', '2 Cô.', '2Cô', '2 Corinthians', 'II Corinthians', '2 Cor.', '2 Cor', '2Cor.', '2Cor', '2 Co.', '2 Co', '2Co.', '2Co'],
  GAL: ['Ga-la-ti', 'Ga-la-Ti', 'Galatians', 'Gal.', 'Gal', 'Ga.', 'Ga'],
  EPH: ['Ê-phê-sô', 'Ê-Phê-Sô', 'Ephesians', 'Eph.', 'Eph', 'Êph.', 'Êph', 'Ep.'],
  PHP: ['Phi-líp', 'Phi-líp-phê', 'Philippians', 'Phil.', 'Phil', 'Php.', 'Php'],
  COL: ['Cô-lô-se', 'Cô-Lô-Se', 'Colossians', 'Col.', 'Col'],
  '1TH': ['1 Tê-sa-lô-ni-ca', 'I Tê-sa-lô-ni-ca', '1 Thê-xa-lô-ni-ca', '1 Thessalonians', '1 Thess.', '1 Thess', '1 Th.', '1 Th', '1Th.', '1Th'],
  '2TH': ['2 Tê-sa-lô-ni-ca', 'II Tê-sa-lô-ni-ca', '2 Thê-xa-lô-ni-ca', '2 Thessalonians', '2 Thess.', '2 Thess', '2 Th.', '2 Th', '2Th.', '2Th'],
  '1TI': ['1 Ti-mô-thê', 'I Ti-mô-thê', 'ITi- mô-thê', '1 Ti-mô-tê', '1 Timothy', 'I Timothy', '1 Tim.', '1 Tim', '1Tim', '1 Ti.', '1 Ti', '1Ti.', '1Ti'],
  '2TI': ['2 Ti-mô-thê', 'II Ti-mô-thê', '2 Ti-mô-tê', '2 Timothy', 'II Timothy', '2 Tim.', '2 Tim', '2Tim', '2 Ti.', '2 Ti', '2Ti.', '2Ti'],
  TIT: ['Tít', 'Ti-tô', 'Titus', 'Tit.', 'Tit'],
  PHM: ['Phi-lê-môn', 'Philemon', 'Phlm.', 'Phm.', 'Phm'],
  HEB: ['Hê-bơ-rơ', 'Do Thái', 'Hebrews', 'Heb.', 'Heb', 'Hê.', 'Hê'],
  JAS: ['Gia-cơ', 'Gia-Cơ', 'Giacôbê', 'James', 'Jas.', 'Jas'],
  '1PE': ['1 Phi-e-rơ', 'I Phi-e-rơ', '1 Phê-rô', '1 Peter', 'I Peter', '1 Pet.', '1 Pet', '1Pet', '1 Pe.', '1 Pe', '1Pe.', '1Pe'],
  '2PE': ['2 Phi-e-rơ', 'II Phi-e-rơ', '2 Phê-rô', '2 Peter', 'II Peter', '2 Pet.', '2 Pet', '2Pet', '2 Pe.', '2 Pe', '2Pe.', '2Pe'],
  '1JN': ['1 Giăng', 'I Giăng', '1 Gio-an', '1 John', 'I John', '1 Jn.', '1 Jn', '1Jn.', '1Jn'],
  '2JN': ['2 Giăng', 'II Giăng', '2 Gio-an', '2 John', 'II John', '2 Jn.', '2 Jn', '2Jn.', '2Jn'],
  '3JN': ['3 Giăng', 'III Giăng', '3 Gio-an', '3 John', 'III John', '3 Jn.', '3 Jn', '3Jn.', '3Jn'],
  JUD: ['Giu-đe', 'Giu-Đe', 'Giu đe', 'Giu-đa', 'Jude'],
  REV: ['Khải-huyền', 'Khải- huyền', 'Khải Huyền', 'Khải huyền', 'Khải Thị', 'Khải.', 'Khải', 'Revelation', 'Rev.', 'Rev']
};

// Short/common-word aliases that should only match chapter-only form inside parentheses/citation context or with 'đoạn/chương'
const AMBIGUOUS_CHAPTER_ONLY_ALIASES = new Set([
  'sáng', 'xuất', 'thi', 'công', 'ga', 'hê', 'do thái', 'châm', 'khải', 'ro', 'rô', 'mt', 'mk', 'lk', 'jn', 'song'
]);

// Chapter counts fallback if books metadata not loaded yet
const CHAPTER_COUNTS = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4,
  '1SA': 31, '2SA': 24, '1KI': 22, '2KI': 25, '1CH': 29, '2CH': 36, EZR: 10, NEH: 13,
  EST: 10, JOB: 42, PSA: 150, PRO: 31, ECC: 12, SNG: 8, ISA: 66, JER: 52,
  LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3, AMO: 9, OBA: 1, JON: 4,
  MIC: 7, NAH: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14, MAL: 4,
  MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, '1CO': 16, '2CO': 13,
  GAL: 6, EPH: 6, PHP: 4, COL: 4, '1TH': 5, '2TH': 3, '1TI': 6, '2TI': 4,
  TIT: 3, PHM: 1, HEB: 13, JAS: 5, '1PE': 5, '2PE': 3, '1JN': 5, '2JN': 1,
  '3JN': 1, JUD: 1, REV: 22
};

// Regions where RefTagger actively scans and linkifies Scripture citations
const SCAN_ROOT_SELECTORS = [
  '#survey-view',
  '#blog-view',
  '#community-view',
  '#portal-daily-devotion-body',
  '#portal-utility-modal',
  '#ai-chat-messages',
  '.ai-chat-messages',
  '#drawer-body'
];

// Elements & classes that must NEVER be touched by RefTagger
const SKIP_TAG_NAMES = new Set([
  'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'BUTTON', 'A', 'CODE', 'PRE', 'NOSCRIPT', 'SVG', 'IFRAME'
]);

const SKIP_CLOSEST_SELECTOR = [
  '#focus-reader',
  '#main-header',
  '#site-subnav-bar',
  '#genre-filter-bar',
  '.logos-reftag',
  '#logos-reftagger-tooltip',
  '.parallel-verse-card',
  '.verse-item',
  '.tsk-parallel-block',
  '.interlinear-word-tile',
  '.tklk-chapter-header',
  '.tklk-audio-bar',
  '.chapter-header',
  '.modal-header'
].join(',');

const TOOLTIP_VERSIONS = ['BTT', 'KTHD', 'CGKPV', 'CSB', 'KJV'];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildReferenceRegex() {
  const aliasToBook = new Map();
  const allAliases = [];

  for (const [bookId, aliases] of Object.entries(BOOK_ALIASES)) {
    for (const alias of aliases) {
      const key = alias.toLowerCase();
      if (!aliasToBook.has(key)) {
        aliasToBook.set(key, bookId);
        allAliases.push(alias);
      }
    }
  }

  // Longest aliases first so "1 Cô-rinh-tô" matches before "Cô-rinh-tô", "Sáng-thế Ký" before "Sáng"
  allAliases.sort((a, b) => b.length - a.length);
  const booksAlternation = allAliases.map(escapeRegex).join('|');

  // Matches:
  //   1) BookName Chapter:Verse(-EndVerse)       e.g. "Giăng 3:16", "1Co 1:11", "Rô-ma 8:28-30", "1 Cor 13:4-7"
  //   2) BookName đoạn/chương Chapter câu Verse  e.g. "Mác đoạn 3 câu 13"
  //   3) BookName Chapter(-EndChapter)           e.g. "1Co 6", "1Co 11–14", "Công Vụ 13–14", "Rô-ma 9–11", "Giu-đe 24-25"
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(${booksAlternation})\\s+(?:(đoạn|chương|ch\\.?)\\s*)?(\\d{1,3})(?:(?:\\s*:\\s*|\\s+câu\\s+)(\\d{1,3})(?:\\s*[–—-]\\s*(\\d{1,3}))?|(?:\\s*[–—-]\\s*(\\d{1,3}))?)(?![\\p{L}\\p{N}:/])`,
    'giu'
  );

  return { pattern, aliasToBook };
}

const { pattern: REF_REGEX, aliasToBook: ALIAS_TO_BOOK } = buildReferenceRegex();

export function extractScriptureReferences(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = [];
  REF_REGEX.lastIndex = 0;
  let m;
  while ((m = REF_REGEX.exec(text)) !== null) {
    const bookAlias = m[1];
    const bookKey = bookAlias.toLowerCase();
    const bookId = ALIAS_TO_BOOK.get(bookKey);
    if (!bookId) continue;

    const hasChapterKeyword = Boolean(m[2]);
    const firstNum = parseInt(m[3], 10);
    const hasVerse = Boolean(m[4]);
    const maxCh = CHAPTER_COUNTS[bookId] || 150;

    if (hasVerse) {
      const chapter = firstNum;
      const verseStart = parseInt(m[4], 10);
      const verseEnd = m[5] ? parseInt(m[5], 10) : verseStart;
      if (chapter < 1 || chapter > maxCh) continue;
      if (verseStart < 1 || verseStart > 176) continue;
      const safeEnd = (verseEnd >= verseStart && verseEnd <= 176) ? verseEnd : verseStart;

      matches.push({
        raw: m[0],
        index: m.index,
        length: m[0].length,
        bookId,
        chapter,
        chapterEnd: chapter,
        verseStart,
        verseEnd: safeEnd,
        isChapterOnly: false
      });
      continue;
    }

    // Chapter-only / chapter-range OR single-chapter book verse (e.g. "1Co 11–14", "1Co 6", "Giu-đe 3", "Giu-đe 24-25")
    const afterStr = text.slice(m.index + m[0].length, m.index + m[0].length + 12);
    // Reject dates/years/units right after the number (e.g. "Do Thái 70 SCN", "năm 49 SC", "15/10", "5%")
    if (/^\s*(?:%|TCN|SCN|SC\b|AD\b|BC\b|km\b|năm\b|giờ\b|phút\b|tuổi\b|lần\b)/i.test(afterStr)) {
      continue;
    }

    // Ambiguous common Vietnamese words require either explicit 'đoạn/chương' OR citation punctuation '(' / '[' / ';'
    if (!hasChapterKeyword && AMBIGUOUS_CHAPTER_ONLY_ALIASES.has(bookKey)) {
      const prevChar = m.index > 0 ? text[m.index - 1] : '';
      const nextChar = text[m.index + m[0].length] || '';
      const inCitationPunct = /[\(\[;,]/.test(prevChar) || /[\)\];,]/.test(nextChar);
      if (!inCitationPunct) continue;
    }

    const secondNum = m[6] ? parseInt(m[6], 10) : null;

    // Single-chapter books (OBA, PHM, 2JN, 3JN, JUD): "Giu-đe 3" or "Giu-đe 24-25" means chapter 1, verse(s) N
    if (maxCh === 1 && !hasChapterKeyword) {
      if (firstNum < 1 || firstNum > 50) continue;
      const safeVEnd = (secondNum && secondNum >= firstNum && secondNum <= 50) ? secondNum : firstNum;
      matches.push({
        raw: m[0],
        index: m.index,
        length: m[0].length,
        bookId,
        chapter: 1,
        chapterEnd: 1,
        verseStart: firstNum,
        verseEnd: safeVEnd,
        isChapterOnly: false
      });
      continue;
    }

    // Multi-chapter book chapter-only or chapter-range (e.g. "1Co 6", "1Co 11–14", "Công Vụ 13–14")
    if (firstNum < 1 || firstNum > maxCh) continue;
    let chapterEnd = firstNum;
    if (secondNum !== null) {
      if (secondNum < firstNum || secondNum > maxCh) continue;
      chapterEnd = secondNum;
    }

    matches.push({
      raw: m[0],
      index: m.index,
      length: m[0].length,
      bookId,
      chapter: firstNum,
      chapterEnd,
      verseStart: 1,
      verseEnd: 5,
      isChapterOnly: true
    });
  }
  return matches;
}

export class LogosRefTagger {
  constructor() {
    this.tooltipEl = null;
    this.hideTimer = null;
    this.showTimer = null;
    this.observer = null;
    this.scanTimer = null;
    this.activeTagEl = null;
    this.activeRef = null;
    this.activeTooltipVersion = null;
    this.onNavigateCallback = null;
    this.onShareCallback = null;
    this.isInitialized = false;
  }

  init({ onNavigate, onShare } = {}) {
    if (typeof document === 'undefined' || this.isInitialized) return;
    this.isInitialized = true;
    this.onNavigateCallback = typeof onNavigate === 'function' ? onNavigate : null;
    this.onShareCallback = typeof onShare === 'function' ? onShare : null;

    this.createTooltipElement();
    this.bindGlobalEvents();
    this.scanAllTargets();
    this.startObserver();
  }

  createTooltipElement() {
    if (document.getElementById('logos-reftagger-tooltip')) {
      this.tooltipEl = document.getElementById('logos-reftagger-tooltip');
      return;
    }
    const el = document.createElement('div');
    el.id = 'logos-reftagger-tooltip';
    el.className = 'logos-reftagger-tooltip hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Xem nhanh câu Kinh Thánh');
    el.innerHTML = `
      <div class="reftag-tip-header">
        <div class="reftag-tip-title-wrap">
          <i class="fa-solid fa-book-bible reftag-tip-icon"></i>
          <span class="reftag-tip-ref" id="reftag-tip-ref">Giăng 3:16</span>
        </div>
        <button type="button" class="reftag-tip-close" id="reftag-tip-close" title="Đóng xem nhanh" aria-label="Đóng">&times;</button>
      </div>
      <div class="reftag-tip-versions" id="reftag-tip-versions"></div>
      <div class="reftag-tip-body" id="reftag-tip-body">
        <div class="reftag-tip-loading"><i class="fa-solid fa-spinner fa-spin"></i> Đang nạp Lời Chúa...</div>
      </div>
      <div class="reftag-tip-footer">
        <button type="button" class="reftag-tip-copy-btn" id="reftag-tip-copy">
          <i class="fa-regular fa-copy"></i> Sao chép
        </button>
        <button type="button" class="reftag-tip-share-btn" id="reftag-tip-share" title="Chia sẻ câu Kinh Thánh ra các nền tảng">
          <i class="fa-solid fa-share-nodes"></i> Chia sẻ
        </button>
        <button type="button" class="reftag-tip-open-btn" id="reftag-tip-open">
          <i class="fa-solid fa-book-open"></i> Đọc &amp; Đối Chiếu
        </button>
      </div>
    `;
    document.body.appendChild(el);
    this.tooltipEl = el;

    // Keep tooltip open while hovering over it on desktop
    el.addEventListener('mouseenter', () => this.cancelHide());
    el.addEventListener('mouseleave', () => this.scheduleHide(220));

    el.querySelector('#reftag-tip-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideTooltip(true);
    });

    el.querySelector('#reftag-tip-open')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.activeRef) return;
      const { bookId, chapter, verseStart } = this.activeRef;
      this.hideTooltip(true);
      // Close utility modal if open so user sees Bible reader clearly
      document.getElementById('portal-utility-modal')?.classList.add('hidden');
      if (this.onNavigateCallback) {
        this.onNavigateCallback(bookId, chapter, verseStart);
      } else {
        window.location.hash = `#bible/${bookId}/${chapter}/${verseStart}`;
      }
    });

    el.querySelector('#reftag-tip-share')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.activeRef) return;
      const { bookId, chapter, verseStart, verseEnd } = this.activeRef;
      const ver = this.activeTooltipVersion || 'BTT';
      this.hideTooltip(true);
      if (this.onShareCallback) {
        this.onShareCallback({ bookId, chapter, verseStart, verseEnd, versionCode: ver });
      }
    });

    el.querySelector('#reftag-tip-copy')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const bodyEl = el.querySelector('#reftag-tip-body');
      const refEl = el.querySelector('#reftag-tip-ref');
      const copyBtn = el.querySelector('#reftag-tip-copy');
      const ver = this.activeTooltipVersion || 'BTT';
      const payload = `${refEl?.textContent || ''} (${ver}): ${bodyEl?.innerText?.trim() || ''}`;
      try {
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(payload);
        }
        if (copyBtn) {
          const orig = copyBtn.innerHTML;
          copyBtn.innerHTML = '<i class="fa-solid fa-check"></i> Đã chép';
          setTimeout(() => { copyBtn.innerHTML = orig; }, 1400);
        }
      } catch (err) {
        console.warn('RefTagger clipboard warning:', err);
      }
    });
  }

  bindGlobalEvents() {
    const isTouchDevice = () =>
      (typeof window !== 'undefined') && (window.innerWidth <= 991 || 'ontouchstart' in window && navigator.maxTouchPoints > 0);

    // Desktop Hover In
    document.addEventListener('mouseover', (e) => {
      if (isTouchDevice()) return;
      const tag = e.target.closest?.('.logos-reftag');
      if (!tag) return;
      this.cancelHide();
      clearTimeout(this.showTimer);
      this.showTimer = setTimeout(() => this.showTooltipForTag(tag), 140);
    });

    // Desktop Hover Out
    document.addEventListener('mouseout', (e) => {
      if (isTouchDevice()) return;
      const tag = e.target.closest?.('.logos-reftag');
      if (!tag) return;
      clearTimeout(this.showTimer);
      this.scheduleHide(240);
    });

    // Click / Tap on RefTag (use capture phase so parent paragraph audio/click handlers never hijack RefTag taps)
    document.addEventListener('click', (e) => {
      const tag = e.target.closest?.('.logos-reftag');
      if (tag) {
        e.preventDefault();
        e.stopPropagation();
        const bookId = tag.dataset.book;
        const chapter = parseInt(tag.dataset.chapter, 10) || 1;
        const verseStart = parseInt(tag.dataset.verseStart, 10) || 1;

        // Desktop: Hover shows instant preview; Clicking ALWAYS opens that Scripture immediately in the reader!
        if (!isTouchDevice() && bookId) {
          this.hideTooltip(true);
          document.getElementById('portal-utility-modal')?.classList.add('hidden');
          if (this.onNavigateCallback) {
            this.onNavigateCallback(bookId, chapter, verseStart);
          } else {
            window.location.hash = `#bible/${bookId}/${chapter}/${verseStart}`;
          }
          return;
        }

        // Touch/Mobile: 1st tap shows preview tooltip (with prominent Đọc & Đối Chiếu button); 2nd tap closes
        if (this.activeTagEl === tag && !this.tooltipEl?.classList.contains('hidden')) {
          this.hideTooltip(true);
          return;
        }
        this.showTooltipForTag(tag);
        return;
      }

      // Click outside closes tooltip
      if (this.tooltipEl && !this.tooltipEl.classList.contains('hidden')) {
        if (!e.target.closest?.('#logos-reftagger-tooltip')) {
          this.hideTooltip(true);
        }
      }
    }, true);

    // Escape closes tooltip
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.tooltipEl && !this.tooltipEl.classList.contains('hidden')) {
        this.hideTooltip(true);
      }
    });

    // Reposition or hide on scroll resize
    window.addEventListener('resize', () => {
      if (this.activeTagEl && this.tooltipEl && !this.tooltipEl.classList.contains('hidden')) {
        this.positionTooltip(this.activeTagEl);
      }
    }, { passive: true });
  }

  startObserver() {
    if (typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver((mutations) => {
      let needsScan = false;
      for (const mut of mutations) {
        if (mut.type === 'childList' && mut.addedNodes.length > 0) {
          for (const node of mut.addedNodes) {
            if (node.nodeType === 1) {
              if (node.id === 'logos-reftagger-tooltip' || node.classList?.contains('logos-reftag')) continue;
              if (node.closest?.('#focus-reader') || node.closest?.('#logos-reftagger-tooltip')) continue;
              needsScan = true;
              break;
            }
          }
        }
        if (needsScan) break;
      }
      if (needsScan) {
        clearTimeout(this.scanTimer);
        this.scanTimer = setTimeout(() => this.scanAllTargets(), 130);
      }
    });

    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  scanAllTargets() {
    for (const sel of SCAN_ROOT_SELECTORS) {
      document.querySelectorAll(sel).forEach(root => this.scanElement(root));
    }
  }

  scanElement(rootEl) {
    if (!rootEl || rootEl.nodeType !== 1) return 0;
    if (rootEl.closest?.(SKIP_CLOSEST_SELECTOR)) return 0;

    const walker = document.createTreeWalker(
      rootEl,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SKIP_TAG_NAMES.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          if (parent.closest(SKIP_CLOSEST_SELECTOR)) return NodeFilter.FILTER_REJECT;
          const val = node.nodeValue;
          if (!val || val.length < 4) return NodeFilter.FILTER_SKIP;
          // Fast pre-check: must contain at least one digit (supports both Chapter:Verse and Chapter/Chapter-Range citations)
          if (!/\d/.test(val)) {
            return NodeFilter.FILTER_SKIP;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const textNodes = [];
    let current;
    while ((current = walker.nextNode())) {
      textNodes.push(current);
    }

    let taggedCount = 0;
    for (const textNode of textNodes) {
      const rawText = textNode.nodeValue;
      const refs = extractScriptureReferences(rawText);
      if (refs.length === 0) continue;

      const frag = document.createDocumentFragment();
      let cursor = 0;

      for (const ref of refs) {
        if (ref.index > cursor) {
          frag.appendChild(document.createTextNode(rawText.slice(cursor, ref.index)));
        }
        const span = document.createElement('span');
        span.className = 'logos-reftag';
        span.setAttribute('role', 'button');
        span.setAttribute('tabindex', '0');
        span.dataset.book = ref.bookId;
        span.dataset.chapter = String(ref.chapter);
        span.dataset.chapterEnd = String(ref.chapterEnd || ref.chapter);
        span.dataset.verseStart = String(ref.verseStart);
        span.dataset.verseEnd = String(ref.verseEnd);
        span.dataset.chapterOnly = ref.isChapterOnly ? '1' : '0';
        span.setAttribute('aria-label', `Đọc ${ref.raw}`);
        span.title = `Nhấp để đọc ${ref.raw}`;
        span.textContent = ref.raw;
        frag.appendChild(span);
        cursor = ref.index + ref.length;
        taggedCount++;
      }

      if (cursor < rawText.length) {
        frag.appendChild(document.createTextNode(rawText.slice(cursor)));
      }

      textNode.parentNode?.replaceChild(frag, textNode);
    }

    return taggedCount;
  }

  async showTooltipForTag(tagEl) {
    if (!this.tooltipEl || !tagEl) return;
    this.cancelHide();

    const bookId = tagEl.dataset.book;
    const chapter = parseInt(tagEl.dataset.chapter, 10) || 1;
    const chapterEnd = parseInt(tagEl.dataset.chapterEnd, 10) || chapter;
    const verseStart = parseInt(tagEl.dataset.verseStart, 10) || 1;
    const verseEnd = parseInt(tagEl.dataset.verseEnd, 10) || verseStart;
    const isChapterOnly = tagEl.dataset.chapterOnly === '1';

    this.activeTagEl = tagEl;
    this.activeRef = { bookId, chapter, chapterEnd, verseStart, verseEnd, isChapterOnly };

    // Pick initial version: prefer current primaryVersion if supported in quick-switcher, else BTT
    const curPrimary = state.primaryVersion || 'BTT';
    if (!this.activeTooltipVersion) {
      this.activeTooltipVersion = TOOLTIP_VERSIONS.includes(curPrimary) ? curPrimary : 'BTT';
    }

    const bookObj = bibleEngine.getBookById(bookId);
    const bookName = bookObj ? bookObj.name_vi : bookId;
    let refLabel;
    if (isChapterOnly) {
      refLabel = chapterEnd > chapter
        ? `${bookName} ${chapter}–${chapterEnd}`
        : `${bookName} đoạn ${chapter}`;
    } else {
      const verseRangeStr = verseEnd > verseStart ? `${verseStart}–${verseEnd}` : `${verseStart}`;
      refLabel = `${bookName} ${chapter}:${verseRangeStr}`;
    }

    const refEl = this.tooltipEl.querySelector('#reftag-tip-ref');
    if (refEl) refEl.textContent = refLabel;

    this.renderVersionPills();
    this.tooltipEl.classList.remove('hidden');
    this.positionTooltip(tagEl);

    await this.loadAndRenderVerseText();
    this.positionTooltip(tagEl);
  }

  renderVersionPills() {
    const container = this.tooltipEl?.querySelector('#reftag-tip-versions');
    if (!container) return;
    const activeVer = this.activeTooltipVersion || 'BTT';

    container.innerHTML = TOOLTIP_VERSIONS.map(v => `
      <button type="button" class="reftag-ver-pill ${v === activeVer ? 'active' : ''}" data-ver="${v}">${v}</button>
    `).join('');

    container.querySelectorAll('.reftag-ver-pill').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        this.activeTooltipVersion = btn.dataset.ver;
        this.renderVersionPills();
        await this.loadAndRenderVerseText();
        if (this.activeTagEl) this.positionTooltip(this.activeTagEl);
      });
    });
  }

  async loadAndRenderVerseText() {
    const bodyEl = this.tooltipEl?.querySelector('#reftag-tip-body');
    if (!bodyEl || !this.activeRef) return;

    const { bookId, chapter, chapterEnd, verseStart, verseEnd, isChapterOnly } = this.activeRef;
    const ver = this.activeTooltipVersion || 'BTT';

    bodyEl.innerHTML = `<div class="reftag-tip-loading"><i class="fa-solid fa-spinner fa-spin"></i> Đang nạp ${ver}...</div>`;

    try {
      const passage = await bibleEngine.loadPassage(bookId, chapter);
      if (ver !== 'BTT') {
        await bibleEngine.ensurePassageTranslations(bookId, chapter, [ver]);
      }

      if (!passage || !Array.isArray(passage.verses)) {
        bodyEl.innerHTML = `<p class="reftag-tip-empty">Không tìm thấy phân đoạn này trong kho dữ liệu.</p>`;
        return;
      }

      // Limit tooltip preview to max 6 verses for crisp readability
      const cappedEnd = Math.min(verseEnd, verseStart + 5);
      const selected = passage.verses.filter(v => v.verse_num >= verseStart && v.verse_num <= cappedEnd);

      if (selected.length === 0) {
        bodyEl.innerHTML = `<p class="reftag-tip-empty">Câu ${chapter}:${verseStart} chưa có trong đoạn này.</p>`;
        return;
      }

      const bookObj = bibleEngine.getBookById(bookId) || { id: bookId, name_vi: bookId, name_en: bookId };
      const htmlLines = selected.map(v => {
        let raw = (ver === 'BTT')
          ? (v.translations?.BTT || v.text_primary)
          : (v.translations?.[ver] || bibleEngine.generateVerseTranslation(v, ver, bookObj, chapter));
        const clean = bibleEngine.cleanScriptureText(String(raw || ''));
        return `<p class="reftag-verse-line"><sup class="reftag-vnum">${v.verse_num}</sup> ${clean}</p>`;
      });

      if (isChapterOnly) {
        const rangeTxt = (chapterEnd && chapterEnd > chapter) ? `đoạn ${chapter}–${chapterEnd}` : `trọn đoạn ${chapter}`;
        htmlLines.push(`<p class="reftag-more-note">… xem trước mở đầu đoạn ${chapter} (nhấp trực tiếp hoặc nhấn <strong>Đọc &amp; Đối Chiếu</strong> để đọc ${rangeTxt})</p>`);
      } else if (verseEnd > cappedEnd) {
        htmlLines.push(`<p class="reftag-more-note">… còn ${verseEnd - cappedEnd} câu nữa (nhấn <strong>Đọc &amp; Đối Chiếu</strong> để xem trọn đoạn)</p>`);
      }

      bodyEl.innerHTML = htmlLines.join('');
    } catch (err) {
      console.warn('RefTagger load error:', err);
      bodyEl.innerHTML = `<p class="reftag-tip-empty">Không thể nạp câu Kinh Thánh lúc này.</p>`;
    }
  }

  positionTooltip(tagEl) {
    if (!this.tooltipEl || !tagEl) return;
    const tip = this.tooltipEl;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = tagEl.getBoundingClientRect();
    const margin = 10;

    // Measure after visible
    const tipW = Math.min(tip.offsetWidth || 350, vw - margin * 2);
    const tipH = tip.offsetHeight || 200;

    let left;
    if (vw <= 640) {
      // Center cleanly on small mobile viewports
      left = Math.max(margin, Math.round((vw - tipW) / 2));
    } else {
      left = Math.round(rect.left + rect.width / 2 - tipW / 2);
      if (left < margin) left = margin;
      if (left + tipW > vw - margin) left = vw - tipW - margin;
    }

    // Prefer placing above the reference; flip below if not enough room above
    let top = Math.round(rect.top - tipH - 10);
    if (top < 54) {
      top = Math.round(rect.bottom + 10);
    }
    if (top + tipH > vh - margin) {
      top = Math.max(54, vh - tipH - margin);
    }

    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  scheduleHide(delay = 220) {
    this.cancelHide();
    this.hideTimer = setTimeout(() => this.hideTooltip(false), delay);
  }

  cancelHide() {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  hideTooltip(force = false) {
    if (force) {
      this.cancelHide();
      clearTimeout(this.showTimer);
    }
    if (this.tooltipEl) {
      this.tooltipEl.classList.add('hidden');
    }
    this.activeTagEl = null;
  }
}

export const refTaggerEngine = new LogosRefTagger();
