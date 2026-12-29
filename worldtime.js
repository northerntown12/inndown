/* 세계 시계 · 시차 계산 (worldtime.html / worldtime-en.html) — 2026-11-28
   - 시간은 모두 이 기기 브라우저가 직접 계산해요 (Intl, 인터넷 데이터 안 씀). 서머타임도 자동 반영
   - 도시 목록·기준 도시·12/24시간 선택은 이 기기에 기억 (worldTime.v1)
   - "📌 항상 위에 띄우기": 고른 도시 시계를 다른 창 위에 늘 떠 있는 작은 창으로 (크롬·엣지) */
(function () {
    "use strict";
    var EN = (document.documentElement.lang || "").indexOf("en") === 0;
    function T(ko, en) { return EN ? en : ko; }

    /* ---------- 도시 (검색 많은 곳 위주) ---------- */
    var CITIES = [
        ["seoul", "Asia/Seoul", "서울", "Seoul", "대한민국", "South Korea"],
        ["newyork", "America/New_York", "뉴욕", "New York", "미국 동부", "USA (East)"],
        ["la", "America/Los_Angeles", "LA (로스앤젤레스)", "Los Angeles", "미국 서부", "USA (West)"],
        ["london", "Europe/London", "런던", "London", "영국", "UK"],
        ["paris", "Europe/Paris", "파리", "Paris", "프랑스", "France"],
        ["rome", "Europe/Rome", "로마", "Rome", "이탈리아", "Italy"],
        ["delhi", "Asia/Kolkata", "뉴델리", "New Delhi", "인도", "India"],
        ["sydney", "Australia/Sydney", "시드니", "Sydney", "호주", "Australia"],
        ["tokyo", "Asia/Tokyo", "도쿄", "Tokyo", "일본", "Japan"],
        ["beijing", "Asia/Shanghai", "베이징", "Beijing", "중국", "China"],
        ["dubai", "Asia/Dubai", "두바이", "Dubai", "아랍에미리트", "UAE"],
        ["bangkok", "Asia/Bangkok", "방콕", "Bangkok", "태국", "Thailand"],
        ["singapore", "Asia/Singapore", "싱가포르", "Singapore", "싱가포르", "Singapore"],
        ["hongkong", "Asia/Hong_Kong", "홍콩", "Hong Kong", "중국 홍콩", "Hong Kong"],
        ["hanoi", "Asia/Ho_Chi_Minh", "하노이 · 다낭", "Hanoi", "베트남", "Vietnam"],
        ["taipei", "Asia/Taipei", "타이베이", "Taipei", "대만", "Taiwan"],
        ["manila", "Asia/Manila", "마닐라 · 세부", "Manila", "필리핀", "Philippines"],
        ["bali", "Asia/Makassar", "발리", "Bali", "인도네시아", "Indonesia"],
        ["jakarta", "Asia/Jakarta", "자카르타", "Jakarta", "인도네시아", "Indonesia"],
        ["osaka", "Asia/Tokyo", "오사카", "Osaka", "일본", "Japan"],
        ["shanghai", "Asia/Shanghai", "상하이", "Shanghai", "중국", "China"],
        ["guam", "Pacific/Guam", "괌", "Guam", "미국령", "USA (Guam)"],
        ["honolulu", "Pacific/Honolulu", "하와이 (호놀룰루)", "Honolulu", "미국 하와이", "USA (Hawaii)"],
        ["sf", "America/Los_Angeles", "샌프란시스코", "San Francisco", "미국 서부", "USA (West)"],
        ["chicago", "America/Chicago", "시카고", "Chicago", "미국 중부", "USA (Central)"],
        ["vancouver", "America/Vancouver", "밴쿠버", "Vancouver", "캐나다", "Canada"],
        ["toronto", "America/Toronto", "토론토", "Toronto", "캐나다", "Canada"],
        ["mexico", "America/Mexico_City", "멕시코시티", "Mexico City", "멕시코", "Mexico"],
        ["saopaulo", "America/Sao_Paulo", "상파울루", "São Paulo", "브라질", "Brazil"],
        ["berlin", "Europe/Berlin", "베를린", "Berlin", "독일", "Germany"],
        ["madrid", "Europe/Madrid", "마드리드 · 바르셀로나", "Madrid", "스페인", "Spain"],
        ["amsterdam", "Europe/Amsterdam", "암스테르담", "Amsterdam", "네덜란드", "Netherlands"],
        ["zurich", "Europe/Zurich", "취리히", "Zurich", "스위스", "Switzerland"],
        ["prague", "Europe/Prague", "프라하", "Prague", "체코", "Czechia"],
        ["istanbul", "Europe/Istanbul", "이스탄불", "Istanbul", "튀르키예", "Türkiye"],
        ["moscow", "Europe/Moscow", "모스크바", "Moscow", "러시아", "Russia"],
        ["cairo", "Africa/Cairo", "카이로", "Cairo", "이집트", "Egypt"],
        ["auckland", "Pacific/Auckland", "오클랜드", "Auckland", "뉴질랜드", "New Zealand"],
        ["melbourne", "Australia/Melbourne", "멜버른", "Melbourne", "호주", "Australia"]
    ].map(function (c) { return { id: c[0], tz: c[1], ko: c[2], en: c[3], cko: c[4], cen: c[5] }; });

    var LOCAL_TZ = "Asia/Seoul";
    try { LOCAL_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul"; } catch (e) {}
    var LOCAL = { id: "local", tz: LOCAL_TZ, ko: "내 기기 시간", en: "Your time", cko: LOCAL_TZ.replace(/_/g, " "), cen: LOCAL_TZ.replace(/_/g, " ") };

    var DEF_LIST = EN
        ? ["local", "newyork", "la", "london", "paris", "rome", "delhi", "sydney", "tokyo", "seoul", "dubai", "singapore"]
        : ["seoul", "newyork", "la", "london", "paris", "rome", "delhi", "sydney", "tokyo", "beijing", "dubai", "bangkok"];
    var DEF_BASE = EN ? "local" : "seoul";

    function city(id) {
        if (id === "local") return LOCAL;
        for (var i = 0; i < CITIES.length; i++) if (CITIES[i].id === id) return CITIES[i];
        return null;
    }
    function nameOf(c) { return EN ? c.en : c.ko; }
    function countryOf(c) { return EN ? c.cen : c.cko; }

    /* ---------- 기억 ---------- */
    var KEY = "worldTime.v1";
    var S = { list: DEF_LIST.slice(), base: DEF_BASE, h12: !EN ? false : true };
    try {
        var saved = JSON.parse(localStorage.getItem(KEY) || "null");
        if (saved && saved.list && saved.list.length) {
            S.list = saved.list.filter(function (id) { return city(id); });
            if (saved.base && city(saved.base)) S.base = saved.base;
            if (typeof saved.h12 === "boolean") S.h12 = saved.h12;
        }
    } catch (e) {}
    if (!S.list.length) S.list = DEF_LIST.slice();
    if (S.list.indexOf(S.base) < 0) S.base = S.list[0];
    function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

    /* ---------- 시간 계산 ---------- */
    var fmtCache = {};
    function fmt(tz) {
        if (!fmtCache[tz]) {
            fmtCache[tz] = new Intl.DateTimeFormat("en-US", {
                timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
                hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short"
            });
        }
        return fmtCache[tz];
    }
    var WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    function parts(tz, t) {
        var o = {};
        fmt(tz).formatToParts(new Date(t)).forEach(function (p) { o[p.type] = p.value; });
        return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WD[o.weekday] };
    }
    function offsetMin(tz, t) {   // 그 도시가 UTC보다 몇 분 빠른지
        var p = parts(tz, t);
        return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000) / 60000);
    }
    function zonedToUtc(tz, y, mo, d, h, mi) {   // 그 도시의 날짜·시각 → 실제 시각(ms)
        var guess = Date.UTC(y, mo - 1, d, h, mi);
        var u = guess - offsetMin(tz, guess) * 60000;
        var o2 = offsetMin(tz, u);
        return guess - o2 * 60000;
    }
    function isDST(tz, t) {
        var y = parts(tz, t).y;
        var a = offsetMin(tz, Date.UTC(y, 0, 15)), b = offsetMin(tz, Date.UTC(y, 6, 15));
        return a !== b && offsetMin(tz, t) === Math.max(a, b);
    }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    var WD_KO = ["일", "월", "화", "수", "목", "금", "토"];
    var WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var MO_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function timeHTML(p, withSec) {
        var h = p.h, ap = "";
        if (S.h12) { ap = h < 12 ? (EN ? "AM" : "오전") : (EN ? "PM" : "오후"); h = h % 12 || 12; }
        var main = (S.h12 ? h : pad(h)) + ":" + pad(p.mi);
        var sec = withSec ? '<span class="wt-sec">:' + pad(p.s) + "</span>" : "";
        if (!S.h12) return main + sec;
        return EN ? main + sec + ' <span class="wt-ap">' + ap + "</span>" : '<span class="wt-ap">' + ap + "</span> " + main + sec;
    }
    function timeText(p) {
        var h = p.h;
        if (!S.h12) return pad(h) + ":" + pad(p.mi);
        var ap = h < 12 ? (EN ? "AM" : "오전") : (EN ? "PM" : "오후");
        return EN ? (h % 12 || 12) + ":" + pad(p.mi) + " " + ap : ap + " " + (h % 12 || 12) + ":" + pad(p.mi);
    }
    function dateText(p) {
        return EN ? WD_EN[p.wd] + ", " + MO_EN[p.mo - 1] + " " + p.d : p.mo + "월 " + p.d + "일 (" + WD_KO[p.wd] + ")";
    }
    function diffText(min) {
        if (min === 0) return T("같은 시간", "same time");
        var a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
        var s = EN ? (h ? h + " h" : "") + (m ? (h ? " " : "") + m + " min" : "") : (h ? h + "시간" : "") + (m ? (h ? " " : "") + m + "분" : "");
        return EN ? s + (min > 0 ? " ahead" : " behind") : s + (min > 0 ? " 빨라요" : " 느려요");
    }
    function dayDiff(p, q) {   // p 날짜가 q 날짜보다 며칠 뒤인지
        return Math.round((Date.UTC(p.y, p.mo - 1, p.d) - Date.UTC(q.y, q.mo - 1, q.d)) / 86400000);
    }
    function dayTag(n) {
        if (n === 0) return "";
        if (n === -1) return T("전날", "prev. day");
        if (n === 1) return T("다음 날", "next day");
        return (n > 0 ? "+" : "") + n + T("일", " d");
    }
    function sky(h) { return h >= 7 && h < 18 ? "☀️" : (h >= 5 && h < 7) || (h >= 18 && h < 20) ? "🌇" : "🌙"; }

    /* ---------- 아날로그 시계 (2026-11-28 23:2x: 밝은 베이지 판에 숫자 12개, 황동 테두리, 검정 바늘, 빨간 초침 — 직접 그림) ---------- */
    var NS = "http://www.w3.org/2000/svg";
    function sv(name, attrs, parent) {
        var n = document.createElementNS(NS, name);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
    }
    function defs(doc) {   // 모든 시계가 같이 쓰는 색 (문서마다 한 번)
        var s = sv("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute;width:0;height:0" });
        var d = sv("defs", {}, s);
        var g1 = sv("radialGradient", { id: "wtFace", cx: "50%", cy: "42%", r: "62%" }, d);
        [["0", "#fffdf8"], ["0.7", "#f7f0e2"], ["1", "#ece1cb"]].forEach(function (x) { sv("stop", { offset: x[0], "stop-color": x[1] }, g1); });
        var g2 = sv("linearGradient", { id: "wtBrass", x1: "0", y1: "0", x2: "1", y2: "1" }, d);
        [["0", "#f1e2c2"], ["0.45", "#c9a36a"], ["1", "#a98447"]].forEach(function (x) { sv("stop", { offset: x[0], "stop-color": x[1] }, g2); });
        (doc || document).body.appendChild(s);
    }
    defs();
    var DIAL_TEMPLATE = null;
    function dialTemplate() {   // 바늘을 뺀 시계 판은 한 번만 그려 두고 복사해 써요
        if (DIAL_TEMPLATE) return DIAL_TEMPLATE;
        var s = sv("svg", { viewBox: "-100 -100 200 200", class: "wt-dial", "aria-hidden": "true" });
        sv("circle", { r: 98, fill: "url(#wtBrass)" }, s);
        sv("circle", { r: 91, fill: "url(#wtFace)", stroke: "rgba(120,95,55,.35)", "stroke-width": 1 }, s);
        for (var i = 0; i < 60; i++) {
            var big = i % 5 === 0, a = i * 6 * Math.PI / 180, r1 = big ? 76 : 82, r2 = 87;
            sv("line", {
                x1: (Math.sin(a) * r1).toFixed(2), y1: (-Math.cos(a) * r1).toFixed(2),
                x2: (Math.sin(a) * r2).toFixed(2), y2: (-Math.cos(a) * r2).toFixed(2),
                stroke: big ? "#2b2f3a" : "#bfb29a", "stroke-width": big ? 3.2 : 1.3, "stroke-linecap": "round"
            }, s);
        }
        for (var n = 1; n <= 12; n++) {
            var b = n * 30 * Math.PI / 180;
            var tx = sv("text", {
                x: (Math.sin(b) * 62).toFixed(2), y: (-Math.cos(b) * 62).toFixed(2), "text-anchor": "middle", "dominant-baseline": "central",
                "font-size": n % 3 === 0 ? 19 : 15, "font-weight": n % 3 === 0 ? 700 : 600, fill: "#2b2f3a",
                "font-family": "'Helvetica Neue', Arial, sans-serif"
            }, s);
            tx.textContent = n;
        }
        DIAL_TEMPLATE = s;
        return s;
    }
    function makeDial() {
        var s = dialTemplate().cloneNode(true);
        var hh = sv("g", {}, s), mh = sv("g", {}, s), sh = sv("g", {}, s);
        sv("rect", { x: -3.6, y: -50, width: 7.2, height: 60, rx: 3.6, fill: "#1f2430" }, hh);
        sv("rect", { x: -2.6, y: -74, width: 5.2, height: 86, rx: 2.6, fill: "#1f2430" }, mh);
        sv("line", { x1: 0, y1: 20, x2: 0, y2: -80, stroke: "#d64545", "stroke-width": 1.8, "stroke-linecap": "round" }, sh);
        sv("circle", { cx: 0, cy: 16, r: 4, fill: "#d64545" }, sh);
        sv("circle", { r: 5.2, fill: "#d64545" }, s);
        sv("circle", { r: 2, fill: "#fff" }, s);
        return { svg: s, h: hh, m: mh, s: sh };
    }
    function setDial(dl, p) {
        dl.h.setAttribute("transform", "rotate(" + ((p.h % 12) * 30 + p.mi * 0.5) + ")");
        dl.m.setAttribute("transform", "rotate(" + (p.mi * 6 + p.s * 0.1) + ")");
        dl.s.setAttribute("transform", "rotate(" + p.s * 6 + ")");
    }

    /* ---------- 화면 ---------- */
    var $ = function (id) { return document.getElementById(id); };
    var grid = $("wtGrid"), addSel = $("wtAdd"), fmtBtn = $("wtFmt"), resetBtn = $("wtReset"), pipBtn = $("wtPip");
    var cards = [];

    function render() {
        grid.innerHTML = "";
        cards = [];
        S.list.forEach(function (id) {
            var c = city(id);
            if (!c) return;
            var el = document.createElement("div");
            el.className = "wt-card" + (id === S.base ? " base" : "");
            el.setAttribute("role", "button");
            el.tabIndex = 0;
            el.title = id === S.base ? T("기준 도시", "Reference city") : T("누르면 이 도시를 기준으로 시차를 보여 드려요", "Click to compare other cities with this one");
            el.innerHTML =
                '<div class="wt-top"><span class="wt-name"></span><span class="wt-sky"></span></div>' +
                '<div class="wt-country"></div>' +
                '<div class="wt-time"></div>' +
                '<div class="wt-date"></div>' +
                '<div class="wt-diff"></div>' +
                (S.list.length > 1 ? '<button type="button" class="wt-x" aria-label="' + T("빼기", "Remove") + '">×</button>' : "");
            el.querySelector(".wt-name").textContent = nameOf(c);
            el.querySelector(".wt-country").textContent = countryOf(c);
            el.addEventListener("click", function (e) {
                if (e.target.closest(".wt-x")) {
                    S.list = S.list.filter(function (x) { return x !== id; });
                    if (S.base === id) S.base = S.list[0];
                    save(); render(); fillAdd(); conv(); return;
                }
                if (S.base !== id) { S.base = id; save(); render(); }
            });
            el.addEventListener("keydown", function (e) { if (e.target === el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); el.click(); } });
            grid.appendChild(el);
            var dial = makeDial();
            el.appendChild(dial.svg);
            cards.push({ c: c, el: el, dial: dial, time: el.querySelector(".wt-time"), date: el.querySelector(".wt-date"), diff: el.querySelector(".wt-diff"), sky: el.querySelector(".wt-sky") });
        });
        tick(true);
    }
    var lastMin = -1;
    function tick(force) {
        var now = Date.now();
        var base = city(S.base) || LOCAL, bo = offsetMin(base.tz, now);
        var minute = Math.floor(now / 60000);
        cards.forEach(function (k) {
            var p = parts(k.c.tz, now);
            k.time.innerHTML = timeHTML(p, true);
            setDial(k.dial, p);
            if (force || minute !== lastMin) {
                k.date.textContent = dateText(p);
                var isBase = k.c.id === S.base;
                var dst = isDST(k.c.tz, now) ? ' <span class="wt-badge dst">' + T("서머타임", "DST") + "</span>" : "";
                k.diff.innerHTML = (isBase ? '<span class="wt-badge base">' + T("기준", "Reference") + "</span>" : T(nameOf(base) + "보다 ", "") + diffText(offsetMin(k.c.tz, now) - bo) + T("", " vs " + nameOf(base))) + dst;
                k.sky.textContent = sky(p.h);
                k.el.classList.toggle("night", p.h < 6 || p.h >= 20);
            }
        });
        if (force || minute !== lastMin) { lastMin = minute; pipRender(); }
        pipTick();
    }
    function fillAdd() {
        addSel.innerHTML = "";
        var o = document.createElement("option");
        o.value = ""; o.disabled = o.hidden = true; o.textContent = T("+ 도시 추가", "+ Add a city");
        addSel.appendChild(o); o.selected = true;
        var all = [LOCAL].concat(CITIES.slice().sort(function (a, b) { return nameOf(a).localeCompare(nameOf(b), EN ? "en" : "ko"); }));
        all.forEach(function (c) {
            if (S.list.indexOf(c.id) >= 0) return;
            var op = document.createElement("option");
            op.value = c.id;
            op.textContent = nameOf(c) + " — " + countryOf(c);
            addSel.appendChild(op);
        });
        // 시간 바꿔 보기의 도시 목록
        var cs = $("wtConvCity"), keep = cs.value || S.base;
        cs.innerHTML = "";
        all.forEach(function (c) {
            var op = document.createElement("option");
            op.value = c.id; op.textContent = nameOf(c);
            cs.appendChild(op);
        });
        cs.value = city(keep) ? keep : S.base;
    }
    addSel.addEventListener("change", function () {
        var id = addSel.value;
        if (!id) return;
        if (S.list.indexOf(id) < 0) S.list.push(id);
        save(); render(); fillAdd(); conv();
    });
    function fmtLabel() { fmtBtn.textContent = S.h12 ? T("24시간으로 보기", "Show 24-hour") : T("오전·오후로 보기", "Show AM/PM"); }
    fmtBtn.addEventListener("click", function () { S.h12 = !S.h12; save(); fmtLabel(); tick(true); conv(); });
    resetBtn.addEventListener("click", function () {
        S.list = DEF_LIST.slice(); S.base = DEF_BASE; save(); render(); fillAdd(); conv();
    });

    /* ---------- 시간 바꿔 보기 (회의 시간 맞추기) ---------- */
    var cCity = $("wtConvCity"), cDate = $("wtConvDate"), cTime = $("wtConvTime"), cNow = $("wtConvNow"), cOut = $("wtConvOut");
    function setNow() {
        var c = city(cCity.value) || LOCAL, p = parts(c.tz, Date.now());
        cDate.value = p.y + "-" + pad(p.mo) + "-" + pad(p.d);
        cTime.value = pad(p.h) + ":" + pad(p.mi);
    }
    function conv() {
        var c = city(cCity.value) || LOCAL;
        var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cDate.value), tm = /^(\d{1,2}):(\d{2})/.exec(cTime.value);
        if (!dm || !tm) { cOut.innerHTML = '<p class="tp-empty">' + T("날짜와 시각을 넣어 주세요.", "Enter a date and time.") + "</p>"; return; }
        var t = zonedToUtc(c.tz, +dm[1], +dm[2], +dm[3], +tm[1], +tm[2]);
        var src = parts(c.tz, t);
        var rows = S.list.filter(function (id) { return id !== c.id; }).map(city).filter(Boolean);
        var html = '<table class="wt-conv"><thead><tr><th>' + T("도시", "City") + "</th><th>" + T("그곳 시각", "Local time") + "</th><th>" + T("날짜", "Date") + "</th><th>" + T("이때 그곳은", "Then it's") + "</th></tr></thead><tbody>";
        html += '<tr class="src"><td>' + esc(nameOf(c)) + "</td><td><b>" + timeText(src) + "</b></td><td>" + dateText(src) + '</td><td><span class="wt-badge base">' + T("기준", "Reference") + "</span></td></tr>";
        rows.forEach(function (r) {
            var p = parts(r.tz, t), dd = dayDiff(p, src), tag = dayTag(dd);
            /* 12-12: 아이콘과 글자를 맞춤 (예전엔 새벽 5~7시가 🌇 + "한밤"으로 나왔음) */
            var h = p.h;
            var kind = h >= 9 && h < 18 ? ["work", "☀️", T("업무 시간", "work hours")]
                     : h >= 7 && h < 9 ? ["eve", "🌤️", T("아침", "morning")]
                     : h >= 18 && h < 22 ? ["eve", h < 20 ? "🌇" : "🌙", T("저녁", "evening")]
                     : h >= 5 && h < 7 ? ["eve", "🌅", T("새벽", "early morning")]
                     : ["night", "🌙", T("한밤", "night")];
            html += "<tr><td>" + esc(nameOf(r)) + "</td><td><b>" + timeText(p) + "</b>" + (tag ? ' <span class="wt-day">' + tag + "</span>" : "") + "</td><td>" + dateText(p) + '</td><td><span class="wt-badge ' + kind[0] + '">' + kind[1] + " " + kind[2] + "</span></td></tr>";
        });
        html += "</tbody></table>";
        cOut.innerHTML = html;
    }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); }
    cCity.addEventListener("change", conv);
    cDate.addEventListener("input", conv);
    cTime.addEventListener("input", conv);
    cNow.addEventListener("click", function () { setNow(); conv(); });

    /* ---------- 📌 항상 위에 띄우기 (작은 창) ---------- */
    var pip = null, pipRows = [];
    var PIP_CSS =
        "html,body{margin:0;height:100%;background:#faf8f3;color:#1b2438;font-family:'Noto Sans KR','Malgun Gothic',sans-serif;overflow:hidden}" +
        "body{display:flex;flex-direction:column;justify-content:center;padding:6px 10px;box-sizing:border-box;gap:2px}" +
        ".r{display:flex;align-items:center;gap:8px;padding:3px 0;border-bottom:1px solid #ece6da}" +
        ".r:last-child{border-bottom:0}.n{flex:1;min-width:0;font-size:13px;color:#5d6577;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".t{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em}.t small{font-size:12px;color:#b0884a;margin-left:3px}" +
        ".d{font-size:11px;color:#9a7340;min-width:44px;text-align:right}.r.base .n{color:#9a7340;font-weight:700}" +
        ".wt-dial{width:30px;height:30px;flex:none;filter:drop-shadow(0 1px 2px rgba(70,55,30,.25))}";
    function pipRender() {
        if (!pip || pip.closed) return;
        var doc = pip.document;
        doc.body.innerHTML = "";
        defs(doc);
        pipRows = [];
        var now = Date.now(), base = city(S.base) || LOCAL, bo = offsetMin(base.tz, now);
        S.list.forEach(function (id) {
            var c = city(id); if (!c) return;
            var r = doc.createElement("div");
            r.className = "r" + (id === S.base ? " base" : "");
            r.innerHTML = '<span class="n"></span><span class="t"></span><span class="d"></span>';
            var dial = makeDial();
            r.insertBefore(dial.svg, r.firstChild);
            r.querySelector(".n").textContent = nameOf(c);
            var dmin = offsetMin(c.tz, now) - bo;
            r.querySelector(".d").textContent = id === S.base ? T("기준", "ref.") : (dmin === 0 ? "±0" : (dmin > 0 ? "+" : "−") + (Math.abs(dmin) % 60 ? (Math.abs(dmin) / 60).toFixed(1) : Math.abs(dmin) / 60) + T("시간", "h"));
            doc.body.appendChild(r);
            pipRows.push({ c: c, t: r.querySelector(".t"), dial: dial });
        });
    }
    function pipTick() {
        if (!pip || pip.closed) return;
        var now = Date.now();
        pipRows.forEach(function (k) {
            var p = parts(k.c.tz, now);
            setDial(k.dial, p);
            if (S.h12) k.t.innerHTML = (p.h % 12 || 12) + ":" + pad(p.mi) + "<small>" + (p.h < 12 ? T("오전", "AM") : T("오후", "PM")) + "</small>";
            else k.t.textContent = pad(p.h) + ":" + pad(p.mi);
        });
    }
    var pipTimer = null;
    async function openPip() {
        if (pip && !pip.closed) { pip.close(); return; }
        var h = Math.min(640, 26 + S.list.length * 38), w = 300;
        var win = null;
        if ("documentPictureInPicture" in window) {
            try { win = await window.documentPictureInPicture.requestWindow({ width: w, height: h }); } catch (e) { win = null; }
        }
        if (!win) {
            try { win = window.open("", "wtMini", "popup=yes,width=" + w + ",height=" + h); } catch (e) { win = null; }
            if (!win) { alert(T("작은 창을 열지 못했어요. 브라우저의 팝업 차단을 풀어 주세요.", "Couldn't open the small window. Please allow pop-ups.")); return; }
            try { win.document.body.innerHTML = ""; } catch (e) { return; }
        }
        pip = win;
        var st = win.document.createElement("style");
        st.textContent = PIP_CSS;
        win.document.head.appendChild(st);
        win.document.title = T("세계 시계", "World clock");
        pipRender(); pipTick();
        // 홈 탭이 가려져도 멈추지 않게 작은 창의 시계로 갱신
        pipTimer = win.setInterval(function () { tick(false); }, 1000);
        win.addEventListener("pagehide", function () { pip = null; pipBtnLabel(); });
        pipBtnLabel();
    }
    function pipBtnLabel() { pipBtn.textContent = pip && !pip.closed ? T("📌 작은 창 닫기", "📌 Close small window") : T("📌 항상 위에 띄우기", "📌 Keep on top"); }
    pipBtn.addEventListener("click", openPip);
    window.addEventListener("pagehide", function () { if (pip && !pip.closed) pip.close(); });

    /* ---------- 시작 ---------- */
    fmtLabel();
    render();
    fillAdd();
    cCity.value = S.base;
    setNow();
    conv();
    pipBtnLabel();
    (function loop() {
        tick(false);
        setTimeout(loop, 1000 - (Date.now() % 1000) + 10);
    })();
    document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(true); });

    // 시험용
    window.__wt = { parts: parts, offsetMin: offsetMin, zonedToUtc: zonedToUtc, isDST: isDST, S: S };
})();
