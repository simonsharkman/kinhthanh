/* ==========================================================================
   LOGOS MULTIVERSE - SEMINARY ENGINE (VIỆN THÁNH KINH THẦN HỌC)
   Quản lý & hiển thị chương trình đào tạo Cử Nhân, Cao Học & Tiến Sĩ Thần Học
   + Trình Đọc Giáo Trình Nội Bộ (100% dữ liệu tại chỗ — 0 chuyển tiếp trang ngoài)
   ========================================================================== */

const PROGRESS_STORAGE_KEY = 'logos_seminary_progress_v1';
const FONT_SIZE_STORAGE_KEY = 'logos_seminary_reader_font_v1';

class SeminaryEngine {
  constructor() {
    this.data = null;
    this.courseCache = {};
    this.activeTab = 'overview'; // 'overview' | 'bth' | 'mdiv' | 'mam' | 'dmin' | 'dce'
    this.activeReaderCourse = null; // { courseMeta, payload, chapterIndex }
    this.searchQuery = '';
    this.onlyWithResources = false;
    this.completedCourseIds = this.loadProgress();
    this.readerFontSize = this.loadReaderFontSize();
  }

  async loadData() {
    if (this.data) return this.data;
    try {
      const res = await fetch('data/seminary-programs.json');
      if (res.ok) {
        this.data = await res.json();
        return this.data;
      }
    } catch (e) {
      console.error('Không thể tải dữ liệu Viện Thánh Kinh Thần Học:', e);
    }
    return null;
  }

  async loadCourseContent(localCourseId, courseFile = null) {
    if (!localCourseId) return null;
    if (this.courseCache[localCourseId]) return this.courseCache[localCourseId];
    const url = courseFile || `data/seminary/courses/${localCourseId}.json`;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const payload = await res.json();
        this.courseCache[localCourseId] = payload;
        return payload;
      }
    } catch (e) {
      console.error(`Không thể tải giáo trình nội bộ ${localCourseId}:`, e);
    }
    return null;
  }

  findCourseMetaById(courseOrLocalId) {
    if (!this.data || !Array.isArray(this.data.programs)) return null;
    for (const p of this.data.programs) {
      for (const g of p.groups || []) {
        for (const c of g.courses || []) {
          if (c.id === courseOrLocalId || c.local_course_id === courseOrLocalId) {
            return { program: p, group: g, course: c };
          }
        }
      }
    }
    return null;
  }

  loadProgress() {
    try {
      if (typeof localStorage === 'undefined') return new Set();
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
      return new Set();
    }
  }

  saveProgress() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(Array.from(this.completedCourseIds)));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  loadReaderFontSize() {
    try {
      if (typeof localStorage === 'undefined') return 17;
      const val = parseInt(localStorage.getItem(FONT_SIZE_STORAGE_KEY), 10);
      return (val >= 14 && val <= 24) ? val : 17;
    } catch (e) {
      return 17;
    }
  }

  adjustReaderFontSize(delta) {
    this.readerFontSize = Math.max(14, Math.min(24, this.readerFontSize + delta));
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(this.readerFontSize));
      }
    } catch (e) {}
    return this.readerFontSize;
  }

  toggleCourseCompleted(courseId) {
    if (!courseId) return false;
    if (this.completedCourseIds.has(courseId)) {
      this.completedCourseIds.delete(courseId);
    } else {
      this.completedCourseIds.add(courseId);
    }
    this.saveProgress();
    return this.completedCourseIds.has(courseId);
  }

  normalizeText(str) {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ')
      .trim();
  }

  getProgramStats(program) {
    if (!program || !Array.isArray(program.groups)) {
      return { totalListed: 0, localCourseCount: 0, completedCount: 0, completedCredits: 0 };
    }
    let totalListed = 0;
    let localCourseCount = 0;
    let completedCount = 0;
    let completedCredits = 0;

    program.groups.forEach(g => {
      (g.courses || []).forEach(c => {
        totalListed++;
        if (c.local_course_id) localCourseCount++;
        if (this.completedCourseIds.has(c.id)) {
          completedCount++;
          completedCredits += (c.credits || 3);
        }
      });
    });

    return { totalListed, localCourseCount, completedCount, completedCredits };
  }

  getGlobalStats() {
    if (!this.data || !Array.isArray(this.data.programs)) {
      return { programCount: 0, totalCourses: 0, localCourseCount: 0, uniqueTextbooks: 0, completedCount: 0 };
    }
    let totalCourses = 0;
    let localCourseCount = 0;
    let completedCount = 0;
    const uniqueLocalIds = new Set();

    this.data.programs.forEach(p => {
      const s = this.getProgramStats(p);
      totalCourses += s.totalListed;
      localCourseCount += s.localCourseCount;
      completedCount += s.completedCount;
      (p.groups || []).forEach(g => {
        (g.courses || []).forEach(c => {
          if (c.local_course_id) uniqueLocalIds.add(c.local_course_id);
        });
      });
    });

    return {
      programCount: this.data.programs.length,
      totalCourses,
      localCourseCount,
      uniqueTextbooks: uniqueLocalIds.size,
      completedCount
    };
  }

  matchesCourse(course, query, onlyWithLocal = false) {
    if (onlyWithLocal && !course.local_course_id) return false;
    const q = (query || '').trim();
    if (!q) return true;
    const qNorm = this.normalizeText(q);
    const haystack = this.normalizeText(`${course.code || ''} ${course.title_vi || ''} ${course.title_en || ''} ${course.author || ''}`);
    return haystack.includes(qNorm);
  }

  searchAcrossAllPrograms(query, onlyWithLocal = false) {
    if (!this.data || !Array.isArray(this.data.programs)) return [];
    const results = [];
    this.data.programs.forEach(program => {
      (program.groups || []).forEach(group => {
        (group.courses || []).forEach(course => {
          if (this.matchesCourse(course, query, onlyWithLocal)) {
            results.push({ program, group, course });
          }
        });
      });
    });
    return results;
  }

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  renderCourseRowHTML(course, programBadge = null) {
    const isDone = this.completedCourseIds.has(course.id);
    const creditsLabel = `${course.credits || 3} TC`;
    const progPill = programBadge
      ? `<span class="sem-course-prog-pill" style="--prog-color: ${programBadge.color};">${this.escapeHtml(programBadge.label)}</span>`
      : '';

    const localBtn = course.local_course_id
      ? `<button type="button" class="sem-action-btn sem-btn-read-local" data-read-course="${this.escapeHtml(course.id)}" data-local-course="${this.escapeHtml(course.local_course_id)}" data-course-file="${this.escapeHtml(course.course_file || '')}" title="Đọc trọn bộ giáo trình ngay trên Kinh Thánh Logos">
           <i class="fa-solid fa-book-open-reader"></i> <span>Đọc Giáo Trình${course.chapter_count > 1 ? ` (${course.chapter_count} chương)` : ''}</span>
         </button>`
      : '';

    const bibleBtn = course.bible_ref
      ? `<button type="button" class="sem-action-btn sem-btn-bible" data-book="${course.bible_ref.book}" data-ch="${course.bible_ref.chapter || 1}" title="Mở đọc trực tiếp trên Kinh Thánh Đối Chiếu">
           <i class="fa-solid fa-book-bible"></i> <span>Đọc Kinh Thánh</span>
         </button>`
      : '';

    const surveyBtn = course.survey_chapter
      ? `<button type="button" class="sem-action-btn sem-btn-survey" data-survey-ch="${course.survey_chapter}" title="Đọc Thánh Kinh Lược Khảo">
           <i class="fa-solid fa-book-bookmark"></i> <span>Lược Khảo</span>
         </button>`
      : '';

    const aiQuery = `Hãy tóm tắt đề cương, trọng tâm Kinh Thánh và ứng dụng mục vụ của môn học "${course.title_vi}" (${course.title_en}) theo Quy Tắc Nghiên Cứu Kinh Thánh Tam Kỳ.`;
    const aiBtn = `<button type="button" class="sem-action-btn sem-btn-ai" data-ai-prompt="${this.escapeHtml(aiQuery)}" title="Hỏi Trợ Lý Thánh Kinh AI về môn học này">
        <i class="fa-solid fa-wand-magic-sparkles"></i> <span>Hỏi AI</span>
      </button>`;

    const metaSubParts = [];
    if (course.title_en) metaSubParts.push(this.escapeHtml(course.title_en));
    if (course.author) metaSubParts.push(`Tác giả: ${this.escapeHtml(course.author)}`);
    if (course.word_count) metaSubParts.push(`${course.word_count.toLocaleString('vi-VN')} từ`);

    return `
      <div class="sem-course-row ${isDone ? 'is-completed' : ''} ${course.is_dissertation ? 'is-dissertation' : ''} ${course.local_course_id ? 'has-local-book' : ''}" data-course-id="${course.id}">
        <label class="sem-course-check" title="Đánh dấu đã học xong môn này">
          <input type="checkbox" class="sem-course-checkbox" data-course-id="${course.id}" ${isDone ? 'checked' : ''}>
          <span class="sem-check-box"><i class="fa-solid fa-check"></i></span>
        </label>
        <div class="sem-course-main">
          <div class="sem-course-top">
            <span class="sem-course-code">${this.escapeHtml(course.code)}</span>
            <h4 class="sem-course-title-vi">${this.escapeHtml(course.title_vi)}</h4>
            ${progPill}
            <span class="sem-course-credits">${creditsLabel}</span>
          </div>
          ${metaSubParts.length ? `<div class="sem-course-title-en">${metaSubParts.join(' &bull; ')}</div>` : ''}
        </div>
        <div class="sem-course-actions">
          ${localBtn}
          ${bibleBtn}
          ${surveyBtn}
          ${aiBtn}
        </div>
      </div>
    `;
  }

  // Trình Đọc Giáo Trình Nội Bộ (Built-in Seminary Textbook Reader — Zero External Redirects)
  renderCourseReaderHTML() {
    const active = this.activeReaderCourse;
    if (!active || !active.payload) {
      return `
        <div class="sem-loading-box">
          <i class="fa-solid fa-spinner fa-spin"></i> Đang tải nội dung giáo trình...
        </div>
      `;
    }

    const { courseMeta, payload, chapterIndex = 0 } = active;
    const chapters = payload.chapters || [];
    const safeIdx = Math.max(0, Math.min(chapters.length - 1, chapterIndex));
    const currentChapter = chapters[safeIdx] || { id: 'ch-1', title: payload.title_vi, blocks: [] };
    const courseId = courseMeta?.course?.id || payload.id;
    const isDone = this.completedCourseIds.has(courseId);

    const tocItemsHTML = chapters.map((ch, idx) => `
      <button type="button" class="sem-toc-item ${idx === safeIdx ? 'active' : ''}" data-sem-ch-idx="${idx}">
        <span class="sem-toc-num">${idx + 1}</span>
        <span class="sem-toc-title">${this.escapeHtml(ch.title)}</span>
      </button>
    `).join('');

    const mobileChapterOptionsHTML = chapters.map((ch, idx) => `
      <option value="${idx}" ${idx === safeIdx ? 'selected' : ''}>${idx + 1}. ${this.escapeHtml(ch.title)}</option>
    `).join('');

    const blocksHTML = (currentChapter.blocks || []).map(b => {
      const txt = this.escapeHtml(b.text);
      if (b.type === 'h2') return `<h2 class="sem-reader-h2">${txt}</h2>`;
      if (b.type === 'h3') return `<h3 class="sem-reader-h3">${txt}</h3>`;
      if (b.type === 'li') return `<p class="sem-reader-li"><i class="fa-solid fa-angle-right"></i> <span>${txt}</span></p>`;
      return `<p class="sem-reader-p">${txt}</p>`;
    }).join('');

    const bibleBtn = courseMeta?.course?.bible_ref
      ? `<button type="button" class="sem-reader-tool-btn" id="sem-reader-open-bible-btn" data-book="${courseMeta.course.bible_ref.book}" data-ch="${courseMeta.course.bible_ref.chapter || 1}">
           <i class="fa-solid fa-book-bible"></i> Đọc Kinh Thánh
         </button>`
      : '';

    const aiPrompt = `Tôi đang học giáo trình "${payload.title_vi}" — phần "${currentChapter.title}". Hãy giúp tôi tóm tắt các ý thần học cốt lõi, câu Kinh Thánh nền tảng theo Quy Tắc Tam Kỳ và bài học áp dụng thực tiễn.`;

    return `
      <div class="sem-reader-page animate-fade-in">
        <!-- Thanh điều hướng trên cùng -->
        <div class="sem-reader-topbar">
          <button type="button" class="sem-reader-back-btn" id="sem-reader-back-btn">
            <i class="fa-solid fa-arrow-left"></i> Quay lại chương trình đào tạo
          </button>
          <div class="sem-reader-tools">
            <button type="button" class="sem-reader-tool-btn" id="sem-reader-font-dec" title="Thu nhỏ cỡ chữ">A-</button>
            <span class="sem-reader-font-val">${this.readerFontSize}px</span>
            <button type="button" class="sem-reader-tool-btn" id="sem-reader-font-inc" title="Phóng to cỡ chữ">A+</button>
            ${bibleBtn}
            <button type="button" class="sem-reader-tool-btn sem-reader-ai-btn" data-ai-prompt="${this.escapeHtml(aiPrompt)}">
              <i class="fa-solid fa-wand-magic-sparkles"></i> Hỏi AI chương này
            </button>
            <button type="button" class="sem-reader-tool-btn sem-reader-done-btn ${isDone ? 'is-done' : ''}" id="sem-reader-toggle-done" data-course-id="${this.escapeHtml(courseId)}">
              <i class="fa-solid ${isDone ? 'fa-circle-check' : 'fa-regular fa-circle'}"></i>
              <span>${isDone ? 'Đã hoàn thành môn' : 'Đánh dấu hoàn thành'}</span>
            </button>
          </div>
        </div>

        <!-- Thông tin đầu sách giáo trình -->
        <header class="sem-reader-header">
          <div class="sem-reader-badges">
            <span class="sem-reader-pill-local"><i class="fa-solid fa-book-open-reader"></i> Giáo Trình Nội Bộ Kinh Thánh Logos</span>
            ${courseMeta?.program ? `<span class="sem-reader-pill-prog">${this.escapeHtml(courseMeta.program.short_label)}</span>` : ''}
            <span class="sem-reader-pill-stat">${chapters.length} phần/chương &bull; ${(payload.word_count || 0).toLocaleString('vi-VN')} từ</span>
          </div>
          <h1>${this.escapeHtml(payload.title_vi)}</h1>
          ${payload.title_en ? `<div class="sem-reader-en">${this.escapeHtml(payload.title_en)}</div>` : ''}
          ${payload.author ? `<div class="sem-reader-author"><i class="fa-solid fa-feather-pointed"></i> Biên soạn / Tác giả: <strong>${this.escapeHtml(payload.author)}</strong></div>` : ''}
        </header>

        <!-- Bộ chọn chương nhanh cho Mobile -->
        ${chapters.length > 1 ? `
          <div class="sem-reader-mobile-toc">
            <label for="sem-mobile-chapter-select"><i class="fa-solid fa-list-ol"></i> Chọn phần / chương (${safeIdx + 1}/${chapters.length}):</label>
            <select id="sem-mobile-chapter-select" class="sem-mobile-chapter-select">
              ${mobileChapterOptionsHTML}
            </select>
          </div>
        ` : ''}

        <!-- Bố cục 2 cột: Mục Lục + Nội Dung Đọc -->
        <div class="sem-reader-grid ${chapters.length <= 1 ? 'single-col' : ''}">
          ${chapters.length > 1 ? `
            <aside class="sem-reader-sidebar" aria-label="Mục lục giáo trình">
              <div class="sem-toc-header">
                <i class="fa-solid fa-list-ul"></i> Mục Lục Giáo Trình (${chapters.length})
              </div>
              <div class="sem-toc-list">
                ${tocItemsHTML}
              </div>
            </aside>
          ` : ''}

          <article class="sem-reader-article" id="sem-reader-article" style="font-size: ${this.readerFontSize}px;">
            <div class="sem-chapter-banner">
              <span class="sem-chapter-step-tag">Phần ${safeIdx + 1} / ${chapters.length}</span>
              <h2>${this.escapeHtml(currentChapter.title)}</h2>
            </div>

            <div class="sem-reader-body">
              ${blocksHTML || '<p class="sem-reader-p">Nội dung đang được cập nhật.</p>'}
            </div>

            <!-- Điều hướng Chương Trước / Sau -->
            ${chapters.length > 1 ? `
              <nav class="sem-chapter-nav" aria-label="Chuyển chương giáo trình">
                <button type="button" class="sem-ch-nav-btn" data-sem-ch-idx="${safeIdx - 1}" ${safeIdx <= 0 ? 'disabled' : ''}>
                  <i class="fa-solid fa-chevron-left"></i> Phần trước
                </button>
                <span class="sem-ch-nav-pos">Trang ${safeIdx + 1} / ${chapters.length}</span>
                <button type="button" class="sem-ch-nav-btn primary" data-sem-ch-idx="${safeIdx + 1}" ${safeIdx >= chapters.length - 1 ? 'disabled' : ''}>
                  Phần tiếp theo <i class="fa-solid fa-chevron-right"></i>
                </button>
              </nav>
            ` : ''}
          </article>
        </div>
      </div>
    `;
  }

  renderOverviewHTML() {
    const inst = this.data.institution;
    const programs = this.data.programs || [];

    const objectivesHTML = (inst.objectives || []).map((obj, i) => `
      <li class="sem-objective-item">
        <span class="sem-obj-num">${i + 1}</span>
        <span>${this.escapeHtml(obj)}</span>
      </li>
    `).join('');

    const pillarsHTML = (inst.pillars || []).map(p => `
      <div class="sem-pillar-card">
        <div class="sem-pillar-icon"><i class="fa-solid ${p.icon || 'fa-star'}"></i></div>
        <div class="sem-pillar-text">
          <span class="sem-pillar-step">Trụ cột ${p.num}</span>
          <strong>${this.escapeHtml(p.title)}</strong>
        </div>
      </div>
    `).join('');

    const principlesHTML = (inst.vision?.principles || []).map(pr => `
      <div class="sem-principle-card">
        <div class="sem-principle-num">${pr.num}</div>
        <div class="sem-principle-body">
          <h4>${this.escapeHtml(pr.title)}</h4>
          <p>${this.escapeHtml(pr.desc)}</p>
        </div>
      </div>
    `).join('');

    const programCardsHTML = programs.map(prog => {
      const stats = this.getProgramStats(prog);
      const pct = Math.min(100, Math.round((stats.completedCredits / (prog.required_credits || 1)) * 100));
      return `
        <div class="sem-program-summary-card" style="--prog-color: ${prog.badge_color};" data-open-program="${prog.id}">
          <div class="sem-prog-card-top">
            <span class="sem-prog-level-badge">${this.escapeHtml(prog.level)}</span>
            <span class="sem-prog-req-pill">${this.escapeHtml(prog.requirement_summary)}</span>
          </div>
          <h3 class="sem-prog-card-title">
            <i class="fa-solid ${prog.icon}"></i> ${this.escapeHtml(prog.title_vi)}
          </h3>
          <div class="sem-prog-card-en">${this.escapeHtml(prog.title_en)}</div>
          <p class="sem-prog-card-desc">${this.escapeHtml(prog.description)}</p>
          <div class="sem-prog-card-meta">
            <span><i class="fa-solid fa-list-check"></i> ${stats.totalListed} môn trong giáo trình</span>
            ${stats.localCourseCount > 0 ? `<span><i class="fa-solid fa-book-open-reader"></i> ${stats.localCourseCount} giáo trình đọc tại chỗ</span>` : ''}
          </div>
          <div class="sem-mini-progress">
            <div class="sem-mini-progress-bar"><span style="width: ${pct}%;"></span></div>
            <span class="sem-mini-progress-label">Tiến độ tự học: ${stats.completedCredits}/${prog.required_credits} TC (${pct}%)</span>
          </div>
          <button type="button" class="sem-open-prog-btn" data-open-program="${prog.id}">
            Xem chi tiết giáo trình <i class="fa-solid fa-arrow-right"></i>
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="sem-overview-layout animate-fade-in">
        <!-- 5 Chương Trình Đào Tạo -->
        <section class="sem-section-card">
          <div class="sem-section-header">
            <h3><i class="fa-solid fa-graduation-cap"></i> Hệ Thống 5 Chương Trình Đào Tạo Thần Học</h3>
            <span class="sem-section-sub">Cử Nhân • Cao Học • Tiến Sĩ</span>
          </div>
          <div class="sem-programs-grid">
            ${programCardsHTML}
          </div>
        </section>

        <!-- Khải Tượng & 3 Nguyên Tắc Nòng Cốt -->
        <section class="sem-section-card sem-vision-card">
          <div class="sem-section-header">
            <h3><i class="fa-solid fa-compass"></i> Khải Tượng — Hội Thánh Vững Mạnh &amp; Tăng Trưởng</h3>
          </div>
          <div class="sem-vision-banner">
            <strong>${this.escapeHtml(inst.vision?.headline)}</strong>
          </div>
          <p class="sem-lead-paragraph">${this.escapeHtml(inst.vision?.research_note)}</p>
          <div class="sem-principles-grid">
            ${principlesHTML}
          </div>
        </section>

        <!-- Mục Tiêu Đào Tạo & 3 Trụ Cột Sứ Mạng -->
        <section class="sem-section-card">
          <div class="sem-section-header">
            <h3><i class="fa-solid fa-bullseye"></i> Mục Tiêu Đào Tạo Của ${this.escapeHtml(inst.partner_vi)}</h3>
            <span class="sem-section-sub">${this.escapeHtml(inst.partner_en)}</span>
          </div>
          <p class="sem-lead-paragraph">${this.escapeHtml(inst.objectives_intro)}</p>
          <ul class="sem-objectives-list">
            ${objectivesHTML}
          </ul>
          <div class="sem-pillars-block">
            <p class="sem-pillars-intro"><i class="fa-solid fa-shield-halved"></i> ${this.escapeHtml(inst.pillars_intro)}</p>
            <div class="sem-pillars-grid">
              ${pillarsHTML}
            </div>
          </div>
        </section>
      </div>
    `;
  }

  renderProgramDetailHTML(program) {
    const stats = this.getProgramStats(program);
    const pct = Math.min(100, Math.round((stats.completedCredits / (program.required_credits || 1)) * 100));

    let shownTotal = 0;
    const groupsHTML = (program.groups || []).map(group => {
      const filtered = (group.courses || []).filter(c => this.matchesCourse(c, this.searchQuery, this.onlyWithResources));
      if (filtered.length === 0) return '';
      shownTotal += filtered.length;

      const typeBadge = group.type === 'required'
        ? '<span class="sem-group-type-badge type-req">Bắt buộc</span>'
        : group.type === 'elective'
          ? '<span class="sem-group-type-badge type-elec">Tự chọn</span>'
          : group.type === 'internship'
            ? '<span class="sem-group-type-badge type-intern">Thực tập</span>'
            : '<span class="sem-group-type-badge type-major">Chuyên ngành</span>';

      return `
        <div class="sem-course-group">
          <div class="sem-group-header">
            <div class="sem-group-title-wrap">
              <h4>${this.escapeHtml(group.title)}</h4>
              ${typeBadge}
            </div>
            <span class="sem-group-count">${filtered.length} môn</span>
          </div>
          <div class="sem-courses-list">
            ${filtered.map(c => this.renderCourseRowHTML(c)).join('')}
          </div>
        </div>
      `;
    }).join('');

    const emptyNotice = shownTotal === 0
      ? `<div class="sem-empty-filter">
           <i class="fa-solid fa-magnifying-glass"></i>
           Không tìm thấy môn học nào khớp với bộ lọc hiện tại trong <strong>${this.escapeHtml(program.title_vi)}</strong>.
         </div>`
      : '';

    return `
      <div class="sem-program-detail animate-fade-in" style="--prog-color: ${program.badge_color};">
        <div class="sem-program-hero">
          <div class="sem-program-hero-left">
            <div class="sem-prog-badges-row">
              <span class="sem-prog-level-badge">${this.escapeHtml(program.level)}</span>
              <span class="sem-prog-req-pill">${this.escapeHtml(program.requirement_summary)}</span>
              ${stats.localCourseCount > 0 ? `<span class="sem-prog-res-pill"><i class="fa-solid fa-book-open-reader"></i> ${stats.localCourseCount} giáo trình đọc trực tiếp</span>` : ''}
            </div>
            <h3><i class="fa-solid ${program.icon}"></i> ${this.escapeHtml(program.title_vi)}</h3>
            <div class="sem-program-en-sub">${this.escapeHtml(program.title_en)}</div>
            <p class="sem-program-desc">${this.escapeHtml(program.description)}</p>
          </div>
          <div class="sem-program-hero-right">
            <div class="sem-progress-box">
              <div class="sem-progress-box-head">
                <span>Tiến độ tự học của bạn</span>
                <strong>${pct}%</strong>
              </div>
              <div class="sem-mini-progress-bar lg"><span style="width: ${pct}%;"></span></div>
              <div class="sem-progress-box-sub">
                Đã hoàn thành <strong>${stats.completedCount}</strong>/${program.required_courses_count} môn
                &bull; <strong>${stats.completedCredits}</strong>/${program.required_credits} tín chỉ
              </div>
            </div>
          </div>
        </div>

        ${groupsHTML || emptyNotice}
      </div>
    `;
  }

  renderGlobalSearchResultsHTML() {
    const matches = this.searchAcrossAllPrograms(this.searchQuery, this.onlyWithResources);
    if (matches.length === 0) {
      return `
        <div class="sem-empty-filter animate-fade-in">
          <i class="fa-solid fa-circle-info"></i>
          Không tìm thấy môn học nào khớp từ khóa <strong>"${this.escapeHtml(this.searchQuery)}"</strong> trong cả 5 chương trình.
        </div>
      `;
    }

    return `
      <div class="sem-global-search-results animate-fade-in">
        <div class="sem-search-summary-bar">
          <span><i class="fa-solid fa-magnifying-glass"></i> Tìm thấy <strong>${matches.length}</strong> môn học trên toàn bộ 5 chương trình đào tạo</span>
          <button type="button" class="sem-clear-search-btn" id="sem-clear-search-btn"><i class="fa-solid fa-xmark"></i> Xóa lọc</button>
        </div>
        <div class="sem-courses-list">
          ${matches.map(m => this.renderCourseRowHTML(m.course, {
            label: m.program.short_label,
            color: m.program.badge_color
          })).join('')}
        </div>
      </div>
    `;
  }

  renderFullViewHTML() {
    if (!this.data) {
      return `
        <div class="sem-loading-box">
          <i class="fa-solid fa-spinner fa-spin"></i> Đang tải chương trình đào tạo Viện Thánh Kinh Thần Học...
        </div>
      `;
    }

    // Nếu học viên đang mở đọc giáo trình nội bộ -> hiển thị Trình Đọc Giáo Trình
    if (this.activeReaderCourse) {
      return this.renderCourseReaderHTML();
    }

    const inst = this.data.institution;
    const programs = this.data.programs || [];
    const globalStats = this.getGlobalStats();

    const tabsHTML = [
      { id: 'overview', label: 'Tổng Quan & Khải Tượng', icon: 'fa-building-columns' },
      ...programs.map(p => ({ id: p.id, label: p.short_label, icon: p.icon }))
    ].map(t => `
      <button type="button" class="sem-tab-btn ${this.activeTab === t.id ? 'active' : ''}" data-sem-tab="${t.id}">
        <i class="fa-solid ${t.icon}"></i> <span>${this.escapeHtml(t.label)}</span>
      </button>
    `).join('');

    const isSearchingOverview = this.activeTab === 'overview' && (this.searchQuery.trim() || this.onlyWithResources);
    let bodyHTML = '';
    if (isSearchingOverview) {
      bodyHTML = this.renderGlobalSearchResultsHTML();
    } else if (this.activeTab === 'overview') {
      bodyHTML = this.renderOverviewHTML();
    } else {
      const activeProg = programs.find(p => p.id === this.activeTab) || programs[0];
      bodyHTML = activeProg ? this.renderProgramDetailHTML(activeProg) : this.renderOverviewHTML();
    }

    return `
      <div class="sem-page-wrapper">
        <!-- Hero Banner (100% nội bộ, không chuyển tiếp trang ngoài) -->
        <header class="sem-hero-banner">
          <div class="sem-hero-top">
            <span class="sem-hero-kicker"><i class="fa-solid fa-building-columns"></i> ĐÀO TẠO THẦN HỌC CHÍNH QUY &amp; TỰ HỌC NỘI BỘ</span>
            <span class="sem-hero-local-pill"><i class="fa-solid fa-shield-check"></i> Toàn bộ giáo trình đọc trực tiếp tại trang</span>
          </div>
          <h1 class="sem-hero-title">${this.escapeHtml(inst.name_vi)}</h1>
          <div class="sem-hero-subtitle">${this.escapeHtml(inst.partner_vi)} &bull; <em>${this.escapeHtml(inst.partner_en)}</em></div>
          <p class="sem-hero-tagline">${this.escapeHtml(inst.tagline)}</p>

          <div class="sem-hero-stats-grid">
            <div class="sem-stat-pill">
              <i class="fa-solid fa-layer-group"></i>
              <div><strong>${globalStats.programCount} Chương Trình</strong><span>Cử Nhân • Cao Học • Tiến Sĩ</span></div>
            </div>
            <div class="sem-stat-pill">
              <i class="fa-solid fa-book-open"></i>
              <div><strong>${globalStats.totalCourses} Học Phần</strong><span>Kinh Thánh • Thần Học • Mục Vụ</span></div>
            </div>
            <div class="sem-stat-pill">
              <i class="fa-solid fa-book-open-reader"></i>
              <div><strong>${globalStats.uniqueTextbooks} Bộ Giáo Trình</strong><span>Đọc trực tiếp (${globalStats.localCourseCount} môn liên kết)</span></div>
            </div>
            <div class="sem-stat-pill">
              <i class="fa-solid fa-circle-check"></i>
              <div><strong>${globalStats.completedCount} Đã Hoàn Thành</strong><span>Tự đánh dấu tiến độ học</span></div>
            </div>
          </div>

          <div class="sem-hero-quick-links">
            <button type="button" class="sem-quick-nav-btn" data-sem-jump="quiz">
              <i class="fa-solid fa-graduation-cap"></i> Ôn Thi Trắc Nghiệm VTKTH
            </button>
            <button type="button" class="sem-quick-nav-btn" data-sem-jump="survey">
              <i class="fa-solid fa-book-bookmark"></i> Thánh Kinh Lược Khảo (114 Chương)
            </button>
            <button type="button" class="sem-quick-nav-btn" data-sem-jump="bible">
              <i class="fa-solid fa-book-bible"></i> Đọc &amp; Đối Chiếu Kinh Thánh
            </button>
          </div>
        </header>

        <!-- Thanh Tab 6 Mục + Tìm Kiếm Môn Học -->
        <div class="sem-controls-bar">
          <div class="sem-tabs-row" role="tablist">
            ${tabsHTML}
          </div>
          <div class="sem-filter-row">
            <div class="sem-search-box">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input
                type="text"
                id="sem-course-search-input"
                value="${this.escapeHtml(this.searchQuery)}"
                placeholder="Tìm môn học tiếng Việt hoặc tiếng Anh (vd: Giải Kinh, Homiletics, Hy-lạp, Biện Giáo...)"
                autocomplete="off"
              >
              ${this.searchQuery ? '<button type="button" class="sem-search-x" id="sem-search-x" title="Xóa từ khóa">&times;</button>' : ''}
            </div>
            <label class="sem-resource-filter-toggle">
              <input type="checkbox" id="sem-only-resources-chk" ${this.onlyWithResources ? 'checked' : ''}>
              <span><i class="fa-solid fa-book-open-reader"></i> Chỉ hiện môn có giáo trình đọc ngay (${globalStats.localCourseCount})</span>
            </label>
          </div>
        </div>

        <!-- Nội Dung Chính -->
        <div class="sem-tab-content" id="sem-tab-content">
          ${bodyHTML}
        </div>
      </div>
    `;
  }
}

export const seminaryEngine = new SeminaryEngine();
