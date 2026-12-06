import json
import os
import pytest

def test_jos_24_2_authentic_translations():
    jos_path = 'data/bibles/JOS.json'
    assert os.path.exists(jos_path)
    with open(jos_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    ch24 = data['chapters']['24']
    v2 = [v for v in ch24 if v['verse_num'] == 2][0]
    t = v2['translations']

    # 1. EDE (Klei Aê Diê Blŭ 2015)
    assert 'EDE' in t
    assert 'Y-Yôsuê' in t['EDE'] or 'Aê Diê' in t['EDE'] or 'ƀuôn sang' in t['EDE']

    # 2. JARAI (Hră Ơi Adai Pơhiăp 2016)
    assert 'JARAI' in t
    assert 'Yôsua' in t['JARAI'] or 'Ơi Adai' in t['JARAI'] or 'pơhiăp' in t['JARAI']

    # 3. BDY (Bản Diễn Ý)
    assert 'BDY' in t
    assert 'Giô-suê' in t['BDY'] and ('Tha-rê' in t['BDY'] or 'Thượng Đế' in t['BDY'])

    # 4. BTHD / RVV11 (Bản Truyền Thống Hiệu Đính 2010)
    assert 'BTHD' in t
    assert 'Giô-suê' in t['BTHD'] and 'Y-sơ-ra-ên' in t['BTHD']

    # 5. BDM / NVB (Bản Dịch Mới)
    assert 'BDM' in t
    assert 'Giô-suê' in t['BDM'] and 'tổ tiên' in t['BDM']

    # 6. English KJV & ESV
    assert 'KJV' in t
    assert 'Joshua' in t['KJV']

def test_jonah_authentic_translations():
    jon_path = 'data/bibles/JON.json'
    assert os.path.exists(jon_path)
    with open(jon_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    ch1 = data['chapters']['1']
    assert len(ch1) >= 16
    v1 = ch1[0]
    t = v1['translations']
    assert 'EDE' in t
    assert 'JARAI' in t
    assert 'BDY' in t
    assert 'BTHD' in t

def test_drawer_tabs_no_horizontal_scroll():
    layout_path = 'css/layout.css'
    with open(layout_path, 'r', encoding='utf-8') as f:
        content = f.read()
    assert '.drawer-tabs' in content
    assert 'overflow-x: hidden' in content
    assert 'text-overflow: ellipsis' in content

def test_httlvn_fonts_integrated():
    tokens_path = 'css/design-tokens.css'
    with open(tokens_path, 'r', encoding='utf-8') as f:
        content = f.read()
    assert 'Glyphicons Halflings' in content
    assert 'glyphicons-halflings-regular.woff2' in content
    assert 'Noto Serif' in content

def test_ai_assistant_biblical_characters():
    ai_path = 'js/ai-assistant.js'
    with open(ai_path, 'r', encoding='utf-8') as f:
        content = f.read()
    assert 'jonah' in content
    assert 'moses' in content
    assert 'abraham' in content
    assert 'david' in content
    assert 'joshua' in content
    assert 'parseAndExecuteCopilotCommand' in content
    assert 'copilot-action-btn' in content

def test_scripture_coordinate_search_resolution():
    """Verify that BibleEngine correctly parses and resolves scripture references like 'Công vụ các Sứ đồ 13:26'."""
    import subprocess
    node_script = """
    import('./js/bible-engine.js').then(async mod => {
      const engine = new mod.BibleEngine();
      await engine.loadBooks();
      
      // 1. Test parseReference
      const ref = engine.parseReference('Công vụ các Sứ đồ 13:26');
      if (!ref || ref.book.id !== 'ACT' || ref.chapter !== 13 || ref.verseStart !== 26) {
        console.error('FAILED parseReference:', ref);
        process.exit(1);
      }

      const ref2 = engine.parseReference('Giăng 3:16');
      if (!ref2 || ref2.book.id !== 'JHN' || ref2.chapter !== 3 || ref2.verseStart !== 16) {
        console.error('FAILED parseReference 2:', ref2);
        process.exit(1);
      }

      console.log('PASS_COORD_TEST');
    }).catch(err => {
      console.error(err);
      process.exit(1);
    });
    """
    res = subprocess.run(["node", "--input-type=module", "-e", node_script], capture_output=True, text=True)
    assert res.returncode == 0
    assert "PASS_COORD_TEST" in res.stdout



def test_httlvn_bdy_verse_segmentation_fix():
    """Verify that BibleEngine.parseHTTLVNChapterHtml correctly separates verses and does not merge verses 6-35 into verse 6."""
    import subprocess
    node_script = """
    import('./js/bible-engine.js').then(async mod => {
      const engine = new mod.BibleEngine();
      
      const sampleHtml = `
        <span class="verse mac_3_5"><sup>5</sup>Chúa đưa mắt nhìn họ, vừa giận vừa buồn. Ngài bảo: Hãy giơ tay ra! Tay liền được lành.<br/></span>
        <span class="verse mac_3_6"><sup>6</sup>Các thầy Biệt-lập ra về, liền họp với đảng Hê-rốt tìm mưu giết Chúa.<br/><div class="titl"><h3>Chữa bệnh tại bờ biển</h3></div>
        <span class="verse mac_3_7"><sup>7</sup>Chúa Giê-xu và các môn đệ đến bờ biển. Một đoàn dân đông đảo từ Ga-li-lê, Giu-đê đi theo Ngài.</span>
        <span class="verse mac_3_8"><sup>8</sup>và từ những nơi xa xôi kéo đến gặp Ngài.</span>
      `;

      const map = engine.parseHTTLVNChapterHtml(sampleHtml);
      
      // Verify Verse 6 is isolated and clean
      if (!map[6] || map[6] !== 'Các thầy Biệt-lập ra về, liền họp với đảng Hê-rốt tìm mưu giết Chúa.') {
        console.error('FAILED verse 6:', map[6]);
        process.exit(1);
      }

      // Verify Verse 7 is parsed correctly
      if (!map[7] || !map[7].includes('Chúa Giê-xu và các môn đệ đến bờ biển')) {
        console.error('FAILED verse 7:', map[7]);
        process.exit(1);
      }

      // Verify Verse 6 does not leak title or verse 7
      if (map[6].includes('Chữa bệnh') || map[6].includes('bờ biển')) {
        console.error('LEAK in verse 6:', map[6]);
        process.exit(1);
      }

      console.log('PASS_BDY_SEGMENTATION_TEST');
    }).catch(err => {
      console.error(err);
      process.exit(1);
    });
    """
    res = subprocess.run(["node", "--input-type=module", "-e", node_script], capture_output=True, text=True)
    assert res.returncode == 0
    assert "PASS_BDY_SEGMENTATION_TEST" in res.stdout
