import json
import subprocess
from pathlib import Path

ROOT = Path(r"E:\kinhthanh")


def test_seminary_programs_json_complete_local_only_and_clean():
    db_path = ROOT / "data" / "seminary-programs.json"
    raw = db_path.read_text(encoding="utf-8")
    data = json.loads(raw)

    # Zero external redirect links allowed!
    for forbidden in ("sites.google.com", "tailieu.vn", "resource_url", "source_url"):
        assert forbidden not in raw, f"External redirect token found in seminary-programs.json: {forbidden}"

    inst = data["institution"]
    assert inst["name_vi"] == "Viện Thánh Kinh Thần Học"
    assert inst["partner_vi"] == "Viện Thần Học Khải Tượng"
    assert inst["partner_en"] == "Vision International University"
    assert len(inst["objectives"]) == 9
    assert len(inst["pillars"]) == 3
    assert len(inst["vision"]["principles"]) == 3

    programs = {p["id"]: p for p in data["programs"]}
    assert set(programs.keys()) == {"bth", "mdiv", "mam", "dmin", "dce"}

    assert programs["bth"]["required_courses_count"] == 46
    assert programs["bth"]["required_credits"] == 121
    assert len(programs["bth"]["groups"]) == 5

    assert programs["mdiv"]["required_courses_count"] == 30
    assert programs["mdiv"]["required_credits"] == 90

    assert programs["mam"]["required_courses_count"] == 27
    assert programs["mam"]["required_credits"] == 81

    assert programs["dmin"]["required_courses_count"] == 21
    assert programs["dmin"]["required_credits"] == 70
    assert len(programs["dmin"]["groups"][0]["courses"]) == 21

    assert programs["dce"]["required_courses_count"] == 21
    assert programs["dce"]["required_credits"] == 70
    assert len(programs["dce"]["groups"][0]["courses"]) == 21

    # Verify all local textbook files exist & contain rich chapters
    unique_files = set()
    linked_courses = 0
    for p in data["programs"]:
        for g in p["groups"]:
            for c in g["courses"]:
                if c.get("course_file"):
                    linked_courses += 1
                    unique_files.add(c["course_file"])
                    fpath = ROOT / c["course_file"]
                    assert fpath.exists(), f"Missing local course file: {fpath}"

    assert len(unique_files) == 21
    assert linked_courses >= 55

    # Verify sample textbook JSON structure
    sample = json.loads((ROOT / "data/seminary/courses/bth-401.json").read_text(encoding="utf-8"))
    assert sample["chapter_count"] >= 10
    assert sample["word_count"] > 20000
    assert len(sample["chapters"]) == sample["chapter_count"]

    # Verify source typos were cleaned up
    for typo in ("Chúa Ba Ngô\"", "Chúa Ba Ngô (", "Reserch Methodlogy", "Chirstian Family", "Soterilology", "Nguyễn Tắc Giảng Dạy"):
        assert typo not in raw


def test_seminary_engine_has_zero_external_redirect_links():
    eng_js = (ROOT / "js" / "seminary-engine.js").read_text(encoding="utf-8")
    for forbidden in ("sites.google.com", "tailieu.vn", 'target="_blank"', "source_url", "resource_url"):
        assert forbidden not in eng_js, f"External redirect found in seminary-engine.js: {forbidden}"


def test_seminary_view_wired_in_html_app_and_css():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    app_js = (ROOT / "js" / "app.js").read_text(encoding="utf-8")
    css = (ROOT / "css" / "components.css").read_text(encoding="utf-8")

    assert 'data-view="seminary"' in html
    assert 'id="seminary-view"' in html
    assert 'id="seminary-container"' in html
    assert 'data-nav="seminary"' in html
    assert '"./js/seminary-engine.js"' in html

    assert "from './seminary-engine.js'" in app_js
    assert "renderSeminaryView(" in app_js
    assert "openSeminaryCourseReader(" in app_js
    assert "bindSeminaryEvents(" in app_js
    assert "'seminary'" in app_js

    assert ".seminary-container" in css
    assert ".sem-hero-banner" in css
    assert ".sem-course-row" in css
    assert ".sem-reader-article" in css


def test_seminary_engine_runtime_rendering_and_local_reader():
    script = r"""
import fs from 'fs';
import { pathToFileURL } from 'url';

const mod = await import(pathToFileURL('E:/kinhthanh/js/seminary-engine.js').href);
const engine = mod.seminaryEngine;
engine.data = JSON.parse(fs.readFileSync('E:/kinhthanh/data/seminary-programs.json', 'utf-8'));

const stats = engine.getGlobalStats();
const overviewHtml = engine.renderFullViewHTML();

engine.activeTab = 'bth';
const bthHtml = engine.renderFullViewHTML();

engine.activeTab = 'dmin';
const dminHtml = engine.renderFullViewHTML();

const searchGreek = engine.searchAcrossAllPrograms('Hy-lạp', false);
const searchHomiletics = engine.searchAcrossAllPrograms('Homiletics', false);
const onlyLocal = engine.searchAcrossAllPrograms('', true);

// Test Built-in Course Reader rendering with real bth-401 textbook
const payload = JSON.parse(fs.readFileSync('E:/kinhthanh/data/seminary/courses/bth-401.json', 'utf-8'));
const meta = engine.findCourseMetaById('bth-401');
engine.activeReaderCourse = { courseMeta: meta, payload, chapterIndex: 1 };
const readerHtml = engine.renderFullViewHTML();

// Toggle course completion and verify credit calculation
engine.toggleCourseCompleted('dmin-21'); // 10 credits dissertation
const dminProg = engine.data.programs.find(p => p.id === 'dmin');
const dminStats = engine.getProgramStats(dminProg);

console.log(JSON.stringify({
  stats,
  hasAllProgramsInOverview:
    overviewHtml.includes('Chương Trình Cử Nhân Thần Học') &&
    overviewHtml.includes('Chương Trình Cao Học Thần Học') &&
    overviewHtml.includes('Chương Trình Cao Học Mục Vụ') &&
    overviewHtml.includes('Chương Trình Tiến Sĩ Mục Vụ') &&
    overviewHtml.includes('Chương Trình Tiến Sĩ Cơ-Đốc Giáo Dục'),
  bthHasLocalReadBtn: bthHtml.includes('Đọc Giáo Trình') && !bthHtml.includes('target="_blank"'),
  dminHasDissertation: dminHtml.includes('Luận Án Tiến Sĩ') && dminHtml.includes('10 TC'),
  readerHasTocAndContent:
    readerHtml.includes('Mục Lục Giáo Trình') &&
    readerHtml.includes('sem-reader-article') &&
    readerHtml.includes('Phần 2 /') &&
    !readerHtml.includes('sites.google.com'),
  searchGreekCount: searchGreek.length,
  searchHomileticsCount: searchHomiletics.length,
  onlyLocalCount: onlyLocal.length,
  dminCompletedCredits: dminStats.completedCredits
}));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    out = json.loads(proc.stdout.strip())
    assert out["stats"]["programCount"] == 5
    assert out["stats"]["totalCourses"] >= 140
    assert out["stats"]["uniqueTextbooks"] == 21
    assert out["stats"]["localCourseCount"] >= 55
    assert out["hasAllProgramsInOverview"] is True
    assert out["bthHasLocalReadBtn"] is True
    assert out["dminHasDissertation"] is True
    assert out["readerHasTocAndContent"] is True
    assert out["searchGreekCount"] >= 2
    assert out["searchHomileticsCount"] >= 2
    assert out["onlyLocalCount"] >= 55
    assert out["dminCompletedCredits"] == 10
