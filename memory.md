# 🧠 Memory Persistence — Logos MultiVerse (v2.5.0 Enterprise)

## 📌 Tổng Quan Dự Án & Định Danh
- **Dự án**: Logos MultiVerse (Nền tảng tra cứu, đối chiếu đa bản dịch và trợ lý Thánh Kinh AI).
- **Trạng thái kiểm thử**: 161/161 Pytest suites PASS (100% Green).
- **Workspace chính**: `E:\kinhthanh`
- **Mirror workspace**: `C:\Users\Admin\.gemini\antigravity-ide\scratch\logos-bible-multiverse`

---

## 🛠️ Kiến Trúc Hệ Thống & Module Hoàn Thiện
1. **Bible Engine (`js/bible-engine.js`, `js/state.js`)**:
   - Quản lý trạng thái đa bản dịch: Hỗ trợ BTT, BDM, BPT, BD2011, BHD, CGKPV (chính thống nguyên văn), KJV, ESV, NIV, Interlinear và 7 thứ tiếng dân tộc thiểu số (Ê-đê, Gia-rai, Ba-na, Bru, H'mông Trắng, H'mông Đen, M'nông).
   - **Tùy Chọn Bản Kinh Thánh Đọc Chính (Primary Reading Version)**: Tích hợp nút chọn bản đọc trực tiếp trên thanh điều hướng đầu trang (ngay cạnh logo, đúng vị trí yêu cầu). Người đọc có thể chuyển đổi bản đọc chính sang bất kỳ bản nào (BTT 1925, CGKPV Công Giáo, BDM 2002, BPT, KJV, ESV...). Màn hình đọc chính lập tức hiển thị toàn văn phân đoạn theo bản dịch đã chọn.
   - **Cửa Sổ Đọc Độc Lập Khi Đối Chiếu (Independent Popout Reader Window)**: Khi đang xem bảng đối chiếu (drawer bên phải), nhấp vào câu/thẻ bản dịch bất kỳ (CGKPV, BDY, KJV...) sẽ mở ra một cửa sổ đọc riêng biệt (`#popout-reader-modal`) hiển thị toàn bộ chương theo bản dịch đó, tự động cuộn đến và làm nổi bật câu đang khảo cứu, có đầy đủ nút chuyển đoạn trước/sau, sao chép văn bản, mở ra cửa sổ trình duyệt rời (`window.open`), và nút tắt/đóng (`[✕]`, phím `Esc`) mà hoàn toàn không ảnh hưởng đến màn hình đọc chính.
   - **Kinh Thánh Nguyên Ngữ Interlinear Scripture4All (Hê-bơ-rơ WLC & Hy Lạp ScrTR)**:
           - Thiết kế giao diện thẻ chữ tương tác (Interlinear Word Tiles: `.interlinear-word-tile`), hỗ trợ hướng đọc RTL tiếng Hê-bơ-rơ và LTR tiếng Hy Lạp.
     - Tích hợp nút One-Click mở file PDF bản gốc chính thức từ `scripture4all.org` cho mọi phân đoạn.
     - Script quản lý & nạp dữ liệu: `scripts/fetch_scripture4all_interlinear.py` xuất ra thư mục chuyên biệt `data/interlinear/{book_id}/{chapter}.json` và cập nhật vào hệ thống.
   - **Bản Dịch Công Giáo (CGKPV)**: Đã thay thế hoàn toàn thuật toán thay thế chuỗi giả lập bằng 100% nguyên văn Kinh Thánh Nhóm Các Giờ Kinh Phụng Vụ cào trực tiếp từ cổng `https://augustino.net/kinh-thanh`.
     - Bao phủ toàn diện 66 sách (30.824 câu văn bản chính quy).
     - Lưu trữ chuyên biệt tại `data/cgkpv/{book_id}.json` và tích hợp sâu vào `data/bibles/{book_id}.json` cùng `data/default-bible-passages.json`.
     - Tích hợp phương thức `fetchCGKPVChapter(bookId, chapterNum)` trong `BibleEngine` bảo đảm tải mượt mà cả online lẫn offline.
2. **Hermeneutics Engine (`js/hermeneutics-engine.js`)**:
   - Tích hợp từ điển biểu tượng thần học (Metaphors & Typology).
   - TSK cross-reference engine và dynamic typology scanner.
3. **Trợ Lý Thánh Kinh AI (`js/ai-assistant.js`)**:
   - Hỗ trợ Zero-Setup (nội suy kiến thức) và ChatGPT API integration (GPT-4o).
   - Tự động gợi ý câu hỏi theo phân đoạn Kinh Thánh hiện tại.
4. **Bảo Mật Zero-Tamper & Quản Trị Hệ Thống (`js/community-guardian.js`, `js/blog-community.js`)**:
   - Toàn bộ văn bản Kinh Thánh 66 sách và bài viết khảo luận gốc ở chế độ Read-Only đối với người dùng thông thường.
   - **Quyền Quản Trị Viên (Admin Mode - `logos777`)**:
     - **Viết & Sửa Bài (Article Studio)**: Soạn thảo, chỉnh sửa, xóa bài khảo luận thần học trực tiếp trên giao diện.
     - **Duyệt Bài Cộng Đồng (Moderation Queue)**: Kiểm tra hàng đợi các bài viết của học viên, phê duyệt xuất bản (Approve) hoặc từ chối (Reject).
     - **Thêm Hình Ảnh & Tài Liệu**: Hỗ trợ đính kèm ảnh minh họa/sơ đồ và tài liệu nghiên cứu (PDF, bản đồ, sách chú giải) với nút xem/tải về.
     - **Thống Kê Độc Giả (Reader Analytics Intelligence)**: Theo dõi số lượt truy cập, người dùng duy nhất, thời lượng đọc, top các phân đoạn & bản dịch được đọc nhiều nhất, và các biểu tượng/từ khóa được tra cứu nhiều nhất.
5. **Storage & Analytics Engine (`js/storage.js`)**:
   - Tích lũy số liệu thời gian thực cho từng hành vi đọc, tra cứu bản dịch, xem bài viết và tìm kiếm.

---

## 🔄 Lịch Sử Đồng Bộ & Bài Học Kinh Nghiệm (Lessons Learned)
- **Đồng bộ Antigravity**: Dự án được liên kết trực tiếp giữa `E:\kinhthanh` và thư mục scratch của Antigravity IDE (`C:\Users\Admin\.gemini\antigravity-ide\scratch\logos-bible-multiverse`).
- **Scripts tiện ích**:
   - `python scripts/fetch_cgkpv_augustino.py`: Thu thập và tích hợp văn bản Kinh Thánh Công Giáo CGKPV từ augustino.net.
   - `python scripts/sync_to_antigravity.py`: Đồng bộ toàn bộ cập nhật từ `E:\kinhthanh` sang Antigravity Scratch.
   - `python scripts/sync_to_ekinhthanh.py`: Đồng bộ ngược lại từ Antigravity Scratch về `E:\kinhthanh`.
   - `python scripts/enrich_jeremiah_ethnic.py`: Làm giàu dữ liệu các bản dịch dân tộc thiểu số cho Giê-rê-mi.
   - `python scripts/enrich_httlvn_authentic.py`: Cào dữ liệu chính thống từ cổng HTTLVN.
- **Tiêu chuẩn kiểm thử**: Bắt buộc kiểm thử toàn diện với lệnh `python -c "import os, pytest, sys; os.chdir(r'E:\kinhthanh'); sys.exit(pytest.main(['tests', '-v']))"` (hiện đạt 69/69 tests pass 100%).
- **Sự cố đối chiếu đã giải quyết (17/10/2026)**: Đã khắc phục lỗi lệch pha giữa Focus Reader (Rô-ma 9:10) và Drawer Inspector (Khải huyền 22:10), bổ sung `setCurrentVerse` trên `AppState`, gắn chặt Drawer theo `currentPassageData`, và mở rộng fallback 25 câu trong `generateSmartPassage`.

---

## 🛡️ NGUYÊN TẮC BẢO TOÀN LÕI ĐỐI CHIẾU KINH THÁNH (CORE PARALLEL INVARIANTS)
> **Mục tiêu**: Đảm bảo mọi thay đổi giao diện, tính năng khách, bài viết blog, cộng đồng hay admin banner KHÔNG BAO GIỜ làm hỏng hay mất đồng bộ tính năng đối chiếu đa bản dịch cốt lõi.

### 1. Đơn Nguồn Chân Lý Cho Phân Đoạn Đang Đọc (Single Source of Truth)
- `this.currentPassageData` trên `LogosApp` là nguồn chân lý duy nhất phản ánh phân đoạn thực tế đang mở trên Focus Reader.
- Bảng Khảo Cứu (`renderDrawerContent`) **BẮT BUỘC** luôn neo chặt vào:
  ```javascript
  const currentBookId = this.currentPassageData.book_id || state.currentBook;
  const currentChapterNum = this.currentPassageData.chapter_num || state.currentChapter;
  ```
- Tuyệt đối không đọc biến rời rạc nếu `this.currentPassageData` đã có dữ liệu. Khi phát hiện sai lệch, phải lập tức đồng bộ ngược lại `state.currentBook` và `state.currentChapter`.

### 2. Tự Động Đồng Bộ Khép Kín (Closed-Loop Synchronization)
- Bất kỳ thao tác nào làm thay đổi phân đoạn (`PASSAGE_CHANGED`, tìm kiếm, chuyển đoạn từ kệ sách, chọn chương từ modal, chuyển câu từ AI gợi ý):
  - Ngay sau khi `renderChapter()` hoàn tất, **BẮT BUỘC** gọi `if (state.isDrawerOpen) this.renderDrawerContent();`.
  - `navigateToPassage(bookId, chapterNum, verseNum)` phải luôn gọi `state.selectVerse(verseNum, true)` và cập nhật Drawer.
  - Lớp `AppState` phải duy trì cả hai phương thức `selectVerse(verseNum, openDrawer)` và alias `setCurrentVerse(verseNum)` để bảo đảm không bị ngắt luồng bởi lỗi `TypeError`.

### 3. Phòng Ngự Tuyệt Đối Dữ Liệu Đối Chiếu (Zero Blank Screen Mandate)
- Trong `bibleEngine.getParallelVerses`:
  - Luôn kiểm tra cache linh hoạt (cả case-insensitive).
  - Luôn có cơ chế Fallback câu: Nếu câu người dùng chọn (`targetVNum`) vượt quá số câu có trong phân đoạn hoặc chưa nạp kịp, tự động fallback về câu 1 hoặc câu đầu tiên của chương thay vì trả về mảng rỗng `[]`.
  - `generateSmartPassage`: Luôn sinh tối thiểu 25 câu để bảo đảm tra cứu câu 1–25 không bao giờ báo "0 Bản Dịch".

### 4. Cô Lập Phân Tầng Tính Năng (Feature Sandboxing & Decoupling)
- **Tính năng đọc & đối chiếu (Bible View)** là hạt nhân bất biến.
- Toàn bộ tính năng bổ trợ của khách/người dùng:
  - *Blog Chuyên Sâu (`#blog-view`)*
  - *Nhánh Cộng Đồng (`#community-view`)*
  - *Trung Tâm Media (`#media-view`)*
  - *Admin Banner & Quyền Quản Trị*
  - *Trợ Lý Thánh Kinh AI*
  - *Chuyển đổi giao diện Sáng / Tối (Theme)*
  - **Quy tắc cách ly**: Tất cả các tính năng trên CHỈ được hiển thị trong View Panel hoặc Modal riêng biệt; **TUYỆT ĐỐI KHÔNG** được phép can thiệp, xóa bộ đệm `passagesCache`, hay làm thay đổi ngữ cảnh phân đoạn đang mở của Focus Reader nếu người dùng không chủ động chọn đọc phân đoạn đó.

### 5. Tường Lửa Kiểm Thử Tự Động (CI/CD Regression Firewall)
- Bộ test suite `tests/test_parallel_sync.py`, `tests/test_kimchi_ai_harness.py` cùng 76 test cases tự động kiểm tra nghiêm ngặt:
- Đã hoàn tất, kiểm thử PASS 100%.
### 1-4. Kiến Trúc Lõi Kimchi Multi-Model & Telemetry Engine
- Tích hợp 5 AI Providers (OpenAI, Gemini, Anthropic, DeepSeek, Groq), Bộ Tứ Chuyên Gia Thần Học, và Telemetry Engine theo dõi độ trễ/tokens.

### 5-11. Tối Ưu Hóa Nền Tảng Kimchi AI, Header, Interlinear & Cổng Tĩnh Nguyện (17-25/10/2026)
- Chuẩn hóa xác thực Admin logos777, tối ưu đọc di động toàn màn hình, deep links Scripture4All/BibleHub, đặt Cổng Tĩnh Nguyện làm trang chủ mặc định.

### 12-15. Audio Studio MP3, Menu Slide-Out, Zero-Berea & Typography HTTLVN (25/10/2026)
- Audio MP3 66 sách, Slide-out Drawer Menu, loại bỏ danh xưng Berea (Zero-Berea Mandate), chuẩn hóa Typography HTTLVN.

### 16-22. Tối Ưu UX Header Di Động, Audio 48px, Tìm Kiếm & Thanh Tiêu Đề (25/10/2026)
- Tinh chỉnh giao diện di động: Thánh Giá vàng 44px, Audio 48px gọn gàng kèm phím tắt [✕], nút tìm kiếm chuẩn, ẩn banner rườm rà.

- **Milestones 23–62 (2026-10-26 ~ 2026-10-30)**: Hoàn thiện Full Admin CMS v3.0, sửa 10.021 lỗi Unicode NFC auto-healing, loại bỏ 123.887 nhãn thừa, chuẩn hóa Drawer 45vw, Interlinear 3 tầng RTL/LTR, CSDL Strong, Deep Link SPA Hash Routing (#portal, #bible, #tsk, #blog, #community, #media, #quiz, #donate), Audio Verse Glowing, Arial Typography chuẩn mực, Compact Pickers (Sách, Đoạn, Bản dịch), Vertical Column-Flow 66 sách, Ngân hàng tinh gọn và VTKTH Theological Examination Suite (>630 câu hỏi, 10 bộ đề VTKTH, 200 câu thần học). Đạt 198/198 Pytest PASS 100%.
- **Milestones 63–67 (2026-11-03 ~ 2026-11-04)**: Tích hợp toàn diện 114 chương Thánh Kinh Lược Khảo (Halley\'s Bible Handbook, >474k từ), tối giản hóa mục lục cổ điển chuẩn VietChristian (#survey-view), chuẩn hóa tọa độ Kinh Thánh TTS (Mác 3:13 -> Mác đoạn 3 câu 13, triệt tiêu đọc nhầm giờ/phút/dấu trừ), tích hợp trực tiếp giọng ALDEN Studio OmniVoice (Chương 1, 2) và Web Speech API Nam Minh/Hoài My. Đạt 210/210 tests Pytest PASS 100%.
- **Milestones 68–70.5 (2026-11-04) - Nâng Cấp Toàn Diện Modal & Audio Lược Khảo (v4.6.0 ~ v4.6.5)**:
  - Lọc lá văn bản, khắc phục treo chương dài; hiệu ứng viền vàng `.tklk-paragraph-reading`, nhãn `🔊 ĐANG ĐỌC`, tự cuộn giữa màn hình, nhấp đoạn bất kỳ để nghe ngay.
  - Modal Nhảy Chương 1-114 tương tác trực tiếp trong modal; thanh audio modal hoàn chỉnh (Phát/Dừng tròn 32px, ALDEN/Nam/Nữ, tốc độ 0.8x-1.5x, tiến trình %).
  - Đồng bộ tức thì âm thanh theo chữ khi chuyển chương; hủy sạch luồng audio cũ, auto-play chương mới mượt mà; sửa sự kiện change bộ chọn giọng.

- **Milestones 71–77 (2026-11-04 ~ 2026-11-08, v4.6.6 ~ v4.7.2)**:
  - Chuẩn hóa phát âm thời gian T.C./S.C., thế kỷ, số hàng nghìn, tọa độ Kinh Thánh trên 3 tầng (Web Speech, OmniVoice, Batch); xuất bản Audio phòng thu ALDEN Chương 39.
  - Làm sạch 11.852 ký tự ETH `Ð` (U+00D0) -> `Đ` (U+0110) trên 156 file JSON, nâng độ truyền cảm giọng nữ Hoài My (`pitch 0.96, rate 0.94`).
  - Triển khai Technical SEO toàn diện (Canonical, OG/Twitter, JSON-LD WebSite/Organization/WebApplication/FAQPage, `robots.txt`, `sitemap.xml`, `favicon.svg`, `site.webmanifest`, `google3a7b6960f91207aa.html`, Semantic SEO Footer 4 cột); chuẩn hóa SERP Title `Kinh Thánh Logos — Kinh Thánh Đối Chiếu` (Top 1 Google).
  - Tối ưu Google PageSpeed & Lighthouse Mobile (SEO 100, A11y 100, Agentic 2/2, Zero Render-Blocking): preload async toàn bộ 4 file CSS + Critical Inline CSS, trì hoãn AdSense (`requestIdleCallback`), bổ sung `href` cho 100% thẻ `<a>`, 51+ `aria-label`, nâng tương phản WCAG và Cache-Control `immutable` trên `vercel.json`. (224/224 Pytest PASS).

- **Milestone 78 (2026-11-28) - Khắc Phục Lỗi Gộp Câu BDY (Mác 3:6) & Chuẩn Hóa Nhãn Cựu Ước TKLK (v4.7.4)**:
  - **Yêu Cầu Của Anh Jimmy**: "sao cựu ước lại là 38" và ảnh chụp phản ánh lỗi "Mác - Đoạn 3 - BDY: câu 6 hiển thị dài bất thường gồm nội dung câu 6 đến 35". Yêu cầu "XEM VÀ SỬA LẠI LỖI NÀY. CẬP NHẬT TRÊN WEB XUẤT BẢN LẠI".
  - **Nguyên Nhân Gốc Rễ Lỗi Gộp Câu BDY**: Phân tích trực tiếp mã nguồn HTML trả về từ HTTLVN (`doc-kinh-thanh/mac/3?v=BDY`) phát hiện thẻ `<span class="verse mac_3_6">` bị thiếu thẻ đóng `</span>` do bị chèn block `<div class="titl"><h3>Chữa bệnh tại bờ biển</h3></div>`. Bộ phân tích DOMParser mặc định của trình duyệt đã tự động lồng toàn bộ các thẻ câu tiếp theo (từ câu 7 đến câu 35) vào bên trong câu 6, dẫn đến nội dung câu 6 bị phình to bất thường.
  - **Bộ Quét Tuyến Tính Độc Lập HTTLVN (Linear Position Scanner)**: Xây dựng phương thức `parseHTTLVNChapterHtml` trong `BibleEngine` sử dụng con trỏ vị trí regex, quét độc lập từng mốc câu và ngắt chuẩn xác tại ranh giới kết thúc (`</span>`, câu kế tiếp, hoặc tiêu đề phân đoạn). Triệt tiêu 100% hiện tượng rò rỉ văn bản câu khác vào câu trước đó.
  - **Cơ Chế Tự Chữa Lành Bộ Nhớ Đệm (Auto-Heal Corrupted Cache)**: Bổ sung phương thức `autoHealCorruptedCache()` trong `LogosStorage` tự động dọn sạch cache IndexedDB và localStorage cũ khi nạp phiên bản v4.7.4, bảo đảm người dùng xem ngay văn bản sạch chuẩn mà không cần thao tác xóa cache thủ công.
  - **Làm Rõ Nhãn Tab & Ánh Xạ Sách Cựu Ước TKLK**: Cập nhật nhãn tab thành `Cựu Ước: 38 chương (39 sách)` và ghi chú rõ ràng lý do 38 chương (do Ê-xơ-ra, Nê-hê-mi & Ê-xơ-tê gộp chung tại Chương 18; kèm chuyên đề Các Tiên Tri tại Chương 24); đồng thời bổ sung logic ánh xạ `book_id` linh hoạt cho EZR, NEH, EST và NAH trong Tab Bối Cảnh.
  - **Kiểm Thử Toàn Diện**: Bổ sung `test_httlvn_bdy_verse_segmentation_fix`, đạt **225/225 tests Pytest PASS 100%**.

- **Milestone 79 (2026-12-05) - Tích Hợp Bản Dịch CSB (biblia.com/bible/csb), Sửa Toàn Diện Lỗi Hiển Thị Điện Thoại & Chữa Lành >2.600 Lỗi Chính Tả/Mã Hóa (v4.7.5)**:
  - **Yêu Cầu Của Anh Jimmy**: "https://biblia.com/bible/csb hãy thêm bản này vào giúp tôi. đồng thời hãy kiểm tra lại hiển thị kinh thánh trên điệnn thoại. nếu có chỗ nào bị lỗi chính tả hãy sửa lại. nếu hiển thị bị mất thì sửa lại".
  - **Tích Hợp Toàn Văn Christian Standard Bible (CSB — 66 Sách, 1.189 Chương)**:
    - Xây dựng `scripts/fetch_csb_biblia.py` đồng bộ đủ 66/66 sách vào `data/csb/{bookId}.json`, tích hợp sâu vào `data/bibles/{bookId}.json` và `data/default-bible-passages.json`.
    - Gắn kết đầy đủ vào `js/state.js` (`ALL_TRANSLATIONS` + tự động kích hoạt `csb_auto_added_v1`), `js/bible-engine.js` (`fetchCSBChapter`, `ensurePassageTranslations`, `generateVerseTranslation`), `index.html`, `css/components.css`, `js/ai-assistant.js`, `js/crossref-engine.js`.
  - **Khắc Phục Triệt Để 5 Lỗi Cắt/Mất Hiển Thị Trên Điện Thoại (Mobile 360px-414px)**:
    - Thanh Header (`#main-header`): Giới hạn `#book-nav-trigger` (`max-width: 118px` + ellipsis) để nút `Đối Chiếu` không bao giờ bị đẩy mất khỏi rìa phải màn hình khi mở sách tên dài.
    - Thanh Tiêu Đề Chương (`.chapter-header`): Rút gọn nút chuyển đoạn thành mũi tên tròn gọn `30x28px` trên mobile và thiết lập flex-ellipsis cho `.chapter-title-book-btn`, bảo đảm **Tên sách + Số đoạn + Bản dịch (`BTT`/`CSB`)** hiển thị đầy đủ 100%, không bị cắt cụt 2 đầu.
    - Khung Đối Chiếu Split 50/50 (`.drawer-header`): Khóa `min-width: 0; overflow: hidden` cho `.drawer-header-info` và `flex-shrink: 0` cho `.drawer-header-actions` để nút `Chọn Bản Dịch` và nút đóng `✕` luôn hiển thị trọn vẹn trong màn hình 375px.
    - Lưới Thao Tác Nhanh Cổng Tĩnh Nguyện (`.portal-mobile-dashboard`): Chuyển sang `repeat(2, minmax(0, 1fr))` kết hợp `min-width: 0; overflow: hidden` khắc phục hoàn toàn lỗi tràn 37px cắt mất cột phải; tối ưu `.portal-main-tabs` thành lưới 2 cột đều gọn.
    - Sửa lỗi typo HTML class `chapter-footer- indicator` thành `chapter-footer-indicator` trong `js/bible-engine.js`.
  - **Quét & Chữa Sạch >2.600 Lỗi Chính Tả, Mã Hóa VNI/CP1258 & Rác Dữ Liệu**:
    - Xây dựng `scripts/fix_scripture_spelling_and_cleanup.py`: Chữa sạch >2.200 lỗi chữ hoa VNI (`Eùp-ra-im` -> `Ép-ra-im`, `Oâi` -> `Ôi`, `Oâng` -> `Ông`, `Eân-ca-na` -> `Ên-ca-na`, `Aït-nôn` -> `Ạt-nôn`, `Uùt-xơ` -> `Út-xơ`, `Aét` -> `Ắt`, `Aên` -> `Ăn`...), 82 lỗi đầu từ `ỗ` -> `Í` (`ỗch-ma-ên` -> `Ích-ma-ên`, `ỗch-ca-ri-ốt` -> `Ích-ca-ri-ốt`), 4 câu hỏng mã CP1258 (`MAT 6:10`, `GEN 40:12`, `GEN 40:18`, `ISA 55:8`), câu `DEU 33:26` (`è Giê-su-run` -> `Ồ Giê-su-run`), 110 chỗ dính dấu câu không khoảng trắng, `thẵm` -> `thẫm`, `hết hảy` -> `hết thảy`, và dọn sạch 32 câu CGKPV bị dính rác Next.js RSC payload (`28:["$...`, `29:["$...`).
    - Bổ sung tường lửa runtime trong `cleanScriptureText` (`js/bible-engine.js`) và cơ chế tự làm mới cache `csb_clean_v475` (`js/storage.js`).
  - **Kiểm Thử Toàn Diện**: Bổ sung `tests/test_csb_and_mobile_cleanup.py`, đạt **229/229 tests Pytest PASS 100%**.

- **Milestone 80 (2026-12-05) - Tích Hợp Logos Native Bilingual RefTagger Engine (v4.7.6)**:
  - **Yêu Cầu Của Anh Jimmy**: Đánh giá & tích hợp chức năng của `https://www.logos.com/reftagger` nếu có ích.
  - **Giải Pháp Vượt Trội (Native Bilingual Engine thay vì nhúng script ngoài tiếng Anh)**:
    - Xây dựng `js/reftagger-engine.js` (`LogosRefTagger` + `extractScriptureReferences`) tự động nhận diện địa chỉ Kinh Thánh 66 sách song ngữ Tiếng Việt & Tiếng Anh (`Sáng-thế Ký 3:15`, `1 Cô-rinh-tô 13:4-7`, `Mác đoạn 3 câu 13`, `John 3:16`, `Rom. 8:28`...) qua `MutationObserver` trên Thánh Kinh Lược Khảo (114 chương), Blog, Cộng Đồng, Tĩnh Nguyện, AI Copilot và Drawer Ẩn Dụ/Bối Cảnh (loại trừ hoàn toàn `#focus-reader` và header/controls).
    - Sử dụng 100% kho CSDL 66 sách nội bộ (0ms độ trễ script ngoài, bảo toàn Lighthouse Performance), hỗ trợ Hover trên Desktop & Tap trên Mobile (capture-phase event tránh kích hoạt nhầm audio đoạn văn TKLK).
    - Tooltip Hoàng Gia thích ứng 6 theme màu, có thanh chuyển nhanh 5 bản dịch (`BTT`, `KTHD`, `CGKPV`, `CSB`, `KJV`), nút sao chép nhanh và nút `Đọc & Đối Chiếu` mở thẳng phân đoạn ngay trên `kinhthanhlogos.vercel.app`.
  - **Kiểm Thử**: Bổ sung `tests/test_reftagger_engine.py`, đạt **231/231 tests Pytest PASS 100%**.

- **Milestone 81 (2026-12-05) - Khắc Phục Lỗi Chọn Giọng TKLK & Nâng Cấp Động Cơ Sách Nói Thổi Hồn Neural HD + Studio EQ (v4.8.0)**:
  - **Yêu Cầu Của Anh Jimmy**: "chọn giọng chưa hoạt động. hãy kiểm tra lại và cố gắng thổi hồn vào khi đọc".
  - **Sửa Triệt Để Bug Chọn Giọng (`js/app.js`)**:
    - Khắc phục lỗi `startSurveyAudioNarration` đọc nhầm giá trị mặc định `'alden'` từ `#tklk-modal-voice-mode` đang ẩn khiến thay đổi trên `#survey-audio-voice-mode` bị bỏ qua; bổ sung `syncSurveyVoiceUI()` đồng bộ 2 chiều cả trang & modal + cập nhật badge `#survey-audio-voice-badge` và thông báo Toast ngay lập tức khi đổi giọng.
    - Bổ sung `ImportMap` cache-busting `?v=4.8.0` và gỡ `max-age=31536000, immutable` trong `vercel.json` (bảo đảm mọi trình duyệt tải bản mới tức thì).
  - **Động Cơ Sách Nói Thổi Hồn (`api/tts.py` + `js/soulful-tts-engine.js`)**:
    - Triển khai Vercel Serverless Neural TTS `/api/tts` (`vi-VN-NamMinhNeural` & `vi-VN-HoaiMyNeural`) với 4 phong cách rõ rệt trên mọi trình duyệt (Chrome, Safari, iOS, Android): `alden` (Nam Trầm Sâu Tự Sự), `namminh` (Nam Trầm Đĩnh Đạc), `hoaimy` (Nữ Truyền Cảm Hoài My), `hoaimy_soft` (Nữ Tĩnh Nguyện Sâu Lắng).
    - Tự động phân tích ngữ cảnh cảm xúc (tiêu đề trang nghiêm, trích dẫn Lời Chúa tha thiết, câu hỏi suy ngẫm, câu cảm thán), chia cụm câu theo **nhịp thở tự nhiên (organic breathing pauses)**, pre-fetch 2 cụm kế tiếp không độ trễ (gapless), kết hợp chuỗi **Web Audio Studio Mastering** (Warm Radio EQ + Presence + De-ess + Soft Compressor) và fallback Web Speech API thông minh khi offline.
  - **Kiểm Thử**: Bổ sung `tests/test_soulful_tts_voice_selector.py`, đạt **234/234 tests Pytest PASS 100%**.

- **Milestone 82 (2026-12-05) - Monetag Live + Quy Tắc Nghiên Cứu Kinh Thánh Tam Kỳ & Truy Xuất Hình Ảnh Toàn Bộ 66 Sách (v4.9.0)**:
  - **Chế Độ Tôn Nghiêm Kinh Thánh — Gỡ Bỏ Quảng Cáo Popup/Vignette (v4.9.1)**: Theo quyết định của anh Jimmy giữ trọn sự tôn nghiêm của Kinh Thánh (không cho phép bấm đâu cũng bật quảng cáo), gỡ bỏ hoàn toàn Monetag Vignette `#12430222` & In-Page Push `#12430220`, chuyển `sw.js` sang self-unregistering worker để dọn sạch cache cũ, chỉ giữ duy nhất khung tĩnh Google AdSense cuối trang + Dâng hiến tự nguyện; bổ sung test khóa vĩnh viễn không tái nhúng script popup/vignette (`tests/test_donate_and_adsense.py`).
  - **Quy Tắc Nghiên Cứu Kinh Thánh Tam Kỳ (v4.9.0)**:
    - Hiển thị khung **Quy Tắc Nghiên Cứu Kinh Thánh Tam Kỳ** xuyên suốt Tab Ẩn Dụ, Tab Bối Cảnh và System Prompt của Trợ Lý Thánh Kinh AI (`js/ai-assistant.js`): Mọi phân đoạn & biểu tượng đang học phải nhất quán cả 3 thời kỳ — **① Thời Kỳ Cựu Ước** (Hình bóng & lời hứa) → **② Thời Kỳ Giáng Trần** (Nhập thể & ứng nghiệm) → **③ Thời Kỳ Tái Lâm** (Vinh hiển & hoàn tất).
    - Nâng cấp `renderMetaphorCard()` hiển thị đủ 3 khối thời kỳ (`epoch_1_ot`, `epoch_2_incarnation`, `epoch_3_parousia`) kèm nút **"Truy Xuất Toàn Bộ Kinh Thánh"**, sửa lỗi chính tả `rằn chiên` → `ràn chiên`.
    - Xây dựng chỉ mục đầy đủ **66 sách / 31.102 câu** (`data/bible-full-index.json`, tải on-demand qua `bibleEngine.loadFullBibleIndex()`) + động cơ `searchImageryAcrossThreeEras()` có bảo vệ ranh giới từ tiếng Việt (`men` không khớp nhầm `a-men`/`mến`), tự động phân loại & đối chiếu trực quan 3 thời kỳ, bấm vào bất kỳ câu nào nhảy thẳng đến phân đoạn gốc.
  - **Kiểm Thử**: Bổ sung `tests/test_three_era_imagery.py`, đạt **238/238 tests Pytest PASS 100%**.

- **Milestone 83 (2026-12-06) - Gỡ Tạm Mục VTKTH, Menu Mobile Gọn, Tối Ưu Boot & Khôi Phục 4 Tab Mobile (v5.2.0–v5.2.3)**:
  - **v5.2.0**: Revert sạch mục Viện Thánh Kinh Thần Học (`d821da8`/`05b64b7`); thiết kế lại Menu Trượt Mobile siêu gọn 1 dòng header + thanh tìm nhanh (`#mobile-drawer-filter-input`) + lưới 0 ô lẻ (3×3 Chính, 2×3 Dưỡng Linh, 2×2 Cộng Đồng, 2×2 Cài Đặt).
  - **v5.2.1**: Cắt ~81% JSON chặn khởi động (~4,6 MB → ~858 KB cho `#portal`): lazy-load `bible-search-index.json` (1,33 MB), không tải `JHN.json` (1,93 MB) khi ở tab Tĩnh Nguyện, thêm `bookJsonCache`, bỏ `await tskPromise` chặn render, hoãn module phụ sang `requestIdleCallback` (`tests/test_startup_performance.py`).
  - **v5.2.2**: Chuẩn hóa đọc sách đánh số tiếng Việt (`js/app.js` & `api/tts.py`): `(I Các vua 1:1-4)` → `(Các vua nhất đoạn 1 câu 1 đến 4)`, `II Các Vua 2: 2` → `Các Vua nhì đoạn 2 câu 2`.
  - **v5.2.3–v5.2.5**: Ẩn thanh 4 tab cố định trên mobile (`css/layout.css` — 0px chiếm chỗ), thay bằng nút Pop-up gọn trên tiêu đề Drawer (`#mobile-drawer-tab-popup`); sửa triệt để 9 lỗi tràn chữ/tràn ngang mục Dâng Hiến (`#donate-view`: `minmax(0, ...)`, wrap `.bank-row`/`.bank-transfer-memo`/`.adsense-slot-header`/`.feedback-items-grid`, mobile stack). **243/243 tests Pytest PASS 100%**.
- **Milestone 84 (v5.3.0–v5.4.0 — Ethnic Orthography, Noto Sans & Content-First Reader UI)**:
  - **v5.3.0**: Cô lập VNI trong `cleanScriptureText(text, versionCode)` bảo toàn `Aê Diê`; giải mã `&emsp;/&ensp;/&nbsp;/&lang;/&rang;` + Eth `Ð→Đ` (11 bản HTTLVN live + 97 chuỗi `JER.json`); bổ sung `Noto Sans` (`--font-ethnic`, `.ethnic-script-text`, `mark`/`mkmk`); auto-heal `ethnic_clean_v530`.
  - **v5.4.0–v5.4.1**: Ưu tiên tối đa nội dung đọc: highlight câu bằng **chuyển màu chữ** (`--highlight-verse-text` cho 7 giao diện, bỏ khung hộp phát sáng); rút gọn khoảng trống thừa giữa các câu (`gap: 0.28rem`), cột số (`1.65rem`), header đối chiếu 1 dòng + 4 tab 1 hàng ngang + thẻ bản dịch gọn (`gap: 0.38rem`). Nâng cấp `reftagger-engine.js` hỗ trợ đầy đủ mã viết tắt (`1Co`, `2Co`, `Ga`, `Hê`, `1Th`, `1Pe`, `1Jn`…), trích dẫn đoạn & dải đoạn (`1Co 6`, `1Co 11–14`, `Công Vụ 13–14`), sách 1 đoạn (`Giu-đe 3`) và quét tức thì trong `#drawer-body` để nhấp đọc ngay. **251/251 tests Pytest PASS 100%**.
- **Milestone 85 (v5.4.2 — Multi-Platform Lightweight Bible Verse Share Studio)**:
  - Xây dựng module độc lập `js/verse-share.js` (`verseShareEngine`) chia sẻ bất kỳ câu hoặc dải câu Kinh Thánh liên tiếp (tối đa 10 câu cùng chương) kèm Deep Link chuẩn (`https://kinhthanhlogos.vercel.app/#bible/{BOOK}/{CH}/{V}?v={VER}`) và tùy chọn đổi bản dịch / bật-tắt link web.
  - Hỗ trợ 1 chạm: **Web Share API gốc trên điện thoại**, **Facebook**, **Zalo** (auto-copy + mở Zalo), **Messenger** (auto-copy + mở Messenger), **Telegram**, **Threads**, **X (Twitter)**, **WhatsApp**, **Email**, **Sao chép Trích dẫn** & **Sao chép Link câu**.
  - Tích hợp điểm kích hoạt gọn nhẹ (0px ảnh hưởng chiều cao dòng đọc v5.4.0): nút hover/selected trên từng `.verse-item`, nút trên thanh tiêu đề Drawer (`#drawer-share-verse-btn`), từng thẻ bản dịch trong Drawer (`.card-share-btn`), chế độ đối chiếu trực tiếp (`.compare-share-btn`), Popout Reader (`#popout-share-btn`), Tooltip RefTagger (`#reftag-tip-share`), và Câu Gốc Hôm Nay (`#portal-devotion-share-btn`). **255/255 tests Pytest PASS 100%**.
  - **v5.4.3 (Thanh Nổi Bôi Đen Chia Sẻ & Copy)**: Khi người đọc bôi đen bất kỳ đoạn/câu Kinh Thánh nào (trên màn đọc chính, đối chiếu song song, bảng Drawer, Popout hoặc Câu Gốc), thanh nổi `#verse-selection-toolbar` (`Chia sẻ` + `Copy`) tự động hiện gọn ngay phía trên vùng bôi đen; mọi thao tác Copy & Chia sẻ (kể cả Web Share API gốc) đều đính kèm đường link web `https://kinhthanhlogos.vercel.app/#bible/...` ngay bên dưới câu Kinh Thánh; bảo vệ thao tác kéo bôi đen không bị click sự kiện câu làm gián đoạn. **256/256 tests Pytest PASS 100%**.
  - **v5.4.4 (Triệt Tiêu Chớp Trắng FOUC Khi Mới Vào Web)**: Chuyển 3 tệp CSS cốt lõi (`design-tokens.css`, `layout.css`, `components.css`) từ `rel="preload"` bất đồng bộ sang `<link rel="stylesheet">` chuẩn (giữ `animations.css` & font async); bổ sung `.hidden` + nền tối mặc định trong Critical Inline CSS và script `#logos-theme-preboot` đọc `logos_pref_theme` ngay trong `<head>` cho đủ 7 theme trước pixel đầu tiên (`tests/test_zero_white_flash.py`). **258/258 tests Pytest PASS 100%**.
  - **v5.4.5 (Tìm Địa Chỉ Có Cả Câu — Hiển Thị Đúng Câu Ngay Lập Tức)**: Nâng cấp `parseReference` & `getVersesByRef` trong `js/bible-engine.js` hỗ trợ đầy đủ tên có gạch nối (`Rô-ma 8:28`, `Sáng-thế Ký 1:1`), viết tắt gọn (`1Co 13:4-7`, `Ga 2:20`, `Hê 11:1`, `Gi 3:16`, `Thi 23:1`), sách 1 đoạn (`Giu-đe 3`) và nhiều kiểu dấu phân cách (`:`, `,`, `.`, `đoạn ... câu ...`). Hiển thị thẻ `.omni-direct-verse-card` chứa nguyên văn câu Kinh Thánh đó ngay trên đầu ô tìm kiếm (kèm nút **Đọc cả đoạn**, **Copy**, **Chia sẻ**); trả về tức thì (<15ms) trong hộp tìm kiếm HTTLVN; đồng bộ `navigateToPassage` chờ `renderChapter` & reflow Drawer hoàn tất rồi cuộn đúng câu đó vào giữa màn hình (`tests/test_direct_verse_search.py`). **260/260 tests Pytest PASS 100%**.
  - **v5.4.6 (Tìm Kiếm Viết Tắt 66 Sách Toàn Hệ Thống)**: Chuẩn hóa `getBookAbbreviationMap()`, `resolveBookByQuery()` và `matchBooksByQuery()` trong `js/bible-engine.js` hỗ trợ đầy đủ 66 sách theo chuẩn Tin Lành (HTTLVN), Công Giáo (CGKPV), Quốc tế và số La Mã (`I Co 13:4`, `II Ti 3:16`, `stk`, `tv`, `cn`, `mt`, `mc`, `lc`, `cv`, `rm`, `1cr`, `pl`, `cl`, `dt`, `gc`, `1pr`, `gd`, `kh`...) hoạt động thống nhất trên cả Thanh Tìm Kiếm (gõ riêng tên tắt hoặc kèm đoạn:câu) lẫn Bộ Chọn Sách (`#book-picker-search-input`). **261/261 tests Pytest PASS 100%**.
  - **v5.4.7 (Tìm Kiếm Toàn Văn 31.102 Câu & Danh Từ Ngắn Chuẩn Ranh Giới Từ)**: Nâng cấp `loadSearchData()` từ 4.533 câu lên toàn bộ **31.102 câu (100% 66 sách)** từ `data/bible-full-index.json` kèm tiền xử lý `_lower`/`_norm` tốc độ cao và tự động làm mới dropdown ngay khi chỉ mục tải xong. Bổ sung tách ranh giới từ tiếng Việt (`containsWholePhrase`), sắp xếp theo điểm chính xác trước khi cắt `limit`, và nhóm từ đồng nghĩa vật dụng Kinh Thánh giữa BTT 1925 & CGKPV/hiện đại (`chum` ↔ `ché` Giăng 2:6–7 / `vò` 1 Vua 17:12–16 / `bình nước`, `ly` ↔ `chén` / `cốc` / `bát`), triệt tiêu nhiễu `"vò"` ↔ `"vợ"/"với"` và `"chum"` ↔ `"chùm"/"chụm"` (`tests/test_fulltext_noun_search.py`). **263/263 tests Pytest PASS 100%**.
  - **v5.4.8 (Sửa Triệt Để Lỗi Font Tiếng Việt Arial Black / Playfair Display)**: Loại bỏ `'Playfair Display'` (serif) khỏi `--font-brand`/`--font-heading` trong `css/design-tokens.css` (thay bằng fallback sans-serif đủ dấu tiếng Việt `'Be Vietnam Pro', 'Noto Sans', 'Segoe UI', Helvetica, sans-serif`) và chuẩn hóa 100 vị trí `font-weight: 800/900` → `700` (Arial Bold hỗ trợ 100% dấu tiếng Việt, triệt tiêu hoàn toàn lỗi Windows `Arial Black` vỡ dấu trên `Ố, Á, Ô, Ệ, Ầ, Ọ` ở `.quiz-hero-title` và toàn web); bổ sung test khóa hồi quy trong `tests/test_typography_arial.py`. **264/264 tests Pytest PASS 100%**.
  - **v5.4.13 (Chuẩn Hóa Tương Phản WCAG AA Toàn Bộ 7 Theme & Mọi Màn Hình)**: Cân chỉnh `--on-accent`, `--text-muted`, `--accent-gold*` và luật tương phản trong `css/design-tokens.css`, `css/layout.css`, `css/components.css`, `js/state.js`, `js/media-engine.js`, `js/blog-community.js` (`0` lỗi `< 4.5:1` trên Chrome headless across 7 themes × tất cả màn hình; **272/272 tests Pytest PASS 100%**).
- **Thói Quen Triển Khai Bắt Buộc (2026-12-18)**: Sau khi hoàn tất chỉnh sửa, chạy test pass và đồng bộ mirror, **tự động commit và `git push origin main` ngay lên GitHub/Vercel mà không cần hỏi lại** (áp dụng cho mọi repo đã cấu hình remote `origin`).
