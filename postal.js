window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* ===== 전국 우편번호 검색 (카카오/다음 우편번호 서비스, 무료·키 불필요) =====
   - "우편번호 찾기" 버튼을 누르면 팝업이 떠요. 주소를 고르면 이 칸에 결과가 표시돼요.
   - 우편번호(5자리)·도로명주소·지번주소를 눌러서 복사할 수 있어요.
   - 마지막 검색 결과는 이 브라우저에 저장돼요.
   - 2026-11-29 영문 홈(window.SITE_EN)만: 영문 도로명 주소(roadAddressEnglish)를 크게, 한글 주소는 아래 "Korean:"으로.
     [Copy address]는 영문 주소, "Korean:" 줄을 누르면 한글 주소 복사. 한국어 홈은 예전 그대로 */
(function () {
    "use strict";

    var box = document.getElementById("postal-widget");
    if (!box) return;

    /* 카카오 우편번호 서비스 (2026-11-15: 공식 새 주소 kakaocdn.net으로 바꿈, 안 되면 예전 daumcdn.net으로 한 번 더) */
    var SCRIPT_URLS = [
        "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js",
        "https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"
    ];
    var STORAGE_KEY = "postalLast.v1";
    var EN = !!window.SITE_EN;

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    /* ---------- 화면 ---------- */
    /* 2026-12-12: 제목 옆에 "Kakao" 표시 (12-13: 노란 바탕 → 흰색 반투명, 카카오 브랜드처럼 보이지 않게) (검색은 카카오 우편번호 서비스로 해요). 글자로만, 로고 그림은 안 씀 */
    if (!document.getElementById("pst-by-css")) {
        var css = document.createElement("style");
        css.id = "pst-by-css";
        css.textContent = ".pst-by{display:inline-block;margin-left:7px;padding:2px 8px 3px;border-radius:999px;background:rgba(255,255,255,0.22);color:#fff;border:1px solid rgba(255,255,255,0.5);" +
            "font-size:0.68rem;font-weight:800;line-height:1.3;letter-spacing:0.02em;vertical-align:3px}";
        document.head.appendChild(css);
    }
    var ttl = el("h3", "pst-title", T("우편번호 검색", "Korean Address"));
    var by = el("span", "pst-by", "Kakao");
    by.title = T("카카오 우편번호 서비스로 검색해요", "Search powered by Kakao Postcode");
    ttl.appendChild(by);
    box.appendChild(ttl);

    var btn = el("button", "pst-btn", T("우편번호 찾기", "Find it in English"));
    btn.type = "button";
    box.appendChild(btn);

    var result = el("div", "pst-result");
    var zipEl  = el("div", "pst-zip");
    var digits = [];
    for (var di = 0; di < 5; di++) {
        var d = el("span", "pst-d", "");
        digits.push(d);
        zipEl.appendChild(d);
    }
    var roadEl = el("div", "pst-addr", "");
    var jibunEl = el("div", "pst-addr pst-jibun", "");
    var copyBtn = el("button", "pst-copy", T("주소 복사", "Copy address"));
    copyBtn.type = "button";
    zipEl.title = T("눌러서 우편번호 복사", "Click to copy the postal code");
    result.appendChild(zipEl);
    result.appendChild(roadEl);
    result.appendChild(jibunEl);
    var resetBtn = el("button", "pst-reset", T("새로고침", "Reset"));
    resetBtn.type = "button";
    resetBtn.title = T("표시된 주소 지우기", "Clear the address");
    var actions = el("div", "pst-actions");
    actions.appendChild(copyBtn);
    actions.appendChild(resetBtn);
    result.appendChild(actions);
    box.appendChild(result);

    var msg = el("div", "pst-msg", "");
    msg.setAttribute("role", "status");
    box.appendChild(msg);

    var msgTimer = null;
    function say(text, keep) {
        msg.textContent = text;
        clearTimeout(msgTimer);
        if (!keep) msgTimer = setTimeout(function () { msg.textContent = ""; }, 2500);
    }

    var current = null;   // { zip, road, jibun }

    function setDigits(zip) {
        for (var i = 0; i < 5; i++) digits[i].textContent = zip.charAt(i) || "";
    }

    function show(r) {
        current = r;
        if (!r) {
            setDigits("");
            roadEl.textContent = "";
            jibunEl.textContent = "";
            result.classList.remove("has");
            return;
        }
        setDigits(r.zip);
        if (EN && r.eng) {
            roadEl.textContent = r.eng;
            jibunEl.textContent = r.road ? "Korean: " + r.road : "";
            jibunEl.title = "Click to copy the Korean address";
            jibunEl.classList.add("pst-ko");
        } else {
            roadEl.textContent = r.road || "";
            jibunEl.textContent = r.jibun ? T("(지번) ", "(Lot) ") + r.jibun : "";
            jibunEl.removeAttribute("title");
            jibunEl.classList.remove("pst-ko");
        }
        result.classList.add("has");
    }

    /* ---------- 저장 ---------- */
    try {
        var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (saved && saved.zip) show(saved);
    } catch (e) { /* 무시 */ }

    function save(r) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(r)); } catch (e) { /* 무시 */ }
    }

    /* ---------- 복사 ---------- */
    function copyText(text, okMsg) {
        function fallback() {
            var ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand("copy"); } catch (e) { /* 무시 */ }
            ta.remove();
            say(ok ? okMsg : T("복사하지 못했어요", "Couldn't copy"));
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { say(okMsg); }, fallback);
        } else {
            fallback();
        }
    }

    resetBtn.addEventListener("click", function () {
        show(null);
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* 무시 */ }
        say("");
    });

    zipEl.addEventListener("click", function () {
        if (current) copyText(current.zip, T("우편번호를 복사했어요", "Postal code copied"));
    });
    copyBtn.addEventListener("click", function () {
        if (!current) return;
        var addr = (EN && current.eng) ? current.eng : (current.road || current.jibun);
        copyText("(" + current.zip + ") " + addr, T("주소를 복사했어요", "English address copied"));
    });
    jibunEl.addEventListener("click", function () {
        if (EN && current && current.eng && current.road) copyText("(" + current.zip + ") " + current.road, "Korean address copied");
    });

    /* ---------- 검색 팝업 ---------- */
    var loading = false;

    /* 새 이름 kakao.Postcode, 예전 이름 daum.Postcode 둘 다 알아봄 */
    function PostcodeClass() {
        return (window.kakao && window.kakao.Postcode) || (window.daum && window.daum.Postcode) || null;
    }

    function loadScript(cb) {
        if (PostcodeClass()) return cb(true);
        if (loading) return;
        loading = true;
        (function tryUrl(i) {
            if (i >= SCRIPT_URLS.length) { loading = false; cb(false); return; }
            var s = document.createElement("script");
            s.src = SCRIPT_URLS[i];
            s.onload = function () {
                if (PostcodeClass()) { loading = false; cb(true); }
                else tryUrl(i + 1);
            };
            s.onerror = function () { tryUrl(i + 1); };
            document.head.appendChild(s);
        })(0);
    }

    function openSearch() {
        var Postcode = PostcodeClass();
        new Postcode({
            oncomplete: function (d) {
                var road = d.roadAddress || "";
                if (d.buildingName && d.apartment === "Y") road += " (" + d.buildingName + ")";
                var r = {
                    zip: d.zonecode,
                    road: road,
                    jibun: d.jibunAddress || d.autoJibunAddress || "",
                    eng: d.roadAddressEnglish || d.addressEnglish || ""
                };
                show(r);
                save(r);
                say("");
            }
        }).open();
    }

    btn.addEventListener("click", function () {
        say(T("불러오는 중...", "Loading..."), true);
        loadScript(function (ok) {
            if (!ok) { say(T("검색 서비스를 불러오지 못했어요", "Couldn't load the search service")); return; }
            say("");
            openSearch();
        });
    });
})();
