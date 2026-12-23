import os


def test_donate_navigation_and_view_in_html():
    """Kiểm tra mục 'Dâng hiến xây dựng Website' và khung Google AdSense trong index.html"""
    with open("index.html", "r", encoding="utf-8") as f:
        html = f.read()

    # 1. Nút điều hướng Donate trên Header & Mobile
    assert 'data-view="donate"' in html
    assert '> Donate</button>' in html
    assert html.count('<span>Donate</span>') >= 3
    assert 'Dâng hiến xây dựng Website' not in html
    assert '<span>Dâng hiến</span>' not in html
    assert '<span>Dâng Hiến</span>' not in html
    assert 'id="donate-view"' in html
    assert 'id="donate-container"' in html
    assert 'id="btn-mobile-donate"' in html
    assert 'data-nav="donate"' in html

    # 2. Tích hợp Google AdSense trong <head> và thân trang
    assert 'name="google-adsense-account"' in html
    assert 'pagead2.googlesyndication.com/pagead/js/adsbygoogle.js' in html
    assert 'class="adsbygoogle"' in html
    assert os.path.exists("ads.txt")


def test_donate_bank_details_and_feedback_in_app_js():
    """Kiểm tra thông tin VCB 9368045059 - Y Simon Ktul - LH 0368045059, lời tâm tình và form góp ý"""
    with open("js/app.js", "r", encoding="utf-8") as f:
        app_js = f.read()

    # Thông tin ngân hàng & người nhận chính xác 100%
    assert "9368045059" in app_js
    assert "VCB" in app_js
    assert "Y Simon Ktul" in app_js
    assert "0368045059" in app_js
    assert "Donate Xây Dựng Website" in app_js
    assert "Thông Tin Donate & Liên Hệ Trực Tiếp" in app_js
    assert "Donate xay dung Web Kinh Thanh" in app_js
    assert '<h2 class="donate-hero-title">Dâng Hiến Xây Dựng Website</h2>' not in app_js
    assert "Dang hien xay dung Web Kinh Thanh" not in app_js
    assert "Dâng Hiến Ngay" not in app_js

    # Phương thức render và xử lý sự kiện mục Dâng hiến & Google AdSense
    assert "renderDonateView" in app_js
    assert "bindDonateViewEvents" in app_js
    assert "initGoogleAdSense" in app_js
    assert "website-feedback-form" in app_js


def test_storage_feedback_and_adsense_methods():
    """Kiểm tra lưu trữ góp ý và cấu hình Google AdSense trong storage.js"""
    with open("js/storage.js", "r", encoding="utf-8") as f:
        storage_js = f.read()

    assert "getWebsiteFeedbacks" in storage_js
    assert "saveWebsiteFeedback" in storage_js
    assert "deleteWebsiteFeedback" in storage_js
    assert "getAdSenseConfig" in storage_js
    assert "saveAdSenseConfig" in storage_js


def test_donate_compact_layout_styling():
    """Kiểm tra thẻ thông tin dâng hiến tinh gọn, phẳng, chống tràn giao diện"""
    with open("css/components.css", "r", encoding="utf-8") as f:
        css = f.read()

    assert ".bank-details-box" in css
    assert ".bank-row.highlight-account-row" in css
    assert ".donate-vietqr-img" in css
    assert "max-width: 165px" in css
    assert ".contact-quick-actions" in css


def test_no_intrusive_popup_or_vignette_ads():
    """Bảo vệ sự tôn nghiêm của Kinh Thánh: tuyệt đối không nhúng quảng cáo popup/vignette/push chặn click"""
    with open("index.html", "r", encoding="utf-8") as f:
        html = f.read()
    with open("sw.js", "r", encoding="utf-8") as f:
        sw = f.read()

    forbidden = ["vignette.min.js", "n6wxm.com", "al5sm.com", "3nbf4.com", "12430222", "12430220"]
    for token in forbidden:
        assert token not in html, f"Forbidden intrusive ad token found in index.html: {token}"
        assert token not in sw, f"Forbidden intrusive ad token found in sw.js: {token}"


def test_donate_view_text_overflow_immunity():
    """Đảm bảo mục Dâng Hiến không bị tràn chữ / tràn ngang trên điện thoại và máy tính"""
    with open("css/components.css", "r", encoding="utf-8") as f:
        css = f.read()

    assert "grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);" in css
    assert "repeat(auto-fill, minmax(min(280px, 100%), 1fr))" in css
    assert "grid-template-columns: repeat(3, minmax(0, 1fr));" in css
    # Ensure bank-transfer-memo wraps cleanly instead of clipping
    memo_start = css.find(".bank-transfer-memo {")
    memo_end = css.find("}", memo_start)
    memo_block = css[memo_start:memo_end]
    assert "white-space: normal;" in memo_block
    assert "overflow-wrap: anywhere;" in memo_block



