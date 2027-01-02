window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */

(function () {
    "use strict";

    var panel = document.querySelector(".tree-panel");
    if (!panel) return;

    var MOBILE_CLOCK_WIDTH = 91;    // 폰에서 시계 너비(px) — 2026-11-28 밤 104→91 (붙인 시계 높이를 예전과 같게)
    var MOBILE_QUERY = "screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)";
    var CLOCK_WIDTH = 132;          // 홈페이지 안 시계 너비(px) — 2026-11-28 밤 150→132: 아날로그·디지털을 붙인 뒤에도 전체 높이가 예전(약 194px)과 같게. 크게 하려면 150
    var POPUP_W = 240, POPUP_H = 311; // 떠 있는 창 크기(px) - 시계 비율과 같게
    var VB_W = 578, VB_H = 801;      // 시계 그림 기준 크기 (비율 유지용) — 2026-12-18 스틸 시계: 가로 578 (예전 618)

    var NOTE_TEXT = "Everything will be fine...";  // 시계 옆 종이 칸 글씨 (fine 뒤에 바로 이어서 마침표 세 개) — 영문 홈
    /* 2026-12-12: 한국어 홈은 잠언 10:19 (개역개정) 붓글씨. 줄 끝 "..."은 펜으로 점 세 번 콕. ref = 끝에 작게 쓰는 장·절
       PC 칸(약 183×195)과 폰 칸(약 256×135)이 모양이 달라 줄 나누기를 따로 둬요 */
    var NOTE_KO = T(true, false);
    var NOTE_KO_FULL = "말이 많으면 허물을 면하기 어려우나 그 입술을 제어하는 자는 지혜가 있느니라 (잠언 10:19)";
    var NOTE_KO_PC = ["말이 많으면 허물을", "면하기 어려우나", "그 입술을 제어하는 자는", "지혜가 있느니라...", { ref: "잠언 10:19" }];
    var NOTE_KO_MOBILE = ["말이 많으면 허물을 면하기 어려우나", "그 입술을 제어하는 자는", "지혜가 있느니라...", { ref: "잠언 10:19" }];
    /* 2026-12-14: 연말 문구 — 한국어·영문 홈 모두 같은 영어 필기체(Allura). 줄 끝 "..."은 펜으로 점 세 번 콕
       예전으로 되돌리려면 NOTE_YE = false (한국어 홈은 잠언 10:19, 영문 홈은 Everything will be fine...) */
    var NOTE_YE = true;
    var NOTE_YE_FULL = "Grateful for this year, hopeful for the next...";
    var NOTE_YE_PC = ["Grateful", "for this year,", "hopeful", "for the next..."];
    var NOTE_YE_MOBILE = ["Grateful for this year,", "hopeful for the next..."];
    if (NOTE_YE) { NOTE_KO = true; NOTE_KO_FULL = NOTE_YE_FULL; NOTE_KO_PC = NOTE_YE_PC; NOTE_KO_MOBILE = NOTE_YE_MOBILE; }
    /* 2026-12-31: 새해 인사 — 한국어 홈만, 동해독도체 + 이모지. 영문 홈은 위 연말 문구(Allura) 그대로
       예전으로 되돌리려면 NOTE_NY = false (한국어 홈도 Grateful for this year…로) */
    var NOTE_NY = false;      // 2027-01-03: 한국어 홈도 아래 영어 필기체 인사로 (예전 값 T(true, false))
    var NOTE_NY_FULL = "올해 정말 수고 많으셨습니다. 새해 복 많이 받으세요👍🙏🥳🥂";
    var NOTE_NY_PC = ["올해 정말", "수고 많으셨습니다.", "새해 복 많이", "받으세요👍🙏🥳🥂"];
    var NOTE_NY_MOBILE = ["올해 정말 수고 많으셨습니다.", "새해 복 많이 받으세요👍🙏🥳🥂"];
    /* 새해 인사 (열어 둔 페이지도 다음 쓰기 때 저절로 바뀜). 한국어 홈은 한국 시각 2027-01-01 0시부터,
       영문 홈은 미국 동부 시각 1월 1일 0시(한국 오후 2시)부터 필기체 Allura. 끄려면 NOTE_NY2 = false */
    var NOTE_NY2 = true;
    var NOTE_NY2_AT = T(Date.UTC(2026, 11, 31, 15, 0, 0), Date.UTC(2027, 0, 1, 5, 0, 0));
    /* 2027-01-03 사용자: 한국어·영문 홈 모두 같은 필기체 인사. 글씨체는 NOTE_FONT (구글 글꼴 이름) */
    var NOTE_FONT = "Pinyon Script";
    var NOTE_NY2_FULL = "Wishing you a happy, wonderful, new year~";
    var NOTE_NY2_PC = ["Wishing you", "a happy,", "wonderful,", "new year~"];
    var NOTE_NY2_MOBILE = ["Wishing you a happy,", "wonderful,", "new year~"];
    function isNY2() { return NOTE_NY2 && (NOTE_NY || NOTE_YE) && Date.now() >= NOTE_NY2_AT; }
    if (NOTE_NY) { NOTE_YE = false; NOTE_KO = true; NOTE_KO_FULL = NOTE_NY_FULL; NOTE_KO_PC = NOTE_NY_PC; NOTE_KO_MOBILE = NOTE_NY_MOBILE; }
    var NOTE_HOLD = 8;                          // 다 쓴 뒤 다시 쓰기까지 기다리는 시간(초) - PC (2026-12-31 20:43 사용자: 5 → 8)
    var NOTE_HOLD_MOBILE = 8;                   // 같은 시간 - 폰

    var NS = "http://www.w3.org/2000/svg";
    var CYAN = "#3fd4ff";
    var DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    var MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

    var NOTE_PAPER = new URL("note-paper.webp?v=3", document.baseURI).href;   // 종이 칸 바탕 그림

    /* 2026-11-28: 시계를 아날로그(동그란 시계)와 디지털(숫자 판) 두 조각으로 나눔
       - 둘 사이에 틈(DC_GAP)을 두고, 디지털 숫자를 크게
       - 각각 따로 끌어서 옮기기 / 브라우저 창 밖으로 끌면 따로 떠 있는 창으로 (다른 모니터까지)
       - 둘 사이 틈의 작은 손잡이(⋯)를 끌면 둘이 같이 움직이고, 더블클릭하면 같이 떠요 */
    var DIG_VB_H = 237;                      // 디지털 판 그림 기준 높이 (가로 VB_W = 578) — 2026-12-18 스틸 시계
    var DC_GAP = 0, DC_GAP_MOBILE = 0;       // 아날로그와 디지털 사이 틈(px) — 2026-11-28 밤: 붙임(대신 테두리 선으로 구분)
    var ANA_VW = 578, ANA_VH = 592;          // 아날로그 그림 크기 — 2026-12-18 스틸 시계 (clock-steel-face.webp)
    var CLOCK_H_RATIO = ANA_VH / ANA_VW + DIG_VB_H / VB_W;   // 시계 전체 높이 ÷ 가로

    /* ---------- 스타일 ---------- */
    var style = document.createElement("style");
    style.textContent = [
        ".tree-panel { --dc-w: " + CLOCK_WIDTH + "px; --dc-h: calc(var(--dc-w) * " + CLOCK_H_RATIO + "); --dc-gap: " + DC_GAP + "px; --dc-dig-h: calc(var(--dc-w) * " + (DIG_VB_H / VB_W) + "); }",
        /* 시계 줄이 위, 사진이 아래 */
        ".tree-panel img { top: calc(var(--dc-h) + 12px) !important; height: calc(100% - var(--dc-h) - 12px) !important; }",
        ".dc-home { position: absolute; top: 0; left: 0; right: 24px; height: var(--dc-h); display: flex; gap: 10px; }",
        ".dc-slot { position: relative; flex: none; width: var(--dc-w); height: var(--dc-h); display: flex; flex-direction: column; align-items: center; }",
        ".dc-box { position: relative; flex: none; display: flex; justify-content: center; }",
        ".dc-box-ana { width: 100%; height: calc(var(--dc-h) - var(--dc-dig-h) - var(--dc-gap)); }",
        ".dc-box-dig { width: 100%; height: var(--dc-dig-h); }",
        ".dc-wrap { cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: none; }",
        ".dc-box-ana > .dc-ana { width: 100%; }",
        /* 두 판의 테두리: 은색 선이 잘 보이게 (붙어 있어도 두 판으로 나뉘어 보이게) */
        ".dc-ana { border-radius: 5.7% 5.7% 0 0 / 5.6% 5.6% 0 0; }",
        ".dc-dig { border-radius: 0 0 5.7% 5.7% / 0 0 14% 14%; }",
        /* 2026-12-18: 스틸 시계는 그림에 쇠 테두리가 있어서 은색 선 없음 */
        ".dc-box-dig > .dc-dig { width: 100%; }",
        ".dc-svg { display: block; width: 100%; height: auto; }",
        ".dc-slot { filter: drop-shadow(0 3px 6px rgba(0,0,0,.35)); }",
        ".dc-wrap.dc-float { filter: drop-shadow(0 3px 6px rgba(0,0,0,.35)); }",
        ".dc-wrap.dc-float { position: fixed; z-index: 2147483000; }",
        ".dc-wrap.dc-float.dc-ana:not(.dc-moved) { right: 16px; bottom: 140px; width: 150px; }",
        ".dc-wrap.dc-float.dc-dig:not(.dc-moved) { right: 16px; bottom: 16px; width: 220px; }",
        /* 둘 사이 손잡이: 끌면 같이 옮기기, 더블클릭하면 같이 띄우기 */
        /* 두 판이 붙은 줄 위에 얹힌 작은 손잡이 (마우스를 대면 보여요) */
        ".dc-grip { position: absolute; left: 25%; width: 50%; height: 12px; top: calc(var(--dc-h) - var(--dc-dig-h) - 6px); z-index: 2; display: flex; align-items: center; justify-content: center; cursor: grab; touch-action: none; }",
        ".dc-grip::before { content: ''; width: 34px; height: 6px; border-radius: 3px; background: #dfe3ea; box-shadow: 0 0 0 1px rgba(0,0,0,.5); opacity: 0; transition: opacity .2s, background .2s, width .2s; }",
        ".dc-slot:hover .dc-grip::before { opacity: .9; }",
        ".dc-grip:hover::before { opacity: 1; background: #b9b6ff; width: 46px; }",
        ".dc-home.dc-split .dc-grip { visibility: hidden; }",
        /* 떠나간 자리: 점선 칸 + 작은 안내 (누르면 돌아와요) */
        ".dc-ph { display: none; position: absolute; inset: 0; box-sizing: border-box; border: 1px dashed #bbb; border-radius: 8px; padding: 4px; align-items: center; justify-content: center; text-align: center; font-size: 10px; line-height: 1.35; color: #888; cursor: pointer; overflow: hidden; }",
        ".dc-box.dc-away .dc-ph { display: flex; }",
        /* 2026-11-23: 마우스로 끌어서 옮기기 — 끄는 동안 주먹 커서, 글자 선택 막기 */
        "html.dc-dragging, html.dc-dragging * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }",
        /* 시계 옆 종이 칸: 낡은 종이(note-paper.webp, 원본 paper.webp) 위에 깃털 펜으로 쓰는 필기체 글씨 */
        ".dc-note { position: relative; flex: 1 1 auto; min-width: 0; background: #3a2617 url('" + NOTE_PAPER + "') center / cover no-repeat; overflow: hidden; container-type: inline-size; }",
        ".dc-note-text { position: absolute; left: 0; right: 0; top: 0; margin: 0; padding: 13% 6px 0 13%;",
        "    color: #2a1a0c; text-shadow: 0 0 1px rgba(42,26,12,.35); font: 400 min(28px, 17cqw)/1.05 'Great Vibes', 'Segoe Script', 'Brush Script MT', cursive; }",
        /* 2026-12-12 한국어 홈: 붓글씨(나눔 붓) 작게, 줄 간격 촘촘, 끝에 장·절은 더 작게 */
        ".dc-note-text.dc-ko { font: 400 min(20px, 11cqw)/1.12 'Nanum Brush Script', 'Gaegu', cursive; padding: 9% 4px 0 8%; }",
        ".dc-note-text.dc-ko .dc-line { padding-bottom: 2px; }",
        ".dc-note-text.dc-ko .dc-ref { font-size: 0.8em; margin: 0.1em 0 0 0.6em; color: #4a2e16; }",
        ".dc-mobile .dc-note-text.dc-ko { font-size: min(18px, 7cqw); line-height: 1.12; padding: 8% 4px 0 10%; }",
        /* 2026-12-14 연말 문구: 영어 필기체 Allura (PC 4줄, 폰 2줄) */
        ".dc-note-text.dc-ye { font: 400 min(27px, 15cqw)/1.12 '" + NOTE_FONT + "', 'Segoe Script', 'Brush Script MT', cursive; padding: 8% 4px 0 9%; }",
        ".dc-mobile .dc-note-text.dc-ye { font-size: min(28px, 11cqw); line-height: 1.2; padding: 7% 4px 0 9%; }",
        /* 2026-12-31 새해 인사: 동해독도체 (PC 4줄, 폰 2줄), 이모지는 조금 작게 */
        ".dc-note-text.dc-ny { font: 400 min(26px, 13.9cqw)/1.08 'East Sea Dokdo', 'Nanum Brush Script', 'Gaegu', cursive; padding: 6% 4px 0 9%; }",
        ".dc-note-text.dc-ny .dc-line { padding-bottom: 2px; }",
        ".dc-mobile .dc-note-text.dc-ny { font-size: min(25px, 9.2cqw); line-height: 1.3; padding: 7% 4px 0 9%; }",
        ".dc-note-text.dc-ny.dc-ny2 { font-size: min(32px, 17.5cqw); line-height: 1.15; padding-top: 9%; }",
        ".dc-mobile .dc-note-text.dc-ny.dc-ny2 { font-size: min(30px, 11.2cqw); line-height: 1.2; }",
        ".dc-ny2 .dc-emo { font-size: 0.75em; margin-left: 0; }",
        ".dc-note-text.dc-ye.dc-nye { font-size: min(33.5px, 17.7cqw); line-height: min(35.5px, 18.9cqw); padding: 5.5% 0 0 9%; -webkit-text-stroke: .3px currentColor; }",   /* 2027-01-03 새해 인사(한·영 같은 크기). 가는 글씨라 획을 살짝 굵게 */
        ".dc-mobile .dc-note-text.dc-ye.dc-nye { font-size: min(29px, 9.9cqw); line-height: 31px; padding: 6px 0 0 10%; }",
        ".dc-tld { display: inline-block; position: relative; width: .62em; height: 0; line-height: 0; } .dc-tld svg { position: absolute; left: .05em; bottom: .1em; width: .56em; height: .24em; fill: currentColor; overflow: visible; }",
        ".dc-nye .dc-line { padding-top: 6px; padding-bottom: 8px; margin-top: -6px; margin-bottom: -8px; }",   /* 위아래로 긴 획이 잘리지 않게 */
        ".dc-emo { font-size: 0.62em; margin-left: 1px; }",
        ".dc-line { font: inherit; display: block; width: max-content; padding: 0 8px 4px 2px; margin-left: -2px; clip-path: inset(0 100% 0 0); }",
        ".dc-quill { position: absolute; left: 0; top: 0; width: 34px; height: 48px; pointer-events: none; opacity: 0;",
        "    transform-origin: 0 100%; filter: drop-shadow(1px 2px 1.5px rgba(0,0,0,.35)); transition: opacity .4s; }",
        ".dc-note-text.dc-fade { transition: opacity .3s; opacity: 0; }",
        ".dc-dot { opacity: 0; transition: opacity .1s; }",
        /* 펜을 잉크병에서 들어 올릴 때 떨어지는 잉크 한 방울 */
        ".dc-ink-drop { position: absolute; left: 0; top: 0; width: 3px; height: 4px; margin: -1px 0 0 -1.5px; border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%;",
        "    background: #1a120a; pointer-events: none; opacity: 0; }",
        ".dc-ink-drop.fall { animation: dcDrop .42s ease-in forwards; }",
        "@keyframes dcDrop { 0% { opacity: 1; transform: translateY(0) scaleY(1); } 80% { opacity: 1; transform: translateY(var(--fall, 12px)) scaleY(1.5); } 100% { opacity: 0; transform: translateY(var(--fall, 12px)) scaleY(1.5); } }",
        ".dc-dot.on { opacity: 1; }",
        /* 폰: 제목(밑줄) 아래에 시계와 종이 칸을 작게 나란히 (다른 위젯에는 영향 없음) */
        ".dc-mobile { --dc-w: " + MOBILE_CLOCK_WIDTH + "px; --dc-h: calc(var(--dc-w) * " + CLOCK_H_RATIO + "); --dc-gap: " + DC_GAP_MOBILE + "px; --dc-dig-h: calc(var(--dc-w) * " + (DIG_VB_H / VB_W) + "); margin: 0 0 20px; position: relative; z-index: 1; }",
        ".dc-mobile .dc-home { position: relative; right: auto; width: 100%; gap: 8px; }",
        ".dc-mobile .dc-grip { visibility: hidden; }",
        ".dc-mobile .dc-wrap { cursor: default; touch-action: auto; }",   /* 2026-12-04: 폰은 시계 고정 (끌기·띄우기 없음) */
        ".dc-mobile .dc-ph { font-size: 8px; line-height: 1.25; padding: 2px; }",
        ".dc-mobile .dc-note-text { font-size: min(21px, 13cqw); padding: 8% 5px 0 12%; }"
    ].join("\n");
    document.head.appendChild(style);

    /* ---------- SVG 도우미 ---------- */
    function el(name, attrs, parent) {
        var n = document.createElementNS(NS, name);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
    }
    function grad(defs, id, type, stops, attrs) {
        var g = el(type, Object.assign({ id: id }, attrs || {}), defs);
        stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, g); });
        return g;
    }
    function glowFilter(defs, id) {
        var f = el("filter", { id: id, x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs);
        el("feGaussianBlur", { stdDeviation: "1.8", result: "b" }, f);
        var m = el("feMerge", {}, f);
        el("feMergeNode", { in: "b" }, m);
        el("feMergeNode", { in: "SourceGraphic" }, m);
    }

    /* ---------- 2026-12-18: 스틸·그레이 시계 (사용자가 보낸 그림 그대로) ----------
       clock-steel-face.webp = 그림의 아날로그 부분(바늘·날짜 숫자는 지움), clock-steel-dig.webp = 디지털 부분(숫자 지움)
       그 위에 바늘·날짜·숫자만 SVG로 그려서 움직여요. 예전 남청 시계로 되돌리려면 clock.before-steel.js
       각 SVG는 자기 안에 defs를 따로 가져요 (따로 떠 있는 창으로 옮겨 가도 그림이 깨지지 않게) */
    var FACE_URL = new URL("clock-steel-face.webp", document.baseURI).href;
    var DIG_URL = new URL("clock-steel-dig.webp", document.baseURI).href;
    var CX = 289.5, CY = 293;               // 다이얼 중심 (그림 좌표)
    var anaSvg = el("svg", { viewBox: "0 0 " + ANA_VW + " " + ANA_VH, class: "dc-svg", role: "img", "aria-label": T("아날로그 시계", "Analog clock") });
    var aDefs = el("defs", {}, anaSvg);
    grad(aDefs, "dcSilver", "linearGradient", [["0", "#ffffff"], ["0.45", "#e4e7eb"], ["0.55", "#a9afb7"], ["1", "#d3d7dc"]], { x1: "0", y1: "0", x2: "1", y2: "0" });
    var hshadow = el("filter", { id: "dcHandShadow", x: "-40%", y: "-40%", width: "180%", height: "180%" }, aDefs);
    el("feDropShadow", { dx: "2.5", dy: "4", stdDeviation: "2.5", "flood-opacity": "0.45" }, hshadow);
    el("image", { href: FACE_URL, x: 0, y: 0, width: ANA_VW, height: ANA_VH }, anaSvg);

    // 날짜 창 (흰 창은 그림에 있고, 숫자만)
    var dateWin = el("text", { x: 431, y: 297.5, "font-size": 21, "font-weight": "600", fill: "#1e2124", "text-anchor": "middle", "dominant-baseline": "central", style: "font-family: Montserrat, Arial, sans-serif; font-weight: 600" }, anaSvg);

    // 바늘: 은색 막대 + 가운데 홈 (그림과 같은 모양)
    function hand(points, groove) {
        var g = el("g", { filter: "url(#dcHandShadow)" }, anaSvg);
        var t = "translate(" + CX + " " + CY + ")";
        el("polygon", { points: points, fill: "url(#dcSilver)", stroke: "#7d838b", "stroke-width": 1, "stroke-linejoin": "round", transform: t }, g);
        el("line", { x1: 0, y1: groove[0], x2: 0, y2: groove[1], stroke: "#5b6067", "stroke-width": 2.2, "stroke-linecap": "round", transform: t }, g);
        return g;
    }
    var hourHand = hand("0,-126 10,-108 8.5,22 -8.5,22 -10,-108", [-110, 6]);
    var minHand = hand("0,-186 7.5,-170 6.5,26 -6.5,26 -7.5,-170", [-172, 8]);
    /* 2026-12-18 10:0x: 초침이 안 보이던 것 고침 — 세로 선 하나는 그림자 필터 범위가 0이라 사라졌음 → 폭 있는 모양으로.
       그림처럼 진한 파랑, 작은 시계에서도 뚜렷하게 굵게 */
    var SEC_C = "#1747b5";
    var secHand = el("g", { filter: "url(#dcHandShadow)" }, anaSvg);
    var secParts = [   // 2026-12-19: 낮(9시~15시 전)엔 연두, 그 밖엔 파랑 — update()에서 바꿈
        el("polygon", { points: [CX - 3.2, CY + 62, CX + 3.2, CY + 62, CX + 2.2, CY - 196, CX - 2.2, CY - 196].join(" "), fill: SEC_C, stroke: "#0f327f", "stroke-width": 0.8, "stroke-linejoin": "round" }, secHand),
        el("rect", { x: CX - 5.5, y: CY + 26, width: 11, height: 40, rx: 4, fill: SEC_C, stroke: "#0f327f", "stroke-width": 0.8 }, secHand)
    ];
    var secCap = el("circle", { cx: CX, cy: CY, r: 10, fill: SEC_C, stroke: "#c9ced5", "stroke-width": 1.8 }, anaSvg);
    var SEC_DAY = "#84cc16", SEC_DAY_LINE = "#4d7c0f", secDay = null;   // 23:2x 밝은 연두 (사용자 선택 A, 라임에서 바꿈)
    var SEC_TEST_DAY = "2026-12-19";   // 시험: 이날은 오후 3시 뒤(자정까지)도 라임 — 다음 날부터는 저절로 9시~15시만
    function secColor(h24, now) {
        var ymd = now ? now.getFullYear() + "-" + ("0" + (now.getMonth() + 1)).slice(-2) + "-" + ("0" + now.getDate()).slice(-2) : "";
        var day = (h24 >= 9 && h24 < 15) || (ymd === SEC_TEST_DAY && h24 >= 9);
        if (day === secDay) return;
        secDay = day;
        secParts.forEach(function (p) { p.setAttribute("fill", day ? SEC_DAY : SEC_C); p.setAttribute("stroke", day ? SEC_DAY_LINE : "#0f327f"); });
        secCap.setAttribute("fill", day ? SEC_DAY : SEC_C);
    }
    el("circle", { cx: CX, cy: CY, r: 2.6, fill: "#e3e9f5" }, anaSvg);

    /* ---------- 디지털 판 (그림의 검은 유리 화면 + 하늘색 숫자) ---------- */
    var DIG_C = "#86e2ff";
    var digSvg = el("svg", { viewBox: "0 0 " + VB_W + " " + DIG_VB_H, class: "dc-svg", role: "img", "aria-label": T("디지털 시계", "Digital clock") });
    var dDefs = el("defs", {}, digSvg);
    var dg = el("filter", { id: "dcGlow", x: "-20%", y: "-40%", width: "140%", height: "180%" }, dDefs);
    el("feGaussianBlur", { stdDeviation: "3.2", result: "b" }, dg);
    var dgm = el("feMerge", {}, dg);
    el("feMergeNode", { in: "b" }, dgm);
    el("feMergeNode", { in: "SourceGraphic" }, dgm);
    el("image", { href: DIG_URL, x: 0, y: 0, width: VB_W, height: DIG_VB_H }, digSvg);
    var digG = el("g", { filter: "url(#dcGlow)", fill: DIG_C, "font-family": "Montserrat, Arial, sans-serif", "font-weight": "600" }, digSvg);
    // 시:분:초는 오른쪽 끝을 맞춰서(숫자 폭이 바뀌어도 AM/PM이 안 움직이게)
    /* 2026-12-18 10:0x: 그림처럼 굵게, 화면을 꽉 채우게 (시:분:초 + AM/PM 한 줄을 가운데로, 요일·날짜·연도 크게) */
    var DIG_MID = 289, DIG_MAXW = 492;      // 검은 화면 가운데·쓸 수 있는 폭 (화면 x 36~541)
    // 2026-12-18 10:0x: 그림과 같은 기울기 (그림의 숫자 1 줄기로 잼: 8.6°), 기준선(y 133)은 그대로. 숫자 1은 그림처럼 받침 없는 모양(고정폭 숫자 안 씀)
    var DIG_SKEW = 8.6;
    // 2026-12-18 19:2x: 시:분:초·AM/PM 5% 작게(104→98.8, 38→36.1), 요일·날짜·연도 5% 크게(40→42)
    var digTimeG = el("g", { transform: "translate(0 133) skewX(" + (-DIG_SKEW) + ") translate(0 -133)" }, digG);
    var timeTxt = el("text", { x: 60, y: 133, "font-size": 98.8, "letter-spacing": -1, style: "font-family: Montserrat, Arial, sans-serif; font-weight: 700" }, digTimeG);   // 글꼴은 style로 (사이트 CSS가 글꼴 속성을 덮어써서)
    var ampm = el("text", { x: 470, y: 132, "font-size": 36.1, style: "font-family: Montserrat, Arial, sans-serif; font-weight: 700" }, digG);   // AM/PM은 그림처럼 똑바로
    var dateLine = el("text", { x: DIG_MID, y: 188, "font-size": 42, "text-anchor": "middle", "letter-spacing": 1.5, style: "font-family: Montserrat, Arial, sans-serif; font-weight: 700" }, digG);
    function fitDigital() {   // 글자 실제 폭을 재서 가운데로, 넘치면 줄임
        var tw = 0, aw = 0, dw = 0;
        try { tw = timeTxt.getComputedTextLength(); aw = ampm.getComputedTextLength(); dw = dateLine.getComputedTextLength(); } catch (e) {}
        if (!tw) { tw = timeTxt.textContent.length * 62; aw = 80; }
        var gap = 8, total = tw + gap + aw, k = total > DIG_MAXW ? DIG_MAXW / total : 1;
        var x0 = DIG_MID - total * k / 2 - 5;   // 기울이면 윗부분이 오른쪽으로 가서 조금 왼쪽으로
        timeTxt.setAttribute("transform", k < 1 ? "translate(" + x0 + " 0) scale(" + k + " 1) translate(" + -x0 + " 0)" : "");
        timeTxt.setAttribute("x", x0);
        ampm.setAttribute("x", x0 + (tw + gap) * k);
        ampm.setAttribute("transform", k < 1 ? "translate(" + (x0 + (tw + gap) * k) + " 0) scale(" + k + " 1) translate(" + -(x0 + (tw + gap) * k) + " 0)" : "");
        dateLine.setAttribute("transform", dw > DIG_MAXW ? "translate(" + DIG_MID + " 0) scale(" + (DIG_MAXW / dw) + " 1) translate(" + -DIG_MID + " 0)" : "");
    }
    var digits = [];

    // 아주 작은 안내 문구 (디지털 판 맨 아래 쇠 테두리 위)
    var CAN_PIP = "documentPictureInPicture" in window;
    var HINT_HOME = CAN_PIP ? T("끌어서 옮기기 · 창 밖으로 끌면 따로 떠요", "Drag to move · drag outside to pop out")
                            : T("끌어서 옮기기 · 더블클릭: 따로 띄우기", "Drag to move · Double-click: pop out");
    var HINT_AWAY = T("끌어서 옮기기 · 더블클릭: 원래대로", "Drag to move · Double-click: restore");
    var HINT_WIN = T("더블클릭: 원래대로", "Double-click: restore");
    var hint = el("text", { x: VB_W / 2, y: 223, "font-size": 13, fill: "rgba(255,255,255,0.62)", "text-anchor": "middle", "font-family": "'Malgun Gothic', sans-serif" }, digSvg);
    hint.textContent = HINT_HOME;

    /* ---------- 화면에 넣기 ---------- */
    var home = document.createElement("div");
    home.className = "dc-home";
    var slot = document.createElement("div");
    slot.className = "dc-slot";
    function makePiece(key, svgEl, title, phText) {
        var box = document.createElement("div");
        box.className = "dc-box dc-box-" + key;
        var wrap = document.createElement("div");
        wrap.className = "dc-wrap dc-" + key;
        wrap.title = title;
        wrap.appendChild(svgEl);
        var ph = document.createElement("div");
        ph.className = "dc-ph";
        ph.textContent = phText;
        box.appendChild(wrap);
        box.appendChild(ph);
        return { key: key, box: box, wrap: wrap, ph: ph, phText: phText, win: null };
    }
    var ANA = makePiece("ana", anaSvg,
        T("끌어서 옮기기 · 더블클릭: 따로 띄우기", "Drag to move · Double-click: pop out"),
        T("시계가 다른 곳에 있어요. 누르면 돌아와요", "The clock is elsewhere. Click to bring it back"));
    var DIG = makePiece("dig", digSvg,
        T("끌어서 옮기기 · 더블클릭: 따로 띄우기", "Drag to move · Double-click: pop out"),
        T("숫자 시계가 다른 곳에 있어요. 누르면 돌아와요", "The digital clock is elsewhere. Click to bring it back"));
    var PIECES = [ANA, DIG];
    var grip = document.createElement("div");
    grip.className = "dc-grip";
    grip.title = T("끌면 둘 다 같이 옮겨요 · 더블클릭: 같이 띄우기", "Drag to move both · Double-click: pop out both");
    slot.appendChild(ANA.box);
    slot.appendChild(grip);
    slot.appendChild(DIG.box);
    home.appendChild(slot);

    var note = document.createElement("div");
    note.className = "dc-note";
    var noteText = document.createElement("p");
    noteText.className = "dc-note-text";
    noteText.setAttribute("aria-label", NOTE_KO ? NOTE_KO_FULL : NOTE_TEXT);
    if (NOTE_KO) noteText.classList.add("dc-ko");
    if (NOTE_YE) noteText.classList.add("dc-ye");
    if (NOTE_NY) noteText.classList.add("dc-ny");
    noteText.setAttribute("role", "img");
    note.appendChild(noteText);
    home.appendChild(note);
    panel.appendChild(home);

    /* 폰에서는 왼쪽 칸이 숨겨지므로, 시계 줄을 제목(밑줄) 바로 아래로 옮겨요 */
    var mobileBox = document.createElement("div");
    mobileBox.className = "dc-mobile";
    var mq = window.matchMedia(MOBILE_QUERY);
    function placeHome() {
        if (mq.matches) {
            if (!mobileBox.parentNode) {
                var banner = document.querySelector(".site-header") || document.querySelector(".main-banner");   // "Testing..." 제목과 밑줄 바로 아래
                if (banner && banner.parentNode) banner.parentNode.insertBefore(mobileBox, banner.nextSibling);
                else document.body.insertBefore(mobileBox, document.body.firstChild);
            }
            mobileBox.appendChild(home);
        } else {
            panel.appendChild(home);
            if (mobileBox.parentNode) mobileBox.parentNode.removeChild(mobileBox);
        }
    }
    placeHome();
    if (mq.addEventListener) mq.addEventListener("change", placeHome); else mq.addListener(placeHome);

    /* ---------- 종이 칸 글씨: 깃털 펜으로 위에서부터 한 줄씩 ---------- */
    (function writeNote() {
        var FONT_FAMILY = NOTE_NY ? "East+Sea+Dokdo" : NOTE_YE ? NOTE_FONT.replace(/ /g, "+") : NOTE_KO ? "Nanum+Brush+Script" : "Great+Vibes";   // 2026-12-12: 한국어 홈은 붓글씨, 12-14: 연말 영어 필기체
        if (!document.querySelector('link[href*="' + FONT_FAMILY + '"]')) {
            var fl = document.createElement("link");
            fl.rel = "stylesheet";
            fl.href = "https://fonts.googleapis.com/css2?family=" + FONT_FAMILY + "&display=swap";
            document.head.appendChild(fl);
        }
        /* 한 줄씩. 끝에 점이 여러 개 있으면(fine..., 있느니라...) 점은 따로 하나씩 찍어요.
           영문 홈은 한 단어씩 한 줄, 한국어 홈은 NOTE_KO_PC / NOTE_KO_MOBILE (칸 모양이 바뀌면 다음 쓰기 때 다시 만듦) */
        var lines = [], linesKey = "";
        function linesFor() { if (isNY2()) return window.matchMedia(MOBILE_QUERY).matches ? NOTE_NY2_MOBILE : NOTE_NY2_PC; return NOTE_KO ? (window.matchMedia(MOBILE_QUERY).matches ? NOTE_KO_MOBILE : NOTE_KO_PC) : NOTE_TEXT.split(" "); }
        function buildLines() {
            var src = linesFor(), key = src === NOTE_NY2_PC ? "pc2" : src === NOTE_NY2_MOBILE ? "m2" : NOTE_KO ? (src === NOTE_KO_MOBILE ? "m" : "pc") : "en";
            if (key === linesKey && lines.length) return;
            linesKey = key;
            noteText.textContent = "";
            if (isNY2()) { noteText.classList.add(NOTE_NY ? "dc-ny2" : "dc-nye"); noteText.setAttribute("aria-label", NOTE_NY2_FULL); }
            lines = src.map(function (w) {
                var isRef = typeof w === "object";
                if (isRef) w = w.ref;
                var sp = document.createElement("span");
                sp.className = "dc-line" + (isRef ? " dc-ref" : "");
                var emo = NOTE_NY ? /^([^👍🙏🥳🥂🍻]*)([👍🙏🥳🥂🍻]+)$/u.exec(w) : null;   // 줄 끝 이모지는 따로 (조금 작게)
                if (emo) w = emo[1];
                var tld = isNY2() && !NOTE_NY ? /^(.*?)(~+)$/.exec(w) : null;   // 필기체 물결(~)은 작고 높이 떠서, 키우고 가운데로 내림
                if (tld) w = tld[1];
                var m = /^(.*?)(\.{2,})$/.exec(w);
                var word = document.createTextNode(m ? m[1] : w);
                sp.appendChild(word);
                var dots = [];
                if (m) {
                    for (var k = 0; k < m[2].length; k++) {
                        var dt = document.createElement("span");
                        dt.className = "dc-dot";
                        dt.textContent = ".";
                        sp.appendChild(dt);
                        dots.push(dt);
                    }
                }
                if (tld) {
                    var tl = document.createElement("span");
                    tl.className = "dc-tld";
                    tl.innerHTML = '<svg viewBox="0 0 40 16" aria-hidden="true"><path d="M2 11 C7 2, 13 2, 19 8 S 31 14, 38 4 C 32 11, 27 10.5, 20 6 S 8 3.5, 2 11Z"/></svg>';      // 펜으로 그은 물결 (글꼴의 ~는 기기마다 달라서)
                    sp.appendChild(tl);
                }
                if (emo) {
                    var em = document.createElement("span");
                    em.className = "dc-emo";
                    em.textContent = emo[2];
                    sp.appendChild(em);
                }
                noteText.appendChild(sp);
                return { el: sp, word: word, dots: dots };
            });
        }
        buildLines();
        var quill = document.createElementNS(NS, "svg");
        quill.setAttribute("class", "dc-quill");
        quill.setAttribute("viewBox", "0 0 34 48");
        quill.setAttribute("aria-hidden", "true");
        quill.innerHTML =
            '<path d="M3 46 C 9 33, 18 17, 33 1 C 27 14, 22 26, 8 41 Z" fill="#fbf7ee"/>' +
            '<path d="M6 42 C 8 30, 16 15, 33 1 C 22 11, 13 24, 9 37 Z" fill="#e6dfcf"/>' +
            '<path d="M14 31 l-4 -2 M18 25 l-4 -2 M22 19 l-4 -2 M26 13 l-3 -2 M17 30 l2 -4 M21 24 l2 -4 M25 18 l2 -4" stroke="#cfc6b2" stroke-width=".7" stroke-linecap="round"/>' +
            '<path d="M1 47.5 L 33 1" stroke="#b9ab8e" stroke-width="1.1" stroke-linecap="round"/>' +
            '<path d="M0.5 48 L 2 43.5 L 5 45 Z" fill="#2a2a2a"/>';
        note.appendChild(quill);

        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) {
            lines.forEach(function (l) { l.el.style.clipPath = "none"; l.dots.forEach(function (d) { d.classList.add("on"); }); });
            return;
        }

        var SPEED = NOTE_KO ? 62 : 55;  // 글씨 쓰는 속도 (px/초) — 한국어 붓글씨는 글이 길어 조금 빠르게
        var DOT_WAIT = 1000;            // 마지막 글자(fine의 e)를 쓰고 첫 점까지 (ms)
        var DOT_GAP = 500;              // 점과 점 사이 (ms)
        var INK_DIP = true;             // 쓰기 전에 잉크병에 펜 적시기 (false면 바로 쓰기)
        var PAPER_W = 600, PAPER_H = 550;          // note-paper.webp 크기
        var INK_PX = 495, INK_PY = 410, INK_R = 22; // 그림 속 잉크병 입구 가운데·반지름 (그림 px)
        var pen = { x: 0, y: 0 };
        function penAt(x, y, t) {
            pen.x = x; pen.y = y;
            quill.style.transform = "translate(" + x + "px," + (y - 48) + "px) rotate(" + (Math.sin(t / 90) * 4) + "deg)";
        }
        function rel(r) { var nr = note.getBoundingClientRect(); return { left: r.left - nr.left, top: r.top - nr.top, width: r.width, height: r.height }; }
        // 단어(점 빼고)가 끝나는 위치 (줄 왼쪽 기준 px)
        function wordEnd(item) {
            var lr = item.el.getBoundingClientRect();
            if (!item.dots.length || !document.createRange) return lr.width;
            var r = document.createRange();
            r.selectNodeContents(item.word);
            return r.getBoundingClientRect().right - lr.left + 2;
        }
        function writeLine(i, done) {
            if (i >= lines.length) { done(); return; }
            var item = lines[i], line = item.el;
            var W = line.getBoundingClientRect().width || 60, end = wordEnd(item);
            var dur = Math.max(500, end / SPEED * 1000), start = null;
            function frame(t) {
                if (start === null) start = t;
                var p = Math.min(1, (t - start) / dur);
                line.style.clipPath = "inset(0 " + Math.max(0, W - p * end).toFixed(1) + "px 0 0)";
                var lr = rel(line.getBoundingClientRect());
                penAt(lr.left + 2 + p * (end - 10), lr.top + lr.height * 0.62 + Math.sin(t / 55) * 3.5, t);
                if (p < 1) { requestAnimationFrame(frame); return; }
                if (item.dots.length) {
                    line.style.clipPath = "none";        // 점은 아직 안 보여요 (투명)
                    writeDots(item, function () { setTimeout(function () { writeLine(i + 1, done); }, 260); });
                } else {
                    setTimeout(function () { writeLine(i + 1, done); }, 260);   // 다음 줄로
                }
            }
            requestAnimationFrame(frame);
        }
        // 펜을 점 자리로 살짝 옮겨서 콕 찍어요: e를 쓰고 1초, 1.5초, 2초 뒤에 점이 하나씩 생겨요
        function writeDots(item, done) {
            var MOVE = 180;
            item.dots.forEach(function (dot, k) {
                var at = DOT_WAIT + k * DOT_GAP;
                setTimeout(function () {
                    var dr = rel(dot.getBoundingClientRect()), lr = rel(item.el.getBoundingClientRect());
                    var fx = pen.x, fy = pen.y, tx = dr.left + dr.width * 0.3, ty = lr.top + lr.height * 0.74, s0 = null;
                    function glide(t) {
                        if (s0 === null) s0 = t;
                        var q = Math.min(1, (t - s0) / MOVE), e = q * (2 - q);
                        penAt(fx + (tx - fx) * e, fy + (ty - fy) * e - Math.sin(q * Math.PI) * 6, t);
                        if (q < 1) requestAnimationFrame(glide);
                        else {
                            dot.classList.add("on");
                            if (k === item.dots.length - 1) done();
                        }
                    }
                    requestAnimationFrame(glide);
                }, Math.max(0, at - MOVE));
            });
        }
        /* ---------- 쓰기 전에 잉크병(종이 오른쪽 아래 그림)에 펜 적시기 ---------- */
        var drop = document.createElement("span");
        drop.className = "dc-ink-drop";
        drop.setAttribute("aria-hidden", "true");
        note.appendChild(drop);
        // 종이 그림은 칸에 꽉 차게(cover) 깔려 있으므로, 칸 크기에 따라 잉크병 입구 자리를 계산해요
        function inkSpot() {
            var W = note.clientWidth, H = note.clientHeight;
            if (!W || !H) return null;
            var s = Math.max(W / PAPER_W, H / PAPER_H);
            var x = (W - PAPER_W * s) / 2 + INK_PX * s, y = (H - PAPER_H * s) / 2 + INK_PY * s;
            if (x < 8 || x > W - 8 || y < 30 || y > H - 4) return null;   // 잉크병이 칸 밖으로 잘리면 적시기 생략
            return { x: x, y: y, r: INK_R * s };
        }
        // 펜을 a → b 로 부드럽게 옮겨요 (arc: 가운데에서 위로 뜨는 높이)
        function move(a, b, ms, arc, cb) {
            var s0 = null;
            function f(t) {
                if (s0 === null) s0 = t;
                var q = Math.min(1, (t - s0) / ms), e = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
                penAt(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e - Math.sin(q * Math.PI) * (arc || 0), t);
                if (q < 1) requestAnimationFrame(f); else cb();
            }
            requestAnimationFrame(f);
        }
        // 잉크 속에서 살짝 휘젓기
        function stir(c, ms, cb) {
            var s0 = null;
            function f(t) {
                if (s0 === null) s0 = t;
                var q = Math.min(1, (t - s0) / ms);
                penAt(c.x + Math.sin(q * Math.PI * 4) * 2.2, c.y + Math.sin(q * Math.PI * 2) * 1.2, t);
                if (q < 1) requestAnimationFrame(f); else cb();
            }
            requestAnimationFrame(f);
        }
        function dipInk(done) {
            var ink = INK_DIP && inkSpot();
            if (!ink) { quill.style.opacity = "1"; done(); return; }
            var above = { x: ink.x + 3, y: ink.y - 30 };          // 잉크병 위
            var inside = { x: ink.x, y: ink.y + ink.r * 0.25 };   // 잉크 속
            var lift = { x: ink.x + 1, y: ink.y - 12 };           // 살짝 들어 올림 (방울이 떨어지는 자리)
            var rim = { x: ink.x + ink.r * 0.8, y: ink.y - 3 };   // 병 입구 가장자리 (남은 잉크 털기)
            var first = lines[0].el, lr = rel(first.getBoundingClientRect());
            var start = { x: lr.left + 2, y: lr.top + lr.height * 0.62 };   // 첫 글자 쓰는 자리
            penAt(above.x, above.y, performance.now());
            quill.style.opacity = "1";                              // 잉크병 위에서 펜이 나타나요
            setTimeout(function () {
                move(above, inside, 420, 0, function () {           // 쑥 담그고
                    stir(inside, 520, function () {                 // 휘휘 적시고
                        move(inside, lift, 300, 0, function () {    // 들어 올리면
                            drop.style.left = lift.x + "px";        // 잉크 한 방울이 병으로 똑
                            drop.style.top = lift.y + "px";
                            drop.style.setProperty("--fall", (inside.y - lift.y) + "px");
                            drop.classList.remove("fall"); void drop.offsetWidth; drop.classList.add("fall");
                            setTimeout(function () {
                                move(lift, rim, 220, 3, function () {        // 가장자리에 톡 털고
                                    move(rim, { x: rim.x, y: rim.y - 8 }, 160, 0, function () {
                                        move({ x: rim.x, y: rim.y - 8 }, start, 750, 22, function () {   // 첫 줄로 날아가요
                                            setTimeout(done, 120);
                                        });
                                    });
                                });
                            }, 380);
                        });
                    });
                });
            }, 380);
        }

        // 새해 인사: 이모지·대신 쓰는 글꼴이 넓은 기기에서도 종이 밖으로 안 나가게, 넘치면 글씨를 줄임
        function fitNote() {
            if (!NOTE_NY && !isNY2()) return;
            noteText.style.fontSize = "";
            var W = note.clientWidth, w = 0;
            lines.forEach(function (l) { w = Math.max(w, l.el.offsetLeft + l.el.offsetWidth - 8); });
            if (W && w > W * 0.92) noteText.style.fontSize = (parseFloat(getComputedStyle(noteText).fontSize) * W * 0.92 / w * 0.985).toFixed(1) + "px";
        }
        function run() {
            buildLines();
            fitNote();
            noteText.classList.remove("dc-fade");
            lines.forEach(function (l) {
                l.el.style.clipPath = "inset(0 100% 0 0)";
                l.dots.forEach(function (d) { d.classList.remove("on"); });
            });
            dipInk(function () { writeLine(0, function () {
                quill.style.opacity = "0";                     // 다 쓰면 펜이 사라져요
                setTimeout(function () {
                    noteText.classList.add("dc-fade");        // 잠시 뒤 지우고 다시 쓰기
                    setTimeout(run, 350);
                }, (window.matchMedia(MOBILE_QUERY).matches ? NOTE_HOLD_MOBILE : NOTE_HOLD) * 1000);
            }); });
        }
        var ready = document.fonts && document.fonts.load ? document.fonts.load(NOTE_NY ? "26px 'East Sea Dokdo'" : NOTE_YE ? "27px '" + NOTE_FONT + "'" : NOTE_KO ? "20px 'Nanum Brush Script'" : "28px 'Great Vibes'", NOTE_NY ? NOTE_NY_FULL + NOTE_NY2_FULL : " ").catch(function () {}) : Promise.resolve();
        Promise.race([ready, new Promise(function (r) { setTimeout(r, 2500); })]).then(function () { setTimeout(run, 400); });
    })();


    /* ---------- 시간 갱신 ---------- */
    var timerWin = window, timer = null;
    function setDigit(segs, n) {
        var on = n == null ? "" : SEG[n];
        Object.keys(segs).forEach(function (k) {
            segs[k].setAttribute("fill", on.indexOf(k) >= 0 ? CYAN : "rgba(63,212,255,0.07)");
        });
    }
    function update() {
        var now = new Date();
        var h24 = now.getHours(), m = now.getMinutes(), s = now.getSeconds();
        var h12 = h24 % 12 || 12;

        hourHand.setAttribute("transform", "rotate(" + ((h24 % 12) * 30 + m * 0.5) + " " + CX + " " + CY + ")");
        minHand.setAttribute("transform", "rotate(" + (m * 6 + s * 0.1) + " " + CX + " " + CY + ")");
        secHand.setAttribute("transform", "rotate(" + s * 6 + " " + CX + " " + CY + ")");
        secColor(h24, now);
        dateWin.textContent = now.getDate();

        timeTxt.textContent = h12 + ":" + (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
        ampm.textContent = h24 < 12 ? "AM" : "PM";
        dateLine.textContent = DAYS[now.getDay()] + ", " + MONTHS[now.getMonth()] + " " + now.getDate() + " " + now.getFullYear();   // 2026-12-18: 그림처럼 해 앞 쉼표 없음
        fitDigital();
    }
    function tick() {
        update();
        timer = timerWin.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    }
    /* 따로 떠 있는 창이 있으면 그 창의 시계로 갱신해요 (홈 탭이 가려져도 멈추지 않게) */
    function retime() {
        if (timer) { try { timerWin.clearTimeout(timer); } catch (e) {} }
        timerWin = window;
        PIECES.forEach(function (p) { if (p.win && !p.win.closed && timerWin === window) timerWin = p.win; });
        tick();
    }
    document.addEventListener("visibilitychange", update);
    tick();

    /* ---------- 2026-11-28 밤: 따로 띄운 시계 ----------
       · 아날로그·디지털을 따로 끌어내면 **각자 다른 창**에 떠요. 브라우저가 "항상 위" 창(Document PiP)은 하나만 허락해서,
         먼저 나간 조각이 "항상 위" 창, 그다음 조각은 보통 작은 창(팝업)이 돼요.
       · 두 창을 끌어서 **서로 닿거나 겹치게 하면** 그때 한 창으로 합쳐져요("항상 위" 창 쪽으로). 저절로는 합치지 않아요.
       · 둘 사이 손잡이로 같이 끌어내면 처음부터 한 창에 같이 들어가요.
       · 창 안에서 조각을 더블클릭하면 그 조각만 홈으로, 창을 닫으면 그 창의 조각이 홈으로 돌아와요.
       · 폰: 손가락으로 끌어서 화면 안 아무 데나 옮길 수 있어요(따로 창은 없음). 더블탭하면 원래 자리로. */
    var WINS = [];                 // 떠 있는 창들: { w, isPip, x0, y0, moved }

    function hintUpdate() {
        if (isMobile() && !DIG.win && !DIG.wrap.classList.contains("dc-float")) { hint.textContent = ""; home.classList.remove("dc-split"); return; }   // 2026-12-04: 폰은 안내 글씨 없음
        if (DIG.win) hint.textContent = HINT_WIN;
        else if (DIG.wrap.classList.contains("dc-float")) hint.textContent = HINT_AWAY;
        else hint.textContent = HINT_HOME;
        var split = PIECES.some(function (p) { return p.win || p.wrap.classList.contains("dc-float"); });
        home.classList.toggle("dc-split", split);
    }
    function clearFloat(p) {
        p.wrap.classList.remove("dc-float", "dc-moved");
        p.wrap.style.left = p.wrap.style.top = p.wrap.style.right = p.wrap.style.bottom = p.wrap.style.width = "";
    }
    function inWin(w) { return PIECES.filter(function (p) { return p.win === w; }); }
    function winRec(w) { for (var i = 0; i < WINS.length; i++) if (WINS[i].w === w) return WINS[i]; return null; }
    function dropWin(w) { WINS = WINS.filter(function (r) { return r.w !== w; }); }
    function isMobile() { return window.matchMedia(MOBILE_QUERY).matches; }

    // 조각을 홈 자리로 (창에 다른 조각이 남아 있으면 창은 그대로, 비면 창을 닫아요)
    function backHome(p) {
        joined = false;   // 2026-12-18: 하나라도 홈으로 가면 붙어 있던 것 풀기
        var w = p.win;
        p.win = null;
        clearFloat(p);
        if (p.wrap.parentNode !== p.box) p.box.insertBefore(p.wrap, p.ph);
        p.box.classList.remove("dc-away");
        if (w) {
            if (!inWin(w).length) { dropWin(w); if (!w.closed) { try { w.close(); } catch (e) {} } }
            else layoutWin(w, false);
        }
        hintUpdate();
        retime();
    }
    function sendAway(p) { p.box.classList.add("dc-away"); }

    // 창 크기(안쪽) — 조각 하나 / 둘 같이(위아래)
    var ANA_RATIO = ANA_VW / ANA_VH, DIG_RATIO = VB_W / DIG_VB_H;
    function winSize(list) {
        if (list.length === 2) return { w: 240, h: Math.round(240 / ANA_RATIO + 240 / DIG_RATIO) + 6 };
        return list[0] === ANA ? { w: 240, h: Math.round(240 / ANA_RATIO) + 6 } : { w: 340, h: Math.round(340 / DIG_RATIO) + 6 };
    }
    var WIN_CSS =
        "html,body{margin:0;height:100%;background:#ffffff;overflow:hidden}" +   // 2026-12-18 10:1x: 따로 뜬 창 바탕 검정 → 흰색
        "body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0}" +
        ".dc-wrap{cursor:pointer;user-select:none;-webkit-user-select:none}" +
        ".dc-svg{display:block;width:100%;height:auto}" +
        "" +
        "body.n1 .dc-ana{width:min(calc(100vw - 6px),calc((100vh - 6px)*" + ANA_RATIO.toFixed(4) + "))}" +
        "body.n1 .dc-dig{width:min(calc(100vw - 6px),calc((100vh - 6px)*" + DIG_RATIO.toFixed(4) + "))}" +
        "body.n2 .dc-ana,body.n2 .dc-dig{width:min(calc(100vw - 6px),calc((100vh - 6px)/" + (1 / ANA_RATIO + 1 / DIG_RATIO).toFixed(4) + "))}" +
        "@media (min-aspect-ratio: 7/4){body.n2{flex-direction:row}" +
        "body.n2 .dc-ana{width:auto;height:min(calc(100vh - 6px),calc((100vw - 6px)/" + (ANA_RATIO + DIG_RATIO).toFixed(4) + "))}" +
        "body.n2 .dc-dig{width:auto;height:min(calc(100vh - 6px),calc((100vw - 6px)/" + (ANA_RATIO + DIG_RATIO).toFixed(4) + "))}" +
        "body.n2 .dc-wrap .dc-svg{width:auto;height:100%}}";

    function layoutWin(w, resize) {
        var list = inWin(w), doc = w.document;
        list.sort(function (a, b) { return a === ANA ? -1 : b === ANA ? 1 : 0; });
        list.forEach(function (p) { doc.body.appendChild(p.wrap); });
        doc.body.className = "n" + list.length;
        if (resize && list.length) {
            var s = winSize(list);
            try { w.resizeTo(s.w + (w.outerWidth - w.innerWidth), s.h + (w.outerHeight - w.innerHeight)); } catch (e) {}
        }
    }

    function setupWindow(w, isPip) {
        var doc = w.document;
        var font = document.querySelector('link[href*="fonts.googleapis.com/css2"]');
        if (font) doc.head.appendChild(font.cloneNode());
        var st = doc.createElement("style");
        st.textContent = WIN_CSS;
        doc.head.appendChild(st);
        doc.title = T("시계", "Clock");
        var done = false;
        function closed() {
            if (done) return;
            done = true;
            dropWin(w);
            inWin(w).forEach(function (p) { p.win = null; backHome(p); });
        }
        w.addEventListener("pagehide", closed);
        w.addEventListener("beforeunload", closed);
        if (!isPip) { var chk = setInterval(function () { if (w.closed) { clearInterval(chk); closed(); } }, 700); }
        var rec = { w: w, isPip: isPip, x0: null, y0: null, moved: false };
        WINS.push(rec);
        setTimeout(function () { try { rec.x0 = w.screenX; rec.y0 = w.screenY; } catch (e) {} }, 600);   // 처음 자리 (옮겼는지 알려고)
        watchMerge();
    }

    function rectOf(w) {
        try { return { x: w.screenX, y: w.screenY, w: w.outerWidth, h: w.outerHeight }; } catch (e) { return null; }
    }
    function overlaps(a, b, pad) {
        return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
    }

    // 팝업 열기 — 이미 떠 있는 창과 겹치지 않는 자리에 (겹쳐서 열리면 바로 합쳐지는 일이 없게)
    function openPopup(list, sx, sy) {
        var size = winSize(list);
        var left = sx != null ? Math.round(sx - size.w / 2) : null, top = sy != null ? Math.round(sy - 30) : null;
        if (left != null) {
            WINS.forEach(function (r) {
                var o = rectOf(r.w);
                if (o && o.w && overlaps({ x: left, y: top, w: size.w + 16, h: size.h + 80 }, o, 12)) {
                    left = o.x - size.w - 40 > (screen.availLeft || 0) ? o.x - size.w - 40 : o.x + o.w + 24;
                }
            });
        }
        var feat = "popup=yes,width=" + size.w + ",height=" + size.h + (left != null ? ",left=" + left + ",top=" + top : "");
        var w = null;
        try { w = window.open("", "dcClock_" + list.map(function (p) { return p.key; }).join("_"), feat); } catch (e) { w = null; }
        if (!w) return null;
        try { w.document.body.innerHTML = ""; } catch (e) { return null; }
        setupWindow(w, false);
        return w;
    }

    // 조각들을 새 창으로. 성공하면 true
    async function openFloating(list, sx, sy) {
        var w = null;
        if (CAN_PIP && !window.documentPictureInPicture.window) {
            var size = winSize(list);
            try {
                w = await window.documentPictureInPicture.requestWindow({ width: size.w, height: size.h });
                setupWindow(w, true);
            } catch (e) { w = null; }
        }
        if (!w) w = openPopup(list, sx, sy);
        if (!w) return false;
        list.forEach(function (p) { clearFloat(p); p.win = w; sendAway(p); });
        layoutWin(w, false);
        hintUpdate();
        retime();
        return true;
    }

    /* 두 창이 서로 닿거나 겹치면 하나로 합치기 (사용자가 창을 옮겼을 때만) */
    var mergeTimer = null;
    function watchMerge() {
        if (mergeTimer) return;
        mergeTimer = setInterval(function () {
            WINS = WINS.filter(function (r) { return !r.w.closed; });
            if (WINS.length < 2) { clearInterval(mergeTimer); mergeTimer = null; return; }
            WINS.forEach(function (r) {
                var o = rectOf(r.w);
                if (o && r.x0 != null && (Math.abs(o.x - r.x0) > 6 || Math.abs(o.y - r.y0) > 6)) r.moved = true;
            });
            for (var i = 0; i < WINS.length; i++) for (var j = i + 1; j < WINS.length; j++) {
                var a = WINS[i], b = WINS[j];
                if (!a.moved && !b.moved) continue;
                var ra = rectOf(a.w), rb = rectOf(b.w);
                if (!ra || !rb || !ra.w || !rb.w) continue;
                if (overlaps(ra, rb, 4)) { mergeWins(b.isPip && !a.isPip ? a : b, b.isPip && !a.isPip ? b : a); return; }
            }
        }, 300);
    }
    function mergeWins(src, dst) {   // src 창의 조각을 dst 창으로 옮기고 src는 닫아요
        inWin(src.w).forEach(function (p) { p.win = dst.w; });
        layoutWin(dst.w, true);
        dropWin(src.w);
        try { src.w.close(); } catch (e) {}
        hintUpdate();
        retime();
    }

    // 홈페이지 위에 떠 있게 (창을 못 띄울 때·폰)
    function floatInPage(p) {
        document.body.appendChild(p.wrap);
        p.wrap.classList.add("dc-float");
        sendAway(p);
        hintUpdate();
    }

    // 더블클릭: 홈 자리 → 따로 띄우기, 떠 있으면 → 원래대로
    async function toggle(list) {
        var away = list.filter(function (p) { return p.win || p.wrap.classList.contains("dc-float"); });
        if (away.length) { away.forEach(backHome); return; }
        if (isMobile()) { list.forEach(floatInPage); return; }   // 폰: 작은 창 대신 화면 위에
        var ok = await openFloating(list);
        if (!ok) list.forEach(floatInPage);
    }

    /* ---------- 끌어서 옮기기 (PC 마우스 + 폰 손가락) ----------
       누른 채 움직이면 홈 칸에서 떨어져 나와 따라오고, 놓은 자리에 머물러요.
       PC: 브라우저 창 가장자리를 3분의 1쯤 넘으면 따로 떠 있는 창으로. 폰: 화면 안에서만. */
    var drag = null;
    var OUT_AT = 0.33;
    /* 2026-12-18 10:1x: 따로 움직이다가 서로 가까이 가면(SNAP px 안) 착 붙어서 하나로 움직여요
       · 아날로그는 디지털 위에, 디지털은 아날로그 아래에 붙음 (다른 쪽이 홈 자리에 있으면 홈으로 쏙 들어감)
       · 붙은 뒤에는 어느 쪽을 끌어도 같이 움직임. 다시 떼려면 Alt(맥 Option)를 누른 채 끌기, 더블클릭은 예전처럼 홈으로 */
    var SNAP = 28, joined = false;
    function other(p) { return p === ANA ? DIG : ANA; }
    function isMoved(p) { return !p.win && p.wrap.classList.contains("dc-moved") && p.wrap.parentNode === document.body; }
    function snapTarget(p, w, h) {   // p를 다른 조각에 붙일 자리 (없으면 null)
        var o = other(p);
        if (o.win) return null;
        var atHome = !o.box.classList.contains("dc-away") && o.wrap.parentNode === o.box;
        if (!atHome && !isMoved(o)) return null;
        var r = o.wrap.getBoundingClientRect();
        if (!r.width) return null;
        if (atHome) {   // 홈 자리: p의 빈자리(점선 칸) 위치
            var b = p.box.getBoundingClientRect();
            return { x: b.left + (b.width - w) / 2, y: b.top + (b.height - h) / 2, home: true };
        }
        return { x: r.left + (r.width - w) / 2, y: p === ANA ? r.top - h : r.bottom, home: false };
    }
    function canDrag(e, list) {
        if (isMobile()) return false;   // 2026-12-04: 폰은 시계 고정 (끌기 없음)
        return (e.button === 0 || e.pointerType !== "mouse") &&
            list.every(function (p) { return !p.win && p.wrap.ownerDocument === document; });
    }
    function startDrag(e, list, captureEl) {
        if (!canDrag(e, list)) return;
        drag = {
            id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, leaving: false, list: list, cap: captureEl,
            noWin: isMobile() || e.pointerType !== "mouse",
            parts: list.map(function (p) {
                var r = p.wrap.getBoundingClientRect();
                return { p: p, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height };
            })
        };
        try { captureEl.setPointerCapture(e.pointerId); } catch (err) {}
    }
    function detach(part) {
        var p = part.p;
        if (p.wrap.classList.contains("dc-moved")) return;
        document.body.appendChild(p.wrap);
        p.wrap.classList.add("dc-float", "dc-moved");
        p.wrap.style.width = part.w + "px";
        sendAway(p);
    }
    function groupRect(cx, cy) {
        var L = Infinity, Tp = Infinity, R = -Infinity, B = -Infinity;
        drag.parts.forEach(function (q) {
            var x = cx - q.dx, y = cy - q.dy;
            L = Math.min(L, x); Tp = Math.min(Tp, y); R = Math.max(R, x + q.w); B = Math.max(B, y + q.h);
        });
        return { l: L, t: Tp, r: R, b: B, w: R - L, h: B - Tp };
    }
    function placeAll(cx, cy, sx, sy) {
        drag.parts.forEach(function (q) {
            var w = q.p.wrap;
            w.style.left = (cx - q.dx + (sx || 0)) + "px"; w.style.top = (cy - q.dy + (sy || 0)) + "px";
            w.style.right = "auto"; w.style.bottom = "auto";
        });
    }
    function outRatio(g) {
        var ox = Math.max(0, -g.l, g.r - window.innerWidth) / g.w;
        var oy = Math.max(0, -g.t, g.b - window.innerHeight) / g.h;
        return Math.max(ox, oy);
    }
    function endDrag() {
        if (!drag) return;
        var d = drag;
        drag = null;
        try { d.cap.releasePointerCapture(d.id); } catch (err) {}
        document.documentElement.classList.remove("dc-dragging");
        if (d.moved && d.snap && d.parts.length === 1) {
            var sp = d.parts[0].p;
            if (d.snap.home) { backHome(sp); return; }   // 홈에 있는 짝 옆 → 홈으로
            joined = true;
        }
        if (d.moved && !d.list.some(function (p) { return p.win; })) clampPieces(joined ? [ANA, DIG] : d.parts.map(function (q) { return q.p; }));
    }
    function clampPieces(list) {   // 화면 밖으로 나간 만큼 같이 밀어 넣기 (붙은 두 조각은 모양 그대로)
        list = list.filter(isMoved);
        if (!list.length) return;
        var L = Infinity, Tp = Infinity, R = -Infinity, B = -Infinity;
        list.forEach(function (p) { var r = p.wrap.getBoundingClientRect(); L = Math.min(L, r.left); Tp = Math.min(Tp, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom); });
        var sx = L < 0 ? -L : R > window.innerWidth ? Math.max(-L, window.innerWidth - R) : 0;
        var sy = Tp < 0 ? -Tp : B > window.innerHeight ? Math.max(-Tp, window.innerHeight - B) : 0;
        if (!sx && !sy) return;
        list.forEach(function (p) { var r = p.wrap.getBoundingClientRect(); p.wrap.style.left = (r.left + sx) + "px"; p.wrap.style.top = (r.top + sy) + "px"; });
    }
    function pieceDown(p) { return function (e) {
        if (joined && isMoved(ANA) && isMoved(DIG) && !e.altKey) { startDrag(e, [ANA, DIG], p.wrap); return; }   // 붙어 있으면 같이
        if (joined && e.altKey) joined = false;   // Alt + 끌기: 떼기
        startDrag(e, [p], p.wrap);
    }; }
    ANA.wrap.addEventListener("pointerdown", pieceDown(ANA));
    DIG.wrap.addEventListener("pointerdown", pieceDown(DIG));
    grip.addEventListener("pointerdown", function (e) {
        if (ANA.box.classList.contains("dc-away") || DIG.box.classList.contains("dc-away")) return;
        startDrag(e, [ANA, DIG], grip);
    });
    document.addEventListener("pointermove", function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
            if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
            drag.moved = true;
            drag.parts.forEach(detach);
            hintUpdate();
            document.documentElement.classList.add("dc-dragging");
        }
        e.preventDefault();
        if (drag.leaving) return;
        var g = groupRect(e.clientX, e.clientY);
        if (!drag.noWin && outRatio(g) >= OUT_AT) {
            drag.leaving = true;
            var d = drag;
            openFloating(d.list, e.screenX, e.screenY).then(function (ok) {
                if (ok) { if (drag === d) endDrag(); }
                else if (drag === d) { d.leaving = false; d.noWin = true; }
            });
            return;
        }
        var sx = 0, sy = 0;
        if (drag.noWin) {   // 창을 못 띄우는 경우(폰 등)는 화면 안에 머물게
            if (g.l < 0) sx = -g.l; else if (g.r > window.innerWidth) sx = window.innerWidth - g.r;
            if (g.t < 0) sy = -g.t; else if (g.b > window.innerHeight) sy = window.innerHeight - g.b;
        }
        placeAll(e.clientX, e.clientY, sx, sy);
        // 한 조각만 끄는 중이면: 다른 조각 가까이 가면 그 자리에 착 붙여 보여 줌
        drag.snap = null;
        if (drag.parts.length === 1) {
            var q = drag.parts[0], t = snapTarget(q.p, q.w, q.h);
            var x = e.clientX - q.dx + sx, y = e.clientY - q.dy + sy;
            if (t && Math.abs(x - t.x) < SNAP && Math.abs(y - t.y) < SNAP) {
                q.p.wrap.style.left = t.x + "px"; q.p.wrap.style.top = t.y + "px";
                drag.snap = t;
            }
        }
    });
    document.addEventListener("pointerup", endDrag);
    document.addEventListener("pointercancel", endDrag);
    window.addEventListener("resize", function () {
        if (joined) clampPieces([ANA, DIG]);
        else PIECES.forEach(function (p) { clampPieces([p]); });
    });
    window.addEventListener("pagehide", function () {
        WINS.forEach(function (r) { if (!r.w.closed) { try { r.w.close(); } catch (e) {} } });
    });

    // 더블클릭(폰은 더블탭): 창 안·화면 위에서는 그 조각만 홈으로, 홈에서는 따로 띄우기
    function onDbl(p) { return function (e) {
        if (isMobile() && !p.win && !p.wrap.classList.contains("dc-float")) return;   // 2026-12-04: 폰은 띄우기 없음
        e.preventDefault(); toggle([p]);
    }; }
    ANA.wrap.addEventListener("dblclick", onDbl(ANA));
    DIG.wrap.addEventListener("dblclick", onDbl(DIG));
    grip.addEventListener("dblclick", function (e) { if (isMobile()) return; e.preventDefault(); toggle([ANA, DIG]); });
    /* 2026-12-04: 폰 크기가 되면 화면 위에 떠 있던 시계는 제자리로 (따로 뜬 창은 그대로) */
    function onMobileChange() {
        if (isMobile()) PIECES.forEach(function (p) { if (!p.win && p.wrap.classList.contains("dc-float")) backHome(p); });
        hintUpdate();
    }
    if (mq.addEventListener) mq.addEventListener("change", onMobileChange); else mq.addListener(onMobileChange);
    ANA.ph.addEventListener("click", function () { backHome(ANA); });
    DIG.ph.addEventListener("click", function () { backHome(DIG); });
    hintUpdate();
})();
