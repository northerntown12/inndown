window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
// 단위 환산 위젯 (오른쪽 광고 영역, 바로가기 위)
// 입력칸이 2개라서 어느 쪽에 숫자를 넣어도 반대쪽이 바로 계산돼요.
// 목록을 바꾸려면 아래 UNIT_PAIRS만 고치면 돼요.
//   k   : 저장용 이름 (바꾸지 않기)
//   a,b : 위 칸 / 아래 칸 단위 이름 "한글(영문 줄임)"
//   s   : 목록에 보이는 짧은 이름
//   f   : 1a = f b  (온도처럼 곱하기로 안 되는 건 ab/ba 함수로)
(function () {
    "use strict";

    const UNIT_PAIRS = [
        { k: "pyeong", s: T("평 ↔ 제곱미터", "Pyeong ↔ Square meter"),     a: T("평(py)", "Pyeong (py)"),     b: T("제곱미터(㎡)", "Square meter (㎡)"), f: 400 / 121, t: [1, 5, 10, 18, 25, 32, 34, 40, 50] },   // 1평 = 3.3058㎡
        { k: "temp",   s: T("화씨 ↔ 섭씨", "Fahrenheit ↔ Celsius"),       a: T("화씨(°F)", "Fahrenheit (°F)"),   b: T("섭씨(°C)", "Celsius (°C)"),
          ab: v => (v - 32) * 5 / 9,
          ba: v => v * 9 / 5 + 32,
          hint: "°C = (°F − 32) × 5 ÷ 9",
          t: [-40, 0, 32, 50, 68, 77, 86, 98.6, 212] },
        { k: "inch",   s: T("인치 ↔ 센티미터", "Inch ↔ Centimeter"),   a: T("인치(in)", "Inch (in)"),   b: T("센티미터(cm)", "Centimeter (cm)"), f: 2.54, t: [1, 6, 12, 24, 27, 32, 43, 55, 65] },
        { k: "feet",   s: T("피트 ↔ 센티미터", "Foot ↔ Centimeter"),   a: T("피트(ft)", "Foot (ft)"),   b: T("센티미터(cm)", "Centimeter (cm)"), f: 30.48, t: [1, 3, 5, 5.5, 6, 6.5, 10] },
        { k: "yard",   s: T("야드 ↔ 미터", "Yard ↔ Meter"),       a: T("야드(yd)", "Yard (yd)"),   b: T("미터(m)", "Meter (m)"),      f: 0.9144, t: [1, 10, 50, 100, 150, 200, 300] },
        { k: "mile",   s: T("마일 ↔ 킬로미터", "Mile ↔ Kilometer"),   a: T("마일(mi)", "Mile (mi)"),   b: T("킬로미터(km)", "Kilometer (km)"), f: 1.609344, t: [1, 3.1, 5, 10, 13.1, 26.2, 60, 100] },
        { k: "pound",  s: T("파운드 ↔ 킬로그램", "Pound ↔ Kilogram"), a: T("파운드(lb)", "Pound (lb)"), b: T("킬로그램(kg)", "Kilogram (kg)"), f: 0.45359237, t: [1, 5, 10, 50, 100, 150, 200] },
        { k: "ounce",  s: T("온스 ↔ 그램", "Ounce ↔ Gram"),       a: T("온스(oz)", "Ounce (oz)"),   b: T("그램(g)", "Gram (g)"),      f: 28.349523125, t: [1, 2, 4, 8, 12, 16, 32] },
        { k: "gallon", s: T("갤런 ↔ 리터", "Gallon ↔ Liter"),       a: T("갤런(gal)", "US gallon (gal)"),  b: T("리터(L)", "Liter (L)"),      f: 3.785411784, t: [0.5, 1, 2, 5, 10, 15, 20] },  // 미국 갤런
        { k: "acre",   s: T("에이커 ↔ 평", "Acre ↔ Pyeong"),       a: T("에이커(ac)", "Acre (ac)"), b: T("평(py)", "Pyeong (py)"),       f: 4046.8564224 * 121 / 400, t: [0.5, 1, 2, 5, 10, 50, 100] },
        { k: "geun",   s: T("근 ↔ 그램", "Geun ↔ Gram"),         a: T("근(geun)", "Geun (geun, 600 g)"),   b: T("그램(g)", "Gram (g)"),      f: 600, t: [0.5, 1, 1.5, 2, 3, 5] }           // 고기 1근 = 600g
    ];

    const STORE_KEY = "unitConv.v2";

    const box = document.getElementById("unit-widget");
    if (!box) return;

    const sel    = document.getElementById("uc-pair");
    const inA    = document.getElementById("uc-a");
    const inB    = document.getElementById("uc-b");
    const unitA  = document.getElementById("uc-a-unit");
    const unitB  = document.getElementById("uc-b-unit");
    const hintEl = document.getElementById("uc-hint");

    let key = "pyeong";
    let rev = false;          // 2026-12-12: ⇅ 단추로 위·아래 단위를 바꿨는지 (true면 위 칸이 원래 아래 단위)
    try {
        const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
        if (saved && UNIT_PAIRS.some(p => p.k === saved.k)) { key = saved.k; rev = !!saved.r; }
    } catch (e) { /* 저장 안 돼도 기본값으로 */ }
    // 주소 뒤 ?u=temp 처럼 붙이면 그 단위로 시작해요 (단위 환산 페이지 링크용)
    try {
        const u = new URLSearchParams(location.search).get("u");
        if (u && UNIT_PAIRS.some(p => p.k === u)) { if (u !== key) rev = false; key = u; }
    } catch (e) {}

    function save() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify({ k: key, r: rev })); } catch (e) {}
    }

    function base() {
        return UNIT_PAIRS.find(p => p.k === key) || UNIT_PAIRS[0];
    }
    function aToB0(p, v) { return p.ab ? p.ab(v) : v * p.f; }
    function bToA0(p, v) { return p.ba ? p.ba(v) : v / p.f; }
    /* 지금 화면 기준 짝: rev면 위·아래(a·b)를 바꿔서 돌려줘요 */
    function pair() {
        const p = base();
        if (!rev) return p;
        return { k: p.k, s: p.s, a: p.b, b: p.a, rev: true, src: p,
                 hint: p.k === "temp" ? "°F = °C × 9 ÷ 5 + 32" : null,
                 t: p.k === "temp" ? [-10, 0, 10, 20, 25, 30, 36.5, 40, 100]
                   : p.k === "pyeong" ? [10, 33, 59, 84, 100, 115, 135, 165]   // 아파트 전용면적(㎡)으로 자주 쓰는 값
                   : [1, 2, 5, 10, 20, 50, 100, 200] };
    }
    function aToB(p, v) { return p.rev ? bToA0(p.src, v) : aToB0(p, v); }
    function bToA(p, v) { return p.rev ? aToB0(p.src, v) : bToA0(p, v); }

    function fmt(n) {
        if (!isFinite(n)) return "";
        const x = Math.abs(n);
        const digits = x >= 1000 ? 1 : x >= 100 ? 2 : x >= 1 ? 3 : x >= 0.001 || x === 0 ? 5 : Math.min(12, 2 - Math.floor(Math.log10(x)));   // 2026-12-30: 아주 작은 값이 0으로 보이지 않게
        return n.toLocaleString("ko-KR", { maximumFractionDigits: digits });
    }

    function short(label) {           // "센티미터(cm)" → "cm"
        const m = label.match(/\(([^)]+)\)/);
        return m ? m[1] : label;
    }

    function readNum(input) {
        const raw = input.value.replace(/,/g, "").trim();
        if (raw === "" || raw === "-" || raw === ".") return NaN;
        return parseFloat(raw);
    }

    // 한쪽 칸 값으로 반대쪽 칸을 채워요.
    function recalc(from) {
        const p = pair();
        if (from === "a") {
            const v = readNum(inA);
            inB.value = isNaN(v) ? "" : fmt(aToB(p, v));
        } else {
            const v = readNum(inB);
            inA.value = isNaN(v) ? "" : fmt(bToA(p, v));
        }
    }

    // ---- 단위 환산 페이지(units.html)에만 있는 칸들: 없으면 그냥 건너뛰어요 ----
    const chipsEl = document.getElementById("uc-chips");    // 단위 고르는 알약 버튼들
    const tableEl = document.getElementById("uc-table");    // 자주 쓰는 값 표

    function paintChips() {
        if (!chipsEl) return;
        chipsEl.querySelectorAll("button").forEach(b => {
            const on = b.dataset.k === key;
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
        });
    }

    function paintTable() {
        if (!tableEl) return;
        const p = pair();
        const vals = p.t || [1, 2, 5, 10, 20, 50, 100];
        let html = `<thead><tr><th scope="col">${p.a}</th><th scope="col">${p.b}</th></tr></thead><tbody>`;
        vals.forEach(v => { html += `<tr><td>${fmt(v)}</td><td>${fmt(aToB(p, v))}</td></tr>`; });
        tableEl.innerHTML = html + "</tbody>";
    }

    // 홈 위젯에는 오른쪽 위에 "크게 보기" 링크를 붙여요 (html을 안 고쳐도 되게 여기서)
    let moreLink = null;
    if (box.closest(".ad-grid") && !box.querySelector(".uc-more")) {
        const a = moreLink = document.createElement("a");
        a.className = "uc-more";
        a.href = (window.SITE_EN ? "units-en.html" : "units.html");
        a.textContent = T("크게 보기 ›", "Open ›");
        a.title = T("단위 환산 페이지에서 크게 보기", "Open the full unit converter page");
        a.target = "_blank";           // 새 탭으로 (홈은 그대로 남아요, 2026-11-15)
        a.rel = "noopener";
        const title = box.querySelector(".uc-title");
        if (title) { box.classList.add("has-more"); title.appendChild(a); }
        else box.appendChild(a);
    }

    function showPair() {
        const p = pair();
        paintChips();
        paintTable();
        if (moreLink) moreLink.href = (window.SITE_EN ? "units-en.html" : "units.html") + "?u=" + key;
        unitA.textContent = p.a;
        unitB.textContent = p.b;
        inA.setAttribute("aria-label", p.a + T(" 값", " value"));
        inB.setAttribute("aria-label", p.b + T(" 값", " value"));
        hintEl.textContent = p.hint || `1${short(p.a)} = ${fmt(aToB(p, 1))}${short(p.b)}`;
    }

    UNIT_PAIRS.forEach(p => {
        const o = document.createElement("option");
        o.value = p.k;
        o.textContent = p.s;
        sel.appendChild(o);
    });
    sel.value = key;

    function choose(k) {
        if (k !== key) rev = false;
        key = k;
        sel.value = k;
        save();
        showPair();
        // 단위를 바꾸면 위 칸은 1(온도는 100°F)로 돌아가고 아래 칸을 다시 계산해요.
        inA.value = key === "temp" ? (rev ? "36.5" : "100") : "1";
        recalc("a");
    }

    /* ---- 2026-12-12: 두 칸 사이 ⇅ 를 진짜 "위·아래 바꾸기" 단추로 (예전엔 그림만 있어서 눌러도 안 됐음) ---- */
    const link = box.querySelector(".uc-link");
    if (link) {
        const st = document.createElement("style");
        st.textContent =
            ".uc-link.uc-swap{cursor:pointer;-webkit-tap-highlight-color:transparent}" +
            ".uc-link.uc-swap svg{box-sizing:content-box;padding:5px;border:1.5px solid currentColor;border-radius:50%;background:rgba(255,255,255,.12);transition:transform .25s,background .15s}" +
            ".uc-link.uc-swap:hover svg,.uc-link.uc-swap:focus-visible svg{background:rgba(255,255,255,.28)}" +
            ".uc-link.uc-swap.spin svg{transform:rotate(180deg)}" +
            ".uc-link.uc-swap:focus-visible{outline:none}";
        document.head.appendChild(st);
        link.classList.add("uc-swap");
        link.removeAttribute("aria-hidden");
        link.setAttribute("role", "button");
        link.setAttribute("tabindex", "0");
        link.setAttribute("aria-label", T("위아래 단위 바꾸기", "Swap units"));
        link.title = T("위아래 단위 바꾸기", "Swap units");
        const doSwap = () => {
            rev = !rev;
            save();
            showPair();
            recalc("a");                       // 위 칸 숫자는 그대로, 새 단위로 아래 칸을 다시 계산
            link.classList.toggle("spin");
        };
        link.addEventListener("click", doSwap);
        link.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); doSwap(); } });
    }
    sel.addEventListener("change", () => choose(sel.value));

    if (chipsEl) {
        UNIT_PAIRS.forEach(p => {
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.k = p.k;
            b.textContent = p.s;
            b.addEventListener("click", () => choose(p.k));
            chipsEl.appendChild(b);
        });
    }

    function onType(input, side) {
        // 숫자, 소수점, 쉼표, 마이너스(온도)만 받아요.
        // 2026-12-30: 마이너스는 온도일 때 맨 앞에만, 점은 하나만 (평·kg에 -3이나 1.2.3이 들어가던 것)
        const minus = key === "temp" && /^\s*[-−]/.test(input.value);
        let clean = input.value.replace(/[^0-9.,]/g, "");
        const dot = clean.indexOf(".");
        if (dot >= 0) clean = clean.slice(0, dot + 1) + clean.slice(dot + 1).replace(/[.,]/g, "");
        if (minus) clean = "-" + clean;
        if (clean !== input.value) input.value = clean;
        recalc(side);
    }

    inA.addEventListener("input", () => onType(inA, "a"));
    inB.addEventListener("input", () => onType(inB, "b"));
    inA.addEventListener("focus", () => inA.select());
    inB.addEventListener("focus", () => inB.select());

    showPair();
    if (key === "temp" && inA.value === "1") inA.value = "100";   // 온도는 100°F로 시작
    recalc("a");
})();
