test_code = """

def test_httlvn_bdy_verse_segmentation_fix():
    \"\"\"Verify that BibleEngine.parseHTTLVNChapterHtml correctly separates verses and does not merge verses 6-35 into verse 6.\"\"\"
    import subprocess
    node_script = \"\"\"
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
    \"\"\"
    res = subprocess.run(["node", "--input-type=module", "-e", node_script], capture_output=True, text=True)
    assert res.returncode == 0
    assert "PASS_BDY_SEGMENTATION_TEST" in res.stdout
"""

with open('E:/kinhthanh/tests/test_httlvn_and_copilot.py', 'a', encoding='utf-8') as f:
    f.write(test_code)

print("Appended test successfully")
