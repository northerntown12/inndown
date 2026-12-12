window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */

/* =====================================================================
   spare.js — 홈 빨간 칸 졸라맨 애니메이션
   2026-12-05 21:3x 새 이야기 "크리스마스 저녁" (약 52초 반복, 21:4x 거실 배치 바꿈):
     ① 퇴근길 붐비는 거리(전구 줄·MERRY XMAS 간판·초승달, 털모자·목도리)
     ② 집 도착(문 리스·지붕 전구·굴뚝 연기) "다 왔다~"
     ③ 가벼운 옷차림으로 창밖 — 눈이 내림 "눈이다…"
     ④ 집 안: 크리스마스트리·벽난로 "와~"
     ⑤ 턴테이블 바늘 → 레코드가 돌고 ♪
     ⑥ 커피잔을 들고 소파에 앉음
     ⑦ 웃으며 커피 + 음악에 고개 까딱 (17초): 두 모금 → 잔 든 채 고개 돌려 창밖 눈 구경 → 다시 한 모금 (12-09)
     ⑧ 행복한 미소로 소파에서 잠듦 "Zzz"
   예전 이야기(사무실 → 상자 → 퇴근 → 가족 → 폰 보며 ㅋㅋㅋ)는 깃허브 기록 / spare-old-1205.js
   ===================================================================== */
(function () {
    "use strict";

    var box = document.getElementById("spare-widget");
    if (!box) return;

    var NS = "http://www.w3.org/2000/svg";
    var TORSO = 19, TH = 11, SH = 11, UA = 9, FA = 9, HR = 5.5;   // 몸 치수 (화면 120 x 80 기준)
    var SL = [90, 2], SR = [88, 8];                               // 앉은 다리
    var FL = 70;                                                  // 바닥 높이

    function mk(tag, attrs, parent) {
        var e = document.createElementNS(NS, tag);
        for (var k in attrs) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    }

    /* ---------- 수학 도우미 ---------- */
    function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function smooth(v) { v = clamp(v); return v * v * (3 - 2 * v); }
    function rad(a) { return a * Math.PI / 180; }
    function P(x, y) { return x.toFixed(1) + " " + y.toFixed(1); }
    function lerp(a, b, w) { return a + (b - a) * w; }
    function lerpArr(a, b, w) { return a.map(function (v, i) { return v + (b[i] - v) * w; }); }
    function win(t, a, b) { return clamp((t - a) / 0.25) * clamp((b - t) / 0.25); }
    function blink(t, ph, sp) { return 0.25 + 0.75 * Math.max(0, Math.sin(t * (sp || 3) + ph)); }

    /* ---------- 그림 틀 ---------- */
    var wrap = document.createElement("div");
    wrap.className = "spare-scene";
    var svg = mk("svg", { viewBox: "0 0 120 80", preserveAspectRatio: "xMidYMid meet", "aria-hidden": "true" }, wrap);
    var defs = mk("defs", {}, svg);
    var clip = mk("clipPath", { id: "spWinClip" }, defs);
    mk("rect", { x: 59, y: 17, width: 42, height: 36 }, clip);
    var clip2 = mk("clipPath", { id: "spLivClip" }, defs);
    mk("rect", { x: 26, y: 4, width: 86, height: 25 }, clip2);   // 12-06 20시 거실 창 2배 (예전 x19 y7 60×17)
    var root = mk("g", { fill: "none", stroke: "#fff", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);

    function layer(paths, sw) {
        var g = mk("g", { "stroke-width": sw || 1.4 }, root);
        (paths || []).forEach(function (d) { mk("path", { d: d }, g); });
        return g;
    }
    function dot(parent, x, y, r) { return mk("circle", { cx: x, cy: y, r: r || 0.8, fill: "#fff", stroke: "none" }, parent); }
    function txt(parent, s, x, y, size, extra) {
        var e = mk("text", Object.assign({ x: x, y: y, "font-size": size, "font-weight": 700,
            "font-family": "Gaegu, 'Malgun Gothic', sans-serif", fill: "#fff", stroke: "none" }, extra || {}), parent);
        e.textContent = s;
        return e;
    }
    // 2차 곡선 위의 점들 (전구 줄)
    function quadPts(p0, p1, p2, n) {
        var out = [];
        for (var i = 1; i < n; i++) {
            var s = i / n, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
            out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]);
        }
        return out;
    }

    var FLOOR = "M2 " + FL + " H118";
    var bulbs = [];   // 반짝이는 점들 { el, ph, sp, bg }

    /* ① 거리 */
    var bgCity = layer([FLOOR,
        "M2 70 V30 H20 V70", "M20 70 V38 H36 V70",              // 왼쪽 건물
        "M86 70 V34 H104 V70", "M104 70 V26 H118 V70",           // 오른쪽 건물
        "M88 40 H102 V46 H88 Z",                                 // 간판 틀
        "M54 70 V38 M54 38 Q58 37 59 40",                        // 가로등
        "M76 6 a4 4 0 1 0 2.4 7.2 a3.2 3.2 0 1 1 -2.4 -7.2"]);  // 초승달
    var cityWin = layer(["M5 34 h3 v3 h-3 Z M12 34 h3 v3 h-3 Z M5 44 h3 v3 h-3 Z M12 44 h3 v3 h-3 Z M5 54 h3 v3 h-3 Z M12 54 h3 v3 h-3 Z",
        "M24 42 h3 v3 h-3 Z M30 42 h3 v3 h-3 Z M24 52 h3 v3 h-3 Z M30 52 h3 v3 h-3 Z",
        "M90 52 h3 v3 h-3 Z M96 52 h3 v3 h-3 Z M108 32 h3 v3 h-3 Z M108 42 h3 v3 h-3 Z M108 52 h3 v3 h-3 Z"], 0.9);
    bgCity.appendChild(cityWin);
    txt(bgCity, "MERRY XMAS", 95, 44.6, 3.3, { "text-anchor": "middle", "font-family": "'Segoe UI', Arial, sans-serif", "letter-spacing": "0.2" });
    mk("path", { d: "M2 18 Q31 28 60 18 Q89 28 118 18", "stroke-width": 0.7 }, bgCity);   // 전구 줄
    quadPts([2, 18], [31, 28], [60, 18], 7).concat(quadPts([60, 18], [89, 28], [118, 18], 7)).forEach(function (q, i) {
        bulbs.push({ el: dot(bgCity, q[0], q[1] + 1.2, 0.95), ph: i * 1.7, sp: 3.2 });
    });
    [[64, 4], [100, 8], [44, 9], [24, 5]].forEach(function (q, i) { bulbs.push({ el: dot(bgCity, q[0], q[1], 0.45), ph: i * 2.3, sp: 1.6 }); });   // 별
    var lampGlow = dot(bgCity, 58.6, 41.3, 1.1);

    /* ② 집 앞 */
    var bgHouse = layer([FLOOR,
        "M58 44 V70 M104 44 V70 M53 44 L81 22 L109 44",           // 집 벽·지붕
        "M92 30 V20 H98 V35",                                     // 굴뚝
        "M76 70 V52 H86 V70",                                     // 문
        "M62 50 H72 V60 H62 Z M67 50 V60 M62 55 H72",             // 창
        "M30 32 L24 44 H36 Z M30 38 L22 52 H38 Z M28 52 V56 H32 V52",   // 작은 나무
        "M14 6 a4 4 0 1 0 2.4 7.2 a3.2 3.2 0 1 1 -2.4 -7.2"]);   // 초승달
    mk("circle", { cx: 81, cy: 57, r: 2.4, "stroke-width": 1.2 }, bgHouse);                  // 리스
    mk("path", { d: "M80 59.2 l1 1.4 l1 -1.4", "stroke-width": 0.9 }, bgHouse);             // 리본
    var smoke = mk("path", { d: "", "stroke-width": 1.1 }, bgHouse);
    [[57, 41], [62, 37], [67, 33], [72, 29], [77, 25.5], [85, 25.5], [90, 29], [95, 33], [100, 37], [105, 41]].forEach(function (q, i) {
        bulbs.push({ el: dot(bgHouse, q[0], q[1] + 1.4, 0.9), ph: i * 1.3, sp: 3.6 });
    });
    bulbs.push({ el: dot(bgHouse, 30, 31, 0.9), ph: 0.5, sp: 2.2 });
    bulbs.push({ el: dot(bgHouse, 27, 47, 0.7), ph: 1.5, sp: 2.6 });
    bulbs.push({ el: dot(bgHouse, 33, 49, 0.7), ph: 2.7, sp: 2.4 });

    /* ③ 창가 */
    var bgWindow = layer([FLOOR,
        "M58 16 H102 V54 H58 Z M80 16 V54 M58 35 H102",           // 창틀
        "M55 54 H105",                                            // 창턱
        "M50 12 H110", "M55 12 Q50 34 56 58", "M105 12 Q110 34 104 58"]);   // 커튼
    var outside = mk("g", { "clip-path": "url(#spWinClip)" }, bgWindow);
    mk("path", { d: "M58 48 L66 42 L74 48 M84 50 L92 43 L100 50", "stroke-width": 0.9 }, outside);   // 창밖 지붕
    var flakes = [];
    for (var fi = 0; fi < 18; fi++) flakes.push({ el: dot(outside, 0, 0, fi % 3 ? 0.55 : 0.8), i: fi });

    /* ④~⑧ 거실 (12-05 21:4x 배치: 왼쪽부터 소파 · 트리 · 선반 위 턴테이블 · 벽난로, 벽에 큰 유리창) */
    var bgLiving = layer([FLOOR,
        "M25 3 H113 V30 H25 Z M54.3 3 V30 M83.7 3 V30", "M23 30 H115",                        // 큰 유리창 (3칸) + 창턱 — 12-06 20시 넓이 2배 (예전 62×19 → 88×27, 소파 머리 피해 오른쪽으로)
        "M9 60 V41 M9 60 H30 M11 60 V70 M28 60 V70 M30 60 V52 M9 41 q1.5 -1.5 3 0",            // 소파 (맨 왼쪽)
        "M45 31 L39 40 H51 Z M45 36 L37 49 H53 Z M45 44 L35 60 H55 Z M43 60 V65 H47 V60",    // 트리
        "M33 70 V64 H40 V70 M36.5 64 V70 M33 67 H40 M35 64 q1.5 -2 1.5 0 q0 -2 1.5 0",        // 선물 상자
        "M57 55 H80 M59 55 V70 M78 55 V70 M59 62 H78",                                        // 선반
        "M63 55 V52 H77 V55",                                                                 // 턴테이블 몸통
        "M84 70 V44 H106 V70 M82 44 H108 M88 70 V57 Q95 49 102 57 V70 M89 69 H101",          // 벽난로
        "M89 44 V48 H91 V50 H88 M99 44 V48 H101 V50 H98"]);                                   // 양말
    var livOut = mk("g", { "clip-path": "url(#spLivClip)" }, bgLiving);
    mk("path", { d: "M29 27 L40 20 L51 27 M86 28 L97 20.5 L108 28", "stroke-width": 0.8 }, livOut);   // 창밖 지붕 (12-06 20시 큰 창에 맞춤)
    var flakes2 = [];
    for (var fj = 0; fj < 22; fj++) flakes2.push({ el: dot(livOut, 0, 0, fj % 3 ? 0.5 : 0.75), i: fj });
    mk("path", { d: "M45 26.6 l0.9 2 2.1 0.2 -1.6 1.4 0.5 2.1 -1.9 -1.1 -1.9 1.1 0.5 -2.1 -1.6 -1.4 2.1 -0.2 Z", fill: "#fff", "stroke-width": 0.6 }, bgLiving);   // 별
    [[42, 39], [48, 38], [40, 47], [45, 45], [50, 47], [38, 57], [43, 54], [48, 57], [52, 55]].forEach(function (q, i) {
        bulbs.push({ el: dot(bgLiving, q[0], q[1], 0.85), ph: i * 1.9, sp: 2.8 });
    });
    var flame = mk("path", { d: "", "stroke-width": 1.2 }, bgLiving);
    mk("ellipse", { cx: 70, cy: 51.4, rx: 5.6, ry: 1.3, "stroke-width": 1 }, bgLiving);     // 레코드
    var recDot = dot(bgLiving, 70, 51.4, 0.55);
    var arm = mk("path", { d: "", "stroke-width": 1 }, bgLiving);                            // 톤암
    var tableMug = mk("g", { "stroke-width": 1 }, root);
    var notes = ["\u266A", "\u266B", "\u266A"].map(function (s) { return txt(root, s, 0, 0, 6); });

    /* ---------- 사람 ---------- */
    function hairPath(type, k) {
        var r = HR * k, d = "", j;
        function f(v) { return v.toFixed(2); }
        if (type === "man") {
            [-62, -31, 0, 31, 62].forEach(function (deg, n) {
                var a = rad(deg), dx = Math.sin(a), dy = -Math.cos(a), px = -dy, py = dx;
                var L = 4.4 - Math.abs(deg) / 62 * 0.9, A = 0.85, flip = n % 2 ? -1 : 1;
                for (j = 0; j <= 10; j++) {
                    var tt = j / 10, w = flip * A * Math.sin(tt * Math.PI * 2.5) * (0.4 + 0.6 * tt);
                    d += (j ? "L" : "M") + f(dx * (r + L * tt) + px * w) + " " + f(dy * (r + L * tt) + py * w);
                }
            });
        } else if (type === "kid") {
            [-38, 0, 38].forEach(function (deg) {
                var a = rad(deg), dx = Math.sin(a), dy = -Math.cos(a);
                d += "M" + f(dx * r) + " " + f(dy * r) + "L" + f(dx * (r + 2.6)) + " " + f(dy * (r + 2.6));
            });
        } else if (type === "woman") {
            var e = r + 4.4;
            d += "M" + f(-r - 1.1) + " " + f(e) +
                 "C" + f(-r - 2.1) + " " + f(r * 0.4) + " " + f(-r - 2.0) + " " + f(-r * 1.05) + " " + f(0) + " " + f(-r - 1.5) +
                 "C" + f(r + 2.0) + " " + f(-r * 1.05) + " " + f(r + 2.1) + " " + f(r * 0.4) + " " + f(r + 1.1) + " " + f(e);
            d += "M" + f(-r - 1.1) + " " + f(e) + "q-0.7 0.7 -1.7 0.4M" + f(r + 1.1) + " " + f(e) + "q0.7 0.7 1.7 0.4";
            d += "M" + f(-r * 0.9) + " " + f(-r * 0.35) + "Q" + f(-r * 0.15) + " " + f(-r * 0.2) + " " + f(r * 0.45) + " " + f(-r * 0.98);
        }
        return d;
    }

    function makeFig(k, hairType, withWear) {
        var g = mk("g", { "stroke-width": (2.2 * (0.55 + 0.45 * k)).toFixed(2) }, root);
        var body = mk("path", { d: "" }, g);
        var head = mk("circle", { r: HR * k, cx: 0, cy: 0 }, g);
        var hair = mk("path", { d: hairPath(hairType, k),
            "stroke-width": hairType === "woman" ? 1.35 : hairType === "kid" ? 1.0 : 1.1 }, g);
        var f = { k: k, g: g, body: body, head: head, hair: hair };
        if (withWear) {   // 털모자 + 목도리 (주인공, 밖에서만)
            f.hat = mk("g", { "stroke-width": 1.3 }, g);
            mk("path", { d: "M-5.7 -1.6 Q-5 -8.6 0 -8.8 Q5 -8.6 5.7 -1.6 Z M-6.2 -1.6 H6.2", fill: "#d62839" }, f.hat);
            mk("circle", { cx: 0, cy: -10, r: 1.4, fill: "#fff", stroke: "none" }, f.hat);
            f.scarf = mk("path", { d: "", "stroke-width": 1.7 }, g);
            // 얼굴: 웃음(^^ + 미소) / 잠(감은 눈 + 미소)
            f.smile = mk("g", { "stroke-width": 1.1 }, g);
            mk("path", { d: "M-3.6 -0.8 l1.5 -1.6 l1.5 1.6 M0.6 -0.8 l1.5 -1.6 l1.5 1.6 M-2.4 1.6 Q0 4.3 2.4 1.6" }, f.smile);
            f.sleep = mk("g", { "stroke-width": 1.1 }, g);
            mk("path", { d: "M-3.7 -1.3 q1.6 1.5 3.2 0 M0.5 -1.3 q1.6 1.5 3.2 0 M-2.2 1.8 Q0 3.9 2.2 1.8" }, f.sleep);
        }
        return f;
    }

    // 지나가는 사람들 (거리 장면, 주인공 뒤)
    var crowd = [
        { f: makeFig(0.85, "woman"), x0: 120, v: -9.5, fr: 1.8, a: 0.55 },
        { f: makeFig(0.55, "kid"),   x0: 129, v: -9.5, fr: 2.9, a: 0.55 },
        { f: makeFig(0.8, "none"),   x0: 10,  v: 7.5,  fr: 1.7, a: 0.5 },
        { f: makeFig(0.78, "man"),   x0: 70,  v: -12,  fr: 2.1, a: 0.5 },
        { f: makeFig(0.82, "none"),  x0: 40,  v: -8,   fr: 1.7, a: 0.45 }
    ];
    var main = makeFig(1, "none", true);

    // 커피잔 (손에 / 탁자 위): 손잡이가 (0,0) 근처
    var MUG = "M1 -3.4 H4.4 V0 Q4.4 0.8 3.6 0.8 H1.8 Q1 0.8 1 0 Z M1 -2.6 Q-0.8 -2.6 -0.8 -1.4 Q-0.8 -0.2 1 -0.2";
    var mug = mk("g", { "stroke-width": 1 }, root);
    mk("path", { d: MUG }, mug);
    var steam = mk("path", { d: "", "stroke-width": 0.8 }, mug);
    mk("path", { d: MUG }, tableMug);
    tableMug.setAttribute("transform", "translate(57.6 54.2)");

    /* 말풍선 글자는 장면이 정해진 뒤 아래에서 만듦 */
    var zzz = ["Z", "Z", "Z"].map(function (s, i) { return txt(root, s, 0, 0, 6.3 + i * 2.1, { "font-family": "'Arial Black', 'Segoe UI', Arial, sans-serif", "font-weight": 900, stroke: "#d62839", "stroke-width": 2.4, "paint-order": "stroke" }); });   // 12-05 23:1x 크고 진하게 → 23:3x 30% 줄임 (6.3·8.4·10.5)   // 12-05 22:4x 더 크게 (예전 4~6.4)

    box.appendChild(wrap);

    /* ---------- 몸 계산 ---------- */
    function limb(x, y, a1, l1, a2, l2) {
        var mx = x + Math.sin(rad(a1)) * l1, my = y + Math.cos(rad(a1)) * l1;
        return { mx: mx, my: my, ex: mx + Math.sin(rad(a2)) * l2, ey: my + Math.cos(rad(a2)) * l2 };
    }
    function ik(sx, sy, tx, ty, l1, l2, mode) {
        var dx = tx - sx, dy = ty - sy, dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        var d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, dist));
        var kk = d / dist;
        tx = sx + dx * kk; ty = sy + dy * kk;
        var th = Math.atan2(dx, dy);
        var al = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
        var best = null;
        [-1, 1].forEach(function (sg) {
            var a1 = th + sg * al, ex = sx + Math.sin(a1) * l1, ey = sy + Math.cos(a1) * l1;
            var sc = mode === "low" ? ey : mode === "high" ? -ey : mode === "left" ? -ex : ex;
            if (!best || sc > best.sc) best = { sc: sc, a1: a1, ex: ex, ey: ey };
        });
        var a2 = Math.atan2(tx - best.ex, ty - best.ey);
        return [best.a1 * 180 / Math.PI, a2 * 180 / Math.PI];
    }

    /* 포즈 = [엉덩이x, 엉덩이y, 몸기울기, 머리dx, 머리dy, 팔A위·아래, 팔B위·아래, 다리A위·아래, 다리B위·아래, 웃음, 잔 쥠, 잠, 모자·목도리, 창밖 보기] */
    function mkPose(o) {
        var A = o.A || [-14, -10], B = o.B || [14, 10], L = o.L || [-6, -6], R = o.R || [6, 6];
        return [o.x || 0, o.y == null ? 48 : o.y, o.lean || 0, o.hdx || 0, o.hdy || 0,
                A[0], A[1], B[0], B[1], L[0], L[1], R[0], R[1], o.smile || 0, o.hold || 0, o.sleep || 0, o.wear || 0, o.look || 0];   // look = 창밖 보기 (12-09)
    }
    function shoulder(p) {
        var l = rad(p[2]);
        return [p[0] + Math.sin(l) * (TORSO - 2.5), p[1] - Math.cos(l) * (TORSO - 2.5)];
    }
    function headC(p) {
        var l = rad(p[2]), ux = Math.sin(l), uy = -Math.cos(l);
        return [p[0] + ux * (TORSO + HR) + p[3], p[1] + uy * (TORSO + HR) + p[4]];
    }
    function setArm(p, which, tx, ty, mode) {
        var s = shoulder(p), a = ik(s[0], s[1], tx, ty, UA, FA, mode);
        p[which === "A" ? 5 : 7] = a[0];
        p[which === "A" ? 6 : 8] = a[1];
    }
    function walkP(t, dir, amp, freq) {
        var ph = t * 2 * Math.PI * freq, s = Math.sin(ph), c = Math.cos(ph), r = 1 - amp;
        var th1 = 32 * s * amp * dir, th2 = -32 * s * amp * dir;
        var ar1 = -26 * s * amp * dir, ar2 = 26 * s * amp * dir;
        return {
            L: [th1 - 6 * r, th1 - 28 * Math.max(0, c) * amp * dir - 6 * r],
            R: [th2 + 6 * r, th2 - 28 * Math.max(0, -c) * amp * dir + 6 * r],
            A: [ar1 - 14 * r, ar1 + 22 * dir * amp - 10 * r],
            B: [ar2 + 14 * r, ar2 + 22 * dir * amp + 10 * r],
            y: 48 - 1.2 * Math.abs(s) * amp,
            lean: 5 * dir * amp
        };
    }
    function sitPose(o) {
        return mkPose(Object.assign({ x: 16, y: 59, lean: -10, L: SL, R: SR }, o));
    }

    /* ---------- 장면들 ---------- */
    var TONE = [66.4, 50.2];    // 톤암 머리(바늘) 내린 자리

    function sCity(t, u) {                      // ① 퇴근길
        var w = walkP(t, 1, 1, 2);
        var m = mkPose({ x: 4 + 104 * clamp(u / 7), y: w.y, lean: w.lean, A: w.A, B: w.B, L: w.L, R: w.R, wear: 1 });
        var cr = crowd.map(function (c) {
            var x = ((c.x0 + c.v * u) % 150 + 150) % 150 - 15, dir = c.v > 0 ? 1 : -1, k = c.f.k;
            var cw = walkP(t + c.x0, dir, 1, c.fr);
            return { f: c.f, a: c.a, p: mkPose({ x: x, y: FL - 22 * k + (cw.y - 48) * k, lean: cw.lean, A: cw.A, B: cw.B, L: cw.L, R: cw.R }) };
        });
        return { m: m, crowd: cr };
    }
    function sHouse(t, u) {                     // ② 집 앞
        var amp = 1 - smooth((u - 3.0) / 0.25);
        var w = walkP(t, 1, amp, 2);
        return { m: mkPose({ x: 6 + 75 * clamp(u / 3.1), y: w.y, lean: w.lean, A: w.A, B: w.B, L: w.L, R: w.R, wear: 1 }) };
    }
    function sWindow(t, u) {                    // ③ 창가
        var m = mkPose({ x: 44, lean: 2, hdx: 0.6, hdy: -0.6 + 0.3 * Math.sin(u * 1.4), smile: smooth((u - 2.2) / 0.6) * 0.9,
            A: [-12, -8] });
        var reach = smooth((u - 1.0) / 0.9) * (1 - smooth((u - 5.6) / 0.8));
        setArm(m, "B", lerp(m[0] + 9, 59.5, reach), lerp(56, 38, reach), "low");
        return { m: m };
    }
    var SIT_X = 16, MUG_REST = [24, 52], MUG_LAP = [22.5, 57.5];
    function sReveal(t, u) {                    // ④ 집 안 (선반 앞에 서서 둘러봄)
        var look = Math.sin(u * 1.1);
        var m = mkPose({ x: 70, lean: -1 + 1.5 * look, hdx: 1.2 * look, smile: smooth((u - 1.0) / 0.6) });
        setArm(m, "A", 63, 58, "low");
        setArm(m, "B", 76, 58, "low");
        return { m: m };
    }
    function sNeedle(t, u) {                    // ⑤ 바늘
        var reach = smooth((u - 0.2) / 0.8) * (1 - smooth((u - 2.0) / 0.7));
        var m = mkPose({ x: 70, lean: -10 * reach, hdx: -0.6, hdy: 0.8 * reach, smile: 1 });
        var down = smooth((u - 1.05) / 0.3);
        setArm(m, "A", lerp(63, TONE[0] - 0.3, reach), lerp(58, TONE[1] - 1.6 + 1.4 * down, reach), "low");
        setArm(m, "B", 76, 58, "low");
        return { m: m };
    }
    function sToSofa(t, u) {                    // ⑥ 잔 들고 왼쪽 소파로 → 뒤로 돌아 앉기 (12-05 22:3x: 앞을 보고 걷게)
        var grab = smooth(u / 0.5), hold = smooth((u - 0.45) / 0.1);
        var walk = clamp((u - 0.6) / 3.0), amp = smooth((u - 0.55) / 0.1) * (1 - smooth((u - 3.5) / 0.15));
        var turn = smooth((u - 3.65) / 0.4);       // 소파 앞에서 뒤로 돎 (왼쪽 보던 몸 → 오른쪽)
        var w = walkP(t, -1, amp, 2);
        var x = lerp(70, SIT_X, walk);
        var stand = mkPose({ x: x, y: w.y, lean: -14 * grab * (1 - hold) + w.lean * (1 - turn),
            hdx: lerp(-1.2, 0.6, turn), A: lerpArr(w.A, [14, 10], turn), B: w.B, L: w.L, R: w.R, smile: 1, hold: hold });
        var sit = sitPose({ smile: 1, hold: 1 });
        var sw = smooth((u - 4.05) / 0.85);
        var m = lerpArr(stand, sit, sw);
        var s = shoulder(m), hx, hy;
        if (hold < 0.5) { hx = lerp(s[0] + 3, 58.2, grab); hy = lerp(s[1] + 14, 53.6, grab); }
        else {
            var fx = lerp(s[0] - 5.5, s[0] + 5.5, turn), fy = s[1] + 11;   // 걸을 땐 잔이 앞(왼쪽), 돌면 오른쪽
            hx = lerp(fx, MUG_REST[0], sw); hy = lerp(fy, MUG_REST[1], sw);
        }
        setArm(m, "B", hx, hy, "low");
        return { m: m, mugFlip: hold > 0.5 ? 1 - turn : 0 };
    }
    function sCoffee(t, u) {                    // ⑦ 커피 + 음악 (17초): 두 번 홀짝 → 잔을 든 채 고개 돌려 창밖 눈 구경 → 다시 돌아와 한 번 더 (12-09)
        var look = smooth((u - 8.2) / 0.7) * (1 - smooth((u - 12.6) / 0.7));   // 8.2초부터 약 4.4초 동안 창밖
        var bob = 1 - look;                       // 창밖 볼 땐 고개 까딱 멈춤
        var m = sitPose({ hdy: 0.7 * Math.sin(t * 6.2) * bob - 1.0 * look, hdx: 0.4 * Math.sin(t * 3.1) * bob + 1.1 * look,
            smile: 1, hold: 1, look: look, A: [28, 62] });
        var sip = 0;
        [0.8, 4.6, 13.6].forEach(function (s0) { sip += smooth((u - s0) / 0.5) * (1 - smooth((u - s0 - 1.5) / 0.5)); });
        /* 12-12 19:1x: 두 번째 모금 뒤 잔을 내려놓지 않고 가슴 앞에 든 채로 창밖 → 그대로 세 번째 모금 → 그 뒤에 내려놓고 잠듦 */
        var hold = smooth((u - 5.6) / 0.5) * (1 - smooth((u - 13.6) / 0.5));
        var up = Math.max(sip, 0.42 * hold);      // 들고 있는 동안은 가슴 앞 (예전: 창밖 볼 때만)
        var hc = headC(m);
        setArm(m, "B", lerp(MUG_REST[0], hc[0] + 1.5, up), lerp(MUG_REST[1], hc[1] + 3.5, up), "low");
        return { m: m, sip: sip };
    }
    function sSleep(t, u) {                     // ⑧ 잠들기
        var d = smooth(u / 3.2), br = Math.sin(t * 1.6);
        var m = sitPose({ lean: lerp(-10, -15, d) + 0.6 * br, hdx: lerp(0, 0.8, d), hdy: lerp(0, 2.0, d) + 0.3 * br,
            smile: 1, hold: 1, sleep: smooth((u - 1.4) / 0.8), A: lerpArr([28, 62], [10, 20], d) });
        setArm(m, "B", lerp(MUG_REST[0], MUG_LAP[0], d), lerp(MUG_REST[1], MUG_LAP[1], d), "low");
        return { m: m, zzz: smooth((u - 1.8) / 0.3) };
    }

    var SCENES = [
        { dur: 7.0, bg: "city",   fn: sCity,   fi: true,  fo: true  },
        { dur: 4.0, bg: "house",  fn: sHouse,  fi: true,  fo: true  },
        { dur: 7.0, bg: "window", fn: sWindow, fi: true,  fo: true  },
        { dur: 5.0, bg: "living", fn: sReveal, fi: true,  fo: false },
        { dur: 3.0, bg: "living", fn: sNeedle, fi: false, fo: false, blend: true },
        { dur: 5.0, bg: "living", fn: sToSofa, fi: false, fo: false, blend: true },
        { dur: 17.0, bg: "living", fn: sCoffee, fi: false, fo: false, blend: true },   // 12-09 12 → 17초 (창밖 눈 구경)
        { dur: 9.0, bg: "living", fn: sSleep,  fi: false, fo: true,  blend: true }
    ];
    var LOOP = 0;
    SCENES.forEach(function (s) { s.t0 = LOOP; LOOP += s.dur; });
    var T_NEEDLE = SCENES[4].t0 + 1.2;          // 이때부터 레코드가 돎

    /* 말풍선 글자: [글자, x, y, 크기, 장면 번호, 시작, 끝, 튀는 정도] */
    var TEXTS = [
        [T("다 왔다~", "Home~"),  T(62, 66), 12, 6.5, 1, 2.4, 3.9, 0],
        [T("눈이다…", "Snow…"),   T(24, 22), 13, 6.5, 2, 2.2, 5.4, 0],
        [T("와~", "Wow~"),        T(84, 82), 14, 7,   3, 1.2, 3.4, 1],
        [T("음~", "Mmm~"),        T(29, 28), 33, 6,   6, 2.3, 3.9, 1]
    ].map(function (a) {
        var e = txt(root, a[0], a[1], a[2], a[3]);
        var t0 = SCENES[a[4]].t0;
        return { el: e, y: a[2], t0: t0 + a[5], t1: t0 + a[6], bounce: a[7] };
    });

    function sceneAt(t) {
        var i = SCENES.length - 1;
        while (i > 0 && t < SCENES[i].t0) i--;
        return i;
    }
    function bgAlpha(name, i, u) {
        var sc = SCENES[i], pv = SCENES[(i + SCENES.length - 1) % SCENES.length];
        if (sc.bg === name) return pv.bg !== name && u < 0.3 ? smooth(u / 0.3) : 1;
        if (pv.bg === name && u < 0.3) return 1 - smooth(u / 0.3);
        return 0;
    }

    /* ---------- 그리기 ---------- */
    function drawFig(f, p, alpha) {
        if (!p || alpha < 0.01) { f.g.setAttribute("opacity", 0); return null; }
        var k = f.k, hx = p[0], hy = p[1], lean = rad(p[2]);
        var ux = Math.sin(lean), uy = -Math.cos(lean);
        var nx = hx + ux * TORSO * k, ny = hy + uy * TORSO * k;
        var sx = hx + ux * (TORSO - 2.5) * k, sy = hy + uy * (TORSO - 2.5) * k;
        var A = limb(sx, sy, p[5], UA * k, p[6], FA * k), B = limb(sx, sy, p[7], UA * k, p[8], FA * k);
        var L = limb(hx, hy, p[9], TH * k, p[10], SH * k), R = limb(hx, hy, p[11], TH * k, p[12], SH * k);
        f.body.setAttribute("d",
            "M" + P(nx, ny) + "L" + P(hx, hy) +
            "M" + P(sx, sy) + "L" + P(A.mx, A.my) + "L" + P(A.ex, A.ey) +
            "M" + P(sx, sy) + "L" + P(B.mx, B.my) + "L" + P(B.ex, B.ey) +
            "M" + P(hx, hy) + "L" + P(L.mx, L.my) + "L" + P(L.ex, L.ey) +
            "M" + P(hx, hy) + "L" + P(R.mx, R.my) + "L" + P(R.ex, R.ey));
        var hcx = nx + ux * HR * k + p[3], hcy = ny + uy * HR * k + p[4];
        var tr = "translate(" + hcx.toFixed(2) + " " + hcy.toFixed(2) + ") rotate(" + p[2].toFixed(1) + ")";
        f.head.setAttribute("cx", hcx.toFixed(1));
        f.head.setAttribute("cy", hcy.toFixed(1));
        f.hair.setAttribute("transform", tr);
        f.g.setAttribute("opacity", alpha.toFixed(2));
        if (f.hat) {
            var wear = p[16];
            f.hat.setAttribute("transform", tr);
            f.hat.setAttribute("opacity", wear.toFixed(2));
            var dx = -2.2 * ux, d2 = "M" + P(nx - 3, ny - 0.6) + "Q" + P(nx, ny + 1.6) + " " + P(nx + 3, ny - 0.6) +
                "M" + P(nx - 1.5, ny + 0.6) + "L" + P(nx - 3.6 + dx, ny + 6) + "M" + P(nx - 0.6, ny + 0.8) + "L" + P(nx - 1.8 + dx, ny + 6.4);
            f.scarf.setAttribute("d", d2);
            f.scarf.setAttribute("opacity", wear.toFixed(2));
            var sl = clamp(p[15]), sm = clamp(p[13]) * (1 - sl);
            var lk = clamp(p[17] || 0);   // 창밖 보기: 얼굴(눈·입)을 오른쪽 위로 돌림 (12-09)
            var trF = lk > 0.001 ? "translate(" + hcx.toFixed(2) + " " + hcy.toFixed(2) + ") rotate(" + (p[2] + 12 * lk).toFixed(1) + ") translate(" + (2.3 * lk).toFixed(2) + " " + (-1.4 * lk).toFixed(2) + ")" : tr;
            f.smile.setAttribute("transform", trF);
            f.sleep.setAttribute("transform", trF);
            f.smile.setAttribute("opacity", sm.toFixed(2));
            f.sleep.setAttribute("opacity", sl.toFixed(2));
        }
        return { ax: A.ex, ay: A.ey, bx: B.ex, by: B.ey, hx: hcx, hy: hcy };
    }

    function render(t) {
        var i = sceneAt(t), sc = SCENES[i], u = t - sc.t0;
        var S = sc.fn(t, u), m = S.m;
        if (sc.blend && i > 0 && u < 0.3) {
            var pv = SCENES[i - 1];
            m = lerpArr(pv.fn(t, t - pv.t0).m, m, smooth(u / 0.3));
        }
        var fade = (sc.fi ? smooth(u / 0.3) : 1) * (sc.fo ? smooth((sc.dur - u) / 0.3) : 1);

        // 배경
        var al = {};
        [["city", bgCity], ["house", bgHouse], ["window", bgWindow], ["living", bgLiving]].forEach(function (b) {
            al[b[0]] = bgAlpha(b[0], i, u);
            b[1].setAttribute("opacity", al[b[0]].toFixed(2));
        });
        bulbs.forEach(function (b) { b.el.setAttribute("opacity", blink(t, b.ph, b.sp).toFixed(2)); });
        lampGlow.setAttribute("opacity", (0.6 + 0.4 * Math.sin(t * 2)).toFixed(2));

        // 굴뚝 연기
        if (al.house > 0) {
            var sd = "";
            for (var q = 0; q < 2; q++) {
                var ph = (t * 0.6 + q * 0.5) % 1, sy0 = 19 - ph * 14, sx0 = 95 + q * 1.5;
                sd += "M" + P(sx0, sy0 + 3) + "q" + (2 + ph * 2).toFixed(1) + " -1.5 0 -3";
            }
            smoke.setAttribute("d", sd);
        }
        // 눈
        if (al.window > 0) {
            flakes.forEach(function (f) {
                var x = 59 + ((f.i * 7.3 + Math.sin(t * 0.9 + f.i) * 2.2) % 42 + 42) % 42;
                var y = 17 + ((t * (5 + (f.i % 3)) + f.i * 9.7) % 37);
                f.el.setAttribute("cx", x.toFixed(1));
                f.el.setAttribute("cy", y.toFixed(1));
            });
        }
        // 거실 창밖 눈
        if (al.living > 0) {
            flakes2.forEach(function (f) {
                var x = 26 + ((f.i * 11.3 + Math.sin(t * 0.8 + f.i) * 2) % 86 + 86) % 86;   // 12-06 20시 큰 창 (예전 19+60)
                var y = 4 + ((t * (3.2 + (f.i % 3) * 0.8) + f.i * 5.3) % 25);              // (예전 7+18)
                f.el.setAttribute("cx", x.toFixed(1));
                f.el.setAttribute("cy", y.toFixed(1));
            });
        }
        // 벽난로 불꽃, 레코드, 톤암
        var music = t >= T_NEEDLE && al.living > 0;
        if (al.living > 0) {
            var fd = "";
            for (var j = 0; j < 3; j++) {
                var cx = 91.5 + 3.5 * j, h = 7 + 2.2 * Math.sin(t * 9 + j * 2.1) + 1.4 * Math.sin(t * 13.7 + j), w2 = 2.3;
                fd += "M" + P(cx - w2, 68.6) + "Q" + P(cx - w2 - 0.6, 68.6 - h * 0.55) + " " + P(cx + 0.4 * Math.sin(t * 7 + j), 68.6 - h) +
                      "Q" + P(cx + w2 + 0.6, 68.6 - h * 0.55) + " " + P(cx + w2, 68.6);
            }
            flame.setAttribute("d", fd);
            var ra = music ? t * 5.2 : 0.6;
            recDot.setAttribute("cx", (70 + 4.4 * Math.cos(ra)).toFixed(1));
            recDot.setAttribute("cy", (51.4 + 1 * Math.sin(ra)).toFixed(1));
            var down = smooth((t - T_NEEDLE + 0.2) / 0.3);
            var hx2 = lerp(68.4, TONE[0], down), hy2 = lerp(48.8, TONE[1], down);
            arm.setAttribute("d", "M76.2 52 V49.6 L" + P(hx2, hy2) + " l-0.8 0.6");
        }
        tableMug.setAttribute("opacity", (al.living * (1 - m[14])).toFixed(2));
        notes.forEach(function (n, k) {
            var ph = ((t - T_NEEDLE) / 3 + k / 3) % 1;
            n.setAttribute("x", (67 + k * 2.5 + 3 * Math.sin(ph * 6 + k)).toFixed(1));
            n.setAttribute("y", (47 - ph * 20).toFixed(1));
            n.setAttribute("opacity", (music ? al.living * Math.sin(ph * Math.PI) * (i === SCENES.length - 1 ? 1 - 0.5 * smooth(u / 6) : 1) : 0).toFixed(2));
        });

        // 사람
        crowd.forEach(function (c) { drawFig(c.f, null, 0); });
        if (S.crowd) S.crowd.forEach(function (c) { drawFig(c.f, c.p, c.a * fade); });
        var h = drawFig(main, m, fade);

        // 손에 든 잔 + 김
        var hold = m[14];
        mug.setAttribute("opacity", (hold * fade).toFixed(2));
        if (h && hold > 0.01) {
            var tilt = S.sip ? -25 * S.sip : 0, sxm = S.mugFlip ? 1 - 2 * S.mugFlip : 1;   // 왼쪽으로 걸을 땐 잔을 좌우로 뒤집음
            mug.setAttribute("transform", "translate(" + h.bx.toFixed(1) + " " + h.by.toFixed(1) + ") rotate(" + tilt.toFixed(1) + ") scale(" + sxm.toFixed(2) + " 1)");
            var st = "";
            for (var s2 = 0; s2 < 2; s2++) {
                var p2 = (t * 0.8 + s2 * 0.5) % 1, y0 = -4 - p2 * 6;
                st += "M" + P(2.2 + s2 * 1.4, y0) + "q1 -1 0 -2";
            }
            steam.setAttribute("d", st);
            steam.setAttribute("opacity", (1 - m[15] * 0.6).toFixed(2));
        }

        // Zzz: 머리 오른쪽 위로 계단처럼 Z·Z·Z가 하나씩 진하게 나타났다가 함께 사라짐 (2.4초마다 반복, 12-05 23:1x)
        var zc = (t % 2.4) / 2.4;
        zzz.forEach(function (z, k) {
            var a = S.zzz || 0;
            if (!h || a <= 0) { z.setAttribute("opacity", 0); return; }
            var on = clamp((zc - k * 0.18) / 0.06) * (1 - clamp((zc - 0.86) / 0.1));
            z.setAttribute("x", (h.hx + 4 + k * 5).toFixed(1));
            z.setAttribute("y", (h.hy - 4 - k * 5.6 - 1 * Math.sin(t * 3 + k)).toFixed(1));
            z.setAttribute("opacity", (a * fade * on).toFixed(2));
        });

        // 글자
        TEXTS.forEach(function (x, n) {
            x.el.setAttribute("opacity", win(t, x.t0, x.t1).toFixed(2));
            if (x.bounce) x.el.setAttribute("y", (x.y + x.bounce * Math.sin(t * 10 + n)).toFixed(1));
        });
    }

    box._stick = render;            // (점검용)
    box._stickLoop = LOOP;

    /* ---------- 시작 ---------- */
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
        render(SCENES[6].t0 + 3);   // 움직임 줄이기: 커피 마시는 장면 한 장
        return;
    }

    var start = null, last = 0;
    function frame(now) {
        if (start === null) start = now;
        if (now - last >= 33) {                // 약 30프레임
            last = now;
            render(((now - start) / 1000) % LOOP);
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
