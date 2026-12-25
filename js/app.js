/* ==========================================================================
   LOGOS MULTIVERSE - MASTER APPLICATION ORCHESTRATOR
   Integrates Parallel Bible Engine, Hermeneutics, Media, AI & Community
   ========================================================================== */

import { state, ALL_TRANSLATIONS, THEMES_LIST, FONT_SIZES } from './state.js';
import { storage } from './storage.js';
import { bibleEngine } from './bible-engine.js';
import { hermeneuticsEngine } from './hermeneutics-engine.js';
import { crossRefEngine } from './crossref-engine.js';
import { mediaEngine } from './media-engine.js';
import { aiAssistant } from './ai-assistant.js';
import { blogSystem } from './blog-community.js';
import { bereaGuardian } from './berea-guardian.js';
import { devotionCalendarEngine } from './devotion-calendar-engine.js';
import { quizEngine } from './quiz-engine.js';
import { refTaggerEngine } from './reftagger-engine.js';
import { soulfulTTSEngine, getVoiceProfile, segmentParagraphIntoSoulfulPhrases } from './soulful-tts-engine.js';
import { verseShareEngine } from './verse-share.js';
import { FAV_VERSES_DATA, BIBLE_QUIZ_DATA, RESPONSIVE_READINGS_DATA, BIBLE_STORIES_DATA, BIBLE_DICT_DATA, STRONG_DICT_DATA, BIBLE_BOOK_ORDER_MAP, getChapterAudioUrl } from './portal-data.js';
import { KINHTHANH_AUDIO_VERSIONS, normalizeAudioVersionId, getAudioVersionMeta, hasKinhthanhAudio, buildRealVerseTimingMap, resolveChapterAudio } from './bible-audio-service.js';

class LogosApp {
  constructor() {
    this.currentPassageData = null;
    this.currentShelfGenre = null;
    this.activeShelfBook = null;
    this.activeTypologyMetaphorId = null;
    this.audioState = {
      isPlaying: false,
      isPaused: false,
      currentBook: null,
      currentChapter: null,
      currentVersion: 'BTT',
      currentVersionLabel: 'Bản Truyền Thống 1925',
      audioSource: 'kinhthanh.com',
      rawTimings: null,
      ttsLang: 'vi-VN',
      requestSeq: 0,
      currentVerseIndex: 0,
      currentVerseNum: 1,
      verses: [],
      timingMap: [],
      utterance: null,
      speed: 1.0,
      isSeeking: false
    };
    this.quizState = {
      currentIndex: 0,
      score: 0,
      selectedAnswer: null,
      answered: false
    };
    this.currentUtilityCategory = null;
    this.currentEditingUtilityIndex = null;
    this.quizAdminManageMode = false;
    this.isRoutingFromHash = false;
  }

  ensureSecondaryEnginesLoaded() {
    if (this._secondaryEnginesPromise) return this._secondaryEnginesPromise;
    this._secondaryEnginesPromise = Promise.all([
      hermeneuticsEngine.init(),
      mediaEngine.init(),
      blogSystem.init()
    ]).catch(e => {
      console.warn('Secondary engines lazy init warning:', e);
    });
    return this._secondaryEnginesPromise;
  }

  scheduleIdleTask(fn, timeoutMs = 1200) {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(() => fn(), { timeout: timeoutMs });
    } else {
      setTimeout(fn, Math.min(timeoutMs, 250));
    }
  }

  async init() {
    console.log('🏛️ Khởi động Logos MultiVerse Studio Edition...');

    // 1. Áp dụng Theme, Font Size, Banner, Role & gắn sự kiện NGAY LẬP TỨC (0ms chờ mạng)
    document.documentElement.setAttribute('data-theme', state.currentTheme);
    document.documentElement.setAttribute('data-font-size', state.currentFontSize);
    this.updateThemeUI(state.currentTheme);
    this.updateFontSizeUI(state.currentFontSize);
    this.initThemeSelectorModal();
    this.updateAdminBannerUI(state.adminBannerConfig);
    this.updateRoleUI(state.currentUserRole);
    state.subscribe((event, data) => this.handleStateEvent(event, data));
    this.bindEvents();
    this.initMobileResponsiveUX();
    verseShareEngine.init({
      onToast: (msg, type) => this.showToast(msg, type),
      getPassageContext: () => ({
        bookId: this.currentPassageData?.book_id || state.currentBook,
        chapter: this.currentPassageData?.chapter_num || state.currentChapter,
        verseStart: state.currentVerse || 1,
        versionCode: state.primaryVersion || 'BTT'
      })
    });

    try {
      localStorage.removeItem('logos_pref_reading_mode');
      localStorage.removeItem('logos_pref_ai_popup');
    } catch (e) {}

    // 2. Xác định Route khởi đầu TRƯỚC khi tải dữ liệu để chỉ tải đúng thứ màn hình cần
    let initialView = 'portal';
    if (typeof window !== 'undefined') {
      const initialRoute = this.parseHash(window.location.hash || window.location.pathname);
      initialView = initialRoute.view || 'portal';
      if (initialRoute.version) {
        state.primaryVersion = initialRoute.version;
      }
      if (initialRoute.book && initialRoute.chapter) {
        state.currentBook = initialRoute.book;
        state.currentChapter = initialRoute.chapter;
        if (initialRoute.verse) state.currentVerse = initialRoute.verse;
      }
    }

    this.updatePrimaryVersionLabel();
    storage.recordSessionVisit();
    this.updateHeaderVisitorCount();

    // 3. Luồng găng (Critical Path): Chỉ tải đúng dữ liệu cho màn hình hiện tại (giảm ~80% dung lượng boot!)
    if (initialView === 'portal') {
      await Promise.all([
        bibleEngine.init({ preloadPassage: false }),
        devotionCalendarEngine.loadDatabase()
      ]);
      this.initPortalView();
      this.renderPortalDevotion();
    } else if (initialView === 'bible' || initialView === 'tsk') {
      await bibleEngine.init({ preloadPassage: false });
      await this.renderChapter(state.currentBook, state.currentChapter);
      storage.recordPassageVisit(state.currentBook, state.currentChapter);
    } else {
      await Promise.all([
        bibleEngine.init({ preloadPassage: false }),
        this.ensureSecondaryEnginesLoaded()
      ]);
    }

    // 4. Kích hoạt định tuyến SPA & mở Drawer nếu đang ở chế độ Đọc trên Desktop
    if (typeof window !== 'undefined') {
      this.handleUrlRouting(false);

      if (window.innerWidth >= 992 && state.activeView === 'bible') {
        state.setReadingMode('standard');
        state.setDrawerTab('parallel');
        state.selectVerse(state.currentVerse || 1, true);
      }
    }

    // 5. Hoãn toàn bộ tác vụ phụ (Modals ẩn, Engines phụ, RefTagger, AdSense) sang lúc trình duyệt rảnh
    this.scheduleIdleTask(() => {
      this.populatePrimaryVersionSelector();
      this.populateBookPicker();
      this.populateVersionSelector();
      this.initGoogleAdSense();
      if (initialView !== 'portal') {
        devotionCalendarEngine.loadDatabase().then(() => {
          this.initPortalView();
          this.renderPortalDevotion();
        }).catch(() => {});
      }
    }, 600);

    this.scheduleIdleTask(() => {
      this.ensureSecondaryEnginesLoaded();
      refTaggerEngine.init({
        onNavigate: (bookId, chapter, verseStart) => {
          state.setActiveView('bible');
          this.navigateToPassage(bookId, chapter, verseStart);
        },
        onShare: ({ bookId, chapter, verseStart, verseEnd, versionCode }) => {
          verseShareEngine.openShareModal({ bookId, chapter, verseStart, verseEnd, versionCode });
        }
      });
    }, 1000);

    console.log('✨ Logos MultiVerse đã sẵn sàng siêu mượt!');
  }

  // State Event Listener
  handleStateEvent(event, data) {
    switch (event) {
      case 'PRIMARY_VERSION_CHANGED':
        this.updatePrimaryVersionLabel();
        this.populatePrimaryVersionSelector();
        const pReadSel = document.getElementById('portal-read-version-select');
        if (pReadSel && pReadSel.value !== data.primaryVersion) {
          pReadSel.value = data.primaryVersion;
        }
        const pListenSel = document.getElementById('portal-listen-version-select');
        if (pListenSel) {
          const normVer = normalizeAudioVersionId(data.primaryVersion);
          if (Array.from(pListenSel.options).some(opt => opt.value === normVer)) {
            pListenSel.value = normVer;
          }
        }
        storage.recordTranslationUsed(data.primaryVersion);
        this.renderChapter(state.currentBook, state.currentChapter);
        if (state.activeView === 'bible') {
          this.updateUrlHash('bible', state.currentBook, state.currentChapter, state.currentVerse, data.primaryVersion, true);
        }
        break;
      case 'PASSAGE_CHANGED':
        storage.recordPassageVisit(data.book, data.chapter);
        if (state.activeView === 'bible') {
          this.updateUrlHash('bible', data.book, data.chapter, data.verse || state.currentVerse || 1, state.primaryVersion, true);
        } else if (state.activeView === 'tsk') {
          this.updateUrlHash('tsk', data.book, data.chapter, data.verse || state.currentVerse || 1, null, true);
        }
        this._latestRenderPromise = this.renderChapter(data.book, data.chapter).then(() => {
          if (state.isDrawerOpen) {
            this.renderDrawerContent();
          }
          if (state.activeView === 'tsk') {
            this.renderTSKView();
          }
        });
        this.updateShelfActiveState(data.book, data.chapter);
        break;
      case 'VERSE_SELECTED':
        if (state.activeView === 'tsk') {
          this.renderTSKView();
          this.updateUrlHash('tsk', state.currentBook, state.currentChapter, data.verse, null, true);
          break;
        }
        if (!state.activeDrawerTab) {
          state.activeDrawerTab = 'parallel';
        }
        this.highlightActiveVerse(data.verse);
        this.renderDrawerContent();
        this.toggleDrawer(data.isDrawerOpen);

        // Cập nhật ngay lập tức nhánh URL trên thanh địa chỉ có số câu và bản dịch (e.g. #bible/NEH/1/6)
        if (state.activeView === 'bible') {
          this.updateUrlHash('bible', state.currentBook, state.currentChapter, data.verse, state.primaryVersion, true);
        } else if (state.activeView === 'portal') {
          this.updateUrlHash('portal', state.currentBook, state.currentChapter, data.verse, state.primaryVersion, true);
        }
        setTimeout(() => {
          const activeSelector = state.activeView === 'portal'
            ? `#portal-reader-chapter-container .verse-item[data-verse="${data.verse}"]`
            : `#reader-chapter-container .verse-item[data-verse="${data.verse}"]`;
          const activeEl = document.querySelector(activeSelector) || document.querySelector(`.verse-item[data-verse="${data.verse}"]`);
          if (!activeEl) return;

          if (window.innerWidth <= 991) {
            const appBody = document.getElementById('app-body');
            if (appBody && state.isDrawerOpen) {
              const bodyRect = appBody.getBoundingClientRect();
              const verseRect = activeEl.getBoundingClientRect();
              // Kiểm tra xem câu đã nằm trong tầm nhìn của nửa trên (#app-body) chưa
              // Nếu đã nằm trong khung nhìn -> TUYỆT ĐỐI GIỮ NGUYÊN VỊ TRÍ, KHÔNG TỰ CUỘN NHẢY CÂU
              const isVisible = (verseRect.top >= bodyRect.top + 6) && (verseRect.bottom <= bodyRect.bottom - 6);
              if (!isVisible) {
                activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
            } else {
              const rect = activeEl.getBoundingClientRect();
              const isVisibleWindow = (rect.top >= 54) && (rect.bottom <= window.innerHeight - 54);
              if (!isVisibleWindow) {
                activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
            }
          } else {
            // Trên máy tính: Chỉ cuộn nếu câu bị khuất ngoài tầm nhìn
            const rect = activeEl.getBoundingClientRect();
            const isVisibleDesk = (rect.top >= 64) && (rect.bottom <= window.innerHeight - 64);
            if (!isVisibleDesk) {
              activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
        }, 50);
        break;
      case 'TSK_LANGUAGE_CHANGED':
        crossRefEngine.activeLangMode = data.tskLanguage;
        if (state.activeView === 'tsk') {
          this.renderTSKView();
        }
        if (state.isDrawerOpen && state.activeDrawerTab === 'crossref') {
          this.renderDrawerContent();
        }
        break;
      case 'VERSIONS_CHANGED':
        if (Array.isArray(data.activeVersions)) {
          data.activeVersions.forEach(v => storage.recordTranslationUsed(v));
        }
        this.updateActiveVersionsCount();
        this.renderChapter(state.currentBook, state.currentChapter);
        if (state.isDrawerOpen) this.renderDrawerContent();
        break;
      case 'THEME_CHANGED':
        document.documentElement.setAttribute('data-theme', data.theme);
        this.updateThemeUI(data.theme);
        break;
      case 'FONT_SIZE_CHANGED':
        document.documentElement.setAttribute('data-font-size', data.fontSize);
        this.updateFontSizeUI(data.fontSize);
        break;
      case 'ROLE_CHANGED':
        this.updateRoleUI(data.role);
        if (state.activeView === 'blog') this.renderBlogView();
        if (state.activeView === 'community') this.renderCommunityView();
        if (state.activeView === 'donate') this.renderDonateView();
        break;
      case 'BANNER_CHANGED':
        this.updateAdminBannerUI(data.banner);
        break;
      case 'VIEW_CHANGED':
        this.switchView(data.view);
        break;
      case 'DRAWER_TOGGLED':
        this.toggleDrawer(data.isOpen);
        break;
      case 'DRAWER_TAB_CHANGED':
        this.renderDrawerContent();
        break;
      case 'READING_MODE_CHANGED':
        this.updateReadingModeUI(data.readingMode);
        this.renderChapter(state.currentBook, state.currentChapter);
        break;
    }
  }

  // Loại bỏ dấu tiếng Việt để đối chiếu chuỗi linh hoạt
  stripAccents(str) {
    if (!str || typeof str !== 'string') return '';
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  }

  // Phân giải mã sách chuẩn từ ID chuẩn, slug HTTLVN (gie, ne, sa, ...) hoặc tên sách
  resolveBookId(bookStr) {
    if (!bookStr) return 'GEN';
    const clean = String(bookStr).trim().toUpperCase();
    if (bibleEngine?.books && bibleEngine.books.length > 0) {
      // 1. Khớp trực tiếp ID (GEN, NEH, JER, ...)
      const direct = bibleEngine.books.find(b => b.id === clean);
      if (direct) return direct.id;

      // 2. Khớp slug HTTLVN (gie -> JER, ne -> NEH, sa -> GEN, ...)
      const slugLower = String(bookStr).trim().toLowerCase();
      const slugMatch = bibleEngine.books.find(b => b.httlvn_slug && b.httlvn_slug.toLowerCase() === slugLower);
      if (slugMatch) return slugMatch.id;

      // 3. Khớp tên tiếng Anh hoặc tiếng Việt không dấu
      const normTarget = this.stripAccents(slugLower).replace(/[-–\s]/g, '');
      const nameMatch = bibleEngine.books.find(b => 
        (b.name_en && b.name_en.toUpperCase() === clean) ||
        (b.name_vi && this.stripAccents(b.name_vi).replace(/[-–\s]/g, '') === normTarget)
      );
      if (nameMatch) return nameMatch.id;
    }
    return clean;
  }

  // 1.0 Phân tích cú pháp URL Hash cho Single Page Application (SPA Router)
  parseHash(hashString) {
    let raw = (hashString || (typeof window !== 'undefined' ? (window.location.hash || window.location.pathname) : '') || '').trim();
    if (!raw || raw === '#' || raw === '/') {
      return { view: 'portal', book: null, chapter: null, verse: null, version: null, subtab: null };
    }

    // 1. Tách query params (?v=BD2011, etc.)
    let version = null;
    const vMatch = raw.match(/[?&]v=([A-Za-z0-9_\-]+)/i) || 
      (typeof window !== 'undefined' && window.location.search ? window.location.search.match(/[?&]v=([A-Za-z0-9_\-]+)/i) : null);
    if (vMatch) {
      version = vMatch[1].toUpperCase();
    }

    // 2. Tách verse nếu có dạng #6 ở cuối URL (ví dụ: .../21?v=BD2011#6 hoặc .../21#6)
    let verseFromHash = null;
    const secondHashMatch = raw.match(/(?:#|\?v=.*?#)(\d+)$/);
    if (secondHashMatch) {
      verseFromHash = parseInt(secondHashMatch[1], 10);
    }

    // Làm sạch chuỗi trước khi split
    let cleanPath = raw.split('?')[0].replace(/^#\/?/, '').replace(/^\//, '');

    // Nếu có dấu hai chấm chapter:verse (ví dụ: NEH/1:6)
    let verseFromColon = null;
    if (cleanPath.includes(':')) {
      const colonParts = cleanPath.split(':');
      cleanPath = colonParts[0];
      verseFromColon = parseInt(colonParts[1], 10);
    }

    const parts = cleanPath.split('/').filter(Boolean);
    const prefix = (parts[0] || '').toLowerCase();

    let view = 'portal';
    let bookPart = null;
    let chPart = null;
    let vPart = verseFromHash || verseFromColon;

    if (['bible', 'focus-reader', 'doc', 'kinhthanh', 'doc-kinh-thanh'].includes(prefix)) {
      view = 'bible';
      bookPart = parts[1];
      chPart = parts[2];
      if (parts[3] && !vPart) vPart = parseInt(parts[3], 10);
    } else if (['tsk', 'crossref', 'doichieu'].includes(prefix)) {
      view = 'tsk';
      bookPart = parts[1];
      chPart = parts[2];
      if (parts[3] && !vPart) vPart = parseInt(parts[3], 10);
    } else if (['blog', 'baiviet'].includes(prefix)) {
      view = 'blog';
    } else if (['community', 'congdong'].includes(prefix)) {
      view = 'community';
    } else if (['media', 'video'].includes(prefix)) {
      view = 'media';
    } else if (['donate', 'danghien'].includes(prefix)) {
      view = 'donate';
    } else if (['quiz', 'dokinhthanh', 'onthi', 'tracnghiem'].includes(prefix)) {
      view = 'quiz';
    } else if (['survey', 'tklk', 'luockhao', 'thanh-kinh-luoc-khao', 'luoc-khao'].includes(prefix)) {
      view = 'survey';
      chPart = parts[1];
    } else if (['portal', 'home', 'trangchu', 'tinhnguyen'].includes(prefix)) {
      view = 'portal';
    } else {
      // Trường hợp URL trực tiếp tên sách (ví dụ: #NEH/1/6 hoặc #gie/21#6)
      const testBook = (this && typeof this.resolveBookId === 'function') ? this.resolveBookId(prefix) : null;
      if (testBook) {
        view = 'bible';
        bookPart = prefix;
        chPart = parts[1];
        if (parts[2] && !vPart) vPart = parseInt(parts[2], 10);
      }
    }

    const resolvedBook = bookPart ? ((this && typeof this.resolveBookId === 'function') ? this.resolveBookId(bookPart) : String(bookPart).toUpperCase()) : null;
    const chapter = chPart ? parseInt(chPart, 10) : null;
    const verse = vPart ? parseInt(vPart, 10) : null;
    const subtab = parts[1] ? parts[1].toLowerCase() : null;

    return { view, book: resolvedBook, chapter, verse, version, subtab };
  }

  // 1.1 Cập nhật URL Hash trên thanh địa chỉ trình duyệt (Deep Linking SPA Routing)
  updateUrlHash(viewName, bookId = null, chapterNum = null, verseNum = null, versionCode = null, replace = false) {
    if (typeof window === 'undefined' || this.isRoutingFromHash) return;

    let targetHash = `#${viewName}`;
    const vCode = versionCode || state.primaryVersion || 'BTT';
    const versionQuery = vCode && vCode !== 'BTT' ? `?v=${vCode}` : '';

    if (viewName === 'bible' || viewName === 'portal') {
      const b = this.resolveBookId(bookId || state.currentBook || 'JHN');
      const c = parseInt(chapterNum || state.currentChapter, 10) || 1;
      const v = verseNum ? parseInt(verseNum, 10) : (state.currentVerse ? parseInt(state.currentVerse, 10) : null);
      if (viewName === 'bible') {
        if (v && v > 0) {
          targetHash = `#bible/${b}/${c}/${v}${versionQuery}`;
        } else {
          targetHash = `#bible/${b}/${c}${versionQuery}`;
        }
      } else {
        if (v && v > 0) {
          targetHash = `#portal/${b}/${c}/${v}${versionQuery}`;
        } else {
          targetHash = `#portal`;
        }
      }
    } else if (viewName === 'tsk') {
      const b = this.resolveBookId(bookId || state.currentBook || 'JHN');
      const c = parseInt(chapterNum || state.currentChapter, 10) || 1;
      const v = verseNum ? parseInt(verseNum, 10) : (state.currentVerse ? parseInt(state.currentVerse, 10) : null);
      if (v && v > 0) {
        targetHash = `#tsk/${b}/${c}/${v}`;
      } else {
        targetHash = `#tsk/${b}/${c}`;
      }
    } else if (viewName === 'survey') {
      targetHash = this.activeSurveyChapterId ? `#survey/${this.activeSurveyChapterId}` : '#survey';
    }

    if (window.location.hash === targetHash) return;

    try {
      if (replace) {
        window.history.replaceState({ view: viewName, book: bookId, chapter: chapterNum, verse: verseNum }, '', targetHash);
      } else {
        window.history.pushState({ view: viewName, book: bookId, chapter: chapterNum, verse: verseNum }, '', targetHash);
      }
    } catch (e) {
      window.location.hash = targetHash;
    }
  }

  // 1.2 Điều hướng ứng dụng theo URL Hash & Lịch sử Trình duyệt (Back / Forward)
  handleUrlRouting(isNavEvent = false) {
    if (typeof window === 'undefined') return;

    const route = this.parseHash(window.location.hash || window.location.pathname);
    const currentView = state.activeView;
    const currentBook = (state.currentBook || '').toUpperCase();
    const currentChapter = parseInt(state.currentChapter, 10);
    const currentVerse = parseInt(state.currentVerse, 10);
    const currentVersion = state.primaryVersion || 'BTT';

    const isSameView = currentView === route.view;
    const isSamePassage = (!route.book || (route.book === currentBook && (!route.chapter || route.chapter === currentChapter)));
    const isSameVerse = (!route.verse || route.verse === currentVerse);
    const isSameVersion = (!route.version || route.version === currentVersion);

    if (isNavEvent && isSameView && isSamePassage && isSameVerse && isSameVersion) {
      return;
    }

    this.isRoutingFromHash = true;
    try {
      // 1. Thiết lập bản dịch được chỉ định trong URL (nếu có)
      if (route.version && route.version !== state.primaryVersion) {
        state.setPrimaryVersion(route.version);
      }

      // 2. Chuyển phân đoạn sách và chương
      if (route.book && route.chapter) {
        state.setPassage(route.book, route.chapter, route.verse || 1);
      }

      // 3. Chuyển View nếu khác
      if (currentView !== route.view) {
        state.setActiveView(route.view);
      } else {
        if (route.view === 'portal') {
          if (route.subtab === 'reader') {
            this.switchPortalTab('reader');
          } else {
            this.renderPortalView();
          }
        } else if (route.view === 'tsk') {
          this.renderTSKView();
        } else if (route.view === 'survey') {
          this.renderSurveyView('all', route.chapter);
        }
      }

      // 4. Chọn và cuộn đến câu được chỉ định trong URL
      if (route.verse) {
        setTimeout(() => {
          state.selectVerse(route.verse, true);
          this.highlightActiveVerse(route.verse);
        }, 150);
      }

      // Nếu người dùng vào URL gốc không có hash, tự động gán #portal trên thanh địa chỉ
      if (!window.location.hash) {
        window.history.replaceState({ view: 'portal' }, '', '#portal');
      }
    } finally {
      setTimeout(() => {
        this.isRoutingFromHash = false;
      }, 60);
    }
  }

  // 1. Navigation & Render View Panels
  switchView(viewName) {
    document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.view-panel').forEach(p => p.classList.add('hidden'));

    document.querySelectorAll('.nav-btn').forEach(btn => {
      if (btn.id === 'top-nav-ai-btn' || btn.dataset.view === 'ai') return;
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    const targetPanel = document.getElementById(`${viewName === 'bible' ? 'focus-reader' : viewName + '-view'}`);
    if (targetPanel) {
      targetPanel.classList.remove('hidden');
      targetPanel.classList.add('active');
    }

    // Ẩn thanh lọc thể loại khi mở Tab riêng (như KT Đối Chiếu, Dâng Hiến) để hiển thị toàn màn hình
    const genreBar = document.getElementById('genre-filter-bar');
    const genreShelf = document.getElementById('genre-bookshelf');
    if (genreBar) genreBar.classList.toggle('hidden', viewName !== 'bible');
    if (genreShelf && viewName !== 'bible') genreShelf.classList.add('hidden');

    if (viewName === 'bible' && !this.currentPassageData) {
      this.renderChapter(state.currentBook, state.currentChapter);
    }
    if (viewName === 'portal') {
      if (state.isDrawerOpen) {
        state.setDrawerOpen(false);
      }
      this.renderPortalView();
    }
    if (viewName === 'tsk') {
      if (state.isDrawerOpen) {
        state.setDrawerOpen(false);
      }
      this.renderTSKView();
    }
    if (viewName === 'blog') {
      this.ensureSecondaryEnginesLoaded().then(() => this.renderBlogView());
    }
    if (viewName === 'community') {
      this.ensureSecondaryEnginesLoaded().then(() => this.renderCommunityView());
    }
    if (viewName === 'media') {
      this.ensureSecondaryEnginesLoaded().then(() => this.renderMediaView());
    }
    if (viewName === 'donate') {
      if (state.isDrawerOpen) {
        state.setDrawerOpen(false);
      }
      this.renderDonateView();
    }
    if (viewName === 'quiz') {
      if (state.isDrawerOpen) {
        state.setDrawerOpen(false);
      }
      this.renderQuizView();
    }
    if (viewName === 'survey') {
      if (state.isDrawerOpen) {
        state.setDrawerOpen(false);
      }
      this.renderSurveyView();
    }

    // Cập nhật trạng thái nút Đọc, KT Đối Chiếu, Cổng Tĩnh Nguyện & Dâng Hiến trên mobile bottom nav và header
    const mobileReadBtn = document.getElementById('btn-mobile-read');
    if (mobileReadBtn) {
      mobileReadBtn.classList.toggle('active', viewName === 'bible');
    }
    const mobilePortalBtn = document.getElementById('btn-mobile-portal');
    if (mobilePortalBtn) {
      mobilePortalBtn.classList.toggle('active', viewName === 'portal');
    }
    const mobileTskBtn = document.getElementById('btn-mobile-tsk');
    if (mobileTskBtn) {
      mobileTskBtn.classList.toggle('active', viewName === 'tsk');
    }
    const mobileDonateBtn = document.getElementById('btn-mobile-donate');
    if (mobileDonateBtn) {
      mobileDonateBtn.classList.toggle('active', viewName === 'donate');
    }
    const headerTskBtn = document.getElementById('mobile-header-tsk-btn');
    if (headerTskBtn) {
      headerTskBtn.classList.toggle('active', viewName === 'tsk');
    }

    // Cập nhật URL Hash trên thanh địa chỉ trình duyệt (Deep Linking SPA Routing)
    this.updateUrlHash(viewName, state.currentBook, state.currentChapter, state.currentVerse, state.primaryVersion, false);
  }

  // 2. Render Chapter into Focus Reader
  async renderChapter(bookId, chapterNum) {
    const readerContainer = document.getElementById('reader-chapter-container');
    if (!readerContainer) return;

    readerContainer.innerHTML = `
      <div style="text-align: center; padding: 4rem 0;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent-gold);"></i>
        <p style="margin-top: 1rem; color: var(--text-muted);">Đang tải Lời Chúa và đối chiếu các bản dịch...</p>
      </div>
    `;

    this.currentPassageData = await bibleEngine.loadPassage(bookId, chapterNum);
    this.activeTypologyMetaphorId = null;

    // Trên cả máy tính và điện thoại: Nửa trên (#focus-reader) luôn hiển thị bản đọc chính thuần khiết
    // Khi đối chiếu trên điện thoại sẽ chia đều 50/50: nửa trên bản đọc chính, nửa dưới (#drawer-inspector) các bản đối chiếu
    const effectiveMode = 'standard';

    // Render theo Chế độ Đọc Thường hoặc Chế độ Đọc Đối Chiếu Trực Tiếp (trên mobile)
    let html = '';
    if (effectiveMode === 'parallel') {
      html = bibleEngine.renderChapterParallelHTML(this.currentPassageData, state.activeVersions, state.primaryVersion);
    } else {
      html = bibleEngine.renderChapterHTML(this.currentPassageData, state.activeVersions, state.primaryVersion);
    }
    readerContainer.innerHTML = html;

    const portalReaderContainer = document.getElementById('portal-reader-chapter-container');
    if (portalReaderContainer) {
      portalReaderContainer.innerHTML = html;
      this.rebindReaderVerseEvents(portalReaderContainer);
    }

    // Tự động tải trước các bản dịch đang kích hoạt và bản đọc chính (đặc biệt là tiếng Sắc tộc / HTTLVN / CGKPV)
    const versionsToEnsure = Array.from(new Set([...state.activeVersions, state.primaryVersion]));
    bibleEngine.ensurePassageTranslations(bookId, chapterNum, versionsToEnsure).then(loaded => {
      if (loaded && state.currentBook === bookId && state.currentChapter === chapterNum) {
        if (effectiveMode === 'parallel') {
          const updatedHtml = bibleEngine.renderChapterParallelHTML(this.currentPassageData, state.activeVersions, state.primaryVersion);
          readerContainer.innerHTML = updatedHtml;
          this.rebindReaderVerseEvents(readerContainer);
          if (portalReaderContainer) {
            portalReaderContainer.innerHTML = updatedHtml;
            this.rebindReaderVerseEvents(portalReaderContainer);
          }
        } else if (state.primaryVersion && state.primaryVersion !== 'BTT') {
          const updatedHtml = bibleEngine.renderChapterHTML(this.currentPassageData, state.activeVersions, state.primaryVersion);
          readerContainer.innerHTML = updatedHtml;
          this.rebindReaderVerseEvents(readerContainer);
          if (portalReaderContainer) {
            portalReaderContainer.innerHTML = updatedHtml;
            this.rebindReaderVerseEvents(portalReaderContainer);
          }
        }
        if (state.activeDrawerTab === 'parallel' && state.isDrawerOpen) {
          this.renderDrawerContent();
        }
      }
    });

    // Cập nhật nhãn header
    const book = bibleEngine.getBookById(bookId);
    const currentPassageLabel = document.getElementById('current-passage-label');
    if (currentPassageLabel && book) {
      currentPassageLabel.textContent = `${book.name_vi} ${chapterNum}`;
    }
    const portalPassageTabLabel = document.getElementById('portal-passage-tab-label');
    if (portalPassageTabLabel && book) {
      portalPassageTabLabel.textContent = `${book.name_vi} ${chapterNum}`;
    }

    this.rebindReaderVerseEvents(readerContainer);

    // Tự động highlight câu đang chọn
    this.highlightActiveVerse(state.currentVerse);

    // Tự động cập nhật bảng khảo cứu Drawer nếu đang mở để đồng bộ ngay lập tức
    if (state.isDrawerOpen) {
      this.renderDrawerContent();
    }
  }

  rebindReaderVerseEvents(readerContainer) {
    if (!readerContainer) return;

    // Gắn sự kiện click cho từng câu trong chế độ đọc thường
    readerContainer.querySelectorAll('.verse-item').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.verse-share-inline-btn') || e.target.closest('.btn-admin-edit-verse')) return;
        // Bảo vệ thao tác bôi đen chữ: không kích hoạt chọn câu/nhảy audio khi người dùng vừa kéo bôi đen văn bản
        if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
        const verseNum = el.dataset.verse;
        state.selectVerse(verseNum, true);

        // Nếu audio đang phát, đồng bộ nhảy câu phát tương ứng (Interactive Verse-Seek)
        if (this.audioState.isPlaying) {
          this.jumpAudioToVerse(verseNum);
        }
      });
    });

    // Nút nghe bản đọc audio ngay trên thanh tiêu đề chương & chế độ đối chiếu song song
    readerContainer.querySelectorAll('.chapter-audio-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bookId = btn.dataset.book || this.currentPassageData?.book_id || state.currentBook || 'GEN';
        const ch = parseInt(btn.dataset.ch || this.currentPassageData?.chapter_num || state.currentChapter, 10) || 1;
        const ver = btn.dataset.ver || state.primaryVersion || 'BTT';
        this.playChapterAudio(bookId, ch, state.currentVerse || 1, ver);
      });
    });

    // Nút chia sẻ siêu gọn trực tiếp trên từng câu Kinh Thánh
    readerContainer.querySelectorAll('.verse-share-inline-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bookId = btn.dataset.book || this.currentPassageData?.book_id || state.currentBook;
        const chapter = parseInt(btn.dataset.ch || this.currentPassageData?.chapter_num || state.currentChapter, 10) || 1;
        const verseStart = parseInt(btn.dataset.v, 10) || 1;
        const versionCode = btn.dataset.ver || state.primaryVersion || 'BTT';
        verseShareEngine.openShareModal({ bookId, chapter, verseStart, versionCode });
      });
    });

    // Gắn sự kiện click cho thẻ đối chiếu trong chế độ đối chiếu trực tiếp
    readerContainer.querySelectorAll('.verse-compare-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
        if (!e.target.closest('.compare-quick-drawer-btn') && !e.target.closest('.compare-share-btn')) {
          const verseNum = card.dataset.verse;
          state.selectVerse(verseNum, true);
        }
      });
    });

    readerContainer.querySelectorAll('.compare-share-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bookId = btn.dataset.book || this.currentPassageData?.book_id || state.currentBook;
        const chapter = parseInt(btn.dataset.ch || this.currentPassageData?.chapter_num || state.currentChapter, 10) || 1;
        const verseStart = parseInt(btn.dataset.verse, 10) || 1;
        const versionCode = btn.dataset.ver || state.primaryVersion || 'BTT';
        verseShareEngine.openShareModal({ bookId, chapter, verseStart, versionCode });
      });
    });

    readerContainer.querySelectorAll('.compare-quick-drawer-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const verseNum = btn.dataset.verse;
        state.selectVerse(verseNum, true);
      });
    });

    // Gắn sự kiện click cho icon ẩn dụ
    readerContainer.querySelectorAll('.metaphor-trigger').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const metaphorId = el.dataset.metaphor;
        this.activeTypologyMetaphorId = metaphorId;
        state.setDrawerTab('metaphors');
        const parentVerse = el.closest('.verse-item') || el.closest('.verse-compare-card');
        state.selectVerse(parentVerse?.dataset?.verse || 1, true);
        this.renderDrawerContent();
      });
    });

    // Gắn sự kiện chuyển nhanh Đoạn trước / Đoạn tiếp ngay trên đầu & cuối chương đọc
    readerContainer.querySelectorAll('.chapter-step-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const step = parseInt(btn.dataset.chapterStep, 10) || 0;
        const book = bibleEngine.getBookById(state.currentBook);
        const maxCh = book?.chapters_count || 1;
        const targetCh = state.currentChapter + step;
        if (targetCh >= 1 && targetCh <= maxCh) {
          state.setPassage(state.currentBook, targetCh, 1);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });

    // Nhấp vào Tên Sách hoặc Số Đoạn ngay trên tiêu đề đọc để đổi Sách hoặc đổi Đoạn tức thì
    readerContainer.querySelectorAll('.chapter-title-book-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const currentBook = bibleEngine.getBookById(state.currentBook);
        const testament = currentBook ? currentBook.testament : 'OT';
        document.querySelectorAll('.testament-tab').forEach(t => {
          t.classList.toggle('active', t.dataset.testament === testament);
        });
        const searchInput = document.getElementById('book-picker-search-input');
        const searchClear = document.getElementById('book-picker-search-clear');
        const searchBar = document.getElementById('book-picker-search-bar');
        const tabs = document.getElementById('book-picker-tabs');
        if (searchInput) searchInput.value = '';
        if (searchClear) searchClear.classList.add('hidden');
        if (searchBar) searchBar.classList.remove('hidden');
        if (tabs) tabs.classList.remove('hidden');
        this.populateBookPicker(testament, '');
        document.getElementById('books-grid')?.classList.remove('hidden');
        document.getElementById('chapters-grid')?.classList.add('hidden');
        document.getElementById('book-picker-modal')?.classList.remove('hidden');
      });
    });

    readerContainer.querySelectorAll('.chapter-title-chap-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        document.getElementById('book-picker-modal')?.classList.remove('hidden');
        this.openChaptersSelector(state.currentBook);
      });
    });

    // Nhấp vào Bản Dịch trên tiêu đề đọc để đổi Bản Dịch đọc chính tức thì
    readerContainer.querySelectorAll('.chapter-title-ver-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.populatePrimaryVersionSelector();
        document.getElementById('primary-version-modal')?.classList.remove('hidden');
      });
    });

    // Nhấp vào Bản Dịch trong chế độ đối chiếu để mở quản lý các bản song song
    readerContainer.querySelectorAll('.chapter-title-parallel-ver-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.populateVersionSelector('vi');
        document.getElementById('version-selector-modal')?.classList.remove('hidden');
      });
    });
  }

  highlightActiveVerse(verseNum) {
    document.querySelectorAll('.verse-item').forEach(el => {
      const isMatch = el.dataset.verse == verseNum;
      el.classList.toggle('verse-highlight-active', isMatch);
      el.classList.toggle('verse-selected', isMatch);
    });
    document.querySelectorAll('.verse-compare-card').forEach(card => {
      card.classList.toggle('active', card.dataset.verse == verseNum);
    });
  }

  // 3. Render Drawer Content (5 Tabs: Đối chiếu, Ẩn dụ, KT giải thích KT, Bối cảnh, AI)
  renderDrawerContent() {
    const drawerBody = document.getElementById('drawer-body');
    const drawerTitle = document.getElementById('drawer-verse-title');
    const drawerBadge = document.getElementById('drawer-verse-genre');
    if (!drawerBody || !this.currentPassageData) return;

    // Luôn ưu tiên đồng bộ theo phân đoạn đang hiển thị trên Focus Reader
    const currentBookId = this.currentPassageData.book_id || state.currentBook;
    const currentChapterNum = this.currentPassageData.chapter_num || state.currentChapter;
    if (state.currentBook !== currentBookId) state.currentBook = currentBookId;
    if (state.currentChapter !== currentChapterNum) state.currentChapter = currentChapterNum;

    // Giới hạn câu chọn hợp lệ theo phân đoạn đang mở
    const totalVerses = (this.currentPassageData.verses && this.currentPassageData.verses.length) || 1;
    if (!state.currentVerse || state.currentVerse < 1) state.currentVerse = 1;
    if (state.currentVerse > totalVerses) state.currentVerse = totalVerses;

    const book = bibleEngine.getBookById(currentBookId) || { name_vi: currentBookId, genre: 'torah' };
    const verseRefStr = `${book.name_vi} ${currentChapterNum}:${state.currentVerse}`;
    const verseKey = `${currentBookId}.${currentChapterNum}.${state.currentVerse}`;

    // Đảm bảo luôn có tab hợp lệ (cho phép chuyển tự do cả 4 tab So Sánh, Tham Chiếu, Ẩn Dụ, Bối Cảnh trên mọi thiết bị kể cả điện thoại)
    if (!state.activeDrawerTab) {
      state.activeDrawerTab = 'parallel';
    }

    if (drawerTitle) {
      drawerTitle.textContent = state.activeDrawerTab === 'parallel'
        ? `Đối Chiếu: ${verseRefStr}`
        : `Khảo Cứu: ${verseRefStr}`;
    }
    if (drawerBadge) {
      drawerBadge.textContent = book.genre.toUpperCase();
      drawerBadge.style.background = `var(--genre-${book.genre}, var(--accent-gold))`;
      drawerBadge.style.color = '#fff';
    }

    // Render drawer version selector chips bar
    this.renderDrawerVersionChips();

    // Active Tab button highlighting (Desktop tabs + Mobile Pop-up picker label & active item)
    document.querySelectorAll('.drawer-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeDrawerTab);
    });
    const mobileTabShortLabels = {
      parallel: 'So Sánh',
      crossref: 'Tham Chiếu',
      metaphors: 'Ẩn Dụ',
      context: 'Bối Cảnh'
    };
    const mobileTabLabelEl = document.getElementById('mobile-drawer-tab-picker-label');
    if (mobileTabLabelEl) {
      mobileTabLabelEl.textContent = mobileTabShortLabels[state.activeDrawerTab] || 'So Sánh';
    }
    document.querySelectorAll('.mobile-drawer-popup-option').forEach(opt => {
      opt.classList.toggle('active', opt.dataset.popupTab === state.activeDrawerTab);
    });

    switch (state.activeDrawerTab) {
      case 'parallel': {
        // Tab 1: Đối Chiếu Song Song Đa Bản Dịch & Diff Words
        const versesList = bibleEngine.getParallelVerses(currentBookId, currentChapterNum, state.currentVerse, state.activeVersions);
        let html = `
          <div class="parallel-grid animate-fade-in">
            <div class="metaphor-card parallel-intro-banner" style="border-color: var(--accent-gold-border); margin-bottom: 0.5rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
              <div>
                <h4 style="font-family: var(--font-brand); color: var(--accent-gold); margin-bottom: 0.25rem;">
                  <i class="fa-solid fa-columns"></i> Đối Chiếu Song Song ${versesList.length} Bản Dịch
                </h4>
                <p style="font-size: 0.82rem; color: var(--text-muted); margin: 0;">
                  So sánh từ ngữ và nguyên ngữ gốc để nắm bắt sâu sắc từng câu Kinh Thánh.
                </p>
              </div>
              <button id="parallel-add-versions-btn" class="drawer-action-btn parallel-add-versions-btn">
                <i class="fa-solid fa-layer-group"></i> Chọn Bản Dịch
              </button>
            </div>
        `;

        // Base text cho diff words: Ưu tiên bản dịch tiếng Việt đang đọc chính (state.primaryVersion), sau đó là BTT 1925
        const primaryVer = (typeof state !== 'undefined' && state.primaryVersion) ? state.primaryVersion : 'BTT';
        const baseViItem = versesList.find(i => i.version_id === primaryVer && i.lang === 'vi')
          || versesList.find(i => i.version_id === 'BTT' && i.lang === 'vi')
          || versesList.find(i => i.lang === 'vi');
        const baseViText = baseViItem ? bibleEngine.cleanScriptureText(baseViItem.text, baseViItem.version_id) : '';

        if (baseViItem) {
          html += `
            <div class="parallel-diff-legend" style="font-size: 0.71rem; color: var(--text-muted); margin-bottom: 0.38rem; padding: 0.24rem 0.55rem; background: rgba(212, 175, 55, 0.04); border-radius: 5px; border: 1px dashed rgba(212, 175, 55, 0.24); display: flex; align-items: center; gap: 0.4rem; line-height: 1.35;">
              <i class="fa-solid fa-circle-info" style="color: var(--accent-gold); font-size: 0.78rem; flex-shrink: 0;"></i>
              <span>Các từ có <span style="border-bottom: 1.5px dotted rgba(212, 175, 55, 0.85); color: var(--text-primary); font-weight: 600;">gạch chân chấm nhẹ</span> là từ ngữ được các bản dịch diễn đạt khác biệt so với <strong>${baseViItem.version_name || baseViItem.version_id}</strong>.</span>
            </div>
          `;
        }

        versesList.forEach((item, idx) => {
          let displayText = bibleEngine.cleanScriptureText(item.text, item.version_id);
          const isEthnicItem = bibleEngine.isEthnicVersion(item.version_id);
          if (item.version_id === 'INTERLINEAR') {
            displayText = this.renderInterlinearWordTiles(item, currentBookId, currentChapterNum);
          } else if (item.lang === 'vi' && baseViItem && item.version_id !== baseViItem.version_id && baseViText) {
            displayText = bibleEngine.diffWords(displayText, baseViText);
          }

          html += `
            <div class="parallel-verse-card clickable-popout-card" data-version="${item.version_id}">
              <div class="parallel-card-header">
                <span class="version-code-badge">
                  <span class="badge-vcode">${item.version_id}</span>
                  <span class="badge-vname">${item.version_name}</span>
                </span>
                <span class="parallel-card-actions">
                  ${item.version_id !== 'INTERLINEAR' ? `
                  <button type="button" class="card-audio-btn${hasKinhthanhAudio(item.version_id, currentBookId) ? ' has-real-audio' : ''}" data-version="${item.version_id}" title="${hasKinhthanhAudio(item.version_id, currentBookId) ? `Nghe bản đọc ${item.version_id} từ KinhThanh.com` : `Đọc câu ${verseRefStr} (${item.version_id})`}" aria-label="Nghe bản ${item.version_id}">
                    <i class="fa-solid fa-volume-high"></i><span>Nghe</span>
                  </button>
                  <button type="button" class="card-share-btn" data-version="${item.version_id}" title="Chia sẻ câu ${verseRefStr} (${item.version_id})" aria-label="Chia sẻ bản ${item.version_id}">
                    <i class="fa-solid fa-share-nodes"></i>
                  </button>` : ''}
                  <button class="card-popout-btn" data-version="${item.version_id}" title="Mở cửa sổ đọc trọn đoạn ${verseRefStr}" aria-label="Mở cửa sổ đọc">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                  </button>
                </span>
              </div>
              <div class="parallel-card-text ${item.version_id === 'INTERLINEAR' ? 'interlinear-text' : ''} ${isEthnicItem ? 'ethnic-script-text' : ''}" data-version-code="${item.version_id}">
                ${displayText}
              </div>
            </div>
          `;
        });

        html += `</div>`;
        drawerBody.innerHTML = html;

        // Gắn sự kiện nút Chọn Bản Dịch ngay trong header đối chiếu
        drawerBody.querySelector('#parallel-add-versions-btn')?.addEventListener('click', () => {
          this.populateVersionSelector('vi');
          document.getElementById('version-selector-modal')?.classList.remove('hidden');
        });

        // Gắn sự kiện mở cửa sổ đọc độc lập khi nhấp vào thẻ bản dịch hoặc nút mở
        drawerBody.querySelectorAll('.parallel-verse-card.clickable-popout-card').forEach(card => {
          card.addEventListener('click', () => {
            if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
            const vId = card.dataset.version;
            this.openPopoutReader(currentBookId, currentChapterNum, vId, state.currentVerse);
          });
        });
        drawerBody.querySelectorAll('.card-audio-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const vId = btn.dataset.version || state.primaryVersion || 'BTT';
            this.playChapterAudio(currentBookId, currentChapterNum, state.currentVerse || 1, vId);
          });
        });
        drawerBody.querySelectorAll('.card-share-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const vId = btn.dataset.version || state.primaryVersion || 'BTT';
            verseShareEngine.openShareModal({
              bookId: currentBookId,
              chapter: currentChapterNum,
              verseStart: state.currentVerse || 1,
              versionCode: vId
            });
          });
        });
        drawerBody.querySelectorAll('.card-popout-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const vId = btn.dataset.version;
            this.openPopoutReader(currentBookId, currentChapterNum, vId, state.currentVerse);
          });
        });
        drawerBody.querySelectorAll('.btn-s4a-link, .tsk-external-link').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
          });
        });

        // Gắn sự kiện click vào bất kỳ địa chỉ Kinh Thánh Đối Chiếu (TSK) nào để xem nhanh câu đó
        drawerBody.querySelectorAll('.tsk-ref-link').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const ref = btn.dataset.ref;
            if (ref) this.openPassagePreviewDialog(ref);
          });
        });

        // Tự động kiểm tra và tải các bản dịch còn thiếu / đang hiển thị loading pulse từ HTTLVN hoặc TSK
        const needsFetch = versesList.some(v => typeof v.text === 'string' && (v.text.includes('httlvn-loading-pulse') || v.text.includes('tsk-fallback-block')));
        if (needsFetch) {
          bibleEngine.ensurePassageTranslations(currentBookId, currentChapterNum, state.activeVersions).then(loaded => {
            if (loaded && state.activeDrawerTab === 'parallel') {
              this.renderDrawerContent();
            }
          });
        }
        break;
      }

      case 'metaphors': {
        if (!hermeneuticsEngine.metaphors || hermeneuticsEngine.metaphors.length === 0) {
          drawerBody.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: var(--text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải từ điển Ẩn Dụ &amp; Biểu Tượng...</div>';
          this.ensureSecondaryEnginesLoaded().then(() => {
            if (state.isDrawerOpen && state.activeDrawerTab === 'metaphors') this.renderDrawerContent();
          });
          break;
        }
        // Tab 2: Ẩn Dụ & Biểu Tượng Thần Học - Tự Động Đồng Bộ Theo Nội Dung Đang Mở
        const book = bibleEngine.getBookById(currentBookId) || { id: currentBookId, name_vi: currentBookId };
        const detectionResult = hermeneuticsEngine.detectPassageMetaphors({
          book: { id: currentBookId, name_vi: book.name_vi },
          chapterNum: currentChapterNum,
          verses: this.currentPassageData.verses,
          selectedVerseNum: state.currentVerse,
          preferredMetaphorId: this.activeTypologyMetaphorId || null
        });

        drawerBody.innerHTML = hermeneuticsEngine.renderTypologyTabHTML(detectionResult, {
          bookName: book.name_vi,
          chapterNum: state.currentChapter,
          selectedVerseNum: state.currentVerse
        });

        // Gắn sự kiện chuyển đổi giữa các chip biểu tượng
        drawerBody.querySelectorAll('.metaphor-tab-chip').forEach(chip => {
          chip.addEventListener('click', () => {
            this.activeTypologyMetaphorId = chip.dataset.metaphorId;
            this.renderDrawerContent();
          });
        });

        // Gắn sự kiện click phân đoạn trọng tâm
        drawerBody.querySelectorAll('.crossref-pill').forEach(pill => {
          pill.addEventListener('click', () => {
            const passage = pill.dataset.passage;
            this.openPassagePreviewDialog(passage);
          });
        });

        // Gắn sự kiện Tìm Kiếm & Truy Xuất Hình Ảnh Xuyên Suốt Toàn Bộ 66 Sách Kinh Thánh Theo 3 Thời Kỳ
        this.bindThreeEraImagerySearch(drawerBody, detectionResult.activeMetaphor);
        break;
      }

      case 'crossref': {
        // Tab 3: Kinh Thánh Đối Chiếu (BibleHub TSK & Bản Truyền Thống 1925)
        const currVerseObj = this.currentPassageData.verses.find(v => v.verse_num === state.currentVerse);
        const refs = (currVerseObj && currVerseObj.cross_refs) ? currVerseObj.cross_refs : null;
        drawerBody.innerHTML = crossRefEngine.renderCrossReferenceHTML(verseKey, refs);

        drawerBody.querySelectorAll('.crossref-peek-btn, .tsk-ref-link').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const ref = btn.dataset.ref;
            if (ref) this.openPassagePreviewDialog(ref);
          });
        });

        drawerBody.querySelectorAll('.tsk-verse-anchor-link').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const b = btn.dataset.tskJumpBook;
            const c = parseInt(btn.dataset.tskJumpCh, 10) || 1;
            const v = parseInt(btn.dataset.tskJumpV, 10) || 1;
            if (b) {
              state.setPassage(b, c, v);
            }
          });
        });

        drawerBody.querySelector('#drawer-open-full-tsk-tab-btn')?.addEventListener('click', () => {
          state.setActiveView('tsk');
        });

        drawerBody.querySelectorAll('.tsk-lang-toggle-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const lang = btn.dataset.tskLang || 'vi';
            state.setTSKLanguage(lang);
          });
        });

        if (!bibleEngine.tskBookCache[currentBookId.toUpperCase()]) {
          bibleEngine.fetchTSKBook(currentBookId).then(tskBook => {
            if (tskBook && state.activeDrawerTab === 'crossref') {
              this.renderDrawerContent();
            }
          });
        }
        break;
      }

      case 'context': {
        if (!hermeneuticsEngine.genres || Object.keys(hermeneuticsEngine.genres).length === 0) {
          drawerBody.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: var(--text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải Bối Cảnh &amp; Thể Loại...</div>';
          this.ensureSecondaryEnginesLoaded().then(() => {
            if (state.isDrawerOpen && state.activeDrawerTab === 'context') this.renderDrawerContent();
          });
          break;
        }
        // Tab 4: Bối Cảnh Lịch Sử, Thánh Kinh Lược Khảo & 8 Thể Loại Văn Chương
        const tklkBookChapter = (this.tklkIndex || []).find(x => {
          if (x.book_id === currentBookId) return true;
          if (x.book_id && x.book_id.includes(currentBookId)) return true;
          if (currentBookId === 'NAH' && x.book_id === 'NAM') return true;
          return false;
        });
        let tklkBanner = '';
        if (tklkBookChapter) {
          tklkBanner = `
            <div class="tklk-drawer-banner animate-fade-in" style="background: rgba(212, 175, 55, 0.08); border: 1.5px solid var(--accent-gold); border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 1rem;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <div>
                  <div style="font-weight: 700; color: var(--accent-gold); font-size: 0.95rem;">
                    <i class="fa-solid fa-book-bookmark"></i> Thánh Kinh Lược Khảo: ${tklkBookChapter.title}
                  </div>
                  <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;">
                    Bản dịch Halley's Bible Handbook &bull; Chương ${tklkBookChapter.id} &bull; ${(tklkBookChapter.word_count || 0).toLocaleString()} từ
                  </div>
                </div>
                <button type="button" class="btn-primary btn-open-drawer-tklk" data-chapter="${tklkBookChapter.id}" style="padding: 0.35rem 0.85rem; font-size: 0.82rem; font-weight: 700; cursor: pointer;">
                  <i class="fa-solid fa-book-open"></i> Đọc Lược Khảo
                </button>
              </div>
            </div>
          `;
        } else if (!this.tklkIndex) {
          fetch('data/tklk/tklk-index.json')
            .then(r => r.json())
            .then(data => {
              this.tklkIndex = data;
              if (state.activeDrawerTab === 'context') this.renderDrawerContent();
            })
            .catch(() => {});
        }

        drawerBody.innerHTML = tklkBanner + hermeneuticsEngine.renderGenreGuideHTML(book.genre, book);

        drawerBody.querySelector('.btn-open-drawer-tklk')?.addEventListener('click', (e) => {
          const chId = parseInt(e.currentTarget.dataset.chapter, 10);
          state.setDrawerOpen(false);
          state.setActiveView('survey');
          this.renderSurveyChapter(chId);
        });
        break;
      }

      case 'ai': {
        // Tab 5: Trợ Lý Thánh Kinh AI
        drawerBody.innerHTML = aiAssistant.renderAIChatHTML({
          ref: verseRefStr,
          book: book.name_vi,
          chapter: state.currentChapter,
          verse: state.currentVerse
        });

        // Gắn sự kiện gửi câu hỏi AI
        const sendBtn = drawerBody.querySelector('#ai-send-btn');
        const input = drawerBody.querySelector('#ai-user-query-input');
        const messagesList = drawerBody.querySelector('#ai-messages-list');

        const executeQuery = async (queryText) => {
          if (!queryText.trim()) return;
          // Add user message bubble
          const userMsg = document.createElement('div');
          userMsg.className = 'ai-message user';
          userMsg.textContent = queryText;
          messagesList.appendChild(userMsg);
          input.value = '';

          // Add loading bubble
          const loadingMsg = document.createElement('div');
          loadingMsg.className = 'ai-message assistant';
          loadingMsg.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang suy ngẫm và phân tích thần học...';
          messagesList.appendChild(loadingMsg);
          messagesList.scrollTop = messagesList.scrollHeight;

          const genreKey = book.genre || 'gospel';
          const genreGuide = hermeneuticsEngine?.getGenreGuide ? hermeneuticsEngine.getGenreGuide(genreKey) : (hermeneuticsEngine?.genreGuides?.[genreKey] || null);
          const crossRefs = crossRefEngine.getCrossReferences(verseKey);

          const responseText = await aiAssistant.ask(queryText, {
            ref: verseRefStr,
            book: book.name_vi,
            bookId: currentBookId,
            chapter: currentChapterNum,
            verse: state.currentVerse,
            passageData: this.currentPassageData,
            activeVersions: state.activeVersions,
            crossReferences: crossRefs,
            genreGuide: genreGuide
          });

          loadingMsg.innerHTML = `
            <i class="fa-solid fa-dove" style="color: var(--accent-gold); margin-top: 2px;"></i>
            <div>${responseText}</div>
          `;
          this.bindCopilotActionButtons(loadingMsg);
          messagesList.scrollTop = messagesList.scrollHeight;
        };

        if (sendBtn && input) {
          sendBtn.addEventListener('click', () => executeQuery(input.value));
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') executeQuery(input.value);
          });
        }

        drawerBody.querySelectorAll('.suggested-prompt-chip').forEach(chip => {
          chip.addEventListener('click', () => executeQuery(chip.dataset.prompt));
        });

        // Role buttons in drawer
        drawerBody.querySelectorAll('.fab-role-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const role = btn.dataset.role;
            aiAssistant.setRole(role);
            this.updateFloatingAIRolePills();
            drawerBody.querySelectorAll('.fab-role-btn').forEach(b => b.classList.toggle('active', b.dataset.role === role));
          });
        });

        const keyBtn = drawerBody.querySelector('#ai-configure-key-btn');
        if (keyBtn) {
          keyBtn.addEventListener('click', () => {
            this.openAISettingsModal();
          });
        }

        const badgeBtn = drawerBody.querySelector('#ai-model-badge-btn');
        if (badgeBtn) {
          badgeBtn.addEventListener('click', () => {
            this.openAISettingsModal();
          });
        }

        const deepToggleBtn = drawerBody.querySelector('#ai-deep-research-toggle-btn');
        if (deepToggleBtn) {
          deepToggleBtn.addEventListener('click', () => {
            const cur = aiAssistant.getDeepResearchEnabled();
            aiAssistant.setDeepResearchEnabled(!cur);
            this.renderDrawerContent();
            const floatingDeepBtn = document.getElementById('floating-deep-research-btn');
            if (floatingDeepBtn) {
              const isNow = aiAssistant.getDeepResearchEnabled();
              floatingDeepBtn.classList.toggle('active', isNow);
              const textSpan = floatingDeepBtn.querySelector('.ctrl-btn-text');
              if (textSpan) textSpan.textContent = isNow ? 'Deep: BẬT' : 'Deep: TẮT';
            }
          });
        }

        const clearHistoryBtn = drawerBody.querySelector('#ai-clear-history-btn');
        if (clearHistoryBtn) {
          clearHistoryBtn.addEventListener('click', () => {
            aiAssistant.clearConversationHistory();
            if (messagesList) {
              messagesList.innerHTML = `
                <div class="ai-message assistant">
                  <i class="fa-solid fa-dove" style="color: var(--accent-gold); margin-top: 2px;"></i>
                  <div>Đã làm mới dòng bộ nhớ hội thoại Kimchi Stream. Sẵn sàng tiếp nhận câu hỏi mới!</div>
                </div>
              `;
            }
            const floatingMsgs = document.getElementById('floating-ai-messages');
            if (floatingMsgs) {
              floatingMsgs.innerHTML = `
                <div class="floating-ai-msg assistant animate-fade-in">
                  <div class="fab-avatar"><i class="fa-solid fa-dove"></i></div>
                  <div class="fab-bubble">Đã làm mới dòng bộ nhớ hội thoại Kimchi Stream. Sẵn sàng hỗ trợ bạn!</div>
                </div>
              `;
            }
          });
        }

        const webToggleBtn = drawerBody.querySelector('#ai-web-search-toggle-btn');
        if (webToggleBtn) {
          webToggleBtn.addEventListener('click', () => {
            const cur = aiAssistant.getWebSearchEnabled();
            aiAssistant.setWebSearchEnabled(!cur);
            this.renderDrawerContent();
            const floatingWebBtn = document.getElementById('floating-web-toggle-btn');
            if (floatingWebBtn) {
              const isNow = aiAssistant.getWebSearchEnabled();
              floatingWebBtn.classList.toggle('active', isNow);
              const textSpan = floatingWebBtn.querySelector('.ctrl-btn-text');
              if (textSpan) textSpan.textContent = isNow ? 'Web: BẬT' : 'Web: TẮT';
            }
          });
        }
        break;
      }
    }

    // Quét RefTagger tức thì trong bảng Khảo Cứu (Bối Cảnh, Ẩn Dụ, AI) để mọi trích dẫn Kinh Thánh (vd: 1Co 11–14, Rô-ma 6, Ga 2:16) đều nhấp đọc được ngay
    if (state.activeDrawerTab !== 'parallel') {
      if (!refTaggerEngine.isInitialized) {
        refTaggerEngine.init({
          onNavigate: (bookId, chapter, verseStart) => {
            state.setActiveView('bible');
            this.navigateToPassage(bookId, chapter, verseStart);
          },
          onShare: ({ bookId, chapter, verseStart, verseEnd, versionCode }) => {
            verseShareEngine.openShareModal({ bookId, chapter, verseStart, verseEnd, versionCode });
          }
        });
      }
      refTaggerEngine.scanElement(drawerBody);
    }
  }

  bindThreeEraImagerySearch(drawerBody, activeMetaphor = null) {
    if (!drawerBody) return;
    const inputEl = drawerBody.querySelector('#imagery-3era-search-input');
    const submitBtn = drawerBody.querySelector('#imagery-3era-search-btn');
    const resultsContainer = drawerBody.querySelector('#imagery-3era-results-container');
    const searchBox = drawerBody.querySelector('#imagery-3era-search-box');
    if (!inputEl || !resultsContainer) return;

    let lastResult = null;

    const renderWithFilter = (eraFilter = 'all') => {
      if (!lastResult) return;
      resultsContainer.innerHTML = hermeneuticsEngine.renderImagerySearchResultsHTML(lastResult, eraFilter);

      resultsContainer.querySelectorAll('.imagery-era-tab, .imagery-show-all-era-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const nextFilter = btn.dataset.eraFilter || 'all';
          renderWithFilter(nextFilter);
        });
      });

      resultsContainer.querySelectorAll('.imagery-verse-ref-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const bId = btn.dataset.book;
          const ch = parseInt(btn.dataset.ch, 10) || 1;
          const v = parseInt(btn.dataset.v, 10) || 1;
          if (bId) {
            this.navigateToPassage(bId, ch, v);
          }
        });
      });
    };

    const runImagerySearch = async (queryText, metaphorObj = null, scrollIntoView = false) => {
      const q = (queryText || '').trim();
      if (!q) {
        resultsContainer.innerHTML = '';
        return;
      }
      inputEl.value = q;
      if (scrollIntoView && searchBox) {
        searchBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      if (!bibleEngine.fullBibleIndex) {
        resultsContainer.innerHTML = `
          <div class="imagery-loading-state">
            <i class="fa-solid fa-spinner fa-spin"></i> Đang tải chỉ mục toàn bộ 66 sách (31.102 câu Kinh Thánh)...
          </div>
        `;
      }
      const corpus = await bibleEngine.loadFullBibleIndex();
      lastResult = hermeneuticsEngine.searchImageryAcrossThreeEras(q, corpus, metaphorObj);
      renderWithFilter('all');
    };

    if (submitBtn) {
      submitBtn.addEventListener('click', () => runImagerySearch(inputEl.value, null, false));
    }
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runImagerySearch(inputEl.value, null, false);
      }
    });

    drawerBody.querySelectorAll('.imagery-quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const q = chip.dataset.imageryQ || '';
        runImagerySearch(q, null, false);
      });
    });

    drawerBody.querySelectorAll('.btn-trace-imagery-whole-bible').forEach(btn => {
      btn.addEventListener('click', () => {
        const mId = btn.dataset.metaphorId;
        const q = btn.dataset.imageryQ || '';
        const matched = (mId && hermeneuticsEngine.getMetaphorById(mId)) || activeMetaphor || null;
        runImagerySearch(q, matched, true);
      });
    });
  }

  toggleDrawer(isOpen) {
    const drawer = document.getElementById('drawer-inspector');
    if (drawer) {
      drawer.classList.toggle('open', isOpen);
      if (!isOpen) drawer.classList.remove('expanded');
    }
    document.body.classList.toggle('drawer-open', isOpen);
    document.body.classList.toggle('mobile-split-active', isOpen);
    const appBody = document.getElementById('app-body');
    if (appBody) {
      appBody.classList.toggle('drawer-open', isOpen);
    }

    // Dynamic top-offset adjustment on desktop so drawer is always below the sticky header
    if (isOpen && window.innerWidth >= 992) {
      const header = document.getElementById('main-header');
      if (header) {
        const rect = header.getBoundingClientRect();
        const topOff = Math.max(Math.round(rect.bottom) + 6, 64);
        document.documentElement.style.setProperty('--drawer-top-offset', `${topOff}px`);
      }
    }
    // Đồng bộ nút Đối Chiếu trên Mobile Header với trạng thái chia đôi màn hình 50/50
    const headerCompareBtn = document.getElementById('mobile-header-compare-btn');
    const headerCompareLabel = document.getElementById('mobile-header-compare-label');
    if (headerCompareBtn) {
      headerCompareBtn.classList.toggle('active', isOpen);
      const icon = headerCompareBtn.querySelector('i');
      if (icon) {
        icon.className = isOpen ? 'fa-solid fa-book-open' : 'fa-solid fa-columns';
      }
    }
    if (headerCompareLabel) {
      headerCompareLabel.textContent = isOpen ? 'Đọc Thường' : 'Đối Chiếu';
    }
    // Cập nhật trạng thái nút Đối Chiếu trên Mobile Bottom Nav
    const parallelBtn = document.getElementById('btn-mobile-parallel');
    if (parallelBtn) {
      parallelBtn.classList.toggle('active', isOpen && state.activeDrawerTab === 'parallel');
    }
  }

  // Render các chip chọn bản dịch nhanh ngay trên đỉnh bảng khảo cứu (Handwritten Request)
  renderDrawerVersionChips() {
    const container = document.getElementById('drawer-version-chips');
    if (!container) return;

    let html = '';
    state.activeVersions.forEach(vId => {
      const t = ALL_TRANSLATIONS.find(item => item.id === vId);
      const name = t ? t.id : vId;
      html += `
        <span class="drawer-vchip active" data-vid="${vId}" title="${t ? t.name : vId}">
          ${name}
          ${state.activeVersions.length > 1 ? `<span class="drawer-vchip-remove" data-vid="${vId}">&times;</span>` : ''}
        </span>
      `;
    });

    html += `
      <button class="drawer-vchip add-more" id="drawer-add-version-chip-btn" title="Thêm bản dịch đối chiếu">
        <i class="fa-solid fa-plus"></i> Thêm
      </button>
    `;

    container.innerHTML = html;

    // Bắt sự kiện xóa bản dịch
    container.querySelectorAll('.drawer-vchip-remove').forEach(rmBtn => {
      rmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const vId = rmBtn.dataset.vid;
        state.toggleVersion(vId);
      });
    });

    // Bắt sự kiện thêm bản dịch
    container.querySelector('#drawer-add-version-chip-btn')?.addEventListener('click', () => {
      this.populateVersionSelector('vi');
      document.getElementById('version-selector-modal')?.classList.remove('hidden');
    });
  }

  // Mở hộp thoại đọc câu Kinh Thánh trọng tâm
  async openPassagePreviewDialog(refString) {
    const modal = document.getElementById('passage-preview-modal');
    const titleEl = document.getElementById('preview-passage-title');
    const genreEl = document.getElementById('preview-passage-genre');
    const bodyEl = document.getElementById('preview-passage-body');
    const gotoBtn = document.getElementById('preview-goto-chapter-btn');
    if (!modal || !bodyEl) return;

    modal.classList.remove('hidden');
    if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-scroll"></i> ${refString}`;
    if (bodyEl) bodyEl.innerHTML = `<div class="loading-state" style="padding: 2rem; text-align: center; color: var(--accent-gold);"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải câu Kinh Thánh...</div>`;

    const data = await bibleEngine.getVersesByRef(refString);
    if (genreEl) {
      const gColor = `var(--genre-${data.book?.genre || 'prophecy'}, var(--accent-gold))`;
      genreEl.textContent = (data.book?.genre || 'KINH THÁNH').toUpperCase();
      genreEl.style.background = gColor;
      genreEl.style.color = '#fff';
    }

    let versesHtml = '';
    if (data.verses && data.verses.length > 0) {
      data.verses.forEach(v => {
        versesHtml += `
          <div class="preview-verse-row">
            <span class="preview-vnum">${v.verse_num}</span>
            <span class="preview-vtext">${v.text}</span>
          </div>
        `;
      });
    } else {
      versesHtml = `<p style="color: var(--text-muted); text-align: center; padding: 1.5rem;">Chưa có bản văn chi tiết cho phân đoạn này.</p>`;
    }
    bodyEl.innerHTML = versesHtml;

    // Gắn sự kiện chuyển đến đọc cả chương
    if (gotoBtn) {
      gotoBtn.onclick = () => {
        modal.classList.add('hidden');
        if (data.book && data.chapter) {
          state.setPassage(data.book.id, data.chapter, data.verseStart || 1);
        }
      };
    }
  }

  // 4. Render Blog, Community & Media Panels
  renderBlogView() {
    const blogView = document.getElementById('blog-view');
    if (!blogView) return;
    blogView.innerHTML = blogSystem.renderMasterBlogHTML(state.currentUserRole);

    const createBlogBtn = blogView.querySelector('#admin-create-blog-btn');
    if (createBlogBtn) {
      createBlogBtn.addEventListener('click', () => {
        this.openAdminArticleModal();
      });
    }

    // Gắn sự kiện Sửa bài khảo luận
    blogView.querySelectorAll('.btn-edit-article').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        this.openAdminArticleModal(id);
      });
    });

    // Gắn sự kiện Xóa bài khảo luận
    blogView.querySelectorAll('.btn-delete-article').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        if (confirm('Bạn có chắc chắn muốn xóa bài khảo luận này không?')) {
          blogSystem.deleteMasterBlog(id);
          this.renderBlogView();
        }
      });
    });
  }

  renderCommunityView() {
    const commView = document.getElementById('community-view');
    if (!commView) return;
    commView.innerHTML = blogSystem.renderCommunityCirclesHTML(state.currentUserRole);

    // Gắn sự kiện Duyệt bài cho Quản trị viên
    commView.querySelectorAll('.btn-mod-approve').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        blogSystem.approveCommunityPost(id);
        alert('Đã phê duyệt xuất bản bài viết cộng đồng thành công!');
        this.renderCommunityView();
      });
    });

    commView.querySelectorAll('.btn-mod-reject').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        blogSystem.rejectCommunityPost(id);
        alert('Đã từ chối hiển thị bài viết.');
        this.renderCommunityView();
      });
    });

    commView.querySelectorAll('.btn-mod-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        if (confirm('Bạn có chắc chắn muốn xóa bài chia sẻ này khỏi hệ thống không?')) {
          blogSystem.deleteCommunityPost(id);
          this.renderCommunityView();
        }
      });
    });

    // Gắn sự kiện Sửa bài viết cộng đồng cho Quản trị viên
    commView.querySelectorAll('.btn-edit-community-post').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        this.openAdminCommunityPostModal(id);
      });
    });

    // Xử lý gửi bài chia sẻ cộng đồng
    const submitBtn = commView.querySelector('#submit-community-post-btn');
    const alertBox = commView.querySelector('#berea-validation-alert');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => {
        const author = commView.querySelector('#community-author-input').value;
        const branch_id = commView.querySelector('#community-branch-select').value;
        const title = commView.querySelector('#community-title-input').value;
        const content = commView.querySelector('#community-content-input').value;

        if (!title.trim() || !content.trim()) {
          alert('Vui lòng nhập đầy đủ tiêu đề và nội dung bài chia sẻ.');
          return;
        }

        const res = blogSystem.submitCommunityPost({ author, branch_id, title, content });
        if (!res.success) {
          alertBox.innerHTML = bereaGuardian.renderGuardianNoticeHTML(res.reason, res.reminder);
          alertBox.classList.remove('hidden');
        } else {
          alertBox.classList.add('hidden');
          alert('Bài viết của bạn đã vượt qua sự kiểm duyệt nội dung và đang chờ Quản Trị Viên phê duyệt trước khi xuất bản công khai!');
          this.renderCommunityView();
        }
      });
    }

    // Xử lý chat thảo luận
    const chatBtn = commView.querySelector('#chat-send-btn');
    const chatInput = commView.querySelector('#chat-user-msg-input');
    if (chatBtn && chatInput) {
      const sendChat = () => {
        const text = chatInput.value;
        if (!text.trim()) return;
        const res = blogSystem.sendChatMessage('Bạn', text);
        if (!res.success) {
          alert(`Hệ thống kiểm duyệt nhắc nhở:\n${res.reason}\n\n${res.reminder}`);
        } else {
          chatInput.value = '';
          this.renderCommunityView();
        }
      };
      chatBtn.addEventListener('click', sendChat);
      chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') sendChat();
      });
    }
  }

  renderMediaView() {
    const mediaView = document.getElementById('media-view');
    if (mediaView) {
      mediaView.innerHTML = mediaEngine.renderMediaHubHTML(state.currentUserRole);

      // Event listeners for season filter pills
      mediaView.querySelectorAll('.media-season-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          const s = btn.getAttribute('data-season');
          mediaEngine.setSeason(s);
          this.renderMediaView();
        });
      });

      // Admin Create Media button
      mediaView.querySelector('#admin-create-media-btn')?.addEventListener('click', () => {
        this.openAdminMediaModal();
      });

      // Admin Edit / Delete Media buttons
      mediaView.querySelectorAll('.btn-edit-media').forEach(btn => {
        btn.addEventListener('click', () => {
          const vid = btn.getAttribute('data-id');
          this.openAdminMediaModal(vid);
        });
      });

      mediaView.querySelectorAll('.btn-delete-media').forEach(btn => {
        btn.addEventListener('click', () => {
          const vid = btn.getAttribute('data-id');
          if (confirm('Bạn có chắc muốn xóa video media này không?')) {
            mediaEngine.deleteMediaVideo(vid);
            this.renderMediaView();
          }
        });
      });
    }
  }

  // 4.5 Render Dedicated "KT Đối Chiếu" Tab (#tsk-view - https://biblehub.com/tsk/ in English & Vietnamese BTT 1925)
  async renderTSKView() {
    const tskView = document.getElementById('tsk-view');
    if (!tskView) return;
    const container = tskView.querySelector('.tsk-container') || tskView;

    const bookId = (state.currentBook || 'JHN').toUpperCase();
    const chapterNum = parseInt(state.currentChapter, 10) || 1;
    let verseNum = parseInt(state.currentVerse, 10) || 1;
    const lang = state.tskLanguage || 'vi';

    // Ensure passage & local 66-book TSK database are loaded
    const [passageData] = await Promise.all([
      bibleEngine.loadPassage(bookId, chapterNum),
      bibleEngine.fetchTSKBook(bookId)
    ]);
    this.currentPassageData = passageData;

    const totalVerses = (passageData?.verses && passageData.verses.length) || 1;
    if (verseNum < 1) verseNum = 1;
    if (verseNum > totalVerses) verseNum = totalVerses;

    const cachedLive = crossRefEngine.liveCache[`${bookId}.${chapterNum}.${verseNum}`] || null;

    container.innerHTML = crossRefEngine.renderTSKHubHTML({
      bookId,
      chapterNum,
      verseNum,
      lang,
      passageData,
      liveData: cachedLive
    });

    this.bindTSKViewEvents(container, bookId, chapterNum, verseNum, totalVerses);

    // Fetch live BibleHub TSK metadata (Outline, Jump to Previous/Next, Parallel Verses, Live TSK) if not cached yet
    if (!cachedLive) {
      crossRefEngine.fetchLiveBibleHubData(bookId, chapterNum, verseNum).then(liveData => {
        if (
          liveData &&
          state.activeView === 'tsk' &&
          (state.currentBook || '').toUpperCase() === bookId &&
          parseInt(state.currentChapter, 10) === chapterNum &&
          parseInt(state.currentVerse, 10) === verseNum
        ) {
          container.innerHTML = crossRefEngine.renderTSKHubHTML({
            bookId,
            chapterNum,
            verseNum,
            lang: state.tskLanguage || 'vi',
            passageData: this.currentPassageData,
            liveData
          });
          this.bindTSKViewEvents(container, bookId, chapterNum, verseNum, totalVerses);
        }
      });
    }
  }

  bindTSKViewEvents(container, bookId, chapterNum, verseNum, totalVerses) {
    if (!container) return;

    // 1. Chuyển đổi 2 phiên bản ngôn ngữ: Vietnamese (Bản Truyền Thống 1925) <-> English (BibleHub TSK)
    container.querySelectorAll('.tsk-edition-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const edition = btn.dataset.tskEdition || 'vi';
        state.setTSKLanguage(edition);
      });
    });

    // 2. Bật/tắt bảng Danh Mục 66 Sách (Index of /tsk/)
    container.querySelector('#tsk-toggle-directory-btn')?.addEventListener('click', () => {
      crossRefEngine.showBookDirectory = !crossRefEngine.showBookDirectory;
      this.renderTSKView();
    });

    // 3. Nhấp chọn sách từ Danh Mục 66 Sách
    container.querySelectorAll('.tsk-dir-book-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const targetBook = chip.dataset.dirBook;
        if (targetBook) {
          crossRefEngine.showBookDirectory = false;
          state.setPassage(targetBook, 1, 1);
        }
      });
    });

    // 4. Dropdown chọn Sách / Đoạn / Câu
    container.querySelector('#tsk-select-book')?.addEventListener('change', (e) => {
      state.setPassage(e.target.value, 1, 1);
    });

    container.querySelector('#tsk-select-chapter')?.addEventListener('change', (e) => {
      const ch = parseInt(e.target.value, 10) || 1;
      state.setPassage(bookId, ch, 1);
    });

    container.querySelector('#tsk-select-verse')?.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10) || 1;
      crossRefEngine.viewScope = 'verse';
      state.selectVerse(v, state.isDrawerOpen);
    });

    // 5. Nút Câu Trước (◄ Prev) & Câu Tiếp (Next ►)
    container.querySelector('#tsk-prev-verse-btn')?.addEventListener('click', () => {
      crossRefEngine.viewScope = 'verse';
      if (verseNum > 1) {
        state.selectVerse(verseNum - 1, state.isDrawerOpen);
      } else if (chapterNum > 1) {
        state.setPassage(bookId, chapterNum - 1, 1);
      }
    });

    container.querySelector('#tsk-next-verse-btn')?.addEventListener('click', () => {
      crossRefEngine.viewScope = 'verse';
      const bookObj = bibleEngine.getBookById(bookId);
      const maxCh = bookObj?.chapters_count || 1;
      if (verseNum < totalVerses) {
        state.selectVerse(verseNum + 1, state.isDrawerOpen);
      } else if (chapterNum < maxCh) {
        state.setPassage(bookId, chapterNum + 1, 1);
      }
    });

    // 6. Chuyển đổi chế độ Xem Từng Câu <-> Xem Cả Đoạn
    container.querySelector('#tsk-scope-toggle-btn')?.addEventListener('click', () => {
      crossRefEngine.viewScope = crossRefEngine.viewScope === 'chapter' ? 'verse' : 'chapter';
      this.renderTSKView();
    });

    // 7. Nhấp chọn nhanh câu trên thanh Verse Pills hoặc Bố Cục Chương (Chapter Outline)
    container.querySelectorAll('.tsk-vnum-pill, .tsk-outline-vbtn, .tsk-focus-single-btn').forEach(pill => {
      pill.addEventListener('click', () => {
        const v = parseInt(pill.dataset.tskVpill, 10) || 1;
        crossRefEngine.viewScope = 'verse';
        state.selectVerse(v, state.isDrawerOpen);
      });
    });

    // 8. Nhấp vào địa chỉ câu đối chiếu (.tsk-verse-anchor-link) hoặc chủ đề (.tsk-jump-chip) để mở câu đó ngay trong tab KT Đối Chiếu
    container.querySelectorAll('.tsk-verse-anchor-link, .tsk-jump-chip').forEach(link => {
      link.addEventListener('click', () => {
        const b = link.dataset.tskJumpBook;
        const c = parseInt(link.dataset.tskJumpCh, 10) || 1;
        const v = parseInt(link.dataset.tskJumpV, 10) || 1;
        if (b) {
          crossRefEngine.viewScope = 'verse';
          state.setPassage(b, c, v);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });

    // 9. Nút Xem Đoạn Nhanh (Modal Peek)
    container.querySelectorAll('.tsk-peek-modal-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const ref = btn.dataset.ref;
        if (ref) this.openPassagePreviewDialog(ref);
      });
    });
  }

  // 4.6 Google AdSense Engine & Mục "Dâng Hiến Xây Dựng Website" (VCB 9368045059 - Y Simon Ktul - LH 0368045059)
  initGoogleAdSense() {
    const adConfig = storage.getAdSenseConfig();
    const pubId = adConfig.publisherId || 'ca-pub-9368045059000000';

    // Cập nhật thẻ meta và script Google AdSense trên <head>
    const metaTag = document.getElementById('google-adsense-meta');
    if (metaTag) metaTag.setAttribute('content', pubId);

    const scriptTag = document.getElementById('google-adsense-script');
    if (scriptTag && !scriptTag.src.includes(pubId)) {
      scriptTag.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(pubId)}`;
    }

    // Ẩn/hiện khung quảng cáo cuối chương đọc theo cấu hình
    const readerAdFooter = document.getElementById('reader-adsense-footer');
    if (readerAdFooter) {
      readerAdFooter.classList.toggle('hidden', !adConfig.enabled);
      const ins = readerAdFooter.querySelector('ins.adsbygoogle');
      if (ins) {
        ins.setAttribute('data-ad-client', pubId);
        ins.setAttribute('data-ad-slot', adConfig.slotReaderBottom || '9368045059');
      }
      readerAdFooter.querySelector('[data-open-donate="true"]')?.addEventListener('click', () => {
        state.setActiveView('donate');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    this.triggerAdSensePush();
  }

  triggerAdSensePush() {
    try {
      const adConfig = storage.getAdSenseConfig();
      if (!adConfig.enabled || typeof window === 'undefined') return;
      window.adsbygoogle = window.adsbygoogle || [];
      document.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])').forEach(() => {
        try {
          window.adsbygoogle.push({});
        } catch (err) {
          // Bỏ qua lỗi khi chạy local hoặc chưa có quảng cáo phân phối
        }
      });
    } catch (e) {}
  }

  renderQuizView() {
    const container = document.getElementById('quiz-container');
    if (container) {
      quizEngine.render(container);
    }
  }

  // ==========================================================================
  // THÁNH KINH LƯỢC KHẢO (HALLEY'S BIBLE HANDBOOK - 114 CHƯƠNG) VIEW CONTROLLER
  // ==========================================================================

  async renderSurveyView(activeFilter = 'all', chapterId = null) {
    const container = document.getElementById('survey-page-container');
    if (!container) return;

    if (chapterId) {
      return this.renderSurveyChapter(chapterId);
    }

    this.activeSurveyChapterId = null;
    this.tklkActiveFilter = activeFilter;

    // Load index if not loaded
    if (!this.tklkIndex || this.tklkIndex.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 4rem 1rem;">
          <i class="fa-solid fa-spinner fa-spin" style="font-size: 2.2rem; color: var(--accent-gold);"></i>
          <p style="margin-top: 1rem; color: var(--text-muted); font-size: 0.95rem;">Đang tải dữ liệu Thánh Kinh Lược Khảo (114 chương)...</p>
        </div>
      `;
      try {
        const resp = await fetch('data/tklk/tklk-index.json');
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        this.tklkIndex = await resp.json();
      } catch (err) {
        console.error('Lỗi tải tklk-index.json:', err);
        container.innerHTML = `
          <div style="text-align: center; padding: 3rem 1rem; color: var(--accent-danger);">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 2.5rem;"></i>
            <p style="margin-top: 1rem; font-weight: 600;">Không thể tải dữ liệu Thánh Kinh Lược Khảo. Vui lòng thử lại sau.</p>
          </div>
        `;
        return;
      }
    }

    container.innerHTML = `
      <div class="tklk-simple-toc-wrapper animate-fade-in">
        <div class="tklk-simple-nav">
          <a href="#portal" class="tklk-nav-link" id="tklk-nav-portal">Trang Đầu</a>
          <span>|</span>
          <span class="tklk-nav-current">Mục Lục</span>
          <span>|</span>
          <a href="#bible" class="tklk-nav-link" id="tklk-nav-bible">Đọc Kinh Thánh</a>
          <span>|</span>
          <a href="javascript:void(0)" class="tklk-nav-link" id="tklk-nav-guide">Hướng Dẫn</a>
        </div>

        <h1 class="tklk-simple-title">Thánh Kinh Lược Khảo</h1>

        <div class="tklk-simple-search-wrap">
          <i class="fa-solid fa-magnifying-glass tklk-simple-search-icon"></i>
          <input type="text" class="tklk-simple-search-input" id="survey-search-input" placeholder="Tìm kiếm chương (ví dụ: Sáng-Thế Ký, Ma-thi-ơ, 48)..." autocomplete="off">
        </div>

        <ol class="tklk-simple-list" id="survey-simple-list"></ol>
      </div>
    `;

    const listEl = container.querySelector('#survey-simple-list');
    const searchInput = container.querySelector('#survey-search-input');

    const renderList = (kw = '') => {
      if (!listEl) return;
      const normalize = str => (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const rawKw = (kw || '').trim().toLowerCase();
      const normKw = normalize(rawKw);

      const items = (this.tklkIndex || []).filter(item => {
        if (!rawKw) return true;
        const tLower = (item.title || '').toLowerCase();
        const sLower = (item.summary || '').toLowerCase();
        const idStr = String(item.id);
        const bStr = (item.book_id || '').toLowerCase();
        if (tLower.includes(rawKw) || sLower.includes(rawKw) || idStr === rawKw || bStr.includes(rawKw)) {
          return true;
        }
        return normalize(item.title).includes(normKw) || normalize(item.summary).includes(normKw);
      });

      if (items.length === 0) {
        listEl.innerHTML = `<li style="list-style: none; color: var(--text-muted); padding: 1.5rem 0; text-align: center;">Không tìm thấy chương nào phù hợp với từ khóa "<strong>${kw}</strong>".</li>`;
        return;
      }

      listEl.innerHTML = items.map(item => `
        <li class="tklk-simple-item" value="${item.id}">
          <a href="javascript:void(0)" class="tklk-simple-link" data-chapter="${item.id}">${item.title}</a>
        </li>
      `).join('');

      listEl.querySelectorAll('.tklk-simple-link').forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const chId = parseInt(link.dataset.chapter, 10);
          if (chId) this.renderSurveyChapter(chId);
        });
      });
    };

    renderList('');

    searchInput?.addEventListener('input', (e) => {
      renderList(e.target.value);
    });

    container.querySelector('#tklk-nav-portal')?.addEventListener('click', (e) => {
      e.preventDefault();
      state.setActiveView('portal');
      this.updateUrlHash('portal');
    });

    container.querySelector('#tklk-nav-bible')?.addEventListener('click', (e) => {
      e.preventDefault();
      state.setActiveView('bible');
      this.updateUrlHash('bible');
    });

    container.querySelector('#tklk-nav-guide')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.showToast('Bấm chọn bất kỳ chương nào trong danh sách 114 chương để đọc và nghe đọc âm thanh!', 'info');
    });
  }

  async renderSurveyChapter(chapterId, autoPlay = false) {
    const id = parseInt(chapterId, 10);
    if (isNaN(id) || id < 1 || id > 114) return;

    this.activeSurveyChapterId = id;
    this.currentTklkChapterId = id;
    if (autoPlay) this.tklkAudioActive = true;
    this.updateUrlHash('survey', null, null, null, null, false);

    const container = document.getElementById('survey-page-container');
    if (!container) return;

    // Retrieve meta from index
    let meta = (this.tklkIndex || []).find(x => x.id === id);
    if (!meta) {
      meta = { id, title: `Chương ${id}`, category_name: 'Lược Khảo', word_count: 0 };
    }

    container.innerHTML = `
      <div style="text-align: center; padding: 4rem 1rem;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 2.2rem; color: var(--accent-gold);"></i>
        <p style="margin-top: 1rem; color: var(--text-muted);">Đang tải nội dung Chương ${id}: ${meta.title}...</p>
      </div>
    `;

    // Fetch chapter content (cached)
    this.tklkChapterCache = this.tklkChapterCache || {};
    let chapterData = this.tklkChapterCache[id];

    if (!chapterData) {
      try {
        const resp = await fetch(`data/tklk/chapters/${id}.json`);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        chapterData = await resp.json();
        this.tklkChapterCache[id] = chapterData;
      } catch (err) {
        console.error(`Lỗi tải chapter ${id}:`, err);
        container.innerHTML = `
          <div style="text-align: center; padding: 3rem 1rem; color: var(--accent-danger);">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 2.5rem;"></i>
            <p style="margin-top: 1rem;">Không thể tải nội dung chương này. Vui lòng thử lại.</p>
            <button type="button" class="btn-primary" id="btn-survey-retry" style="margin-top: 1rem;">
              <i class="fa-solid fa-rotate-right"></i> Thử Lại
            </button>
          </div>
        `;
        container.querySelector('#btn-survey-retry')?.addEventListener('click', () => {
          this.renderSurveyChapter(id);
        });
        return;
      }
    }

    if (!this.tklkFontSize) {
      try {
        const saved = parseInt(localStorage.getItem('tklk_font_size'), 10);
        if (saved && saved >= 13 && saved <= 26) this.tklkFontSize = saved;
        else this.tklkFontSize = 17;
      } catch(e) {
        this.tklkFontSize = 17;
      }
    }

    const savedVoice = this.tklkVoiceMode || localStorage.getItem('tklk_voice_mode') || 'alden';
    this.tklkVoiceMode = savedVoice;

    container.innerHTML = `
      <div class="tklk-simple-toc-wrapper animate-fade-in" style="max-width: 920px;">
        <!-- Simple Top Nav Bar -->
        <div class="tklk-simple-nav" style="justify-content: space-between; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.75rem; margin-bottom: 1.5rem;">
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-back">« Mục Lục</button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-prev" ${id <= 1 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''}>‹ Chương Trước</button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link tklk-chapter-jump-btn" id="btn-survey-chapter-jump" title="Bấm để nhảy nhanh đến chương bất kỳ (1 - 114)" style="font-weight: 700; color: var(--accent-gold); display: inline-flex; align-items: center; gap: 0.35rem; background: rgba(212,175,55,0.08); padding: 0.2rem 0.55rem; border-radius: 4px; border: 1px dashed rgba(212,175,55,0.4); cursor: pointer;">
              <i class="fa-solid fa-bookmark"></i> Chương ${id} / 114 <i class="fa-solid fa-caret-down" style="font-size: 0.75rem;"></i>
            </button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-next" ${id >= 114 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''}>Chương Sau ›</button>
          </div>
          <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-audio" style="font-weight: 700; color: var(--accent-gold);" title="Nghe đọc âm thanh toàn văn chương này">
              <i class="fa-solid fa-volume-high"></i> <span id="survey-audio-btn-text">Nghe Đọc</span>
            </button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-zoom-out" title="Giảm cỡ chữ">A-</button>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-zoom-in" title="Tăng cỡ chữ">A+</button>
            ${meta.book_id ? `
              <span>|</span>
              <button type="button" class="tklk-nav-btn-link" id="btn-survey-goto-bible" data-book="${meta.book_id}" title="Đọc sách này trong Kinh Thánh">Đọc Bản Văn</button>
            ` : ''}
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-copy" title="Sao chép nội dung">Sao Chép</button>
          </div>
        </div>

        <!-- Collapsible Audio Player Bar for Survey Chapter -->
        <div class="tklk-audio-player-bar animate-fade-in" id="survey-audio-player-bar" style="display: none; background: var(--bg-card); border: 1.5px solid var(--accent-gold); border-radius: 8px; padding: 0.85rem 1.25rem; margin-bottom: 1.5rem; box-shadow: 0 4px 18px rgba(0,0,0,0.15);">
          <audio id="survey-audio-media-element" preload="none" style="display: none;"></audio>
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem;">
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <button type="button" class="btn-primary" id="btn-survey-audio-play-pause" style="width: 38px; height: 38px; border-radius: 50%; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 1rem; cursor: pointer;">
                <i class="fa-solid fa-play"></i>
              </button>
              <button type="button" class="btn-secondary" id="btn-survey-audio-stop" style="width: 38px; height: 38px; border-radius: 50%; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 0.9rem; cursor: pointer;" title="Dừng đọc">
                <i class="fa-solid fa-stop"></i>
              </button>
              <div>
                <div style="font-weight: 700; color: var(--accent-gold); font-size: 0.92rem; display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
                  <i class="fa-solid fa-headphones"></i> Sách Nói: <span id="survey-audio-now-title">${chapterData.title || meta.title}</span>
                  <span id="survey-audio-voice-badge" style="background: rgba(212,175,55,0.15); color: var(--accent-gold); border: 1px solid var(--accent-gold); border-radius: 4px; padding: 0.1rem 0.45rem; font-size: 0.72rem; font-weight: 700;">
                    ${getVoiceProfile(savedVoice).badgeHtml}
                  </span>
                </div>
                <div style="font-size: 0.78rem; color: var(--text-muted);" id="survey-audio-status-text">
                  ${getVoiceProfile(savedVoice).desc} &bull; Bấm Phát để bắt đầu nghe
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 0.6rem; margin-left: auto; flex-wrap: wrap;">
              <span style="font-size: 0.82rem; color: var(--text-muted); font-weight: 600;">Giọng:</span>
              <select id="survey-audio-voice-mode" class="portal-select" style="padding: 0.3rem 0.55rem; font-size: 0.82rem; border-radius: 6px; background: var(--bg-card); color: var(--text-primary); border: 1px solid var(--border-subtle);">
                <option value="alden" ${savedVoice === 'alden' ? 'selected' : ''}>🎙️ Giọng ALDEN Studio (Trầm Sâu)</option>
                <option value="namminh" ${savedVoice === 'namminh' ? 'selected' : ''}>🔊 Giọng Nam Trầm (Nam Minh Neural)</option>
                <option value="hoaimy" ${savedVoice === 'hoaimy' ? 'selected' : ''}>🌸 Giọng Nữ Truyền Cảm (Hoài My Neural)</option>
                <option value="hoaimy_soft" ${savedVoice === 'hoaimy_soft' ? 'selected' : ''}>🕯️ Giọng Nữ Tĩnh Nguyện (Sâu Lắng)</option>
              </select>
              <span style="font-size: 0.82rem; color: var(--text-muted); font-weight: 600;">Tốc độ:</span>
              <select id="survey-audio-speed" class="portal-select" style="padding: 0.3rem 0.55rem; font-size: 0.82rem; border-radius: 6px;">
                <option value="0.8">0.8x</option>
                <option value="1.0" selected>1.0x (Chuẩn)</option>
                <option value="1.2">1.2x</option>
                <option value="1.5">1.5x</option>
              </select>
              <button type="button" class="btn-secondary" id="btn-survey-audio-close" style="padding: 0.3rem 0.6rem; font-size: 0.9rem;" title="Đóng thanh nghe">&times;</button>
            </div>
          </div>
        </div>

        <article class="tklk-reader-view">
          <div class="tklk-chapter-header" style="text-align: center; margin-bottom: 2rem;">
            <h1 class="tklk-simple-chapter-title">${chapterData.title || meta.title}</h1>
            <div style="font-size: 0.88rem; color: var(--text-muted); margin-top: 0.35rem;">
              Thánh Kinh Lược Khảo &bull; Chương ${id} / 114 &bull; ${(chapterData.word_count || meta.word_count || 0).toLocaleString()} từ &bull; ~${Math.ceil((chapterData.word_count || meta.word_count || 500) / 250)} phút đọc
            </div>
          </div>

          <div class="tklk-reader-content" id="survey-chapter-body" style="font-size: ${this.tklkFontSize}px; line-height: 1.85;">
            ${(chapterData.content_html || '').replace(/\u00d0/g, 'Đ').replace(/\u00f0/g, 'đ')}
          </div>

          <div class="tklk-reader-simple-bottom-bar">
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-footer-back">« Mục Lục</button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-footer-prev" ${id <= 1 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''}>‹ Trước</button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-footer-jump" style="color: var(--accent-gold); font-weight: 700;"><i class="fa-solid fa-bookmark"></i> Nhảy Chương</button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-footer-top">▲ Đầu Trang</button>
            <span>|</span>
            <button type="button" class="tklk-nav-btn-link" id="btn-survey-footer-next" ${id >= 114 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''}>Sau ›</button>
          </div>
        </article>
      </div>
    `;

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Wire Audio Narration
    const audioBar = container.querySelector('#survey-audio-player-bar');
    const audioToggleBtn = container.querySelector('#btn-survey-audio');
    const audioPlayPauseBtn = container.querySelector('#btn-survey-audio-play-pause');
    const audioStopBtn = container.querySelector('#btn-survey-audio-stop');
    const audioCloseBtn = container.querySelector('#btn-survey-audio-close');
    const audioSpeedSel = container.querySelector('#survey-audio-speed');

    audioToggleBtn?.addEventListener('click', () => {
      if (audioBar) {
        const isHidden = audioBar.style.display === 'none';
        audioBar.style.display = isHidden ? 'block' : 'none';
        if (isHidden) {
          this.toggleSurveyAudioNarration('#survey-chapter-body', 'survey-audio-status-text', 'btn-survey-audio-play-pause');
        } else {
          this.stopSurveyAudioNarration();
        }
      }
    });

    audioPlayPauseBtn?.addEventListener('click', () => {
      this.toggleSurveyAudioNarration('#survey-chapter-body', 'survey-audio-status-text', 'btn-survey-audio-play-pause');
    });

    audioStopBtn?.addEventListener('click', () => {
      this.tklkAudioActive = false;
      this.stopSurveyAudioNarration();
    });

    audioCloseBtn?.addEventListener('click', () => {
      this.tklkAudioActive = false;
      this.stopSurveyAudioNarration();
      if (audioBar) audioBar.style.display = 'none';
    });

    if (autoPlay || this.tklkAudioActive) {
      this.tklkAudioActive = true;
      if (audioBar) audioBar.style.display = 'block';
      setTimeout(() => {
        this.startSurveyAudioNarration('#survey-chapter-body', 'survey-audio-status-text', 'btn-survey-audio-play-pause', 0);
      }, 120);
    }

    audioSpeedSel?.addEventListener('change', (e) => {
      const spd = parseFloat(e.target.value) || 1.0;
      this.surveyAudioSpeed = spd;
      if (this.surveyAudioState) {
        this.surveyAudioState.speed = spd;
        if (this.surveyAudioState.isMediaElement && this.surveyAudioState.audioEl) {
          this.surveyAudioState.audioEl.playbackRate = spd;
        } else {
          soulfulTTSEngine.setLivePlaybackRate(spd);
        }
      }
    });

    const audioVoiceModeSel = container.querySelector('#survey-audio-voice-mode');
    audioVoiceModeSel?.addEventListener('change', (e) => {
      const chosenVoice = e.target.value;
      this.tklkVoiceMode = chosenVoice;
      try { localStorage.setItem('tklk_voice_mode', chosenVoice); } catch(err) {}
      this.syncSurveyVoiceUI(chosenVoice);
      const profile = getVoiceProfile(chosenVoice);
      this.showToast(`Đã chuyển sang ${profile.shortLabel}`, 'info');

      if (this.surveyAudioState && this.surveyAudioState.isPlaying) {
        const curIdx = this.surveyAudioState.currentIndex || 0;
        this.stopSurveyAudioNarration();
        this.tklkAudioActive = true;
        setTimeout(() => {
          this.startSurveyAudioNarration('#survey-chapter-body', 'survey-audio-status-text', 'btn-survey-audio-play-pause', curIdx, chosenVoice);
        }, 120);
      } else {
        const stEl = document.getElementById('survey-audio-status-text');
        if (stEl) {
          stEl.innerHTML = `<span style="color:var(--accent-gold); font-weight:700;">${profile.badgeHtml}</span> &bull; ${profile.desc} &bull; Bấm Phát để nghe`;
        }
      }
    });

    container.querySelector('#btn-survey-back')?.addEventListener('click', () => {
      this.stopSurveyAudioNarration();
      this.renderSurveyView(this.tklkActiveFilter || 'all');
    });
    container.querySelector('#btn-survey-footer-back')?.addEventListener('click', () => {
      this.stopSurveyAudioNarration();
      this.renderSurveyView(this.tklkActiveFilter || 'all');
    });

    const triggerSurveyPrev = () => {
      if (id > 1) {
        const isAudioActive = Boolean(this.tklkAudioActive || (this.surveyAudioState && this.surveyAudioState.isPlaying));
        this.stopSurveyAudioNarration();
        this.renderSurveyChapter(id - 1, isAudioActive);
      }
    };
    const triggerSurveyNext = () => {
      if (id < 114) {
        const isAudioActive = Boolean(this.tklkAudioActive || (this.surveyAudioState && this.surveyAudioState.isPlaying));
        this.stopSurveyAudioNarration();
        this.renderSurveyChapter(id + 1, isAudioActive);
      }
    };

    container.querySelector('#btn-survey-prev')?.addEventListener('click', triggerSurveyPrev);
    container.querySelector('#btn-survey-footer-prev')?.addEventListener('click', triggerSurveyPrev);
    container.querySelector('#btn-survey-next')?.addEventListener('click', triggerSurveyNext);
    container.querySelector('#btn-survey-footer-next')?.addEventListener('click', triggerSurveyNext);

    container.querySelector('#btn-survey-chapter-jump')?.addEventListener('click', () => {
      this.openTklkChapterJumpModal(id);
    });
    container.querySelector('#btn-survey-footer-jump')?.addEventListener('click', () => {
      this.openTklkChapterJumpModal(id);
    });

    // Cho phép nhấp vào bất kỳ đoạn nào để bắt đầu nghe đọc từ đoạn đó
    const chapterBodyEl = container.querySelector('#survey-chapter-body');
    if (chapterBodyEl) {
      const pElements = chapterBodyEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote');
      pElements.forEach(pEl => {
        if (pEl.querySelector('p, h1, h2, h3, h4, h5, li, blockquote')) return;
        pEl.style.cursor = 'pointer';
        pEl.setAttribute('title', 'Nhấp để nghe đọc từ đoạn này');
        pEl.addEventListener('click', (e) => {
          if (e.target.tagName === 'A') return;
          this.playSurveyAudioFromElement(pEl, '#survey-chapter-body', 'survey-audio-status-text', 'btn-survey-audio-play-pause');
        });
      });
    }

    container.querySelector('#btn-survey-footer-top')?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    container.querySelector('#btn-survey-zoom-out')?.addEventListener('click', () => {
      this.tklkFontSize = Math.max(13, (this.tklkFontSize || 17) - 1);
      const contentEl = document.getElementById('survey-chapter-body');
      if (contentEl) contentEl.style.fontSize = this.tklkFontSize + 'px';
      try { localStorage.setItem('tklk_font_size', String(this.tklkFontSize)); } catch(e) {}
    });

    container.querySelector('#btn-survey-zoom-in')?.addEventListener('click', () => {
      this.tklkFontSize = Math.min(26, (this.tklkFontSize || 17) + 1);
      const contentEl = document.getElementById('survey-chapter-body');
      if (contentEl) contentEl.style.fontSize = this.tklkFontSize + 'px';
      try { localStorage.setItem('tklk_font_size', String(this.tklkFontSize)); } catch(e) {}
    });

    container.querySelector('#btn-survey-goto-bible')?.addEventListener('click', () => {
      if (meta.book_id) {
        this.stopSurveyAudioNarration();
        state.setActiveView('bible');
        this.navigateToPassage(meta.book_id, 1, 1);
      }
    });

    container.querySelector('#btn-survey-copy')?.addEventListener('click', () => {
      const contentEl = document.getElementById('survey-chapter-body');
      const textToCopy = `${meta.title} - Thánh Kinh Lược Khảo\n\n` + (contentEl ? contentEl.innerText : '');
      if (navigator.clipboard) {
        navigator.clipboard.writeText(textToCopy);
        this.showToast('Đã sao chép nội dung chương vào bộ nhớ tạm!', 'success');
      } else {
        this.showToast('Không thể truy cập bộ nhớ tạm!', 'warning');
      }
    });
  }


  renderDonateView() {
    const container = document.getElementById('donate-container') || document.querySelector('#donate-view .donate-container');
    if (!container) return;

    const feedbacks = storage.getWebsiteFeedbacks();
    const adConfig = storage.getAdSenseConfig();
    const isAdmin = state.currentUserRole === 'admin';
    const qrUrl = 'https://img.vietqr.io/image/VCB-9368045059-compact2.png?accountName=Y%20SIMON%20KTUL&addInfo=Donate%20xay%20dung%20Web%20Kinh%20Thanh';

    container.innerHTML = `
      <div class="donate-page-wrapper">
        <!-- Hero Banner: Lời Tâm Tình Dâng Hiến Xây Dựng Website -->
        <section class="donate-hero-card">
          <div class="donate-hero-badge">
            <i class="fa-solid fa-hand-holding-heart"></i> MỤC VỤ LỜI CHÚA TRỰC TUYẾN • DONATE & ĐỒNG HÀNH
          </div>
          <h2 class="donate-hero-title">Donate Xây Dựng Website</h2>
          <p class="donate-hero-verse">
            “Mỗi người hãy theo lòng mình đã định mà dâng, không phải phàn nàn hay vì ép uổng; vì Đức Chúa Trời yêu kẻ dâng của cách vui lòng.”
            <span>— 2 Cô-rinh-tô 9:7 (BTT 1925)</span>
          </p>
        </section>

        <!-- Lưới 2 Cột: Cột Trái = Đôi Lời Tâm Tình & Công Dụng Web | Cột Phải = Thông Tin Tài Khoản VCB & Mã QR -->
        <div class="donate-main-grid">
          <!-- Cột 1: Đôi Lời Tâm Tình (Dựa vào công dụng thực tế của Website) -->
          <article class="donate-story-card">
            <div class="donate-card-header">
              <i class="fa-solid fa-feather-pointed"></i>
              <h3>Đôi Lời Tâm Tình Cùng Quý Con Dân Chúa & Độc Giả</h3>
            </div>
            <div class="donate-story-content">
              <p>
                Quý tôi con Chúa và độc giả thân mến trong tình yêu của Đấng Christ,
              </p>
              <p>
                Trang web <strong>Logos MultiVerse — Nền Tảng Đối Chiếu & Nghiên Cứu Kinh Thánh</strong> được hình thành từ tấm lòng khao khát đem Lời Hằng Sống của Đức Chúa Trời đến gần hơn với mọi tín hữu Việt Nam và các buôn làng sắc tộc hoàn toàn <strong>miễn phí</strong>, mọi lúc, mọi nơi trên cả điện thoại lẫn máy tính.
              </p>
              <p>
                Nhờ ơn Chúa ban, hiện nay trang web đang phục vụ cộng đồng với những công dụng thiết thực cho sự học và suy ngẫm Lời Chúa mỗi ngày:
              </p>
              <ul class="donate-utility-list">
                <li>
                  <i class="fa-solid fa-book-open-reader"></i>
                  <div>
                    <strong>Đối chiếu đa bản dịch Kinh Thánh (50/50 trực quan):</strong> So sánh tức thì giữa <em>Bản Truyền Thống 1925 (BTT)</em>, <em>Bản Dịch Mới (BDM)</em>, <em>Kinh Thánh Hiện Đại (KTHD)</em>, <em>Bản Công Giáo (CGKPV)</em> và các bản dịch quốc tế <em>KJV, ESV</em>.
                  </div>
                </li>
                <li>
                  <i class="fa-solid fa-mountain-sun"></i>
                  <div>
                    <strong>Gìn giữ & lan tỏa Kinh Thánh tiếng các dân tộc anh em:</strong> Tích hợp bản dịch Kinh Thánh tiếng <em>Ê-đê, Gia-rai, Ba-na, K'Ho, H'Mông, M'Nông...</em> giúp đồng bào sắc tộc đọc và tra cứu Lời Chúa ngay bằng tiếng mẹ đẻ của mình.
                  </div>
                </li>
                <li>
                  <i class="fa-solid fa-book-atlas"></i>
                  <div>
                    <strong>Kho Kinh Thánh Đối Chiếu (BibleHub TSK) song ngữ Việt – Anh:</strong> Hơn 31.102 câu Kinh Thánh kèm mạng lưới tham chiếu chéo giúp học viên dùng chính Kinh Thánh để giải thích Kinh Thánh một cách trung tín.
                  </div>
                </li>
                <li>
                  <i class="fa-solid fa-language"></i>
                  <div>
                    <strong>Khảo cứu nguyên ngữ & Giải nghĩa chuyên sâu:</strong> Tra cứu từ nguyên <em>Hê-bơ-rơ / Hy Lạp (Interlinear Strong's)</em>, giải nghĩa hình ảnh ẩn dụ, bối cảnh lịch sử và 8 thể loại văn chương Kinh Thánh.
                  </div>
                </li>
              </ul>
              <p>
                Để duy trì tên miền, hệ thống máy chủ lưu trữ dữ liệu tốc độ cao, cũng như tiếp tục số hóa, cập nhật thêm nhiều bản dịch và tài liệu giải kinh chuẩn mực phục vụ Hội Thánh chung, chúng tôi rất trân trọng và biết ơn mọi sự cầu thay, góp ý và dự phần <strong>Donate tự nguyện</strong> của quý vị.
              </p>
              <p class="donate-blessing-note">
                Mỗi lời cầu nguyện, mỗi ý kiến đóng góp và mỗi phần Donate dù nhỏ hay lớn đều là nguồn khích lệ quý báu để mục vụ tiếp tục vững bước. Nguyện xin Đức Chúa Trời ban phước dư dật trên đời sống, gia đình và chức vụ của quý vị!
              </p>
            </div>
          </article>

          <!-- Cột 2: Thông Tin Tài Khoản Dâng Hiến (VCB 9368045059 - Y Simon Ktul - LH 0368045059) -->
          <aside class="donate-bank-card">
            <div class="donate-card-header">
              <i class="fa-solid fa-building-columns"></i>
              <h3>Thông Tin Donate & Liên Hệ Trực Tiếp</h3>
            </div>

            <!-- Khung chi tiết Ngân hàng VCB (Gọn gàng, tinh tế, 1 thẻ phẳng) -->
            <div class="bank-details-box">
              <div class="bank-row">
                <span class="bank-label"><i class="fa-solid fa-landmark"></i> Ngân hàng:</span>
                <div class="bank-value-wrap">
                  <strong class="bank-name-badge">VCB — Vietcombank</strong>
                </div>
              </div>

              <div class="bank-row highlight-account-row">
                <span class="bank-label"><i class="fa-solid fa-credit-card"></i> Số tài khoản:</span>
                <div class="bank-value-inline">
                  <strong class="bank-account-number" id="donate-stk-text">9368045059</strong>
                  <button type="button" class="copy-pill-btn" data-copy="9368045059" title="Sao chép số tài khoản VCB">
                    <i class="fa-regular fa-copy"></i> Sao chép STK
                  </button>
                </div>
              </div>

              <div class="bank-row">
                <span class="bank-label"><i class="fa-solid fa-user-check"></i> Người nhận:</span>
                <div class="bank-value-inline">
                  <strong class="bank-recipient-name">Y Simon Ktul</strong>
                  <button type="button" class="copy-pill-btn" data-copy="Y Simon Ktul" title="Sao chép tên người nhận">
                    <i class="fa-regular fa-copy"></i> Sao chép
                  </button>
                </div>
              </div>

              <div class="bank-row">
                <span class="bank-label"><i class="fa-solid fa-phone-volume"></i> Liên hệ (LH):</span>
                <div class="bank-value-inline">
                  <strong class="bank-phone-number">0368045059</strong>
                  <div class="contact-quick-actions">
                    <a href="tel:0368045059" class="contact-action-pill call-pill" title="Gọi điện trực tiếp cho Y Simon Ktul">
                      <i class="fa-solid fa-phone"></i> Gọi ngay
                    </a>
                    <a href="https://zalo.me/0368045059" target="_blank" rel="noopener noreferrer" class="contact-action-pill zalo-pill" title="Nhắn Zalo cho Y Simon Ktul (0368045059)">
                      <i class="fa-solid fa-comment-dots"></i> Zalo
                    </a>
                    <button type="button" class="copy-pill-btn" data-copy="0368045059" title="Sao chép số điện thoại">
                      <i class="fa-regular fa-copy"></i>
                    </button>
                  </div>
                </div>
              </div>

              <div class="bank-row">
                <span class="bank-label"><i class="fa-solid fa-pen"></i> Nội dung gợi ý:</span>
                <div class="bank-value-inline">
                  <span class="bank-transfer-memo">Donate xay dung Web Kinh Thanh</span>
                  <button type="button" class="copy-pill-btn" data-copy="Donate xay dung Web Kinh Thanh">
                    <i class="fa-regular fa-copy"></i>
                  </button>
                </div>
              </div>
            </div>

            <!-- Mã QR VietQR tự động của Vietcombank 9368045059 - Y Simon Ktul -->
            <div class="donate-qr-box">
              <div class="qr-box-title">
                <i class="fa-solid fa-qrcode"></i> Quét Mã VietQR Chuyển Khoản Nhanh 24/7
              </div>
              <div class="qr-image-frame">
                <img src="${qrUrl}" alt="VietQR VCB 9368045059 - Y Simon Ktul" class="donate-vietqr-img" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div class="qr-offline-fallback" style="display: none;">
                  <i class="fa-solid fa-building-columns"></i>
                  <strong>VCB: 9368045059</strong>
                  <span>Người nhận: Y Simon Ktul</span>
                  <span>LH: 0368045059</span>
                </div>
              </div>
              <p class="qr-caption">
                Mở ứng dụng Ngân hàng bất kỳ và quét mã QR để tự động điền Số tài khoản <strong>9368045059 (VCB)</strong> — <strong>Y Simon Ktul</strong>.
              </p>
            </div>
          </aside>
        </div>

        <!-- Hộp Tiếp Nhận Góp Ý & Tâm Tình Độc Giả -->
        <section class="donate-feedback-section">
          <div class="donate-card-header">
            <i class="fa-solid fa-comments"></i>
            <h3>Tiếp Nhận Góp Ý & Đóng Góp Xây Dựng Website</h3>
          </div>
          <p class="feedback-intro-text">
            Mọi ý kiến đóng góp về bản dịch, tính năng đối chiếu, báo lỗi hiển thị hoặc đề xuất bổ sung Kinh Thánh tiếng dân tộc đều được anh <strong>Y Simon Ktul (LH: 0368045059)</strong> trân trọng lắng nghe và ghi nhận:
          </p>

          <form id="website-feedback-form" class="website-feedback-form">
            <div class="feedback-form-row">
              <div class="feedback-field">
                <label for="fb-author-input"><i class="fa-solid fa-user"></i> Họ tên / Quý danh của bạn</label>
                <input type="text" id="fb-author-input" placeholder="Ví dụ: Anh/Chị Nguyễn Văn A (hoặc để trống)" maxlength="80">
              </div>
              <div class="feedback-field">
                <label for="fb-contact-input"><i class="fa-solid fa-address-book"></i> Số điện thoại / Email liên hệ (Tuỳ chọn)</label>
                <input type="text" id="fb-contact-input" placeholder="Để chúng tôi phản hồi khi cần..." maxlength="80">
              </div>
              <div class="feedback-field">
                <label for="fb-category-select"><i class="fa-solid fa-tag"></i> Chủ đề góp ý</label>
                <select id="fb-category-select">
                  <option value="Góp ý tính năng & Giao diện">Góp ý tính năng & Giao diện</option>
                  <option value="Báo lỗi Bản dịch / Câu đối chiếu">Báo lỗi Bản dịch / Câu đối chiếu</option>
                  <option value="Đề xuất thêm Kinh Thánh tiếng dân tộc">Đề xuất thêm Kinh Thánh tiếng dân tộc</option>
                  <option value="Lời tâm tình & Cầu nguyện">Lời tâm tình & Cầu nguyện</option>
                </select>
              </div>
            </div>

            <div class="feedback-field">
              <label for="fb-message-input"><i class="fa-solid fa-pen-to-square"></i> Nội dung góp ý / Lời tâm tình *</label>
              <textarea id="fb-message-input" rows="4" required placeholder="Nhập ý kiến đóng góp, phát hiện lỗi câu Kinh Thánh hoặc lời tâm tình của bạn tại đây..."></textarea>
            </div>

            <div class="feedback-submit-bar">
              <button type="submit" class="btn-primary feedback-submit-btn">
                <i class="fa-solid fa-paper-plane"></i> Gửi Góp Ý Lên Hệ Thống
              </button>
              <a href="https://zalo.me/0368045059" target="_blank" rel="noopener noreferrer" class="feedback-zalo-direct-btn">
                <i class="fa-solid fa-comment-dots"></i> Nhắn Trực Tiếp Zalo (0368045059 - Y Simon Ktul)
              </a>
            </div>
          </form>

          <!-- Danh sách Góp ý & Lời tâm tình đã tiếp nhận -->
          <div class="feedback-list-wrap">
            <h4 class="feedback-list-title">
              <i class="fa-solid fa-heart" style="color: var(--accent-gold);"></i> Các Ý Kiến Đóng Góp & Lời Tâm Tình Gần Đây (${feedbacks.length})
            </h4>
            <div class="feedback-items-grid" id="feedback-items-grid">
              ${feedbacks.map(item => `
                <div class="feedback-item-card" data-fb-id="${item.id}">
                  <div class="feedback-item-top">
                    <div class="feedback-author-info">
                      <strong><i class="fa-solid fa-user-circle"></i> ${item.author}</strong>
                      <span class="feedback-cat-badge">${item.category}</span>
                    </div>
                    <div class="feedback-meta-right">
                      <span class="feedback-date">${item.created_at}</span>
                      ${isAdmin ? `<button type="button" class="feedback-del-btn" data-del-fb="${item.id}" title="Xoá góp ý này">&times;</button>` : ''}
                    </div>
                  </div>
                  <p class="feedback-item-msg">${item.message}</p>
                </div>
              `).join('')}
            </div>
          </div>
        </section>

        <!-- Khu vực Quảng Cáo Google AdSense & Cài Đặt Cho Phép Google Hiển Thị Quảng Cáo Duy Trì Web -->
        <section class="donate-adsense-section">
          <div class="donate-card-header">
            <i class="fa-solid fa-rectangle-ad"></i>
            <h3>Quảng Cáo Google AdSense — Đồng Hành Duy Trì Máy Chủ</h3>
          </div>
          <p class="adsense-explain-text">
            Nhằm giữ trọn <strong>sự tôn nghiêm của Kinh Thánh</strong>, Website tuyệt đối <strong>không sử dụng quảng cáo bật lên (popup/vignette), không chặn cú nhấp chuột và không đẩy thông báo nổi</strong>. Bên cạnh nguồn Donate tự nguyện, Website chỉ dành duy nhất một khung quảng cáo tĩnh gọn gàng ở cuối trang (<strong>Google AdSense</strong>) để duy trì máy chủ miễn phí cho cộng đồng.
          </p>
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; padding: 0.55rem 0.85rem; margin-bottom: 0.75rem; border-radius: 8px; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35); font-size: 0.82rem;">
            <span><i class="fa-solid fa-shield-heart" style="color: var(--status-success); margin-right: 0.35rem;"></i> <strong>Chế độ Tôn Nghiêm Đang Bật:</strong> 0 Popup &bull; 0 Quảng cáo che Kinh Thánh &bull; Chỉ khung tĩnh cuối trang</span>
            <span style="color: var(--status-success); font-weight: 700;">Sạch &amp; Văn Minh</span>
          </div>

          <!-- Khung hiển thị Google AdSense trực tiếp -->
          <div class="adsense-slot-card donate-adsense-box ${adConfig.enabled ? '' : 'hidden'}">
            <div class="adsense-slot-header">
              <span class="adsense-badge"><i class="fa-brands fa-google"></i> Google AdSense (${adConfig.publisherId})</span>
              <span class="adsense-status-pill"><i class="fa-solid fa-circle-check"></i> Đang cho phép hiển thị quảng cáo</span>
            </div>
            <div class="adsense-unit-wrap">
              <ins class="adsbygoogle"
                   style="display:block"
                   data-ad-client="${adConfig.publisherId}"
                   data-ad-slot="${adConfig.slotDonatePage || '3680450590'}"
                   data-ad-format="auto"
                   data-full-width-responsive="true"></ins>
            </div>
          </div>

          <!-- Bảng cấu hình nhanh mã Google AdSense cho Chủ Website (Y Simon Ktul) -->
          <details class="adsense-config-details">
            <summary>
              <i class="fa-solid fa-sliders"></i> Cấu Hình Mã Google AdSense Của Chủ Website (Y Simon Ktul)
            </summary>
            <div class="adsense-config-body">
              <div class="feedback-form-row">
                <div class="feedback-field">
                  <label for="adsense-pub-id-input">Google AdSense Publisher ID (Mã nhà xuất bản):</label>
                  <input type="text" id="adsense-pub-id-input" value="${adConfig.publisherId}" placeholder="ca-pub-XXXXXXXXXXXXXXXX">
                </div>
                <div class="feedback-field">
                  <label for="adsense-slot-input">Mã vùng quảng cáo (Ad Slot ID):</label>
                  <input type="text" id="adsense-slot-input" value="${adConfig.slotReaderBottom || '9368045059'}" placeholder="Ví dụ: 9368045059">
                </div>
                <div class="feedback-field" style="justify-content: flex-end;">
                  <label class="adsense-toggle-label">
                    <input type="checkbox" id="adsense-enabled-checkbox" ${adConfig.enabled ? 'checked' : ''}>
                    <span>Cho phép Google hiển thị quảng cáo trên Website</span>
                  </label>
                </div>
              </div>
              <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.75rem;">
                <span style="font-size: 0.8rem; color: var(--text-muted);">
                  <i class="fa-solid fa-circle-info" style="color: var(--accent-gold);"></i> Đã tích hợp sẵn thẻ <code>&lt;script async src="...adsbygoogle.js"&gt;</code> và tệp <code>/ads.txt</code> ở thư mục gốc.
                </span>
                <button type="button" id="save-adsense-config-btn" class="btn-primary">
                  <i class="fa-solid fa-floppy-disk"></i> Lưu Cấu Hình Quảng Cáo Google
                </button>
              </div>
            </div>
          </details>
        </section>
      </div>
    `;

    this.bindDonateViewEvents(container);
    this.triggerAdSensePush();
  }

  bindDonateViewEvents(container) {
    if (!container) return;

    // 1. Nút sao chép nhanh Số tài khoản VCB (9368045059), Tên người nhận (Y Simon Ktul), SĐT (0368045059)
    container.querySelectorAll('.copy-pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const textToCopy = btn.dataset.copy || '';
        if (!textToCopy) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy);
        }
        const originalHTML = btn.innerHTML;
        btn.innerHTML = `<i class="fa-solid fa-check"></i> Đã chép`;
        btn.classList.add('copied');
        setTimeout(() => {
          btn.innerHTML = originalHTML;
          btn.classList.remove('copied');
        }, 1800);
      });
    });

    // 2. Gửi Form Tiếp Nhận Góp Ý
    const form = container.querySelector('#website-feedback-form');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const author = container.querySelector('#fb-author-input')?.value || '';
      const contact = container.querySelector('#fb-contact-input')?.value || '';
      const category = container.querySelector('#fb-category-select')?.value || 'Góp ý xây dựng Website';
      const message = container.querySelector('#fb-message-input')?.value || '';

      if (!message.trim()) {
        alert('Vui lòng nhập nội dung góp ý hoặc lời tâm tình của bạn!');
        return;
      }

      storage.saveWebsiteFeedback({ author, contact, category, message });
      this.renderDonateView();
      alert('Cảm ơn bạn đã gửi góp ý xây dựng Website! Ý kiến của bạn đã được ghi nhận.');
    });

    // 3. Xoá góp ý (dành cho Quản trị viên)
    container.querySelectorAll('.feedback-del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.delFb;
        if (id) {
          storage.deleteWebsiteFeedback(id);
          this.renderDonateView();
        }
      });
    });

    // 4. Lưu cấu hình Google AdSense
    container.querySelector('#save-adsense-config-btn')?.addEventListener('click', () => {
      const pubInput = container.querySelector('#adsense-pub-id-input')?.value.trim() || 'ca-pub-9368045059000000';
      const slotInput = container.querySelector('#adsense-slot-input')?.value.trim() || '9368045059';
      const enabled = container.querySelector('#adsense-enabled-checkbox')?.checked ?? true;

      storage.saveAdSenseConfig({
        publisherId: pubInput,
        slotReaderBottom: slotInput,
        slotDonatePage: slotInput,
        enabled
      });
      this.initGoogleAdSense();
      this.renderDonateView();
      alert('Đã lưu cấu hình hiển thị quảng cáo Google AdSense thành công!');
    });
  }

  // 4.9 Cổng Thông Tin & Dưỡng Linh Thánh Kinh (kinhthanh.net / Tin Lành Classic Portal)
  initPortalView() {
    const readBookSel = document.getElementById('portal-read-book-select');
    const listenBookSel = document.getElementById('portal-listen-book-select');
    const searchFromBook = document.getElementById('portal-search-from-book');
    const searchToBook = document.getElementById('portal-search-to-book');

    const populateSelect = (selectEl, defaultId = 'GEN') => {
      if (!selectEl) return;
      if (selectEl.options && selectEl.options.length > 0) return; // Đã có sẵn 66 sách từ HTML tĩnh
      selectEl.innerHTML = bibleEngine.books.map(b => `
        <option value="${b.id}" ${b.id === defaultId ? 'selected' : ''}>${b.name_vi} (${b.id})</option>
      `).join('');
    };

    populateSelect(readBookSel, 'GEN');
    populateSelect(listenBookSel, 'GEN');
    populateSelect(searchFromBook, 'GEN');
    populateSelect(searchToBook, 'REV');

    // Chuyển màn hình đọc chính
    document.getElementById('portal-btn-switch-focus')?.addEventListener('click', () => {
      state.setActiveView('bible');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Chuyển sang KT Đối Chiếu
    document.getElementById('portal-btn-switch-tsk')?.addEventListener('click', () => {
      state.setActiveView('tsk');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Kích hoạt bộ màu Cổ Điển Tin Lành
    document.getElementById('portal-btn-switch-theme')?.addEventListener('click', () => {
      state.setTheme('classic-httlvn');
      this.showToast('Đã chuyển sang giao diện màu Cổ Điển Tin Lành (kinhthanh.net)!', 'success');
    });

    // ĐỌC: Nút Tìm Câu
    // ĐỌC: Đổi bản dịch trực tiếp
    document.getElementById('portal-read-version-select')?.addEventListener('change', (e) => {
      state.setPrimaryVersion(e.target.value);
    });

    document.getElementById('portal-read-submit-btn')?.addEventListener('click', () => {
      const bookId = readBookSel?.value || 'GEN';
      const coordStr = (document.getElementById('portal-read-coord-input')?.value || '1:1').trim();
      const versionId = document.getElementById('portal-read-version-select')?.value || 'BTT';

      let ch = 1;
      let v = 1;
      const cleanCoord = coordStr.replace(/[^\d:\-]/g, '');
      if (cleanCoord.includes(':')) {
        const parts = cleanCoord.split(':');
        ch = parseInt(parts[0], 10) || 1;
        const vPart = parts[1].split('-')[0];
        v = parseInt(vPart, 10) || 1;
      } else if (cleanCoord) {
        ch = parseInt(cleanCoord, 10) || 1;
      }

      state.setPrimaryVersion(versionId);
      this.navigateToPassage(bookId, ch, v, { stayInPortal: true });
      const bookObj = bibleEngine.getBookById(bookId);
      this.showToast(`Đang mở ${bookObj?.name_vi || bookId} đoạn ${ch}:${v} (${versionId})`, 'success');
    });

    // ĐỌC: Nút Mục Lục
    document.getElementById('portal-read-toc-btn')?.addEventListener('click', () => {
      this.populateBookPicker();
      document.getElementById('book-picker-modal')?.classList.remove('hidden');
    });

    // NGHE: Đồng bộ bản dịch audio mặc định theo bản đang đọc
    const listenVerSel = document.getElementById('portal-listen-version-select');
    if (listenVerSel) {
      const normVer = normalizeAudioVersionId(state.primaryVersion || 'BTT');
      if (Array.from(listenVerSel.options).some(opt => opt.value === normVer)) {
        listenVerSel.value = normVer;
      }
    }

    // NGHE: Nút Nghe
    document.getElementById('portal-listen-btn')?.addEventListener('click', () => {
      const bookId = listenBookSel?.value || 'GEN';
      const fromCh = parseInt(document.getElementById('portal-listen-from-ch')?.value || '1', 10);
      const versionId = listenVerSel?.value || state.primaryVersion || 'BTT';
      this.playChapterAudio(bookId, fromCh, 1, versionId);
    });

    // NGHE: Nút +Playlist
    document.getElementById('portal-listen-playlist-btn')?.addEventListener('click', () => {
      const bookId = listenBookSel?.value || 'GEN';
      const fromCh = parseInt(document.getElementById('portal-listen-from-ch')?.value || '1', 10);
      const toCh = parseInt(document.getElementById('portal-listen-to-ch')?.value || '50', 10);
      const versionId = listenVerSel?.value || state.primaryVersion || 'BTT';
      this.addToPlaylist(bookId, fromCh, toCh, versionId);
    });

    // TÌM: Nút Tìm Chữ & phím Enter
    const runPortalSearch = () => {
      const query = (document.getElementById('portal-search-query-input')?.value || '').trim();
      const fromBook = document.getElementById('portal-search-from-book')?.value || 'GEN';
      const toBook = document.getElementById('portal-search-to-book')?.value || 'REV';
      const version = document.getElementById('portal-search-version-select')?.value || 'BTT';

      if (query) {
        this.openHTTLVNSearchModal(query, { fromBook, toBook, version });
      } else {
        this.showToast('Vui lòng nhập từ khóa cần tìm kiếm.', 'warning');
      }
    };
    document.getElementById('portal-search-submit-btn')?.addEventListener('click', runPortalSearch);
    document.getElementById('portal-search-query-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runPortalSearch();
      }
    });

    // TÀI LIỆU THAM KHẢO select
    document.getElementById('portal-ref-docs-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === 'dict') {
        this.openPortalUtilityModal('dict');
      } else if (val === 'maps') {
        state.setActiveView('media');
      } else if (val === 'strong') {
        this.openPortalUtilityModal('strong');
      } else {
        this.navigateToPassage(val, 1, 1, { stayInPortal: true });
      }
    });

    // Gắn sự kiện click cho toàn bộ địa chỉ Kinh Thánh trong Cổng Tĩnh Nguyện
    document.querySelectorAll('#portal-view [data-book]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const bookId = el.dataset.book;
        const ch = parseInt(el.dataset.ch, 10) || 1;
        const v = parseInt(el.dataset.v, 10) || 1;
        this.navigateToPassage(bookId, ch, v, { stayInPortal: true });
      });
    });

    // Gắn sự kiện cho các nút âm thanh NGHE trong phần lịch đọc
    document.querySelectorAll('#portal-view .devotion-audio-chip').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bookId = btn.dataset.book;
        const ch = parseInt(btn.dataset.ch, 10) || 1;
        this.playChapterAudio(bookId, ch, 1);
      });
    });

    // Tiện ích Tiểu Mục (Câu Gốc Yêu Thích, Đố Kinh Thánh, Đối Đáp, Lược Khảo, Truyện Tích)
    document.getElementById('portal-item-fav-verses')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPortalUtilityModal('fav_verses');
    });

    document.getElementById('portal-item-quiz')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.switchView('quiz');
    });

    document.getElementById('portal-item-responsive')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPortalUtilityModal('responsive');
    });

    document.getElementById('portal-item-schedule')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPortalUtilityModal('schedule');
    });

    document.getElementById('portal-item-survey')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPortalUtilityModal('survey');
    });

    document.getElementById('portal-item-stories')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPortalUtilityModal('stories');
    });

    // Menu phụ
    document.getElementById('portal-nav-search')?.addEventListener('click', () => {
      this.openHTTLVNSearchModal();
    });

    document.getElementById('portal-nav-playlist')?.addEventListener('click', () => {
      this.openPlaylistModal();
    });

    document.getElementById('portal-nav-newest')?.addEventListener('click', () => {
      state.setActiveView('blog');
    });

    document.getElementById('portal-nav-recent')?.addEventListener('click', () => {
      this.openAdminAnalyticsModal();
    });

    document.getElementById('portal-nav-popular')?.addEventListener('click', () => {
      this.openAdminAnalyticsModal();
    });

    document.getElementById('portal-nav-thanksgiving')?.addEventListener('click', () => {
      this.openPortalUtilityModal('fav_verses', 'faith');
    });

    // Site Subnav Actions
    document.getElementById('site-subnav-search')?.addEventListener('click', () => {
      this.openHTTLVNSearchModal();
    });

    document.getElementById('site-subnav-audio-btn')?.addEventListener('click', () => {
      this.playChapterAudio(state.currentBook || 'GEN', state.currentChapter || 1, state.currentVerse || 1, state.primaryVersion || 'BTT');
    });

    // Chuyển tab giữa Tĩnh Nguyện & Dưỡng Linh và Bản Văn Kinh Thánh
    document.getElementById('portal-tab-devotion-btn')?.addEventListener('click', () => {
      this.switchPortalTab('devotion');
    });

    document.getElementById('portal-tab-reader-btn')?.addEventListener('click', () => {
      this.switchPortalTab('reader');
      const portalReader = document.getElementById('portal-reader-chapter-container');
      if (portalReader && !portalReader.innerHTML.trim()) {
        this.renderChapter(state.currentBook, state.currentChapter);
      }
    });

    document.getElementById('portal-back-to-devotion-btn')?.addEventListener('click', () => {
      this.switchPortalTab('devotion');
    });

    // Khởi tạo thanh Audio và Playlist
    this.initAudioPlayerControls();
  }

  // ==========================================================================
  // AUDIO CONTROLLER & PLAYLIST (Web Speech API + Docked Audio Bar)
  // ==========================================================================

  initAudioPlayerControls() {
    const bar = document.getElementById('portal-audio-player-bar');
    if (!bar) return;

    const audioEl = document.getElementById('portal-audio-media-element');
    if (audioEl) {
      audioEl.addEventListener('timeupdate', () => {
        if (audioEl.duration && !this.audioState.isSeeking) {
          const pct = (audioEl.currentTime / audioEl.duration) * 100;
          const slider = document.getElementById('audio-seek-slider');
          if (slider) slider.value = pct;
          const curTimeEl = document.getElementById('audio-current-time');
          if (curTimeEl) curTimeEl.textContent = this.formatAudioTime(audioEl.currentTime);

          // Cập nhật bản đồ thời gian nếu chưa sẵn sàng (ưu tiên timings thực từ KinhThanh.com)
          if ((!this.audioState.timingMap || this.audioState.timingMap.length === 0) && this.audioState.verses?.length > 0) {
            const realMap = buildRealVerseTimingMap(this.audioState.rawTimings, this.audioState.verses, audioEl.duration);
            this.audioState.timingMap = realMap.length > 0
              ? realMap
              : this.buildVerseTimingMap(this.audioState.verses, audioEl.duration);
          }

          // Tự động đánh dấu sáng lên câu đang đọc (Audio Verse Highlight Sync)
          if (this.audioState.timingMap && this.audioState.timingMap.length > 0) {
            const activeV = this.findVerseAtTime(this.audioState.timingMap, audioEl.currentTime);
            if (activeV && activeV !== this.audioState.currentVerseNum) {
              this.audioState.currentVerseNum = activeV;
              this.highlightReadingVerse(activeV);

              const subEl = document.getElementById('audio-player-subtitle');
              if (subEl) {
                const totalV = this.audioState.verses.length;
                const badgeText = this.audioState.audioSource === 'kinhthanh.com' ? 'KinhThanh.com' : 'Studio HD';
                const verLabel = this.audioState.currentVersionLabel || this.audioState.currentVersion || 'BTT';
                subEl.innerHTML = `<span class="audio-badge-studio"><i class="fa-solid fa-microphone"></i> ${badgeText}</span> Đang đọc câu <strong>${activeV}</strong> / ${totalV} (${verLabel})`;
              }
            }
          }
        }
      });

      audioEl.addEventListener('loadedmetadata', () => {
        const durEl = document.getElementById('audio-duration-time');
        if (durEl && audioEl.duration) {
          durEl.textContent = this.formatAudioTime(audioEl.duration);
        }
      });

      audioEl.addEventListener('ended', () => {
        // Tự động nhảy sang đoạn tiếp theo khi phát xong chương hiện tại
        this.showToast(`Đã nghe xong đoạn ${this.audioState.currentChapter || ''}. Đang chuyển đoạn tiếp...`, 'info');
        this.nextChapterAudio();
      });

      audioEl.addEventListener('error', (e) => {
        const activeSrc = audioEl.getAttribute('src') || '';
        if (!activeSrc || !this.audioState.isPlaying) return;
        console.warn('Audio stream error, checking fallback:', e);
        const curVer = this.audioState.currentVersion || 'BTT';
        const curBook = this.audioState.currentBook || state.currentBook || 'GEN';
        const curCh = this.audioState.currentChapter || state.currentChapter || 1;
        if (curVer === 'BTT' && this.audioState.audioSource !== 'wordproaudio') {
          const legacyUrl = getChapterAudioUrl(curBook, curCh);
          if (legacyUrl) {
            this.audioState.audioSource = 'wordproaudio';
            this.audioState.rawTimings = null;
            this.audioState.timingMap = [];
            audioEl.src = legacyUrl;
            audioEl.playbackRate = this.audioState.speed || 1.0;
            audioEl.load();
            audioEl.play().catch(() => this.updatePlayPauseBtnIcon(false));
            this.showToast('Luồng KinhThanh.com tạm gián đoạn, đã chuyển sang bản dự phòng BTT Studio HD.', 'warning');
            return;
          }
        }
        const meta = getAudioVersionMeta(curVer);
        const canTts = curVer && ['BTT', 'KTHD', 'BTHD', 'BDM', 'CGKPV', 'BD2011', 'BPT', 'BDY', 'NKJV', 'NIV', 'CSB', 'KJV', 'ESV'].includes(curVer);
        if (canTts) {
          this.audioState.ttsLang = ['NKJV', 'NIV', 'CSB', 'KJV', 'ESV'].includes(curVer) ? 'en-US' : 'vi-VN';
          audioEl.removeAttribute('src');
          audioEl.load();
          this.audioState.currentVerseIndex = Math.max(0, (this.audioState.currentVerseNum || 1) - 1);
          this.showToast(`Không tải được MP3 ${meta?.shortLabel || curVer}, chuyển sang đọc tự động.`, 'warning');
          this.speakCurrentVerse();
        } else {
          this.audioState.isPlaying = false;
          this.updatePlayPauseBtnIcon(false);
          const subEl = document.getElementById('audio-player-subtitle');
          if (subEl) subEl.textContent = `Không thể phát luồng audio cho bản ${meta?.label || curVer}.`;
          this.showToast(`Không thể tải âm thanh bản ${meta?.shortLabel || curVer}. Vui lòng thử lại sau.`, 'warning');
        }
      });
    }

    const slider = document.getElementById('audio-seek-slider');
    if (slider && audioEl) {
      slider.addEventListener('input', () => {
        this.audioState.isSeeking = true;
        if (audioEl.duration) {
          const curTime = (slider.value / 100) * audioEl.duration;
          const curTimeEl = document.getElementById('audio-current-time');
          if (curTimeEl) curTimeEl.textContent = this.formatAudioTime(curTime);
        }
      });
      slider.addEventListener('change', () => {
        if (audioEl.duration) {
          audioEl.currentTime = (slider.value / 100) * audioEl.duration;
        }
        this.audioState.isSeeking = false;
      });
    }

    document.getElementById('audio-btn-play-pause')?.addEventListener('click', () => {
      this.togglePlayPauseAudio();
    });

    document.getElementById('audio-btn-stop')?.addEventListener('click', () => {
      this.stopChapterAudio();
    });

    document.getElementById('audio-btn-next-verse')?.addEventListener('click', () => {
      this.nextVerseAudio();
    });

    document.getElementById('audio-btn-prev-verse')?.addEventListener('click', () => {
      this.prevVerseAudio();
    });

    document.getElementById('audio-speed-select')?.addEventListener('change', (e) => {
      this.changeAudioSpeed(parseFloat(e.target.value) || 1.0);
    });

    document.getElementById('audio-version-select')?.addEventListener('change', (e) => {
      const nextVer = e.target.value || 'BTT';
      const targetBook = this.audioState.currentBook || state.currentBook || 'GEN';
      const targetCh = this.audioState.currentChapter || state.currentChapter || 1;
      const targetV = this.audioState.currentVerseNum || 1;
      this.playChapterAudio(targetBook, targetCh, targetV, nextVer);
    });

    const closeBtn = document.getElementById('audio-btn-close');
    if (closeBtn) {
      const handleClose = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        this.hideAudioPlayer();
      };
      closeBtn.addEventListener('click', handleClose);
      closeBtn.addEventListener('touchend', handleClose);
    }

    document.getElementById('mobile-header-search-btn')?.addEventListener('click', () => {
      this.openHTTLVNSearchModal();
    });

    document.getElementById('btn-clear-playlist')?.addEventListener('click', () => {
      this.clearPlaylist();
    });
  }

  // Xây dựng bản đồ thời gian từng câu (Verse Timing Map) cho MP3 Audio Studio HD
  buildVerseTimingMap(verses, duration) {
    if (!verses || verses.length === 0 || !duration || duration <= 0) return [];

    // Thời gian đọc tiêu đề sách/chương ở đầu file MP3 (~3.2s) và khoảng lặng cuối file (~2.0s)
    const introDuration = Math.min(3.2, duration * 0.08);
    const outroDuration = Math.min(2.0, duration * 0.04);
    const speechDuration = Math.max(1, duration - introDuration - outroDuration);

    const weights = verses.map(v => {
      const text = v.text || v.text_primary || (v.translations && v.translations.BTT) || '';
      const cleanText = text.replace(/\[\d+\]|<[^>]+>/g, '').trim();
      const words = cleanText ? cleanText.split(/\s+/).length : 5;
      const periods = (cleanText.match(/[.!?]/g) || []).length;
      const commas = (cleanText.match(/[,;:]/g) || []).length;
      return (words * 1.0) + (commas * 0.45) + (periods * 0.9) + 1.2;
    });

    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const scale = speechDuration / totalWeight;

    let curr = introDuration;
    return verses.map((v, i) => {
      const dur = weights[i] * scale;
      const startTime = curr;
      const endTime = curr + dur;
      curr = endTime;
      return {
        verseNum: parseInt(v.verse_num, 10),
        startTime: Math.round(startTime * 100) / 100,
        endTime: Math.round(endTime * 100) / 100,
        duration: Math.round(dur * 100) / 100
      };
    });
  }

  // Tìm câu Kinh Thánh tương ứng với mốc thời gian phát audio (currentTime)
  findVerseAtTime(timingMap, currentTime) {
    if (!timingMap || timingMap.length === 0) return null;
    if (currentTime < timingMap[0].startTime) return timingMap[0].verseNum;
    for (let i = 0; i < timingMap.length; i++) {
      if (currentTime >= timingMap[i].startTime && currentTime < timingMap[i].endTime) {
        return timingMap[i].verseNum;
      }
    }
    return timingMap[timingMap.length - 1].verseNum;
  }

  // Nhảy trực tiếp âm thanh đến câu Kinh Thánh được chỉ định
  jumpAudioToVerse(verseNum) {
    const vNum = parseInt(verseNum, 10);
    if (!vNum) return;

    const audioEl = document.getElementById('portal-audio-media-element');
    if (audioEl && audioEl.src && this.audioState.timingMap?.length > 0) {
      const match = this.audioState.timingMap.find(item => item.verseNum === vNum);
      if (match) {
        audioEl.currentTime = match.startTime;
        this.highlightReadingVerse(vNum);
        return;
      }
    }

    if (this.audioState.verses?.length > 0) {
      const idx = this.audioState.verses.findIndex(v => parseInt(v.verse_num, 10) === vNum);
      if (idx !== -1) {
        this.audioState.currentVerseIndex = idx;
        if (!audioEl?.src) {
          this.speakCurrentVerse();
        } else {
          this.highlightReadingVerse(vNum);
        }
      }
    }
  }

  async playChapterAudio(bookId, chapterNum, startVerse = 1, versionId = null) {
    this.stopChapterAudio();
    const reqId = (this.audioState.requestSeq || 0) + 1;
    this.audioState.requestSeq = reqId;

    const bookObj = bibleEngine.getBookById(bookId);
    const bookNameVi = bookObj?.name_vi || bookId;
    const ch = parseInt(chapterNum, 10) || 1;
    const sVerse = parseInt(startVerse, 10) || 1;
    const targetVer = normalizeAudioVersionId(versionId || state.primaryVersion || 'BTT');
    const transMeta = ALL_TRANSLATIONS.find(t => t.id === targetVer);
    const ktMeta = getAudioVersionMeta(targetVer);
    const verLabel = ktMeta?.label || transMeta?.name || targetVer;
    const verShort = ktMeta?.shortLabel || targetVer;

    // Đồng bộ bộ chọn bản dịch nghe audio ở Portal & thanh Audio Bar
    const audioVerSel = document.getElementById('audio-version-select');
    if (audioVerSel && Array.from(audioVerSel.options).some(opt => opt.value === targetVer)) {
      audioVerSel.value = targetVer;
    }
    const listenVerSel = document.getElementById('portal-listen-version-select');
    if (listenVerSel && Array.from(listenVerSel.options).some(opt => opt.value === targetVer)) {
      listenVerSel.value = targetVer;
    }

    // Chuyển tới phân đoạn trên reader
    this.navigateToPassage(bookId, ch, sVerse, { stayInPortal: true });

    // Hiển thị thanh audio bar
    const bar = document.getElementById('portal-audio-player-bar');
    if (bar) {
      bar.classList.remove('hidden');
      bar.style.removeProperty('display');
    }

    const titleEl = document.getElementById('audio-player-title');
    if (titleEl) titleEl.textContent = `${bookNameVi} đoạn ${ch} (${verShort})`;

    const subEl = document.getElementById('audio-player-subtitle');
    if (subEl) {
      subEl.innerHTML = `<span class="audio-badge-studio"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải</span> Đang nạp bản đọc ${verLabel}...`;
    }

    this.audioState.isPlaying = true;
    this.audioState.isPaused = false;
    this.audioState.currentBook = bookId;
    this.audioState.currentChapter = ch;
    this.audioState.currentVersion = targetVer;
    this.audioState.currentVersionLabel = verLabel;
    this.audioState.rawTimings = null;
    this.audioState.currentVerseNum = sVerse;
    this.audioState.timingMap = [];

    // Nạp dữ liệu các câu trong chương (và bản dịch đích nếu cần TTS/timing)
    const passage = await bibleEngine.loadPassage(bookId, ch);
    if (this.audioState.requestSeq !== reqId) return;
    if (targetVer !== 'BTT' && passage?.verses?.length) {
      const needsTrans = passage.verses.some(v => !v.translations || !v.translations[targetVer]);
      if (needsTrans && !ktMeta) {
        await bibleEngine.ensurePassageTranslations(bookId, ch, [targetVer]);
        if (this.audioState.requestSeq !== reqId) return;
      }
    }
    this.audioState.verses = passage?.verses || [];

    const audioEl = document.getElementById('portal-audio-media-element');
    const resolved = await resolveChapterAudio(targetVer, bookId, ch, { label: verLabel });
    if (this.audioState.requestSeq !== reqId) return;

    if (audioEl && resolved.mode === 'mp3' && resolved.url) {
      this.audioState.audioSource = resolved.source || 'kinhthanh.com';
      this.audioState.rawTimings = resolved.timings || null;

      if (subEl) {
        const badgeText = this.audioState.audioSource === 'kinhthanh.com' ? 'KinhThanh.com' : 'Studio HD';
        const syncTag = this.audioState.rawTimings ? ' · Đồng bộ câu' : '';
        subEl.innerHTML = `<span class="audio-badge-studio"><i class="fa-solid fa-microphone"></i> ${badgeText}</span> ${verLabel}${syncTag}`;
      }

      if (audioEl.src !== resolved.url) {
        audioEl.src = resolved.url;
        audioEl.playbackRate = this.audioState.speed || 1.0;
        audioEl.load();
      }

      const setupTimingMap = () => {
        if (this.audioState.requestSeq !== reqId) return;
        const realMap = buildRealVerseTimingMap(this.audioState.rawTimings, this.audioState.verses, audioEl.duration);
        if (realMap.length > 0) {
          this.audioState.timingMap = realMap;
        } else if (audioEl.duration && this.audioState.verses.length > 0) {
          this.audioState.timingMap = this.buildVerseTimingMap(this.audioState.verses, audioEl.duration);
        }
        if (sVerse > 1 && this.audioState.timingMap.length > 0) {
          const match = this.audioState.timingMap.find(m => m.verseNum === sVerse);
          if (match) audioEl.currentTime = match.startTime;
        }
      };

      if (audioEl.duration && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        setupTimingMap();
      } else {
        audioEl.addEventListener('loadedmetadata', setupTimingMap, { once: true });
      }

      // Đánh dấu sáng lên câu bắt đầu
      this.highlightReadingVerse(sVerse);

      this.updatePlayPauseBtnIcon(true);
      this.showToast(`Đang phát ${verShort}: ${bookNameVi} đoạn ${ch}`, 'info');
      audioEl.play().catch(err => {
        console.warn('Audio auto-play prevented:', err);
        this.updatePlayPauseBtnIcon(false);
        this.showToast(`Nhấp nút Phát (▶) để nghe ${bookNameVi} đoạn ${ch} (${verShort})`, 'info');
      });
    } else if (resolved.mode === 'tts') {
      if (audioEl) {
        audioEl.removeAttribute('src');
        audioEl.load();
      }
      this.audioState.audioSource = 'webspeech';
      this.audioState.ttsLang = resolved.lang || 'vi-VN';
      this.audioState.currentVerseIndex = Math.max(0, sVerse - 1);
      if (this.audioState.verses.length && targetVer !== 'BTT') {
        bibleEngine.ensurePassageTranslations(bookId, ch, [targetVer]).catch(() => {});
      }
      this.updatePlayPauseBtnIcon(true);
      this.speakCurrentVerse();
    } else {
      if (audioEl) {
        audioEl.removeAttribute('src');
        audioEl.load();
      }
      this.audioState.isPlaying = false;
      this.audioState.isPaused = false;
      this.audioState.audioSource = 'none';
      this.updatePlayPauseBtnIcon(false);
      let msg = `Bản ${verLabel} chưa có bản đọc audio cho phân đoạn này.`;
      if (resolved.reason === 'nt_only') {
        msg = `Bản ${verLabel} trên KinhThanh.com hiện chỉ có bản đọc Tân Ước (Ma-thi-ơ → Khải-huyền). Bạn có thể đổi bản đọc khác ở thanh phát.`;
      } else if (resolved.reason === 'api_unreachable') {
        msg = `Không kết nối được máy chủ tra cứu audio cho bản ${verLabel}. Vui lòng kiểm tra kết nối mạng.`;
      }
      if (subEl) subEl.textContent = msg;
      this.showToast(msg, 'warning', 4500);
    }
  }

    vnNumberToWords(n) {
    if (typeof n !== 'number') {
      n = parseInt(n, 10);
      if (isNaN(n)) return '';
    }
    if (n === 0) return 'không';
    if (n < 0) return 'âm ' + this.vnNumberToWords(-n);

    const digits = ['', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

    const readThreeDigits = (num, hasHigher = false) => {
      const h = Math.floor(num / 100);
      const rem = num % 100;
      const t = Math.floor(rem / 10);
      const u = rem % 10;
      const parts = [];

      if (h > 0) {
        parts.push(digits[h] + ' trăm');
        if (t === 0 && u > 0) parts.push('lẻ');
      } else if (hasHigher && rem > 0) {
        parts.push('không trăm');
        if (t === 0 && u > 0) parts.push('lẻ');
      }

      if (t > 0) {
        if (t === 1) parts.push('mười');
        else parts.push(digits[t] + ' mươi');
      }

      if (u > 0) {
        if (t > 0 && u === 1 && t !== 1) parts.push('mốt');
        else if (t > 0 && u === 5) parts.push('lăm');
        else parts.push(digits[u]);
      }

      return parts.join(' ');
    };

    const thousands = ['', 'nghìn', 'triệu', 'tỷ'];
    const groups = [];
    let temp = n;
    while (temp > 0) {
      groups.push(temp % 1000);
      temp = Math.floor(temp / 1000);
    }

    const parts = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (g > 0) {
        const hasHigher = (i < groups.length - 1);
        const txt = readThreeDigits(g, hasHigher);
        const unit = thousands[i];
        if (unit) parts.push(txt + ' ' + unit);
        else parts.push(txt);
      }
    }

    return parts.join(' ').trim();
  }

  normalizeBibleAudioText(text) {
    if (!text || typeof text !== 'string') return '';

    // 0. Comprehensive Unicode & Archaic Font Immunity (Ð/ð Eth, combining strokes, African D)
    let res = text
      .replace(/\u00d0/g, '\u0110')
      .replace(/\u00f0/g, '\u0111')
      .replace(/D[\u0335\u0336]/g, '\u0110')
      .replace(/d[\u0335\u0336]/g, '\u0111')
      .replace(/[\u0189\u018a]/g, '\u0110')
      .replace(/[\u0256\u0257]/g, '\u0111')
      .replace(/\[\d+\]|<[^>]+>/g, ' ');

    // Normalize OCR broken hyphen words: Đa - vít -> Đa-vít, Nê - hê-mi -> Nê-hê-mi
    res = res.replace(/(\w+)\s*-\s+(\w+)/g, '$1-$2');
    res = res.replace(/(^|\s)-\s*(\w+)/g, '$1$2');

    // Standalone Đ. / đ. abbreviations -> đoạn / điểm
    res = res.replace(/(^|\s|[(\[{<,;])(?:Đ\.|đ\.)\s*(\d+)/gi, '$1đoạn $2');
    res = res.replace(/(^|\s)đ\.\s*(?=[A-ZÀ-Ỹa-zà-ỹ])/g, '$1điểm ');
    res = res.replace(/(^|\s)(mục|phần|điểm|câu)\s+[Đđ](?=$|\s|[.,;:!?-])/gi, '$1$2 đê');
    res = res.replace(/(^|\s)\([Đđ]\)(?=$|\s|[.,;:!?-])/g, '$1(đê)');

    // 0. Foreign words, authors, book titles & technical terms pronunciation
    const foreignDict = [
      [/\bHalley(?:'s)?\s+Bible\s+Handbook\b/gi, 'Thánh Kinh Lược Khảo Ha-li'],
      [/\bBible\s+Handbook\b/gi, 'Cẩm Nang Thánh Kinh'],
      [/\bDr\.?\s+Henry\s+H\.?\s+Halley\b/gi, 'Tiến sĩ Hen-ri H. Ha-li'],
      [/\bDr\.?\s+Henry\b/gi, 'Tiến sĩ Hen-ri'],
      [/(^|\s)Dr\.(?=\s+[A-ZÀ-Ỹ])/g, '$1Tiến sĩ'],
      [/\bHenry\s+H\.?\s+Halley\b/gi, 'Hen-ri H. Ha-li'],
      [/\bHenry\s+Halley\b/gi, 'Hen-ri Ha-li'],
      [/\bHenry\b/gi, 'Hen-ri'],
      [/\bHalley\b/gi, 'Ha-li'],
      [/(?:Chúa\s+)?\bJesus\s+Christ\b/gi, 'Chúa Giê-xu Cơ-rít'],
      [/(?:Chúa\s+)?\bJesus\b/gi, 'Chúa Giê-xu'],
      [/\bChrist\b/gi, 'Cơ-rít'],
      [/\bB\.C\.|\bBC\b/g, 'Trước Công Nguyên'],
      [/\bA\.D\.|\bAD\b/g, 'Sau Công Nguyên'],
      [/\bYouTube\b/gi, 'Diu-túp'],
      [/\bPodcast\b/gi, 'Pót-cát'],
      [/\bInternet\b/gi, 'In-tơ-nét'],
      [/\bWebsite\b/gi, 'Oép-sai'],
      [/\bOnline\b/gi, 'On-lai'],
      [/\bAudio\b/gi, 'Ao-đi-ô'],
      [/\bVideo\b/gi, 'Vi-đê-ô'],
      [/\bBaccarat\b/gi, 'Ba-ca-ra']
    ];
    for (const [pattern, repl] of foreignDict) {
      res = res.replace(pattern, repl);
    }

    // 1. Expand Roman & Arabic numeral prefixes in Bible book names to authentic Vietnamese spoken order:
    // e.g. (I Các vua 1:1-4) -> (Các vua nhất đoạn 1 câu 1 đến 4), II Các Vua 2: 2 -> Các Vua nhì đoạn 2 câu 2
    const numberedBooks = '(?:Cô-rinh-tô|Cô-rin-tô|Cô\\.?|Sa-mu-ên|Các\\s+Vua|Các-Vua|Các-vua|Sử\\s+Ký|Sử-Ký|Sử-ký|Sử\\s+Biên\\s+Niên|Tê-sa-lô-ni-ca|Thê-xa-lô-ni-ca|Ti-mô-thê|Ti-mô-tê|Phi-e-rơ|Phê-rô|Giăng|Gio-an)';
    const bookPrefixes = [
      [new RegExp(`(^|[\\s(\\[{<,;:"'“‘])(?:III|3)\\s*(Giăng|Gio-an)(?=$|[\\s.,;:!?)\\]}"”’\\-–])`, 'gi'), '$1$2 ba'],
      [new RegExp(`(^|[\\s(\\[{<,;:"'“‘])(?:II|2)\\s*(${numberedBooks})(?=$|[\\s.,;:!?)\\]}"”’\\-–])`, 'gi'), '$1$2 nhì'],
      [new RegExp(`(^|[\\s(\\[{<,;:"'“‘])(?:I|1)\\s*(${numberedBooks})(?=$|[\\s.,;:!?)\\]}"”’\\-–])`, 'gi'), '$1$2 nhất']
    ];
    for (const [pattern, repl] of bookPrefixes) {
      res = res.replace(pattern, repl);
    }

    // 2. Handle range like '3:13-15' or '1: 1-4' -> 'đoạn 3 câu 13 đến 15'
    res = res.replace(/(^|\s|[(\[{<,;])(?:(đoạn|chương)\s+)?(\d+)\s*:\s*(\d+)\s*[\-–]\s*(\d+)/gi, (match, lead, prefix, ch, vStart, vEnd) => {
      const l = lead || '';
      if (prefix) {
        return `${l}${prefix} ${ch} câu ${vStart} đến ${vEnd}`;
      }
      return `${l}đoạn ${ch} câu ${vStart} đến ${vEnd}`;
    });

    // 3. Handle single chapter:verse like '3:13', '2: 2' or '3:13a' -> 'đoạn 3 câu 13' (prevents reading as 3 giờ 13 phút)
    res = res.replace(/(^|\s|[(\[{<,;])(?:(đoạn|chương)\s+)?(\d+)\s*:\s*(\d+)([a-d])?/gi, (match, lead, prefix, ch, v, sub) => {
      const l = lead || '';
      const subStr = sub ? ` phần ${sub}` : '';
      if (prefix) {
        return `${l}${prefix} ${ch} câu ${v}${subStr}`;
      }
      return `${l}đoạn ${ch} câu ${v}${subStr}`;
    });

    // 4. Handle 'câu X-Y' or 'câu X–Y' -> 'câu X đến Y' (prevents reading minus sign)
    res = res.replace(/(^|\s)(câu\s+\d+)\s*[\-–]\s*(\d+)(?=$|\s|[.,;:!?-])/gi, '$1$2 đến $3');

    // 5. Handle 'đoạn X-Y' or 'chương X-Y' -> 'đoạn X đến Y'
    res = res.replace(/(^|\s)((?:đoạn|chương)\s+\d+)\s*[\-–]\s*(\d+)(?=$|\s|[.,;:!?-])/gi, '$1$2 đến $3');

    // 6. Timeline Dates & Historical Periods (T.C. = Trước Chúa, S.C. = Sau Chúa)
    const n2w = (num) => {
      try {
        const parsed = parseInt(num, 10);
        return isNaN(parsed) ? num : this.vnNumberToWords(parsed);
      } catch(e) {
        return num;
      }
    };

    const expandYearRange = (sStr, eStr) => {
      const s = parseInt(sStr, 10);
      let e = parseInt(eStr, 10);
      if (eStr.length <= 2 && sStr.length === 4) {
        const century = Math.floor(s / 100);
        e = century * 100 + e;
      }
      return [n2w(s), n2w(e)];
    };

    // A. Range with T.C: (639-608 T.C), (606-586 T.C.), 639-608 T.C., 1400-1100 T.C.
    res = res.replace(/\(?(?:khoảng\s+)?(?:năm\s+)?(\d{1,4})\s*[\-–]\s*(\d{1,4})\s*(?:năm\s+)?(?:T\.C\.?|T\.\s*C\.|TC)\.?\)?/gi, (match, y1, y2) => {
      const prefix = match.toLowerCase().includes('khoảng') ? 'khoảng ' : '';
      const [w1, w2] = expandYearRange(y1, y2);
      const punct = (match.endsWith('.') && !match.startsWith('(')) ? '.' : '';
      return `${prefix}năm ${w1} đến ${w2} trước Chúa${punct}`;
    });

    // B. Range with S.C: (100-167 S.C), (100-167 S.C.), 12-37 S.C.
    res = res.replace(/\(?(?:khoảng\s+)?(?:năm\s+)?(\d{1,4})\s*[\-–]\s*(\d{1,4})\s*(?:năm\s+)?(?:S\.C\.?|S\.\s*C\.|SC)\.?\)?/gi, (match, y1, y2) => {
      const prefix = match.toLowerCase().includes('khoảng') ? 'khoảng ' : '';
      const [w1, w2] = expandYearRange(y1, y2);
      const punct = (match.endsWith('.') && !match.startsWith('(')) ? '.' : '';
      return `${prefix}năm ${w1} đến ${w2} sau Chúa${punct}`;
    });

    // C. Duration: 1100 năm T.C, 1000 năm T.C, 100 năm S.C
    res = res.replace(/\(?\b(\d{1,4})\s+năm\s+(?:T\.C\.?|T\.\s*C\.|TC)\.?\)?/gi, (match, y) => {
      return `${n2w(y)} năm trước Chúa`;
    });
    res = res.replace(/\(?\b(\d{1,4})\s+năm\s+(?:S\.C\.?|S\.\s*C\.|SC)\.?\)?/gi, (match, y) => {
      return `${n2w(y)} năm sau Chúa`;
    });

    // D. Single year with T.C: (886 T.C), (536 T.C.), 600 T.C., khoảng 586 T.C
    res = res.replace(/\(?(?:khoảng\s+)?(?:năm\s+)?(\d{1,4})\s*(?:T\.C\.?|T\.\s*C\.|TC)\.?\)?/gi, (match, y) => {
      const prefix = match.toLowerCase().includes('khoảng') ? 'khoảng ' : '';
      const punct = (match.endsWith('.') && !match.startsWith('(')) ? '.' : '';
      return `${prefix}năm ${n2w(y)} trước Chúa${punct}`;
    });

    // E. Single year with S.C: (50 S.C), (50 S.C.), 50 S.C, 1236 S.C, năm 732 S.C
    res = res.replace(/\(?(?:khoảng\s+)?(?:năm\s+)?(\d{1,4})\s*(?:S\.C\.?|S\.\s*C\.|SC)\.?\)?/gi, (match, y) => {
      const prefix = match.toLowerCase().includes('khoảng') ? 'khoảng ' : '';
      const punct = (match.endsWith('.') && !match.startsWith('(')) ? '.' : '';
      return `${prefix}năm ${n2w(y)} sau Chúa${punct}`;
    });

    // F. Standalone T.C. / S.C. abbreviations
    res = res.replace(/\b(?:T\.C\.?|T\.\s*C\.)(?=$|\s|[.,;:!?\)])/g, 'trước Chúa');
    res = res.replace(/\b(?:S\.C\.?|S\.\s*C\.)(?=$|\s|[.,;:!?\)])/g, 'sau Chúa');

    // G.5. Standard Vietnamese thousands separator numbers (50.000 -> năm mươi nghìn)
    res = res.replace(/\b(\d{1,3}(?:\.\d{3})+)\b/g, (match, numStr) => {
      try {
        const val = parseInt(numStr.replace(/\./g, ''), 10);
        return isNaN(val) ? numStr : this.vnNumberToWords(val);
      } catch (e) {
        return numStr;
      }
    });

    // G. Century: TK 1, TK I, thế kỷ II, thế kỷ XX
    const romanMap = {
      'I': 'thứ nhất', '1': 'thứ nhất',
      'II': 'thứ hai', '2': 'thứ hai',
      'III': 'thứ ba', '3': 'thứ ba',
      'IV': 'thứ tư', '4': 'thứ tư',
      'V': 'thứ năm', '5': 'thứ năm',
      'VI': 'thứ sáu', '6': 'thứ sáu',
      'VII': 'thứ bảy', '7': 'thứ bảy',
      'VIII': 'thứ tám', '8': 'thứ tám',
      'IX': 'thứ chín', '9': 'thứ chín',
      'X': 'thứ mười', '10': 'thứ mười',
      'XI': 'thứ mười một', '11': 'thứ mười một',
      'XII': 'thứ mười hai', '12': 'thứ mười hai',
      'XIII': 'thứ mười ba', '13': 'thứ mười ba',
      'XIV': 'thứ mười bốn', '14': 'thứ mười bốn',
      'XV': 'thứ mười lăm', '15': 'thứ mười lăm',
      'XVI': 'thứ mười sáu', '16': 'thứ mười sáu',
      'XVII': 'thứ mười bảy', '17': 'thứ mười bảy',
      'XVIII': 'thứ mười tám', '18': 'thứ mười tám',
      'XIX': 'thứ mười chín', '19': 'thứ mười chín',
      'XX': 'hai mươi', '20': 'hai mươi',
      'XXI': 'hai mươi mốt', '21': 'hai mươi mốt'
    };
    res = res.replace(/\b(?:TK|thế\s+kỷ)\s*([IVXLCDM]+|\d+)\b/gi, (m, r) => {
      const key = r.toUpperCase();
      if (romanMap[key]) return `thế kỷ ${romanMap[key]}`;
      return `thế kỷ thứ ${r}`;
    });

    // H. Clean up double punctuation resulting from normalization
    res = res.replace(/\.\s*([,;:!?])/g, '$1');
    res = res.replace(/\.{2,}/g, '.');

    // 7. Clean up multiple spaces
    return res.replace(/\s+/g, ' ').trim();
  }

  speakCurrentVerse() {
    if (!this.audioState.isPlaying || this.audioState.isPaused) return;

    const verses = this.audioState.verses;
    const idx = this.audioState.currentVerseIndex;
    if (idx < 0 || idx >= verses.length) {
      this.stopChapterAudio();
      this.showToast(`Đã nghe xong toàn bộ ${verses.length} câu.`, 'success');
      return;
    }

    const currentV = verses[idx];
    const totalV = verses.length;

    // Cập nhật phụ đề trên audio bar
    const activeVer = this.audioState.currentVersion || 'BTT';
    const activeVerLabel = this.audioState.currentVersionLabel || activeVer;
    const ttsLang = this.audioState.ttsLang || 'vi-VN';
    const subEl = document.getElementById('audio-player-subtitle');
    if (subEl) subEl.textContent = `Đang đọc câu ${currentV.verse_num} / ${totalV} (${activeVerLabel})`;

    // Highlight câu đang đọc trên Reader
    this.highlightReadingVerse(currentV.verse_num);

    // Chuẩn bị văn bản đọc theo đúng bản dịch đang chọn
    const transText = (activeVer !== 'BTT' && currentV.translations && currentV.translations[activeVer]) || '';
    const rawText = transText || currentV.text || currentV.text_primary || '';
    const cleanText = ttsLang.startsWith('vi') ? this.normalizeBibleAudioText(rawText) : String(rawText || '').replace(/\[\d+\]|<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const spokenText = ttsLang.startsWith('vi')
      ? `Câu ${currentV.verse_num}. ${cleanText}`
      : (ttsLang.startsWith('en') ? `Verse ${currentV.verse_num}. ${cleanText}` : cleanText);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = ttsLang;
      utterance.rate = (this.audioState.speed || 1.0) * 0.95;
      utterance.pitch = 0.94;

      const voices = window.speechSynthesis.getVoices();
      const langPrefix = ttsLang.split('-')[0].toLowerCase();
      const preferredMaleVoice = voices.find(v => (v.name.includes('NamMinh') || v.name.includes('Nam') || v.name.toLowerCase().includes('male')) && v.lang.toLowerCase().startsWith(langPrefix));
      const matchedVoice = preferredMaleVoice || voices.find(v => v.lang.toLowerCase().startsWith(langPrefix));
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onend = () => {
        if (this.audioState.isPlaying && !this.audioState.isPaused) {
          this.audioState.currentVerseIndex++;
          this.speakCurrentVerse();
        }
      };

      utterance.onerror = (e) => {
        console.warn('SpeechSynthesis error:', e);
        if (this.audioState.isPlaying && !this.audioState.isPaused) {
          setTimeout(() => {
            this.audioState.currentVerseIndex++;
            this.speakCurrentVerse();
          }, 400);
        }
      };

      this.audioState.utterance = utterance;
      window.speechSynthesis.speak(utterance);
    } else {
      this.showToast(`Trình duyệt không hỗ trợ Web Speech API. Vui lòng thử trên Chrome hoặc Edge.`, 'warning');
    }
  }

  highlightReadingVerse(verseNum) {
    const vNum = parseInt(verseNum, 10);
    if (!vNum) return;

    // Xóa trạng thái câu đang đọc cũ
    document.querySelectorAll('.verse-reading-active').forEach(el => el.classList.remove('verse-reading-active'));

    // Gắn lớp đánh dấu sáng lên cho câu đang đọc (trên cả Portal Reader và Focus Reader)
    const targets = document.querySelectorAll(`.verse-item[data-verse="${vNum}"]`);
    targets.forEach(el => {
      el.classList.add('verse-reading-active');
    });

    // Cuộn nhẹ nhàng để câu đang đọc luôn nằm trong tầm mắt dễ đọc nhất
    const isPortal = state.activeView === 'portal';
    const activeContainer = isPortal
      ? document.getElementById('portal-reader-chapter-container')
      : document.getElementById('reader-chapter-container');

    if (activeContainer) {
      const activeEl = activeContainer.querySelector(`.verse-item[data-verse="${vNum}"]`);
      if (activeEl) {
        const rect = activeEl.getBoundingClientRect();
        const isInViewport = (rect.top >= 90 && rect.bottom <= (window.innerHeight - 90));
        if (!isInViewport) {
          activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  }

  togglePlayPauseAudio() {
    const audioEl = document.getElementById('portal-audio-media-element');
    if (!audioEl || !audioEl.src) {
      this.playChapterAudio(state.currentBook || 'GEN', state.currentChapter || 1);
      return;
    }
    if (audioEl.paused) {
      this.resumeChapterAudio();
    } else {
      this.pauseChapterAudio();
    }
  }

  pauseChapterAudio() {
    this.audioState.isPaused = true;
    const audioEl = document.getElementById('portal-audio-media-element');
    if (audioEl) audioEl.pause();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
    this.updatePlayPauseBtnIcon(false);
    this.showToast('Đã tạm dừng âm thanh', 'info');
  }

  resumeChapterAudio() {
    this.audioState.isPaused = false;
    const audioEl = document.getElementById('portal-audio-media-element');
    if (audioEl && audioEl.src) {
      audioEl.play().catch(e => console.warn('Resume play error:', e));
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
    }
    this.updatePlayPauseBtnIcon(true);
    this.showToast('Tiếp tục phát âm thanh', 'info');
  }

  stopChapterAudio() {
    this.audioState.isPlaying = false;
    this.audioState.isPaused = false;
    const audioEl = document.getElementById('portal-audio-media-element');
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const slider = document.getElementById('audio-seek-slider');
    if (slider) slider.value = 0;
    const curTimeEl = document.getElementById('audio-current-time');
    if (curTimeEl) curTimeEl.textContent = '00:00';
    document.querySelectorAll('.verse-reading-active').forEach(el => el.classList.remove('verse-reading-active'));
    this.updatePlayPauseBtnIcon(false);
  }

  hideAudioPlayer() {
    this.stopChapterAudio();
    const bar = document.getElementById('portal-audio-player-bar');
    if (bar) {
      bar.classList.add('hidden');
      bar.style.setProperty('display', 'none', 'important');
    }
    this.showToast('Đã tắt trình phát âm thanh', 'info');
  }

  nextChapterAudio() {
    const bookId = this.audioState.currentBook || state.currentBook || 'GEN';
    const curCh = parseInt(this.audioState.currentChapter || state.currentChapter || 1, 10);
    const curVer = this.audioState.currentVersion || state.primaryVersion || 'BTT';
    const book = bibleEngine.getBookById(bookId);
    const maxCh = book?.chapters_count || 1;

    if (curCh < maxCh) {
      const nextCh = curCh + 1;
      this.playChapterAudio(bookId, nextCh, 1, curVer);
    } else {
      const books = bibleEngine.books || [];
      const bIdx = books.findIndex(b => b.id === bookId);
      if (bIdx >= 0 && bIdx < books.length - 1) {
        const nextBook = books[bIdx + 1];
        this.playChapterAudio(nextBook.id, 1, 1, curVer);
        this.showToast(`Chuyển sang sách ${nextBook.name_vi} đoạn 1`, 'info');
      } else {
        this.showToast('Đã đến chương cuối cùng của Kinh Thánh', 'info');
      }
    }
  }

  prevChapterAudio() {
    const bookId = this.audioState.currentBook || state.currentBook || 'GEN';
    const curCh = parseInt(this.audioState.currentChapter || state.currentChapter || 1, 10);
    const curVer = this.audioState.currentVersion || state.primaryVersion || 'BTT';

    if (curCh > 1) {
      const prevCh = curCh - 1;
      this.playChapterAudio(bookId, prevCh, 1, curVer);
    } else {
      const books = bibleEngine.books || [];
      const bIdx = books.findIndex(b => b.id === bookId);
      if (bIdx > 0) {
        const prevBook = books[bIdx - 1];
        const lastCh = prevBook.chapters_count || 1;
        this.playChapterAudio(prevBook.id, lastCh, 1, curVer);
        this.showToast(`Chuyển về sách ${prevBook.name_vi} đoạn ${lastCh}`, 'info');
      } else {
        this.showToast('Đã ở chương đầu tiên của Kinh Thánh', 'info');
      }
    }
  }

  nextVerseAudio() {
    if (this.audioState.timingMap?.length > 0) {
      const curV = this.audioState.currentVerseNum || 1;
      const nextV = curV + 1;
      if (nextV <= this.audioState.timingMap.length) {
        this.jumpAudioToVerse(nextV);
        return;
      }
    }
    this.nextChapterAudio();
  }

  prevVerseAudio() {
    if (this.audioState.timingMap?.length > 0) {
      const curV = this.audioState.currentVerseNum || 1;
      const prevV = curV - 1;
      if (prevV >= 1) {
        this.jumpAudioToVerse(prevV);
        return;
      }
    }
    this.prevChapterAudio();
  }

  changeAudioSpeed(speed) {
    this.audioState.speed = speed;
    const audioEl = document.getElementById('portal-audio-media-element');
    if (audioEl) {
      audioEl.playbackRate = speed;
    }
    if (this.audioState.isPlaying && !this.audioState.isPaused && !audioEl?.src) {
      this.speakCurrentVerse();
    }
    this.showToast(`Đã đổi tốc độ phát: ${speed}x`, 'info');
  }

  formatAudioTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  updatePlayPauseBtnIcon(isPlaying) {
    const btn = document.getElementById('audio-btn-play-pause');
    if (!btn) return;
    btn.innerHTML = isPlaying
      ? '<i class="fa-solid fa-pause"></i>'
      : '<i class="fa-solid fa-play"></i>';
  }

  addToPlaylist(bookId, fromCh, toCh, versionId = null) {
    const bookObj = bibleEngine.getBookById(bookId);
    const bookNameVi = bookObj?.name_vi || bookId;
    const ver = normalizeAudioVersionId(versionId || state.primaryVersion || 'BTT');
    let playlist = [];
    try {
      playlist = JSON.parse(localStorage.getItem('logos_audio_playlist') || '[]');
    } catch (e) { playlist = []; }

    const newItem = {
      id: Date.now(),
      bookId,
      bookNameVi,
      versionId: ver,
      fromCh: parseInt(fromCh, 10) || 1,
      toCh: parseInt(toCh, 10) || fromCh,
      addedAt: new Date().toLocaleDateString('vi-VN')
    };

    playlist.push(newItem);
    try {
      localStorage.setItem('logos_audio_playlist', JSON.stringify(playlist));
    } catch (e) {}

    this.showToast(`Đã thêm ${bookNameVi} (Đoạn ${fromCh}-${toCh} · ${ver}) vào Danh Sách Nghe (Playlist)!`, 'success');
  }

  openPlaylistModal() {
    const modal = document.getElementById('portal-playlist-modal');
    const body = document.getElementById('portal-playlist-body');
    if (!modal || !body) return;

    let playlist = [];
    try {
      playlist = JSON.parse(localStorage.getItem('logos_audio_playlist') || '[]');
    } catch (e) { playlist = []; }

    if (!playlist.length) {
      body.innerHTML = `
        <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted);">
          <i class="fa-solid fa-headphones-simple" style="font-size: 2.5rem; margin-bottom: 1rem; color: var(--accent-gold);"></i>
          <p>Danh sách nghe đang trống.</p>
          <p style="font-size: 0.85rem;">Bạn có thể chọn sách, nhập số đoạn ở mục NGHE rồi nhấn <strong>+Playlist</strong> để lưu vào đây.</p>
        </div>
      `;
    } else {
      body.innerHTML = playlist.map((item) => `
        <div class="feedback-item-card" style="margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <div style="font-weight: 700; font-size: 0.96rem; color: var(--text-primary);">
              <i class="fa-solid fa-book-bible" style="color: var(--accent-gold);"></i> ${item.bookNameVi}
            </div>
            <div style="font-size: 0.82rem; color: var(--text-secondary); margin-top: 0.2rem;">
              Đoạn ${item.fromCh} - ${item.toCh} &bull; Bản ${item.versionId || 'BTT'} &bull; Lưu ngày ${item.addedAt}
            </div>
          </div>
          <div style="display: flex; gap: 0.5rem;">
            <button type="button" class="btn-primary playlist-play-btn" data-book="${item.bookId}" data-ch="${item.fromCh}" data-ver="${item.versionId || 'BTT'}" style="padding: 0.35rem 0.75rem; font-size: 0.82rem;">
              <i class="fa-solid fa-play"></i> Nghe
            </button>
            <button type="button" class="btn-secondary playlist-del-btn" data-id="${item.id}" style="padding: 0.35rem 0.55rem; font-size: 0.82rem; color: var(--accent-red);">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </div>
      `).join('');

      body.querySelectorAll('.playlist-play-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          modal.classList.add('hidden');
          this.playChapterAudio(btn.dataset.book, parseInt(btn.dataset.ch, 10), 1, btn.dataset.ver || 'BTT');
        });
      });

      body.querySelectorAll('.playlist-del-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = parseInt(btn.dataset.id, 10);
          let pl = playlist.filter(p => p.id !== id);
          localStorage.setItem('logos_audio_playlist', JSON.stringify(pl));
          this.openPlaylistModal();
        });
      });
    }

    modal.classList.remove('hidden');
  }

  clearPlaylist() {
    localStorage.removeItem('logos_audio_playlist');
    this.openPlaylistModal();
    this.showToast('Đã xóa toàn bộ danh sách nghe.', 'info');
  }

  showToast(message, type = 'info', duration = 3000) {
    let container = document.getElementById('app-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'app-toast-container';
      container.className = 'app-toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `app-toast toast-${type}`;
    let icon = 'fa-circle-info';
    if (type === 'success') icon = 'fa-circle-check';
    else if (type === 'warning') icon = 'fa-triangle-exclamation';
    else if (type === 'danger') icon = 'fa-circle-exclamation';

    toast.innerHTML = `<i class="fa-solid ${icon}"></i><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, duration + 300);
  }

  // ==========================================================================
  // PORTAL UTILITY MODAL CONTROLLER (Câu Gốc, Đố KT, Đối Đáp, Lược Khảo, v.v.)
  // ==========================================================================

  openPortalUtilityModal(category = 'fav_verses', subfilter = null) {
    const modal = document.getElementById('portal-utility-modal');
    const titleEl = document.getElementById('portal-utility-title');
    const subEl = document.getElementById('portal-utility-subtitle');
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!modal || !titleEl || !bodyContainer) return;

    this.currentUtilityCategory = category;
    modal.classList.remove('hidden');

    const adminActions = document.getElementById('portal-utility-admin-actions');
    if (adminActions) {
      const isAdmin = state.currentUserRole === 'admin';
      const isManageable = ['fav_verses', 'quiz', 'stories', 'responsive'].includes(category);
      adminActions.classList.toggle('hidden', !isAdmin || !isManageable);
      const addBtn = document.getElementById('btn-utility-admin-add');
      if (addBtn) {
        if (category === 'fav_verses') addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Câu Gốc';
        else if (category === 'quiz') addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Câu Đố';
        else if (category === 'stories') addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Truyện Tích';
        else if (category === 'responsive') addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Bài Đối Đáp';
        else addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Mới';
      }
    }

    if (category === 'fav_verses') {
      titleEl.innerHTML = '<i class="fa-solid fa-star" style="color: var(--accent-gold);"></i> Tuyển Tập Câu Gốc Yêu Thích (Nền Tảng Đức Tin)';
      subEl.textContent = 'Những câu Kinh Thánh quen thuộc, nâng đỡ tâm linh và ban sự bình an';
      this.renderUtilityFavVerses(subfilter || 'all');
    } else if (category === 'quiz') {
      titleEl.innerHTML = '<i class="fa-solid fa-circle-question" style="color: var(--accent-gold);"></i> Đố Kinh Thánh (Interactive Bible Quiz)';
      subEl.textContent = 'Khảo sát và rèn luyện kiến thức Lời Chúa với các câu đố chọn lọc có giải nghĩa';
      this.renderUtilityQuiz(0);
    } else if (category === 'responsive') {
      titleEl.innerHTML = '<i class="fa-solid fa-scroll" style="color: var(--accent-gold);"></i> Kinh Thánh Đối Đáp (Phụng Vụ HTTLVN)';
      subEl.textContent = 'Các bài đọc đối đáp truyền thống giữa Chủ sự và Hội chúng trong giờ thờ phượng';
      this.renderUtilityResponsive(0);
    } else if (category === 'survey') {
      titleEl.innerHTML = '<i class="fa-solid fa-book-bookmark" style="color: var(--accent-gold);"></i> Thánh Kinh Lược Khảo (Halley\'s Bible Handbook)';
      subEl.textContent = 'Khảo cứu 114 chương: Bối cảnh lịch sử, khảo cổ học, lịch sử hội thánh & lược khảo 66 sách Thánh Kinh (Cựu Ước 39 sách trong 38 chương; Tân Ước 27 sách)';
      this.renderUtilitySurvey(subfilter || 'all');
    } else if (category === 'stories') {
      titleEl.innerHTML = '<i class="fa-solid fa-fire" style="color: var(--accent-gold);"></i> Truyện Tích Thánh Kinh (Gương Đức Tin Bất Diệt)';
      subEl.textContent = 'Những thiên truyện đức tin hào hùng nhất trong lịch sử cứu chuộc';
      this.renderUtilityStories();
    } else if (category === 'dict') {
      titleEl.innerHTML = '<i class="fa-solid fa-book-atlas" style="color: var(--accent-gold);"></i> Thánh Kinh Từ Điển (Bách Khoa Địa Danh & Nhân Vật)';
      subEl.textContent = 'Tra cứu nhanh nguồn gốc, ngữ nghĩa và xuất xứ các nhân vật, địa danh Kinh Thánh';
      this.renderUtilityDict('');
    } else if (category === 'strong') {
      titleEl.innerHTML = '<i class="fa-solid fa-language" style="color: var(--accent-gold);"></i> Từ Điển Strong\'s Hy Lạp & Hê-bơ-rơ (Strong\'s Concordance)';
      subEl.textContent = 'Tra cứu từ căn nguyên ngữ Hê-bơ-rơ (Cựu Ước) và Hy Lạp (Tân Ước) kèm phiên âm, mã Strong và ngữ nghĩa';
      this.renderUtilityStrong('', subfilter || 'all');
    } else if (category === 'schedule') {
      titleEl.innerHTML = '<i class="fa-solid fa-calendar-check" style="color: var(--accent-gold);"></i> Lịch Đọc Kinh Thánh Hằng Ngày (365 Ngày)';
      subEl.textContent = 'Nuôi dưỡng đời sống tâm linh mỗi ngày qua 4 phân đoạn Cựu Ước, Tân Ước và Thi Thiên';
      this.renderUtilitySchedule();
    }
  }

  renderUtilityFavVerses(activeSubfilter = 'all') {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    const filters = [
      { id: 'all', label: 'Tất Cả' },
      { id: 'peace', label: 'Bình An & Lo Lắng' },
      { id: 'love', label: 'Tình Yêu & Cứu Rỗi' },
      { id: 'strength', label: 'Sức Mạnh & Dẫn Dắt' },
      { id: 'faith', label: 'Lời Hứa & Thành Tín' }
    ];

    tabsContainer.innerHTML = filters.map(f => `
      <button type="button" class="portal-utility-tab-btn ${f.id === activeSubfilter ? 'active' : ''}" data-fav-filter="${f.id}">
        ${f.label}
      </button>
    `).join('');

    tabsContainer.querySelectorAll('.portal-utility-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.renderUtilityFavVerses(btn.dataset.favFilter);
      });
    });

    const allVerses = storage.getUtilityFavVerses() || FAV_VERSES_DATA;
    const isAdmin = state.currentUserRole === 'admin';

    const filtered = allVerses
      .map((v, originalIndex) => ({ ...v, originalIndex }))
      .filter(v => activeSubfilter === 'all' || v.theme === activeSubfilter);

    bodyContainer.innerHTML = `
      <div class="utility-verses-grid">
        ${filtered.map(v => `
          <div class="utility-verse-card">
            <div class="utility-verse-text">"${v.text}"</div>
            <div class="utility-verse-footer">
              <span class="utility-ref-badge"><i class="fa-solid fa-bookmark"></i> ${v.ref}</span>
              <div class="utility-verse-actions">
                <button type="button" class="utility-action-btn btn-read-passage" data-book="${v.book}" data-ch="${v.ch}" data-v="${v.v || 1}" title="Đọc phân đoạn này">
                  <i class="fa-solid fa-book-open"></i> Đọc
                </button>
                <button type="button" class="utility-action-btn btn-listen-verse" data-book="${v.book}" data-ch="${v.ch}" data-v="${v.v || 1}" title="Nghe đọc đoạn này">
                  <i class="fa-solid fa-volume-high"></i> Nghe
                </button>
                <button type="button" class="utility-action-btn btn-copy-verse" data-text="${encodeURIComponent(v.text + ' — ' + v.ref)}" title="Sao chép câu gốc">
                  <i class="fa-solid fa-copy"></i>
                </button>
              </div>
            </div>
            ${isAdmin ? `
              <div class="utility-admin-item-actions">
                <span class="utility-admin-badge"><i class="fa-solid fa-shield"></i> Quản trị</span>
                <button type="button" class="btn-utility-admin-edit" data-category="fav_verses" data-index="${v.originalIndex}" title="Chỉnh sửa câu gốc">
                  <i class="fa-solid fa-pen-to-square"></i> Sửa
                </button>
                <button type="button" class="btn-utility-admin-delete" data-category="fav_verses" data-index="${v.originalIndex}" title="Xóa câu gốc này">
                  <i class="fa-solid fa-trash"></i> Xóa
                </button>
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
      ${filtered.length === 0 ? '<p style="text-align: center; color: var(--text-muted); padding: 2rem;">Chưa có câu gốc nào trong chủ đề này.</p>' : ''}
    `;

    bodyContainer.querySelectorAll('.btn-read-passage').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10), parseInt(btn.dataset.v, 10), { stayInPortal: true });
      });
    });

    bodyContainer.querySelectorAll('.btn-listen-verse').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.playChapterAudio(btn.dataset.book, parseInt(btn.dataset.ch, 10), parseInt(btn.dataset.v, 10));
      });
    });

    bodyContainer.querySelectorAll('.btn-copy-verse').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = decodeURIComponent(btn.dataset.text || '');
        if (navigator.clipboard) {
          navigator.clipboard.writeText(text);
          this.showToast('Đã sao chép câu gốc vào bộ nhớ tạm!', 'success');
        }
      });
    });

    bodyContainer.querySelectorAll('.btn-utility-admin-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index, 10);
        this.openUtilityEditorModal('fav_verses', idx);
      });
    });

    bodyContainer.querySelectorAll('.btn-utility-admin-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index, 10);
        this.deleteUtilityItem('fav_verses', idx);
      });
    });
  }

  renderUtilityQuiz(questionIndex = 0) {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    tabsContainer.innerHTML = '';
    const quizzes = storage.getUtilityQuizzes() || BIBLE_QUIZ_DATA;
    const isAdmin = state.currentUserRole === 'admin';

    // Nếu Admin đang ở chế độ quản lý danh sách toàn bộ câu hỏi
    if (isAdmin && this.quizAdminManageMode) {
      bodyContainer.innerHTML = `
        <div style="max-width: 760px; margin: 0 auto;">
          <div class="quiz-admin-mode-toggle" style="display: flex; justify-content: space-between; align-items: center;">
            <div style="font-weight: 700; color: var(--accent-gold); font-size: 0.95rem;">
              <i class="fa-solid fa-list-check"></i> Chế Độ Quản Trị: Danh Sách Câu Đố (${quizzes.length} câu)
            </div>
            <button type="button" class="btn-primary" id="btn-quiz-exit-manage-mode" style="padding: 0.35rem 0.85rem; font-size: 0.82rem;">
              <i class="fa-solid fa-gamepad"></i> Chơi Trắc Nghiệm
            </button>
          </div>
          <div class="quiz-admin-list">
            ${quizzes.map((q, idx) => `
              <div class="quiz-admin-card">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.5rem;">
                  <span style="font-weight: 700; color: var(--accent-gold); font-size: 0.92rem;">
                    #${idx + 1}. ${q.question}
                  </span>
                  <div style="display: flex; gap: 0.35rem; flex-shrink: 0;">
                    <button type="button" class="btn-utility-admin-edit" data-quiz-index="${idx}" title="Chỉnh sửa câu hỏi này">
                      <i class="fa-solid fa-pen-to-square"></i> Sửa
                    </button>
                    <button type="button" class="btn-utility-admin-delete" data-quiz-index="${idx}" title="Xóa câu hỏi này">
                      <i class="fa-solid fa-trash"></i> Xóa
                    </button>
                  </div>
                </div>
                <div class="quiz-admin-options" style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem; margin-bottom: 0.45rem;">
                  ${q.options.map((opt, oi) => `
                    <div class="quiz-admin-option ${oi === q.correct ? 'is-correct' : ''}">
                      <strong>${String.fromCharCode(65 + oi)}.</strong> ${opt} ${oi === q.correct ? '✓ (Đáp án đúng)' : ''}
                    </div>
                  `).join('')}
                </div>
                <div style="font-size: 0.8rem; color: var(--text-muted); display: flex; justify-content: space-between; border-top: 1px dashed rgba(255,255,255,0.08); padding-top: 0.4rem;">
                  <span><i class="fa-solid fa-bookmark"></i> <strong>Căn cứ:</strong> ${q.ref || 'Kinh Thánh'}</span>
                  <span><i class="fa-solid fa-circle-info"></i> <strong>Giải thích:</strong> ${q.explanation || 'Không có'}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      bodyContainer.querySelector('#btn-quiz-exit-manage-mode')?.addEventListener('click', () => {
        this.quizAdminManageMode = false;
    this.isRoutingFromHash = false;
        this.renderUtilityQuiz(0);
      });

      bodyContainer.querySelectorAll('.btn-utility-admin-edit').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.quizIndex, 10);
          this.openUtilityEditorModal('quiz', idx);
        });
      });

      bodyContainer.querySelectorAll('.btn-utility-admin-delete').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.quizIndex, 10);
          this.deleteUtilityItem('quiz', idx);
        });
      });
      return;
    }

    if (quizzes.length === 0) {
      bodyContainer.innerHTML = `
        <div style="text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
          <i class="fa-solid fa-clipboard-question" style="font-size: 2.5rem; margin-bottom: 0.75rem; color: var(--accent-gold);"></i>
          <p>Hiện chưa có câu hỏi đố Kinh Thánh nào.</p>
          ${isAdmin ? `<button type="button" class="btn-primary" id="btn-quiz-empty-add" style="margin-top: 1rem;"><i class="fa-solid fa-plus"></i> Thêm câu hỏi đầu tiên</button>` : ''}
        </div>
      `;
      bodyContainer.querySelector('#btn-quiz-empty-add')?.addEventListener('click', () => {
        this.openUtilityEditorModal('quiz', null);
      });
      return;
    }

    if (questionIndex >= quizzes.length) {
      bodyContainer.innerHTML = `
        <div class="quiz-container" style="text-align: center; padding: 2.5rem 1rem;">
          <div style="font-size: 3.5rem; color: var(--accent-gold); margin-bottom: 1rem;">
            <i class="fa-solid fa-award"></i>
          </div>
          <h3 style="font-size: 1.5rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">
            Chúc mừng bạn đã hoàn tất bài trắc nghiệm!
          </h3>
          <div style="font-size: 1.15rem; color: var(--accent-gold); font-weight: 700; margin-bottom: 1.5rem;">
            Tổng điểm của bạn: ${this.quizState.score} / ${quizzes.length}
          </div>
          <p style="color: var(--text-secondary); max-width: 480px; margin: 0 auto 1.5rem; line-height: 1.6;">
            "Hãy chuyên tâm cho được đẹp lòng Đức Chúa Trời như người làm công không chỗ trách được, lấy lòng ngay thẳng giảng dạy lời của lẽ thật." (2 Ti-mô-thê 2:15)
          </p>
          <div style="display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap;">
            <button type="button" class="btn-primary" id="quiz-btn-restart" style="padding: 0.75rem 1.75rem; font-weight: 700;">
              <i class="fa-solid fa-rotate-left"></i> Làm lại từ đầu
            </button>
            ${isAdmin ? `
              <button type="button" class="btn-secondary" id="quiz-btn-admin-manage" style="padding: 0.75rem 1.25rem;">
                <i class="fa-solid fa-list-check"></i> Quản lý toàn bộ câu hỏi
              </button>
            ` : ''}
          </div>
        </div>
      `;

      bodyContainer.querySelector('#quiz-btn-restart')?.addEventListener('click', () => {
        this.quizState.score = 0;
        this.renderUtilityQuiz(0);
      });

      bodyContainer.querySelector('#quiz-btn-admin-manage')?.addEventListener('click', () => {
        this.quizAdminManageMode = true;
        this.renderUtilityQuiz(0);
      });
      return;
    }

    const q = quizzes[questionIndex];
    this.quizState.currentIndex = questionIndex;
    this.quizState.answered = false;

    bodyContainer.innerHTML = `
      <div class="quiz-container">
        <div class="quiz-header-bar" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
          <span style="font-weight: 700; color: var(--text-muted); font-size: 0.92rem;">
            Câu hỏi ${questionIndex + 1} / ${quizzes.length}
          </span>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span class="quiz-score-pill">
              <i class="fa-solid fa-star"></i> Điểm: ${this.quizState.score}
            </span>
            ${isAdmin ? `
              <button type="button" class="btn-utility-admin-edit" id="btn-quiz-quick-edit" title="Sửa câu hỏi này">
                <i class="fa-solid fa-pen-to-square"></i> Sửa
              </button>
              <button type="button" class="btn-utility-admin-edit" id="btn-quiz-enter-manage" title="Quản lý toàn bộ danh sách">
                <i class="fa-solid fa-list-check"></i> DS (${quizzes.length})
              </button>
            ` : ''}
          </div>
        </div>

        <div class="quiz-question-card">
          <div class="quiz-question-text">${q.question}</div>
          <div class="quiz-options-list">
            ${q.options.map((opt, i) => `
              <button type="button" class="quiz-option-btn" data-opt-idx="${i}">
                <strong style="width: 24px; color: var(--accent-gold);">${String.fromCharCode(65 + i)}.</strong>
                <span>${opt}</span>
              </button>
            `).join('')}
          </div>

          <div id="quiz-result-area" class="hidden"></div>
        </div>
      </div>
    `;

    bodyContainer.querySelector('#btn-quiz-quick-edit')?.addEventListener('click', () => {
      this.openUtilityEditorModal('quiz', questionIndex);
    });

    bodyContainer.querySelector('#btn-quiz-enter-manage')?.addEventListener('click', () => {
      this.quizAdminManageMode = true;
      this.renderUtilityQuiz(0);
    });

    const optionBtns = bodyContainer.querySelectorAll('.quiz-option-btn');
    optionBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.quizState.answered) return;
        this.quizState.answered = true;
        const selected = parseInt(btn.dataset.optIdx, 10);

        optionBtns.forEach(b => b.disabled = true);

        const resultArea = bodyContainer.querySelector('#quiz-result-area');
        if (selected === q.correct) {
          this.quizState.score++;
          btn.classList.add('correct');
          resultArea.className = 'quiz-feedback feedback-correct';
          resultArea.innerHTML = `
            <div style="font-weight: 700; font-size: 1.05rem; margin-bottom: 0.35rem;">
              <i class="fa-solid fa-circle-check"></i> Chính xác!
            </div>
            <div style="font-size: 0.88rem; line-height: 1.5; margin-bottom: 0.65rem;">${q.explanation || 'Xuất sắc! Bạn nắm rất vững Kinh Thánh.'}</div>
            <div style="font-size: 0.8rem; color: var(--accent-gold); margin-bottom: 0.75rem;">
              <i class="fa-solid fa-bookmark"></i> Căn cứ Kinh Thánh: ${q.ref || 'Thánh Kinh'}
            </div>
            <div style="display: flex; justify-content: flex-end;">
              <button type="button" class="btn-primary" id="quiz-btn-next" style="padding: 0.45rem 1.15rem; font-weight: 700;">
                Câu tiếp theo <i class="fa-solid fa-arrow-right"></i>
              </button>
            </div>
          `;
        } else {
          btn.classList.add('wrong');
          const correctBtn = optionBtns[q.correct];
          if (correctBtn) correctBtn.classList.add('correct');

          resultArea.className = 'quiz-feedback feedback-wrong';
          resultArea.innerHTML = `
            <div style="font-weight: 700; font-size: 1.05rem; margin-bottom: 0.35rem;">
              <i class="fa-solid fa-circle-xmark"></i> Chưa chính xác!
            </div>
            <div style="font-size: 0.88rem; line-height: 1.5; margin-bottom: 0.65rem;">
              Đáp án đúng là <strong>${String.fromCharCode(65 + q.correct)}. ${q.options[q.correct]}</strong>. ${q.explanation || ''}
            </div>
            <div style="font-size: 0.8rem; color: var(--accent-gold); margin-bottom: 0.75rem;">
              <i class="fa-solid fa-bookmark"></i> Căn cứ Kinh Thánh: ${q.ref || 'Thánh Kinh'}
            </div>
            <div style="display: flex; justify-content: flex-end;">
              <button type="button" class="btn-primary" id="quiz-btn-next" style="padding: 0.45rem 1.15rem; font-weight: 700;">
                Câu tiếp theo <i class="fa-solid fa-arrow-right"></i>
              </button>
            </div>
          `;
        }

        resultArea.querySelector('#quiz-btn-next')?.addEventListener('click', () => {
          this.renderUtilityQuiz(questionIndex + 1);
        });
      });
    });
  }

  renderUtilityResponsive(activeIdx = 0) {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    const readings = storage.getUtilityResponsiveReadings() || RESPONSIVE_READINGS_DATA;
    const isAdmin = state.currentUserRole === 'admin';

    if (readings.length === 0) {
      tabsContainer.innerHTML = '';
      bodyContainer.innerHTML = `
        <div style="text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
          <i class="fa-solid fa-scroll" style="font-size: 2.5rem; margin-bottom: 0.75rem; color: var(--accent-gold);"></i>
          <p>Hiện chưa có bài Kinh Thánh đối đáp nào.</p>
          ${isAdmin ? `<button type="button" class="btn-primary" id="btn-resp-empty-add" style="margin-top: 1rem;"><i class="fa-solid fa-plus"></i> Thêm bài đối đáp</button>` : ''}
        </div>
      `;
      bodyContainer.querySelector('#btn-resp-empty-add')?.addEventListener('click', () => {
        this.openUtilityEditorModal('responsive', null);
      });
      return;
    }

    if (activeIdx >= readings.length) activeIdx = 0;

    tabsContainer.innerHTML = readings.map((r, i) => `
      <button type="button" class="portal-utility-tab-btn ${i === activeIdx ? 'active' : ''}" data-resp-idx="${i}">
        ${r.title.split(':')[0]}
      </button>
    `).join('');

    tabsContainer.querySelectorAll('.portal-utility-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.renderUtilityResponsive(parseInt(btn.dataset.respIdx, 10));
      });
    });

    const reading = readings[activeIdx];
    bodyContainer.innerHTML = `
      <div style="max-width: 720px; margin: 0 auto;">
        <div style="margin-bottom: 1.25rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.75rem;">
          <div>
            <h3 style="font-size: 1.2rem; font-weight: 700; color: var(--accent-gold); margin: 0;">${reading.title}</h3>
            <span style="font-size: 0.85rem; color: var(--text-muted);"><i class="fa-solid fa-book-bible"></i> Kinh Thánh: ${reading.passage}</span>
          </div>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <button type="button" class="btn-primary" id="btn-resp-read-passage" data-book="${reading.bookId}" data-ch="${reading.ch}" style="padding: 0.4rem 0.85rem; font-size: 0.82rem;">
              <i class="fa-solid fa-book-open"></i> Đọc Toàn Đoạn
            </button>
            ${isAdmin ? `
              <button type="button" class="btn-utility-admin-edit" id="btn-resp-admin-edit" data-resp-index="${activeIdx}" title="Sửa bài đối đáp này">
                <i class="fa-solid fa-pen-to-square"></i> Sửa
              </button>
              <button type="button" class="btn-utility-admin-delete" id="btn-resp-admin-delete" data-resp-index="${activeIdx}" title="Xóa bài đối đáp này">
                <i class="fa-solid fa-trash"></i> Xóa
              </button>
            ` : ''}
          </div>
        </div>

        <div class="responsive-reading-item">
          ${reading.lines.map(line => `
            <div class="responsive-verse-line ${line.speaker === 'leader' ? 'responsive-leader' : 'responsive-congregation'}">
              <strong>${line.label}:</strong> ${line.text}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    bodyContainer.querySelector('#btn-resp-read-passage')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      document.getElementById('portal-utility-modal')?.classList.add('hidden');
      this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10), 1, { stayInPortal: true });
    });

    bodyContainer.querySelector('#btn-resp-admin-edit')?.addEventListener('click', () => {
      this.openUtilityEditorModal('responsive', activeIdx);
    });

    bodyContainer.querySelector('#btn-resp-admin-delete')?.addEventListener('click', () => {
      this.deleteUtilityItem('responsive', activeIdx);
    });
  }

// ==========================================================================
  // THÁNH KINH LƯỢC KHẢO AUDIO NARRATION ENGINE (OmniVoice ALDEN & Web Speech)
  // ==========================================================================

  updateSurveyAudioBtnState(isPlaying) {
    const audioBtn = document.getElementById('btn-survey-audio');
    if (audioBtn) {
      if (isPlaying) {
        audioBtn.innerHTML = '<i class="fa-solid fa-pause"></i> <span id="survey-audio-btn-text">Tạm Dừng</span>';
        audioBtn.style.color = 'var(--accent-gold)';
      } else {
        audioBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i> <span id="survey-audio-btn-text">Nghe Đọc</span>';
        audioBtn.style.color = 'var(--accent-gold)';
      }
    }
    const tklkAudioBtn = document.getElementById('btn-tklk-audio');
    if (tklkAudioBtn) {
      if (isPlaying) {
        tklkAudioBtn.innerHTML = '<i class="fa-solid fa-pause"></i> <span id="tklk-audio-btn-text">Tạm Dừng</span>';
        tklkAudioBtn.style.color = 'var(--accent-gold)';
      } else {
        tklkAudioBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i> <span id="tklk-audio-btn-text">Nghe Đọc</span>';
        tklkAudioBtn.style.color = 'var(--accent-gold)';
      }
    }
    const modalPlayBtn = document.getElementById('btn-tklk-modal-audio-play');
    if (modalPlayBtn) {
      modalPlayBtn.innerHTML = isPlaying ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
    }
    const pagePlayBtn = document.getElementById('btn-survey-audio-play-pause');
    if (pagePlayBtn) {
      pagePlayBtn.innerHTML = isPlaying ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
    }
  }

  syncSurveyVoiceUI(voiceId) {
    const profile = getVoiceProfile(voiceId);
    const pageSel = document.getElementById('survey-audio-voice-mode');
    if (pageSel && pageSel.value !== profile.id) pageSel.value = profile.id;
    const modalSel = document.getElementById('tklk-modal-voice-mode');
    if (modalSel && modalSel.value !== profile.id) modalSel.value = profile.id;
    const badgeEl = document.getElementById('survey-audio-voice-badge');
    if (badgeEl) badgeEl.innerHTML = profile.badgeHtml;
  }

  toggleSurveyAudioNarration(contentSelector, statusElId, playPauseBtnId) {
    if (this.surveyAudioState && this.surveyAudioState.isPlaying) {
      if (this.surveyAudioState.isPaused) {
        if (this.surveyAudioState.isMediaElement && this.surveyAudioState.audioEl) {
          this.surveyAudioState.audioEl.play().catch(e => console.warn('Resume audioEl error:', e));
          this.surveyAudioState.isPaused = false;
        } else {
          this.surveyAudioState.isPaused = false;
          const resumed = soulfulTTSEngine.resume();
          if (!resumed && window.speechSynthesis) {
            window.speechSynthesis.resume();
          }
        }
        const ppBtn = document.getElementById(playPauseBtnId);
        if (ppBtn) ppBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
        this.updateSurveyAudioBtnState(true);
        const stEl = document.getElementById(statusElId);
        if (stEl) {
          const prof = getVoiceProfile(this.surveyAudioState.voiceMode || this.tklkVoiceMode || 'alden');
          stEl.innerHTML = this.surveyAudioState.isMediaElement
            ? '<span style="color:var(--accent-gold); font-weight:700;"><i class="fa-solid fa-microphone"></i> Giọng ALDEN Studio (OmniVoice)</span> &bull; Đang phát âm thanh phòng thu...'
            : `<span style="color:var(--accent-gold); font-weight:600;">${prof.badgeHtml}</span> &bull; Đang đọc tiếp đoạn ${this.surveyAudioState.currentIndex + 1}/${this.surveyAudioState.paragraphs ? this.surveyAudioState.paragraphs.length : 1}...`;
        }
      } else {
        if (this.surveyAudioState.isMediaElement && this.surveyAudioState.audioEl) {
          this.surveyAudioState.audioEl.pause();
          this.surveyAudioState.isPaused = true;
        } else {
          soulfulTTSEngine.pause();
          if (window.speechSynthesis) window.speechSynthesis.pause();
          this.surveyAudioState.isPaused = true;
        }
        const ppBtn = document.getElementById(playPauseBtnId);
        if (ppBtn) ppBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
        this.updateSurveyAudioBtnState(false);
        const stEl = document.getElementById(statusElId);
        if (stEl) stEl.textContent = 'Đã tạm dừng âm thanh';
      }
      return;
    }

    this.startSurveyAudioNarration(contentSelector, statusElId, playPauseBtnId);
  }

  async startSurveyAudioNarration(contentSelector, statusElId, playPauseBtnId, startIndex = 0, explicitVoice = null) {
    this.stopSurveyAudioNarration();
    this.tklkAudioActive = true;

    const chapterId = this.currentTklkChapterId || this.activeSurveyChapterId || 1;
    const isModalReader = contentSelector === '#tklk-reader-content';
    const activeSel = isModalReader
      ? (document.getElementById('tklk-modal-voice-mode') || document.getElementById('survey-audio-voice-mode'))
      : (document.getElementById('survey-audio-voice-mode') || document.getElementById('tklk-modal-voice-mode'));
    const voiceMode = explicitVoice || (activeSel ? activeSel.value : null) || this.tklkVoiceMode || localStorage.getItem('tklk_voice_mode') || 'alden';
    this.tklkVoiceMode = voiceMode;
    this.syncSurveyVoiceUI(voiceMode);
    const audioSrc = `data/tklk/audio/${chapterId}.mp3`;

    // 1. Nếu chọn Giọng ALDEN và bắt đầu từ đầu (startIndex === 0), kiểm tra file MP3 phòng thu
    if (voiceMode === 'alden') {
      let hasStudioAudio = false;
      try {
        const check = await fetch(audioSrc, { method: 'HEAD' });
        const cType = check.headers.get('content-type') || '';
        const cLen = parseInt(check.headers.get('content-length') || '0', 10);
        // Xác nhận là tệp âm thanh thực sự (tránh SPA fallback trả về index.html 200)
        if (check.ok && (cType.includes('audio') || cType.includes('mpeg') || cLen > 10000)) {
          hasStudioAudio = true;
        }
      } catch (e) {
        hasStudioAudio = false;
      }

      if (hasStudioAudio) {
        let audioEl = document.getElementById('survey-audio-media-element');
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.id = 'survey-audio-media-element';
          document.body.appendChild(audioEl);
        }

        audioEl.src = audioSrc;
        audioEl.playbackRate = this.surveyAudioSpeed || 1.0;

        const ppBtn = document.getElementById(playPauseBtnId);
        if (ppBtn) ppBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
        this.updateSurveyAudioBtnState(true);

        const stEl = document.getElementById(statusElId);
        if (stEl) {
          stEl.innerHTML = `<span style="color:var(--accent-gold); font-weight:700;"><i class="fa-solid fa-microphone"></i> Giọng ALDEN Studio (OmniVoice)</span> &bull; Đang phát Chương ${chapterId} phòng thu chính hãng`;
        }

        this.surveyAudioState = {
          isPlaying: true,
          isPaused: false,
          isMediaElement: true,
          audioEl,
          statusElId,
          playPauseBtnId,
          chapterId,
          startIndex
        };

        // Nếu người dùng nhấp chọn đoạn văn bất kỳ, tua thẳng đến vị trí tương ứng trong MP3
        if (startIndex > 0) {
          const seekToParagraph = () => {
            const contentEl = document.querySelector(contentSelector);
            if (!contentEl) return;
            const rawElements = Array.from(contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote'));
            const leafElements = rawElements.filter(el => !el.querySelector('p, h1, h2, h3, h4, h5, li, blockquote') && (el.innerText || '').trim().length > 5);
            if (leafElements.length > 0 && audioEl.duration) {
              const targetTime = (startIndex / leafElements.length) * audioEl.duration;
              try { audioEl.currentTime = targetTime; } catch(e) {}
            }
          };
          if (audioEl.readyState >= 1) {
            seekToParagraph();
          } else {
            audioEl.addEventListener('loadedmetadata', seekToParagraph, { once: true });
          }
        }

        // Đồng bộ viền sáng đoạn văn theo tiến trình phát của tệp MP3 phòng thu
        audioEl.ontimeupdate = () => {
          if (!audioEl.duration || !this.surveyAudioState || !this.surveyAudioState.isPlaying) return;
          const ratio = audioEl.currentTime / audioEl.duration;
          const contentEl = document.querySelector(contentSelector);
          if (!contentEl) return;
          const rawElements = Array.from(contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote'));
          const leafElements = rawElements.filter(el => !el.querySelector('p, h1, h2, h3, h4, h5, li, blockquote') && (el.innerText || '').trim().length > 5);
          if (leafElements.length === 0) return;
          const targetIdx = Math.min(leafElements.length - 1, Math.floor(ratio * leafElements.length));
          const currentReading = contentEl.querySelector('.tklk-paragraph-reading');
          if (currentReading !== leafElements[targetIdx]) {
            contentEl.querySelectorAll('.tklk-paragraph-reading').forEach(el => el.classList.remove('tklk-paragraph-reading'));
            leafElements[targetIdx].classList.add('tklk-paragraph-reading');
            leafElements[targetIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (stEl) {
              const pct = Math.round(ratio * 100);
              stEl.innerHTML = `<span style="color:var(--accent-gold); font-weight:700;"><i class="fa-solid fa-microphone"></i> Giọng ALDEN Studio (OmniVoice)</span> &bull; Đang phát đoạn ${targetIdx + 1}/${leafElements.length} (${pct}%) &bull; Chương ${chapterId}`;
            }
          }
        };

        audioEl.onended = () => {
          if (chapterId < 114) {
            const nextId = chapterId + 1;
            const isModalOpen = !document.getElementById('portal-utility-modal')?.classList.contains('hidden');
            if (isModalOpen) {
              this.openTklkChapter(nextId, true);
            } else {
              this.renderSurveyChapter(nextId, true);
            }
            return;
          }
          this.tklkAudioActive = false;
          this.stopSurveyAudioNarration();
          this.showToast('Đã phát xong toàn bộ chương Lược Khảo!', 'success');
        };

        audioEl.onerror = () => {
          console.warn('Audio element error, falling back to Web Speech API');
          this.startSurveyWebSpeech(contentSelector, statusElId, playPauseBtnId, voiceMode, startIndex);
        };

        audioEl.play().catch(e => {
          console.warn('Auto-play blocked or error:', e);
          this.startSurveyWebSpeech(contentSelector, statusElId, playPauseBtnId, voiceMode, startIndex);
        });
        return;
      }
    }

    // 2. Mở chương nào cũng đọc được ngay lập tức qua Web Speech API (ưu tiên giọng nam trầm)
    this.startSurveyWebSpeech(contentSelector, statusElId, playPauseBtnId, voiceMode, startIndex);
  }

  playSurveyAudioFromElement(targetEl, contentSelector, statusElId, playPauseBtnId) {
    if (!targetEl) return;
    const contentEl = document.querySelector(contentSelector);
    if (!contentEl) return;

    const rawElements = Array.from(contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote'));
    const leafElements = rawElements.filter(el => !el.querySelector('p, h1, h2, h3, h4, h5, li, blockquote') && (el.innerText || '').trim().length > 5);

    let foundIdx = leafElements.indexOf(targetEl);
    if (foundIdx === -1) {
      // Find closest matching element
      foundIdx = leafElements.findIndex(el => el.contains(targetEl) || targetEl.contains(el));
    }
    if (foundIdx === -1) foundIdx = 0;

    // Show audio bar if hidden
    const audioBar = document.getElementById('survey-audio-player-bar');
    if (audioBar && contentSelector === '#survey-chapter-body') audioBar.style.display = 'block';
    const modalBar = document.getElementById('tklk-modal-audio-bar');
    if (modalBar && contentSelector === '#tklk-reader-content') modalBar.style.display = 'block';

    if (this.surveyAudioState && this.surveyAudioState.isPlaying) {
      if (this.surveyAudioState.isMediaElement && this.surveyAudioState.audioEl) {
        // Nhảy vị trí trực tiếp trong MP3 phòng thu
        const rawElements = Array.from(contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote'));
        const leafElements = rawElements.filter(el => !el.querySelector('p, h1, h2, h3, h4, h5, li, blockquote') && (el.innerText || '').trim().length > 5);
        if (leafElements.length > 0 && this.surveyAudioState.audioEl.duration) {
          const targetTime = (foundIdx / leafElements.length) * this.surveyAudioState.audioEl.duration;
          try {
            this.surveyAudioState.audioEl.currentTime = targetTime;
            this.surveyAudioState.audioEl.play().catch(e => console.warn(e));
          } catch(e) {}
        }
        return;
      }
      if (!this.surveyAudioState.isMediaElement) {
        soulfulTTSEngine.stop();
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        this.surveyAudioState.currentIndex = foundIdx;
        this.surveyAudioState.isPaused = false;
        const ppBtn = document.getElementById(playPauseBtnId);
        if (ppBtn) ppBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
        this.updateSurveyAudioBtnState(true);
        this.speakSurveyParagraph();
        return;
      }
    }
    this.startSurveyAudioNarration(contentSelector, statusElId, playPauseBtnId, foundIdx);
  }

  startSurveyWebSpeech(contentSelector, statusElId, playPauseBtnId, voiceMode = 'alden', startIndex = 0) {
    const contentEl = document.querySelector(contentSelector);
    if (!contentEl) return;

    if (typeof Audio === 'undefined' && !window.speechSynthesis) {
      this.showToast('Trình duyệt của bạn không hỗ trợ tính năng phát âm thanh.', 'warning');
      return;
    }

    // Trích xuất các đoạn văn bản - CHỈ CHỌN CÁC PHẦN TỬ NỘI DUNG LÁ (p, h1-h5, li, blockquote). TUYỆT ĐỐI KHÔNG CHỌN div!
    const rawElements = Array.from(contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote'));
    const paragraphs = [];

    for (const el of rawElements) {
      // Bỏ qua nếu phần tử chứa phần tử con dạng block khác
      if (el.querySelector('p, h1, h2, h3, h4, h5, li, blockquote')) continue;
      const text = (el.innerText || '').trim();
      if (text.length > 5 && !text.startsWith('http') && !text.includes('Courtesy of')) {
        paragraphs.push({ el, text });
      }
    }

    if (paragraphs.length === 0) {
      this.showToast('Không tìm thấy nội dung văn bản để đọc.', 'warning');
      return;
    }

    const validIndex = Math.min(Math.max(0, startIndex), paragraphs.length - 1);

    this.surveyAudioState = {
      isPlaying: true,
      isPaused: false,
      isMediaElement: false,
      paragraphs,
      currentIndex: validIndex,
      speed: this.surveyAudioSpeed || 1.0,
      voiceMode,
      contentSelector,
      statusElId,
      playPauseBtnId
    };

    const ppBtn = document.getElementById(playPauseBtnId);
    if (ppBtn) ppBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
    this.updateSurveyAudioBtnState(true);

    this.speakSurveyParagraph();
  }

  speakSurveyParagraph() {
    if (!this.surveyAudioState || !this.surveyAudioState.isPlaying || this.surveyAudioState.isPaused) return;

    const { paragraphs, currentIndex, statusElId, voiceMode } = this.surveyAudioState;
    if (currentIndex >= paragraphs.length) {
      const curChId = this.currentTklkChapterId || this.activeSurveyChapterId || 1;
      if (curChId < 114) {
        const nextId = curChId + 1;
        this.showToast(`Đã đọc xong! Đang chuyển tiếp sang Chương ${nextId}...`, 'info');
        const isModalOpen = !document.getElementById('portal-utility-modal')?.classList.contains('hidden');
        if (isModalOpen) {
          this.openTklkChapter(nextId, true);
        } else {
          this.renderSurveyChapter(nextId, true);
        }
        return;
      }
      this.tklkAudioActive = false;
      this.stopSurveyAudioNarration();
      this.showToast('Đã đọc xong toàn bộ chương Lược Khảo!', 'success');
      return;
    }

    const currentItem = paragraphs[currentIndex];
    document.querySelectorAll('.tklk-paragraph-reading').forEach(el => el.classList.remove('tklk-paragraph-reading'));
    if (currentItem.el) {
      currentItem.el.classList.add('tklk-paragraph-reading');
      currentItem.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const stEl = document.getElementById(statusElId);
    const profile = getVoiceProfile(voiceMode);
    const pct = Math.round(((currentIndex + 1) / paragraphs.length) * 100);
    const updateStatus = (modeTag = '') => {
      if (!stEl) return;
      const engineTag = modeTag === 'neural' ? ' • Neural HD + Studio EQ' : (modeTag === 'webspeech' ? ' • Trình duyệt' : '');
      stEl.innerHTML = `<span style="color:var(--accent-gold); font-weight:700;"><i class="fa-solid fa-volume-high"></i> Đang đọc đoạn ${currentIndex + 1}/${paragraphs.length} (${pct}%)</span> &bull; ${profile.statusLabel}${engineTag} &bull; Nhấp đoạn bất kỳ để đọc từ đó`;
    };
    updateStatus();

    const spokenText = this.normalizeBibleAudioText(currentItem.text);
    const tagName = currentItem.el ? currentItem.el.tagName : 'P';
    const phrases = segmentParagraphIntoSoulfulPhrases(spokenText, tagName);

    // Prepare lookahead phrases from next paragraph for gapless neural pre-fetching
    const nextItem = paragraphs[currentIndex + 1];
    const nextPhrases = nextItem
      ? segmentParagraphIntoSoulfulPhrases(this.normalizeBibleAudioText(nextItem.text), nextItem.el ? nextItem.el.tagName : 'P')
      : [];

    const baseSpeed = this.surveyAudioState.speed || 1.0;

    // Preserved Web Speech API expressive pitch contract (utterance.pitch = 0.96; for Hoài My fallback inside soulfulTTSEngine)
    if (soulfulTTSEngine && phrases.length > 0) {
      soulfulTTSEngine.speakPhrases({
        phrases,
        voiceId: voiceMode,
        speed: baseSpeed,
        nextParagraphPhrases: nextPhrases,
        onEngineMode: (mode) => updateStatus(mode),
        onFinished: () => {
          if (!this.tklkAudioActive || !this.surveyAudioState || !this.surveyAudioState.isPlaying || this.surveyAudioState.isPaused) {
            return;
          }
          this.surveyAudioState.currentIndex++;
          this.speakSurveyParagraph();
        }
      });
      return;
    }

    // Legacy safety fallback
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = 'vi-VN';
    if (voiceMode === 'hoaimy') {
      utterance.pitch = 0.96;
      utterance.rate = Math.max(0.7, baseSpeed * 0.94);
    } else {
      utterance.pitch = 0.88;
      utterance.rate = Math.max(0.7, baseSpeed * 0.96);
    }
    utterance.onend = () => {
      if (!this.tklkAudioActive || !this.surveyAudioState || !this.surveyAudioState.isPlaying || this.surveyAudioState.isPaused) return;
      this.surveyAudioState.currentIndex++;
      this.speakSurveyParagraph();
    };
    utterance.onerror = (err) => {
      if (err && (err.error === 'canceled' || err.error === 'interrupted')) return;
      console.warn('Survey audio fallback error:', err);
    };
    window.speechSynthesis.speak(utterance);
  }

  stopSurveyAudioNarration() {
    this.tklkAudioActive = false;
    soulfulTTSEngine.stop();
    if (this.surveyAudioState) {
      this.surveyAudioState.isPlaying = false;
      this.surveyAudioState.isPaused = false;
      const ppBtn = document.getElementById(this.surveyAudioState.playPauseBtnId);
      if (ppBtn) ppBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
      const stEl = document.getElementById(this.surveyAudioState.statusElId);
      if (stEl) stEl.textContent = 'Đã dừng đọc âm thanh';
    }

    const mediaEl = document.getElementById('survey-audio-media-element');
    if (mediaEl) {
      try {
        mediaEl.pause();
        mediaEl.currentTime = 0;
      } catch(e) {}
    }
    if (this.surveyAudioState && this.surveyAudioState.isMediaElement && this.surveyAudioState.audioEl) {
      try {
        this.surveyAudioState.audioEl.pause();
        this.surveyAudioState.audioEl.currentTime = 0;
      } catch(e) {}
    }
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch(e) {}
    }
    document.querySelectorAll('.tklk-paragraph-reading').forEach(el => el.classList.remove('tklk-paragraph-reading'));
    this.updateSurveyAudioBtnState(false);
  }

  // ==========================================================================
  // MODAL NHẢY NHANH ĐẾN CHƯƠNG THÁNH KINH LƯỢC KHẢO (1 - 114)
  // ==========================================================================

  async openTklkChapterJumpModal(currentChapterId = 1) {
    const modal = document.getElementById('tklk-chapter-jump-modal');
    if (!modal) return;

    modal.classList.remove('hidden');

    // Nạp danh mục nếu chưa có
    if (!this.tklkIndex || this.tklkIndex.length === 0) {
      try {
        const resp = await fetch('data/tklk/tklk-index.json');
        if (resp.ok) this.tklkIndex = await resp.json();
      } catch (e) {
        console.warn('Error loading tklkIndex in jump modal:', e);
      }
    }

    const grid = document.getElementById('tklk-jump-grid-container');
    const searchInput = document.getElementById('tklk-jump-search-input');
    const numInput = document.getElementById('tklk-quick-num-input');
    const numGoBtn = document.getElementById('btn-tklk-quick-num-go');
    let activeCat = 'all';

    if (numInput) {
      numInput.value = '';
      setTimeout(() => numInput.focus(), 80);
    }
    if (searchInput) searchInput.value = '';

    const renderGrid = (filterText = '', category = 'all') => {
      if (!grid) return;
      const q = (filterText || '').trim().toLowerCase();
      const filtered = (this.tklkIndex || []).filter(item => {
        const matchCat = category === 'all' || item.category === category;
        const matchText = !q || String(item.id).includes(q) || item.title.toLowerCase().includes(q) || (item.category_name || '').toLowerCase().includes(q);
        return matchCat && matchText;
      });

      if (filtered.length === 0) {
        grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: var(--text-muted);">Không tìm thấy chương nào phù hợp</div>';
        return;
      }

      grid.innerHTML = filtered.map(item => `
        <button type="button" class="tklk-jump-item-btn ${item.id === currentChapterId ? 'tklk-jump-item-active' : ''}" data-chapter="${item.id}">
          <div style="display: flex; align-items: center; justify-content: space-between;">
            <span style="font-weight: 700; color: var(--accent-gold);">Chương ${item.id}</span>
            <span style="font-size: 0.72rem; color: var(--text-muted);">${item.category_name || ''}</span>
          </div>
          <div style="font-size: 0.88rem; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            ${item.title}
          </div>
        </button>
      `).join('');

      grid.querySelectorAll('.tklk-jump-item-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const chId = parseInt(btn.dataset.chapter, 10);
          if (chId) {
            modal.classList.add('hidden');
            const isAudioActive = Boolean(this.tklkAudioActive || (this.surveyAudioState && this.surveyAudioState.isPlaying));
            this.stopSurveyAudioNarration();
            const isModalOpen = !document.getElementById('portal-utility-modal')?.classList.contains('hidden');
            if (isModalOpen) {
              this.openTklkChapter(chId, isAudioActive);
            } else {
              this.renderSurveyChapter(chId, isAudioActive);
            }
          }
        });
      });
    };

    renderGrid('', activeCat);

    // Xử lý nút Đi Đến & phím Enter trên ô nhập số
    const handleNumGo = () => {
      const val = parseInt(numInput?.value, 10);
      if (val >= 1 && val <= 114) {
        modal.classList.add('hidden');
        const isAudioActive = Boolean(this.tklkAudioActive || (this.surveyAudioState && this.surveyAudioState.isPlaying));
        this.stopSurveyAudioNarration();
        const isModalOpen = !document.getElementById('portal-utility-modal')?.classList.contains('hidden');
        if (isModalOpen) {
          this.openTklkChapter(val, isAudioActive);
        } else {
          this.renderSurveyChapter(val, isAudioActive);
        }
      } else {
        this.showToast('Vui lòng nhập số chương từ 1 đến 114', 'warning');
      }
    };

    numGoBtn?.replaceWith(numGoBtn.cloneNode(true));
    document.getElementById('btn-tklk-quick-num-go')?.addEventListener('click', handleNumGo);

    numInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleNumGo();
      }
    });

    // Tìm kiếm tức thì
    searchInput?.addEventListener('input', (e) => {
      renderGrid(e.target.value, activeCat);
    });

    // Lọc theo danh mục
    const catPills = document.querySelectorAll('#tklk-jump-cat-pills .survey-cat-pill');
    catPills.forEach(pill => {
      pill.addEventListener('click', () => {
        catPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        activeCat = pill.dataset.cat || 'all';
        renderGrid(searchInput ? searchInput.value : '', activeCat);
      });
    });

    // Nút đóng modal
    document.getElementById('btn-close-tklk-jump')?.addEventListener('click', () => {
      modal.classList.add('hidden');
    });
  }

    async renderUtilitySurvey(activeFilter = 'all', chapterId = null) {
    this.tklkActiveFilter = activeFilter;
    if (chapterId !== null) {
      return this.openTklkChapter(chapterId);
    }

    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    const titleEl = document.getElementById('portal-utility-title');
    const subEl = document.getElementById('portal-utility-subtitle');
    if (!tabsContainer || !bodyContainer) return;

    if (titleEl) {
      titleEl.innerHTML = '<i class="fa-solid fa-book-bookmark" style="color: var(--accent-gold);"></i> Thánh Kinh Lược Khảo (Halley\'s Bible Handbook)';
    }
    if (subEl) {
      subEl.textContent = 'Khảo cứu 114 chương: Bối cảnh lịch sử, khảo cổ học, lịch sử hội thánh & lược khảo 66 sách Thánh Kinh';
    }

    // Load index if not loaded
    if (!this.tklkIndex || this.tklkIndex.length === 0) {
      bodyContainer.innerHTML = `
        <div style="text-align: center; padding: 3rem;">
          <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent-gold);"></i>
          <p style="margin-top: 1rem; color: var(--text-muted);">Đang tải dữ liệu Thánh Kinh Lược Khảo (114 chương)...</p>
        </div>
      `;
      try {
        const resp = await fetch('data/tklk/tklk-index.json');
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        this.tklkIndex = await resp.json();
      } catch (err) {
        console.error('Lỗi tải tklk-index.json:', err);
        bodyContainer.innerHTML = `
          <div style="text-align: center; padding: 2rem; color: var(--accent-danger);">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem;"></i>
            <p style="margin-top: 0.75rem;">Không thể tải dữ liệu Thánh Kinh Lược Khảo. Vui lòng thử lại sau.</p>
          </div>
        `;
        return;
      }
    }

    const categories = [
      { id: 'all', label: 'Tất Cả (114)' },
      { id: 'ot', label: 'Cựu Ước: 38 chương (39 sách)' },
      { id: 'nt', label: 'Tân Ước (27)' },
      { id: 'church_history', label: 'Lịch Sử Hội Thánh (21)' },
      { id: 'christian_life', label: 'Đời Sống Đức Tin (14)' },
      { id: 'intertestament', label: 'Giữa 2 Giao Ước (6)' },
      { id: 'canon', label: 'Bản Văn & Khảo Cổ (5)' },
      { id: 'intro', label: 'Lời Mở Đầu (3)' }
    ];

    tabsContainer.innerHTML = categories.map(cat => `
      <button type="button" class="portal-utility-tab-btn ${cat.id === activeFilter ? 'active' : ''}" data-tklk-filter="${cat.id}">
        ${cat.label}
      </button>
    `).join('');

    tabsContainer.querySelectorAll('.portal-utility-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.tklkFilter;
        this.renderUtilitySurvey(f);
      });
    });

    bodyContainer.innerHTML = `
      <div class="tklk-simple-toc-wrapper" style="padding: 0.5rem 0.75rem 2rem;">
        <div class="tklk-simple-search-wrap" style="margin-bottom: 1.25rem;">
          <i class="fa-solid fa-magnifying-glass tklk-simple-search-icon"></i>
          <input type="text" class="tklk-simple-search-input" id="tklk-search-input" placeholder="Tìm kiếm chương (ví dụ: Sáng-Thế Ký, Ma-thi-ơ)..." autocomplete="off">
        </div>
        <ol class="tklk-simple-list" id="tklk-simple-list" style="columns: 2; column-gap: 2.5rem;"></ol>
      </div>
    `;

    const searchInput = bodyContainer.querySelector('#tklk-search-input');
    const listContainer = bodyContainer.querySelector('#tklk-simple-list');

    const updateList = (kw = '') => {
      if (!listContainer) return;
      const normalize = str => (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const rawKw = (kw || '').trim().toLowerCase();
      const normKw = normalize(rawKw);

      const filtered = (this.tklkIndex || []).filter(item => {
        if (activeFilter !== 'all' && item.category !== activeFilter) return false;
        if (!rawKw) return true;
        const tLower = (item.title || '').toLowerCase();
        const sLower = (item.summary || '').toLowerCase();
        const idStr = String(item.id);
        const bStr = (item.book_id || '').toLowerCase();
        if (tLower.includes(rawKw) || sLower.includes(rawKw) || idStr === rawKw || bStr.includes(rawKw)) {
          return true;
        }
        return normalize(item.title).includes(normKw) || normalize(item.summary).includes(normKw);
      });

      if (filtered.length === 0) {
        listContainer.innerHTML = `<li style="list-style: none; color: var(--text-muted); padding: 1.5rem 0; text-align: center;">Không tìm thấy chương nào phù hợp với từ khóa "<strong>${kw}</strong>".</li>`;
        return;
      }

      listContainer.innerHTML = filtered.map(item => `
        <li class="tklk-simple-item" value="${item.id}">
          <a href="javascript:void(0)" class="tklk-simple-link" data-chapter="${item.id}">${item.title}</a>
        </li>
      `).join('');

      listContainer.querySelectorAll('.tklk-simple-link').forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const chId = parseInt(link.dataset.chapter, 10);
          if (chId) this.openTklkChapter(chId);
        });
      });
    };

    searchInput?.addEventListener('input', (e) => {
      updateList(e.target.value);
    });

    updateList('');
  }

  updateTklkDirectoryList(activeFilter, keyword, gridContainer) {
    if (!gridContainer || !this.tklkIndex) return;

    const normalize = str => (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const rawKw = (keyword || '').trim().toLowerCase();
    const normKw = normalize(rawKw);

    const filtered = this.tklkIndex.filter(item => {
      // Category match
      if (activeFilter !== 'all' && item.category !== activeFilter) {
        return false;
      }
      // Keyword match
      if (!rawKw) return true;
      const tLower = (item.title || '').toLowerCase();
      const sLower = (item.summary || '').toLowerCase();
      const cLower = (item.category_name || '').toLowerCase();
      const idStr = String(item.id);
      const bStr = (item.book_id || '').toLowerCase();

      if (tLower.includes(rawKw) || sLower.includes(rawKw) || cLower.includes(rawKw) || idStr === rawKw || bStr.includes(rawKw)) {
        return true;
      }
      return normalize(item.title).includes(normKw) || normalize(item.summary).includes(normKw);
    });

    if (filtered.length === 0) {
      gridContainer.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2.5rem; color: var(--text-muted);">
          <i class="fa-solid fa-magnifying-glass" style="font-size: 1.8rem; margin-bottom: 0.5rem; opacity: 0.5;"></i>
          <p>Không tìm thấy chương nào phù hợp với từ khóa "<strong>${keyword}</strong>".</p>
        </div>
      `;
      return;
    }

    gridContainer.innerHTML = filtered.map(item => `
      <div class="tklk-card animate-fade-in" data-chapter-id="${item.id}">
        <div>
          <div class="tklk-card-header">
            <span class="badge" style="background: rgba(212,175,55,0.15); color: var(--accent-gold); font-size: 0.72rem; font-weight: 700; padding: 2px 8px;">
              ${item.category_name}
            </span>
            <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">
              Chương ${item.id}
            </span>
          </div>
          <div class="tklk-card-title">${item.title}</div>
          <div class="tklk-card-summary">${item.summary || ''}</div>
        </div>
        <div class="tklk-card-footer">
          <div class="tklk-card-meta">
            <span><i class="fa-solid fa-file-lines"></i> ${(item.word_count || 0).toLocaleString()} từ</span>
            <span><i class="fa-solid fa-clock"></i> ~${Math.ceil((item.word_count || 500) / 250)} phút</span>
          </div>
          <div class="tklk-card-actions">
            <button type="button" class="utility-action-btn btn-read-tklk" data-chapter="${item.id}" style="flex: 1; text-align: center; justify-content: center; font-weight: 600;">
              <i class="fa-solid fa-book-open"></i> Đọc Lược Khảo
            </button>
            ${item.book_id ? `
              <button type="button" class="utility-action-btn btn-tklk-bible-link" data-book="${item.book_id}" title="Mở bản văn Kinh Thánh tương ứng" style="flex: 0 0 auto; padding: 0.35rem 0.65rem;">
                <i class="fa-solid fa-bible"></i> Kinh Thánh
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `).join('');

    // Attach click handlers (Click anywhere on card or button to read)
    gridContainer.querySelectorAll('.tklk-card').forEach(card => {
      card.style.cursor = 'pointer';
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-tklk-bible-link')) return;
        const chId = parseInt(card.dataset.chapterId, 10);
        if (chId) this.openTklkChapter(chId);
      });
    });

    gridContainer.querySelectorAll('.btn-read-tklk').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const chId = parseInt(btn.dataset.chapter, 10);
        this.openTklkChapter(chId);
      });
    });

    gridContainer.querySelectorAll('.btn-tklk-bible-link').forEach(btn => {
      btn.addEventListener('click', () => {
        const bookId = btn.dataset.book;
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.navigateToPassage(bookId, 1, 1, { stayInPortal: true });
      });
    });
  }

  async openTklkChapter(chapterId, autoPlay = false) {
    const id = parseInt(chapterId, 10);
    if (isNaN(id) || id < 1 || id > 114) return;

    this.currentTklkChapterId = id;
    this.activeSurveyChapterId = id;
    if (autoPlay) this.tklkAudioActive = true;

    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    const titleEl = document.getElementById('portal-utility-title');
    const subEl = document.getElementById('portal-utility-subtitle');
    if (!tabsContainer || !bodyContainer) return;

    // Retrieve meta from index
    let meta = (this.tklkIndex || []).find(x => x.id === id);
    if (!meta) {
      meta = { id, title: `Chương ${id}`, category_name: 'Lược Khảo', word_count: 0 };
    }

    if (titleEl) {
      titleEl.innerHTML = `<i class="fa-solid fa-book-bookmark" style="color: var(--accent-gold);"></i> ${meta.title} <span style="font-size: 0.82rem; font-weight: normal; color: var(--text-muted);">(Chương ${id}/114)</span>`;
    }
    if (subEl) {
      subEl.innerHTML = `Thánh Kinh Lược Khảo • <span style="color: var(--accent-gold); font-weight: 600;">${meta.category_name}</span> • ${(meta.word_count || 0).toLocaleString()} từ • ~${Math.ceil((meta.word_count || 500) / 250)} phút đọc`;
    }

    // Set up Streamlined 1-Row Reader Toolbar in tabsContainer
    tabsContainer.innerHTML = `
      <div class="tklk-reader-toolbar">
        <div style="display: flex; align-items: center; gap: 3px; flex-shrink: 0;">
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-back" title="Mục lục 114 chương">
            <i class="fa-solid fa-list-ul"></i> Mục Lục
          </button>
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-prev" ${id <= 1 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''} title="Chương trước">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
          <button type="button" class="portal-utility-tab-btn tklk-chapter-jump-btn" id="btn-tklk-chapter-jump" title="Bấm để nhảy nhanh đến chương bất kỳ (1 - 114)" style="font-weight: 700; color: var(--accent-gold); background: rgba(212,175,55,0.1); border: 1px dashed rgba(212,175,55,0.45); cursor: pointer;">
            <i class="fa-solid fa-bookmark"></i> Ch. ${id} / 114 ▾
          </button>
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-next" ${id >= 114 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''} title="Chương sau">
            <i class="fa-solid fa-chevron-right"></i>
          </button>
        </div>

        <div style="display: flex; align-items: center; gap: 3px; margin-left: auto; flex-shrink: 0;">
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-audio" style="color: var(--accent-gold); font-weight: 700; border-color: rgba(212,175,55,0.4);" title="Nghe đọc âm thanh">
            <i class="fa-solid fa-volume-high"></i> <span id="tklk-audio-btn-text">Nghe Đọc</span>
          </button>
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-zoom-out" title="Giảm cỡ chữ" style="padding: 0.22rem 0.4rem; font-size: 0.78rem;">
            A-
          </button>
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-zoom-in" title="Tăng cỡ chữ" style="padding: 0.22rem 0.4rem; font-size: 0.78rem;">
            A+
          </button>
          ${meta.book_id ? `
            <button type="button" class="portal-utility-tab-btn" id="btn-tklk-goto-bible" data-book="${meta.book_id}" style="color: var(--accent-gold); font-weight: 600; border-color: rgba(212,175,55,0.4);" title="Đọc sách này trong Kinh Thánh">
              <i class="fa-solid fa-bible"></i> Bản Văn
            </button>
          ` : ''}
          <button type="button" class="portal-utility-tab-btn" id="btn-tklk-copy" title="Sao chép văn bản chương">
            <i class="fa-solid fa-copy"></i>
          </button>
        </div>
      </div>
    `;

    // Connect Toolbar buttons
    tabsContainer.querySelector('#btn-tklk-back')?.addEventListener('click', () => {
      this.renderUtilitySurvey(this.tklkActiveFilter || 'all');
    });

    const triggerModalPrev = () => {
      if (id > 1) {
        const isAudioActive = Boolean(this.tklkAudioActive || (this.surveyAudioState && this.surveyAudioState.isPlaying));
        this.stopSurveyAudioNarration();
        this.openTklkChapter(id - 1, isAudioActive);
      }
    };
    const triggerModalNext = () => {
      if (id < 114) {
        const isAudioActive = Boolean(this.tklkAudioActive || (this.surveyAudioState && this.surveyAudioState.isPlaying));
        this.stopSurveyAudioNarration();
        this.openTklkChapter(id + 1, isAudioActive);
      }
    };

    tabsContainer.querySelector('#btn-tklk-prev')?.addEventListener('click', triggerModalPrev);
    tabsContainer.querySelector('#btn-tklk-next')?.addEventListener('click', triggerModalNext);

    tabsContainer.querySelector('#btn-tklk-chapter-jump')?.addEventListener('click', () => {
      this.openTklkChapterJumpModal(id);
    });

    tabsContainer.querySelector('#btn-tklk-zoom-out')?.addEventListener('click', () => {
      this.tklkFontSize = Math.max(13, (this.tklkFontSize || 16) - 1);
      const contentEl = document.getElementById('tklk-reader-content');
      if (contentEl) contentEl.style.fontSize = this.tklkFontSize + 'px';
      try { localStorage.setItem('tklk_font_size', String(this.tklkFontSize)); } catch(e) {}
    });

    tabsContainer.querySelector('#btn-tklk-zoom-in')?.addEventListener('click', () => {
      this.tklkFontSize = Math.min(26, (this.tklkFontSize || 16) + 1);
      const contentEl = document.getElementById('tklk-reader-content');
      if (contentEl) contentEl.style.fontSize = this.tklkFontSize + 'px';
      try { localStorage.setItem('tklk_font_size', String(this.tklkFontSize)); } catch(e) {}
    });

    tabsContainer.querySelector('#btn-tklk-goto-bible')?.addEventListener('click', () => {
      if (meta.book_id) {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.navigateToPassage(meta.book_id, 1, 1, { stayInPortal: true });
      }
    });

    // Loading body container
    bodyContainer.innerHTML = `
      <div style="text-align: center; padding: 2.5rem 1rem;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 1.8rem; color: var(--accent-gold);"></i>
        <p style="margin-top: 0.75rem; color: var(--text-muted); font-size: 0.9rem;">Đang nạp Chương ${id}: ${meta.title}...</p>
      </div>
    `;

    // Fetch chapter content (with memory cache)
    this.tklkChapterCache = this.tklkChapterCache || {};
    let chapterData = this.tklkChapterCache[id];

    if (!chapterData) {
      try {
        const resp = await fetch(`data/tklk/chapters/${id}.json`);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        chapterData = await resp.json();
        this.tklkChapterCache[id] = chapterData;
      } catch (err) {
        console.error(`Lỗi tải chapter ${id}:`, err);
        bodyContainer.innerHTML = `
          <div style="text-align: center; padding: 2rem; color: var(--accent-danger);">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem;"></i>
            <p style="margin-top: 0.75rem;">Không thể tải nội dung chương này. Vui lòng thử lại.</p>
            <button type="button" class="btn-primary" id="btn-tklk-retry" style="margin-top: 1rem;">
              <i class="fa-solid fa-rotate-right"></i> Thử Lại
            </button>
          </div>
        `;
        bodyContainer.querySelector('#btn-tklk-retry')?.addEventListener('click', () => {
          this.openTklkChapter(id);
        });
        return;
      }
    }

    if (!this.tklkFontSize) {
      try {
        const saved = parseInt(localStorage.getItem('tklk_font_size'), 10);
        if (saved && saved >= 13 && saved <= 26) this.tklkFontSize = saved;
        else this.tklkFontSize = 16;
      } catch(e) {
        this.tklkFontSize = 16;
      }
    }

    const savedVoice = this.tklkVoiceMode || localStorage.getItem('tklk_voice_mode') || 'alden';
    this.tklkVoiceMode = savedVoice;

    // Ultra-Compact Reader View: No repetitive title banners, text starts immediately!
    bodyContainer.innerHTML = `
      <div class="tklk-reader-view animate-fade-in" style="padding: 0.5rem 0.25rem;">
        <!-- Collapsible Slim Audio Bar inside Modal -->
        <div class="tklk-audio-player-bar animate-fade-in" id="tklk-modal-audio-bar" style="display: none; background: var(--bg-card); border: 1px solid var(--accent-gold); border-radius: 6px; padding: 0.4rem 0.75rem; margin-bottom: 0.75rem; box-shadow: 0 2px 10px rgba(0,0,0,0.15);">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem;">
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <button type="button" class="btn-primary" id="btn-tklk-modal-audio-play" style="width: 32px; height: 32px; min-width: 32px; max-width: 32px; border-radius: 50%; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 0.85rem; cursor: pointer; flex-shrink: 0;" title="Phát / Tạm dừng">
                <i class="fa-solid fa-play"></i>
              </button>
              <button type="button" id="btn-tklk-modal-audio-stop" style="width: 32px; height: 32px; min-width: 32px; max-width: 32px; border-radius: 50%; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 0.8rem; cursor: pointer; background: rgba(255,255,255,0.08); border: 1px solid var(--border-subtle); color: var(--text-primary); flex-shrink: 0;" title="Dừng đọc">
                <i class="fa-solid fa-stop"></i>
              </button>
              <div>
                <div style="font-weight: 700; color: var(--accent-gold); font-size: 0.82rem; display: flex; align-items: center; gap: 0.35rem;">
                  <i class="fa-solid fa-headphones"></i> Sách Nói: <span>${chapterData.title || meta.title}</span>
                </div>
                <div style="font-size: 0.74rem; color: var(--text-muted);" id="tklk-modal-audio-status">
                  Bấm Phát để nghe • Nhấp đoạn bất kỳ để đọc từ đó
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 0.4rem; margin-left: auto; flex-wrap: wrap;">
              <select id="tklk-modal-voice-mode" class="portal-select" style="padding: 0.2rem 0.4rem; font-size: 0.78rem; border-radius: 4px; background: var(--bg-card); color: var(--text-primary); border: 1px solid var(--border-subtle);">
                <option value="alden" ${savedVoice === 'alden' ? 'selected' : ''}>🎙️ Giọng ALDEN Studio</option>
                <option value="namminh" ${savedVoice === 'namminh' ? 'selected' : ''}>🔊 Giọng Nam Trầm (Nam Minh)</option>
                <option value="hoaimy" ${savedVoice === 'hoaimy' ? 'selected' : ''}>🌸 Giọng Nữ (Hoài My)</option>
                <option value="hoaimy_soft" ${savedVoice === 'hoaimy_soft' ? 'selected' : ''}>🕯️ Nữ Tĩnh Nguyện</option>
              </select>
              <select id="tklk-modal-audio-speed" class="portal-select" style="padding: 0.2rem 0.35rem; font-size: 0.78rem; border-radius: 4px;">
                <option value="0.8">0.8x</option>
                <option value="1.0" selected>1.0x</option>
                <option value="1.2">1.2x</option>
                <option value="1.5">1.5x</option>
              </select>
              <button type="button" class="btn-secondary" id="btn-tklk-modal-audio-close" style="padding: 0.2rem 0.45rem; font-size: 0.8rem;" title="Đóng thanh nghe">&times;</button>
            </div>
          </div>
        </div>

        <!-- Clean Reader Content directly at the top -->
        <div class="tklk-reader-content" id="tklk-reader-content" style="font-size: ${this.tklkFontSize}px; line-height: 1.85;">
          ${(chapterData.content_html || '').replace(/\u00d0/g, 'Đ').replace(/\u00f0/g, 'đ')}
        </div>

        <!-- Single Quiet Source Credit at Bottom -->
        <div style="font-size: 0.76rem; color: var(--text-muted); margin-top: 1.5rem; padding-top: 0.75rem; border-top: 1px solid var(--border-subtle); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem;">
          <span><i class="fa-solid fa-feather-pointed"></i> Thánh Kinh Lược Khảo • Dr. Henry H. Halley</span>
          <span>Chương ${id}/114 • ${(chapterData.word_count || meta.word_count || 0).toLocaleString()} từ</span>
        </div>

        <!-- Streamlined Footer Navigation -->
        <div class="tklk-reader-footer-nav" style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-top: 1rem; padding-top: 0.75rem;">
          <button type="button" class="btn-secondary" id="btn-tklk-footer-prev" ${id <= 1 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''} style="padding: 0.35rem 0.75rem; font-size: 0.82rem;">
            <i class="fa-solid fa-chevron-left"></i> Chương ${id - 1}
          </button>
          <button type="button" class="btn-secondary tklk-chapter-jump-btn" id="btn-tklk-footer-jump" style="color: var(--accent-gold); font-weight: 700; border: 1px dashed rgba(212,175,55,0.45); padding: 0.35rem 0.75rem; font-size: 0.82rem;">
            <i class="fa-solid fa-bookmark"></i> Nhảy Chương ▾
          </button>
          <button type="button" class="btn-primary" id="btn-tklk-footer-back" style="padding: 0.35rem 0.75rem; font-size: 0.82rem;">
            <i class="fa-solid fa-list-ul"></i> Mục Lục
          </button>
          <button type="button" class="btn-secondary" id="btn-tklk-footer-top" title="Cuộn lên đầu trang" style="padding: 0.35rem 0.75rem; font-size: 0.82rem;">
            <i class="fa-solid fa-arrow-up"></i> Đầu trang
          </button>
          <button type="button" class="btn-secondary" id="btn-tklk-footer-next" ${id >= 114 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''} style="padding: 0.35rem 0.75rem; font-size: 0.82rem;">
            Chương ${id + 1} <i class="fa-solid fa-chevron-right"></i>
          </button>
        </div>
      </div>
    `;

    // Scroll to top of reader
    bodyContainer.scrollTop = 0;

    // Connect footer buttons
    bodyContainer.querySelector('#btn-tklk-footer-prev')?.addEventListener('click', triggerModalPrev);
    bodyContainer.querySelector('#btn-tklk-footer-jump')?.addEventListener('click', () => {
      this.openTklkChapterJumpModal(id);
    });
    bodyContainer.querySelector('#btn-tklk-footer-back')?.addEventListener('click', () => {
      this.renderUtilitySurvey(this.tklkActiveFilter || 'all');
    });
    bodyContainer.querySelector('#btn-tklk-footer-top')?.addEventListener('click', () => {
      bodyContainer.scrollTo({ top: 0, behavior: 'smooth' });
    });
    bodyContainer.querySelector('#btn-tklk-footer-next')?.addEventListener('click', triggerModalNext);

    // Wire Modal Audio Controls
    const modalAudioBar = bodyContainer.querySelector('#tklk-modal-audio-bar');
    const modalPlayBtn = bodyContainer.querySelector('#btn-tklk-modal-audio-play');
    const modalStopBtn = bodyContainer.querySelector('#btn-tklk-modal-audio-stop');
    const modalCloseBtn = bodyContainer.querySelector('#btn-tklk-modal-audio-close');
    const modalSpeedSel = bodyContainer.querySelector('#tklk-modal-audio-speed');
    const modalVoiceModeSel = bodyContainer.querySelector('#tklk-modal-voice-mode');

    modalPlayBtn?.addEventListener('click', () => {
      this.toggleSurveyAudioNarration('#tklk-reader-content', 'tklk-modal-audio-status', 'btn-tklk-modal-audio-play');
    });

    modalStopBtn?.addEventListener('click', () => {
      this.tklkAudioActive = false;
      this.stopSurveyAudioNarration();
    });

    modalCloseBtn?.addEventListener('click', () => {
      this.tklkAudioActive = false;
      this.stopSurveyAudioNarration();
      if (modalAudioBar) modalAudioBar.style.display = 'none';
    });

    if (autoPlay || this.tklkAudioActive) {
      this.tklkAudioActive = true;
      if (modalAudioBar) modalAudioBar.style.display = 'block';
      setTimeout(() => {
        this.startSurveyAudioNarration('#tklk-reader-content', 'tklk-modal-audio-status', 'btn-tklk-modal-audio-play', 0);
      }, 120);
    }

    modalSpeedSel?.addEventListener('change', (e) => {
      const spd = parseFloat(e.target.value) || 1.0;
      this.surveyAudioSpeed = spd;
      if (this.surveyAudioState) {
        this.surveyAudioState.speed = spd;
        if (this.surveyAudioState.isMediaElement && this.surveyAudioState.audioEl) {
          this.surveyAudioState.audioEl.playbackRate = spd;
        }
      }
    });

    modalVoiceModeSel?.addEventListener('change', (e) => {
      const chosenVoice = e.target.value;
      this.tklkVoiceMode = chosenVoice;
      try { localStorage.setItem('tklk_voice_mode', chosenVoice); } catch(err) {}
      this.syncSurveyVoiceUI(chosenVoice);
      const profile = getVoiceProfile(chosenVoice);
      this.showToast(`Đã chuyển sang ${profile.shortLabel}`, 'info');

      if (this.surveyAudioState && this.surveyAudioState.isPlaying) {
        const curIdx = this.surveyAudioState.currentIndex || 0;
        this.stopSurveyAudioNarration();
        this.tklkAudioActive = true;
        setTimeout(() => {
          this.startSurveyAudioNarration('#tklk-reader-content', 'tklk-modal-audio-status', 'btn-tklk-modal-audio-play', curIdx, chosenVoice);
        }, 120);
      } else {
        const stEl = document.getElementById('tklk-modal-audio-status');
        if (stEl) {
          stEl.innerHTML = `<span style="color:var(--accent-gold); font-weight:700;">${profile.badgeHtml}</span> &bull; Bấm Phát để nghe`;
        }
      }
    });

    tabsContainer.querySelector('#btn-tklk-audio')?.addEventListener('click', () => {
      if (modalAudioBar) {
        const isHidden = modalAudioBar.style.display === 'none';
        modalAudioBar.style.display = isHidden ? 'block' : 'none';
        if (isHidden) {
          this.tklkAudioActive = true;
          this.toggleSurveyAudioNarration('#tklk-reader-content', 'tklk-modal-audio-status', 'btn-tklk-modal-audio-play');
        } else {
          this.tklkAudioActive = false;
          this.stopSurveyAudioNarration();
        }
      } else {
        this.tklkAudioActive = true;
        this.toggleSurveyAudioNarration('#tklk-reader-content', 'portal-utility-subtitle', 'btn-tklk-audio');
      }
    });

    // Cho phép nhấp vào bất kỳ đoạn nào để bắt đầu nghe đọc từ đoạn đó
    const contentEl = bodyContainer.querySelector('#tklk-reader-content');
    if (contentEl) {
      const pElements = contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, li, blockquote');
      pElements.forEach(pEl => {
        if (pEl.querySelector('p, h1, h2, h3, h4, h5, li, blockquote')) return;
        pEl.style.cursor = 'pointer';
        pEl.setAttribute('title', 'Nhấp để nghe đọc từ đoạn này');
        pEl.addEventListener('click', (e) => {
          if (e.target.tagName === 'A') return;
          this.tklkAudioActive = true;
          if (modalAudioBar) modalAudioBar.style.display = 'block';
          this.playSurveyAudioFromElement(pEl, '#tklk-reader-content', 'tklk-modal-audio-status', 'btn-tklk-modal-audio-play');
        });
      });
    }

    // Wire Copy Button
    tabsContainer.querySelector('#btn-tklk-copy')?.addEventListener('click', () => {
      const cEl = document.getElementById('tklk-reader-content');
      const textToCopy = `${meta.title} - Thánh Kinh Lược Khảo

` + (cEl ? cEl.innerText : '');
      if (navigator.clipboard) {
        navigator.clipboard.writeText(textToCopy);
        this.showToast('Đã sao chép nội dung chương vào bộ nhớ tạm!', 'success');
      } else {
        this.showToast('Không thể truy cập bộ nhớ tạm!', 'warning');
      }
    });
  }

  renderUtilityStories() {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    tabsContainer.innerHTML = '';
    const stories = storage.getUtilityStories() || BIBLE_STORIES_DATA;
    const isAdmin = state.currentUserRole === 'admin';

    bodyContainer.innerHTML = `
      <div class="stories-grid">
        ${stories.map((s, idx) => `
          <div class="story-card">
            <div>
              <div class="story-card-title">
                <i class="fa-solid ${s.icon || 'fa-fire'}"></i> ${s.title}
              </div>
              <div style="font-size: 0.8rem; color: var(--accent-gold); margin: 0.25rem 0 0.65rem;">
                <i class="fa-solid fa-bookmark"></i> Địa chỉ: ${s.ref}
              </div>
              <div class="story-card-desc">${s.summary}</div>
            </div>
            <div>
              <div class="story-card-takeaway">
                <strong><i class="fa-solid fa-lightbulb"></i> Bài học đức tin:</strong> ${s.takeaway}
              </div>
              <div style="margin-top: 0.65rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.4rem;">
                <button type="button" class="btn-primary btn-read-story" data-book="${s.bookId || 'GEN'}" data-ch="${s.ch || 1}" style="padding: 0.35rem 0.85rem; font-size: 0.82rem;">
                  <i class="fa-solid fa-book-open"></i> Đọc Phân Đoạn Này
                </button>
                ${isAdmin ? `
                  <div class="utility-admin-item-actions" style="margin-top: 0; padding-top: 0; border-top: none;">
                    <button type="button" class="btn-utility-admin-edit" data-story-index="${idx}" title="Chỉnh sửa truyện tích">
                      <i class="fa-solid fa-pen-to-square"></i> Sửa
                    </button>
                    <button type="button" class="btn-utility-admin-delete" data-story-index="${idx}" title="Xóa truyện tích">
                      <i class="fa-solid fa-trash"></i> Xóa
                    </button>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      ${stories.length === 0 ? '<p style="text-align: center; color: var(--text-muted); padding: 2rem;">Chưa có truyện tích nào.</p>' : ''}
    `;

    bodyContainer.querySelectorAll('.btn-read-story').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10), 1, { stayInPortal: true });
      });
    });

    bodyContainer.querySelectorAll('.btn-utility-admin-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.storyIndex, 10);
        this.openUtilityEditorModal('stories', idx);
      });
    });

    bodyContainer.querySelectorAll('.btn-utility-admin-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.storyIndex, 10);
        this.deleteUtilityItem('stories', idx);
      });
    });
  }

  renderUtilityDict(searchKeyword = '') {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    tabsContainer.innerHTML = `
      <button type="button" class="portal-utility-tab-btn active" id="tab-sub-dict">
        <i class="fa-solid fa-book-atlas"></i> Bách Khoa Địa Danh & Nhân Vật
      </button>
      <button type="button" class="portal-utility-tab-btn" id="tab-sub-strong-all">
        <i class="fa-solid fa-language"></i> Từ Điển Strong's (Tất Cả)
      </button>
      <button type="button" class="portal-utility-tab-btn" id="tab-sub-strong-hebrew">
        <i class="fa-solid fa-scroll"></i> Strong's Hê-bơ-rơ (Cựu Ước)
      </button>
      <button type="button" class="portal-utility-tab-btn" id="tab-sub-strong-greek">
        <i class="fa-solid fa-feather"></i> Strong's Hy Lạp (Tân Ước)
      </button>
    `;

    tabsContainer.querySelector('#tab-sub-dict')?.addEventListener('click', () => {
      this.openPortalUtilityModal('dict');
    });
    tabsContainer.querySelector('#tab-sub-strong-all')?.addEventListener('click', () => {
      this.openPortalUtilityModal('strong', 'all');
    });
    tabsContainer.querySelector('#tab-sub-strong-hebrew')?.addEventListener('click', () => {
      this.openPortalUtilityModal('strong', 'hebrew');
    });
    tabsContainer.querySelector('#tab-sub-strong-greek')?.addEventListener('click', () => {
      this.openPortalUtilityModal('strong', 'greek');
    });

    // Check if search bar and entries container already exist in DOM to prevent destroying input during typing
    let searchInput = bodyContainer.querySelector('#dict-search-input');
    let entriesList = bodyContainer.querySelector('#dict-entries-list');

    if (!searchInput || !entriesList) {
      bodyContainer.innerHTML = `
        <div style="max-width: 760px; margin: 0 auto;">
          <div class="dict-search-bar">
            <i class="fa-solid fa-magnifying-glass dict-search-icon"></i>
            <input type="text" class="portal-input" id="dict-search-input" value="${searchKeyword}" placeholder="Nhập tên nhân vật, địa danh, thuật ngữ (ví dụ: Áp-ra-ham, Bết-lê-hem, Manna)...">
            <button type="button" class="dict-clear-btn" id="dict-search-clear" style="display: ${searchKeyword ? 'block' : 'none'};" title="Xóa tìm kiếm">&times;</button>
          </div>
          <div class="dict-entries-list" id="dict-entries-list"></div>
        </div>
      `;

      searchInput = bodyContainer.querySelector('#dict-search-input');
      entriesList = bodyContainer.querySelector('#dict-entries-list');
      const clearBtn = bodyContainer.querySelector('#dict-search-clear');

      // Bind input event ONCE: do NOT destroy input, only update the entries list below it
      searchInput?.addEventListener('input', (ev) => {
        const val = ev.target.value;
        if (clearBtn) clearBtn.style.display = val ? 'block' : 'none';
        this.updateUtilityDictList(val, entriesList);
      });

      clearBtn?.addEventListener('click', () => {
        if (searchInput) {
          searchInput.value = '';
          searchInput.focus();
        }
        if (clearBtn) clearBtn.style.display = 'none';
        this.updateUtilityDictList('', entriesList);
      });

      searchInput?.focus();
    } else {
      searchInput.value = searchKeyword;
      const clearBtn = bodyContainer.querySelector('#dict-search-clear');
      if (clearBtn) clearBtn.style.display = searchKeyword ? 'block' : 'none';
    }

    this.updateUtilityDictList(searchKeyword, entriesList);
  }

  updateUtilityDictList(searchKeyword, entriesListContainer) {
    if (!entriesListContainer) return;
    const normalize = str => (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

    const rawKw = (searchKeyword || '').trim().toLowerCase();
    const normKw = normalize(rawKw);

    const entries = !rawKw
      ? BIBLE_DICT_DATA
      : BIBLE_DICT_DATA.filter(d => {
          const wLower = (d.word || '').toLowerCase();
          const mLower = (d.meaning || '').toLowerCase();
          const rLower = (d.refs || '').toLowerCase();
          if (wLower.includes(rawKw) || mLower.includes(rawKw) || rLower.includes(rawKw)) return true;
          return normalize(d.word).includes(normKw) || normalize(d.meaning).includes(normKw);
        });

    entriesListContainer.innerHTML = entries.map(e => `
      <div class="dict-entry-card animate-fade-in">
        <div class="dict-word-title"><i class="fa-solid fa-book"></i> ${e.word}</div>
        <div class="dict-word-def">${e.meaning}</div>
        <div style="margin-top: 0.5rem; font-size: 0.82rem; color: var(--accent-gold);">
          <i class="fa-solid fa-scroll"></i> <strong>Kinh Thánh dẫn chứng:</strong> ${e.refs}
        </div>
      </div>
    `).join('') + (entries.length === 0 ? '<p style="text-align: center; color: var(--text-muted); padding: 2rem;">Không tìm thấy thuật ngữ phù hợp.</p>' : '');
  }

  renderUtilityStrong(searchKeyword = '', langFilter = 'all') {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    tabsContainer.innerHTML = `
      <button type="button" class="portal-utility-tab-btn" id="tab-sub-dict">
        <i class="fa-solid fa-book-atlas"></i> Bách Khoa Địa Danh & Nhân Vật
      </button>
      <button type="button" class="portal-utility-tab-btn ${langFilter === 'all' ? 'active' : ''}" id="tab-sub-strong-all">
        <i class="fa-solid fa-language"></i> Từ Điển Strong's (Tất Cả)
      </button>
      <button type="button" class="portal-utility-tab-btn ${langFilter === 'hebrew' ? 'active' : ''}" id="tab-sub-strong-hebrew">
        <i class="fa-solid fa-scroll"></i> Strong's Hê-bơ-rơ (Cựu Ước)
      </button>
      <button type="button" class="portal-utility-tab-btn ${langFilter === 'greek' ? 'active' : ''}" id="tab-sub-strong-greek">
        <i class="fa-solid fa-feather"></i> Strong's Hy Lạp (Tân Ước)
      </button>
    `;

    tabsContainer.querySelector('#tab-sub-dict')?.addEventListener('click', () => {
      this.openPortalUtilityModal('dict');
    });
    tabsContainer.querySelector('#tab-sub-strong-all')?.addEventListener('click', () => {
      this.openPortalUtilityModal('strong', 'all');
    });
    tabsContainer.querySelector('#tab-sub-strong-hebrew')?.addEventListener('click', () => {
      this.openPortalUtilityModal('strong', 'hebrew');
    });
    tabsContainer.querySelector('#tab-sub-strong-greek')?.addEventListener('click', () => {
      this.openPortalUtilityModal('strong', 'greek');
    });

    let searchInput = bodyContainer.querySelector('#strong-search-input');
    let entriesList = bodyContainer.querySelector('#strong-entries-list');

    if (!searchInput || !entriesList) {
      bodyContainer.innerHTML = `
        <div style="max-width: 760px; margin: 0 auto;">
          <div class="dict-search-bar">
            <i class="fa-solid fa-magnifying-glass dict-search-icon"></i>
            <input type="text" class="portal-input" id="strong-search-input" value="${searchKeyword}" placeholder="Nhập mã Strong (H7225, G3056...), từ nguyên ngữ (Bereshit, Logos...) hoặc nghĩa tiếng Việt...">
            <button type="button" class="dict-clear-btn" id="strong-search-clear" style="display: ${searchKeyword ? 'block' : 'none'};" title="Xóa tìm kiếm">&times;</button>
          </div>
          <div class="dict-entries-list" id="strong-entries-list"></div>
        </div>
      `;

      searchInput = bodyContainer.querySelector('#strong-search-input');
      entriesList = bodyContainer.querySelector('#strong-entries-list');
      const clearBtn = bodyContainer.querySelector('#strong-search-clear');

      searchInput?.addEventListener('input', (ev) => {
        const val = ev.target.value;
        if (clearBtn) clearBtn.style.display = val ? 'block' : 'none';
        this.updateUtilityStrongList(val, langFilter, entriesList);
      });

      clearBtn?.addEventListener('click', () => {
        if (searchInput) {
          searchInput.value = '';
          searchInput.focus();
        }
        if (clearBtn) clearBtn.style.display = 'none';
        this.updateUtilityStrongList('', langFilter, entriesList);
      });

      searchInput?.focus();
    } else {
      searchInput.value = searchKeyword;
      const clearBtn = bodyContainer.querySelector('#strong-search-clear');
      if (clearBtn) clearBtn.style.display = searchKeyword ? 'block' : 'none';
    }

    this.updateUtilityStrongList(searchKeyword, langFilter, entriesList);
  }

  updateUtilityStrongList(searchKeyword, langFilter, entriesListContainer) {
    if (!entriesListContainer) return;
    const normalize = str => (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

    const rawKw = (searchKeyword || '').trim().toLowerCase();
    const normKw = normalize(rawKw);

    const sourceData = storage.getUtilityStrongDict() || STRONG_DICT_DATA;

    let filtered = sourceData;
    if (langFilter === 'hebrew') {
      filtered = filtered.filter(item => item.lang === 'hebrew');
    } else if (langFilter === 'greek') {
      filtered = filtered.filter(item => item.lang === 'greek');
    }

    if (rawKw) {
      filtered = filtered.filter(d => {
        const idLower = (d.id || '').toLowerCase();
        const origLower = (d.orig || '').toLowerCase();
        const trLower = (d.translit || '').toLowerCase();
        const viLower = (d.meaning_vi || '').toLowerCase();
        const enLower = (d.meaning_en || '').toLowerCase();
        const refLower = (d.refs || '').toLowerCase();

        if (idLower.includes(rawKw) || origLower.includes(rawKw) || trLower.includes(rawKw) ||
            viLower.includes(rawKw) || enLower.includes(rawKw) || refLower.includes(rawKw)) {
          return true;
        }

        return normalize(d.translit).includes(normKw) ||
               normalize(d.meaning_vi).includes(normKw) ||
               normalize(d.meaning_en).includes(normKw);
      });
    }

    entriesListContainer.innerHTML = filtered.map(e => `
      <div class="dict-entry-card animate-fade-in" style="border-left: 3px solid ${e.lang === 'hebrew' ? '#f59e0b' : '#38bdf8'};">
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.35rem;">
          <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 0.4rem;">
            <span class="badge" style="background: rgba(212,175,55,0.18); color: var(--accent-gold); font-family: monospace; font-size: 0.88rem; font-weight: 700; padding: 3px 8px; border-radius: 4px;">${e.id}</span>
            <span class="badge" style="background: ${e.lang === 'hebrew' ? 'rgba(245,158,11,0.18)' : 'rgba(56,189,248,0.18)'}; color: ${e.lang === 'hebrew' ? '#f59e0b' : '#38bdf8'}; font-size: 0.74rem; font-weight: 700; padding: 2px 7px; border-radius: 4px;">${e.lang_vi}</span>
            <span style="font-family: ${e.lang === 'hebrew' ? "'SBL Hebrew', 'Ezra SIL', serif" : "'SBL Greek', serif"}; font-size: 1.35rem; color: ${e.lang === 'hebrew' ? '#fbbf24' : '#38bdf8'}; font-weight: 700; margin-left: 0.35rem;" ${e.lang === 'hebrew' ? 'dir="rtl"' : ''}>${e.orig}</span>
            <span style="font-style: italic; color: var(--text-muted); font-size: 0.86rem; margin-left: 0.25rem;">(${e.translit})</span>
          </div>
          ${e.target_book ? `
            <button type="button" class="utility-action-btn btn-read-strong-passage" data-book="${e.target_book}" data-ch="${e.target_ch || 1}" data-v="${e.target_v || 1}" title="Đọc phân đoạn này" style="font-size: 0.78rem; padding: 0.25rem 0.6rem;">
              <i class="fa-solid fa-book-open"></i> Đọc Lời Chúa
            </button>
          ` : ''}
        </div>
        <div class="dict-word-def" style="margin-top: 0.35rem; font-size: 0.92rem; line-height: 1.5;">
          <strong>Nghĩa tiếng Việt:</strong> ${e.meaning_vi}
        </div>
        <div style="font-size: 0.84rem; color: var(--text-secondary); margin-top: 0.25rem;">
          <strong>Tiếng Anh:</strong> <em>${e.meaning_en}</em>
        </div>
        <div style="margin-top: 0.45rem; font-size: 0.82rem; color: var(--accent-gold);">
          <i class="fa-solid fa-scroll"></i> <strong>Kinh Thánh dẫn chứng:</strong> ${e.refs}
        </div>
      </div>
    `).join('') + (filtered.length === 0 ? '<p style="text-align: center; color: var(--text-muted); padding: 2rem;">Không tìm thấy thuật ngữ Strong\'s phù hợp.</p>' : '');

    entriesListContainer.querySelectorAll('.btn-read-strong-passage').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10), parseInt(btn.dataset.v, 10), { stayInPortal: true });
      });
    });
  }

  renderUtilitySchedule() {
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!tabsContainer || !bodyContainer) return;

    tabsContainer.innerHTML = '';
    const devotion = storage.getDevotionData();
    const readingList = devotion.reading_list || [];
    const isAdmin = state.currentUserRole === 'admin';

    bodyContainer.innerHTML = `
      <div style="max-width: 760px; margin: 0 auto;">
        <div style="background: var(--bg-card); border: 1px solid var(--accent-gold-border); border-radius: 8px; padding: 1.25rem; margin-bottom: 1.25rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem;">
            <div>
              <span class="badge" style="background: rgba(212,175,55,0.15); color: var(--accent-gold); font-size: 0.78rem; font-weight: 700; padding: 2px 8px;">
                <i class="fa-solid fa-calendar-day"></i> Kế Hoạch Đọc Kinh Thánh Hôm Nay
              </span>
              <h3 style="font-size: 1.15rem; font-weight: 700; color: var(--text-primary); margin: 0.35rem 0 0;">
                ${devotion.date || 'Hôm Nay'} — 4 Phân Đoạn Mỗi Ngày
              </h3>
            </div>
            ${isAdmin ? `
              <button type="button" class="btn-primary" id="btn-utility-edit-devotion-plan" style="font-size: 0.82rem; padding: 0.4rem 0.85rem;">
                <i class="fa-solid fa-pen-to-square"></i> Sửa Lịch & Bài Dưỡng Linh
              </button>
            ` : ''}
          </div>
          <p style="color: var(--text-secondary); font-size: 0.88rem; line-height: 1.5; margin: 0 0 1rem;">
            Kế hoạch đọc Kinh Thánh theo chu kỳ 1 năm giúp bạn đọc qua trọn vẹn Cựu Ước một lần và Tân Ước hai lần.
          </p>
          <div class="schedule-readings-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.75rem;">
            ${readingList.map((item, idx) => `
              <div style="background: rgba(255,255,255,0.03); border: 1px solid var(--border-subtle); border-radius: 6px; padding: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                <div>
                  <div style="font-size: 0.75rem; color: var(--accent-gold); font-weight: 700;">PHẦN ${idx + 1}</div>
                  <div style="font-size: 0.95rem; font-weight: 700; color: var(--text-primary); margin: 0.15rem 0;">${item.ref}</div>
                </div>
                <div style="display: flex; gap: 0.35rem;">
                  <button type="button" class="utility-action-btn btn-sched-read" data-book="${item.book}" data-ch="${item.ch}" title="Đọc đoạn này">
                    <i class="fa-solid fa-book-open"></i> Đọc
                  </button>
                  <button type="button" class="utility-action-btn btn-sched-listen" data-book="${item.book}" data-ch="${item.ch}" title="Nghe âm thanh">
                    <i class="fa-solid fa-volume-high"></i>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="text-align: center; margin-top: 1rem;">
          <button type="button" class="btn-secondary" id="btn-goto-portal-reading" style="padding: 0.5rem 1.25rem; font-size: 0.88rem;">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> Xem Chi Tiết Trên Cổng Dưỡng Linh
          </button>
        </div>
      </div>
    `;

    bodyContainer.querySelectorAll('.btn-sched-read').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10), 1, { stayInPortal: true });
      });
    });

    bodyContainer.querySelectorAll('.btn-sched-listen').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('portal-utility-modal')?.classList.add('hidden');
        this.playChapterAudio(btn.dataset.book, parseInt(btn.dataset.ch, 10), 1);
      });
    });

    bodyContainer.querySelector('#btn-goto-portal-reading')?.addEventListener('click', () => {
      document.getElementById('portal-utility-modal')?.classList.add('hidden');
      const el = document.querySelector('.devotion-reading-list');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    bodyContainer.querySelector('#btn-utility-edit-devotion-plan')?.addEventListener('click', () => {
      document.getElementById('portal-utility-modal')?.classList.add('hidden');
      this.openAdminDevotionModal();
    });
  }

  // Quản lý Modal Soạn Thảo Tiểu Mục (Admin Utility Editor)
  openUtilityEditorModal(category = null, itemIndex = null) {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }

    category = category || this.currentUtilityCategory || 'fav_verses';
    this.currentUtilityCategory = category;
    this.currentEditingUtilityIndex = itemIndex;

    const modal = document.getElementById('admin-utility-editor-modal');
    const titleEl = document.getElementById('admin-utility-editor-title');
    const subEl = document.getElementById('admin-utility-editor-subtitle');
    const bodyEl = document.getElementById('admin-utility-editor-body');
    if (!modal || !titleEl || !bodyEl) return;

    const isEdit = itemIndex !== null && itemIndex !== undefined;

    if (category === 'fav_verses') {
      const allVerses = storage.getUtilityFavVerses() || FAV_VERSES_DATA;
      const v = isEdit ? allVerses[itemIndex] : { text: '', ref: '', theme: 'peace', book: 'JHN', ch: 1, v: 1 };
      titleEl.innerHTML = `<i class="fa-solid fa-star"></i> ${isEdit ? 'Chỉnh Sửa Câu Gốc Yêu Thích' : 'Thêm Câu Gốc Yêu Thích Mới'}`;
      subEl.textContent = 'Quản lý câu gốc hiển thị trong tuyển tập đức tin của cộng đồng';

      bodyEl.innerHTML = `
        <form id="form-utility-fav-verse" onsubmit="return false;">
          <div class="form-group" style="margin-bottom: 0.85rem;">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Nội Dung Câu Gốc (Lời Chúa):</label>
            <textarea id="admin-fav-text" class="portal-input" rows="3" style="width: 100%; resize: vertical;" placeholder="Nhập trọn vẹn câu Kinh Thánh..." required>${v.text || ''}</textarea>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Địa Chỉ Trưng Dẫn:</label>
              <input type="text" id="admin-fav-ref" class="portal-input" value="${v.ref || ''}" placeholder="Ví dụ: Giăng 3:16" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Chủ Đề Phân Loại:</label>
              <select id="admin-fav-theme" class="portal-input">
                <option value="peace" ${v.theme === 'peace' ? 'selected' : ''}>Bình An & Lo Lắng</option>
                <option value="love" ${v.theme === 'love' ? 'selected' : ''}>Tình Yêu & Cứu Rỗi</option>
                <option value="strength" ${v.theme === 'strength' ? 'selected' : ''}>Sức Mạnh & Dẫn Dắt</option>
                <option value="faith" ${v.theme === 'faith' ? 'selected' : ''}>Lời Hứa & Thành Tín</option>
              </select>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.75rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Mã Sách (3 chữ):</label>
              <input type="text" id="admin-fav-book" class="portal-input" value="${v.book || 'JHN'}" placeholder="JHN, PSA..." required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Đoạn (Chương):</label>
              <input type="number" id="admin-fav-ch" class="portal-input" value="${v.ch || 1}" min="1" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Câu:</label>
              <input type="number" id="admin-fav-v" class="portal-input" value="${v.v || 1}" min="1" required>
            </div>
          </div>
        </form>
      `;
    } else if (category === 'quiz') {
      const quizzes = storage.getUtilityQuizzes() || BIBLE_QUIZ_DATA;
      const q = isEdit ? quizzes[itemIndex] : { question: '', options: ['', '', '', ''], correct: 0, ref: '', explanation: '' };
      titleEl.innerHTML = `<i class="fa-solid fa-circle-question"></i> ${isEdit ? 'Chỉnh Sửa Câu Đố Kinh Thánh' : 'Thêm Câu Đố Kinh Thánh Mới'}`;
      subEl.textContent = 'Soạn thảo câu hỏi trắc nghiệm, các phương án lựa chọn và lời giải nghĩa';

      bodyEl.innerHTML = `
        <form id="form-utility-quiz" onsubmit="return false;">
          <div class="form-group" style="margin-bottom: 0.85rem;">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Câu Hỏi Đố:</label>
            <textarea id="admin-quiz-question" class="portal-input" rows="2" style="width: 100%; resize: vertical;" placeholder="Nhập nội dung câu hỏi..." required>${q.question || ''}</textarea>
          </div>
          <div style="margin-bottom: 0.85rem;">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">4 Phương Án Trả Lời:</label>
            ${[0, 1, 2, 3].map(i => `
              <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.35rem;">
                <span style="font-weight: 700; color: var(--accent-gold); width: 24px;">${String.fromCharCode(65 + i)}.</span>
                <input type="text" id="admin-quiz-opt-${i}" class="portal-input" style="flex: 1;" value="${(q.options && q.options[i]) || ''}" placeholder="Phương án ${String.fromCharCode(65 + i)}" required>
              </div>
            `).join('')}
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Đáp Án Đúng:</label>
              <select id="admin-quiz-correct" class="portal-input">
                <option value="0" ${q.correct === 0 ? 'selected' : ''}>A (Phương án A)</option>
                <option value="1" ${q.correct === 1 ? 'selected' : ''}>B (Phương án B)</option>
                <option value="2" ${q.correct === 2 ? 'selected' : ''}>C (Phương án C)</option>
                <option value="3" ${q.correct === 3 ? 'selected' : ''}>D (Phương án D)</option>
              </select>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Căn Cứ Kinh Thánh:</label>
              <input type="text" id="admin-quiz-ref" class="portal-input" value="${q.ref || ''}" placeholder="Ví dụ: 2 Sa-mu-ên 5:7">
            </div>
          </div>
          <div class="form-group">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Giải Thích Chi Tiết / Bài Học:</label>
            <textarea id="admin-quiz-explanation" class="portal-input" rows="2" style="width: 100%; resize: vertical;" placeholder="Nhập lời giải nghĩa sau khi trả lời...">${q.explanation || ''}</textarea>
          </div>
        </form>
      `;
    } else if (category === 'stories') {
      const stories = storage.getUtilityStories() || BIBLE_STORIES_DATA;
      const s = isEdit ? stories[itemIndex] : { title: '', icon: 'fa-fire', ref: '', bookId: 'GEN', ch: 1, summary: '', takeaway: '' };
      titleEl.innerHTML = `<i class="fa-solid fa-fire"></i> ${isEdit ? 'Chỉnh Sửa Truyện Tích Thánh Kinh' : 'Thêm Truyện Tích Thánh Kinh Mới'}`;
      subEl.textContent = 'Soạn thảo câu chuyện gương đức tin và bài học áp dụng';

      bodyEl.innerHTML = `
        <form id="form-utility-story" onsubmit="return false;">
          <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 0.75rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Tiêu Đề Truyện Tích:</label>
              <input type="text" id="admin-story-title" class="portal-input" value="${s.title || ''}" placeholder="Ví dụ: Đa-vít Và Gô-li-át" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Biểu Tượng FontAwesome:</label>
              <input type="text" id="admin-story-icon" class="portal-input" value="${s.icon || 'fa-fire'}" placeholder="fa-shield, fa-fire, fa-crown">
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 0.75rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Địa Chỉ Tham Chiếu:</label>
              <input type="text" id="admin-story-ref" class="portal-input" value="${s.ref || ''}" placeholder="Ví dụ: 1 Sa-mu-ên 17" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Mã Sách:</label>
              <input type="text" id="admin-story-book" class="portal-input" value="${s.bookId || '1SA'}" placeholder="1SA" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Đoạn:</label>
              <input type="number" id="admin-story-ch" class="portal-input" value="${s.ch || 1}" min="1" required>
            </div>
          </div>
          <div class="form-group" style="margin-bottom: 0.85rem;">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Tóm Tắt Diễn Biến:</label>
            <textarea id="admin-story-summary" class="portal-input" rows="3" style="width: 100%; resize: vertical;" placeholder="Tóm tắt cốt truyện hào hùng..." required>${s.summary || ''}</textarea>
          </div>
          <div class="form-group">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Bài Học Đức Tin & Áp Dụng:</label>
            <textarea id="admin-story-takeaway" class="portal-input" rows="2" style="width: 100%; resize: vertical;" placeholder="Bài học thực hành cho đời sống..." required>${s.takeaway || ''}</textarea>
          </div>
        </form>
      `;
    } else if (category === 'responsive') {
      const readings = storage.getUtilityResponsiveReadings() || RESPONSIVE_READINGS_DATA;
      const r = isEdit ? readings[itemIndex] : {
        title: '',
        passage: '',
        bookId: 'PSA',
        ch: 1,
        lines: [
          { speaker: 'leader', label: 'Chủ sự', text: '' },
          { speaker: 'congregation', label: 'Hội chúng', text: '' }
        ]
      };
      titleEl.innerHTML = `<i class="fa-solid fa-scroll"></i> ${isEdit ? 'Chỉnh Sửa Bài Kinh Thánh Đối Đáp' : 'Thêm Bài Kinh Thánh Đối Đáp Mới'}`;
      subEl.textContent = 'Soạn thảo bài đọc phụng vụ giữa Chủ sự và Hội chúng';

      const linesFormatted = (r.lines || []).map(l => `${l.label}: ${l.text}`).join('\n');

      bodyEl.innerHTML = `
        <form id="form-utility-responsive" onsubmit="return false;">
          <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 0.75rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Tiêu Đề Bài Đối Đáp:</label>
              <input type="text" id="admin-resp-title" class="portal-input" value="${r.title || ''}" placeholder="Ví dụ: Bài 10: Sự Bình An Trong Chúa" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Kinh Thánh Dẫn Xuất:</label>
              <input type="text" id="admin-resp-passage" class="portal-input" value="${r.passage || ''}" placeholder="Ví dụ: Thi Thiên 23" required>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Mã Sách:</label>
              <input type="text" id="admin-resp-book" class="portal-input" value="${r.bookId || 'PSA'}" placeholder="PSA" required>
            </div>
            <div class="form-group">
              <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">Đoạn:</label>
              <input type="number" id="admin-resp-ch" class="portal-input" value="${r.ch || 1}" min="1" required>
            </div>
          </div>
          <div class="form-group">
            <label style="display: block; font-weight: 700; margin-bottom: 0.35rem;">
              Nội Dung Các Câu Đối Đáp (Mỗi dòng một câu, tiền tố <code>Chủ sự:</code> hoặc <code>Hội chúng:</code> hoặc <code>Cùng đọc:</code>):
            </label>
            <textarea id="admin-resp-lines" class="portal-input" rows="8" style="width: 100%; font-family: monospace; resize: vertical;" placeholder="Chủ sự: Đức Giê-hô-va là Đấng chăn giữ tôi...\nHội chúng: Ngài khiến tôi an nghỉ nơi đồng cỏ xanh tươi...\nCùng đọc: Quả thật, trọn đời tôi phước hạnh..." required>${linesFormatted}</textarea>
          </div>
        </form>
      `;
    } else if (category === 'schedule') {
      this.openAdminDevotionModal();
      return;
    }

    modal.classList.remove('hidden');
  }

  saveUtilityEditorForm() {
    const category = this.currentUtilityCategory;
    const isEdit = this.currentEditingUtilityIndex !== null && this.currentEditingUtilityIndex !== undefined;
    const idx = this.currentEditingUtilityIndex;

    if (category === 'fav_verses') {
      const text = document.getElementById('admin-fav-text')?.value.trim();
      const ref = document.getElementById('admin-fav-ref')?.value.trim();
      const theme = document.getElementById('admin-fav-theme')?.value || 'peace';
      const book = document.getElementById('admin-fav-book')?.value.trim().toUpperCase() || 'JHN';
      const ch = parseInt(document.getElementById('admin-fav-ch')?.value, 10) || 1;
      const v = parseInt(document.getElementById('admin-fav-v')?.value, 10) || 1;

      if (!text || !ref) {
        alert('Vui lòng nhập đầy đủ câu gốc và địa chỉ!');
        return;
      }

      const list = [...(storage.getUtilityFavVerses() || FAV_VERSES_DATA)];
      const item = {
        id: isEdit && list[idx]?.id ? list[idx].id : `fav-${Date.now()}`,
        theme,
        ref,
        text,
        book,
        ch,
        v
      };

      if (isEdit) {
        list[idx] = item;
      } else {
        list.unshift(item);
      }

      storage.saveUtilityFavVerses(list);
      document.getElementById('admin-utility-editor-modal')?.classList.add('hidden');
      this.renderUtilityFavVerses(theme);
      this.showToast(isEdit ? 'Đã cập nhật câu gốc thành công!' : 'Đã thêm câu gốc mới thành công!', 'success');
    } else if (category === 'quiz') {
      const question = document.getElementById('admin-quiz-question')?.value.trim();
      const opts = [
        document.getElementById('admin-quiz-opt-0')?.value.trim() || '',
        document.getElementById('admin-quiz-opt-1')?.value.trim() || '',
        document.getElementById('admin-quiz-opt-2')?.value.trim() || '',
        document.getElementById('admin-quiz-opt-3')?.value.trim() || ''
      ];
      const correct = parseInt(document.getElementById('admin-quiz-correct')?.value, 10) || 0;
      const ref = document.getElementById('admin-quiz-ref')?.value.trim() || '';
      const explanation = document.getElementById('admin-quiz-explanation')?.value.trim() || '';

      if (!question || opts.some(o => !o)) {
        alert('Vui lòng nhập câu hỏi và đầy đủ 4 phương án trả lời!');
        return;
      }

      const list = [...(storage.getUtilityQuizzes() || BIBLE_QUIZ_DATA)];
      const item = {
        id: isEdit && list[idx]?.id ? list[idx].id : Date.now(),
        question,
        options: opts,
        correct,
        ref,
        explanation
      };

      if (isEdit) {
        list[idx] = item;
      } else {
        list.push(item);
      }

      storage.saveUtilityQuizzes(list);
      document.getElementById('admin-utility-editor-modal')?.classList.add('hidden');
      this.renderUtilityQuiz(isEdit ? idx : list.length - 1);
      this.showToast(isEdit ? 'Đã cập nhật câu đố thành công!' : 'Đã thêm câu đố mới thành công!', 'success');
    } else if (category === 'stories') {
      const title = document.getElementById('admin-story-title')?.value.trim();
      const icon = document.getElementById('admin-story-icon')?.value.trim() || 'fa-fire';
      const ref = document.getElementById('admin-story-ref')?.value.trim();
      const bookId = document.getElementById('admin-story-book')?.value.trim().toUpperCase() || 'GEN';
      const ch = parseInt(document.getElementById('admin-story-ch')?.value, 10) || 1;
      const summary = document.getElementById('admin-story-summary')?.value.trim();
      const takeaway = document.getElementById('admin-story-takeaway')?.value.trim();

      if (!title || !ref || !summary || !takeaway) {
        alert('Vui lòng nhập đầy đủ tiêu đề, địa chỉ, tóm tắt và bài học!');
        return;
      }

      const list = [...(storage.getUtilityStories() || BIBLE_STORIES_DATA)];
      const item = {
        id: isEdit && list[idx]?.id ? list[idx].id : `story-${Date.now()}`,
        icon,
        title,
        ref,
        bookId,
        ch,
        summary,
        takeaway
      };

      if (isEdit) {
        list[idx] = item;
      } else {
        list.push(item);
      }

      storage.saveUtilityStories(list);
      document.getElementById('admin-utility-editor-modal')?.classList.add('hidden');
      this.renderUtilityStories();
      this.showToast(isEdit ? 'Đã cập nhật truyện tích thành công!' : 'Đã thêm truyện tích mới thành công!', 'success');
    } else if (category === 'responsive') {
      const title = document.getElementById('admin-resp-title')?.value.trim();
      const passage = document.getElementById('admin-resp-passage')?.value.trim();
      const bookId = document.getElementById('admin-resp-book')?.value.trim().toUpperCase() || 'PSA';
      const ch = parseInt(document.getElementById('admin-resp-ch')?.value, 10) || 1;
      const linesRaw = document.getElementById('admin-resp-lines')?.value.trim();

      if (!title || !passage || !linesRaw) {
        alert('Vui lòng nhập tiêu đề, đoạn Kinh Thánh và các câu đối đáp!');
        return;
      }

      const parsedLines = linesRaw.split('\n').map(line => {
        line = line.trim();
        if (!line) return null;
        let speaker = 'leader';
        let label = 'Chủ sự';
        let text = line;

        if (line.toLowerCase().startsWith('hội chúng:') || line.toLowerCase().startsWith('c:') || line.toLowerCase().startsWith('hc:')) {
          speaker = 'congregation';
          label = 'Hội chúng';
          text = line.replace(/^(hội chúng:|c:|hc:)/i, '').trim();
        } else if (line.toLowerCase().startsWith('cùng đọc:') || line.toLowerCase().startsWith('all:') || line.toLowerCase().startsWith('chung:')) {
          speaker = 'all';
          label = 'Cùng đọc';
          text = line.replace(/^(cùng đọc:|all:|chung:)/i, '').trim();
        } else if (line.toLowerCase().startsWith('chủ sự:') || line.toLowerCase().startsWith('l:') || line.toLowerCase().startsWith('cs:')) {
          speaker = 'leader';
          label = 'Chủ sự';
          text = line.replace(/^(chủ sự:|l:|cs:)/i, '').trim();
        }

        return { speaker, label, text };
      }).filter(Boolean);

      const list = [...(storage.getUtilityResponsiveReadings() || RESPONSIVE_READINGS_DATA)];
      const item = {
        id: isEdit && list[idx]?.id ? list[idx].id : `resp-${Date.now()}`,
        title,
        passage,
        bookId,
        ch,
        lines: parsedLines
      };

      if (isEdit) {
        list[idx] = item;
      } else {
        list.push(item);
      }

      storage.saveUtilityResponsiveReadings(list);
      document.getElementById('admin-utility-editor-modal')?.classList.add('hidden');
      this.renderUtilityResponsive(isEdit ? idx : list.length - 1);
      this.showToast(isEdit ? 'Đã cập nhật bài đối đáp thành công!' : 'Đã thêm bài đối đáp mới thành công!', 'success');
    }
  }

  deleteUtilityItem(category, index) {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }

    if (!confirm('Bạn có chắc chắn muốn xóa mục này khỏi danh sách?')) return;

    if (category === 'fav_verses') {
      const list = [...(storage.getUtilityFavVerses() || FAV_VERSES_DATA)];
      list.splice(index, 1);
      storage.saveUtilityFavVerses(list);
      this.renderUtilityFavVerses('all');
      this.showToast('Đã xóa câu gốc khỏi danh sách.', 'info');
    } else if (category === 'quiz') {
      const list = [...(storage.getUtilityQuizzes() || BIBLE_QUIZ_DATA)];
      list.splice(index, 1);
      storage.saveUtilityQuizzes(list);
      this.renderUtilityQuiz(0);
      this.showToast('Đã xóa câu đố khỏi danh sách.', 'info');
    } else if (category === 'stories') {
      const list = [...(storage.getUtilityStories() || BIBLE_STORIES_DATA)];
      list.splice(index, 1);
      storage.saveUtilityStories(list);
      this.renderUtilityStories();
      this.showToast('Đã xóa truyện tích khỏi danh sách.', 'info');
    } else if (category === 'responsive') {
      const list = [...(storage.getUtilityResponsiveReadings() || RESPONSIVE_READINGS_DATA)];
      list.splice(index, 1);
      storage.saveUtilityResponsiveReadings(list);
      this.renderUtilityResponsive(0);
      this.showToast('Đã xóa bài đối đáp khỏi danh sách.', 'info');
    }
  }

  resetCurrentUtilityData(category) {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }

    if (!confirm('Bạn có chắc chắn muốn khôi phục dữ liệu gốc của mục này từ hệ thống? Mọi thay đổi tùy chỉnh sẽ được thiết lập lại.')) {
      return;
    }

    if (category === 'fav_verses') {
      storage.resetUtilityFavVerses();
      this.renderUtilityFavVerses('all');
      this.showToast('Đã khôi phục dữ liệu Câu Gốc Yêu Thích về mặc định!', 'info');
    } else if (category === 'quiz') {
      storage.resetUtilityQuizzes();
      this.quizAdminManageMode = false;
    this.isRoutingFromHash = false;
      this.renderUtilityQuiz(0);
      this.showToast('Đã khôi phục dữ liệu Đố Kinh Thánh về mặc định!', 'info');
    } else if (category === 'stories') {
      storage.resetUtilityStories();
      this.renderUtilityStories();
      this.showToast('Đã khôi phục dữ liệu Truyện Tích Thánh Kinh về mặc định!', 'info');
    } else if (category === 'responsive') {
      storage.resetUtilityResponsiveReadings();
      this.renderUtilityResponsive(0);
      this.showToast('Đã khôi phục dữ liệu Kinh Thánh Đối Đáp về mặc định!', 'info');
    } else if (category === 'schedule') {
      storage.saveDevotionData(null);
      this.renderUtilitySchedule();
      this.showToast('Đã khôi phục dữ liệu Lịch Đọc về mặc định!', 'info');
    }
  }

  // Quản lý chuyển tab trong Cổng Tĩnh Nguyện (giữa Tĩnh Nguyện & Dưỡng Linh và Bản Văn Đọc)
  switchPortalTab(tabName = 'devotion') {
    const devotionBtn = document.getElementById('portal-tab-devotion-btn');
    const readerBtn = document.getElementById('portal-tab-reader-btn');
    const devotionPanel = document.getElementById('portal-tab-devotion-panel');
    const readerPanel = document.getElementById('portal-tab-reader-panel');

    if (tabName === 'reader') {
      devotionBtn?.classList.remove('active');
      readerBtn?.classList.add('active');
      devotionPanel?.classList.add('hidden');
      readerPanel?.classList.remove('hidden');
      const bookObj = bibleEngine.getBookById(state.currentBook);
      const label = document.getElementById('portal-passage-tab-label');
      if (label) label.textContent = `${bookObj?.name_vi || state.currentBook} ${state.currentChapter}`;
    } else {
      devotionBtn?.classList.add('active');
      readerBtn?.classList.remove('active');
      devotionPanel?.classList.remove('hidden');
      readerPanel?.classList.add('hidden');
    }
  }

  renderPortalView() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const portalReaderPane = document.getElementById('portal-tab-reader-panel');
    const isReaderTabVisible = portalReaderPane && !portalReaderPane.classList.contains('hidden');
    const portalReader = document.getElementById('portal-reader-chapter-container');
    if (isReaderTabVisible && portalReader && (!portalReader.innerHTML.trim() || portalReader.innerHTML.includes('fa-spinner'))) {
      this.renderChapter(state.currentBook, state.currentChapter);
    }
  }

  // 5. Admin Banner UI & Customization Modal (Supports Verse, Announcement & Ad Banner with Image, URL & Marquee)
  updateAdminBannerUI(banner) {
    const bannerContainer = document.getElementById('admin-banner-container');
    const bannerBar = document.getElementById('admin-banner-bar');
    const bannerBadge = document.getElementById('banner-badge');
    const bannerText = document.getElementById('banner-text');
    const bannerTextWrap = document.getElementById('banner-text-wrap');
    const bannerMedia = document.getElementById('banner-media-container');
    const actionLink = document.getElementById('banner-action-link');

    if (!banner || !banner.visible) {
      if (bannerContainer) bannerContainer.style.display = 'none';
      return;
    }

    if (bannerContainer) bannerContainer.style.display = 'block';

    const type = banner.type || 'verse';
    const modeClass = type === 'ad' ? 'banner-mode-ad' : (type === 'announcement' ? 'banner-mode-announcement' : 'banner-mode-verse');

    if (bannerBar) {
      bannerBar.className = `admin-banner ${banner.theme || 'theme-gold'} ${modeClass}`;
    }

    if (bannerBadge) {
      let icon = 'fa-scroll';
      if (type === 'ad') icon = 'fa-rectangle-ad';
      else if (type === 'announcement') icon = 'fa-bullhorn';
      bannerBadge.innerHTML = `<i class="fa-solid ${icon}"></i> ${banner.badge || (type === 'ad' ? 'TÀI TRỢ' : (type === 'announcement' ? 'THÔNG BÁO' : 'CÂU GỐC'))}`;
    }

    if (bannerMedia) {
      if (type === 'ad' && banner.imageUrl) {
        bannerMedia.innerHTML = `<img src="${banner.imageUrl}" alt="Nhà tài trợ">`;
        bannerMedia.classList.remove('hidden');
      } else {
        bannerMedia.innerHTML = '';
        bannerMedia.classList.add('hidden');
      }
    }

    if (bannerTextWrap) {
      bannerTextWrap.classList.toggle('is-marquee', Boolean(banner.marquee));
    }

    if (bannerText) {
      bannerText.innerHTML = banner.text;
    }

    if (actionLink) {
      actionLink.textContent = banner.btnText || 'Khám Phá';
      actionLink.onclick = (e) => {
        const url = banner.targetUrl || banner.targetRef || '#bible';
        if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
          window.open(url, '_blank', 'noopener,noreferrer');
          return;
        }
        e.preventDefault();
        if (url === '#portal' || url === 'portal') {
          state.setActiveView('portal');
        } else if (url === '#donate' || url === 'donate') {
          state.setActiveView('donate');
        } else if (url === '#tsk' || url === 'tsk') {
          state.setActiveView('tsk');
        } else if (url.includes('.')) {
          const parts = url.split('.');
          state.setPassage(parts[0], parseInt(parts[1], 10) || 1, parseInt(parts[2], 10) || 1);
          state.setActiveView('bible');
        } else {
          state.setActiveView('bible');
        }
      };
    }
  }

  openAdminBannerModal() {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }

    const modal = document.getElementById('admin-banner-modal');
    if (!modal) return;

    const b = state.adminBannerConfig || {};
    const typeSelect = document.getElementById('admin-banner-type-select');
    if (typeSelect) typeSelect.value = b.type || 'verse';

    const badgeInput = document.getElementById('admin-banner-badge-input');
    if (badgeInput) badgeInput.value = b.badge || 'CÂU GỐC TUẦN';

    const textInput = document.getElementById('admin-banner-text-input');
    if (textInput) textInput.value = (b.text || '').replace(/<[^>]*>/g, '');

    const btnInput = document.getElementById('admin-banner-btn-text-input');
    if (btnInput) btnInput.value = b.btnText || 'Khám Phá Đối Chiếu';

    const themeSelect = document.getElementById('admin-banner-theme-select');
    if (themeSelect) themeSelect.value = b.theme || 'theme-gold';

    const urlInput = document.getElementById('admin-banner-url-input');
    if (urlInput) urlInput.value = b.targetUrl || b.targetRef || '#bible';

    const imgInput = document.getElementById('admin-banner-img-input');
    if (imgInput) imgInput.value = b.imageUrl || '';

    const marqueeCheckbox = document.getElementById('admin-banner-marquee-checkbox');
    if (marqueeCheckbox) marqueeCheckbox.checked = Boolean(b.marquee);

    const adsenseCheckbox = document.getElementById('admin-banner-adsense-checkbox');
    if (adsenseCheckbox) adsenseCheckbox.checked = Boolean(b.useAdSense);

    const visibleCheckbox = document.getElementById('admin-banner-visible-checkbox');
    if (visibleCheckbox) visibleCheckbox.checked = b.visible ?? true;

    modal.classList.remove('hidden');
  }

  saveAdminBannerFromModal() {
    try {
      const type = document.getElementById('admin-banner-type-select')?.value || 'verse';
      const badge = document.getElementById('admin-banner-badge-input')?.value.trim() || 'THÔNG BÁO';
      const text = document.getElementById('admin-banner-text-input')?.value.trim() || '';
      const btnText = document.getElementById('admin-banner-btn-text-input')?.value.trim() || 'Xem Thêm';
      const theme = document.getElementById('admin-banner-theme-select')?.value || 'theme-gold';
      const targetUrl = document.getElementById('admin-banner-url-input')?.value.trim() || '#bible';
      const imageUrl = document.getElementById('admin-banner-img-input')?.value.trim() || '';
      const marquee = document.getElementById('admin-banner-marquee-checkbox')?.checked ?? false;
      const useAdSense = document.getElementById('admin-banner-adsense-checkbox')?.checked ?? false;
      const visible = document.getElementById('admin-banner-visible-checkbox')?.checked ?? true;

      const updated = {
        type,
        badge,
        text,
        btnText,
        theme,
        targetUrl,
        targetRef: targetUrl,
        imageUrl,
        marquee,
        useAdSense,
        visible
      };

      state.updateAdminBanner(updated);
      document.getElementById('admin-banner-modal').classList.add('hidden');
      this.showToast('✅ Đã xác nhận và cập nhật Banner thành công!', 'success');
      alert('Đã xác nhận và cập nhật Banner thành công!');
    } catch (e) {
      alert(`Lỗi: ${e.message}`);
    }
  }

  // 6. Admin Authentication Gate Modal
  openAdminAuthModal() {
    const modal = document.getElementById('admin-auth-modal');
    if (modal) {
      modal.classList.remove('hidden');
      const errorMsg = document.getElementById('admin-auth-error-msg');
      if (errorMsg) errorMsg.classList.add('hidden');

      setTimeout(() => {
        const userInput = document.getElementById('admin-username-input');
        const passInput = document.getElementById('admin-password-input');
        if (userInput && !userInput.value) {
          userInput.focus();
        } else if (passInput) {
          passInput.focus();
          passInput.select();
        }
      }, 100);
    }
  }

  updateRoleUI(role) {
    const roleLabel = document.getElementById('role-label');
    const authBtn = document.getElementById('role-auth-btn');
    if (roleLabel) {
      roleLabel.textContent = role === 'admin' ? 'Quản Trị' : 'Khách';
    }
    if (authBtn) {
      authBtn.style.borderColor = role === 'admin' ? 'var(--accent-gold)' : 'var(--border-subtle)';
    }
    const adminDevotionBtn = document.getElementById('admin-devotion-edit-btn');
    if (adminDevotionBtn) {
      if (role === 'admin') adminDevotionBtn.classList.remove('hidden');
      else adminDevotionBtn.classList.add('hidden');
    }
    const subitemsAdmin = document.getElementById('portal-subitems-admin-indicator');
    if (subitemsAdmin) {
      subitemsAdmin.classList.toggle('hidden', role !== 'admin');
    }
    const utilityAdminActions = document.getElementById('portal-utility-admin-actions');
    if (utilityAdminActions) {
      const isManageable = ['fav_verses', 'quiz', 'stories', 'responsive'].includes(this.currentUtilityCategory);
      utilityAdminActions.classList.toggle('hidden', role !== 'admin' || !isManageable);
    }
    this.updateHeaderVisitorCount();
  }

  updateHeaderVisitorCount() {
    const analyticsBtn = document.getElementById('admin-analytics-btn');
    const analyticsLabel = document.getElementById('analytics-label');
    if (analyticsLabel) {
      const data = storage.getAnalytics();
      const visits = data.total_visits || 1845;
      const formatted = visits >= 1000 ? `${(visits / 1000).toFixed(1)}k` : visits;
      analyticsLabel.textContent = `${formatted} xem`;
      if (analyticsBtn) {
        analyticsBtn.classList.remove('hidden');
        analyticsBtn.title = `Thống kê độc giả: ${visits.toLocaleString('vi-VN')} lượt xem (Nhấp để xem chi tiết)`;
      }
    }
  }

  // 6.1 Admin Article Studio Modal (Create / Edit Master Theological Journals)
  openAdminArticleModal(articleId = null) {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }
    const modal = document.getElementById('admin-article-modal');
    if (!modal) return;

    const modalTitle = document.getElementById('admin-article-modal-title');
    const idInput = document.getElementById('admin-art-id');
    const titleInput = document.getElementById('admin-art-title');
    const authorInput = document.getElementById('admin-art-author');
    const catInput = document.getElementById('admin-art-category');
    const sumInput = document.getElementById('admin-art-summary');
    const contInput = document.getElementById('admin-art-content');
    const tagsInput = document.getElementById('admin-art-tags');
    const imgInput = document.getElementById('admin-art-image');
    const imgPrevWrap = document.getElementById('admin-art-img-preview');
    const imgPrevTag = document.getElementById('admin-art-img-preview-tag');
    const docNameInput = document.getElementById('admin-art-doc-name');
    const docMetaInput = document.getElementById('admin-art-doc-meta');
    const docUrlInput = document.getElementById('admin-art-doc-url');

    if (articleId) {
      const art = blogSystem.getMasterBlog(articleId);
      if (art) {
        if (modalTitle) modalTitle.innerHTML = '<i class="fa-solid fa-pen-to-square" style="color: var(--accent-gold);"></i> CHỈNH SỬA KHẢO LUẬN THẦN HỌC';
        if (idInput) idInput.value = art.id;
        if (titleInput) titleInput.value = art.title_vi || '';
        if (authorInput) authorInput.value = art.author || '';
        if (catInput) catInput.value = art.category || 'Thần Học Phúc Âm';
        if (sumInput) sumInput.value = art.summary || '';
        if (contInput) contInput.value = art.content || '';
        if (tagsInput) tagsInput.value = (art.tags || []).join(', ');
        if (imgInput) imgInput.value = art.cover_image || '';
        if (art.cover_image && imgPrevTag && imgPrevWrap) {
          imgPrevTag.src = art.cover_image;
          imgPrevWrap.classList.remove('hidden');
        } else if (imgPrevWrap) {
          imgPrevWrap.classList.add('hidden');
        }

        const firstDoc = (art.documents && art.documents[0]) || null;
        if (firstDoc) {
          if (docNameInput) docNameInput.value = firstDoc.name || '';
          if (docMetaInput) docMetaInput.value = `${firstDoc.type || 'PDF'} • ${firstDoc.size || '1.8 MB'}`;
          if (docUrlInput) docUrlInput.value = firstDoc.url || '';
        } else {
          if (docNameInput) docNameInput.value = '';
          if (docMetaInput) docMetaInput.value = 'PDF • 1.8 MB';
          if (docUrlInput) docUrlInput.value = '';
        }
      }
    } else {
      if (modalTitle) modalTitle.innerHTML = '<i class="fa-solid fa-feather-pointed" style="color: var(--accent-gold);"></i> SOẠN THẢO KHẢO LUẬN THẦN HỌC';
      if (idInput) idInput.value = '';
      if (titleInput) titleInput.value = '';
      if (authorInput) authorInput.value = 'Quản Trị Viên / Mục Sư';
      if (catInput) catInput.value = 'Thần Học Phúc Âm';
      if (sumInput) sumInput.value = '';
      if (contInput) contInput.value = '';
      if (tagsInput) tagsInput.value = 'Ngôi Lời, Khảo Luận, Thần Học';
      if (imgInput) imgInput.value = '';
      if (imgPrevWrap) imgPrevWrap.classList.add('hidden');
      if (docNameInput) docNameInput.value = '';
      if (docMetaInput) docMetaInput.value = 'PDF • 1.8 MB';
      if (docUrlInput) docUrlInput.value = '';
    }

    modal.classList.remove('hidden');
  }

  saveAdminArticleFromModal() {
    const idInput = document.getElementById('admin-art-id');
    const title = (document.getElementById('admin-art-title')?.value || '').trim();
    const author = (document.getElementById('admin-art-author')?.value || 'Quản Trị Viên').trim();
    const category = document.getElementById('admin-art-category')?.value || 'Thần Học Phúc Âm';
    const summary = (document.getElementById('admin-art-summary')?.value || '').trim();
    const content = (document.getElementById('admin-art-content')?.value || '').trim();
    const tagsRaw = (document.getElementById('admin-art-tags')?.value || '').trim();
    const cover_image = (document.getElementById('admin-art-image')?.value || '').trim();
    const docName = (document.getElementById('admin-art-doc-name')?.value || '').trim();
    const docMeta = (document.getElementById('admin-art-doc-meta')?.value || '').trim();
    const docUrl = (document.getElementById('admin-art-doc-url')?.value || '').trim();

    if (!title || !content) {
      alert('Vui lòng nhập tiêu đề và nội dung bài khảo luận.');
      return;
    }

    const tags = tagsRaw.split(',').map(t => t.trim()).filter(Boolean);
    const documents = [];
    if (docName && docUrl) {
      const parts = docMeta.split('•').map(p => p.trim());
      documents.push({
        name: docName,
        type: parts[0] || 'PDF',
        size: parts[1] || 'Tài liệu nghiên cứu',
        url: docUrl
      });
    }

    const articleData = {
      title_vi: title,
      author,
      category,
      summary,
      content,
      tags,
      cover_image,
      documents
    };

    if (idInput && idInput.value) {
      blogSystem.updateMasterBlog(idInput.value, articleData);
      alert('Đã cập nhật bài khảo luận thành công!');
    } else {
      blogSystem.createMasterBlog(articleData);
      alert('Đã xuất bản bài khảo luận mới thành công!');
    }

    document.getElementById('admin-article-modal')?.classList.add('hidden');
    this.renderBlogView();
  }

  // 6.15 Admin Community Post Studio Modal (Edit Any Community Post)
  openAdminCommunityPostModal(postId) {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }
    const modal = document.getElementById('admin-community-post-modal');
    if (!modal) return;

    const post = blogSystem.getCommunityPost(postId);
    if (!post) {
      alert('Không tìm thấy bài viết cộng đồng cần sửa.');
      return;
    }

    const idInput = document.getElementById('admin-comm-post-id');
    const titleInput = document.getElementById('admin-comm-post-title');
    const authorInput = document.getElementById('admin-comm-post-author');
    const statusSelect = document.getElementById('admin-comm-post-status');
    const branchSelect = document.getElementById('admin-comm-post-branch');
    const contentInput = document.getElementById('admin-comm-post-content');

    if (idInput) idInput.value = post.id;
    if (titleInput) titleInput.value = post.title || '';
    if (authorInput) authorInput.value = post.author || '';
    if (statusSelect) statusSelect.value = post.status || 'approved';
    if (branchSelect) branchSelect.value = post.branch_id || 'branch_devotion';
    if (contentInput) contentInput.value = post.content || '';

    modal.classList.remove('hidden');
  }

  saveAdminCommunityPostFromModal() {
    const idInput = document.getElementById('admin-comm-post-id');
    const title = (document.getElementById('admin-comm-post-title')?.value || '').trim();
    const author = (document.getElementById('admin-comm-post-author')?.value || '').trim();
    const status = document.getElementById('admin-comm-post-status')?.value || 'approved';
    const branch_id = document.getElementById('admin-comm-post-branch')?.value || 'branch_devotion';
    const content = (document.getElementById('admin-comm-post-content')?.value || '').trim();

    if (!idInput || !idInput.value) return;
    if (!title || !content) {
      alert('Vui lòng nhập đầy đủ tiêu đề và nội dung bài chia sẻ.');
      return;
    }

    const res = blogSystem.updateCommunityPost(idInput.value, {
      title,
      author,
      status,
      branch_id,
      content
    });

    if (res.success) {
      alert('Đã cập nhật bài viết cộng đồng thành công!');
      document.getElementById('admin-community-post-modal')?.classList.add('hidden');
      this.renderCommunityView();
    } else {
      alert(res.reason || 'Có lỗi xảy ra khi lưu bài viết.');
    }
  }

  // 6.2 Admin Reader Analytics Intelligence Modal
  openAdminAnalyticsModal() {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }
    const modal = document.getElementById('admin-analytics-modal');
    if (!modal) return;
    this.renderAnalyticsDashboard();
    modal.classList.remove('hidden');
  }

  renderAnalyticsDashboard() {
    const data = storage.getAnalytics();
    if (!data) return;

    // Update KPI counters
    const visitsEl = document.getElementById('analytics-metric-visits');
    const usersEl = document.getElementById('analytics-metric-users');
    const versesEl = document.getElementById('analytics-metric-verses');
    const timeEl = document.getElementById('analytics-metric-time');

    if (visitsEl) visitsEl.textContent = (data.total_visits || 1845).toLocaleString('vi-VN');
    if (usersEl) usersEl.textContent = (data.unique_visitors || 420).toLocaleString('vi-VN');
    if (versesEl) versesEl.textContent = (data.total_verses_read || 16850).toLocaleString('vi-VN');
    if (timeEl) timeEl.textContent = `${data.avg_time_minutes || 24} phút`;

    // 1. Top Passages
    const passagesList = document.getElementById('analytics-top-passages-list');
    if (passagesList) {
      passagesList.innerHTML = (data.top_passages || []).slice(0, 6).map(p => `
        <div style="font-size: 0.85rem;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
            <strong style="color: var(--text-primary);">${p.label || p.ref}</strong>
            <span style="color: var(--accent-gold); font-weight: 700;">${p.count} lượt đọc</span>
          </div>
          <div style="height: 6px; background: var(--bg-surface); border-radius: 3px; overflow: hidden; border: 1px solid var(--border-subtle);">
            <div style="height: 100%; width: ${p.percent || 50}%; background: linear-gradient(90deg, var(--accent-gold) 0%, #ffe082 100%);"></div>
          </div>
        </div>
      `).join('');
    }

    // 2. Top Translations
    const transList = document.getElementById('analytics-top-translations-list');
    if (transList) {
      transList.innerHTML = (data.top_translations || []).slice(0, 6).map(t => `
        <div style="font-size: 0.85rem;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
            <strong style="color: var(--text-primary);">${t.name || t.id}</strong>
            <span style="color: #17a2b8; font-weight: 700;">${t.count} tra cứu</span>
          </div>
          <div style="height: 6px; background: var(--bg-surface); border-radius: 3px; overflow: hidden; border: 1px solid var(--border-subtle);">
            <div style="height: 100%; width: ${t.percent || 50}%; background: linear-gradient(90deg, #17a2b8 0%, #5bc0de 100%);"></div>
          </div>
        </div>
      `).join('');
    }

    // 3. Top Metaphors
    const metaList = document.getElementById('analytics-top-metaphors-list');
    if (metaList) {
      metaList.innerHTML = (data.top_metaphors || []).slice(0, 5).map(m => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.4rem 0.6rem; background: var(--bg-surface); border-radius: 4px; border-left: 3px solid var(--accent-gold); font-size: 0.82rem;">
          <span style="color: var(--text-primary); font-weight: 600;"><i class="fa-solid fa-seedling" style="color: var(--accent-gold);"></i> ${m.name}</span>
          <span class="banner-badge" style="background: var(--bg-card); color: var(--accent-gold); border: 1px solid var(--accent-gold-border); font-size: 0.72rem;">${m.count} tra cứu</span>
        </div>
      `).join('');
    }

    // 4. Top Queries & Articles
    const queriesList = document.getElementById('analytics-top-queries-list');
    if (queriesList) {
      const queriesHTML = (data.top_queries || []).slice(0, 4).map(q => `
        <span style="background: var(--bg-surface); border: 1px solid var(--border-medium); padding: 0.2rem 0.5rem; border-radius: 12px; font-size: 0.75rem; color: var(--text-primary);">
          🔍 ${q.query} (${q.count})
        </span>
      `).join(' ');

      const articlesHTML = (data.top_articles || []).slice(0, 2).map(a => `
        <div style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 0.4rem;">
          <i class="fa-solid fa-file-lines" style="color: var(--accent-gold);"></i> <strong>${a.title}</strong>: <span style="color: var(--accent-gold);">${a.views || 0} xem</span>
        </div>
      `).join('');

      queriesList.innerHTML = `
        <div style="margin-bottom: 0.5rem; font-size: 0.78rem; color: var(--text-muted); font-weight: 600;">TỪ KHÓA TÌM KIẾM NHIỀU:</div>
        <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.65rem;">${queriesHTML}</div>
        <div style="border-top: 1px dashed var(--border-subtle); padding-top: 0.4rem;">
          <div style="font-size: 0.78rem; color: var(--text-muted); font-weight: 600; margin-bottom: 0.3rem;">BÀI KHẢO LUẬN XEM NHẤT:</div>
          ${articlesHTML}
        </div>
      `;
    }
  }

  // 6.5 Kệ Sách Động Theo Thể Loại & Chọn Chương Mở Đọc
  renderGenreBookshelf(genreKey) {
    const shelfContainer = document.getElementById('genre-bookshelf');
    if (!shelfContainer) return;

    this.currentShelfGenre = genreKey;
    shelfContainer.classList.remove('hidden');

    const genreGuide = hermeneuticsEngine.getGenreGuide(genreKey);
    let genreTitle = 'Tất Cả 66 Sách Kinh Thánh';
    let genreIcon = 'fa-book-bible';
    let genreColor = 'var(--accent-gold)';
    let genreTip = 'Toàn bộ 66 sách Kinh Thánh gồm 39 sách Cựu Ước và 27 sách Tân Ước. Chọn bất kỳ sách nào bên dưới để mở đọc và đối chiếu song song.';

    if (genreKey !== 'all' && genreGuide) {
      genreTitle = `Thể Loại: ${genreGuide.name_vi}`;
      genreIcon = genreGuide.icon || 'fa-layer-group';
      genreColor = genreGuide.color || 'var(--accent-gold)';
      const principle = (genreGuide.hermeneutical_principles && genreGuide.hermeneutical_principles[0]) 
        || genreGuide.core_definition 
        || 'Hiểu đúng thể loại văn chương là chìa khóa mở ra lẽ thật của Lời Chúa.';
      genreTip = principle;
    }

    const books = genreKey === 'all' 
      ? bibleEngine.books 
      : bibleEngine.books.filter(b => b.genre === genreKey);

    let html = `
      <div class="shelf-header" style="--genre-shelf-color: ${genreColor};">
        <div class="shelf-title">
          <i class="fa-solid ${genreIcon} shelf-title-icon" style="color: ${genreColor};"></i>
          <span>${genreTitle}</span>
          <span class="shelf-count-pill">${books.length} Sách</span>
        </div>
        <div class="shelf-guideline-tip" style="--genre-shelf-color: ${genreColor};">
          <i class="fa-solid fa-lightbulb" style="color: var(--accent-gold); margin-right: 0.35rem;"></i>
          <strong>Nguyên tắc:</strong> ${genreTip}
        </div>
        <button class="shelf-close-btn" id="shelf-close-btn" title="Thu gọn kệ sách">
          <i class="fa-solid fa-chevron-up"></i> Thu Gọn
        </button>
      </div>

      <!-- Danh Sách Sách Trong Thể Loại -->
      <div class="shelf-books-grid" id="shelf-books-grid">
    `;

    books.forEach(b => {
      const isCurrentBook = b.id === state.currentBook;
      const testamentStr = b.testament === 'OT' ? 'Cựu Ước' : 'Tân Ước';
      const bColor = `var(--genre-${b.genre}, var(--accent-gold))`;

      html += `
        <div class="shelf-book-card ${isCurrentBook ? 'active-book' : ''}" data-book-id="${b.id}" style="--genre-color: ${bColor};">
          <div>
            <div class="shelf-book-name">
              <span>${b.name_vi}</span>
              <span style="font-size: 0.72rem; color: var(--text-muted); font-weight: normal;">${b.name_en}</span>
            </div>
            <div class="shelf-book-meta">
              <span>${testamentStr}</span> • <span>${b.chapters_count} Chương</span> • <span>${b.id}</span>
            </div>
            <div class="shelf-book-theme" title="${b.theme || ''}">
              ${b.theme || 'Khám phá Lời Hằng Sống với ánh sáng của Thánh Linh.'}
            </div>
          </div>
          <div class="shelf-book-footer">
            <span class="shelf-action-label"><i class="fa-solid fa-book-open"></i> Mở Chọn Chương</span>
            <i class="fa-solid fa-angle-right" style="font-size: 0.75rem;"></i>
          </div>
        </div>
      `;
    });

    html += `
      </div>

      <!-- Khay Chọn Chương Cụ Thể (Shelf Chapters Tray) -->
      <div id="shelf-chapters-tray" class="shelf-chapters-tray">
        <!-- Render nội dung chương của sách đang chọn -->
      </div>
    `;

    shelfContainer.innerHTML = html;

    // Gắn sự kiện nút Thu Gọn
    shelfContainer.querySelector('#shelf-close-btn')?.addEventListener('click', () => {
      shelfContainer.classList.add('hidden');
    });

    // Gắn sự kiện click từng thẻ sách
    shelfContainer.querySelectorAll('.shelf-book-card').forEach(card => {
      card.addEventListener('click', () => {
        const bookId = card.dataset.bookId;
        this.selectShelfBook(bookId);
      });
    });

    // Mặc định chọn sách hiện tại hoặc sách đầu tiên trong danh sách
    const initialBook = books.find(b => b.id === state.currentBook) || books[0];
    if (initialBook) {
      this.selectShelfBook(initialBook.id, false);
    }
  }

  selectShelfBook(bookId, loadPassageImmediately = false) {
    this.activeShelfBook = bookId;

    // Highlight card
    document.querySelectorAll('.shelf-book-card').forEach(card => {
      card.classList.toggle('active-book', card.dataset.bookId === bookId);
    });

    const book = bibleEngine.getBookById(bookId);
    if (!book) return;

    const tray = document.getElementById('shelf-chapters-tray');
    if (!tray) return;

    tray.classList.remove('hidden');

    const isOT = book.testament === 'OT';
    const testamentBadge = isOT ? 'Cựu Ước' : 'Tân Ước';
    const bColor = `var(--genre-${book.genre}, var(--accent-gold))`;

    let trayHTML = `
      <div class="tray-header">
        <div class="tray-title">
          <i class="fa-solid fa-book-bookmark" style="color: ${bColor};"></i>
          <span>Danh Sách Đoạn: <strong style="color: var(--text-primary);">${book.name_vi}</strong> (${book.name_en})</span>
          <span style="font-size: 0.78rem; background: rgba(255,255,255,0.06); padding: 0.2rem 0.5rem; border-radius: 4px; color: var(--text-muted);">
            ${testamentBadge} • ${book.chapters_count} Đoạn • Trước giả: ${book.author || 'Được Thánh Linh cảm thúc'}
          </span>
        </div>
        <div style="display: flex; gap: 0.5rem; align-items: center;">
          <button id="tray-read-ch1-btn" style="background: var(--accent-gold); color: #000; font-weight: 700; border: none; padding: 0.35rem 0.85rem; border-radius: 6px; cursor: pointer; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 0.35rem;">
            <i class="fa-solid fa-play"></i> Đọc Ngay Đoạn 1
          </button>
        </div>
      </div>
      <div style="font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.65rem;">
        <i class="fa-solid fa-arrow-pointer" style="color: var(--accent-gold);"></i> Nhấp vào bất kỳ đoạn nào bên dưới để mở đọc trực tiếp và đối chiếu song song:
      </div>
      <div class="tray-chapters-list">
    `;

    for (let c = 1; c <= book.chapters_count; c++) {
      const isCurrent = (book.id === state.currentBook && c === state.currentChapter);
      trayHTML += `
        <button class="tray-chapter-btn ${isCurrent ? 'current-ch' : ''}" data-chapter="${c}" title="Mở đọc ${book.name_vi} đoạn ${c}">
          Đoạn ${c}
        </button>
      `;
    }

    trayHTML += `</div>`;
    tray.innerHTML = trayHTML;

    // Sự kiện nút "Đọc Ngay Đoạn 1"
    tray.querySelector('#tray-read-ch1-btn')?.addEventListener('click', () => {
      this.openPassageFromShelf(book.id, 1);
    });

    // Sự kiện click từng nút đoạn
    tray.querySelectorAll('.tray-chapter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const ch = parseInt(btn.dataset.chapter, 10);
        this.openPassageFromShelf(book.id, ch);
      });
    });

    if (loadPassageImmediately) {
      this.openPassageFromShelf(book.id, 1);
    }
  }

  openPassageFromShelf(bookId, chapterNum) {
    state.setPassage(bookId, chapterNum, 1);
    state.setActiveView('bible');

    // Cập nhật nút đoạn active trong tray
    document.querySelectorAll('.tray-chapter-btn').forEach(btn => {
      btn.classList.toggle('current-ch', parseInt(btn.dataset.chapter, 10) === chapterNum);
    });

    // Cuộn mượt xuống Focus Reader
    const reader = document.getElementById('focus-reader');
    if (reader) {
      reader.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const book = bibleEngine.getBookById(bookId);
    console.log(`📖 Đã mở: ${book?.name_vi || bookId} - Đoạn ${chapterNum}`);
  }

  updateShelfActiveState(bookId, chapterNum) {
    document.querySelectorAll('.shelf-book-card').forEach(card => {
      card.classList.toggle('active-book', card.dataset.bookId === bookId);
    });
    document.querySelectorAll('.tray-chapter-btn').forEach(btn => {
      btn.classList.toggle('current-ch', parseInt(btn.dataset.chapter, 10) === chapterNum);
    });
  }

  // 7. Modals: Book Picker & Version Selector (Gọn gàng, Text-focused, Tìm kiếm tức thì)
  populateBookPicker(testament = 'OT', searchQuery = '') {
    const grid = document.getElementById('books-grid');
    if (!grid) return;

    this.currentPickerTestament = testament || this.currentPickerTestament || 'OT';

    // Chuẩn hóa từ khóa tìm kiếm (bỏ dấu tiếng Việt, chữ thường)
    const normQ = (searchQuery || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .trim();

    let displayBooks = [];
    const isSearching = normQ.length > 0;

    if (isSearching) {
      grid.setAttribute('data-testament', 'search');
      grid.style.removeProperty('--rows-4');
      grid.style.removeProperty('--rows-3');
      grid.style.removeProperty('--rows-2');
      // Khi tìm kiếm: Tìm tức thì trên toàn bộ 66 sách (hỗ trợ đầy đủ tên có dấu, không dấu & viết tắt như stk, tv, cn, mt, cv, rm, 1co, kh...)
      displayBooks = bibleEngine.matchBooksByQuery(searchQuery);
    } else {
      grid.setAttribute('data-testament', testament);
      displayBooks = bibleEngine.books.filter(b => b.testament === testament);
      const count = displayBooks.length;
      grid.style.setProperty('--rows-4', Math.ceil(count / 4));
      grid.style.setProperty('--rows-3', Math.ceil(count / 3));
      grid.style.setProperty('--rows-2', Math.ceil(count / 2));
    }

    if (isSearching && displayBooks.length === 0) {
      grid.innerHTML = `
        <div class="book-search-empty">
          <i class="fa-solid fa-circle-exclamation" style="font-size: 1.5rem; margin-bottom: 0.5rem; display: block; opacity: 0.6;"></i>
          Không tìm thấy sách nào khớp với "<strong>${searchQuery}</strong>"
        </div>
      `;
      return;
    }

    let html = '';
    displayBooks.forEach(b => {
      const tagHtml = isSearching ? `<span class="book-item-tag book-tag-${b.testament.toLowerCase()}">${b.testament === 'OT' ? 'Cựu' : 'Tân'}</span>` : '';
      html += `
        <div class="book-card-item" data-book-id="${b.id}" title="${b.name_vi} (${b.chapters_count} đoạn)">
          <div class="book-item-left">
            ${tagHtml}
            <span class="book-item-name">${b.name_vi}</span>
          </div>
          <span class="book-item-chaps">${b.chapters_count}</span>
        </div>
      `;
    });
    grid.innerHTML = html;

    grid.querySelectorAll('.book-card-item').forEach(card => {
      card.addEventListener('click', () => {
        const bookId = card.dataset.bookId;
        this.openChaptersSelector(bookId);
      });
    });
  }

  openChaptersSelector(bookId) {
    const book = bibleEngine.getBookById(bookId);
    if (!book) return;

    const booksGrid = document.getElementById('books-grid');
    const chaptersGrid = document.getElementById('chapters-grid');
    const searchBar = document.getElementById('book-picker-search-bar');
    const tabs = document.getElementById('book-picker-tabs');
    if (!chaptersGrid || !booksGrid) return;

    booksGrid.classList.add('hidden');
    if (searchBar) searchBar.classList.add('hidden');
    if (tabs) tabs.classList.add('hidden');
    chaptersGrid.classList.remove('hidden');

    let html = `
      <div class="chapters-header">
        <button id="back-to-books-btn" class="chapters-back-btn">
          <i class="fa-solid fa-arrow-left"></i> Chọn Sách Khác
        </button>
        <span class="chapters-book-title">${book.name_vi} (${book.chapters_count} Đoạn)</span>
      </div>
    `;

    for (let c = 1; c <= book.chapters_count; c++) {
      const isCur = (bookId === state.currentBook && c === state.currentChapter);
      html += `<button class="chapter-btn ${isCur ? 'active-ch' : ''}" data-chapter="${c}">${c}</button>`;
    }
    chaptersGrid.innerHTML = html;

    chaptersGrid.querySelector('#back-to-books-btn')?.addEventListener('click', () => {
      chaptersGrid.classList.add('hidden');
      booksGrid.classList.remove('hidden');
      if (searchBar) searchBar.classList.remove('hidden');
      if (tabs) tabs.classList.remove('hidden');
    });

    chaptersGrid.querySelectorAll('.chapter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const ch = parseInt(btn.dataset.chapter, 10);
        state.setPassage(bookId, ch, 1);
        document.getElementById('book-picker-modal')?.classList.add('hidden');
        chaptersGrid.classList.add('hidden');
        booksGrid.classList.remove('hidden');
        if (searchBar) searchBar.classList.remove('hidden');
        if (tabs) tabs.classList.remove('hidden');
      });
    });
  }

  populateVersionSelector(activeCategory = 'vi') {
    this.activeVersionCategory = activeCategory || this.activeVersionCategory || 'vi';
    const container = document.getElementById('versions-checkbox-list');
    if (!container) return;

    // Filter translations based on category
    let filtered = ALL_TRANSLATIONS;
    if (this.activeVersionCategory === 'vi') {
      filtered = ALL_TRANSLATIONS.filter(t => t.category === 'Tiếng Việt');
    } else if (this.activeVersionCategory === 'ethnic') {
      filtered = ALL_TRANSLATIONS.filter(t => t.category === 'Sắc Tộc');
    } else if (this.activeVersionCategory === 'intl') {
      filtered = ALL_TRANSLATIONS.filter(t => t.category === 'Quốc Tế' || t.category === 'Nguyên Ngữ');
    }

    let html = '';
    filtered.forEach(t => {
      const isChecked = state.activeVersions.includes(t.id);
      const isEthnic = t.category === 'Sắc Tộc';
      const codeDisplay = (t.code && t.code !== t.id) ? `${t.id} (${t.code})` : t.id;
      html += `
        <label class="version-option-card ${isChecked ? 'selected' : ''}">
          <input type="checkbox" value="${t.id}" ${isChecked ? 'checked' : ''}>
          <div class="version-option-content">
            <div class="version-option-header">
              <span class="version-badge-code">${codeDisplay}</span>
              ${isEthnic ? `<span class="version-badge-ethnic">Sắc Tộc</span>` : ''}
              <span class="version-option-name">${t.name}</span>
            </div>
          </div>
        </label>
      `;
    });
    container.innerHTML = html;

    // Attach checkbox changes
    container.querySelectorAll('input[type="checkbox"]').forEach(box => {
      box.addEventListener('change', () => {
        state.toggleVersion(box.value);
        box.closest('.version-option-card')?.classList.toggle('selected', box.checked);
        this.updateSelectedVersionsSummary();
      });
    });

    this.updateSelectedVersionsSummary();

    // Update active tab button style
    document.querySelectorAll('.version-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.vtab === this.activeVersionCategory);
    });
  }

  updateSelectedVersionsSummary() {
    const summaryEl = document.getElementById('selected-versions-summary');
    if (summaryEl) {
      summaryEl.textContent = `Đang chọn: ${state.activeVersions.length} bản dịch (${state.activeVersions.join(', ')})`;
    }
  }

  updatePrimaryVersionLabel() {
    const label = document.getElementById('primary-version-label');
    const drawerLabel = document.getElementById('mobile-drawer-primary-version-label');
    if (!label) return;
    const transObj = ALL_TRANSLATIONS.find(t => t.id === state.primaryVersion || t.code === state.primaryVersion);
    let text = state.primaryVersion || 'BTT 1925';
    if (transObj) {
      if (transObj.id === 'BTT') {
        text = 'BTT 1925';
      } else {
        text = transObj.id;
      }
    }
    label.textContent = text;
    if (drawerLabel) {
      drawerLabel.textContent = transObj ? `${transObj.id} (${transObj.name})` : text;
    }
    const trigger = document.getElementById('primary-version-trigger');
    if (trigger && transObj) {
      trigger.title = `Bản dịch đọc chính: ${transObj.name} (${transObj.category}) - Nhấp để đổi`;
    }
  }

  populatePrimaryVersionSelector() {
    const container = document.getElementById('primary-version-list');
    if (!container) return;

    const categories = [
      { id: 'vi', title: 'Bản Dịch Tiếng Việt Phổ Biến (Tin Lành)', icon: 'fa-flag', filter: t => t.category === 'Tiếng Việt' && t.id !== 'CGKPV' },
      { id: 'cgkpv', title: 'Bản Dịch Công Giáo Chính Thống (CGKPV)', icon: 'fa-cross', filter: t => t.id === 'CGKPV' },
      { id: 'ethnic', title: 'Bản Dịch Các Thứ Tiếng Sắc Tộc Việt Nam (HTTLVN)', icon: 'fa-mountain', filter: t => t.category === 'Sắc Tộc' },
      { id: 'intl', title: 'Bản Dịch Kinh Điển Quốc Tế & Nguyên Ngữ Hy Lạp/Hê-bơ-rơ', icon: 'fa-globe', filter: t => t.category === 'Quốc Tế' || t.category === 'Nguyên Ngữ' }
    ];

    let html = '';
    categories.forEach(cat => {
      const transList = ALL_TRANSLATIONS.filter(cat.filter);
      if (transList.length === 0) return;

      html += `
        <div class="primary-version-category-section">
          <div class="primary-version-category-title">
            <i class="fa-solid ${cat.icon}"></i> ${cat.title}
          </div>
          <div class="primary-version-grid">
      `;

      transList.forEach(t => {
        const isActive = state.primaryVersion === t.id;
        html += `
          <div class="primary-version-item ${isActive ? 'active' : ''}" data-version-id="${t.id}" title="Chọn đọc ${t.name}">
            <div class="pvi-info">
              <div class="pvi-name">
                ${isActive ? '<i class="fa-solid fa-circle-check" style="color: var(--accent-gold); margin-right: 0.35rem;"></i>' : ''}
                ${t.name}
              </div>
              <div class="pvi-note">${t.note || t.category}</div>
            </div>
            <span class="pvi-badge">${t.id}</span>
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    });

    container.innerHTML = html;

    container.querySelectorAll('.primary-version-item').forEach(item => {
      item.addEventListener('click', () => {
        const vId = item.dataset.versionId;
        state.setPrimaryVersion(vId);
        document.getElementById('primary-version-modal')?.classList.add('hidden');
      });
    });
  }

  // Hiển thị trực quan từng chữ bản dịch Interlinear (Hê-bơ-rơ / Hy Lạp) theo chuẩn 3 tầng:
  // Tầng 1: Nguyên bản ở trên cùng (Hebrew / Greek)
  // Tầng 2: Phiên âm ở dưới kèm mã Strong's
  // Tầng 3: Dịch ở dưới cùng bằng tiếng Anh cho từng từ
  renderInterlinearWordTiles(item, bookId, chapterNum, verseNum = null) {
    const book = bibleEngine.getBookById(bookId);
    const isOT = book?.testament === 'OT';
    const pdfUrl = item.scripture4all_pdf || bibleEngine.getScripture4AllPdfUrl(bookId, chapterNum);
    const sourceTitle = isOT 
      ? 'Cựu Ước Hê-bơ-rơ (Westminster Leningrad Codex - WLC)' 
      : 'Tân Ước Hy Lạp (Scrivener Textus Receptus - ScrTR)';

    let words = item.interlinear_words;
    if (!words || !Array.isArray(words) || words.length === 0) {
      // Parse tokens from item.text e.g. "WORD (translit - strong - gloss)"
      words = [];
      const tokenRegex = /([^\s\(\)]+)\s*\(([^)]+)\)/g;
      let m;
      while ((m = tokenRegex.exec(item.text)) !== null) {
        const orig = m[1];
        const parts = m[2].split(' - ').map(s => s.trim());
        const translit = parts[0] || '';
        const strong = parts[1] || '';
        const gloss = parts.slice(2).join(' - ') || '';
        words.push({ orig, translit, strong, gloss, meaning_vi: gloss });
      }
    }

    const currentVNum = verseNum || state.currentVerse || 1;
    const verseCoord = `${chapterNum}:${currentVNum}`;

    const cleanEnglishGloss = (gloss) => {
      if (!gloss || typeof gloss !== 'string') return '';
      let g = gloss.replace(/[·•]/g, ' ');
      g = g.replace(/\s*\/\s*\d+$/g, '');
      if (g === '»') return '[obj]';
      if (g === 'and·»' || g === 'and »') return 'and [obj]';
      return g.trim();
    };

    let tilesHtml = '';
    if (words && words.length > 0) {
      tilesHtml = words.map(w => {
        const cleanedGloss = cleanEnglishGloss(w.gloss);
        const tooltipParts = [
          w.meaning_vi ? `Tiếng Việt: ${w.meaning_vi}` : '',
          w.strong ? `Strong's: ${w.strong}` : '',
          w.pos ? `Ngữ pháp: ${w.pos}` : ''
        ].filter(Boolean);
        const safeTooltip = tooltipParts.join(' • ').replace(/"/g, '&quot;');

        return `
          <div class="s4a-word-col interlinear-word-tile" title="${safeTooltip}">
            <div class="s4a-orig tile-orig ${isOT ? 'hebrew-text orig-hebrew' : 'greek-text orig-greek'}" ${isOT ? 'dir="rtl"' : 'dir="ltr"'}>${w.orig || ''}</div>
            <div class="s4a-translit-row tile-translit-row">
              <span class="s4a-translit tile-translit">${w.translit || ''}</span>
              ${w.strong ? `<span class="s4a-strong tile-strong">${w.strong}</span>` : ''}
            </div>
            <div class="s4a-gloss tile-gloss">${cleanedGloss.toUpperCase()}</div>
          </div>
        `;
      }).join('');
    } else {
      tilesHtml = `<div class="s4a-raw-text">${item.text}</div>`;
    }

    return `
      <div class="s4a-interlinear-wrapper interlinear-container">
        <div class="s4a-interlinear-header interlinear-header-bar">
          <span class="s4a-source-badge source-tag"><i class="fa-solid fa-scroll"></i> ${sourceTitle}</span>
          ${pdfUrl ? `
            <a href="${pdfUrl}" target="_blank" rel="noopener noreferrer" class="btn-s4a-link" title="Mở file PDF gốc từ Scripture4All.org">
              <i class="fa-solid fa-file-pdf"></i> Xem PDF Gốc Scripture4All.org
            </a>
          ` : ''}
        </div>
        <div class="s4a-interlinear-content ${isOT ? 'rtl-flow rtl-direction' : 'ltr-flow ltr-direction'}">
          <span class="s4a-verse-tag">${verseCoord}</span>
          <div class="s4a-words-stream interlinear-words-grid ${isOT ? 'rtl-stream' : 'ltr-stream'}">
            ${tilesHtml}
          </div>
        </div>
      </div>
    `;
  }

  // Mở cửa sổ đọc độc lập theo bản dịch đã chọn mà không ảnh hưởng cửa sổ chính
  async openPopoutReader(bookId, chapterNum, versionId, targetVerseNum = 1) {
    const modal = document.getElementById('popout-reader-modal');
    const body = document.getElementById('popout-reader-body');
    const badge = document.getElementById('popout-version-badge');
    const title = document.getElementById('popout-reader-title');
    const refTag = document.getElementById('popout-current-ref-display');
    const subtitle = document.getElementById('popout-reader-subtitle');
    if (!modal || !body) return;

    const book = bibleEngine.getBookById(bookId) || { id: bookId, name_vi: bookId, chapters_count: 1 };
    const transObj = ALL_TRANSLATIONS.find(t => t.id === versionId || t.code === versionId) || { id: versionId, name: versionId, category: 'Bản Dịch' };

    if (badge) {
      badge.textContent = transObj.id;
      badge.title = `${transObj.name} (${transObj.category || 'Bản Dịch'})`;
    }
    if (title) {
      title.innerHTML = `${book.name_vi} - Đoạn ${chapterNum}`;
    }
    if (refTag) {
      refTag.textContent = `${book.name_vi} ${chapterNum} • ${transObj.id}`;
    }
    
    if (subtitle) {
      subtitle.textContent = `${transObj.name}`;
    }

    const prevBtn = document.getElementById('popout-prev-chapter-btn');
    const nextBtn = document.getElementById('popout-next-chapter-btn');
    const maxCh = book.chapters_count || 1;
    if (prevBtn) prevBtn.disabled = (chapterNum <= 1);
    if (nextBtn) nextBtn.disabled = (chapterNum >= maxCh);

    modal.dataset.currentBook = bookId;
    modal.dataset.currentChapter = chapterNum;
    modal.dataset.currentVersion = versionId;
    modal.dataset.currentVerse = targetVerseNum;

    body.innerHTML = `
      <div style="text-align: center; padding: 3rem 0;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent-gold);"></i>
        <p style="margin-top: 1rem; color: var(--text-muted);">Đang tải toàn bộ phân đoạn theo bản dịch ${transObj.name}...</p>
      </div>
    `;
    modal.classList.remove('hidden');

    let passageData = await bibleEngine.loadPassage(bookId, chapterNum);
    await bibleEngine.ensurePassageTranslations(bookId, chapterNum, [versionId]);
    const updatedPassage = bibleEngine.passagesCache[`${bookId}.${chapterNum}`] || passageData;

    let versesHtml = '';
    updatedPassage.verses.forEach(v => {
      let vText = '';
      if (v.translations && (v.translations[versionId] || (transObj.code && v.translations[transObj.code]))) {
        vText = v.translations[versionId] || v.translations[transObj.code];
      } else {
        vText = bibleEngine.generateVerseTranslation(v, versionId, book, chapterNum);
      }
      if (!vText || typeof vText !== 'string') {
        vText = v.text_primary;
      }

      const isTarget = v.verse_num == targetVerseNum;
      if (versionId === 'INTERLINEAR') {
        const itemObj = {
          version_id: 'INTERLINEAR',
          text: vText,
          interlinear_words: v.interlinear_words,
          scripture4all_pdf: v.scripture4all_pdf
        };
        const renderedTiles = this.renderInterlinearWordTiles(itemObj, bookId, chapterNum, v.verse_num);
        versesHtml += `
          <div class="popout-verse-item popout-interlinear-item ${isTarget ? 'verse-focus-target' : ''}" data-verse="${v.verse_num}">
            ${renderedTiles}
          </div>
        `;
      } else {
        const isEthnicPopout = bibleEngine.isEthnicVersion(versionId);
        versesHtml += `
          <div class="popout-verse-item ${isTarget ? 'verse-focus-target' : ''}" data-verse="${v.verse_num}">
            <span class="popout-vnum">${v.verse_num}</span>
            <span class="popout-vtext${isEthnicPopout ? ' ethnic-script-text' : ''}"${isEthnicPopout ? ` data-version-code="${versionId}"` : ''}>${bibleEngine.cleanScriptureText(vText, versionId)}</span>
          </div>
        `;
      }
    });

    body.innerHTML = versesHtml;

    setTimeout(() => {
      const targetEl = body.querySelector('.verse-focus-target');
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        body.scrollTop = 0;
      }
    }, 120);
  }

  openHTTLVNSearchModal(initialQuery = '', options = {}) {
    document.getElementById('search-dropdown')?.classList.add('hidden');
    document.getElementById('search-dropdown-backdrop')?.classList.add('hidden');
    const modal = document.getElementById('httlvn-search-modal');
    const card = modal?.querySelector('.httlvn-search-card');
    const input = document.getElementById('httlvn-search-query');
    if (!modal) return;

    bibleEngine.loadSearchData();

    if (options.version) {
      const versionSelect = document.getElementById('httlvn-filter-version');
      if (versionSelect) {
        if (options.version === 'BTT') versionSelect.value = 'VI1934';
        else versionSelect.value = options.version;
      }
    }

    modal.classList.remove('hidden');
    if (initialQuery && input) {
      input.value = initialQuery;
      this.executeHTTLVNModalSearch('all', options);
    } else {
      card?.classList.remove('has-results');
      if (input) input.focus();
    }
  }

  async executeHTTLVNModalSearch(activeFilter = 'all', options = {}) {
    const input = document.getElementById('httlvn-search-query');
    const query = (input?.value || '').trim();
    if (!query) return;

    const versionSelect = document.getElementById('httlvn-filter-version');
    const scopeSelect = document.getElementById('httlvn-filter-scope');
    const statsBar = document.getElementById('httlvn-search-stats');
    const statsText = document.getElementById('httlvn-stats-text');
    const resultsContainer = document.getElementById('httlvn-search-results');

    const versionCode = versionSelect?.value || 'VI1934';
    const scope = scopeSelect?.value || 'all';

    if (resultsContainer) {
      resultsContainer.innerHTML = `
        <div class="search-empty-state">
          <i class="fa-solid fa-spinner fa-spin" style="font-size: 2.2rem; color: var(--accent-gold);"></i>
          <p style="margin-top: 1rem;">Đang tra cứu từ khóa <b>"${query}"</b> theo chuẩn Hội Thánh Tin Lành Việt Nam...</p>
        </div>
      `;
    }

    if (!bibleEngine.isSearchDataLoaded) {
      await bibleEngine.loadSearchData();
    }

    let startSlug = 'sa';
    let endSlug = 'kh';
    if (options.fromBook && options.toBook) {
      const fromObj = bibleEngine.getBookById(options.fromBook);
      const toObj = bibleEngine.getBookById(options.toBook);
      if (fromObj && fromObj.httlvn_slug) startSlug = fromObj.httlvn_slug;
      if (toObj && toObj.httlvn_slug) endSlug = toObj.httlvn_slug;
    } else if (scope === 'OT') { startSlug = 'sa'; endSlug = 'ma'; }
    else if (scope === 'NT') { startSlug = 'mat'; endSlug = 'kh'; }
    else if (scope === 'torah') { startSlug = 'sa'; endSlug = 'phu'; }
    else if (scope === 'gospels') { startSlug = 'mat'; endSlug = 'gi'; }
    else if (scope === 'epistles') { startSlug = 'ro'; endSlug = 'giu'; }

    const res = await bibleEngine.searchHTTLVN(query, versionCode, startSlug, endSlug);
    this.currentHTTLVNResults = res.items || [];

    const otBookIds = ['GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'];

    const countAll = this.currentHTTLVNResults.length;
    const countOT = this.currentHTTLVNResults.filter(it => otBookIds.includes(it.book_id)).length;
    const countNT = countAll - countOT;

    if (statsBar && statsText) {
      statsBar.classList.remove('hidden');
      statsText.innerHTML = `Với từ khóa: <b>"${query}"</b> đã tìm thấy <b>${res.total}</b> kết quả${res.time_ms ? ` (trong <b>${res.time_ms}</b> ms)` : ''}.`;

      const elAll = document.getElementById('stats-count-all');
      const elOT = document.getElementById('stats-count-ot');
      const elNT = document.getElementById('stats-count-nt');
      if (elAll) elAll.textContent = countAll;
      if (elOT) elOT.textContent = countOT;
      if (elNT) elNT.textContent = countNT;

      document.querySelectorAll('.httlvn-stats-tabs .stats-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.filter === activeFilter);
      });
    }

    let displayItems = this.currentHTTLVNResults;
    if (activeFilter === 'OT') {
      displayItems = this.currentHTTLVNResults.filter(it => otBookIds.includes(it.book_id));
    } else if (activeFilter === 'NT') {
      displayItems = this.currentHTTLVNResults.filter(it => !otBookIds.includes(it.book_id));
    }

    if (displayItems.length === 0) {
      resultsContainer.innerHTML = `
        <div class="search-empty-state">
          <i class="fa-solid fa-face-frown"></i>
          <p>Không tìm thấy câu Kinh Thánh nào phù hợp với từ khóa <b>"${query}"</b>.</p>
        </div>
      `;
      return;
    }

    let html = '';
    displayItems.forEach((item, i) => {
      const isCoord = item.is_coordinate_match;
      const vEndAttr = item.verse_end ? `data-vend="${item.verse_end}"` : '';
      const verAttr = item.version_code ? `data-ver="${item.version_code}"` : '';
      html += `
        <div class="httlvn-result-item ${isCoord ? 'httlvn-coord-highlight' : ''}" data-book="${item.book_id}" data-ch="${item.chapter}" data-v="${item.verse}" ${vEndAttr} ${verAttr} style="${isCoord ? 'border: 1.5px solid var(--accent-gold); background: rgba(212, 175, 55, 0.1);' : ''}">
          <div class="httlvn-result-header">
            <span class="httlvn-result-ref">
              <i class="fa-solid ${isCoord ? 'fa-location-dot' : 'fa-scroll'}" style="color: var(--accent-gold); font-size: 0.85rem;"></i>
              ${item.ref}${item.version_code ? ` <span style="opacity:0.75;font-size:0.76rem;">(${item.version_code})</span>` : ''}
              ${isCoord ? '<span class="badge-coord-tag">ĐÚNG CÂU KINH THÁNH</span>' : ''}
            </span>
            <span class="httlvn-result-index" style="display:inline-flex;align-items:center;gap:0.35rem;">
              ${isCoord ? `<button type="button" class="omni-dv-btn httlvn-coord-share-btn" data-book="${item.book_id}" data-ch="${item.chapter}" data-v="${item.verse}" ${vEndAttr} ${verAttr} title="Chia sẻ câu Kinh Thánh này kèm link web"><i class="fa-solid fa-share-nodes"></i> Chia sẻ</button>` : ''}
              <span>${isCoord ? '<i class="fa-solid fa-arrow-right"></i> Đọc cả đoạn' : `#${item.index || i + 1}`}</span>
            </span>
          </div>
          <div class="httlvn-result-snippet" style="${isCoord ? 'font-size: 1rem; line-height: 1.65; color: var(--text-primary); margin-top: 0.35rem;' : ''}">
            ${item.snippet}
          </div>
        </div>
      `;
    });

    resultsContainer.innerHTML = html;
    resultsContainer.scrollTop = 0;
    document.querySelector('#httlvn-search-modal .httlvn-search-card')?.classList.add('has-results');

    resultsContainer.querySelectorAll('.httlvn-coord-share-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        verseShareEngine.openShareModal({
          bookId: btn.dataset.book,
          chapter: parseInt(btn.dataset.ch, 10) || 1,
          verseStart: parseInt(btn.dataset.v, 10) || 1,
          verseEnd: parseInt(btn.dataset.vend, 10) || parseInt(btn.dataset.v, 10) || 1,
          versionCode: btn.dataset.ver || state.primaryVersion || 'BTT'
        });
      });
    });

    resultsContainer.querySelectorAll('.httlvn-result-item').forEach(itemEl => {
      itemEl.addEventListener('click', () => {
        const b = itemEl.dataset.book;
        const c = parseInt(itemEl.dataset.ch, 10);
        const v = parseInt(itemEl.dataset.v, 10);
        this.navigateToPassage(b, c, v);
        document.getElementById('httlvn-search-modal')?.classList.add('hidden');
      });
    });
  }

  updateActiveVersionsCount() {
    const label = document.getElementById('active-versions-count');
    if (label) {
      label.textContent = `${state.activeVersions.length} Bản Dịch`;
    }
  }

  // 8. Event Binding

  // --- FULL CMS v3.0: Quản Trị Cổng Tĩnh Nguyện, Hiệu Đính Lời Chúa & Media Mùa ---
  renderPortalDevotion() {
    const data = devotionCalendarEngine.getDevotionForDate(devotionCalendarEngine.currentDate, storage);
    if (!data) return;

    // Cập nhật nhãn ngày hiển thị & giá trị ô input ngày
    const dateTextEl = document.getElementById('devotion-current-date-text');
    if (dateTextEl) {
      dateTextEl.textContent = data.dateStr || devotionCalendarEngine.formatDateVi();
    }
    const nativeDateInput = document.getElementById('devotion-native-date-input');
    if (nativeDateInput) {
      nativeDateInput.value = devotionCalendarEngine.formatDateInput();
    }
    const todayBtn = document.getElementById('devotion-today-btn');
    if (todayBtn) {
      if (devotionCalendarEngine.isToday(devotionCalendarEngine.currentDate)) {
        todayBtn.classList.remove('is-not-today');
      } else {
        todayBtn.classList.add('is-not-today');
      }
    }

    // 1. Câu Gốc
    const verseBox = document.getElementById('portal-devotion-verse-box');
    if (verseBox && data.verse) {
      const v = data.verse;
      verseBox.innerHTML = `
        <strong>${v.v ? v.v + ':' : ''}</strong> ${v.text || ''} 
        <a class="devotion-ref-tag" href="#bible/${v.book || 'HAB'}/${v.ch || 3}" data-book="${v.book || 'HAB'}" data-ch="${v.ch || 3}" data-v="${v.v || 1}" title="Nhấp để mở đọc và đối chiếu">${v.ref || ''}</a>
      `;
    }

    // 2. Lịch Đọc Kinh Thánh (4 Luồng Đọc Mỗi Ngày)
    const readingList = document.getElementById('portal-devotion-reading-list');
    if (readingList && data.reading_plan) {
      readingList.innerHTML = data.reading_plan.map(plan => {
        let passagesHtml = '';
        if (plan.passages && plan.passages.length > 0) {
          passagesHtml = plan.passages.map(p => 
            `<a class="devotion-passage-link" href="#bible/${p.book}/${p.ch}" data-book="${p.book}" data-ch="${p.ch}" ${p.v ? `data-v="${p.v}"` : ''} title="Đọc ${p.name}">${p.name}</a>`
          ).join('. ') + '.';
        } else {
          passagesHtml = `<span class="devotion-plan-text">${plan.text || ''}</span>`;
        }
        return `
          <li>
            <span class="devotion-plan-title">${plan.title}</span><br>
            ${passagesHtml}
            ${plan.audioBook ? `<button type="button" class="devotion-audio-chip" data-book="${plan.audioBook}" data-ch="${plan.audioCh || 1}" title="Nghe âm thanh ${plan.audioBook} ${plan.audioCh || 1}">NGHE</button>` : ''}
          </li>
        `;
      }).join('');
    }

    // 3. Sống Với Thánh Kinh
    const dailyArticleEl = document.getElementById('portal-devotion-daily-article');
    if (dailyArticleEl && data.daily_article) {
      const art = data.daily_article;
      dailyArticleEl.setAttribute('data-book', art.book || 'PRO');
      dailyArticleEl.setAttribute('data-ch', art.ch || 22);
      dailyArticleEl.setAttribute('data-v', art.v || 22);
      dailyArticleEl.innerHTML = `<span class="portal-arrow">○</span> <strong>${art.title}</strong> <em>(${art.passage_ref})</em>`;
    }

    // 4. Quản trị viên button visibility
    const adminBtn = document.getElementById('admin-devotion-edit-btn');
    if (adminBtn) {
      if (state.currentUserRole === 'admin') {
        adminBtn.classList.remove('hidden');
      } else {
        adminBtn.classList.add('hidden');
      }
    }

    // Gắn sự kiện cho các liên kết vừa render (Câu gốc, các đoạn đọc 4 luồng, nút nghe audio)
    verseBox?.querySelectorAll('[data-book]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const b = el.getAttribute('data-book');
        const c = parseInt(el.getAttribute('data-ch'), 10) || 1;
        const v = parseInt(el.getAttribute('data-v'), 10) || 1;
        this.navigateToPassage(b, c, v, { stayInPortal: true });
      });
    });

    readingList?.querySelectorAll('.devotion-passage-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const b = link.getAttribute('data-book');
        const c = parseInt(link.getAttribute('data-ch'), 10) || 1;
        const v = parseInt(link.getAttribute('data-v'), 10) || 1;
        this.navigateToPassage(b, c, v, { stayInPortal: true });
      });
    });

    readingList?.querySelectorAll('.devotion-audio-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const b = btn.getAttribute('data-book');
        const c = parseInt(btn.getAttribute('data-ch'), 10) || 1;
        this.playChapterAudio(b, c, 1);
      });
    });
  }

  openAdminDevotionModal() {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }
    const modal = document.getElementById('admin-devotion-modal');
    if (!modal) return;

    const data = devotionCalendarEngine.getDevotionForDate(devotionCalendarEngine.currentDate, storage);

    if (data.verse) {
      const vRef = document.getElementById('admin-devotion-verse-ref');
      const vBook = document.getElementById('admin-devotion-verse-book');
      const vCh = document.getElementById('admin-devotion-verse-ch');
      const vV = document.getElementById('admin-devotion-verse-v');
      const vText = document.getElementById('admin-devotion-verse-text');
      if (vRef) vRef.value = data.verse.ref || '';
      if (vBook) vBook.value = data.verse.book || 'HAB';
      if (vCh) vCh.value = data.verse.ch || 3;
      if (vV) vV.value = data.verse.v || 19;
      if (vText) vText.value = data.verse.text || '';
    }

    if (data.reading_plan && data.reading_plan.length >= 4) {
      const p1 = document.getElementById('admin-devotion-plan1-text');
      const p2 = document.getElementById('admin-devotion-plan2-text');
      const p3 = document.getElementById('admin-devotion-plan3-text');
      const p4 = document.getElementById('admin-devotion-plan4-text');
      if (p1) p1.value = data.reading_plan[0]?.text || '';
      if (p2) p2.value = data.reading_plan[1]?.text || '';
      if (p3) p3.value = data.reading_plan[2]?.text || '';
      if (p4) p4.value = data.reading_plan[3]?.text || '';
    }

    if (data.daily_article) {
      const t = document.getElementById('admin-devotion-art-title');
      const r = document.getElementById('admin-devotion-art-ref');
      const c = document.getElementById('admin-devotion-art-content');
      if (t) t.value = data.daily_article.title || '';
      if (r) r.value = data.daily_article.passage_ref || '';
      if (c) c.value = data.daily_article.content || '';
    }

    modal.classList.remove('hidden');
  }

  saveAdminDevotionFromModal() {
    const current = devotionCalendarEngine.getDevotionForDate(devotionCalendarEngine.currentDate, storage);
    const verseRef = (document.getElementById('admin-devotion-verse-ref')?.value || '').trim();
    const verseBook = (document.getElementById('admin-devotion-verse-book')?.value || 'HAB').trim().toUpperCase();
    const verseCh = parseInt(document.getElementById('admin-devotion-verse-ch')?.value || '3', 10);
    const verseV = parseInt(document.getElementById('admin-devotion-verse-v')?.value || '19', 10);
    const verseText = (document.getElementById('admin-devotion-verse-text')?.value || '').trim();

    const plan1 = (document.getElementById('admin-devotion-plan1-text')?.value || '').trim();
    const plan2 = (document.getElementById('admin-devotion-plan2-text')?.value || '').trim();
    const plan3 = (document.getElementById('admin-devotion-plan3-text')?.value || '').trim();
    const plan4 = (document.getElementById('admin-devotion-plan4-text')?.value || '').trim();

    const artTitle = (document.getElementById('admin-devotion-art-title')?.value || '').trim();
    const artRef = (document.getElementById('admin-devotion-art-ref')?.value || '').trim();
    const artContent = (document.getElementById('admin-devotion-art-content')?.value || '').trim();

    const updatedData = {
      ...current,
      verse: {
        ref: verseRef || current.verse?.ref || 'Ha-ba-cúc 3:19',
        book: verseBook,
        ch: verseCh,
        v: verseV,
        text: verseText || current.verse?.text || ''
      },
      reading_plan: [
        { title: 'Cựu Ước & Tân Ước:', text: plan1 || current.reading_plan[0]?.text, audioBook: 'JER', audioCh: 20 },
        { title: 'Sáng-thế Ký - Khải-huyền:', text: plan2 || current.reading_plan[1]?.text, audioBook: 'MRK', audioCh: 14 },
        { title: 'Đọc Tân Ước Trong Ba Tháng:', text: plan3 || current.reading_plan[2]?.text, audioBook: 'LUK', audioCh: 21 },
        { title: 'Đọc Trong Ba Năm:', text: plan4 || current.reading_plan[3]?.text, audioBook: 'JOB', audioCh: 22 }
      ],
      daily_article: {
        ...current.daily_article,
        title: artTitle || current.daily_article?.title || 'Sống Với Thánh Kinh',
        passage_ref: artRef || current.daily_article?.passage_ref || 'Châm Ngôn 22',
        content: artContent || current.daily_article?.content || ''
      }
    };

    const dKey = devotionCalendarEngine.getDateKey();
    storage.saveDevotionDataForDate(dKey, updatedData);
    storage.saveDevotionData(updatedData);
    document.getElementById('admin-devotion-modal')?.classList.add('hidden');
    this.renderPortalDevotion();
    alert('Đã cập nhật nội dung Cổng Tĩnh Nguyện thành công!');
  }

  // --- Hiệu Đính Lời Chúa Handlers ---
  openAdminVerseCorrectionModal(bookId, chNum, verseNum, version = 'BTT') {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }
    const modal = document.getElementById('admin-verse-correction-modal');
    if (!modal) return;

    const bookObj = bibleEngine.getBookById(bookId);
    const bookName = bookObj?.name_vi || bookId;

    const coordLabel = document.getElementById('admin-corr-coord-label');
    const bookInput = document.getElementById('admin-corr-book');
    const chInput = document.getElementById('admin-corr-ch');
    const vInput = document.getElementById('admin-corr-v');
    const verInput = document.getElementById('admin-corr-ver');
    const textInput = document.getElementById('admin-corr-text');
    const noteInput = document.getElementById('admin-corr-note');

    if (bookInput) bookInput.value = bookId;
    if (chInput) chInput.value = chNum;
    if (vInput) vInput.value = verseNum;
    if (verInput) verInput.value = version;

    if (coordLabel) {
      coordLabel.innerHTML = `<i class="fa-solid fa-bookmark" style="color: var(--accent-gold);"></i> ${bookName} • Đoạn ${chNum}:${verseNum} • Bản Dịch: <strong>${version}</strong>`;
    }

    const existingCorr = storage.getVerseCorrection(bookId, chNum, verseNum, version);
    if (existingCorr && existingCorr.correctedText) {
      if (textInput) textInput.value = existingCorr.correctedText;
      if (noteInput) noteInput.value = existingCorr.note || '';
    } else {
      const verseEl = document.querySelector(`.verse-item[data-verse="${verseNum}"] .verse-text`);
      if (textInput) textInput.value = verseEl ? verseEl.textContent.trim() : '';
      if (noteInput) noteInput.value = '';
    }

    modal.classList.remove('hidden');
  }

  saveAdminVerseCorrectionFromModal() {
    const bookId = document.getElementById('admin-corr-book')?.value;
    const chNum = parseInt(document.getElementById('admin-corr-ch')?.value, 10);
    const verseNum = parseInt(document.getElementById('admin-corr-v')?.value, 10);
    const version = document.getElementById('admin-corr-ver')?.value || 'BTT';
    const correctedText = (document.getElementById('admin-corr-text')?.value || '').trim();
    const note = (document.getElementById('admin-corr-note')?.value || '').trim();

    if (!bookId || !chNum || !verseNum || !correctedText) {
      alert('Vui lòng nhập nội dung câu Kinh Thánh đã hiệu đính.');
      return;
    }

    storage.saveVerseCorrection({
      bookId,
      chapterNum: chNum,
      verseNum,
      version,
      correctedText,
      note
    });

    document.getElementById('admin-verse-correction-modal')?.classList.add('hidden');
    this.renderChapter(bookId, chNum);
    alert(`Đã lưu hiệu đính câu ${bookId} ${chNum}:${verseNum} (${version}) thành công!`);
  }

  resetAdminVerseCorrectionFromModal() {
    const bookId = document.getElementById('admin-corr-book')?.value;
    const chNum = parseInt(document.getElementById('admin-corr-ch')?.value, 10);
    const verseNum = parseInt(document.getElementById('admin-corr-v')?.value, 10);
    const version = document.getElementById('admin-corr-ver')?.value || 'BTT';

    if (confirm(`Bạn có chắc muốn khôi phục bản gốc của câu ${bookId} ${chNum}:${verseNum} (${version}) không?`)) {
      storage.deleteVerseCorrection(bookId, chNum, verseNum, version);
      document.getElementById('admin-verse-correction-modal')?.classList.add('hidden');
      this.renderChapter(bookId, chNum);
      alert('Đã khôi phục câu Kinh Thánh về bản gốc ban đầu!');
    }
  }

  // --- Quản Trị Media Theo Mùa Handlers ---
  openAdminMediaModal(videoId = null) {
    if (state.currentUserRole !== 'admin') {
      this.openAdminAuthModal();
      return;
    }
    const modal = document.getElementById('admin-media-modal');
    if (!modal) return;

    const idInput = document.getElementById('admin-media-id');
    const seasonSelect = document.getElementById('admin-media-season-select');
    const bookInput = document.getElementById('admin-media-book-input');
    const titleInput = document.getElementById('admin-media-title-input');
    const ytInput = document.getElementById('admin-media-youtube-input');
    const durationInput = document.getElementById('admin-media-duration-input');
    const descInput = document.getElementById('admin-media-desc-input');

    if (videoId) {
      const v = mediaEngine.getMediaVideo(videoId);
      if (v) {
        if (idInput) idInput.value = v.id;
        if (seasonSelect) seasonSelect.value = v.season || 'academic';
        if (bookInput) bookInput.value = v.book_id || 'JHN';
        if (titleInput) titleInput.value = v.title_vi || '';
        if (ytInput) ytInput.value = v.youtube_id || '';
        if (durationInput) durationInput.value = v.duration || '8:00';
        if (descInput) descInput.value = v.description || '';
      }
    } else {
      if (idInput) idInput.value = '';
      if (seasonSelect) seasonSelect.value = mediaEngine.currentSeason !== 'all' ? mediaEngine.currentSeason : 'christmas';
      if (bookInput) bookInput.value = 'JHN';
      if (titleInput) titleInput.value = '';
      if (ytInput) ytInput.value = '';
      if (durationInput) durationInput.value = '8:00';
      if (descInput) descInput.value = '';
    }

    modal.classList.remove('hidden');
  }

  saveAdminMediaFromModal() {
    const idInput = document.getElementById('admin-media-id')?.value;
    const season = document.getElementById('admin-media-season-select')?.value || 'academic';
    const book_id = (document.getElementById('admin-media-book-input')?.value || 'JHN').trim().toUpperCase();
    const title_vi = (document.getElementById('admin-media-title-input')?.value || '').trim();
    let youtube_id = (document.getElementById('admin-media-youtube-input')?.value || '').trim();
    const duration = (document.getElementById('admin-media-duration-input')?.value || '8:00').trim();
    const description = (document.getElementById('admin-media-desc-input')?.value || '').trim();

    if (!title_vi || !youtube_id) {
      alert('Vui lòng nhập tiêu đề và YouTube Video ID hoặc link.');
      return;
    }

    if (youtube_id.includes('v=')) {
      youtube_id = youtube_id.split('v=')[1].split('&')[0];
    } else if (youtube_id.includes('youtu.be/')) {
      youtube_id = youtube_id.split('youtu.be/')[1].split('?')[0];
    }

    if (idInput) {
      mediaEngine.updateMediaVideo(idInput, {
        season,
        book_id,
        title_vi,
        youtube_id,
        duration,
        description
      });
      alert('Đã cập nhật video media theo mùa thành công!');
    } else {
      mediaEngine.createMediaVideo({
        season,
        book_id,
        title_vi,
        youtube_id,
        duration,
        description
      });
      alert('Đã thêm video media theo mùa mới thành công!');
    }

    document.getElementById('admin-media-modal')?.classList.add('hidden');
    this.renderMediaView();
  }

  bindEvents() {
    // Admin Subitems / Utility CMS Handlers (Câu Gốc, Đố KT, Truyện Tích, Đối Đáp, Lịch Đọc)
    document.getElementById('btn-utility-admin-add')?.addEventListener('click', () => {
      this.openUtilityEditorModal(this.currentUtilityCategory, null);
    });
    document.getElementById('btn-utility-admin-reset')?.addEventListener('click', () => {
      this.resetCurrentUtilityData(this.currentUtilityCategory);
    });
    document.getElementById('btn-admin-save-utility-item')?.addEventListener('click', () => {
      this.saveUtilityEditorForm();
    });

    // Full CMS v3.0: Devotion, Verse Correction, Seasonal Media
    document.getElementById('admin-devotion-edit-btn')?.addEventListener('click', () => {
      this.openAdminDevotionModal();
    });
    document.getElementById('save-admin-devotion-btn')?.addEventListener('click', () => {
      this.saveAdminDevotionFromModal();
    });
    document.getElementById('btn-devotion-reset-default')?.addEventListener('click', () => {
      const dKey = devotionCalendarEngine.getDateKey();
      storage.saveDevotionDataForDate(dKey, null);
      storage.saveDevotionData(null);
      this.renderPortalDevotion();
      this.openAdminDevotionModal();
    });

    // Devotion Calendar Engine: Date Navigation Controls
    document.getElementById('devotion-prev-day-btn')?.addEventListener('click', () => {
      devotionCalendarEngine.prevDay(storage);
      this.renderPortalDevotion();
    });
    document.getElementById('devotion-next-day-btn')?.addEventListener('click', () => {
      devotionCalendarEngine.nextDay(storage);
      this.renderPortalDevotion();
    });
    document.getElementById('devotion-today-btn')?.addEventListener('click', () => {
      devotionCalendarEngine.today(storage);
      this.renderPortalDevotion();
    });

    // Tự động nhảy sang ngày mới khi sang 00:00 nửa đêm hoặc khi mở lại màn hình điện thoại
    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          if (devotionCalendarEngine.checkDateRollOver(storage)) {
            this.renderPortalDevotion();
          }
        }
      });
      window.addEventListener('focus', () => {
        if (devotionCalendarEngine.checkDateRollOver(storage)) {
          this.renderPortalDevotion();
        }
      });
      setInterval(() => {
        if (devotionCalendarEngine.checkDateRollOver(storage)) {
          this.renderPortalDevotion();
        }
      }, 60000);
    }
    document.getElementById('devotion-native-date-input')?.addEventListener('change', (e) => {
      if (e.target.value) {
        devotionCalendarEngine.setDate(e.target.value, storage);
        this.renderPortalDevotion();
      }
    });
    document.getElementById('devotion-date-display')?.addEventListener('click', () => {
      const input = document.getElementById('devotion-native-date-input');
      if (input) {
        if (typeof input.showPicker === 'function') {
          input.showPicker();
        } else {
          input.focus();
        }
      }
    });

    document.getElementById('save-admin-verse-corr-btn')?.addEventListener('click', () => {
      this.saveAdminVerseCorrectionFromModal();
    });
    document.getElementById('reset-admin-verse-corr-btn')?.addEventListener('click', () => {
      this.resetAdminVerseCorrectionFromModal();
    });

    document.getElementById('save-admin-media-btn')?.addEventListener('click', () => {
      this.saveAdminMediaFromModal();
    });

    // Delegate click for verse correction pen buttons
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-admin-edit-verse');
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        const b = btn.getAttribute('data-book');
        const c = btn.getAttribute('data-ch');
        const v = btn.getAttribute('data-v');
        const ver = btn.getAttribute('data-ver') || 'BTT';
        this.openAdminVerseCorrectionModal(b, c, v, ver);
      }
    });

    // Brand Logo Home (Về trang chủ Cổng Tĩnh Nguyện #portal)
    document.getElementById('brand-home-btn')?.addEventListener('click', () => {
      state.setActiveView('portal');
    });

    // Browser Back / Forward History Navigation (popstate & hashchange)
    if (typeof window !== 'undefined') {
      window.addEventListener('popstate', () => this.handleUrlRouting(true));
      window.addEventListener('hashchange', () => this.handleUrlRouting(true));
    }

    // Top Navigation Tabs
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        // Trên điện thoại: Nhấp lại vào nút KT Đối Chiếu khi đang mở sẽ quay về đọc Kinh Thánh
        if (btn.dataset.view === 'tsk' && state.activeView === 'tsk' && typeof window !== 'undefined' && window.innerWidth <= 991) {
          state.setActiveView('bible');
          return;
        }
        state.setActiveView(btn.dataset.view);
        if (btn.dataset.view === 'bible' && window.innerWidth >= 992) {
          state.setDrawerTab('parallel');
          state.selectVerse(state.currentVerse || 1, true);
        }
      });
    });

    // Genre filter pills
    document.querySelectorAll('.genre-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.genre-pill').forEach(p => {
          p.classList.remove('active');
          p.classList.remove('genre-selected');
        });
        const genre = pill.dataset.genre;
        if (genre !== 'all') {
          pill.classList.add('genre-selected');
        } else {
          pill.classList.add('active');
        }

        // Mở và hiển thị kệ sách tương ứng với thể loại đã chọn
        this.renderGenreBookshelf(genre);
      });
    });

    // Drawer Inspector Controls
    document.getElementById('drawer-close-btn')?.addEventListener('click', () => {
      document.getElementById('mobile-drawer-tab-popup')?.classList.add('hidden');
      state.setDrawerOpen(false);
    });

    document.querySelectorAll('.drawer-tab-btn').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        state.setDrawerTab(tabBtn.dataset.tab);
      });
    });

    // Pop-up Chọn Mục Khảo Cứu trên Điện Thoại (Không chiếm diện tích đọc)
    const mobileTabPickerBtn = document.getElementById('mobile-drawer-tab-picker-btn');
    const mobileTabPopup = document.getElementById('mobile-drawer-tab-popup');
    const mobileTabPopupClose = document.getElementById('mobile-drawer-tab-popup-close');
    const closeMobileTabPopup = () => {
      if (mobileTabPopup) mobileTabPopup.classList.add('hidden');
      if (mobileTabPickerBtn) mobileTabPickerBtn.setAttribute('aria-expanded', 'false');
    };
    if (mobileTabPickerBtn && mobileTabPopup) {
      mobileTabPickerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = mobileTabPopup.classList.contains('hidden');
        mobileTabPopup.classList.toggle('hidden', !willOpen);
        mobileTabPickerBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
      mobileTabPopup.addEventListener('click', (e) => {
        if (e.target === mobileTabPopup) closeMobileTabPopup();
      });
      mobileTabPopupClose?.addEventListener('click', closeMobileTabPopup);
      mobileTabPopup.querySelectorAll('.mobile-drawer-popup-option').forEach(opt => {
        opt.addEventListener('click', () => {
          const targetTab = opt.dataset.popupTab;
          closeMobileTabPopup();
          if (targetTab) {
            state.setDrawerTab(targetTab);
          }
        });
      });
    }

    // Theme Palette Modal Trigger
    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
      this.openThemeSelectorModal();
    });

    // Admin Auth Button
    document.getElementById('role-auth-btn')?.addEventListener('click', () => {
      if (state.currentUserRole === 'admin') {
        if (confirm('Bạn đang ở quyền Quản Trị Viên. Bạn có muốn đăng xuất về quyền Khách không?')) {
          state.logoutAdmin();
        }
      } else {
        this.openAdminAuthModal();
      }
    });

    const handleAdminAuthSubmit = () => {
      const userInput = document.getElementById('admin-username-input');
      const passInput = document.getElementById('admin-password-input');
      const secretInput = document.getElementById('admin-secret-key-input');
      const errorMsg = document.getElementById('admin-auth-error-msg');
      const errorText = document.getElementById('admin-auth-error-text');

      const username = (userInput?.value || '').trim();
      const password = (passInput?.value || secretInput?.value || '').trim();

      if (!username && !password) {
        if (errorMsg) {
          errorMsg.classList.remove('hidden');
          if (errorText) errorText.textContent = 'Vui lòng nhập tên đăng nhập và mật khẩu!';
        }
        return;
      }

      // Zero-leak security: Validate username & password without revealing secrets
      const isSuccess = state.verifyAdminCredentials(username || 'admin', password);

      if (isSuccess) {
        document.getElementById('admin-auth-modal').classList.add('hidden');
        if (userInput) userInput.value = '';
        if (passInput) passInput.value = '';
        if (secretInput) secretInput.value = '';
        if (errorMsg) errorMsg.classList.add('hidden');

        // Re-render views immediately so all edit buttons appear
        if (state.activeView === 'blog') this.renderBlogView();
        if (state.activeView === 'community') this.renderCommunityView();

        alert('Đăng nhập Quản Trị Viên thành công! Toàn bộ quyền chỉnh sửa bài viết đã được kích hoạt.');
      } else {
        if (errorMsg) {
          errorMsg.classList.remove('hidden');
          if (errorText) errorText.textContent = 'Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng thử lại!';
        }
        if (passInput) {
          passInput.focus();
          passInput.select();
        }
      }
    };

    document.getElementById('submit-admin-auth-btn')?.addEventListener('click', handleAdminAuthSubmit);
    document.getElementById('admin-login-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      handleAdminAuthSubmit();
    });
    document.getElementById('admin-username-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const passInput = document.getElementById('admin-password-input');
        if (passInput && !passInput.value) {
          passInput.focus();
        } else {
          handleAdminAuthSubmit();
        }
      }
    });
    document.getElementById('admin-password-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAdminAuthSubmit();
      }
    });
    document.getElementById('admin-secret-key-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAdminAuthSubmit();
      }
    });

    // Toggle password visibility
    document.getElementById('admin-toggle-pwd-btn')?.addEventListener('click', () => {
      const passInput = document.getElementById('admin-password-input');
      const toggleBtn = document.getElementById('admin-toggle-pwd-btn');
      if (passInput) {
        const isPass = passInput.type === 'password';
        passInput.type = isPass ? 'text' : 'password';
        if (toggleBtn) {
          toggleBtn.innerHTML = isPass ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
        }
      }
    });

    // Admin Community Post Save Button
    document.getElementById('save-admin-community-post-btn')?.addEventListener('click', () => {
      this.saveAdminCommunityPostFromModal();
    });

    // Admin Banner Edit Trigger (From banner bar & main header)
    document.getElementById('admin-banner-edit-trigger')?.addEventListener('click', () => {
      this.openAdminBannerModal();
    });

    document.getElementById('header-admin-banner-btn')?.addEventListener('click', () => {
      this.openAdminBannerModal();
    });

    document.getElementById('save-admin-banner-btn')?.addEventListener('click', () => {
      this.saveAdminBannerFromModal();
    });

    // Preset buttons in Admin Banner Modal
    document.getElementById('btn-banner-preset-verse')?.addEventListener('click', () => {
      const typeSelect = document.getElementById('admin-banner-type-select');
      const badgeInput = document.getElementById('admin-banner-badge-input');
      const textInput = document.getElementById('admin-banner-text-input');
      const btnInput = document.getElementById('admin-banner-btn-text-input');
      const themeSelect = document.getElementById('admin-banner-theme-select');
      const urlInput = document.getElementById('admin-banner-url-input');
      const marqueeCheck = document.getElementById('admin-banner-marquee-checkbox');

      if (typeSelect) typeSelect.value = 'verse';
      if (badgeInput) badgeInput.value = 'CÂU GỐC TUẦN';
      if (textInput) textInput.value = '"Ban đầu có Ngôi Lời, Ngôi Lời ở cùng Đức Chúa Trời, và Ngôi Lời là Đức Chúa Trời." (Giăng 1:1)';
      if (btnInput) btnInput.value = 'Khám Phá Đối Chiếu';
      if (themeSelect) themeSelect.value = 'theme-gold';
      if (urlInput) urlInput.value = 'JHN.1.1';
      if (marqueeCheck) marqueeCheck.checked = false;
    });

    document.getElementById('btn-banner-preset-announcement')?.addEventListener('click', () => {
      const typeSelect = document.getElementById('admin-banner-type-select');
      const badgeInput = document.getElementById('admin-banner-badge-input');
      const textInput = document.getElementById('admin-banner-text-input');
      const btnInput = document.getElementById('admin-banner-btn-text-input');
      const themeSelect = document.getElementById('admin-banner-theme-select');
      const urlInput = document.getElementById('admin-banner-url-input');
      const marqueeCheck = document.getElementById('admin-banner-marquee-checkbox');

      if (typeSelect) typeSelect.value = 'announcement';
      if (badgeInput) badgeInput.value = 'THÔNG BÁO';
      if (textInput) textInput.value = '🔔 Chương trình Đọc Kinh Thánh Trọn Năm 2026 & Bồi Linh Hội Thánh đang diễn ra. Chúc quý con cái Chúa được tươi mới trong Lời Ngài!';
      if (btnInput) btnInput.value = 'Vào Cổng Tĩnh Nguyện';
      if (themeSelect) themeSelect.value = 'theme-crimson';
      if (urlInput) urlInput.value = '#portal';
      if (marqueeCheck) marqueeCheck.checked = true;
    });

    document.getElementById('btn-banner-preset-ad')?.addEventListener('click', () => {
      const typeSelect = document.getElementById('admin-banner-type-select');
      const badgeInput = document.getElementById('admin-banner-badge-input');
      const textInput = document.getElementById('admin-banner-text-input');
      const btnInput = document.getElementById('admin-banner-btn-text-input');
      const themeSelect = document.getElementById('admin-banner-theme-select');
      const urlInput = document.getElementById('admin-banner-url-input');
      const marqueeCheck = document.getElementById('admin-banner-marquee-checkbox');

      if (typeSelect) typeSelect.value = 'ad';
      if (badgeInput) badgeInput.value = 'TÀI TRỢ';
      if (textInput) textInput.value = 'Đồng hành Donate cùng Logos MultiVerse duy trì máy chủ & phát triển bản dịch sắc tộc (VCB: 9368045059 - Y Simon Ktul).';
      if (btnInput) btnInput.value = 'Donate Ngay';
      if (themeSelect) themeSelect.value = 'theme-navy';
      if (urlInput) urlInput.value = '#donate';
      if (marqueeCheck) marqueeCheck.checked = false;
    });

    document.getElementById('admin-banner-type-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === 'verse') {
        document.getElementById('btn-banner-preset-verse')?.click();
      } else if (val === 'announcement') {
        document.getElementById('btn-banner-preset-announcement')?.click();
      } else if (val === 'ad') {
        document.getElementById('btn-banner-preset-ad')?.click();
      }
    });

    // Admin Article Studio Events
    document.getElementById('save-admin-article-btn')?.addEventListener('click', () => {
      this.saveAdminArticleFromModal();
    });

    // Sample Image Selectors for Admin Article Studio
    document.querySelectorAll('.btn-sample-img').forEach(btn => {
      btn.addEventListener('click', () => {
        const url = btn.dataset.url;
        const imgInput = document.getElementById('admin-art-image');
        const imgPrevWrap = document.getElementById('admin-art-img-preview');
        const imgPrevTag = document.getElementById('admin-art-img-preview-tag');
        if (imgInput) imgInput.value = url;
        if (imgPrevTag) imgPrevTag.src = url;
        if (imgPrevWrap) imgPrevWrap.classList.remove('hidden');
      });
    });

    const artImgInput = document.getElementById('admin-art-image');
    if (artImgInput) {
      artImgInput.addEventListener('input', () => {
        const url = artImgInput.value.trim();
        const imgPrevWrap = document.getElementById('admin-art-img-preview');
        const imgPrevTag = document.getElementById('admin-art-img-preview-tag');
        if (url && imgPrevTag && imgPrevWrap) {
          imgPrevTag.src = url;
          imgPrevWrap.classList.remove('hidden');
        } else if (imgPrevWrap) {
          imgPrevWrap.classList.add('hidden');
        }
      });
    }

    // Admin Reader Analytics Intelligence Events
    document.getElementById('admin-analytics-btn')?.addEventListener('click', () => {
      this.openAdminAnalyticsModal();
    });

    document.getElementById('refresh-analytics-btn')?.addEventListener('click', () => {
      this.renderAnalyticsDashboard();
      alert('Đã làm mới số liệu phân tích độc giả mới nhất!');
    });

    // Testament tabs in Book Picker Modal
    document.querySelectorAll('.testament-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.testament-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const testament = tab.dataset.testament; // 'OT' or 'NT'
        const searchInput = document.getElementById('book-picker-search-input');
        const searchClear = document.getElementById('book-picker-search-clear');
        if (searchInput) searchInput.value = '';
        if (searchClear) searchClear.classList.add('hidden');
        this.populateBookPicker(testament, '');
        document.getElementById('books-grid')?.classList.remove('hidden');
        document.getElementById('chapters-grid')?.classList.add('hidden');
      });
    });

    // Thanh Tìm Kiếm Nhanh Sách (Book Picker Search Bar)
    const bookSearchInput = document.getElementById('book-picker-search-input');
    const bookSearchClear = document.getElementById('book-picker-search-clear');
    const bookTabs = document.getElementById('book-picker-tabs');

    bookSearchInput?.addEventListener('input', (e) => {
      const q = e.target.value;
      if (bookSearchClear) {
        bookSearchClear.classList.toggle('hidden', !q);
      }
      if (q.trim()) {
        if (bookTabs) bookTabs.classList.add('hidden');
        this.populateBookPicker(this.currentPickerTestament || 'OT', q);
      } else {
        if (bookTabs) bookTabs.classList.remove('hidden');
        this.populateBookPicker(this.currentPickerTestament || 'OT', '');
      }
    });

    bookSearchClear?.addEventListener('click', () => {
      if (bookSearchInput) bookSearchInput.value = '';
      bookSearchClear.classList.add('hidden');
      if (bookTabs) bookTabs.classList.remove('hidden');
      this.populateBookPicker(this.currentPickerTestament || 'OT', '');
      bookSearchInput?.focus();
    });

    // Modals open triggers
    document.getElementById('book-nav-trigger')?.addEventListener('click', () => {
      const currentBook = bibleEngine.getBookById(state.currentBook);
      const testament = currentBook ? currentBook.testament : 'OT';
      document.querySelectorAll('.testament-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.testament === testament);
      });
      const searchInput = document.getElementById('book-picker-search-input');
      const searchClear = document.getElementById('book-picker-search-clear');
      const searchBar = document.getElementById('book-picker-search-bar');
      const tabs = document.getElementById('book-picker-tabs');
      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.classList.add('hidden');
      if (searchBar) searchBar.classList.remove('hidden');
      if (tabs) tabs.classList.remove('hidden');
      this.populateBookPicker(testament, '');
      document.getElementById('books-grid')?.classList.remove('hidden');
      document.getElementById('chapters-grid')?.classList.add('hidden');
      document.getElementById('book-picker-modal')?.classList.remove('hidden');
    });

    document.getElementById('translations-modal-trigger')?.addEventListener('click', () => {
      this.populateVersionSelector('vi');
      document.getElementById('version-selector-modal')?.classList.remove('hidden');
    });

    // Version Category Tabs inside modal
    document.querySelectorAll('.version-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.populateVersionSelector(btn.dataset.vtab);
      });
    });

    // Version Quick Actions
    document.getElementById('quick-select-vi-btn')?.addEventListener('click', () => {
      state.setActiveVersions(['BTT', 'KTHD', 'BTHD', 'BDM']);
      this.populateVersionSelector('vi');
    });

    document.getElementById('quick-select-ethnic-btn')?.addEventListener('click', () => {
      const merged = Array.from(new Set([...state.activeVersions, 'EDE', 'JARAI', 'BRU', 'HMONG_W']));
      state.setActiveVersions(merged);
      this.populateVersionSelector('ethnic');
      bibleEngine.ensurePassageTranslations(state.currentBook, state.currentChapter, merged).then(() => {
        if (state.activeDrawerTab === 'parallel' && state.isDrawerOpen) {
          this.renderDrawerContent();
        }
      });
    });

    document.getElementById('quick-select-all-btn')?.addEventListener('click', () => {
      state.setActiveVersions(ALL_TRANSLATIONS.map(t => t.id));
      this.populateVersionSelector();
    });

    document.getElementById('quick-clear-btn')?.addEventListener('click', () => {
      state.setActiveVersions(['BTT']);
      this.populateVersionSelector();
    });

    // HTTLVN Search Modal Event Bindings
    document.getElementById('httlvn-search-submit-btn')?.addEventListener('click', () => {
      this.executeHTTLVNModalSearch('all');
    });

    document.getElementById('httlvn-search-query')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.executeHTTLVNModalSearch('all');
      }
    });

    document.getElementById('httlvn-filter-version')?.addEventListener('change', () => {
      this.executeHTTLVNModalSearch('all');
    });

    document.getElementById('httlvn-filter-scope')?.addEventListener('change', () => {
      this.executeHTTLVNModalSearch('all');
    });

    document.querySelectorAll('.httlvn-stats-tabs .stats-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.executeHTTLVNModalSearch(tab.dataset.filter);
      });
    });

    // Modals close buttons & Backdrop Click to Dismiss
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.modal;
        if (modalId) document.getElementById(modalId)?.classList.add('hidden');
      });
    });

    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          overlay.classList.add('hidden');
        }
      });
    });

    document.getElementById('save-versions-btn')?.addEventListener('click', () => {
      document.getElementById('version-selector-modal')?.classList.add('hidden');
      this.updateActiveVersionsCount();
      bibleEngine.ensurePassageTranslations(state.currentBook, state.currentChapter, state.activeVersions).then(() => {
        if (state.activeDrawerTab === 'parallel' && state.isDrawerOpen) {
          this.renderDrawerContent();
        }
      });
      this.renderChapter(state.currentBook, state.currentChapter);
      if (state.isDrawerOpen) this.renderDrawerContent();
    });

    // Drawer inline share verse button
    document.getElementById('drawer-share-verse-btn')?.addEventListener('click', () => {
      const bookId = this.currentPassageData?.book_id || state.currentBook;
      const chapter = this.currentPassageData?.chapter_num || state.currentChapter;
      const verseStart = state.currentVerse || 1;
      const versionCode = state.primaryVersion || 'BTT';
      verseShareEngine.openShareModal({ bookId, chapter, verseStart, versionCode });
    });

    // Portal Daily Verse (Câu Gốc Hôm Nay) share button
    document.getElementById('portal-devotion-share-btn')?.addEventListener('click', () => {
      const refLink = document.querySelector('#portal-devotion-verse-box .devotion-ref-tag');
      const bookId = refLink?.dataset?.book || 'HAB';
      const chapter = parseInt(refLink?.dataset?.ch, 10) || 3;
      const verseStart = parseInt(refLink?.dataset?.v, 10) || 19;
      const rawBoxText = (document.getElementById('portal-devotion-verse-box')?.innerText || '').trim();
      verseShareEngine.openShareModal({
        bookId,
        chapter,
        verseStart,
        versionCode: state.primaryVersion || 'BTT',
        fallbackText: rawBoxText
      });
    });

    // Drawer inline version manage button
    document.getElementById('drawer-manage-versions-btn')?.addEventListener('click', () => {
      this.populateVersionSelector('vi');
      document.getElementById('version-selector-modal')?.classList.remove('hidden');
    });

    // Preview Modal close buttons
    document.getElementById('preview-close-btn')?.addEventListener('click', () => {
      document.getElementById('passage-preview-modal')?.classList.add('hidden');
    });

    // Nút mở Modal Chọn Bản Đọc Chính (Primary Reading Version)
    document.getElementById('primary-version-trigger')?.addEventListener('click', () => {
      this.populatePrimaryVersionSelector();
      document.getElementById('primary-version-modal')?.classList.remove('hidden');
    });

    // Cửa Sổ Đọc Độc Lập (Popout Reader Window Events)
    document.getElementById('popout-prev-chapter-btn')?.addEventListener('click', () => {
      const modal = document.getElementById('popout-reader-modal');
      const bookId = modal.dataset.currentBook || state.currentBook;
      const ch = parseInt(modal.dataset.currentChapter || state.currentChapter, 10);
      const vId = modal.dataset.currentVersion || state.primaryVersion;
      if (ch > 1) {
        this.openPopoutReader(bookId, ch - 1, vId, 1);
      }
    });

    document.getElementById('popout-next-chapter-btn')?.addEventListener('click', () => {
      const modal = document.getElementById('popout-reader-modal');
      const bookId = modal.dataset.currentBook || state.currentBook;
      const ch = parseInt(modal.dataset.currentChapter || state.currentChapter, 10);
      const vId = modal.dataset.currentVersion || state.primaryVersion;
      const book = bibleEngine.getBookById(bookId);
      const maxCh = book ? book.chapters_count : 150;
      if (ch < maxCh) {
        this.openPopoutReader(bookId, ch + 1, vId, 1);
      }
    });

    document.getElementById('popout-share-btn')?.addEventListener('click', () => {
      const modal = document.getElementById('popout-reader-modal');
      const bookId = modal?.dataset?.currentBook || state.currentBook;
      const chapter = parseInt(modal?.dataset?.currentChapter || state.currentChapter, 10) || 1;
      const verseStart = parseInt(modal?.dataset?.currentVerse || state.currentVerse, 10) || 1;
      const versionCode = modal?.dataset?.currentVersion || state.primaryVersion || 'BTT';
      verseShareEngine.openShareModal({ bookId, chapter, verseStart, versionCode });
    });

    document.getElementById('popout-copy-btn')?.addEventListener('click', () => {
      const modal = document.getElementById('popout-reader-modal');
      const bookId = modal.dataset.currentBook || state.currentBook;
      const ch = modal.dataset.currentChapter || state.currentChapter;
      const vId = modal.dataset.currentVersion || state.primaryVersion;
      const book = bibleEngine.getBookById(bookId) || { name_vi: bookId };
      const transObj = ALL_TRANSLATIONS.find(t => t.id === vId || t.code === vId);

      const items = document.querySelectorAll('#popout-reader-body .popout-verse-item');
      let textToCopy = `=== ${book.name_vi} ${ch} (${transObj ? transObj.name : vId}) ===\n\n`;
      items.forEach(it => {
        const num = it.querySelector('.popout-vnum')?.textContent.trim();
        const txt = it.querySelector('.popout-vtext')?.textContent.trim();
        if (num && txt) textToCopy += `${num}. ${txt}\n`;
      });
      navigator.clipboard.writeText(textToCopy).then(() => {
        alert(`Đã sao chép toàn bộ phân đoạn ${book.name_vi} ${ch} (${transObj ? transObj.name : vId}) vào bộ nhớ tạm!`);
      }).catch(err => {
        console.warn('Copy failed:', err);
      });
    });

    document.getElementById('popout-open-tab-btn')?.addEventListener('click', () => {
      const modal = document.getElementById('popout-reader-modal');
      const bookId = modal.dataset.currentBook || state.currentBook;
      const ch = modal.dataset.currentChapter || state.currentChapter;
      const vId = modal.dataset.currentVersion || state.primaryVersion;
      const book = bibleEngine.getBookById(bookId) || { name_vi: bookId };
      const transObj = ALL_TRANSLATIONS.find(t => t.id === vId || t.code === vId) || { name: vId, id: vId };

      const bodyHtml = document.getElementById('popout-reader-body')?.innerHTML || '';
      const w = window.open('', '_blank', 'width=900,height=800,scrollbars=yes,resizable=yes');
      if (w) {
        w.document.write(`
          <!DOCTYPE html>
          <html lang="vi" data-theme="${state.currentTheme}">
          <head>
            <meta charset="utf-8">
            <title>${book.name_vi} ${ch} - ${transObj.name}</title>
            <link rel="stylesheet" href="css/design-tokens.css">
            <link rel="stylesheet" href="css/components.css">
            <link rel="stylesheet" href="css/layout.css">
            <style>
              body { padding: 2.5rem 3rem; max-width: 860px; margin: 0 auto; background: var(--bg-primary, #ffffff); color: var(--text-primary, #111111); font-family: var(--font-bible, Arial, sans-serif); }
              .header { border-bottom: 2px solid var(--accent-gold, #8a5300); padding-bottom: 1.25rem; margin-bottom: 2rem; }
              .header h1 { font-family: var(--font-brand, Arial, sans-serif); color: var(--accent-gold, #8a5300); margin: 0; font-size: 1.8rem; }
              .header p { color: var(--text-muted, #525c6b); margin-top: 0.5rem; font-size: 0.95rem; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>${book.name_vi} - Đoạn ${ch}</h1>
              <p>Bản dịch: <b>${transObj.name} (${transObj.id})</b> • Logos MultiVerse Independent Window</p>
            </div>
            <div class="popout-verses-container">${bodyHtml}</div>
          </body>
          </html>
        `);
        w.document.close();
      }
    });

    // Đóng bất kỳ Modal nào khi nhấn phím Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(modal => {
          modal.classList.add('hidden');
        });
      }
    });

    // Omni-Search Input & Dropdown (Portaled above overlays, viewport-clamped & readable across all themes)
    const searchInput = document.getElementById('omni-search-input');
    const searchDropdown = document.getElementById('search-dropdown');
    if (searchInput && searchDropdown) {
      const escapeAttr = (str) => String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      // Re-parent dropdown into document.body to escape #main-header stacking context (z-index trap)
      let searchBackdrop = document.getElementById('search-dropdown-backdrop');
      if (!searchBackdrop) {
        searchBackdrop = document.createElement('div');
        searchBackdrop.id = 'search-dropdown-backdrop';
        searchBackdrop.className = 'search-dropdown-backdrop hidden';
        document.body.appendChild(searchBackdrop);
      }
      if (searchDropdown.parentNode !== document.body) {
        document.body.appendChild(searchDropdown);
      }
      searchDropdown.classList.add('is-portaled');

      const positionSearchDropdown = () => {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const panelW = Math.min(720, Math.max(280, vw - 24));
        const rect = searchInput.getBoundingClientRect();
        let top = 56;
        let left = Math.max(12, Math.round((vw - panelW) / 2));
        if (rect && rect.width > 0 && rect.bottom > 0) {
          top = Math.max(54, Math.min(Math.round(rect.bottom + 8), vh - 260));
          const idealLeft = Math.round(rect.left + rect.width / 2 - panelW / 2);
          left = Math.max(12, Math.min(idealLeft, vw - panelW - 12));
        }
        const maxH = Math.max(260, vh - top - 18);
        searchDropdown.style.top = `${top}px`;
        searchDropdown.style.left = `${left}px`;
        searchDropdown.style.width = `${panelW}px`;
        searchDropdown.style.maxHeight = `${maxH}px`;
      };

      const showSearchDropdown = () => {
        positionSearchDropdown();
        searchDropdown.classList.remove('hidden');
        searchBackdrop.classList.remove('hidden');
      };

      const hideSearchDropdown = () => {
        searchDropdown.classList.add('hidden');
        searchBackdrop.classList.add('hidden');
      };

      searchBackdrop.addEventListener('click', hideSearchDropdown);
      window.addEventListener('resize', () => {
        if (!searchDropdown.classList.contains('hidden')) positionSearchDropdown();
      });
      window.addEventListener('scroll', () => {
        if (!searchDropdown.classList.contains('hidden')) positionSearchDropdown();
      }, { passive: true });

      let isPointerDownInDropdown = false;
      searchDropdown.addEventListener('pointerdown', () => {
        isPointerDownInDropdown = true;
      });
      window.addEventListener('pointerup', () => {
        setTimeout(() => { isPointerDownInDropdown = false; }, 0);
      });
      window.addEventListener('pointercancel', () => {
        isPointerDownInDropdown = false;
      });

      const renderDefaultSuggestions = () => {
        searchDropdown.dataset.directQuery = '';
        const html = `
          <div class="search-dropdown-topbar">
            <span class="search-topbar-title"><i class="fa-solid fa-compass"></i> Gợi ý tìm kiếm nhanh</span>
            <button type="button" class="search-dropdown-close-btn" id="search-dropdown-close-btn" aria-label="Đóng kết quả tìm kiếm"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="search-dropdown-list">
            <div class="search-default-suggestions">
              <div class="search-default-chips">
                <button type="button" class="quick-suggest-chip" data-book="JHN" data-ch="3" data-v="16">📍 Giăng 3:16</button>
                <button type="button" class="quick-suggest-chip" data-book="PSA" data-ch="23" data-v="1">📍 Thi Thiên 23</button>
                <button type="button" class="quick-suggest-chip" data-book="ROM" data-ch="8" data-v="28">📍 Rô-ma 8:28</button>
                <button type="button" class="quick-suggest-chip" data-book="GEN" data-ch="1" data-v="1">📍 Sáng Thế Ký 1:1</button>
                <button type="button" class="quick-suggest-chip" data-book="1CO" data-ch="13" data-v="4">📍 1 Cô-rinh-tô 13</button>
                <button type="button" class="quick-suggest-chip" data-book="REV" data-ch="21" data-v="1">📍 Khải Huyền 21</button>
              </div>
              <div class="search-default-tip">
                💡 <em>Gõ tên sách (vd: Giăng), địa chỉ (vd: Giăng 3:16) hoặc từ khóa (vd: Yêu thương, Chiên con)...</em>
              </div>
            </div>
          </div>
        `;
        searchDropdown.innerHTML = html;
        showSearchDropdown();
      };

      let omniDirectSearchSeq = 0;

      const renderSearchResults = (query) => {
        if (!query || !query.trim()) {
          renderDefaultSuggestions();
          return;
        }

        // Nếu bộ chỉ mục toàn văn 31.102 câu chưa nạp xong, nạp ngay và tự động cập nhật lại danh sách kết quả
        if (!bibleEngine.isSearchDataLoaded || !bibleEngine.searchIndex || bibleEngine.searchIndex.length === 0) {
          const pendingQuery = query;
          bibleEngine.loadSearchData().then(() => {
            if (!isPointerDownInDropdown && searchInput.value === pendingQuery && !searchDropdown.classList.contains('hidden')) {
              renderSearchResults(pendingQuery);
            }
          }).catch(() => {});
        }

        const results = bibleEngine.searchScripture(query, hermeneuticsEngine.metaphors, { limit: 15, maxResults: 18 });
        const escapedQuery = escapeAttr(query);

        if (results.length === 0) {
          searchDropdown.dataset.directQuery = '';
          searchDropdown.innerHTML = `
            <div class="search-dropdown-topbar">
              <span class="search-topbar-title">Kết quả cho "<strong>${escapedQuery}</strong>"</span>
              <button type="button" class="search-dropdown-close-btn" id="search-dropdown-close-btn" aria-label="Đóng kết quả tìm kiếm"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="search-dropdown-list">
              <div class="search-no-result-box">
                Không tìm thấy địa chỉ hoặc câu trực tiếp cho "<strong>${escapedQuery}</strong>".<br>
                <button type="button" class="btn-primary search-fallback-btn" id="btn-fallback-httlvn">
                  <i class="fa-solid fa-magnifying-glass"></i> Mở Tra Cứu Toàn Văn HTTLVN
                </button>
              </div>
            </div>
          `;
          showSearchDropdown();
          return;
        }

        const directCoordResult = results.find(r => r.type === 'coordinate' && r.hasExplicitVerse);
        const activeVer = state.primaryVersion || 'BTT';
        searchDropdown.dataset.directQuery = directCoordResult ? query.trim() : '';
        let html = `
          <div class="search-dropdown-topbar">
            <span class="search-topbar-title">Tìm thấy <strong>${results.length}</strong> kết quả nhanh cho "${escapedQuery}"</span>
            <div class="search-topbar-actions">
              <button type="button" class="search-dropdown-expand-btn" data-query="${escapeAttr(encodeURIComponent(query))}" title="Mở kết quả trong cửa sổ lớn dễ đọc">
                <i class="fa-solid fa-up-right-and-down-left-from-center"></i> Cửa sổ lớn
              </button>
              <button type="button" class="search-dropdown-close-btn" id="search-dropdown-close-btn" aria-label="Đóng kết quả tìm kiếm"><i class="fa-solid fa-xmark"></i></button>
            </div>
          </div>
          <div class="search-dropdown-list">
        `;

        // Ưu tiên số 1: Nếu người dùng tìm địa chỉ CÓ CẢ CÂU (vd: Giăng 3:16, Rô-ma 8:28, 1Co 13:4-7), hiển thị ĐÚNG CÂU ĐÓ ngay trên đầu!
        if (directCoordResult) {
          const vEnd = directCoordResult.verse_end || directCoordResult.verse;
          html += `
            <div class="search-item search-item-coord omni-direct-verse-card" data-type="coordinate" data-book="${escapeAttr(directCoordResult.book_id)}" data-ch="${directCoordResult.chapter}" data-v="${directCoordResult.verse}" data-vend="${vEnd}">
              <div class="search-item-header omni-direct-verse-header">
                <span class="search-item-badge search-coord-badge">${directCoordResult.badge}</span>
                <strong class="verse-ref search-coord-title">${directCoordResult.title}</strong>
                <span class="omni-direct-ver-pill">${activeVer}</span>
              </div>
              <div id="omni-direct-verse-body" class="omni-direct-verse-body${bibleEngine.isEthnicVersion(activeVer) ? ' ethnic-script-text' : ''}">
                ${directCoordResult.hasCachedVerseText && activeVer === 'BTT'
                  ? `“${directCoordResult.subtitle}”`
                  : `<span class="omni-direct-loading"><i class="fa-solid fa-spinner fa-spin"></i> Đang hiển thị ${directCoordResult.title} (${activeVer})...</span>`}
              </div>
              <div class="omni-direct-verse-actions">
                <button type="button" class="omni-dv-btn omni-dv-open-btn" data-book="${escapeAttr(directCoordResult.book_id)}" data-ch="${directCoordResult.chapter}" data-v="${directCoordResult.verse}">
                  <i class="fa-solid fa-book-open"></i> Đọc cả đoạn
                </button>
                <button type="button" class="omni-dv-btn omni-dv-copy-btn" data-book="${escapeAttr(directCoordResult.book_id)}" data-ch="${directCoordResult.chapter}" data-v="${directCoordResult.verse}" data-vend="${vEnd}">
                  <i class="fa-regular fa-copy"></i> Copy
                </button>
                <button type="button" class="omni-dv-btn omni-dv-share-btn" data-book="${escapeAttr(directCoordResult.book_id)}" data-ch="${directCoordResult.chapter}" data-v="${directCoordResult.verse}" data-vend="${vEnd}">
                  <i class="fa-solid fa-share-nodes"></i> Chia sẻ
                </button>
              </div>
            </div>
          `;
        }

        html += `
          <div class="search-item search-item-httlvn-action" data-type="open_httlvn_search" data-query="${escapeAttr(encodeURIComponent(query))}">
            <div class="search-item-header">
              <span class="search-item-badge search-httlvn-badge"><i class="fa-solid fa-magnifying-glass-location"></i> HTTLVN</span>
              <strong class="search-httlvn-title">Tra cứu toàn văn chuẩn HTTLVN cho "${escapedQuery}"</strong>
            </div>
            <div class="search-item-subtitle">
              Nhấn <span class="search-kbd-chip">Enter</span> để ${directCoordResult ? 'nhảy thẳng tới câu này' : 'tìm trên các bản dịch & tiếng sắc tộc'}.
            </div>
          </div>
        `;
        results.forEach(r => {
          if (r === directCoordResult) return;
          if (r.type === 'coordinate') {
            html += `
              <div class="search-item search-item-coord" data-type="coordinate" data-book="${escapeAttr(r.book_id)}" data-ch="${r.chapter}" data-v="${r.verse}">
                <div class="search-item-header">
                  <span class="search-item-badge search-coord-badge">${r.badge}</span>
                  <strong class="verse-ref search-coord-title">${r.title}</strong>
                </div>
                <div class="search-item-subtitle">${r.subtitle}</div>
              </div>
            `;
          } else if (r.type === 'ai_topic') {
            html += `
              <div class="search-item search-item-ai" data-type="ai_topic" data-topic-id="${escapeAttr(r.id)}">
                <div class="search-item-header">
                  <span class="search-item-badge ai-badge">${r.badge}</span>
                  <strong class="ai-topic-title">${r.title}</strong>
                  <span class="ai-topic-category">${r.category}</span>
                </div>
                <div class="ai-topic-insight">
                  <span class="ai-sparkle">💡 Gợi ý AI:</span> ${r.ai_insight}
                </div>
                <div class="ai-topic-passages">
                  <div class="ai-topic-passages-head">
                    <span class="ai-passages-label">Địa chỉ Kinh Thánh liên quan (nhấp để đọc ngay):</span>
                    <span class="ai-topic-open-hint"><i class="fa-solid fa-book-open-reader"></i> Xem toàn bộ chủ đề</span>
                  </div>
                  <div class="ai-passage-chips">
                    ${r.passages.map(p => `
                      <button type="button" class="ai-passage-chip" data-book="${escapeAttr(p.book_id)}" data-ch="${p.chapter}" data-v="${p.verse}" data-ref="${escapeAttr(p.ref)}" title="${escapeAttr(p.snippet)}">
                        📍 ${p.ref}
                      </button>
                    `).join('')}
                  </div>
                </div>
              </div>
            `;
          } else if (r.type === 'verse') {
            html += `
              <div class="search-item search-item-verse" data-type="verse" data-book="${escapeAttr(r.book_id)}" data-ch="${r.chapter}" data-v="${r.verse}">
                <div class="search-item-header">
                  <span class="search-item-badge verse-badge">${r.badge}</span>
                  <strong class="verse-ref">${r.title}</strong>
                </div>
                <div class="verse-snippet">${r.subtitle}</div>
              </div>
            `;
          } else if (r.type === 'ask_ai') {
            html += `
              <div class="search-item search-item-copilot" data-type="ask_ai" data-query="${escapeAttr(encodeURIComponent(r.query))}">
                <div class="search-item-header">
                  <span class="search-item-badge ai-badge">${r.badge}</span>
                  <strong class="copilot-title">${r.title}</strong>
                </div>
                <div class="copilot-subtitle">${r.subtitle}</div>
              </div>
            `;
          } else {
            html += `
              <div class="search-item" data-type="${escapeAttr(r.type)}" data-book="${escapeAttr(r.book_id || '')}" data-ch="${r.chapter || ''}" data-v="${r.verse || ''}" data-metaphor="${escapeAttr(r.metaphor_id || '')}">
                <div class="search-item-header">
                  <span class="search-item-badge">${r.badge}</span>
                  <strong>${r.title}</strong>
                </div>
                <div class="search-item-subtitle">${r.subtitle}</div>
              </div>
            `;
          }
        });
        html += '</div>';
        searchDropdown.innerHTML = html;
        showSearchDropdown();

        // Nếu có địa chỉ cụ thể kèm số câu, tự động nạp nội dung câu Kinh Thánh thật vào thẻ đầu tiên
        if (directCoordResult) {
          const seq = ++omniDirectSearchSeq;
          const bodyEl = searchDropdown.querySelector('#omni-direct-verse-body');

          bibleEngine.getVersesByRef(query.trim(), activeVer).then(vData => {
            if (seq !== omniDirectSearchSeq || !bodyEl || !document.body.contains(bodyEl)) return;
            if (vData && Array.isArray(vData.verses) && vData.verses.length > 0) {
              const formatted = vData.verses.length === 1
                ? `“${vData.verses[0].text}”`
                : vData.verses.map(v => `<span class="omni-dv-num">${v.verse_num}</span> ${v.text}`).join('<br>');
              bodyEl.innerHTML = formatted;
              bodyEl.dataset.loadedText = vData.verses.map(v => v.text).join(' ');
            }
          }).catch(() => {});
        }
      };

      const openOrRestoreDropdown = () => {
        bibleEngine.loadSearchData();
        const q = searchInput.value.trim();
        if (!q) {
          renderDefaultSuggestions();
        } else if (searchDropdown.classList.contains('hidden')) {
          renderSearchResults(searchInput.value);
        }
      };

      searchInput.addEventListener('focus', openOrRestoreDropdown);
      searchInput.addEventListener('click', openOrRestoreDropdown);

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          hideSearchDropdown();
          searchInput.blur();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          const q = searchInput.value.trim();
          if (q) {
            const parsed = bibleEngine.parseReference(q);
            if (parsed && parsed.book) {
              searchInput.value = '';
              searchInput.blur();
              hideSearchDropdown();
              this.navigateToPassage(parsed.book.id, parsed.chapter, parsed.verseStart);
              return;
            }
            const results = bibleEngine.searchScripture(q, hermeneuticsEngine.metaphors);
            const coordItem = results.find(r => r.type === 'coordinate');
            if (coordItem) {
              searchInput.value = '';
              searchInput.blur();
              hideSearchDropdown();
              this.navigateToPassage(coordItem.book_id, coordItem.chapter, coordItem.verse);
              return;
            }
            searchInput.blur();
            hideSearchDropdown();
            this.openHTTLVNSearchModal(q);
          }
        }
      });

      searchInput.addEventListener('input', (e) => {
        renderSearchResults(e.target.value);
      });

      // Single persistent delegated click handler on #search-dropdown
      searchDropdown.addEventListener('click', async (e) => {
        const closeBtn = e.target.closest('#search-dropdown-close-btn');
        if (closeBtn) {
          e.stopPropagation();
          hideSearchDropdown();
          return;
        }

        const expandBtn = e.target.closest('.search-dropdown-expand-btn');
        if (expandBtn) {
          e.stopPropagation();
          const q = decodeURIComponent(expandBtn.dataset.query || '');
          hideSearchDropdown();
          this.openHTTLVNSearchModal(q);
          return;
        }

        const quickChip = e.target.closest('.quick-suggest-chip');
        if (quickChip) {
          e.stopPropagation();
          const b = quickChip.dataset.book;
          const c = parseInt(quickChip.dataset.ch, 10) || 1;
          const v = parseInt(quickChip.dataset.v, 10) || 1;
          hideSearchDropdown();
          searchInput.value = '';
          this.navigateToPassage(b, c, v);
          return;
        }

        const fallbackBtn = e.target.closest('#btn-fallback-httlvn');
        if (fallbackBtn) {
          e.stopPropagation();
          const q = searchInput.value.trim();
          hideSearchDropdown();
          this.openHTTLVNSearchModal(q);
          return;
        }

        const dvOpenBtn = e.target.closest('.omni-dv-open-btn');
        if (dvOpenBtn) {
          e.stopPropagation();
          const b = dvOpenBtn.dataset.book;
          const c = parseInt(dvOpenBtn.dataset.ch, 10) || 1;
          const v = parseInt(dvOpenBtn.dataset.v, 10) || 1;
          hideSearchDropdown();
          searchInput.value = '';
          this.navigateToPassage(b, c, v);
          return;
        }

        const dvCopyBtn = e.target.closest('.omni-dv-copy-btn');
        if (dvCopyBtn) {
          e.stopPropagation();
          const b = dvCopyBtn.dataset.book;
          const c = parseInt(dvCopyBtn.dataset.ch, 10) || 1;
          const vStart = parseInt(dvCopyBtn.dataset.v, 10) || 1;
          const vEnd = parseInt(dvCopyBtn.dataset.vend, 10) || vStart;
          const activeVer = state.primaryVersion || 'BTT';
          const qRef = searchDropdown.dataset.directQuery || `${b} ${c}:${vStart}`;
          const vData = await bibleEngine.getVersesByRef(qRef, activeVer);
          const versesArr = (vData && vData.verses) ? vData.verses : [];
          const { formatSharePayload, copyTextSafe } = await import('./verse-share.js');
          const payload = formatSharePayload({
            bookName: vData?.book?.name_vi || b,
            bookId: b,
            chapter: c,
            verseStart: vStart,
            verseEnd: vEnd,
            versionCode: activeVer,
            verses: versesArr,
            includeLink: true
          });
          const ok = await copyTextSafe(payload.text);
          this.showToast(ok ? `Đã sao chép ${payload.citation} kèm link web!` : 'Không thể sao chép.', ok ? 'success' : 'warning');
          return;
        }

        const dvShareBtn = e.target.closest('.omni-dv-share-btn');
        if (dvShareBtn) {
          e.stopPropagation();
          const b = dvShareBtn.dataset.book;
          const c = parseInt(dvShareBtn.dataset.ch, 10) || 1;
          const vStart = parseInt(dvShareBtn.dataset.v, 10) || 1;
          const vEnd = parseInt(dvShareBtn.dataset.vend, 10) || vStart;
          const activeVer = state.primaryVersion || 'BTT';
          hideSearchDropdown();
          verseShareEngine.openShareModal({
            bookId: b,
            chapter: c,
            verseStart: vStart,
            verseEnd: vEnd,
            versionCode: activeVer
          });
          return;
        }

        const aiChip = e.target.closest('.ai-passage-chip');
        if (aiChip) {
          e.stopPropagation();
          const b = aiChip.dataset.book;
          const c = parseInt(aiChip.dataset.ch, 10) || 1;
          const v = parseInt(aiChip.dataset.v, 10) || 1;
          hideSearchDropdown();
          searchInput.value = '';
          this.navigateToPassage(b, c, v);
          return;
        }

        const item = e.target.closest('.search-item');
        if (!item) return;

        const type = item.dataset.type;
        if (type === 'open_httlvn_search') {
          const q = decodeURIComponent(item.dataset.query || '');
          hideSearchDropdown();
          this.openHTTLVNSearchModal(q);
          return;
        }

        hideSearchDropdown();
        searchInput.value = '';

        if (type === 'coordinate' || type === 'book' || type === 'verse') {
          const b = item.dataset.book;
          const c = parseInt(item.dataset.ch, 10) || 1;
          const v = parseInt(item.dataset.v, 10) || 1;
          this.navigateToPassage(b, c, v);
        } else if (type === 'ai_topic') {
          this.openAITopicModal(item.dataset.topicId);
        } else if (type === 'metaphor') {
          await hermeneuticsEngine.init();
          state.setDrawerTab('metaphors');
          state.setDrawerOpen(true);
          const m = hermeneuticsEngine.getMetaphorById(item.dataset.metaphor);
          if (m) {
            const drawerBody = document.getElementById('drawer-body');
            if (drawerBody) drawerBody.innerHTML = hermeneuticsEngine.renderMetaphorCard(m);
          }
        } else if (type === 'ask_ai') {
          const rawQuery = decodeURIComponent(item.dataset.query || '');
          this.askAIAboutTopic(rawQuery);
        }
      });

      document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !searchDropdown.contains(e.target) && !searchBackdrop.contains(e.target)) {
          hideSearchDropdown();
        }
      });
    }
  }

  // Navigate directly to passage and reliably scroll/highlight the exact requested verse
  async navigateToPassage(bookId, chapterNum, verseNum = 1, options = {}) {
    document.getElementById('search-dropdown')?.classList.add('hidden');
    document.getElementById('search-dropdown-backdrop')?.classList.add('hidden');
    document.getElementById('portal-utility-modal')?.classList.add('hidden');
    document.getElementById('httlvn-search-modal')?.classList.add('hidden');
    const targetVerse = Math.max(1, parseInt(verseNum, 10) || 1);
    const prevRender = this._latestRenderPromise;
    state.setPassage(bookId, chapterNum, targetVerse);

    // Nếu đang ở cổng Tĩnh Nguyện (hoặc stayInPortal), giữ nguyên cổng và chuyển sang Tab Đọc Kinh Thánh của Portal
    const isPortal = state.activeView === 'portal' || options.stayInPortal;
    if (isPortal) {
      this.switchPortalTab('reader');
      if (targetVerse <= 1) {
        const portalReader = document.getElementById('portal-reader-chapter-container');
        if (portalReader) portalReader.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      state.setActiveView('bible');
      if (targetVerse <= 1) {
        const reader = document.getElementById('focus-reader');
        if (reader) reader.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    // Đợi renderChapter hoàn tất (nếu sách/đoạn mới đang nạp JSON từ mạng) rồi mới cuộn chính xác tới đúng câu!
    try {
      if (this._latestRenderPromise && this._latestRenderPromise !== prevRender) {
        await this._latestRenderPromise;
      } else if (this._latestRenderPromise) {
        await this._latestRenderPromise;
      }
    } catch (e) {}

    // Bật Drawer & đánh dấu câu trước để layout (body.drawer-open) co giãn xong rồi mới cuộn chính xác tới câu!
    state.selectVerse(targetVerse, true);
    this.renderDrawerContent();

    const scrollTargetVerseIntoView = () => {
      const selector = isPortal
        ? `#portal-reader-chapter-container .verse-item[data-verse="${targetVerse}"]`
        : `#reader-chapter-container .verse-item[data-verse="${targetVerse}"]`;
      const verseEl = document.querySelector(selector) || document.querySelector(`.verse-item[data-verse="${targetVerse}"]`);
      if (verseEl) {
        document.querySelectorAll('.verse-item.verse-selected').forEach(el => el.classList.remove('verse-selected'));
        verseEl.classList.add('verse-selected');
        verseEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };

    requestAnimationFrame(() => {
      scrollTargetVerseIntoView();
      // Căn chỉnh lại sau khi Drawer transition / reflow kết thúc (bảo đảm câu dài ở cuối đoạn vẫn nằm chính giữa màn hình)
      setTimeout(scrollTargetVerseIntoView, 320);
    });
  }

  // Open AI Topic Study Modal inside #portal-utility-modal
  async openAITopicModal(topicId) {
    const modal = document.getElementById('portal-utility-modal');
    const titleEl = document.getElementById('portal-utility-title');
    const subEl = document.getElementById('portal-utility-subtitle');
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!modal || !titleEl || !bodyContainer) return;

    if (!bibleEngine.aiTopics || bibleEngine.aiTopics.length === 0) {
      await bibleEngine.loadSearchData();
    }

    const topic = (bibleEngine.aiTopics || []).find(t => t.id === topicId);
    if (!topic) {
      this.showToast('Không tìm thấy chủ đề Thánh Kinh này.', 'warning');
      return;
    }

    this.currentUtilityCategory = 'ai_topic';
    const seq = (this._aiTopicModalSeq = (this._aiTopicModalSeq || 0) + 1);
    document.getElementById('portal-utility-admin-actions')?.classList.add('hidden');
    if (tabsContainer) tabsContainer.innerHTML = '';

    const activeVer = state.primaryVersion || 'BTT';
    const passages = Array.isArray(topic.passages) ? topic.passages : [];
    const primaryPassage = passages[0] || null;
    const esc = (s) => String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    titleEl.innerHTML = `<i class="fa-solid fa-sparkles" style="color: var(--accent-gold);"></i> ${esc(topic.title)}`;
    if (subEl) {
      subEl.textContent = `${topic.category || 'Chủ đề Thánh Kinh'} • Giải nghĩa & Các phân đoạn Kinh Thánh đối chiếu (${activeVer})`;
    }

    bodyContainer.innerHTML = `
      <div class="ai-study-insight-box">
        <span class="ai-sparkle">💡 Gợi ý AI:</span> ${esc(topic.ai_insight)}
      </div>
      <div class="ai-study-actions">
        ${primaryPassage ? `
          <button type="button" class="btn-primary" id="ai-topic-primary-read-btn" data-book="${esc(primaryPassage.book_id)}" data-ch="${primaryPassage.chapter}" data-v="${primaryPassage.verse}">
            <i class="fa-solid fa-book-open"></i> Đọc &amp; Đối Chiếu phân đoạn chính (${esc(primaryPassage.ref)})
          </button>
        ` : ''}
        <button type="button" class="btn-secondary" id="ai-topic-httlvn-search-btn">
          <i class="fa-solid fa-magnifying-glass"></i> Tra cứu toàn văn HTTLVN
        </button>
      </div>
      <div class="ai-study-passages-list">
        ${passages.map((p, idx) => `
          <div class="ai-study-passage-card" data-passage-idx="${idx}" data-ref="${esc(p.ref)}" data-book="${esc(p.book_id)}" data-ch="${p.chapter}" data-v="${p.verse}">
            <div class="ai-study-passage-head">
              <span class="ai-study-passage-ref">📍 ${esc(p.ref)}</span>
              <div class="ai-study-passage-btns">
                <button type="button" class="omni-dv-btn omni-dv-open-btn ai-study-open-btn" data-book="${esc(p.book_id)}" data-ch="${p.chapter}" data-v="${p.verse}">
                  <i class="fa-solid fa-book-open"></i> Đọc &amp; Đối Chiếu
                </button>
                <button type="button" class="omni-dv-btn ai-study-copy-btn" data-idx="${idx}">
                  <i class="fa-regular fa-copy"></i> Sao chép
                </button>
              </div>
            </div>
            <div class="ai-study-passage-body" id="ai-study-passage-body-${idx}">
              <span class="omni-direct-loading"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải nguyên văn ${esc(p.ref)} (${esc(activeVer)})...</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    modal.classList.remove('hidden');

    bodyContainer.querySelector('#ai-topic-primary-read-btn')?.addEventListener('click', (ev) => {
      const btn = ev.currentTarget;
      modal.classList.add('hidden');
      this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10) || 1, parseInt(btn.dataset.v, 10) || 1);
    });

    bodyContainer.querySelector('#ai-topic-httlvn-search-btn')?.addEventListener('click', () => {
      modal.classList.add('hidden');
      this.openHTTLVNSearchModal((topic.keywords && topic.keywords[0]) || topic.title);
    });

    bodyContainer.querySelectorAll('.ai-study-open-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        this.navigateToPassage(btn.dataset.book, parseInt(btn.dataset.ch, 10) || 1, parseInt(btn.dataset.v, 10) || 1);
      });
    });

    bodyContainer.querySelectorAll('.ai-study-copy-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.idx, 10);
        const card = bodyContainer.querySelector(`.ai-study-passage-card[data-passage-idx="${idx}"]`);
        const p = passages[idx];
        if (!p) return;
        const plain = card?.dataset?.plainText || p.snippet || '';
        const textToCopy = `${p.ref} (${activeVer}): “${plain}”`;
        try {
          const { copyTextSafe } = await import('./verse-share.js');
          const ok = await copyTextSafe(textToCopy);
          this.showToast(ok ? `Đã sao chép ${p.ref}!` : 'Không thể sao chép.', ok ? 'success' : 'warning');
        } catch (err) {
          this.showToast('Không thể sao chép.', 'warning');
        }
      });
    });

    await Promise.all(passages.map(async (p, idx) => {
      const targetEl = bodyContainer.querySelector(`#ai-study-passage-body-${idx}`);
      const cardEl = bodyContainer.querySelector(`.ai-study-passage-card[data-passage-idx="${idx}"]`);
      if (!targetEl) return;
      try {
        const vData = await bibleEngine.getVersesByRef(p.ref, activeVer);
        if (seq !== this._aiTopicModalSeq || !document.body.contains(targetEl)) return;

        let verses = (vData && Array.isArray(vData.verses)) ? vData.verses : [];
        const parsed = bibleEngine.parseReference(p.ref);
        if (parsed && parsed.hasExplicitVerse && parsed.verseEnd > parsed.verseStart + 9 && parsed.verseEnd - parsed.verseStart <= 25) {
          const passage = await bibleEngine.loadPassage(parsed.book.id, parsed.chapter);
          if (seq !== this._aiTopicModalSeq || !document.body.contains(targetEl)) return;
          if (passage && Array.isArray(passage.verses)) {
            const verId = bibleEngine.resolveTranslationId(activeVer);
            const fullSlice = passage.verses.filter(v => v.verse_num >= parsed.verseStart && v.verse_num <= parsed.verseEnd);
            if (fullSlice.length > verses.length) {
              verses = fullSlice.map(v => {
                let raw = '';
                if (verId !== 'BTT' && v.translations && v.translations[verId]) {
                  raw = v.translations[verId];
                } else if (verId === 'BTT') {
                  raw = (v.translations && (v.translations.BTT || v.translations.VI1934)) || v.text_primary || '';
                } else {
                  raw = bibleEngine.generateVerseTranslation(v, verId, parsed.book, parsed.chapter) || v.text_primary || '';
                }
                return {
                  verse_num: v.verse_num,
                  text: bibleEngine.cleanScriptureText(String(raw || '').replace(/^\[.*?\]\s*/, ''), verId)
                };
              });
            }
          }
        }

        if (verses.length > 0) {
          targetEl.innerHTML = verses.map(v =>
            `<p class="ai-study-verse-line"><sup class="ai-study-vnum">${v.verse_num}</sup> ${esc(v.text)}</p>`
          ).join('');
          if (cardEl) cardEl.dataset.plainText = verses.map(v => `${v.verse_num} ${v.text}`).join(' ');
        } else {
          targetEl.innerHTML = `<p class="ai-study-verse-line">${esc(p.snippet || p.ref)}</p>`;
          if (cardEl) cardEl.dataset.plainText = p.snippet || p.ref;
        }
      } catch (err) {
        if (seq !== this._aiTopicModalSeq || !document.body.contains(targetEl)) return;
        targetEl.innerHTML = `<p class="ai-study-verse-line">${esc(p.snippet || p.ref)}</p>`;
        if (cardEl) cardEl.dataset.plainText = p.snippet || p.ref;
      }
    }));
  }

  // Open AI Copilot Modal inside #portal-utility-modal (used when floating widget is absent)
  async openAICopilotModal(initialQuery = null) {
    const modal = document.getElementById('portal-utility-modal');
    const titleEl = document.getElementById('portal-utility-title');
    const subEl = document.getElementById('portal-utility-subtitle');
    const tabsContainer = document.getElementById('portal-utility-tabs');
    const bodyContainer = document.getElementById('portal-utility-body');
    if (!modal || !titleEl || !bodyContainer) return;

    this.currentUtilityCategory = 'ai_copilot';
    document.getElementById('portal-utility-admin-actions')?.classList.add('hidden');
    if (tabsContainer) tabsContainer.innerHTML = '';

    titleEl.innerHTML = `<i class="fa-solid fa-robot" style="color: var(--accent-gold);"></i> Trợ Lý Thánh Kinh AI`;
    if (subEl) {
      subEl.textContent = 'Giải nghĩa thần học, tra cứu nhân vật & đối chiếu Kinh Thánh (Logos Autonomous Core)';
    }

    bodyContainer.innerHTML = `
      <div class="ai-copilot-modal-wrap">
        <div id="ai-modal-output"></div>
        <div class="ai-copilot-followup-bar">
          <input type="text" id="ai-modal-input" class="ai-copilot-modal-input" placeholder="Nhập câu hỏi thần học hoặc tên sách, đoạn Kinh Thánh...">
          <button type="button" id="ai-modal-send-btn" class="btn-primary">
            <i class="fa-solid fa-paper-plane"></i> Gửi
          </button>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');

    const outputEl = bodyContainer.querySelector('#ai-modal-output');
    const inputEl = bodyContainer.querySelector('#ai-modal-input');
    const sendBtn = bodyContainer.querySelector('#ai-modal-send-btn');

    const runCopilotQuery = async (qText) => {
      const cleanQ = (qText || '').trim();
      if (!cleanQ || !outputEl) return;

      outputEl.innerHTML = `
        <div class="ai-study-insight-box">
          <i class="fa-solid fa-spinner fa-spin" style="color: var(--accent-gold);"></i>
          Đang phân tích thần học &amp; nguyên văn Kinh Thánh cho "${cleanQ.replace(/</g, '&lt;')}"...
        </div>
      `;

      const currentBookObj = bibleEngine.getBookById(state.currentBook);
      const bookNameVi = currentBookObj ? currentBookObj.name_vi : state.currentBook;
      const refStr = `${bookNameVi} ${state.currentChapter}:${state.currentVerse || 1}`;
      const verseKey = `${state.currentBook}.${state.currentChapter}.${state.currentVerse || 1}`;
      const crossRefs = crossRefEngine.getCrossReferences(verseKey);
      const genreKey = currentBookObj?.genre || 'gospel';
      const genreGuide = hermeneuticsEngine?.getGenreGuide
        ? hermeneuticsEngine.getGenreGuide(genreKey)
        : (hermeneuticsEngine?.genreGuides?.[genreKey] || null);

      try {
        const responseHTML = await aiAssistant.ask(cleanQ, {
          ref: refStr,
          book: bookNameVi,
          bookId: state.currentBook,
          chapter: state.currentChapter,
          verse: state.currentVerse || 1,
          passageData: this.currentPassageData,
          activeVersions: state.activeVersions,
          crossReferences: crossRefs,
          genreGuide: genreGuide
        });
        outputEl.innerHTML = responseHTML;
        this.bindCopilotActionButtons(outputEl);
      } catch (err) {
        outputEl.innerHTML = `<div class="ai-study-insight-box" style="color: var(--status-danger);">Lỗi: ${err.message}</div>`;
      }
    };

    sendBtn?.addEventListener('click', () => {
      const val = inputEl?.value || '';
      if (val.trim()) {
        if (inputEl) inputEl.value = '';
        runCopilotQuery(val);
      }
    });

    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendBtn?.click();
      }
    });

    if (initialQuery && initialQuery.trim()) {
      await runCopilotQuery(initialQuery);
    } else {
      const currentBookObj = bibleEngine.getBookById(state.currentBook);
      const bookNameVi = currentBookObj ? currentBookObj.name_vi : state.currentBook;
      if (outputEl) {
        outputEl.innerHTML = `
          <div class="ai-study-insight-box">
            Chào bạn! Tôi sẵn sàng phân tích bối cảnh, trước giả, từ gốc Hy Lạp/Hê-bơ-rơ và đối chiếu cho phân đoạn <strong>${bookNameVi} ${state.currentChapter}</strong> hoặc bất kỳ chủ đề nào bạn nhập bên dưới.
          </div>
        `;
      }
      inputEl?.focus();
    }
  }

  // Open Floating AI Copilot Widget (Kimchi-Grade)
  openFloatingAI(query = null) {
    const widget = document.getElementById('floating-ai-widget');
    const input = document.getElementById('floating-ai-input');
    const messagesContainer = document.getElementById('floating-ai-messages');
    if (!widget) {
      this.openAICopilotModal(query);
      return;
    }

    widget.classList.remove('hidden');
    this.updateFloatingAIChips();
    this.updateFloatingAIModelBadge();
    this.updateFloatingAIRolePills();

    if (messagesContainer && messagesContainer.children.length === 0) {
      const currentBookObj = bibleEngine.getBookById(state.currentBook);
      const bookNameVi = currentBookObj ? currentBookObj.name_vi : state.currentBook;
      this.addFloatingAIMessage('assistant', `
        Chào bạn! Tôi là <strong>Trợ Lý Thánh Kinh AI (Logos MultiVerse Core)</strong>.<br>
        Tôi có thể nạp toàn bộ chương <strong>${bookNameVi} đoạn ${state.currentChapter}</strong>, đối chiếu ma trận bản dịch song song (BTT, KJV, ESV, CGKPV, Ê-đê, Gia-rai, Ba-na...), phân tích TSK, tra cứu không gian mạng và phân tích thần học. Hãy đặt câu hỏi hoặc chọn các thẻ gợi ý bên dưới!
      `);
    }

    if (query) {
      if (input) input.value = query;
      const sendBtn = document.getElementById('floating-ai-send-btn');
      sendBtn?.click();
    } else {
      input?.focus();
    }
  }

  toggleFloatingAI() {
    const widget = document.getElementById('floating-ai-widget');
    if (!widget) return;
    if (widget.classList.contains('hidden')) {
      this.openFloatingAI();
    } else {
      widget.classList.add('hidden');
    }
  }

  // Ask AI Copilot anywhere
  askAIAboutTopic(topicQuery) {
    this.openFloatingAI(`Tìm các câu Kinh Thánh và giải nghĩa thần học về: "${topicQuery}"`);
  }

  // Floating AI Copilot FAB & Pop-up Widget
  initFloatingAI() {
    const fabBtn = document.getElementById('floating-ai-fab');
    const widget = document.getElementById('floating-ai-widget');
    const closeBtn = document.getElementById('floating-ai-close-btn');
    const dockBtn = document.getElementById('floating-dock-btn');
    const webToggleBtn = document.getElementById('floating-web-toggle-btn');
    const sendBtn = document.getElementById('floating-ai-send-btn');
    const input = document.getElementById('floating-ai-input');
    const messagesContainer = document.getElementById('floating-ai-messages');
    const topNavAiBtn = document.getElementById('top-nav-ai-btn');
    const headerAiBtn = document.getElementById('header-ai-trigger-btn');

    if (!fabBtn || !widget) return;

    // Toggle widget open/close
    fabBtn.addEventListener('click', () => {
      this.toggleFloatingAI();
    });

    topNavAiBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openFloatingAI();
    });

    headerAiBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openFloatingAI();
    });

    closeBtn?.addEventListener('click', () => {
      widget.classList.add('hidden');
    });

    // Dock to Drawer Inspector
    dockBtn?.addEventListener('click', () => {
      widget.classList.add('hidden');
      state.setDrawerTab('ai');
      state.setDrawerOpen(true);
    });

    // Web Search Toggle
    webToggleBtn?.addEventListener('click', () => {
      const current = aiAssistant.getWebSearchEnabled();
      aiAssistant.setWebSearchEnabled(!current);
      const isNow = aiAssistant.getWebSearchEnabled();
      webToggleBtn.classList.toggle('active', isNow);
      const textSpan = webToggleBtn.querySelector('.ctrl-btn-text');
      if (textSpan) textSpan.textContent = isNow ? 'Web: BẬT' : 'Web: TẮT';
      const statusLabel = document.getElementById('floating-ai-status-label');
      if (statusLabel) {
        statusLabel.textContent = isNow ? 'Trực tuyến • Không gian mạng' : 'Chế độ Nội bộ • Kinh Thánh';
      }
    });

    // Send query
    const executeFloatingQuery = async () => {
      const q = (input.value || '').trim();
      if (!q) return;

      this.addFloatingAIMessage('user', q);
      input.value = '';

      // Add loading indicator with live web search text
      const isWeb = aiAssistant.getWebSearchEnabled();
      const loadingEl = this.addFloatingAIMessage('assistant', `
        <div style="display: flex; align-items: center; gap: 0.5rem; color: var(--accent-gold);">
          <i class="fa-solid fa-spinner fa-spin"></i>
          <span>${isWeb ? 'Đang tra cứu Thần học & quét dữ liệu không gian mạng...' : 'Đang phân tích thần học & nguyên văn Kinh Thánh...'}</span>
        </div>
      `);

      const currentBookObj = bibleEngine.getBookById(state.currentBook);
      const bookNameVi = currentBookObj ? currentBookObj.name_vi : state.currentBook;
      const refStr = `${bookNameVi} ${state.currentChapter}:${state.currentVerse || 1}`;
      const verseKey = `${state.currentBook}.${state.currentChapter}.${state.currentVerse || 1}`;
      const crossRefs = crossRefEngine.getCrossReferences(verseKey);
      const genreKey = currentBookObj?.genre || 'gospel';
      const genreGuide = hermeneuticsEngine?.getGenreGuide ? hermeneuticsEngine.getGenreGuide(genreKey) : (hermeneuticsEngine?.genreGuides?.[genreKey] || null);

      try {
        const responseText = await aiAssistant.ask(q, {
          ref: refStr,
          book: bookNameVi,
          bookId: state.currentBook,
          chapter: state.currentChapter,
          verse: state.currentVerse || 1,
          passageData: this.currentPassageData,
          activeVersions: state.activeVersions,
          crossReferences: crossRefs,
          genreGuide: genreGuide
        });

        loadingEl.innerHTML = responseText;
        this.bindCopilotActionButtons(loadingEl);
      } catch (err) {
        loadingEl.innerHTML = `<span style="color: var(--status-danger);">Lỗi: ${err.message}</span>`;
      }

      if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
      }
    };

    // Deep Research Mode Button
    const deepBtn = document.getElementById('floating-deep-research-btn');
    if (deepBtn) {
      const isDeepInit = aiAssistant.getDeepResearchEnabled();
      deepBtn.classList.toggle('active', isDeepInit);
      const textSpan = deepBtn.querySelector('.ctrl-btn-text');
      if (textSpan) textSpan.textContent = isDeepInit ? 'Deep: BẬT' : 'Deep: TẮT';

      deepBtn.addEventListener('click', () => {
        const cur = aiAssistant.getDeepResearchEnabled();
        aiAssistant.setDeepResearchEnabled(!cur);
        const isNow = aiAssistant.getDeepResearchEnabled();
        deepBtn.classList.toggle('active', isNow);
        if (textSpan) textSpan.textContent = isNow ? 'Deep: BẬT' : 'Deep: TẮT';
        const drawerDeepBtn = document.getElementById('ai-deep-research-toggle-btn');
        if (drawerDeepBtn) {
          drawerDeepBtn.classList.toggle('active', isNow);
          drawerDeepBtn.innerHTML = `<i class="fa-solid fa-dna"></i> ${isNow ? 'Deep: BẬT' : 'Deep: TẮT'}`;
        }
      });
    }

    // Clear Conversation History Button
    const clearHistoryBtn = document.getElementById('floating-clear-history-btn');
    if (clearHistoryBtn) {
      clearHistoryBtn.addEventListener('click', () => {
        aiAssistant.clearConversationHistory();
        if (messagesContainer) {
          messagesContainer.innerHTML = `
            <div class="floating-ai-msg assistant animate-fade-in">
              <div class="fab-avatar"><i class="fa-solid fa-dove"></i></div>
              <div class="fab-bubble">Đã làm mới dòng bộ nhớ hội thoại Kimchi Stream. Sẵn sàng hỗ trợ bạn!</div>
            </div>
          `;
        }
        const drawerMsgs = document.getElementById('ai-messages-list');
        if (drawerMsgs) {
          drawerMsgs.innerHTML = `
            <div class="ai-message assistant">
              <i class="fa-solid fa-dove" style="color: var(--accent-gold); margin-top: 2px;"></i>
              <div>Đã làm mới dòng bộ nhớ hội thoại Kimchi Stream. Sẵn sàng tiếp nhận câu hỏi mới!</div>
            </div>
          `;
        }
      });
    }

    // Settings Modal Trigger
    const settingsBtn = document.getElementById('floating-ai-settings-btn');
    settingsBtn?.addEventListener('click', () => {
      this.openAISettingsModal();
    });

    // Initialize Model Badge & Role Pills
    this.updateFloatingAIModelBadge();
    this.updateFloatingAIRolePills();

    // Role Buttons Selection
    widget.querySelectorAll('.fab-role-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const role = btn.dataset.role;
        aiAssistant.setRole(role);
        this.updateFloatingAIRolePills();
        document.querySelectorAll('#drawer-inspector .fab-role-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.role === role);
        });
      });
    });

    sendBtn?.addEventListener('click', () => executeFloatingQuery());
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        executeFloatingQuery();
      }
    });
  }

  // Update Active AI Model Badge
  updateFloatingAIModelBadge() {
    const badge = document.getElementById('floating-ai-model-badge');
    if (!badge) return;
    const pInfo = aiAssistant.getActiveProviderInfo();
    badge.innerHTML = `<i class="fa-solid fa-microchip"></i> ${pInfo.badge}`;
  }

  // Update Active Role Pills styling
  updateFloatingAIRolePills() {
    const currentRole = aiAssistant.getRole();
    document.querySelectorAll('.fab-role-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.role === currentRole);
    });
  }

  // Open AI Multi-Model Configuration Modal (Kimchi-Style)
  openAISettingsModal() {
    const modal = document.getElementById('ai-settings-modal');
    if (!modal) return;

    const providerSelect = document.getElementById('ai-provider-select');
    const roleSelect = document.getElementById('ai-default-role-select');

    if (providerSelect) providerSelect.value = aiAssistant.getProvider();
    if (roleSelect) roleSelect.value = aiAssistant.getRole();

    providerSelect?.dispatchEvent(new Event('change'));
    modal.classList.remove('hidden');
  }

  // Initialize AI Multi-Model Configuration Modal Listeners
  initAISettingsModal() {
    const modal = document.getElementById('ai-settings-modal');
    if (!modal) return;

    const closeBtn = document.getElementById('ai-settings-close-btn');
    const cancelBtn = document.getElementById('ai-settings-cancel-btn');
    const saveBtn = document.getElementById('ai-settings-save-btn');
    const providerSelect = document.getElementById('ai-provider-select');
    const modelSelect = document.getElementById('ai-model-select');
    const apiKeyGroup = document.getElementById('ai-api-key-group');
    const apiKeyInput = document.getElementById('ai-api-key-input');
    const apiKeyLabel = document.getElementById('ai-api-key-label');
    const apiKeyHelpLink = document.getElementById('ai-api-key-help-link');
    const toggleKeyVisibilityBtn = document.getElementById('ai-toggle-key-visibility-btn');
    const ollamaGroup = document.getElementById('ai-ollama-group');
    const ollamaEndpointInput = document.getElementById('ai-ollama-endpoint-input');
    const roleSelect = document.getElementById('ai-default-role-select');
    const testBtn = document.getElementById('ai-test-connection-btn');
    const testStatus = document.getElementById('ai-test-status');

    const updateProviderFields = () => {
      const provId = providerSelect.value;
      const providers = aiAssistant.getProvidersList();
      const p = providers.find(x => x.id === provId);

      // Populate models
      if (modelSelect) {
        modelSelect.innerHTML = (p?.models || []).map(m => `
          <option value="${m.id}">${m.name}</option>
        `).join('');
        modelSelect.value = aiAssistant.getModel(provId);
      }

      if (provId === 'berea-offline') {
        apiKeyGroup?.classList.add('hidden');
        ollamaGroup?.classList.add('hidden');
      } else if (provId === 'ollama') {
        apiKeyGroup?.classList.add('hidden');
        ollamaGroup?.classList.remove('hidden');
        if (ollamaEndpointInput) ollamaEndpointInput.value = aiAssistant.getOllamaEndpoint();
      } else {
        apiKeyGroup?.classList.remove('hidden');
        ollamaGroup?.classList.add('hidden');
        if (apiKeyInput) apiKeyInput.value = aiAssistant.getApiKey(provId);

        if (provId === 'gemini') {
          if (apiKeyLabel) apiKeyLabel.textContent = 'Google Gemini API Key';
          if (apiKeyHelpLink) {
            apiKeyHelpLink.href = 'https://aistudio.google.com/app/apikey';
            apiKeyHelpLink.textContent = 'Lấy Gemini API Key miễn phí (Google AI Studio)';
          }
        } else if (provId === 'deepseek') {
          if (apiKeyLabel) apiKeyLabel.textContent = 'DeepSeek API Key';
          if (apiKeyHelpLink) {
            apiKeyHelpLink.href = 'https://platform.deepseek.com/';
            apiKeyHelpLink.textContent = 'Lấy DeepSeek API Key';
          }
        } else {
          if (apiKeyLabel) apiKeyLabel.textContent = 'OpenAI API Key';
          if (apiKeyHelpLink) {
            apiKeyHelpLink.href = 'https://platform.openai.com/api-keys';
            apiKeyHelpLink.textContent = 'Lấy OpenAI API Key';
          }
        }
      }
      if (testStatus) testStatus.style.display = 'none';
    };

    providerSelect?.addEventListener('change', updateProviderFields);

    toggleKeyVisibilityBtn?.addEventListener('click', () => {
      if (apiKeyInput.type === 'password') {
        apiKeyInput.type = 'text';
        toggleKeyVisibilityBtn.innerHTML = '<i class="fa-solid fa-eye-slash"></i>';
      } else {
        apiKeyInput.type = 'password';
        toggleKeyVisibilityBtn.innerHTML = '<i class="fa-solid fa-eye"></i>';
      }
    });

    testBtn?.addEventListener('click', async () => {
      if (!testStatus) return;
      testStatus.style.display = 'block';
      testStatus.style.background = 'rgba(88, 166, 255, 0.1)';
      testStatus.style.border = '1px solid #58a6ff';
      testStatus.style.color = '#58a6ff';
      testStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang kiểm tra kết nối với mô hình...';

      const provId = providerSelect.value;
      const keyVal = (apiKeyInput?.value || '').trim();

      try {
        if (provId === 'berea-offline') {
          testStatus.style.background = 'rgba(46, 160, 67, 0.15)';
          testStatus.style.border = '1px solid #2ea043';
          testStatus.style.color = '#3fb950';
          testStatus.innerHTML = '<i class="fa-solid fa-circle-check"></i> Berea Autonomous Core (Offline RAG) luôn sẵn sàng 100%! Không cần kết nối internet.';
          return;
        }

        if (provId === 'gemini') {
          if (!keyVal) throw new Error('Vui lòng nhập Gemini API Key trước khi kiểm tra.');
          const mod = modelSelect?.value || 'gemini-2.0-flash';
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${keyVal}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Ping: Logos AI' }] }] })
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error?.message || `Lỗi phản hồi (${res.status})`);
          }
        } else if (provId === 'openai') {
          if (!keyVal) throw new Error('Vui lòng nhập OpenAI API Key trước khi kiểm tra.');
          const res = await fetch('https://api.openai.com/v1/models', {
            headers: { 'Authorization': `Bearer ${keyVal}` }
          });
          if (!res.ok) throw new Error('OpenAI API Key không hợp lệ.');
        } else if (provId === 'deepseek') {
          if (!keyVal) throw new Error('Vui lòng nhập DeepSeek API Key trước khi kiểm tra.');
          const res = await fetch('https://api.deepseek.com/models', {
            headers: { 'Authorization': `Bearer ${keyVal}` }
          });
          if (!res.ok) throw new Error('DeepSeek API Key không hợp lệ.');
        } else if (provId === 'ollama') {
          const endpoint = (ollamaEndpointInput?.value || 'http://localhost:11434').replace(/\/$/, '');
          const res = await fetch(`${endpoint}/api/tags`);
          if (!res.ok) throw new Error(`Không thể kết nối với Ollama tại ${endpoint}.`);
        }

        testStatus.style.background = 'rgba(46, 160, 67, 0.15)';
        testStatus.style.border = '1px solid #2ea043';
        testStatus.style.color = '#3fb950';
        testStatus.innerHTML = '<i class="fa-solid fa-circle-check"></i> Kết nối thành công! Mô hình đã sẵn sàng hoạt động.';
      } catch (err) {
        testStatus.style.background = 'rgba(248, 81, 73, 0.15)';
        testStatus.style.border = '1px solid #f85149';
        testStatus.style.color = '#f85149';
        testStatus.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> ${err.message}`;
      }
    });

    saveBtn?.addEventListener('click', () => {
      const provId = providerSelect?.value || 'berea-offline';
      const modelId = modelSelect?.value || 'berea-v2';
      const keyVal = (apiKeyInput?.value || '').trim();
      const roleId = roleSelect?.value || 'copilot';
      const ollamaEndpoint = (ollamaEndpointInput?.value || 'http://localhost:11434').trim();

      aiAssistant.setProvider(provId);
      aiAssistant.setModel(provId, modelId);
      aiAssistant.setApiKey(keyVal, provId);
      aiAssistant.setRole(roleId);
      aiAssistant.setOllamaEndpoint(ollamaEndpoint);

      this.updateFloatingAIModelBadge();
      this.updateFloatingAIRolePills();
      this.renderDrawerContent();

      modal.classList.add('hidden');
    });

    closeBtn?.addEventListener('click', () => modal.classList.add('hidden'));
    cancelBtn?.addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  }

  // Bind interactive Copilot Action Buttons inside chat bubbles
  bindCopilotActionButtons(container) {
    if (!container) return;
    container.querySelectorAll('.copilot-action-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const action = btn.dataset.action;
        const book = btn.dataset.book;
        const chapter = parseInt(btn.dataset.chapter, 10);
        const query = btn.dataset.query;

        document.getElementById('portal-utility-modal')?.classList.add('hidden');

        if (action === 'navigate' && book) {
          this.navigateToPassage(book, chapter || 1, 1);
        } else if (action === 'compare') {
          state.setDrawerTab('parallel');
          if (book) {
            this.navigateToPassage(book, chapter || 1, 1);
          } else {
            state.setDrawerOpen(true);
            this.renderDrawerContent();
          }
        } else if (action === 'search' && query) {
          const searchInput = document.getElementById('omni-search-input');
          if (searchInput) {
            searchInput.value = query;
            searchInput.focus();
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
      });
    });
  }

  addFloatingAIMessage(sender, htmlContent) {
    const container = document.getElementById('floating-ai-messages');
    if (!container) return null;

    const msg = document.createElement('div');
    msg.className = `floating-ai-msg ${sender}`;

    const icon = sender === 'assistant'
      ? `<div class="fab-avatar" style="width: 26px; height: 26px; font-size: 0.75rem;"><i class="fa-solid fa-robot"></i></div>`
      : `<div class="fab-avatar" style="width: 26px; height: 26px; font-size: 0.75rem; background: rgba(255,255,255,0.1); border-color: var(--border-medium); color: #fff;"><i class="fa-solid fa-user"></i></div>`;

    const bubble = document.createElement('div');
    bubble.className = 'floating-ai-msg-bubble';
    bubble.innerHTML = htmlContent;

    msg.innerHTML = icon;
    msg.appendChild(bubble);
    container.appendChild(msg);
    container.scrollTop = container.scrollHeight;
    return bubble;
  }

  updateFloatingAIChips() {
    const chipsBar = document.getElementById('floating-ai-chips-bar');
    if (!chipsBar) return;

    const currentBookObj = bibleEngine.getBookById(state.currentBook);
    const bookNameVi = currentBookObj ? currentBookObj.name_vi : state.currentBook;
    const refStr = `${bookNameVi} ${state.currentChapter}:${state.currentVerse || 1}`;

    const prompts = aiAssistant.getSuggestedPrompts(refStr, currentBookObj);
    chipsBar.innerHTML = prompts.map(p => `
      <button class="fab-chip" data-prompt="${p}">${p}</button>
    `).join('');

    chipsBar.querySelectorAll('.fab-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = document.getElementById('floating-ai-input');
        if (input) {
          input.value = btn.dataset.prompt;
          const sendBtn = document.getElementById('floating-ai-send-btn');
          sendBtn?.click();
        }
      });
    });
  }

  // 11.8 Quản lý Bảng Màu Sắc & Cỡ Chữ (Theme Palette & Typography Studio)
  openThemeSelectorModal() {
    this.populateThemeSelectorModal();
    const modal = document.getElementById('theme-selector-modal');
    modal?.classList.remove('hidden');
  }

  populateThemeSelectorModal() {
    const grid = document.getElementById('themes-grid');
    if (!grid) return;

    grid.innerHTML = THEMES_LIST.map(theme => {
      const isActive = state.currentTheme === theme.id;
      return `
        <div class="theme-card ${isActive ? 'active' : ''}" data-theme-id="${theme.id}">
          <div class="theme-card-header">
            <div class="theme-card-title">
              <i class="fa-solid ${theme.icon}" style="color: ${theme.palette[3]};"></i>
              <span>${theme.name}</span>
            </div>
            <span class="theme-active-badge"><i class="fa-solid fa-check"></i> Đang dùng</span>
          </div>

          <div class="theme-swatches-row">
            <div class="theme-swatch-circle" style="background: ${theme.palette[0]};" title="Màu nền chính"></div>
            <div class="theme-swatch-circle" style="background: ${theme.palette[1]};" title="Màu bề mặt"></div>
            <div class="theme-swatch-circle" style="background: ${theme.palette[2]};" title="Màu chữ"></div>
            <div class="theme-swatch-circle" style="background: ${theme.palette[3]};" title="Màu điểm nhấn"></div>
          </div>

          <div class="theme-preview-strip" style="background: ${theme.previewCard}; color: ${theme.previewText}; border-color: ${theme.previewAccent};">
            <span style="color: ${theme.previewAccent}; font-weight: 700; margin-right: 4px;">1</span> Ban đầu có Ngôi Lời...
          </div>

          <div class="theme-desc">${theme.subtitle}</div>
        </div>
      `;
    }).join('');

    // Gắn sự kiện chuyển đổi màu sắc 1-chạm
    grid.querySelectorAll('.theme-card').forEach(card => {
      card.addEventListener('click', () => {
        const themeId = card.dataset.themeId;
        state.setTheme(themeId);
      });
    });

    this.updateFontSizeUI(state.currentFontSize);
  }

  initThemeSelectorModal() {
    const fontOptions = document.getElementById('font-size-options');
    if (!fontOptions) return;

    fontOptions.querySelectorAll('.font-size-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const size = btn.dataset.size;
        state.setFontSize(size);
      });
    });
  }

  updateThemeUI(themeId) {
    const themeObj = THEMES_LIST.find(t => t.id === themeId) || THEMES_LIST[0];

    // Cập nhật nhãn màu trên thanh Header
    const label = document.getElementById('current-theme-label');
    if (label && themeObj) {
      label.textContent = themeObj.name.split(' ')[0];
    }

    // Làm nổi bật thẻ đang chọn trong modal
    document.querySelectorAll('#themes-grid .theme-card').forEach(card => {
      card.classList.toggle('active', card.dataset.themeId === themeId);
    });

    // Cập nhật dòng trạng thái trên Menu Mobile
    const mobileText = document.getElementById('mobile-theme-status-text');
    if (mobileText && themeObj) {
      mobileText.textContent = `Giao Diện: ${themeObj.name}`;
    }
  }

  updateFontSizeUI(fontSize = 'medium') {
    document.querySelectorAll('#font-size-options .font-size-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.size === fontSize);
    });
  }

  // 12. Triển khai Hệ Thống Điều Hướng & Đối Chiếu Di Động (Mobile Responsive UX)
  initMobileResponsiveUX() {
    const btnRead = document.getElementById('btn-mobile-read');
    const btnParallel = document.getElementById('btn-mobile-parallel');
    const btnTsk = document.getElementById('btn-mobile-tsk');
    const btnBooks = document.getElementById('btn-mobile-books');
    const btnSearch = document.getElementById('btn-mobile-search');
    const btnDonate = document.getElementById('btn-mobile-donate');
    const btnMenu = document.getElementById('btn-mobile-menu');
    const drawer = document.getElementById('drawer-inspector');
    const dragHandle = document.getElementById('bottom-sheet-drag-handle');
    const mobileMenuModal = document.getElementById('mobile-menu-modal');

    const headerCompareBtn = document.getElementById('mobile-header-compare-btn');
    const headerTskBtn = document.getElementById('mobile-header-tsk-btn');

    // Nút mở Tab Riêng "KT Đối Chiếu" trên Header & Bottom Nav Mobile
    headerTskBtn?.addEventListener('click', () => {
      if (state.activeView === 'tsk') {
        state.setActiveView('bible');
      } else {
        state.setActiveView('tsk');
      }
    });

    btnTsk?.addEventListener('click', () => {
      state.setActiveView('tsk');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    btnDonate?.addEventListener('click', () => {
      state.setActiveView('donate');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Nút Bật/Tắt Chế Độ Đối Chiếu Chia Đôi Màn Hình 50/50 (Trên / Dưới) trên Header Mobile
    headerCompareBtn?.addEventListener('click', () => {
      if (state.activeView !== 'bible') {
        state.setActiveView('bible');
      }
      if (typeof window !== 'undefined' && window.innerWidth <= 991) {
        if (state.isDrawerOpen) {
          state.setDrawerOpen(false);
        } else {
          state.setReadingMode('standard');
          state.setDrawerTab('parallel');
          state.selectVerse(state.currentVerse || 1, true);
        }
      } else {
        state.toggleReadingMode();
      }
    });

    // Nút 1: Đọc Kinh Thánh (Chế độ đọc chuẩn)
    btnRead?.addEventListener('click', () => {
      state.setActiveView('bible');
      state.setReadingMode('standard');
      drawer?.classList.remove('expanded');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Nút 2: Mở Chế Độ Đối Chiếu Đa Bản Dịch Trực Tiếp hoặc Mở Bảng Đối Chiếu Bottom Sheet
    btnParallel?.addEventListener('click', () => {
      if (state.readingMode !== 'parallel') {
        state.setReadingMode('parallel');
      } else {
        // Nếu đã ở chế độ đối chiếu, chuyển đổi mở/đóng Bottom Sheet
        if (state.isDrawerOpen && state.activeDrawerTab === 'parallel') {
          state.setDrawerOpen(false);
        } else {
          state.setDrawerTab('parallel');
          state.setDrawerOpen(true);
        }
      }
    });

    // Nút 3: Chọn Sách & Chương Nhanh
    btnBooks?.addEventListener('click', () => {
      this.populateBookPicker();
      document.getElementById('book-picker-modal')?.classList.remove('hidden');
    });

    // Nút 4: Tìm Kiếm Nhanh
    btnSearch?.addEventListener('click', () => {
      const searchInput = document.getElementById('omni-search-input');
      if (searchInput) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        searchInput.focus();
        searchInput.select();
      }
    });

    // Nút 5: Menu Khám Phá (Bottom Nav) & Nút Drawer Toggle trên Header Mới
    const openMobileDrawer = () => {
      if (mobileMenuModal) {
        const statusText = document.getElementById('mobile-admin-status-text');
        if (statusText) {
          statusText.textContent = state.currentUserRole === 'admin' 
            ? 'Quản Trị Viên (Đang Đăng Nhập)' 
            : 'Đăng Nhập Quản Trị';
        }
        const roleBadge = document.getElementById('mobile-drawer-role-badge');
        if (roleBadge) {
          roleBadge.textContent = state.currentUserRole === 'admin' ? 'Quản Trị Viên' : 'Độc Giả Thánh Kinh';
        }
        mobileMenuModal.classList.remove('hidden');
      }
    };

    btnMenu?.addEventListener('click', openMobileDrawer);
    document.getElementById('mobile-drawer-toggle')?.addEventListener('click', openMobileDrawer);

    // Xử lý các Thẻ Thao Tác Nhanh trên Mobile Dashboard (Screen 1 Mẫu Mới)
    document.querySelectorAll('.portal-mobile-dashboard .mobile-dash-card').forEach(card => {
      card.addEventListener('click', () => {
        const action = card.dataset.action;
        if (action === 'read') {
          state.setActiveView('bible');
          state.setReadingMode('standard');
        } else if (action === 'compare') {
          state.setActiveView('bible');
          state.setReadingMode('parallel');
        } else if (action === 'quiz') {
          this.switchView('quiz');
        } else if (action === 'audio') {
          this.playChapterAudio(state.currentBook || 'GEN', state.currentChapter || 1, state.currentVerse || 1, state.primaryVersion || 'BTT');
        } else if (['fav-verses', 'responsive', 'survey', 'stories', 'dictionary'].includes(action)) {
          this.openPortalUtilityModal(action);
        }
      });
    });

    // Thanh Kéo Bottom Sheet (Drag Handle Gestures & Tap)
    if (dragHandle && drawer) {
      // Chạm vào thanh kéo để chuyển đổi độ cao 56vh <-> 82vh (Mở rộng để tra cứu nhiều bản dịch)
      dragHandle.addEventListener('click', () => {
        drawer.classList.toggle('expanded');
      });

      // Vuốt xuống để đóng Bottom Sheet
      let touchStartY = 0;
      dragHandle.addEventListener('touchstart', (e) => {
        touchStartY = e.touches[0].clientY;
      }, { passive: true });

      dragHandle.addEventListener('touchend', (e) => {
        const touchEndY = e.changedTouches[0].clientY;
        const deltaY = touchEndY - touchStartY;
        if (deltaY > 50) {
          // Vuốt xuống quá 50px -> Đóng Drawer
          state.setDrawerOpen(false);
          drawer.classList.remove('expanded');
        } else if (deltaY < -40) {
          // Vuốt lên quá 40px -> Mở rộng toàn màn hình
          drawer.classList.add('expanded');
        }
      }, { passive: true });
    }

    // Xử lý các nút trong Menu Khám Phá & Menu Trượt Mobile
    if (mobileMenuModal) {
      // Bộ lọc tìm kiếm nhanh các mục menu (tiếng Việt có dấu & không dấu)
      const drawerFilterInput = document.getElementById('mobile-drawer-filter-input');
      const drawerFilterClear = document.getElementById('mobile-drawer-filter-clear');
      const drawerFilterEmpty = document.getElementById('mobile-drawer-filter-empty');
      const normalizeMenuStr = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

      const applyDrawerFilter = (rawQuery) => {
        const q = normalizeMenuStr(rawQuery);
        if (drawerFilterClear) drawerFilterClear.classList.toggle('hidden', !q);

        let totalVisible = 0;
        mobileMenuModal.querySelectorAll('.mobile-drawer-group').forEach(group => {
          const items = group.querySelectorAll('.mobile-menu-btn, .mobile-drawer-row, .mobile-menu-row');
          let groupVisible = 0;
          items.forEach(item => {
            const hay = normalizeMenuStr(`${item.textContent} ${item.dataset.filterKw || ''}`);
            const match = !q || hay.includes(q);
            item.classList.toggle('drawer-item-hidden', !match);
            if (match) groupVisible++;
          });
          group.classList.toggle('drawer-item-hidden', groupVisible === 0);
          totalVisible += groupVisible;
        });

        if (drawerFilterEmpty) {
          drawerFilterEmpty.classList.toggle('hidden', totalVisible > 0);
        }
      };

      const resetDrawerFilter = () => {
        if (drawerFilterInput && drawerFilterInput.value) {
          drawerFilterInput.value = '';
          applyDrawerFilter('');
        }
      };

      if (drawerFilterInput) {
        drawerFilterInput.addEventListener('input', () => applyDrawerFilter(drawerFilterInput.value));
      }
      if (drawerFilterClear) {
        drawerFilterClear.addEventListener('click', () => {
          if (drawerFilterInput) drawerFilterInput.value = '';
          applyDrawerFilter('');
          drawerFilterInput?.focus();
        });
      }

      mobileMenuModal.querySelectorAll('.mobile-menu-btn, .mobile-drawer-row').forEach(btn => {
        btn.addEventListener('click', () => {
          resetDrawerFilter();
          mobileMenuModal.classList.add('hidden');
          const targetNav = btn.dataset.nav;
          const utility = btn.dataset.utility;

          if (utility) {
            this.openPortalUtilityModal(utility);
            return;
          }

          if (targetNav === 'portal' || targetNav === 'bible' || targetNav === 'tsk' || targetNav === 'quiz' || targetNav === 'survey' || targetNav === 'blog' || targetNav === 'community' || targetNav === 'media' || targetNav === 'donate') {
            state.setActiveView(targetNav);
          } else if (targetNav === 'ai') {
            if (typeof this.openFloatingAI === 'function') this.openFloatingAI();
          } else if (targetNav === 'audio') {
            this.playChapterAudio(state.currentBook || 'GEN', state.currentChapter || 1, state.currentVerse || 1, state.primaryVersion || 'BTT');
          } else if (targetNav === 'versions') {
            this.populateVersionSelector('vi');
            document.getElementById('version-selector-modal')?.classList.remove('hidden');
          } else if (targetNav === 'search') {
            this.openHTTLVNSearchModal();
          }
        });
      });

      // Nút Chọn Bản Dịch Đọc Chính trong Lưới Menu Mobile & Hàng Cài Đặt
      document.getElementById('mobile-menu-primary-version-btn')?.addEventListener('click', () => {
        mobileMenuModal.classList.add('hidden');
        this.populatePrimaryVersionSelector();
        document.getElementById('primary-version-modal')?.classList.remove('hidden');
      });
      document.getElementById('mobile-drawer-primary-version-row')?.addEventListener('click', () => {
        mobileMenuModal.classList.add('hidden');
        this.populatePrimaryVersionSelector();
        document.getElementById('primary-version-modal')?.classList.remove('hidden');
      });

      // Nút Chọn Nhanh 66 Sách trong Lưới Menu Mobile
      document.getElementById('mobile-menu-books-shortcut-btn')?.addEventListener('click', () => {
        mobileMenuModal.classList.add('hidden');
        this.populateBookPicker();
        document.getElementById('book-picker-modal')?.classList.remove('hidden');
      });

      // Nút Theme trong Menu Mobile
      document.getElementById('mobile-menu-theme-btn')?.addEventListener('click', () => {
        mobileMenuModal.classList.add('hidden');
        this.openThemeSelectorModal();
      });

      // Nút Chọn Sách trong Menu Mobile
      document.getElementById('mobile-menu-books-btn')?.addEventListener('click', () => {
        mobileMenuModal.classList.add('hidden');
        this.populateBookPicker();
        document.getElementById('book-picker-modal')?.classList.remove('hidden');
      });

      // Nút Quản Trị trong Menu Mobile
      document.getElementById('mobile-menu-admin-btn')?.addEventListener('click', () => {
        mobileMenuModal.classList.add('hidden');
        if (state.currentUserRole === 'admin') {
          if (confirm('Bạn đang ở quyền Quản Trị Viên. Bạn có muốn đăng xuất về quyền Khách không?')) {
            state.logoutAdmin();
          }
        } else {
          this.openAdminAuthModal();
        }
      });
    }
  }

  // Cập nhật giao diện khi chuyển đổi chế độ đọc (Đọc Thường <-> Đọc Đối Chiếu)
  updateReadingModeUI(mode) {
    const isParallel = mode === 'parallel';
    const headerBtn = document.getElementById('mobile-header-compare-btn');
    const headerLabel = document.getElementById('mobile-header-compare-label');
    if (headerBtn) {
      headerBtn.classList.toggle('active', isParallel);
      const icon = headerBtn.querySelector('i');
      if (icon) {
        icon.className = isParallel ? 'fa-solid fa-book-open' : 'fa-solid fa-columns';
      }
    }
    if (headerLabel) {
      headerLabel.textContent = isParallel ? 'Đọc Thường' : 'Đối Chiếu';
    }

    const mobileReadBtn = document.getElementById('btn-mobile-read');
    const mobileParallelBtn = document.getElementById('btn-mobile-parallel');
    if (mobileReadBtn) mobileReadBtn.classList.toggle('active', !isParallel && state.activeView === 'bible');
    if (mobileParallelBtn) mobileParallelBtn.classList.toggle('active', isParallel && state.activeView === 'bible');
  }
}

// Auto-bootstrap when DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  const app = new LogosApp();
  app.init();
  window.logosApp = app;
});

if (typeof window !== 'undefined') { window.normalizeBibleAudioText = (t) => app ? app.normalizeBibleAudioText(t) : t; }
