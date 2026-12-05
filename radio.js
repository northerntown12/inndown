/* =====================================================================
   radio.js — 홈 빨간 칸(졸라맨 칸)에 인터넷 라디오 (2026-12-05)
   - 평소: 졸라맨 그대로. 칸 오른쪽 위 작은 "라디오" 버튼만 보임
   - 버튼 → 방송국 고르기 (한국 홈 6개, 영문 홈 미국·영국 6개) → 방송사 "공식" 웹 플레이어를 작은 창으로 엶
     (방송을 우리 사이트가 직접 받아서 틀지 않음 — 방송사 약관·애드센스 걱정 없게)
   - 듣는 동안: 칸 안에 "ON AIR · 방송 이름" 화면 (졸라맨은 잠시 숨김)
   - [끄기]를 누르거나 그 작은 창을 닫으면 → 다시 졸라맨
   - 방송국을 바꾸면 같은 작은 창이 그 방송으로 바뀜 (소리가 둘 겹치지 않게)
   방송국을 바꾸려면 아래 STATIONS만 고치면 돼요.
   되돌리려면 index.html·index-en.html의 radio.js 한 줄만 빼기.
   ===================================================================== */
window.T = window.T || function (ko) { return ko; };

(function () {
    "use strict";

    var box = document.getElementById("spare-widget");
    if (!box) return;

    var STATIONS = [
        { id: "mbc", ko: "MBC FM4U", en: "MBC FM4U", short: "MBC", fq: "91.9", color: "#3fb5ff",
          url: "https://miniwebapp.imbc.com/index?channel=mfm", w: 440, h: 780 },
        { id: "sbs", ko: "SBS 파워FM", en: "SBS Power FM", short: "SBS", fq: "107.7", color: "#ff9a3c",
          url: "https://www.sbs.co.kr/live/S07", w: 1100, h: 820 },
        { id: "kbs", ko: "KBS 클래식FM", en: "KBS Classic FM", short: "KBS", fq: "93.1", color: "#ffd84a",
          url: "https://onair.kbs.co.kr/index.html?sname=onair&stype=live&ch_code=24", w: 1100, h: 820 },
        { id: "cbs", ko: "CBS 음악FM", en: "CBS Music FM", short: "CBS", fq: "93.9", color: "#ff8fc0",
          url: "https://www.cbs.co.kr/onair/musicFm", w: 1100, h: 820 },   /* 12-05 18:50 추가 (표준FM 98.1은 /onair/fm) */
        { id: "tbn", ko: "tbn 교통방송", en: "tbn Traffic", short: "tbn", fq: "100.5", color: "#7be0a6",
          url: "https://www.tbn.or.kr/onair/tbnlive.tbn?area_code=6", w: 850, h: 485 },
        { id: "ebs", ko: "EBS FM", en: "EBS FM", short: "EBS", fq: "104.5", color: "#c9a6ff",
          url: "https://www.ebs.co.kr/onair?channelCodeString=radio", w: 1100, h: 820 }
    ];
    /* 영문 홈(index-en.html)에서는 미국·영국 방송 6개 (2026-12-05 오후)
       토크 1 · LA 음악·뉴스 1 · 팝 2 · 클래식 2. 모두 방송사 공식 웹 플레이어, 한국에서 들을 수 있는 곳만.
       (BBC는 영국 밖에서 Radio 4·World Service만 됨 / 미국 iHeart 팝 방송은 한국에서 막힘) */
    var STATIONS_EN = [
        { id: "bbc4", ko: "BBC Radio 4", en: "BBC Radio 4", short: "BBC 4", fq: "93.5", city: "London · Talk", color: "#5ec8ff",
          url: "https://www.bbc.com/audio/play/live/bbc_radio_fourfm", w: 1100, h: 820 },
        { id: "kcrw", ko: "KCRW", en: "KCRW", short: "KCRW", fq: "89.9", city: "Los Angeles · Music & News", color: "#ff9a3c",
          url: "https://www.kcrw.com/", w: 1100, h: 820 },   /* 12-05 17:52 WNYC 대신 (WNYC는 https://www.wnyc.org/) */
        { id: "capital", ko: "Capital FM", en: "Capital FM", short: "Capital", fq: "95.8", city: "London · Pop", color: "#ffe14d",
          url: "https://www.globalplayer.com/live/capital/uk/", w: 1100, h: 820 },
        { id: "heart", ko: "Heart", en: "Heart", short: "Heart", fq: "106.2", city: "London · Pop", color: "#ffb3d1",
          url: "https://www.globalplayer.com/live/heart/uk/", w: 1100, h: 820 },
        { id: "classicfm", ko: "Classic FM", en: "Classic FM", short: "Classic", fq: "100.9", city: "London · Classical", color: "#c9a6ff",
          url: "https://www.globalplayer.com/live/classicfm/uk/", w: 1100, h: 820 },
        { id: "wqxr", ko: "WQXR", en: "WQXR", short: "WQXR", fq: "105.9", city: "New York · Classical", color: "#7be0a6",
          url: "https://www.wqxr.org/", w: 1100, h: 820 }
    ];
    var STATIONS_KO = STATIONS;
    if (window.SITE_EN) STATIONS = STATIONS_EN;
    function findStation(id) {                     // 한·영 목록 모두에서 찾기 (언어를 바꿔도 이어 듣기)
        var all = STATIONS_KO.concat(STATIONS_EN);
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
    }
    var NOW_KEY = "radioNow.v1";                   // 이 탭에서 듣는 방송 (sessionStorage: 탭을 닫으면 사라짐)
    function saveNow(s) { try { sessionStorage.setItem(NOW_KEY, JSON.stringify({ id: s.id, t: Date.now() })); } catch (e) {} }
    function clearNow() { try { sessionStorage.removeItem(NOW_KEY); } catch (e) {} }
    box.style.setProperty("--rd-n", STATIONS.length);
    var WIN_NAME = "wezRadio";

    /* ---------- 모양 ---------- */
    var css = [
        ".spare-widget.rd-on{cursor:default}",
        /* 오른쪽 위 버튼 (빨간 테두리 여백 안) — 아이콘은 글씨 오른쪽 */
        ".rd-btn{position:absolute;z-index:3;top:3px;right:4px;display:inline-flex;align-items:center;gap:3px;",
        "height:17px;padding:0 6px 0 7px;border:1px solid rgba(255,255,255,.75);border-radius:999px;",
        "background:rgba(255,255,255,.12);color:#fff;font:600 10px/1 'Noto Sans KR','Segoe UI',sans-serif;",
        "letter-spacing:.02em;cursor:pointer;transition:background .15s,transform .15s}",
        ".rd-btn:hover{background:rgba(255,255,255,.28);transform:translateY(-1px)}",
        ".rd-btn svg{width:11px;height:11px;display:block}",
        ".rd-btn .rd-dot{display:none;width:6px;height:6px;border-radius:50%;background:#fff;animation:rdBlink 1s infinite}",
        ".spare-widget.rd-playing .rd-btn .rd-dot{display:block}",
        ".spare-widget.rd-playing .rd-btn svg{display:none}",
        /* 안쪽 판: 흰 테두리 사각형 자리 그대로 덮음 */
        ".rd-panel{position:absolute;z-index:2;inset:12.5%;box-sizing:border-box;border:4px solid #fff;border-radius:3px;",
        "background:#d62839;color:#fff;display:none;flex-direction:column;align-items:center;justify-content:center;",
        "gap:4%;padding:5px 6px;font-family:'Noto Sans KR','Segoe UI',sans-serif;overflow:hidden;text-align:center}",
        ".spare-widget.rd-menu .rd-panel.rd-list,.spare-widget.rd-playing .rd-panel.rd-now{display:flex}",
        ".spare-widget.rd-menu .spare-scene,.spare-widget.rd-playing .spare-scene{visibility:hidden}",
        ".spare-widget.rd-menu.rd-playing .rd-panel.rd-now{display:none}",
        /* 방송국 목록 */
        ".rd-list{gap:5px}.rd-list h3{margin:0;font-size:10px;font-weight:700;letter-spacing:.08em;opacity:.9}",
        ".rd-grid{display:grid;grid-template-columns:1fr;gap:3px;width:100%}",
        ".rd-st{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;padding:2px 8px;",
        "border:1.5px solid rgba(255,255,255,.85);border-radius:6px;background:rgba(255,255,255,.08);color:#fff;",
        "font:600 10px/1.2 'Noto Sans KR','Segoe UI',sans-serif;cursor:pointer;white-space:nowrap;overflow:hidden;",
        "transition:background .15s}",
        ".rd-st:hover{background:#fff;color:#b51f2f}",
        ".rd-st small{font-size:8.5px;font-weight:400;opacity:.8}",
        ".rd-st.rd-cur{background:#fff;color:#b51f2f}",
        ".rd-x{position:absolute;top:2px;right:4px;border:0;background:none;color:#fff;font-size:14px;line-height:1;cursor:pointer;opacity:.85}",
        ".rd-x:hover{opacity:1}",
        ".rd-note{margin:0;font-size:8.5px;line-height:1.3;opacity:.75}",
        /* 듣는 중 화면 */
        ".rd-air{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:999px;background:#fff;",
        "color:#d62839;font:800 9.5px/1.2 'Segoe UI',sans-serif;letter-spacing:.12em}",
        ".rd-air i{width:6px;height:6px;border-radius:50%;background:#d62839;animation:rdBlink 1s infinite}",
        ".rd-name{font-size:15px;font-weight:700;line-height:1.15;text-shadow:0 1px 0 rgba(0,0,0,.15)}",
        ".rd-fq{font-size:9.5px;opacity:.85;letter-spacing:.04em;white-space:pre-line;line-height:1.35}",
        ".rd-eq{display:flex;align-items:flex-end;gap:3px;height:20px}",
        ".rd-eq b{width:4px;border-radius:2px 2px 0 0;background:var(--rd-c,#fff);animation:rdEq 1s ease-in-out infinite}",
        ".rd-eq b:nth-child(2){animation-delay:-.6s}.rd-eq b:nth-child(3){animation-delay:-.3s}",
        ".rd-eq b:nth-child(4){animation-delay:-.8s}.rd-eq b:nth-child(5){animation-delay:-.45s}",
        ".rd-eq b:nth-child(6){animation-delay:-.15s}.rd-eq b:nth-child(7){animation-delay:-.7s}",
        ".rd-row{display:flex;gap:5px}",
        ".rd-row button{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:1.5px solid #fff;border-radius:999px;",
        "background:transparent;color:#fff;font:600 10px/1.1 'Noto Sans KR','Segoe UI',sans-serif;cursor:pointer}",
        ".rd-row button:hover{background:#fff;color:#b51f2f}",
        ".rd-row .rd-stop{background:#fff;color:#b51f2f}",
        ".rd-row .rd-stop:hover{background:#ffe1e4}",
        ".rd-row svg{width:9px;height:9px;display:block}",
        "@keyframes rdBlink{0%,100%{opacity:1}50%{opacity:.25}}",
        "@keyframes rdEq{0%,100%{height:20%}25%{height:95%}50%{height:45%}75%{height:75%}}",
        "@media (prefers-reduced-motion:reduce){.rd-eq b,.rd-air i,.rd-btn .rd-dot{animation:none;height:60%}}",
        /* 칸이 낮을 때(1100px 이하에서 72px 높이 등) 글씨를 줄임 */
        ".spare-widget.rd-tiny .rd-list h3,.spare-widget.rd-tiny .rd-note,.spare-widget.rd-tiny .rd-fq,.spare-widget.rd-tiny .rd-eq{display:none}",
        ".spare-widget.rd-tiny .rd-grid{grid-template-columns:repeat(var(--rd-n,5),1fr);gap:2px}",
        ".spare-widget.rd-tiny .rd-st{padding:2px 3px;font-size:9px;justify-content:center}",
        ".spare-widget.rd-tiny .rd-st small{display:none}",
        ".spare-widget.rd-tiny .rd-name{font-size:11px}",
        ".rd-short{display:none}.spare-widget.rd-tiny .rd-long{display:none}.spare-widget.rd-tiny .rd-short{display:inline}",
        ".spare-widget.rd-tiny .rd-x{display:none}",
        ".spare-widget.rd-tiny .rd-btn{top:50%;right:7px;transform:translateY(-50%);width:24px;height:24px;padding:0;justify-content:center}",
        ".spare-widget.rd-tiny .rd-btn span{display:none}",
        ".spare-widget.rd-tiny .rd-btn svg{width:13px;height:13px}",
        ".spare-widget.rd-tiny .rd-panel{flex-direction:row;flex-wrap:wrap;gap:4px}"
    ].join("");
    var st = document.createElement("style");
    st.id = "radio-css";
    st.textContent = css;
    document.head.appendChild(st);

    var ICON_RADIO = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
        '<path d="M4 5.2 12.5 2"/><rect x="1.5" y="5.2" width="13" height="9" rx="1.8"/><circle cx="10.6" cy="9.7" r="2.1"/>' +
        '<path d="M4 8.4h2.6M4 11h2.6"/></svg>';
    var ICON_STOP = '<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="1.5" width="7" height="7" rx="1" fill="currentColor"/></svg>';
    var ICON_LIST = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M1.5 2.5h7M1.5 5h7M1.5 7.5h7"/></svg>';

    function name(s) { return window.SITE_EN ? s.en : s.ko; }

    /* ---------- 만들기 ---------- */
    box.removeAttribute("aria-hidden");   // 이제 누를 수 있는 버튼이 있어서
    box.classList.add("rd-on");

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "rd-btn";
    btn.innerHTML = '<span>' + T("라디오", "Radio") + '</span>' + ICON_RADIO + '<i class="rd-dot"></i>';
    btn.title = T("인터넷 라디오 듣기 (방송사 공식 플레이어가 작은 창으로 열려요)", "Listen to US & UK radio (opens the station's official player in a small window)");
    btn.setAttribute("aria-label", T("인터넷 라디오", "Internet radio"));

    var list = document.createElement("div");
    list.className = "rd-panel rd-list";
    list.setAttribute("role", "dialog");
    list.setAttribute("aria-label", T("라디오 방송국 고르기", "Choose a radio station"));
    var html = '<button type="button" class="rd-x" aria-label="' + T("닫기", "Close") + '">×</button>' +
        '<h3>' + T("라디오 · ON AIR", "RADIO · ON AIR") + '</h3><div class="rd-grid">';
    STATIONS.forEach(function (s) {
        html += '<button type="button" class="rd-st" data-id="' + s.id + '" title="' + name(s) + ' ' + s.fq + 'MHz">' +
            '<span class="rd-long">' + name(s) + '</span><span class="rd-short">' + s.short + '</span><small>' + s.fq + '</small></button>';
    });
    html += '</div>';
    list.innerHTML = html;

    var now = document.createElement("div");
    now.className = "rd-panel rd-now";
    now.setAttribute("aria-live", "polite");
    now.innerHTML = '<span class="rd-air"><i></i>ON AIR</span>' +
        '<div class="rd-name"></div><div class="rd-fq"></div>' +
        '<div class="rd-eq" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b><b></b><b></b></div>' +
        '<div class="rd-row">' +
        '<button type="button" class="rd-chg">' + T("채널", "Channel") + ICON_LIST + '</button>' +
        '<button type="button" class="rd-stop">' + T("끄기", "Stop") + ICON_STOP + '</button></div>';

    box.appendChild(btn);
    box.appendChild(list);
    box.appendChild(now);

    /* ---------- 상태 ---------- */
    var win = null, cur = null, watch = null;

    function openMenu() {
        box.classList.add("rd-menu");
        list.querySelectorAll(".rd-st").forEach(function (b) {
            b.classList.toggle("rd-cur", !!cur && b.getAttribute("data-id") === cur.id);
        });
    }
    function closeMenu() { box.classList.remove("rd-menu"); }

    function showPlaying(s) {
        cur = s;
        now.style.setProperty("--rd-c", s.color);
        now.querySelector(".rd-name").textContent = name(s);
        now.querySelector(".rd-fq").textContent = "FM " + s.fq + " MHz" + (s.city ? "\n" + s.city : "") + (s.id === "tbn" ? T(" (경인)", " (Gyeongin)") : "");
        box.classList.add("rd-playing");
        saveNow(s);
        btn.title = T("듣는 중: ", "Now playing: ") + name(s);
        closeMenu();
        clearInterval(watch);
        watch = setInterval(function () {                       // 작은 창을 닫으면 졸라맨으로
            var gone = true;
            try { gone = !win || win.closed; } catch (e) { gone = true; }
            if (gone) stop(true);
        }, 800);
    }

    function stop(already) {
        clearInterval(watch);
        watch = null;
        if (!already && win) { try { win.close(); } catch (e) {} }
        win = null;
        cur = null;
        clearNow();
        box.classList.remove("rd-playing");
        btn.title = T("인터넷 라디오 듣기 (방송사 공식 플레이어가 작은 창으로 열려요)", "Listen to US & UK radio (opens the station's official player in a small window)");
    }

    function play(s) {
        var sw = screen.availWidth || 1280, sh = screen.availHeight || 800;
        var w = Math.min(s.w, sw - 40), h = Math.min(s.h, sh - 60);
        var x = (screen.availLeft || 0) + Math.max(0, sw - w - 30);    // 화면 오른쪽 아래쪽에
        var y = (screen.availTop || 0) + Math.max(0, sh - h - 50);
        var feat = "width=" + w + ",height=" + h + ",left=" + x + ",top=" + y + ",resizable=yes,scrollbars=yes";
        var w2 = null;
        try { w2 = window.open(s.url, WIN_NAME, feat); } catch (e) { w2 = null; }
        if (!w2) {                                                // 팝업이 막히면 새 탭
            try { w2 = window.open(s.url, "_blank"); } catch (e) { w2 = null; }
        }
        if (!w2) {
            closeMenu();
            alertBlocked();
            return;
        }
        win = w2;
        try { win.focus(); } catch (e) {}
        showPlaying(s);
    }

    function alertBlocked() {
        var p = document.createElement("div");
        p.className = "rd-panel";
        p.style.display = "flex";
        p.innerHTML = '<div style="font-size:10.5px;line-height:1.4">' +
            T("브라우저가 새 창을 막았어요.<br>주소창 오른쪽의 팝업 허용을 눌러 주세요.", "Your browser blocked the window.<br>Please allow pop-ups for this site.") + '</div>';
        box.appendChild(p);
        setTimeout(function () { p.remove(); }, 4000);
    }

    btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (box.classList.contains("rd-menu")) closeMenu(); else openMenu();
    });
    list.querySelector(".rd-x").addEventListener("click", closeMenu);
    list.addEventListener("click", function (e) {
        var b = e.target.closest(".rd-st");
        if (!b) return;
        var id = b.getAttribute("data-id");
        for (var i = 0; i < STATIONS.length; i++) if (STATIONS[i].id === id) play(STATIONS[i]);
    });
    now.querySelector(".rd-chg").addEventListener("click", openMenu);
    now.querySelector(".rd-stop").addEventListener("click", function () { stop(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
    document.addEventListener("click", function (e) {
        if (box.classList.contains("rd-menu") && !box.contains(e.target)) closeMenu();
    });
    window.addEventListener("pagehide", function () { /* 홈을 닫아도 라디오 창은 그대로 둠 */ });

    /* 칸 높이가 낮으면 작은 모양 */
    function fit() {
        var hgt = box.clientHeight;
        box.classList.toggle("rd-tiny", hgt > 0 && hgt < 130);
    }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
    window.addEventListener("resize", fit);
    fit();

    /* 언어를 바꾸거나(한↔영) 새로고침해도 듣던 방송 이어 보이기 (2026-12-05 18:2x) — 단, 그 언어 홈의 방송일 때만
       - 같은 탭에서 열린 라디오 작은 창을 이름(wezRadio)으로 다시 찾음 (주소를 안 넘기면 그 창은 그대로)
       - 방송사 페이지는 우리 사이트와 주소가 달라 location을 못 읽음 → 읽히면(빈 새 창이 열린 것) 바로 닫음 */
    (function restore() {
        var saved = null;
        try { saved = JSON.parse(sessionStorage.getItem(NOW_KEY)); } catch (e) { saved = null; }
        if (!saved || !saved.id) return;
        var s = findStation(saved.id);
        if (!s) { clearNow(); return; }
        /* 다른 언어 홈의 방송이면(영문 홈에서 튼 KCRW를 한국 홈에서 볼 때 등) 이 칸은 졸라맨 그대로.
           저장값은 지우지 않음 → 원래 언어 홈으로 돌아가면 다시 ON AIR (12-05 18:3x 사용자 요청) */
        if (STATIONS.indexOf(s) < 0) return;
        var w = null;
        try { w = window.open("", WIN_NAME); } catch (e) { w = null; }
        if (!w) { clearNow(); return; }               // 창이 없고 팝업도 막힘 → 졸라맨
        var mineBlank = false;
        try { void w.location.href; mineBlank = true; } catch (e) { mineBlank = false; }
        if (mineBlank) {                              // 라디오 창이 이미 닫혀서 빈 창이 새로 열린 것
            try { w.close(); } catch (e) {}
            clearNow();
            return;
        }
        win = w;
        showPlaying(s);
    })();

    /* ---------- 폰: 게임 칸 아래 맨 끝에 방송국 버튼만 (2026-12-05 20:3x) ----------
       폰 브라우저는 작은 창을 못 띄우고 새 탭이 화면을 덮어서, ON AIR 화면 없이 단순한 바로가기로.
       버튼을 누르면 같은 탭에서 방송사 공식 페이지로 이동 → 채널을 바꾸려면 '뒤로' 와서 다른 버튼.
       PC에서는 숨김. 방송 목록은 위 STATIONS(한국 홈 6개 / 영문 홈 6개) 그대로 */
    (function mobileList() {
        var grid = document.querySelector(".ad-sidebar .ad-grid");
        if (!grid || document.getElementById("radio-mobile")) return;
        var MQ = "screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)";
        var mcss = "#radio-mobile{display:none}" +
            "@media " + MQ + "{" +
            ".ad-sidebar .ad-grid>#radio-mobile{display:block;order:8;grid-column:1;grid-row:auto;height:auto;padding:12px 14px 14px;border-radius:8px;" +
            "background:#d62839;border:1px solid #a81d2b;color:#fff;font-family:'Noto Sans KR','Segoe UI',sans-serif}" +
            "#radio-mobile h3{margin:0 0 10px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:1.05rem;font-weight:700;color:#fff;letter-spacing:.02em}" +
            "#radio-mobile h3 svg{width:18px;height:18px}" +
            "#radio-mobile .rm-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}" +
            "#radio-mobile a{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;padding:11px 12px;border:1.5px solid rgba(255,255,255,.9);border-radius:10px;" +
            "background:rgba(255,255,255,.08);color:#fff;text-decoration:none;font-size:.95rem;font-weight:600;line-height:1.2}" +
            "#radio-mobile a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
            "#radio-mobile a small{flex:none;font-size:.78rem;font-weight:400;opacity:.85}" +
            "#radio-mobile a:active{background:#fff;color:#b51f2f}" +
            "#radio-mobile .rm-note{margin:10px 0 0;text-align:center;font-size:.74rem;opacity:.8;line-height:1.4;word-break:keep-all}}";
        var ms = document.createElement("style");
        ms.id = "radio-mobile-css";
        ms.textContent = mcss;
        document.head.appendChild(ms);

        var nav = document.createElement("nav");
        nav.id = "radio-mobile";
        nav.className = "ad-banner radio-mobile";
        nav.setAttribute("aria-label", T("인터넷 라디오", "Internet radio"));
        var h = '<h3>' + T("라디오", "Radio") + ICON_RADIO + '</h3><div class="rm-grid">';
        STATIONS.forEach(function (s) {
            h += '<a href="' + s.url + '" rel="noopener" title="' + name(s) + (s.fq ? " " + s.fq + "MHz" : "") + '">' +
                '<span>' + (window.SITE_EN ? s.en : s.ko) + '</span>' + (s.fq ? '<small>' + s.fq + '</small>' : '') + '</a>';
        });
        h += '</div><p class="rm-note">' + T("방송사 공식 페이지로 이동해요 · 채널을 바꾸려면 뒤로 와서 다른 방송을 누르세요",
            "Opens the station's official page · To switch, go back and tap another station") + '</p>';
        nav.innerHTML = h;
        var gw = grid.querySelector(".game-widget");
        if (gw && gw.parentNode === grid) grid.insertBefore(nav, gw.nextSibling); else grid.appendChild(nav);
    })();

    box._radio = { play: play, stop: stop, stations: STATIONS };   // (점검용)
})();
