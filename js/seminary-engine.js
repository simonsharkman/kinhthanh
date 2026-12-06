/* ==========================================================================
   LOGOS MULTIVERSE - SEMINARY ENGINE (VIỆN THÁNH KINH THẦN HỌC)
   Quản lý & hiển thị chương trình đào tạo Cử Nhân, Cao Học & Tiến Sĩ Thần Học
   Nguồn chương trình: Viện Thần Học Khải Tượng (Vision International University)
   ========================================================================== */

const PROGRESS_STORAGE_KEY = 'logos_seminary_progress_v1';

class SeminaryEngine {
  constructor() {
    this.data = null;
    this.activeTab = 'overview'; // 'overview' | 'bth' | 'mdiv' | 'mam' | 'dmin' | 'dce'
    this.searchQuery = '';
    this.onlyWithResources = false;
    this.completedCourseIds = this.loadProgress();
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
      return { totalListed: 0, resourceCount: 0, completedCount: 0, completedCredits: 0 };
    }
    let totalListed = 0;
    let resourceCount = 0;
    let completedCount = 0;
    let completedCredits = 0;

    program.groups.forEach(g => {
      (g.courses || []).forEach(c => {
        totalListed++;
        if (c.resource_url) resourceCount++;
        if (this.completedCourseIds.has(c.id)) {
          completedCount++;
          completedCredits += (c.credits || 3);
        }
      });
    });

    return { totalListed, resourceCount, completedCount, completedCredits };
  }

  getGlobalStats() {
    if (!this.data || !Array.isArray(this.data.programs)) {
      return { programCount: 0, totalCourses: 0, resourceCount: 0, completedCount: 0 };
    }
    let totalCourses = 0;
    let resourceCount = 0;
    let completedCount = 0;
    this.data.programs.forEach(p => {
      const s = this.getProgramStats(p);
      totalCourses += s.totalListed;
      resourceCount += s.resourceCount;
      completedCount += s.completedCount;
    });
    return {
      programCount: this.data.programs.length,
      totalCourses,
      resourceCount,
      completedCount
    };
  }

  matchesCourse(course, query, onlyWithResources = false) {
    if (onlyWithResources && !course.resource_url) return false;
    const q = (query || '').trim();
    if (!q) return true;
    const qNorm = this.normalizeText(q);
    const haystack = this.normalizeText(`${course.code || ''} ${course.title_vi || ''} ${course.title_en || ''}`);
    return haystack.includes(qNorm);
  }

  searchAcrossAllPrograms(query, onlyWithResources = false) {
    if (!this.data || !Array.isArray(this.data.programs)) return [];
    const results = [];
    this.data.programs.forEach(program => {
      (program.groups || []).forEach(group => {
        (group.courses || []).forEach(course => {
          if (this.matchesCourse(course, query, onlyWithResources)) {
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

    const resourceBtn = course.resource_url
      ? `<a href="${this.escapeHtml(course.resource_url)}" target="_blank" rel="noopener noreferrer" class="sem-action-btn sem-btn-resource" title="Mở giáo trình tham khảo gốc">
           <i class="fa-solid fa-file-lines"></i> <span>Giáo trình</span>
         </a>`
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

    return `
      <div class="sem-course-row ${isDone ? 'is-completed' : ''} ${course.is_dissertation ? 'is-dissertation' : ''}" data-course-id="${course.id}">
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
          ${course.title_en ? `<div class="sem-course-title-en">${this.escapeHtml(course.title_en)}</div>` : ''}
        </div>
        <div class="sem-course-actions">
          ${resourceBtn}
          ${bibleBtn}
          ${surveyBtn}
          ${aiBtn}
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
            ${stats.resourceCount > 0 ? `<span><i class="fa-solid fa-file-lines"></i> ${stats.resourceCount} giáo trình online</span>` : ''}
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
              ${stats.resourceCount > 0 ? `<span class="sem-prog-res-pill"><i class="fa-solid fa-file-lines"></i> ${stats.resourceCount} giáo trình gốc</span>` : ''}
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
            <a href="${this.escapeHtml(program.source_url)}" target="_blank" rel="noopener noreferrer" class="sem-source-link-btn">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Xem trang giáo trình gốc
            </a>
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
        <!-- Hero Banner -->
        <header class="sem-hero-banner">
          <div class="sem-hero-top">
            <span class="sem-hero-kicker"><i class="fa-solid fa-building-columns"></i> ĐÀO TẠO THẦN HỌC CHÍNH QUY &amp; TỰ HỌC</span>
            <a href="${this.escapeHtml(inst.source_url)}" target="_blank" rel="noopener noreferrer" class="sem-hero-source-pill">
              <i class="fa-solid fa-link"></i> Nguồn: Cơ Đốc Nhân / Viện Thần Học
            </a>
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
              <i class="fa-solid fa-file-lines"></i>
              <div><strong>${globalStats.resourceCount} Giáo Trình Gốc</strong><span>Tra cứu tài liệu trực tuyến</span></div>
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
              <span><i class="fa-solid fa-file-lines"></i> Chỉ hiện môn có giáo trình online (${globalStats.resourceCount})</span>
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
