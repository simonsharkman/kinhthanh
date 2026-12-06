import json
import subprocess
from pathlib import Path

ROOT = Path(r"E:\kinhthanh")


def test_seminary_programs_json_complete_and_clean():
    db_path = ROOT / "data" / "seminary-programs.json"
    data = json.loads(db_path.read_text(encoding="utf-8"))

    inst = data["institution"]
    assert inst["name_vi"] == "Viện Thánh Kinh Thần Học"
    assert inst["partner_vi"] == "Viện Thần Học Khải Tượng"
    assert inst["partner_en"] == "Vision International University"
    assert len(inst["objectives"]) == 9
    assert len(inst["pillars"]) == 3
    assert len(inst["vision"]["principles"]) == 3

    programs = {p["id"]: p for p in data["programs"]}
    assert set(programs.keys()) == {"bth", "mdiv", "mam", "dmin", "dce"}

    # Check exact official credit & course targets from source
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

    # Verify all 24 linked source course materials are preserved
    resource_urls = []
    for p in data["programs"]:
        for g in p["groups"]:
            for c in g["courses"]:
                if c.get("resource_url"):
                    resource_urls.append(c["resource_url"])
    assert len(resource_urls) >= 24

    # Verify source typos were cleaned up
    raw = db_path.read_text(encoding="utf-8")
    for typo in ("Chúa Ba Ngô\"", "Chúa Ba Ngô (", "Reserch Methodlogy", "Chirstian Family", "Soterilology", "Nguyễn Tắc Giảng Dạy"):
        assert typo not in raw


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
    assert "bindSeminaryEvents(" in app_js
    assert "'seminary'" in app_js

    assert ".seminary-container" in css
    assert ".sem-hero-banner" in css
    assert ".sem-course-row" in css


def test_seminary_engine_runtime_rendering_and_search():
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
const onlyRes = engine.searchAcrossAllPrograms('', true);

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
  bthHasFiveMajors:
    bthHtml.includes('I. Chuyên Ngành Phát Triển Hội Thánh') &&
    bthHtml.includes('V. Chuyên Ngành Kiến Thức Kinh Thánh'),
  dminHasDissertation: dminHtml.includes('Luận Án Tiến Sĩ') && dminHtml.includes('10 TC'),
  searchGreekCount: searchGreek.length,
  searchHomileticsCount: searchHomiletics.length,
  onlyResCount: onlyRes.length,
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
    assert out["stats"]["resourceCount"] >= 24
    assert out["hasAllProgramsInOverview"] is True
    assert out["bthHasFiveMajors"] is True
    assert out["dminHasDissertation"] is True
    assert out["searchGreekCount"] >= 2
    assert out["searchHomileticsCount"] >= 2
    assert out["onlyResCount"] >= 24
    assert out["dminCompletedCredits"] == 10
