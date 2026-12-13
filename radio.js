/* =====================================================================
   radio.js — 홈 빨간 칸(졸라맨 칸)에 인터넷 라디오 (2026-12-05)
   - 평소: 졸라맨 그대로. 칸 오른쪽 위 작은 "라디오" 버튼만 보임
   - 버튼 → 방송국 고르기 (한국 홈 7개, 영문 홈 미국·영국 7개 — 12-11 CBS 표준FM·WNYC 추가) → 방송사 "공식" 웹 플레이어를 작은 창으로 엶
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
        { id: "cbs", ko: "CBS 음악FM", en: "CBS Music FM", short: "CBS음악", fq: "93.9", color: "#ff8fc0",
          url: "https://www.cbs.co.kr/onair/musicFm", w: 1100, h: 820 },   /* 12-05 18:50 추가 */
        { id: "cbsstd", ko: "CBS 표준FM", en: "CBS Standard FM", short: "CBS표준", fq: "98.1", color: "#ff6b6b",
          url: "https://www.cbs.co.kr/onair/fm", w: 1100, h: 820 },          /* 12-11 추가: 시사 */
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
        { id: "wnyc", ko: "WNYC", en: "WNYC", short: "WNYC", fq: "93.9", city: "New York · News & Talk", color: "#ff6b6b",
          url: "https://www.wnyc.org/live", w: 1100, h: 820 },   /* 12-11 추가: NPR 시사 토크, 주말 Wait Wait... Don't Tell Me! */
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
    var BACK_KEY = "radioBack.v1";                 // 폰: 방송사 페이지로 간 표시 (뒤로 오면 채널 목록)
    var NOW_KEY = "radioNow.v1";                   // 이 탭에서 듣는 방송 (sessionStorage: 탭을 닫으면 사라짐)
    function saveNow(s) { try { sessionStorage.setItem(NOW_KEY, JSON.stringify({ id: s.id, t: Date.now() })); } catch (e) {} }
    function clearNow() { try { sessionStorage.removeItem(NOW_KEY); } catch (e) {} }
    box.style.setProperty("--rd-n", STATIONS.length);
    var WIN_NAME = "wezRadio";

    /* ---------- 모양 ---------- */
    var css = [
        ".spare-widget.rd-on{cursor:default}",
        /* 오른쪽 위 버튼 (빨간 테두리 여백 안) — 아이콘은 글씨 오른쪽 */
        ".rd-btn{position:absolute;z-index:3;top:calc((13% - 17px) / 2);right:4px;display:inline-flex;align-items:center;gap:3px;",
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
        /* 12-12 19:4x: 닫기 ×를 목록 판 안 → 위 빨간 여백(Radio 단추 왼쪽)으로 올려 목록 칸을 넉넉하게 */
        ".rd-x{position:absolute;z-index:3;display:none;top:calc((13% - 17px) / 2);right:60px;width:17px;height:17px;padding:0;box-sizing:border-box;",
        "border:1px solid rgba(255,255,255,.75);border-radius:50%;background:rgba(255,255,255,.12);color:#fff;font:700 13px/15px 'Segoe UI',sans-serif;",
        "text-align:center;cursor:pointer;transition:background .15s}",
        ".spare-widget.rd-menu .rd-x{display:block}",
        ".rd-x:hover{background:#fff;color:#b51f2f}",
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
        /* 연결 중 (12-05 21:1x): 채널을 고른 뒤 처음 몇 초는 막대가 낮게 깜빡이고 "연결 중…" → 그 뒤 ON AIR */
        ".rd-air .rd-air-cn{display:none}.rd-now.rd-conn .rd-air .rd-air-on{display:none}.rd-now.rd-conn .rd-air .rd-air-cn{display:inline}",
        ".rd-now.rd-conn .rd-eq b{animation:rdConn 1.1s ease-in-out infinite;height:18%}",
        ".rd-now.rd-conn .rd-eq b:nth-child(odd){animation-delay:-.55s}",
        "@keyframes rdConn{0%,100%{opacity:.3}50%{opacity:1}}",
        "@media (prefers-reduced-motion:reduce){.rd-eq b,.rd-air i,.rd-btn .rd-dot{animation:none;height:60%}}",
        /* 칸이 낮을 때(1100px 이하에서 72px 높이 등) 글씨를 줄임 */
        ".spare-widget.rd-tiny .rd-list h3,.spare-widget.rd-tiny .rd-note,.spare-widget.rd-tiny .rd-fq,.spare-widget.rd-tiny .rd-eq{display:none}",
        ".spare-widget.rd-tiny .rd-grid{grid-template-columns:repeat(var(--rd-n,5),1fr);gap:2px}",
        ".spare-widget.rd-tiny .rd-st{padding:2px 3px;font-size:9px;justify-content:center}",
        ".spare-widget.rd-tiny .rd-st small{display:none}",
        /* 12-11: 방송 7개 — 낮은 칸은 판을 옆으로 넓히고, 목록이 칸보다 길면 두 줄(주파수 숨김) */
        ".spare-widget.rd-tiny .rd-grid{display:flex;flex-wrap:wrap;justify-content:center;gap:2px}",
        ".spare-widget.rd-tiny .rd-st{flex:0 0 auto;padding:1px 4px;letter-spacing:-.02em;overflow:visible}",
        ".rd-list.rd-2col .rd-grid{grid-template-columns:1fr 1fr}",
        /* 12-12: 두 줄로 나누기 전에 한 줄인 채 간격만 좁혀 보기 (영문 홈 7개가 15px쯤 넘쳐서) */
        ".rd-list.rd-1tight{gap:2px}.rd-list.rd-1tight .rd-grid{gap:2px}.rd-list.rd-1tight .rd-st{padding:1px 8px;line-height:1.1}",
        ".rd-st.rd-s .rd-long{display:none}.rd-st.rd-s .rd-short{display:inline}",
        ".rd-list.rd-tight{gap:2px;padding-top:3px;padding-bottom:3px}.rd-list.rd-tight h3{display:none}",
        ".rd-list.rd-tight .rd-grid{gap:2px}.rd-list.rd-tight .rd-st{padding:1px 2px}",
        ".rd-list.rd-2col .rd-st{justify-content:center;padding:2px 2px;letter-spacing:-.03em}.rd-list.rd-2col .rd-st small{display:none}",
        ".spare-widget.rd-tiny .rd-name{font-size:11px}",
        ".rd-short{display:none}.spare-widget.rd-tiny .rd-long{display:none}.spare-widget.rd-tiny .rd-short{display:inline}",
        ".spare-widget.rd-tiny .rd-x,.spare-widget.rd-tiny.rd-menu .rd-x{display:none}",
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
    var xBtn = document.createElement("button");   // 12-12: 목록 판 밖(위 여백)에 둠
    xBtn.type = "button"; xBtn.className = "rd-x"; xBtn.textContent = "×";
    xBtn.setAttribute("aria-label", T("닫기", "Close")); xBtn.title = T("닫기", "Close");
    var html = '<h3>' + T("라디오 · ON AIR", "RADIO · ON AIR") + '</h3><div class="rd-grid">';
    STATIONS.forEach(function (s) {
        html += '<button type="button" class="rd-st" data-id="' + s.id + '" title="' + name(s) + ' ' + s.fq + 'MHz">' +
            '<span class="rd-long">' + name(s) + '</span><span class="rd-short">' + s.short + '</span><small>' + s.fq + '</small></button>';
    });
    html += '</div>';
    list.innerHTML = html;

    var now = document.createElement("div");
    now.className = "rd-panel rd-now";
    now.setAttribute("aria-live", "polite");
    now.innerHTML = '<span class="rd-air"><i></i><span class="rd-air-on">ON AIR</span><span class="rd-air-cn">' + T("연결 중…", "CONNECTING…") + '</span></span>' +
        '<div class="rd-name"></div><div class="rd-fq"></div>' +
        '<div class="rd-eq" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b><b></b><b></b></div>' +
        '<div class="rd-row">' +
        '<button type="button" class="rd-chg">' + T("채널", "Channel") + ICON_LIST + '</button>' +
        '<button type="button" class="rd-stop">' + T("끄기", "Stop") + ICON_STOP + '</button></div>';

    box.appendChild(btn);
    box.appendChild(xBtn);
    box.appendChild(list);
    box.appendChild(now);

    /* ---------- 상태 ---------- */
    var win = null, cur = null, watch = null;
    var severed = false;                          // 12-13: 방송 창과 연결이 끊김(COOP, 예: KCRW) → 홈에서 그 창을 못 닫음
    var backId = null, idleT = null;              // 폰: 방송사 페이지에서 '뒤로' 왔을 때 표시할 채널 · 10초 타이머

    function openMenu() {
        box.classList.add("rd-menu");
        xBtn.style.right = (parseFloat(getComputedStyle(btn).right) + btn.offsetWidth + 5) + "px";   // Radio 단추 바로 왼쪽
        // 목록이 칸보다 길면 두 줄로 (한국 홈 빨간 칸이 낮아서, 12-11)
        list.classList.remove("rd-2col", "rd-tight", "rd-1tight");
        list.querySelectorAll(".rd-st.rd-s").forEach(function (b) { b.classList.remove("rd-s"); });
        if (!box.classList.contains("rd-tiny") && list.scrollHeight > list.clientHeight + 1) list.classList.add("rd-1tight");   // 12-12: 먼저 한 줄 그대로 촘촘히
        if (!box.classList.contains("rd-tiny") && list.scrollHeight > list.clientHeight + 1) {
            list.classList.remove("rd-1tight");
            list.classList.add("rd-2col");
            // 두 줄 칸에 이름이 안 들어가면 그 방송만 짧은 이름으로
            list.querySelectorAll(".rd-st").forEach(function (b) { if (b.scrollWidth > b.clientWidth + 1) b.classList.add("rd-s"); });
            // 그래도 길면 제목 줄을 빼고 간격을 좁힘
            if (list.scrollHeight > list.clientHeight + 1) list.classList.add("rd-tight");
        }
        list.querySelectorAll(".rd-st").forEach(function (b) {
            var bid = b.getAttribute("data-id");
            b.classList.toggle("rd-cur", (!!cur && bid === cur.id) || (!cur && bid === backId));
        });
    }
    function closeMenu() { box.classList.remove("rd-menu"); clearTimeout(idleT); idleT = null; }

    var CONN_MS = 4000, connT = null;   // "연결 중…" 보여 주는 시간 (방송사 창의 실제 버퍼링은 알 수 없어서 흉내)
    function showPlaying(s, already) {
        clearTimeout(connT);
        if (already) now.classList.remove("rd-conn");
        else { now.classList.add("rd-conn"); connT = setTimeout(function () { now.classList.remove("rd-conn"); }, CONN_MS); }
        cur = s;
        now.style.setProperty("--rd-c", s.color);
        now.querySelector(".rd-name").textContent = name(s);
        now.querySelector(".rd-fq").textContent = "FM " + s.fq + " MHz" + (s.city ? "\n" + s.city : "") + (s.id === "tbn" ? T(" (경인)", " (Gyeongin)") : "");
        box.classList.add("rd-playing");
        saveNow(s);
        btn.title = T("듣는 중: ", "Now playing: ") + name(s);
        closeMenu();
        clearInterval(watch);
        var goneAt = 0, openedAt = Date.now(); severed = false;
        watch = setInterval(function () {                       // 작은 창을 닫으면 졸라맨으로
            var gone = true;
            try { gone = !win || win.closed; } catch (e) { gone = true; }
            if (!gone) { goneAt = 0; return; }
            /* 12-12 19:5x: 외국 방송 사이트(BBC·KCRW·Global Player 등)는 보안 설정(COOP) 때문에 창이 열려 있어도 "닫힘"으로 보일 때가 있음
               → 창을 움직이거나 그 안을 누르는 동안(초점이 그 창에 있음)은 ON AIR 그대로.
               "닫힘" + 이 페이지에 초점이 돌아오면(창을 닫으면 보통 이렇게 됨) 졸라맨으로 (PC는 채널 목록 10초 → 졸라맨).
               19:5x 2차: 예전엔 2초 뒤 감시를 멈춰서 KCRW 창을 닫아도 ON AIR가 남았음 → 감시를 멈추지 않음 */
            if (!goneAt) goneAt = Date.now();
            /* 12-13 15:0x: 사용자 "재생 중에는 채널 목록을 보다 X를 누르든 가만히 두든 이퀄라이저로 돌아와야" →
               방송 창이 열려 있는 동안(초점이 그 창에 있을 때) "닫힘"으로 보이면 = 보안 설정(COOP)으로 연결만 끊긴 것(severed).
               그 뒤로는 홈을 눌러도 졸라맨/목록으로 바꾸지 않고 ON AIR 그대로 → 목록을 열어도 X·5초 뒤 이퀄라이저.
               끊긴 창은 닫아도 알 수 없으니 [끄기]로 끔. 연결이 안 끊긴 창(닫힘이 홈에 초점일 때 처음 보임)은 예전처럼 닫으면 졸라맨 */
            if (!document.hasFocus()) { severed = true; return; }
            if (!severed && Date.now() - openedAt > 3000) stop(true);   // 열고 3초 안은 기다림
        }, 800);
    }

    function stop(already) {
        clearInterval(watch);
        watch = null;
        if (!already && win) { try { win.close(); } catch (e) {} }
        win = null;
        var was = cur;
        cur = null;
        /* 12-13 16:0x: 연결이 끊긴 창(KCRW 등)은 브라우저가 닫기를 막음 → [끄기]를 누르면 직접 닫으라고 4초 안내 */
        if (!already && severed && was) cutNote(was);
        severed = false;
        clearNow();
        box.classList.remove("rd-playing");
        /* PC (12-05 21:0x): 플레이어가 닫히면(창을 닫거나 [끄기]) 채널 목록을 10초 보여 줌 → 다른 채널을 안 고르면 졸라맨 */
        if (was && !isPhone()) { backId = was.id; openMenu(); armIdle(); }
        btn.title = T("인터넷 라디오 듣기 (방송사 공식 플레이어가 작은 창으로 열려요)", "Listen to US & UK radio (opens the station's official player in a small window)");
    }

    function play(s) {
        if (box.classList.contains("rd-phone")) {          // 폰: 같은 탭에서 방송사 페이지로 (뒤로 오면 채널 목록 → 10초 뒤 졸라맨)
            try { sessionStorage.setItem(BACK_KEY, JSON.stringify({ id: s.id, t: Date.now() })); } catch (e) {}
            /* 12-05 22:4x: 목록을 닫지 않음 → 방송사 페이지가 뜰 때까지 채널 화면 그대로 (졸라맨이 잠깐 보이지 않게) */
            clearTimeout(idleT); idleT = null;
            list.querySelectorAll(".rd-st").forEach(function (b) { b.classList.toggle("rd-cur", b.getAttribute("data-id") === s.id); });
            location.href = s.url;
            return;
        }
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

    function cutNote(s) {
        var p = document.createElement("div");
        p.className = "rd-panel";
        p.style.display = "flex";
        p.style.zIndex = "6";
        p.innerHTML = '<div style="font-size:10.5px;line-height:1.4">' +
            T("이 방송 창은 여기서 끌 수 없어요.<br>방송 창의 ✕를 눌러 닫아 주세요.", "This station's window can't be closed from here.<br>Please close it with its ✕.") + '</div>';
        box.appendChild(p);
        setTimeout(function () { p.remove(); }, 4000);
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
        if (box.classList.contains("rd-menu")) closeMenu(); else { openMenu(); armIdle(OPEN_IDLE_MS); }
    });
    xBtn.addEventListener("click", function (e) { e.stopPropagation(); closeMenu(); });
    list.addEventListener("click", function (e) {
        var b = e.target.closest(".rd-st");
        if (!b) return;
        var id = b.getAttribute("data-id");
        for (var i = 0; i < STATIONS.length; i++) if (STATIONS[i].id === id) play(STATIONS[i]);
    });
    now.querySelector(".rd-chg").addEventListener("click", function () { openMenu(); armIdle(OPEN_IDLE_MS); });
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

    /* ---------- 폰: 졸라맨 칸을 팁 계산기(영문)·우편번호(한국) 바로 아래에 (2026-12-05 20:4x 게임 아래 → 20:5x 이 자리) ----------
       PC처럼 졸라맨이 보이고, 오른쪽 위 [라디오]를 누르면 채널 목록.
       채널을 누르면 같은 탭에서 방송사 공식 페이지로 이동 (폰은 작은 창을 못 띄움 → ON AIR 화면 없음).
       채널을 바꾸려면 폰 '뒤로'로 와서 다시 [라디오] → 다른 채널. 칸은 원래 자리(.pst-col 안, 팁 계산기/우편번호 다음) 그대로 두고 폰에서 보이게만 함 */
    var MQ = "screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)";
    var mq = window.matchMedia ? window.matchMedia(MQ) : null;
    var pcss = document.createElement("style");
    pcss.id = "radio-phone-css";
    pcss.textContent = "@media " + MQ + "{" +
        ".ad-grid .pst-col>#spare-widget.rd-phone{display:block;flex:none;height:auto;aspect-ratio:3/2;min-height:0;margin-top:14px;border-radius:8px}" +
        "#spare-widget.rd-phone .rd-btn{top:calc((13% - 20px) / 2);right:8px;height:20px;padding:0 8px 0 9px;font-size:11.5px;gap:4px}" +   /* 12-11: 바깥 테두리와 안쪽 흰 선 사이 가운데 */
        "#spare-widget.rd-phone .rd-btn svg{width:13px;height:13px}" +
        "#spare-widget.rd-phone .rd-panel{padding:8px 8px;gap:7px}" +
        "#spare-widget.rd-phone .rd-list h3{font-size:12px}" +
        "#spare-widget.rd-phone .rd-grid{grid-template-columns:1fr 1fr;gap:6px}" +   /* 폰: 2열 × 3줄 */
        "#spare-widget.rd-phone .rd-st{padding:8px 8px;font-size:12.5px;border-radius:7px}" +
        "#spare-widget.rd-phone .rd-st small{font-size:10.5px}" +
        "#spare-widget.rd-phone .rd-x{top:calc((13% - 20px) / 2);width:20px;height:20px;font-size:15px;line-height:18px}}";
    document.head.appendChild(pcss);
    function isPhone() { return box.classList.contains("rd-phone"); }
    function place() {
        var on = !!(mq && mq.matches);
        if (on !== isPhone()) { closeMenu(); box.classList.toggle("rd-phone", on); }
        fit();
    }
    if (mq) { if (mq.addEventListener) mq.addEventListener("change", place); else if (mq.addListener) mq.addListener(place); }
    place();

    /* 폰: 방송사 페이지에서 '뒤로' 오면 졸라맨 대신 채널 목록(듣던 채널 표시) → 10초 동안 입력이 없으면 졸라맨 (12-05 21:0x, 21:12 5초→10초)
       페이지가 새로 열릴 때와, 폰 브라우저가 이전 화면을 그대로 되살릴 때(pageshow persisted) 둘 다 확인 */
    var IDLE_MS = 5000;    // 폰 '뒤로' 왔을 때 채널 목록을 보여 주는 시간 (12-05 21:12 5초 → 10초, 12-06 21:25 다시 5초)
    /* 12-06 21:2x: 라디오 단추(또는 듣는 중 '채널 변경')로 목록을 열었을 때도 아무 입력이 없으면 5초 뒤 닫힘 (졸라맨·듣는 화면으로).
       PC·폰 모두. 칸 안에서 마우스·손가락·키 입력이 있으면 5초를 다시 셈 */
    var OPEN_IDLE_MS = 5000;
    var idleDur = IDLE_MS;
    function armIdle(ms) {
        if (ms) idleDur = ms;
        clearTimeout(idleT);
        idleT = setTimeout(function () { idleT = null; closeMenu(); }, idleDur);
    }
    function checkBack() {
        var v = null;
        try { v = JSON.parse(sessionStorage.getItem(BACK_KEY)); sessionStorage.removeItem(BACK_KEY); } catch (e) { v = null; }
        if (!v || !v.id || !isPhone() || Date.now() - (v.t || 0) > 12 * 3600 * 1000) return;
        backId = v.id;
        openMenu();
        armIdle(IDLE_MS);
    }
    /* 12-13 14:5x: 듣는 중 채널 목록을 열고 5초 동안 입력이 없으면 이퀄라이저(ON AIR) 화면으로 돌아감.
       마우스를 칸 위에 올려 두고 살짝 움직이기만 해도 5초가 다시 세어져 목록이 안 닫히던 것 → mousemove는 입력으로 안 셈
       (누르기·손가락·키·휠만). 종료 버튼 → 졸라맨은 예전과 같음 */
    ["touchstart", "pointerdown", "keydown", "wheel"].forEach(function (ev) {   // 칸 안에서 누르기·손가락·키·휠 입력이 있으면 5초 다시 셈
        box.addEventListener(ev, function () { if (idleT) armIdle(); }, { passive: true });
    });
    window.addEventListener("pageshow", function (e) { if (e.persisted) checkBack(); });
    checkBack();

    /* 언어를 바꾸거나(한↔영) 새로고침해도 듣던 방송 이어 보이기 (2026-12-05 18:2x) — 단, 그 언어 홈의 방송일 때만
       - 같은 탭에서 열린 라디오 작은 창을 이름(wezRadio)으로 다시 찾음 (주소를 안 넘기면 그 창은 그대로)
       - 방송사 페이지는 우리 사이트와 주소가 달라 location을 못 읽음 → 읽히면(빈 새 창이 열린 것) 바로 닫음 */
    (function restore() {
        var saved = null;
        try { saved = JSON.parse(sessionStorage.getItem(NOW_KEY)); } catch (e) { saved = null; }
        if (!saved || !saved.id || isPhone()) return;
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
        showPlaying(s, true);   // 언어를 바꿔 돌아온 것 → 이미 소리 나는 중이라 "연결 중" 없이
    })();

    box._radio = { play: play, stop: stop, stations: STATIONS };   // (점검용)
})();
