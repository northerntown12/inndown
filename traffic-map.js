/* =====================================================================
   traffic-map.js — "전국도로 교통상황" 큰 지도 (2026-12-16)
   - 바탕 지도: OpenFreeMap (© OpenMapTiles, 데이터 © OpenStreetMap contributors) — 무료, 키 없음
   - 지도 프로그램: MapLibre GL JS (BSD 라이선스) — 처음 열 때만 jsDelivr에서 불러와요
   - 도로 모양: traffic-geo.js (도로공사 구간마다 OpenStreetMap 고속도로 선을 따라 맞춘 것)
   - 교통 색: Cloudflare Worker(worker-traffic.js)가 10분마다 받아 둔 국가교통정보센터 데이터 (2026-12-28, 그 전은 한국도로공사)
   - 노선 목록 → 노선을 누르면 그 노선만 진하게, 기점·종점 표시, 아래 "노선 막대"(기점→종점 / 종점→기점 두 줄)
   - traffic.js가 TrafficMap.open(data)으로 열어요. 불러오기에 실패하면 traffic.js의 예전 SVG 큰 지도로 대신 열려요
   ===================================================================== */
(function () {
    "use strict";
    var ML_VER = "5.24.1";
    var ML_JS = "https://cdn.jsdelivr.net/npm/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.js";
    var ML_CSS = "https://cdn.jsdelivr.net/npm/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.css";
    var STYLE = window.TRAFFIC_MAP_STYLE || "https://tiles.openfreemap.org/styles/positron";

    var ROUTE_NO = { "0010": 1, "0100": 10, "0101": 10, "0105": 105, "0120": 12, "0121": 12, "0140": 14, "0141": 14, "0150": 15, "0153": 153,
        "0160": 16, "0170": 17, "0171": 171, "0172": 17, "0173": 17, "0175": 17, "0200": 20, "0201": 20, "0202": 20, "0251": 25,
        "0252": 25, "0270": 27, "0290": 29, "0300": 30, "0301": 30, "0320": 30, "0321": 30, "0351": 35, "0352": 35, "0370": 37, "0400": 40,
        "0450": 45, "0500": 50, "0520": 52, "0550": 55, "0552": 55, "0600": 60, "0650": 65, "0651": 65, "0652": 65, "0653": 65,
        "0700": 700, "1000": 100, "1020": 102, "1040": 104, "1100": 110, "1102": 110, "1103": 110, "1200": 120, "1300": 130, "1510": 151,
        "1710": 171, "1730": 173, "2510": 251, "3000": 300, "3010": 30, "4000": 400, "4001": 400, "4002": 400, "4003": 400, "4004": 400,
        "4005": 400, "4006": 400, "4007": 400, "4510": 451, "5000": 500, "5510": 551, "6000": 600 };   // 2026-12-19: 민자 등 15개 노선 번호 추가, 익산평택 151→17
    /* 주요 노선 (목록 위쪽, 이 순서로) */
    var MAJOR = ["0010", "0150", "0251", "0252", "0500", "0352", "0550", "0100", "0450", "0351", "0600", "0300", "0270", "0120", "0400", "1000", "1300", "0650"];   // 2026-12-19: 인천국제공항고속도로(130) 추가
    var COLOR = { 0: "#a9b0b8", 1: "#16a34a", 2: "#f59e0b", 3: "#e11d2e" };   // 글씨 색
    /* 2026-12-26 16:37 사용자: 도로 모양 "시안 2" — 두 방향이 맞붙은 중간 굵기 + 흰 테두리, 확대하면 IC·JC 표시와 이름, 노선 번호.
       LINE 도로 색, ROAD [배율, 한 방향 굵기, 고른 노선의 서행·정체 굵기, 가운데에서 떨어진 거리]. 테두리는 ROAD_EDGE만큼 더 굵게 */
    var LINE = { 0: "#a9b0b8", 1: "#22a550", 2: "#ffb71c", 3: "#e5202b" };
    var ROAD = [[5, 1.6, 3.4, 0.9], [8, 2.8, 4.4, 1.5], [9.7, 4.4, 5.8, 2.35], [11, 5.6, 7, 2.95], [14, 8, 9.4, 4.2]], ROAD_EDGE = [1.6, 2, 3.4, 3.4, 4];
    var GRADE = { 0: "정보 없음", 1: "원활", 2: "서행", 3: "정체" };

    /* ---------- 작은 도구 ---------- */
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function key4(s) { return s[0] + "," + s[1] + "," + s[2] + "," + s[3]; }
    function decode(str) {   // Google polyline (소수 5자리) → [[경도, 위도], …]
        var pts = [], i = 0, lat = 0, lon = 0;
        while (i < str.length) {
            var r = 0, sh = 0, b;
            do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
            lat += (r & 1) ? ~(r >> 1) : (r >> 1);
            r = 0; sh = 0;
            do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
            lon += (r & 1) ? ~(r >> 1) : (r >> 1);
            pts.push([lon / 1e5, lat / 1e5]);
        }
        return pts;
    }
    var geoCache = {};
    /* 2026-12-26 17:04 사용자: 두 방향이 벌어졌다 붙지 않고 처음부터 붙어 있게 —
       S 방향 선을 같은 노선 E 방향 선 위로 옮김(JOIN_M 안쪽만). 더 멀리 떨어져 따로 가는 곳은 실제 자리 그대로 */
    var JOIN_M = 250, joined = {};
    function joinDirs(d) {
        var E = {}, seenK = {};
        (d.s || []).forEach(function (s) {
            if (s[6] !== "E") return;
            var o = E[s[5]] || (E[s[5]] = { p: [], a: [0] });
            lineRaw(s).forEach(function (q) { var l = o.p[o.p.length - 1]; if (l && l[0] === q[0] && l[1] === q[1]) return; if (l) o.a.push(o.a[o.a.length - 1] + km(l, q) * 1000); o.p.push(q); });
        });
        Object.keys(E).forEach(function (c) { var o = E[c]; o.x = o.p.map(function (q) { return q[0] * 89400; }); o.y = o.p.map(function (q) { return q[1] * 111200; }); });   // 미터로 (빨리 견주려고)
        function hit(o, q, near) {   // E 선에서 q에 가장 가까운 자리. 비슷하게 가까우면(20m) 앞 점(near, 선 따라 잰 거리)과 이어지는 쪽
            var best = null, X = o.x, Y = o.y, x = q[0] * 89400, y = q[1] * 111200, x0 = x - JOIN_M, x1 = x + JOIN_M, y0 = y - JOIN_M, y1 = y + JOIN_M;
            for (var i = 1, n = X.length; i < n; i++) {
                var ax = X[i - 1], bx = X[i], ay = Y[i - 1], by = Y[i];
                if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (ay < y0 && by < y0) || (ay > y1 && by > y1)) continue;
                var vx = bx - ax, vy = by - ay, wx = x - ax, wy = y - ay, v2 = vx * vx + vy * vy, t = v2 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / v2)) : 0, m = Math.hypot(wx - vx * t, wy - vy * t);
                if (m > JOIN_M) continue;
                var at = o.a[i - 1] + (o.a[i] - o.a[i - 1]) * t, c = m + (near == null ? 0 : Math.min(20, Math.abs(at - near) / 200));
                if (!best || c < best.c) { var A = o.p[i - 1], B = o.p[i]; best = { c: c, at: at, i: i, q: [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t] }; }
            }
            return best;
        }
        (d.s || []).forEach(function (s) {
            var k = s[5] + "|" + key4(s), o = E[s[5]];
            if (s[6] !== "S" || !o || o.p.length < 2 || seenK[k] || joined[k]) return;
            seenK[k] = 1;
            var out = [], last = null, prev = null;
            lineRaw(s).forEach(function (q) {
                var h = hit(o, q, last && last.at);
                if (h && last) {   // 두 자리 사이에 있는 E 선의 꺾인 점들도 그대로 따라감
                    var span = Math.abs(h.at - last.at), step = km(prev, q) * 1000, mid = [];
                    if (span < step * 1.6 + 200) {
                        for (var i = Math.min(h.i, last.i) - 1; i <= Math.max(h.i, last.i); i++) if (o.a[i] > Math.min(h.at, last.at) && o.a[i] < Math.max(h.at, last.at)) mid.push(o.p[i]);
                        if (h.at < last.at) mid.reverse();
                        out = out.concat(mid);
                    }
                }
                out.push(h ? h.q : q); last = h; prev = q;
            });
            joined[k] = out;
        });
    }
    function lineOf(s) { return (s[6] === "S" && joined[s[5] + "|" + key4(s)]) || lineRaw(s); }
    function geoFix(d) { var G = window.TRAFFIC_GEO; return G && G.fix ? G.fix(d) : d; }   // 2026-12-27: 구간 끝 좌표를 실제 자리로
    function lineRaw(s) {
        var G = window.TRAFFIC_GEO, k = s[5] + "|" + s[6] + "|" + s[7] + "|" + s[8];   // 2026-12-27: 좌표 대신 구간 이름으로 찾음
        if (G && G.k && G.k[k]) return geoCache[k] || (geoCache[k] = decode(G.k[k]));
        return [[s[0], s[1]], [s[2], s[3]]];
    }
    function icName(x, y) { var G = window.TRAFFIC_GEO; return String((G && G.n && G.n[x + "," + y]) || "").replace(/(IC){2,}$/, "IC"); }
    /* 구간 시작·끝 이름: Worker가 보낸 이름(s[7], s[8])을 먼저, 없으면(예전 데이터) 좌표로 찾기 */
    function clean(n) { return String(n || "").replace(/(IC){2,}$/, "IC"); }
    function nameA(s) { return clean(s[7]) || icName(s[0], s[1]); }
    function nameB(s) { return clean(s[8]) || icName(s[2], s[3]); }
    function km(a, b) { var dx = (a[0] - b[0]) * 0.8039, dy = a[1] - b[1]; return Math.sqrt(dx * dx + dy * dy) * 111.2; }
    function lenOf(pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += km(pts[i - 1], pts[i]); return L; }
    function routeName(code, d) {
        var nm = d.r && d.r[code] ? d.r[code][0] : code;
        return String(nm).replace(/선(\(|$)/, "고속도로$1").replace(/지선고속도로/, "지선");
    }
    function timeText(d) {
        if (!(d && d.t && d.t.length >= 12)) return "";
        var now = new Date(), today = String(now.getFullYear()) + ("0" + (now.getMonth() + 1)).slice(-2) + ("0" + now.getDate()).slice(-2);
        var day = d.t.slice(0, 8) === today ? "" : (+d.t.slice(4, 6)) + "/" + (+d.t.slice(6, 8)) + " ";
        return day + d.t.slice(8, 10) + ":" + d.t.slice(10, 12) + " 기준";
    }
    /* 2026-12-18: 도로공사 기준 시각이 지금보다 20분 넘게 뒤처지면(데이터는 오지만 갱신이 늦음) 몇 분 늦었는지. 아니면 0 */
    var LATE_MIN = 20;
    function lateMin(d) {
        if (!(d && d.t && d.t.length >= 12) || d.stale || d.thin) return 0;
        var t = Date.UTC(+d.t.slice(0, 4), +d.t.slice(4, 6) - 1, +d.t.slice(6, 8), +d.t.slice(8, 10) - 9, +d.t.slice(10, 12));   // 한국 시각
        var m = Math.floor((Date.now() - t) / 60000);
        return m >= LATE_MIN && m < 60 * 24 * 3 ? m : 0;
    }
    function lateText(m) { return m >= 60 ? Math.floor(m / 60) + "시간 " + (m % 60 ? (m % 60) + "분 " : "") : m + "분 "; }
    function shieldHTML(code) {
        var n = ROUTE_NO[code];
        return n ? '<span class="tm-sh' + (String(n).length >= 3 ? " w3" : "") + '">' + n + "</span>" : '<span class="tm-sh none"></span>';
    }
    function loadOnce(id, make) {
        var el = document.getElementById(id);
        if (el) return el.__p;
        el = make(); el.id = id;
        el.__p = new Promise(function (ok, no) { el.onload = ok; el.onerror = no; });
        document.head.appendChild(el);
        return el.__p;
    }
    function loadLib() {
        if (window.maplibregl) return Promise.resolve();
        loadOnce("tm-ml-css", function () { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = ML_CSS; return l; });
        return loadOnce("tm-ml-js", function () { var s = document.createElement("script"); s.src = ML_JS; return s; });
    }

    /* ---------- 노선 정리: 노선·방향별로 구간을 진행 순서대로 ---------- */
    function buildRoutes(d) {
        var by = {};
        (d.s || []).forEach(function (s, i) {
            var k = s[5] + "|" + s[6];
            (by[k] = by[k] || []).push(i);
        });
        var routes = {};
        Object.keys(by).forEach(function (k) {
            var code = k.split("|")[0], dir = k.split("|")[1], idx = by[k], S = d.s;
            // Worker가 이미 진행 순서대로 보내 줘요 (콘존 ID 순서, E = 기점→종점, S = 종점→기점)
            var order = [idx];
            var r = routes[code] || (routes[code] = { code: code, name: routeName(code, d), no: ROUTE_NO[code], dirs: {}, segs: [] });
            var list = [];
            order.forEach(function (c) { c.forEach(function (i) { list.push(i); r.segs.push(i); }); });
            r.dirs[dir] = list;
        });
        Object.keys(routes).forEach(function (code) {
            var r = routes[code], e = r.dirs.E || [], w = r.dirs.S || [], S = d.s;
            // 기점 = E 첫 구간 시작 (이름 없으면 S 마지막 구간 끝), 종점 = S 첫 구간 시작 (없으면 E 마지막 구간 끝)
            var fa = e.length ? [S[e[0]][0], S[e[0]][1]] : null, fb = w.length ? [S[w[w.length - 1]][2], S[w[w.length - 1]][3]] : null;
            var ta = w.length ? [S[w[0]][0], S[w[0]][1]] : null, tb = e.length ? [S[e[e.length - 1]][2], S[e[e.length - 1]][3]] : null;
            r.fromPt = fa || fb; r.toPt = ta || tb;
            r.from = (e.length && nameA(S[e[0]])) || (w.length && nameB(S[w[w.length - 1]])) || "";
            r.to = (w.length && nameA(S[w[0]])) || (e.length && nameB(S[e[e.length - 1]])) || "";
            var jam = 0, slow = 0, L = 0;
            r.segs.forEach(function (i) { var g = S[i][4]; if (g === 3) jam++; else if (g === 2) slow++; });
            (r.dirs.E || r.dirs.S || []).forEach(function (i) { L += lenOf(lineOf(S[i])); });
            r.jam = jam; r.slow = slow; r.km = Math.round(L);
        });
        return routes;
    }

    /* ---------- 화면 ---------- */
    var css = [
        ".tm-modal { position: fixed; inset: 0; z-index: 2147482600; background: rgba(15,23,35,.55); display: flex; align-items: center; justify-content: center; padding: 12px; font-family: 'Noto Sans KR','Malgun Gothic',sans-serif; color: #1f2a37; }",
        ".tm-dlg { width: min(1180px,100%); height: min(860px,100%); background: #fff; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.35); }",
        ".tm-h { display: flex; align-items: center; gap: 10px; padding: 9px 12px 9px 16px; border-bottom: 1px solid #e5e9ef; }",
        ".tm-h h3 { margin: 0; font-size: 17px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
        ".tm-time { font-size: 12.5px; font-weight: 700; color: #1d4ed8; background: #e9ecf1; border: 1px solid #d3d9e1; border-radius: 6px; padding: 3px 9px; white-space: nowrap; margin-left: auto; }",
        ".tm-x { flex: none; border: 0; background: #eef2f6; color: #33475e; width: 34px; height: 34px; border-radius: 50%; font-size: 18px; cursor: pointer; }",
        ".tm-x:hover { background: #33475e; color: #fff; }",
        ".tm-warn { margin: 8px 12px 0; background: #fff5dc; border: 1px solid #f0c75e; color: #7a5200; border-radius: 8px; padding: 6px 10px; font-size: 12.5px; }",
        ".tm-time.late { color: #713f12; background: #fef9c3; border-color: #f5e08a; }",
        ".tm-b { flex: 1 1 auto; min-height: 0; display: flex; }",
        ".tm-map { position: relative; flex: 1 1 auto; min-width: 0; background: #faf3e4; }",
        ".tm-map .maplibregl-canvas { outline: none; }",
        ".tm-load { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 13px; color: #667385; pointer-events: none; }",
        ".tm-side { flex: 0 0 320px; border-left: 1px solid #e5e9ef; display: flex; flex-direction: column; min-height: 0; }",
        ".tm-tabs { display: flex; gap: 4px; padding: 10px 12px 6px; }",
        ".tm-tabs button { flex: 1; border: 1px solid #d5dde7; background: #f5f7fa; color: #3b4b5f; border-radius: 8px; padding: 6px 0; font: 700 12.5px inherit; cursor: pointer; }",
        ".tm-tabs button.on { background: #1d4f91; border-color: #1d4f91; color: #fff; }",
        ".tm-list { flex: 1 1 auto; overflow: auto; padding: 0 8px 8px; }",
        ".tm-r { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: none; padding: 7px 6px; border-bottom: 1px solid #eef1f5; text-align: left; font: 500 13.5px inherit; color: #1d4f91; cursor: pointer; border-radius: 6px; }",
        ".tm-r:hover { background: #f1f6fd; }",
        ".tm-r.on { background: #e7f0fc; font-weight: 800; }",
        ".tm-r .nm { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
        ".tm-r .st { flex: none; font-size: 11px; font-weight: 700; }",
        ".tm-sh { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 4px 4px 9px 9px; background: #1c4fa3; color: #fff; font: 800 10px/1 Arial,sans-serif; box-shadow: inset 0 4px 0 #e23b32; padding-top: 3px; box-sizing: border-box; }",
        ".tm-sh.w3 { width: 27px; font-size: 9px; } .tm-sh.none { background: #c9d2dc; box-shadow: none; }",
        ".tm-mini { display: none; }",
        /* 2026-12-16 19:3x: 전체 보기에서도 정체 구간 — 탭 "🔴 정체 n" 목록 + 지도 위 빨간 점 */
        ".tm-tabs button[data-t] { flex: 1 1 auto; white-space: nowrap; padding: 6px 7px; }",
        ".tm-tabs button .n { display: inline-block; min-width: 16px; margin-left: 3px; padding: 0 4px; border-radius: 8px; background: #c62b25; color: #fff; font-size: 11px; line-height: 16px; }",
        ".tm-tabs button.on .n { background: #fff; color: #c62b25; }",
        ".tm-j { align-items: flex-start; } .tm-j .nm { white-space: normal; color: #1f2a37; } .tm-j .nm small { display: block; font-size: 12px; font-weight: 500; color: #4b5868; margin-top: 1px; }",
        ".tm-j .sp { flex: none; font-style: normal; font-weight: 800; color: #c62b25; font-size: 12.5px; padding-top: 2px; }",
        ".tm-j .sp .km { display: block; text-align: right; font-weight: 600; color: #6a7685; font-size: 11px; margin-top: 2px; }",   /* 2026-12-18: 구간 길이 */
        ".tm-none { padding: 18px 8px; text-align: center; color: #4b5868; font-size: 13px; }",
        ".tm-fold { display: none; }",
        /* 2026-12-17: 처음 위치 버튼(확대·축소 버튼 아래) + PC에서 마우스를 올린 도로 이름을 지도 아래에 (누르면 그 노선) */
        ".tm-home { display: flex !important; align-items: center; justify-content: center; color: #1d4f91 !important; }",
        ".tm-home svg { width: 19px; height: 19px; display: block; }",
        ".tm-home:hover { color: #0f3a73 !important; }",
        ".tm-hv { position: absolute; left: 10px; bottom: 10px; z-index: 3; display: none; align-items: center; gap: 8px; max-width: calc(100% - 120px); border: 1px solid #cfd8e3; background: rgba(255,255,255,.97); border-radius: 22px; padding: 6px 8px 6px 7px; font-family: inherit; font-size: 14px; font-weight: 800; color: #1f2a37; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.18); text-align: left; }",
        ".tm-hv.on { display: inline-flex; } .tm-hv:hover { border-color: #1d4f91; background: #f1f6fd; }",
        ".tm-hv .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
        ".tm-hv .go { flex: none; font-size: 11.5px; font-weight: 700; color: #fff; background: #1d4f91; border-radius: 12px; padding: 3px 9px; }",
        ".tm-hv .tm-sh { width: 24px; height: 24px; font-size: 10.5px; } .tm-hv .tm-sh.w3 { width: 30px; font-size: 9.5px; }",
        /* 2026-12-16 17:0x: PC 큰 지도 창을 머리줄로 끌어 옮기기 */
        ".tm-dlg { position: relative; } .tm-dlg.dragok .tm-h { cursor: move; user-select: none; } .tm-dlg.dragging { box-shadow: 0 26px 70px rgba(0,0,0,.45); }",
        ".tm-sel { padding: 10px 12px; border-top: 1px solid #e5e9ef; background: #fbfcfe; display: none; }",
        ".tm-sel.on { display: block; }",
        ".tm-sel-h { display: flex; align-items: center; gap: 8px; }",
        ".tm-sel-h b { font-size: 15px; flex: 1; min-width: 0; }",
        ".tm-sel-h button { border: 1px solid #cfd8e3; background: #fff; border-radius: 6px; font: 700 11.5px inherit; padding: 3px 8px; cursor: pointer; color: #3b4b5f; }",
        /* 2026-12-23: "전체 보기" 버튼은 하늘색 바탕 + 흰 글씨. 2026-12-31 22:33 사용자: 노선 칸에서 지도 위(＋－ 왼쪽 옆, 22:48. 윗선은 ＋ 칸 테두리에 맞추고 높이 35→31px 23:00 → 글씨 둘레 여백 절반(높이 23px) 23:04. 손가락으로 누르는 자리는 보이는 것보다 조금 넓게(:after). 2027-01-01: 2px 내려 ＋ 흰 칸 윗선에 맞춤)로 옮김 — 전국 화면이 아닐 때만 보임 */
        ".tm-allc { display: none; } .tm-map .maplibregl-ctrl-top-right .tm-allc { position: absolute; top: 0; right: 41px; margin: 10px 8px 0 0; } .tm-allc.on { display: block; }",
        ".tm-allc .tm-all { display: block; border: 1px solid #2b98d6; background: #45aee8; color: #fff; border-radius: 6px; box-sizing: border-box; height: 23px; padding: 0 5.5px; position: relative; font: 800 13px/1 'Noto Sans KR','Malgun Gothic',sans-serif; white-space: nowrap; cursor: pointer; text-shadow: 0 1px 1px rgba(8,58,105,.5); box-shadow: 0 1px 5px rgba(0,0,0,.28); } .tm-allc .tm-all:hover { background: #2b98d6; } .tm-allc .tm-all:after { content: ''; position: absolute; inset: -8px -5px -10px -8px; }",
        ".tm-se { font-size: 12px; color: #4b5868; margin: 4px 0 8px; }",
        ".tm-se em { font-style: normal; font-weight: 800; color: #1f2a37; }",
        ".tm-bar-t { font-size: 11px; color: #667385; margin: 6px 0 3px; display: flex; justify-content: space-between; gap: 6px; }",
        ".tm-bar { display: flex; height: 12px; border-radius: 6px; overflow: hidden; background: #e5e9ef; box-shadow: inset 0 0 0 1px rgba(0,0,0,.05); }",
        ".tm-bar i { display: block; height: 100%; border-right: 1px solid rgba(255,255,255,.7); cursor: pointer; }",
        ".tm-bar i:hover { filter: brightness(.85); }",
        ".tm-ics { position: relative; height: 15px; font-size: 10px; color: #667385; margin-top: 2px; }",
        ".tm-ics span { position: absolute; top: 0; white-space: nowrap; transform: translateX(-50%); }",
        ".tm-ics span:first-child { transform: none; } .tm-ics span:last-child { transform: translateX(-100%); }",
        ".tm-jams { margin: 8px 0 0; padding: 0; list-style: none; font-size: 12px; max-height: 120px; overflow: auto; }",
        ".tm-jams li { padding: 4px 6px; background: #fff1f1; border-radius: 6px; margin-bottom: 4px; }",
        /* 2026-12-19: 고른 노선의 정체 구간마다 누르면 그 구간으로 확대 + 막대 안내 말풍선 */
        ".tm-jams li.tm-sj { cursor: pointer; display: flex; align-items: center; gap: 4px; border: 1px solid #f6c9c6; transition: background .15s; }",
        ".tm-jams li.tm-sj:hover, .tm-jams li.tm-sj.on { background: #ffe0de; border-color: #e88d87; }",
        ".tm-tip { position: relative; margin: 9px 0 2px; padding: 6px 28px 6px 9px; background: #1f3b6e; color: #fff; border-radius: 8px; font-size: 11.5px; line-height: 1.4; }",
        ".tm-tip:before { content: ''; position: absolute; left: 22px; top: -6px; border: 6px solid transparent; border-top: 0; border-bottom-color: #1f3b6e; }",
        ".tm-tip b { color: #ffd45c; }",
        ".tm-tip button { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border: 0; background: transparent; color: #cdd9ee; font-size: 13px; cursor: pointer; border-radius: 4px; }",
        ".tm-jams em { font-style: normal; color: #c62b25; font-weight: 700; }",
        /* 지도 위 고속도로 번호 표지 */
        ".tm-shm { pointer-events: auto; cursor: pointer; } .tm-shm .tm-sh { width: 22px; height: 22px; font-size: 10px; box-shadow: inset 0 4px 0 #e23b32, 0 1px 3px rgba(0,0,0,.35); border: 1px solid #fff; }",
        ".tm-shm .tm-sh.w3 { width: 28px; font-size: 9px; }",
        ".tm-leg { display: grid; grid-template-columns: auto auto; justify-content: start; column-gap: 18px; row-gap: 6px; padding: 9px 12px; border-top: 1px solid #e5e9ef; font-size: 12.5px; font-weight: 600; color: #2f3b4a; }",
        ".tm-leg span { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; } .tm-leg i { width: 22px; height: 7px; border-radius: 4px; display: inline-block; flex: none; } .tm-leg em { font-style: normal; font-weight: 500; color: #6a7685; font-size: 11.5px; }",
        ".tm-f { padding: 5px 14px; border-top: 1px solid #e5e9ef; font-size: 11px; color: #667385; display: flex; justify-content: space-between; gap: 8px; }",
        ".tm-f a { color: inherit; }",
        ".tm-pin { background: #1f2a37; color: #fff; font: 700 11.5px 'Noto Sans KR','Malgun Gothic',sans-serif; padding: 3px 7px; border-radius: 6px; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,.25); position: relative; }",
        ".tm-pin.to { background: #1d4f91; }",
        ".tm-pin::after { content: ''; position: absolute; left: 50%; bottom: -5px; margin-left: -5px; border: 5px solid transparent; border-bottom: 0; border-top-color: inherit; }",
        ".tm-pin.from::after { border-top-color: #1f2a37; } .tm-pin.to::after { border-top-color: #1d4f91; }",
        ".tm-pop { font: 12.5px/1.45 'Noto Sans KR','Malgun Gothic',sans-serif; color: #1f2a37; }",
        ".tm-pop b { font-size: 13px; }",
        ".tm-hover .maplibregl-popup-content { padding: 5px 9px; } .tm-hover .tm-pop { font-size: 12px; }",
        ".tm-dbl { display: block; font-size: 10.5px; color: #8a96a6; margin-top: 1px; }",
        "@media (max-width: 760px), (hover: none) and (pointer: coarse) and (max-height: 520px) {",
        "  .tm-modal { padding: 0; height: 100vh; height: 100dvh; }",
        "  .tm-dlg { width: 100%; height: 100%; border-radius: 0; }",
        "}",
        "@media (max-width: 760px) {",
        "  .tm-b { flex-direction: column; } .tm-map { flex: 1 1 56%; } .tm-side { flex: 1 1 44%; border-left: 0; border-top: 1px solid #e5e9ef; }",
        "  .tm-h { padding: 7px 10px 7px 14px; } .tm-h h3 { font-size: 15.5px; } .tm-time { font-size: 11px; }",
        "  .tm-side { overflow: auto; } .tm-list { flex: none; overflow: visible; display: flex; flex-wrap: wrap; gap: 6px; align-content: flex-start; padding: 0 10px 8px; }",
        "  .tm-r { width: auto; border: 1px solid #dfe6ee; border-radius: 16px; padding: 4px 9px 4px 5px; font-size: 12.5px; }",
        "  .tm-r .st { display: none; } .tm-sel { order: -1; border-top: 0; border-bottom: 1px solid #e5e9ef; } .tm-leg { display: none; }",
        "  .tm-f { font-size: 10px; padding: 4px 12px calc(4px + env(safe-area-inset-bottom)); }",
        /* 2026-12-16: 폰에서 지도를 확대·이동하면 아래 목록을 접고 한 줄(도로 번호 + 도로 이름)만 */
        "  .tm-dlg.mini .tm-map { flex: 1 1 auto; } .tm-dlg.mini .tm-side { flex: 0 0 auto; overflow: visible; }",
        "  .tm-dlg.mini .tm-tabs, .tm-dlg.mini .tm-list, .tm-dlg.mini .tm-sel { display: none; }",
        "  .tm-mini { display: none; } .tm-dlg.mini .tm-mini { display: flex; }",
        "  .tm-list .tm-j { width: 100%; border-radius: 10px; padding: 6px 9px 6px 6px; } .tm-list .tm-none { width: 100%; }",
        "  .tm-tabs button { font-size: 12px; }",
        /* 17:0x: 탭 줄 오른쪽 끝 ▼ — 누르면 지도 만질 때처럼 한 줄로 접힘 */
        /* 2026-12-19: 노선 고른 칸(전체 보기 옆)에도 같은 ▼ — 누르면 한 줄로 접힘 */
        "  .tm-sel-h .tm-fold { display: inline-flex; flex: 0 0 30px; height: 25px; align-items: center; justify-content: center; border: 1px solid #cfd8e3; background: #fff; color: #1d4f91; border-radius: 6px; font-size: 12px; padding: 0; cursor: pointer; }",
        "  .tm-tabs .tm-fold { display: inline-flex; flex: 0 0 34px; align-items: center; justify-content: center; border: 1px solid #d5dde7; background: #fff; color: #1d4f91; border-radius: 8px; font-size: 13px; padding: 0; cursor: pointer; }",
        "  .tm-mini { align-items: center; gap: 9px; width: 100%; border: 0; background: #fff; padding: 9px 14px; font: 800 15px inherit; color: #1f2a37; cursor: pointer; text-align: left; }",
        "  .tm-mini .nm { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
        "  .tm-mini .more { flex: none; font-size: 12px; font-weight: 700; color: #1d4f91; border: 1px solid #cfd8e3; border-radius: 14px; padding: 3px 10px; }",
        "  .tm-mini .tm-sh { width: 26px; height: 26px; font-size: 11.5px; } .tm-mini .tm-sh.w3 { width: 32px; font-size: 10.5px; }",
        "}",
        /* 2026-12-19: 돌발상황(사고·공사·날씨)·휴게소 아이콘 + 켜고 끄기 */
        ".tm-ev { width: 24px; height: 22px; cursor: pointer; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); z-index: 2; }",
        ".tm-ev svg { width: 24px; height: 22px; display: block; }",
        ".tm-ra { width: 22px; height: 22px; border-radius: 50%; background: #1d4f91; border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 1; box-sizing: border-box; }",
        ".tm-ra svg { width: 12px; height: 12px; display: block; }",
        /* 2026-12-26 도로별 최저가 이름표 — 17:04 사용자: 아이보리 + 브론즈, 뾰족한 끝이 휴게소 자리 */
        ".tm-ra.low { width: auto; height: auto; padding: 3px 8px 3px 3px; gap: 6px; border: 1px solid #e7dcc9; border-radius: 14px; background: #fcf9f3; box-shadow: 0 1px 5px rgba(38,60,72,.2); color: #4b4033; white-space: nowrap; z-index: 2; }",
        ".tm-ra.low::after { content: ''; position: absolute; left: 50%; bottom: -5px; width: 8px; height: 8px; margin-left: -4px; box-sizing: border-box; background: #fcf9f3; border: solid #e7dcc9; border-width: 0 1px 1px 0; transform: rotate(45deg); } .tm-ra.low.dn::after { bottom: auto; top: -5px; border-width: 1px 0 0 1px; }",
        ".tm-ra.low .pu { flex: none; width: 20px; height: 20px; border-radius: 50%; background: #a68458; display: flex; align-items: center; justify-content: center; }",
        ".tm-ra.low .fr { display: block; line-height: 1.3; font-size: 12.5px; font-weight: 700; } .tm-ra.low .fr i { font-style: normal; font-weight: 500; font-size: 10.5px; color: #94856f; margin-right: 4px; } .tm-ra.low .lo { font-size: 10px; font-weight: 700; color: #a07a48; }",
        ".tm-lt { margin: 4px 0 2px; font-weight: 700; color: #97703d; } .tm-ip .tm-here { display: inline-block; padding: 0 6px; border-radius: 8px; background: #f3ead9; color: #8a6636; font-weight: 700; font-size: 11px; } .tm-ip td.wh { padding-left: 7px; font-size: 11px; color: #7d7263; }",
        ".tm-map .maplibregl-ctrl-top-left, .tm-map .maplibregl-ctrl-top-right { z-index: 5; }",   /* 이름표가 지도 버튼을 덮지 않게 */
        ".tm-modal .maplibregl-popup { z-index: 6; }",   /* 21:2x 말풍선이 다른 휴게소·돌발 아이콘보다 위에 (아이콘에 가려지지 않게) */
        /* 20:5x: 전체 보기·노선을 막 고른 화면에선 숨기고, 사용자가 직접 확대(줌 8 이상)했을 때만 보임 */
        ".tm-map.ev-hide .tm-ev:not(.acc), .tm-map.ra-hide .tm-ra, .tm-ev.acc.away { display: none; } .tm-ev.acc { z-index: 3; }",   /* 2026-12-27 11:01 사용자: 빨간 사고 표시만은 확대하지 않아도(전국·도로 전체) 늘 보임. away = 다른 도로를 숨긴 화면에서 그 숨긴 도로의 사고 */   /* 22:4x 사고·공사·날씨는 줌 7부터, 휴게소는 8부터 */
        ".tm-map.ev-off .tm-ev, .tm-map.ra-off .tm-ra { display: none; }",
        ".tm-lay { display: flex; flex-direction: column; gap: 4px; }",
        ".tm-lay button { display: flex; align-items: center; gap: 5px; border: 1px solid #d5dde7; background: rgba(255,255,255,.96); border-radius: 8px; padding: 4px 8px 4px 6px; font: 700 12px 'Noto Sans KR','Malgun Gothic',sans-serif; color: #1f2a37; cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,.12); }",
        ".tm-lay button .ck { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #9aa6b5; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; line-height: 1; color: #fff; }",
        ".tm-lay button.on .ck { background: #84cc16; border-color: #84cc16; }",   /* 21:1x 밝은 연두 */
        ".tm-lay button.on .ck:after { content: '✓'; }",
        ".tm-lay button:not(.on) { color: #8a94a3; }",
        ".tm-lay .ic { width: 15px; height: 14px; display: inline-flex; } .tm-lay .ic svg { width: 15px; height: 14px; }",
        ".tm-lay .ic.ra { width: 15px; height: 15px; border-radius: 50%; background: #1d4f91; align-items: center; justify-content: center; } .tm-lay .ic.ra svg { width: 9px; height: 9px; }",
        ".tm-ip { font-size: 12.5px; line-height: 1.5; color: #1f2a37; } .tm-ip b { font-size: 13.5px; } .tm-ip .sub { color: #667385; }",
        ".tm-ip table { border-collapse: collapse; margin-top: 3px; } .tm-ip td { padding: 1px 10px 1px 0; } .tm-ip .pr { font-weight: 800; color: #1d4f91; text-align: right; padding-right: 0; }",
        "@media (max-width: 760px) { .tm-lay button { padding: 3px 7px 3px 5px; font-size: 11.5px; } }",
    ].join("\n");

    var modal = null, map = null, D = null, R = null, sel = "", pins = [], tab = "major", onClose = null, popup = null;

    function close(fromPop) {
        if (!modal) return;
        window.removeEventListener("popstate", onPop); tour = null;
        if (!fromPop) { var n = hs(); try { if (n) history.go(-n); } catch (e) {} }   // 큰 지도가 만든 기록 칸 지우기
        try { if (map) map.remove(); } catch (e) {}
        if (modal.__rs) window.removeEventListener("resize", modal.__rs);
        var ov = modal.__ov || "";
        map = null; modal.remove(); modal = null; pins = []; shields = []; evMarks = []; raMarks = []; if (popup) { popup.remove(); popup = null; }
        document.body.style.overflow = ov;
        document.removeEventListener("keydown", onKey);
        if (onClose) onClose();
    }
    function onKey(e) { if (e.key === "Escape") close(); }

    /* 확대했을 때 노선 번호 표지를 놓을 구간: 노선 한쪽 방향을 따라 1 = 약 25km마다, 2 = 그 사이 약 10km마다(더 확대했을 때) */
    function shieldSegs(d) {
        var out = {};
        Object.keys(R || {}).forEach(function (code) {
            if (!ROUTE_NO[code]) return;
            var a = 15, b = 6;
            (R[code].dirs.E || R[code].dirs.S || []).forEach(function (i) {
                var L = lenOf(lineOf(d.s[i])); a += L; b += L;
                if (L < 2) return;
                if (a >= 25) { out[i] = 1; a = b = 0; } else if (b >= 10) { out[i] = 2; b = 0; }
            });
        });
        return out;
    }
    /* 지도에 쓰는 작은 그림: IC·TG(흰 알약) / JC(남색 알약) / 노선 번호 표지 — 모두 직접 그림 */
    function pic(w, h, draw) {
        var k = 3, c = document.createElement("canvas"); c.width = w * k; c.height = h * k;
        var x = c.getContext("2d"); x.scale(k, k); x.textAlign = "center"; x.textBaseline = "middle"; draw(x);
        return x.getImageData(0, 0, c.width, c.height);
    }
    function box(x, l, t, w, h, r1, r2) {   // 모서리가 둥근 네모 (위 r1, 아래 r2)
        x.beginPath(); x.moveTo(l + r1, t); x.lineTo(l + w - r1, t); x.quadraticCurveTo(l + w, t, l + w, t + r1); x.lineTo(l + w, t + h - r2); x.quadraticCurveTo(l + w, t + h, l + w - r2, t + h);
        x.lineTo(l + r2, t + h); x.quadraticCurveTo(l, t + h, l, t + h - r2); x.lineTo(l, t + r1); x.quadraticCurveTo(l, t, l + r1, t); x.closePath();
    }
    function addPics() {
        [["IC", 0], ["TG", 0], ["JC", 1]].forEach(function (p) {
            if (map.hasImage("p-" + p[0])) return;
            map.addImage("p-" + p[0], pic(22, 15, function (x) {
                box(x, 1, 1, 20, 13, 6.4, 6.4); x.fillStyle = p[1] ? "#1d4f91" : "#ffffff"; x.fill(); x.lineWidth = 1.3; x.strokeStyle = p[1] ? "#ffffff" : "#1d4f91"; x.stroke();
                x.fillStyle = p[1] ? "#ffffff" : "#16345f"; x.font = "800 9px Arial,sans-serif"; x.fillText(p[0], 11, 8);
            }), { pixelRatio: 3 });
        });
        Object.keys(ROUTE_NO).forEach(function (code) {
            var n = String(ROUTE_NO[code]), w = n.length >= 3 ? 30 : 24;
            if (map.hasImage("sh-" + code)) return;
            map.addImage("sh-" + code, pic(w, 24, function (x) {
                box(x, 1, 1, w - 2, 22, 4, 9); x.fillStyle = "#1c4fa3"; x.fill(); x.save(); x.clip(); x.fillStyle = "#e23b32"; x.fillRect(0, 0, w, 6); x.restore();
                x.lineWidth = 1.4; x.strokeStyle = "#ffffff"; x.stroke(); x.fillStyle = "#ffffff"; x.font = "800 " + (n.length >= 3 ? 10 : 11) + "px Arial,sans-serif"; x.fillText(n, w / 2, 13.5);
            }), { pixelRatio: 3 });
        });
    }
    function featureCollection(d) {
        var sh = shieldSegs(d);
        return {
            type: "FeatureCollection",
            features: (d.s || []).map(function (s, i) {
                return { type: "Feature", id: i, properties: { g: s[4], c: s[5], d: s[6], i: i, sh: sh[i] || 0 }, geometry: { type: "LineString", coordinates: lineOf(s) } };
            })
        };
    }

    /* 2026-12-16: IC 점 — 구간 양 끝(도로 위 점)에 이름. 같은 이름은 한 번만, 지나는 노선 코드는 "|0010|0450|"처럼 모아 둠 */
    function icCollection(d) {
        var by = {};
        (d.s || []).forEach(function (s) {
            var L = lineOf(s);
            [[nameA(s), L[0]], [nameB(s), L[L.length - 1]]].forEach(function (x) {
                var nm = x[0]; if (!nm) return;
                var o = by[nm] || (by[nm] = { n: nm, p: x[1], c: "|", k: 0 });
                if (o.c.indexOf("|" + s[5] + "|") < 0) o.c += s[5] + "|";
                o.k++;
            });
        });
        return {
            type: "FeatureCollection",
            features: Object.keys(by).map(function (nm) {
                var o = by[nm], j = /(JCT|JC|분기점)$/.test(nm) ? 1 : 0;
                return { type: "Feature", properties: { n: nm, m: nm.replace(/(IC|JCT|JC|TG|Hi|분기점)$/, ""), p: j ? "p-JC" : /TG$/.test(nm) ? "p-TG" : "p-IC", c: o.c, j: j, r: j ? 0 : 1 }, geometry: { type: "Point", coordinates: o.p } };
            })
        };
    }
    function stState(r) {
        if (D && D.off) return '<span class="st" style="color:#8a94a6">정보 없음</span>';   // 2026-12-21 점검 중
        if (r.jam) return '<span class="st" style="color:#c62b25">정체 ' + r.jam + "</span>";
        if (r.slow) return '<span class="st" style="color:#b7791f">서행 ' + r.slow + "</span>";
        return '<span class="st" style="color:#16a34a">원활</span>';
    }
    /* 정체 구간(D.c = [노선 이름, "A→B", 속도, 노선 코드]) → 지도 구간 번호. 이름이 꼭 맞으면 그 구간, 아니면 같은 노선에서 한쪽 이름이 맞는 구간, 없으면 -1 */
    function jamSeg(c) {
        var S = D.s || [], a = String(c[1] || "").split("→"), best = -1;
        for (var i = 0; i < S.length; i++) {
            var x = S[i]; if (x[5] !== c[3] || x[9]) continue;
            var na = nameA(x), nb = nameB(x);
            if (na === clean(a[0]) && nb === clean(a[1])) return i;
            if (best < 0 && (na === clean(a[0]) || nb === clean(a[1]))) best = i;
        }
        return best;
    }
    function jams() {   // 느린 순서, 우리 지도에 없는 구간은 뺌 (19:34 사용자)
        return (D.c || []).map(function (c, k) { return { c: c, k: k, i: jamSeg(c) }; }).filter(function (j) { return j.i >= 0; }).sort(function (x, y) { return x.c[2] - y.c[2]; });
    }
    function midOf(i) { var p = lineOf(D.s[i]); return p[Math.floor((p.length - 1) / 2)]; }
    function jamCollection() {
        return { type: "FeatureCollection", features: jams().filter(function (j) { return j.i >= 0; }).map(function (j) {
            return { type: "Feature", properties: { k: j.k, c: j.c[3], v: j.c[2] + "km/h" }, geometry: { type: "Point", coordinates: midOf(j.i) } };
        }) };
    }
    /* 2026-12-23 19:30: 한 도로에 정체 구간이 2곳 이상이면 — 말풍선을 3초(TOUR_MS, 12-25 08:45 사용자: 2초는 읽기에 부족) 보여 준 뒤 위치순으로 다음 구간으로 옮겨 가 확대, 차례로 한 번씩.
       화면을 만지거나(누르기·끌기·휠·키) 다른 것을 고르면 거기서 멈춤 */
    var TOUR_MS = 3000, tour = null;
    var tourOff = null, atSec = false;   // tourOff: 방금 누르기로 멈춘 차례 보기(언제 멈췄나·얼마나 돌았나), atSec: 차례 보기로 구간에 확대해 있는 중
    function tourStop() { if (tour) tourOff = { at: Date.now(), ran: Date.now() - (tour.t0 || 0) }; tour = null; }
    /* 2026-12-24 사용자: 정체를 다 보여 준 다음 서행 구간도 차례로(각각 위치순). 서로 붙은 구간은 하나로 묶어 한 번에.
       2026-12-31 17:54 사용자: PC에서 마우스를 움직이기만 해도 멈추던 것(MOVE_PX 40px, 12-24)을 없앰 — 누르기·끌기·휠·키로만 멈춤. 폰은 손가락이 닿으면 멈춤(위 tourStop) */
    var waitGo = null;
    /* 그 노선에서 등급 g(2 서행 · 3 정체)인 구간을 방향마다, 서로 붙은 것끼리 묶음 → [[구간 번호…], …] */
    function runsOf(code, g) {
        var out = [], r = R[code]; if (!r) return out;
        ["E", "S"].forEach(function (d) {
            var run = null;
            (r.dirs[d] || []).forEach(function (i) {
                var x = D.s[i];
                if (x[4] !== g) { run = null; return; }
                if (run && nameB(D.s[run[run.length - 1]]) === nameA(x)) run.push(i); else out.push(run = [i]);
            });
        });
        return out;
    }
    function runKey(run) { return D.s[run[0]][6] + "|" + nameA(D.s[run[0]]); }
    /* 정체 하나(c)가 차지하는 구간들 — "A→B"가 여러 구간을 묶은 것이면 모두, 못 찾으면 한 구간 */
    function jamRun(c) {
        var i = jamSeg(c), hit = i < 0 ? [] : [i], a = String(c[1] || "").split("→");
        runsOf(c[3], 3).forEach(function (run) { if (nameA(D.s[run[0]]) === clean(a[0]) && nameB(D.s[run[run.length - 1]]) === clean(a[1])) hit = run; });
        return hit;
    }
    function lineOfRun(run) { var p = []; run.forEach(function (i) { p = p.concat(lineOf(D.s[i])); }); return p; }
    function midSeg(run) { return run[Math.floor((run.length - 1) / 2)]; }
    function jamKey(c) { return c[3] + "|" + c[1]; }
    /* 2026-12-23 19:55 사용자: 속도순·가까운 순 말고 위치순 — 도로 한쪽 끝에서 다른 쪽 끝으로 차례대로. 누른 곳에서 가까운 쪽 끝부터 시작.
       roadPos = 기점에서 그 구간 가운데까지의 거리(km). 두 방향 구간을 한 줄로 세우려고 한 방향(E, 없으면 S) 선에 대어 잼 */
    function roadPos(i) {
        var r = R[D.s[i][5]]; if (!r) return 0;
        var fwd = !!(r.dirs.E && r.dirs.E.length), ref = fwd ? r.dirs.E : r.dirs.S || [], m = midOf(i), at = 0, best = 0, bd = Infinity, own = -1, prev = null;
        ref.forEach(function (n) {
            var start = at, ln = lineOf(D.s[n]); prev = null;
            ln.forEach(function (p) { if (prev) at += km(prev, p); prev = p; var x = km(m, p); if (x < bd) { bd = x; best = at; } });
            if (n === i) own = (start + at) / 2;
        });
        if (own >= 0) best = own;
        return fwd ? best : at - best;
    }
    /* 2026-12-26 15:27 사용자: 노선 목록이든 정체 목록·빨간 점이든 모두 같은 규칙 —
       ① 긴 구간부터 뽑음: 정체 + 서행이 다 있으면 합쳐서 ROUTE_MAX(5)곳, 정체만·서행만 있으면 ONE_MAX(3)곳까지. 순위가 낮은 곳은 건너뜀
       ② 긴 서행에 밀려 정체가 하나도 안 뽑히면 가장 긴 정체 1곳은 꼭 넣음. 직접 누른 정체(must)도 꼭 넣음
       ③ 보여 주는 순서는 도로 한쪽 끝 → 다른 쪽 끝, 정체·서행을 섞어 한 방향으로 (왔다 갔다 안 함). 누른 정체가 있으면 그쪽에서 가까운 끝부터
       ④ 다 보여 준 뒤 그 도로 전체 지도로. 정체·서행이 없으면 null */
    var ROUTE_MAX = 5, ONE_MAX = 3;
    function routePlan(code, must) {
        function item(run, o) { o.p = roadPos(midSeg(run)); o.len = lenOf(lineOfRun(run)); return o; }
        function byLen(x, y) { return y.len - x.len; }
        var J = jams().filter(function (j) { return j.c[3] === code; }).map(function (j) { return item(jamRun(j.c), { jam: jamKey(j.c) }); }).sort(byLen);
        var W = runsOf(code, 2).map(function (run) { return item(run, { slow: runKey(run), code: code }); }).sort(byLen);
        if (!J.length && !W.length) return null;
        var L = J.concat(W).sort(byLen).slice(0, J.length && W.length ? ROUTE_MAX : ONE_MAX);
        var hit = must ? J.filter(function (x) { return x.jam === must; })[0] : null;
        var need = hit || (L.some(function (x) { return x.jam; }) ? null : J[0]);
        if (need && L.indexOf(need) < 0) {   // 가장 짧은 서행 자리에 (서행이 없으면 가장 짧은 정체 자리에)
            var at = L.length - 1; for (var i = at; i >= 0; i--) if (L[i].slow) { at = i; break; }
            L[at] = need;
        }
        L.sort(function (x, y) { return x.p - y.p; });
        if (hit && L.indexOf(hit) > (L.length - 1) / 2) L.reverse();
        return { left: L, end: code };
    }
    function routeGo(code) {
        var me = routePlan(code);
        if (!me) { select(code, true); return; }
        routeRun(code, me);
    }
    function routeRun(code, me) {
        select(code, 1200, true);   // 12-25 08:36 사용자: 먼저 도로 전체(1.2초) → 멈춤(2초) → 정체·서행 확대 → 다시 도로 전체
        tour = me; me.t0 = Date.now();
        setTimeout(function () { if (modal && map && tour === me && sel === code) tourStep(me); }, 3200);
    }
    function tourStep(me) {   // 다음 곳으로, 다 봤으면 끝냄 (end가 있으면 그 도로 전체를 보여 주고 끝)
        while (me.left.length) {
            var want = me.left.shift(), k = -1;
            if (want.slow) {   // 서행: 그사이 풀렸으면 건너뜀
                var run = null;
                runsOf(want.code, 2).forEach(function (x) { if (!run && runKey(x) === want.slow) run = x; });
                if (run) { showJam({ run: run, key: want.slow }, me); return; }
                continue;
            }
            (D.c || []).forEach(function (c, n) { if (k < 0 && jamKey(c) === want.jam) k = n; });   // 그사이 새 정보가 와서 풀린 곳은 건너뜀
            if (k >= 0 && jamSeg(D.c[k]) >= 0) { showJam(k, me); return; }
        }
        tour = null;
        if (me.end && R[me.end]) { curJam = -1; if (cv.t === "jam") cv = { t: "route", sel: me.end }; select(me.end, 1500); }
    }
    function tourNext(me, pp) {   // 말풍선이 뜬 뒤
        setTimeout(function () {
            if (!modal || tour !== me || popup !== pp || !pp.isOpen()) return;
            tourStep(me);
        }, TOUR_MS);
    }
    function showJam(k, onTour) {   // 정체 목록·빨간 점을 누르면 그 구간으로 + 말풍선. k = 정체 번호, 또는 서행 { run, key } (2026-12-24)
        if (modal && !(map && map.getLayer("trf-line"))) { waitGo = function () { showJam(k, onTour); }; return; }
        var slow = k && k.run ? k : null, c = slow ? null : (D.c || [])[k]; if ((!c && !slow) || !map) return;
        if (c && jamSeg(c) < 0) return;
        if (!slow && !onTour) {   // 2026-12-31 17:54 사용자: 이미 보던 도로의 정체를 눌러도(전에는 그곳만) 처음처럼 차례로. 2026-12-26: 정체 목록·빨간 점도 노선 목록과 같게 — 도로 전체 → 긴 곳 몇 군데를 한 방향으로 → 도로 전체
            var plan = routePlan(c[3], jamKey(c));
            if (plan) {
                stepTo({ t: "route", sel: c[3] });
                try { if (hs() === 2) history.replaceState({ tm: 2, r: c[3] }, ""); else if (hs() === 1) history.pushState({ tm: 2, r: c[3] }, ""); } catch (e) {}
                routeRun(c[3], plan);
                return;
            }
        }
        var run = slow ? slow.run : jamRun(c), pts0 = lineOfRun(run), s = D.s[run[0]], r = R[s[5]], to = s[6] === "E" ? (r && r.to) : (r && r.from);
        var already = sel === s[5];   // 2026-12-19: 이미 그 도로를 보고 있으면 "도로 전체" 단계 없이 바로 확대
        if (!onTour && !slow) stepTo({ t: "jam", sel: s[5] });
        var myTour = tour = onTour || (slow ? null : { left: [], end: s[5] });   // 이미 그 도로를 보는 중에 누른 정체: 그곳만 보여 주고 도로 전체로
        var b = new maplibregl.LngLatBounds(); pts0.forEach(function (p) { b.extend(p); });
        /* 2026-12-18 19:3x: 말풍선이 정체 구간 선을 가리지 않게 — 구간을 다 보이게 맞춘 뒤, 화면에서 선의 가운데 점을 찾아
           선과 직각 방향(지도 가운데 쪽)으로 말풍선을 띄워요. 위·아래 여백은 말풍선 자리만큼 더 줌 */
        if (popup) { popup.remove(); popup = null; }
        /* 2026-12-18 19:4x: 먼저 그 도로 전체를 보여 주고(1.2초, 19:5x 그 도로만) → 잠깐 멈춘 뒤(0.9초) → 정체 구간으로 천천히 확대(2초) → 말풍선.
           중간에 사용자가 지도를 끌거나 확대하면 거기서 멈춰요 */
        try { if (hs() === 2) history.replaceState({ tm: 2, r: s[5] }, ""); else if (hs() === 1) history.pushState({ tm: 2, r: s[5] }, ""); } catch (e) {}   // 폰 뒤로가기 = 전체 보기로 (노선 고를 때와 같게)
        if (map.getLayer("trf-line")) select(s[5], false, true);   // 그 도로만 남기고 다른 도로는 숨김 (노선 고른 것과 같게 기점·종점 표시)
        curJam = slow ? -1 : k; drawSel();   // 2026-12-19: 누른 정체 구간 표시
        jamDots(false);
        if (popup) { popup.remove(); popup = null; }
        var whole = new maplibregl.LngLatBounds();
        if (r && r.segs) r.segs.forEach(function (j) { lineOf(D.s[j]).forEach(function (p) { whole.extend(p); }); });
        var html = '<div class="tm-pop"><b>' + esc(r ? r.name : c[0]) + "</b><br>" + (to ? esc(to) + " 방향 · " : "") + esc(slow ? nameA(s) + "→" + nameB(D.s[run[run.length - 1]]) : c[1]) +
                '<br><span style="color:' + (slow ? "#b45309" : COLOR[3]) + ';font-weight:800">● ' + (slow ? "서행 40~80km/h" : "정체 " + c[2] + "km/h") + "</span>" +
                '<span style="color:#4b5868;font-weight:600"> · 구간 약 ' + jamKm(run) + "km</span></div>";
        var my = {};
        jamPopFor = my;
        function live() { return jamPopFor === my && !!map; }
        function onUser(e) { if (e && e.originalEvent) jamPopFor = null; }   // 사용자가 직접 움직이면 그만
        map.off("movestart", jamStop); jamStop = onUser; map.on("movestart", jamStop);
        function step(run, wait, next) {   // run 하고, 움직임이 끝나면(없으면 wait 뒤) next
            var gone = false;
            function go() { if (gone) return; gone = true; if (live()) next(); }
            map.once("moveend", function () { setTimeout(go, 0); });
            run();
            setTimeout(go, wait);
        }
        function place() {
            if (!live() || popup) return;
            jamPopFor = null; map.off("movestart", jamStop);
            var pts = pts0.map(function (q) { return map.project(q); }), m = sideOf(pts);
            popup = new maplibregl.Popup({ closeButton: true, maxWidth: narrow() ? "220px" : "260px", anchor: m.anchor, offset: m.offset, focusAfterOpen: false })
                .setLngLat(map.unproject(m.at)).setHTML(html).addTo(map);
            var pp = popup;
            pp.on("close", function () { if (popup === pp || !popup) jamDots(true); });
            requestAnimationFrame(function () { inView(pp); });
            if (myTour && tour === myTour && (myTour.left.length || myTour.end)) tourNext(myTour, pp);
        }
        function zoomIn() {
            atSec = true;
            var pad = narrow() ? { top: 60, bottom: 60, left: 50, right: 50 } : { top: 110, bottom: 110, left: 150, right: 150 };   // 폰(좁은 지도)은 여백 작게
            step(function () { map.fitBounds(b, { padding: pad, maxZoom: 12, duration: 2000, essential: true }); }, 2300, place);
        }
        if (whole.isEmpty() || already) { zoomIn(); return; }
        step(function () { map.fitBounds(whole, { padding: { top: 50, bottom: 40, left: 40, right: 40 }, maxZoom: 11, duration: 1200, essential: true }); }, 1450,
            function () { setTimeout(function () { if (live()) zoomIn(); }, 900); });
    }
    var jamStop = function () {};
    /* 2026-12-19 19:0x: 정체 구간으로 확대해 보는 동안은 빨간 점·속도 글씨를 숨김(도로·말풍선을 가려서). 말풍선을 닫거나 전체 보기·다른 노선으로 가면 다시 */
    function jamDots(on) {
        if (!map) return;
        ["jam-dot", "jam-label"].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none"); });
    }
    function narrow() { return !!map && map.getContainer().clientWidth < 600; }
    /* 2026-12-18 20:1x: 말풍선이 지도 밖으로 잘리면(폰) 잘린 만큼 지도를 밀어서 다 보이게 */
    function inView(pp) {
        if (!map || popup !== pp || !pp.getElement()) return;
        var r = pp.getElement().getBoundingClientRect(), c = map.getContainer().getBoundingClientRect(), M = 8, dx = 0, dy = 0;
        if (r.left < c.left + M) dx = r.left - (c.left + M); else if (r.right > c.right - M) dx = r.right - (c.right - M);
        if (r.top < c.top + M) dy = r.top - (c.top + M); else if (r.bottom > c.bottom - M) dy = r.bottom - (c.bottom - M);
        if (dx || dy) map.panBy([dx, dy], { duration: 450 });
    }
    var jamPopFor = null;
    /* 2026-12-18 20:0x: 정체 구간 길이(지도 선 길이, IC~IC 구간 전체) — 10km 아래는 소수 한 자리 */
    function jamKm(run) { var L = run.reduce(function (n, i) { return n + lenOf(lineOf(D.s[i])); }, 0); return L < 10 ? (Math.round(L * 10) / 10).toFixed(1) : String(Math.round(L)); }
    /* 화면 좌표 선(pts) → 가운데 점, 말풍선 꼭지 방향(anchor), 떨어질 거리 */
    function sideOf(pts) {
        var L = 0, i, seg = [];
        for (i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(l); L += l; }
        var half = L / 2, at = pts[0], dx = 1, dy = 0;
        for (i = 1; i < pts.length; i++) {
            if (half <= seg[i - 1] || i === pts.length - 1) {
                var t = seg[i - 1] ? Math.min(1, half / seg[i - 1]) : 0;
                at = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
                break;
            }
            half -= seg[i - 1];
        }
        var a = pts[0], z = pts[pts.length - 1];   // 구간 전체 방향
        dx = z.x - a.x; dy = z.y - a.y; var n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
        var nx = -dy, ny = dx;                       // 직각 방향 두 쪽 중 지도 가운데 쪽(넓은 쪽)으로
        var cv = map.getContainer(), cx = cv.clientWidth / 2, cy = cv.clientHeight / 2;
        if (nx * (cx - at.x) + ny * (cy - at.y) < 0) { nx = -nx; ny = -ny; }
        if (Math.abs(nx) < 0.15 && Math.abs(ny) < 0.15) { nx = 0; ny = -1; }
        var ang = Math.atan2(ny, nx) * 180 / Math.PI;   // 말풍선이 갈 방향 (0 = 오른쪽, 90 = 아래)
        var dirs = ["left", "top-left", "top", "top-right", "right", "bottom-right", "bottom", "bottom-left"];   // 그 방향일 때 꼭지(말풍선의 어느 쪽이 점에 붙나)
        var k = ((Math.round(ang / 45) % 8) + 8) % 8;
        var D2 = 16, off = [Math.round(nx * D2), Math.round(ny * D2)];
        return { at: at, anchor: dirs[k], offset: off };
    }
    function drawJamList() {
        var L = jams();
        modal.querySelector(".tm-list").innerHTML = L.length ? L.map(function (j) {
            var c = j.c;
            return '<button type="button" class="tm-r tm-j' + "" + '" data-j="' + j.k + '">' + shieldHTML(c[3]) +
                '<span class="nm">' + esc(R[c[3]] ? R[c[3]].name : String(c[0]).replace(/선(\(|$)/, "고속도로$1")) + "<small>" + esc(String(c[1]).replace("→", " → ")) + "</small></span>" +
                '<em class="sp">' + c[2] + "km/h<small class=\"km\">" + jamKm(jamRun(j.c)) + "km</small></em></button>";
        }).join("") : (D && D.off ? '<div class="tm-none">' + (D.why === "net" ? "📡 새 교통 정보를 다시 받는 중이에요" : (D.src === "its" ? "국가교통정보센터" : "도로공사") + "에서 새 정보가 오지 않아 정체 정보가 없어요") + "</div>" : '<div class="tm-none">지금 정체 구간이 없어요 🙂</div>');
    }
    function drawList() {
        var nb = modal.querySelector('.tm-tabs button[data-t="jam"] .n'); if (nb) nb.textContent = jams().length;
        if (tab === "jam") { drawJamList(); modal.querySelectorAll(".tm-tabs button[data-t]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-t") === tab); }); return; }
        var codes = Object.keys(R);
        var list = tab === "major" ? MAJOR.filter(function (c) { return R[c]; })
            : codes.sort(function (a, b) { return R[a].name.localeCompare(R[b].name, "ko"); });
        modal.querySelector(".tm-list").innerHTML = list.map(function (c) {
            var r = R[c];
            return '<button type="button" class="tm-r' + (c === sel ? " on" : "") + '" data-c="' + esc(c) + '">' + shieldHTML(c) +
                '<span class="nm">' + esc(r.name) + "</span>" + stState(r) + "</button>";
        }).join("");
        modal.querySelectorAll(".tm-tabs button[data-t]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-t") === tab); });
    }

    function barHTML(r, dir) {
        var S = D.s, list = (r.dirs[dir] || []).slice();
        if (!list.length) return "";
        if (dir === "S") list.reverse();   // 두 줄 모두 왼쪽 = 기점, 오른쪽 = 종점
        var L = list.map(function (i) { return Math.max(0.3, lenOf(lineOf(S[i]))); }), tot = L.reduce(function (a, b) { return a + b; }, 0) || 1;
        var cells = list.map(function (i, k) {
            var s = S[i], a = nameA(s) || "?", b = nameB(s) || "?";
            return '<i data-i="' + i + '" style="width:' + (L[k] / tot * 100).toFixed(3) + "%;background:" + LINE[s[4]] + '" title="' + esc(a + " → " + b + " · " + GRADE[s[4]]) + '"></i>';
        }).join("");
        // IC 이름: 처음·끝 + 사이사이 몇 개 (겹치지 않게 18%마다)
        var ics = [], acc = 0, last = -100;
        list.forEach(function (i, k) {
            var s = S[i], nm = dir === "S" ? nameB(s) : nameA(s);
            var p = acc / tot * 100;
            if (nm && (k === 0 || p - last >= 18) && p < 82) { ics.push('<span style="left:' + p.toFixed(1) + '%">' + esc(nm.replace(/(IC|JCT|JC|TG)$/, "")) + "</span>"); last = p; }
            acc += L[k];
        });
        var endS = S[list[list.length - 1]], endNm = dir === "S" ? nameA(endS) : nameB(endS);
        if (endNm) ics.push('<span style="left:100%">' + esc(endNm.replace(/(IC|JCT|JC|TG)$/, "")) + "</span>");
        var lab = dir === "E" ? "→ " + (r.to || "종점") + " 방향" : "← " + (r.from || "기점") + " 방향";
        return '<div class="tm-bar-t"><span>' + esc(lab) + "</span></div>" + '<div class="tm-bar" data-dir="' + dir + '">' + cells + "</div>" + '<div class="tm-ics">' + ics.join("") + "</div>";
    }

    /* 2026-12-19: 막대 안내 말풍선 — 막대 칸이나 정체 구간을 한 번 눌러 보면(또는 ✕) 다음부터 안 보여요 */
    var TIP_KEY = "tm-bar-tip-v1", curJam = -1;
    function tipOn() { try { return localStorage.getItem(TIP_KEY) !== "1"; } catch (e) { return true; } }
    function tipDone() { try { localStorage.setItem(TIP_KEY, "1"); } catch (e) {} var t = modal && modal.querySelector(".tm-tip"); if (t) t.remove(); }
    function drawSel() {
        var box = modal.querySelector(".tm-sel");
        allBtn();
        if (!sel || !R[sel]) { box.classList.remove("on"); box.innerHTML = ""; return; }
        var r = R[sel], S = D.s;
        /* 2026-12-24 사용자: 고른 도로의 정체 목록은 위치순 — 위 막대와 같게 기점(왼쪽)부터 종점까지 (전국 "정체" 탭은 느린 순 그대로) */
        var jams = (D.c || []).filter(function (c) { return c[3] === sel; }).map(function (c) { var i = jamSeg(c); return { c: c, p: i >= 0 ? roadPos(midSeg(jamRun(c))) : Infinity }; })
            .sort(function (x, y) { return x.p === y.p ? 0 : x.p - y.p; }).map(function (j) { return j.c; });
        box.innerHTML =
            '<div class="tm-sel-h">' + shieldHTML(sel) + "<b>" + esc(r.name) + '</b><button type="button" class="tm-fold" aria-label="목록 접기">▼</button></div>' +
            '<div class="tm-se">기점 <em>' + esc(r.from || "-") + "</em> → 종점 <em>" + esc(r.to || "-") + "</em>" + (r.km ? " · 약 " + r.km + "km" : "") + "</div>" +
            barHTML(r, "E") + barHTML(r, "S") +
            (tipOn() ? '<div class="tm-tip">👆 <b>막대의 구간</b>' + (jams.length ? '이나 <b>정체 구간</b>' : "") + '을 누르면 지도가 확대돼요<button type="button" class="tm-tipx" aria-label="안내 닫기">✕</button></div>' : "") +
            (jams.length ? '<ul class="tm-jams">' + jams.map(function (c) {
                var k = (D.c || []).indexOf(c);   // 2026-12-19: 누르면 그 정체 구간으로 확대
                return '<li class="tm-sj' + (k === curJam ? " on" : "") + '" data-j="' + k + '" role="button" tabindex="0">🔴 ' + esc(c[1]) + " <em>" + c[2] + 'km/h</em></li>';
            }).join("") + "</ul>" : "");
        box.classList.add("on");
    }

    /* ↺ 되돌리기 (2026-12-26 19:10 사용자와 정한 규칙, 12-23의 "바로 앞 화면으로"를 바꿈) — 누를 때마다 한 단계씩 넓은 화면으로:
       ① 확대했거나 움직인 화면(몇 번 움직였든, 차례 보기가 어디서 멈췄든) → 지금 보던 도로 전체
       ② 도로 전체 → 바로 전에 본 도로 전체   ③ 처음 본 도로 전체 → 전국 화면. 도로를 안 고르고 확대만 했으면 바로 전국 화면
       cv = 지금 화면: all(전국) / route(도로 전체 — 차례 보기로 확대 중이면 atSec) / jam(정체 구간) / free(직접 움직였거나 막대로 확대)
       steps = 앞에서 본 도로 코드들. "전체 보기"·폰 뒤로가기로 전국 화면에 오면 비움 */
    var steps = [], cv = { t: "all" }, isSolo = false, undoGo = null;
    function stepTo(v) {
        if (cv.sel && cv.sel !== v.sel) { steps.push(cv.sel); if (steps.length > 40) steps.shift(); }
        cv = v; allBtn();
    }
    function stepsClear() { steps = []; cv = { t: "all" }; allBtn(); }
    function allBtn() { var b = modal && modal.querySelector(".tm-allc"); if (b) b.classList.toggle("on", !!sel || cv.t !== "all"); }   // 지도 위 "전체 보기"는 전국 화면이 아닐 때만
    function goAll() {   // 지도 위 "전체 보기": 몇 단계를 들어갔든 한 번에 처음 전국 화면으로 (↺를 끝까지 누른 것과 같음)
        if (undoGo) return;
        tour = null; stepsClear();
        if (hs() === 2) { undoGo = cv; history.back(); return; }
        undoShow();
    }
    function gestStart(e) { if (e && e.originalEvent && map && cv.t !== "free") stepTo({ t: "free", sel: sel }); }   // 사용자가 직접 끌기·확대를 시작할 때
    function undo() {
        if (undoGo) return;   // 앞의 되돌리기가 끝나는 중이면 기다림 (아주 빠른 두 번 누르기)
        tour = null;
        var code = cv.sel && (cv.t !== "route" || atSec) ? cv.sel : "";   // ①
        while (!code && cv.t === "route" && steps.length) { code = steps.pop(); if (!R[code]) code = ""; }   // ②
        if (!code || !R[code]) {   // ③
            stepsClear();
            if (hs() === 2) { undoGo = cv; history.back(); return; }   // 폰 뒤로가기 기록도 같이 한 칸 → onPop에서 이어서
            undoShow(); return;
        }
        cv = { t: "route", sel: code }; allBtn();
        try { if (hs() === 2) history.replaceState({ tm: 2, r: code }, ""); else if (hs() === 1) history.pushState({ tm: 2, r: code }, ""); } catch (e) {}
        select(code, true);
    }
    function undoShow() {   // 전국 화면
        if (!map) return;
        var dl = modal && modal.querySelector(".tm-dlg");
        if (dl && dl.classList.contains("mini")) { setMini(false); setTimeout(function () { if (modal && cv.t === "all") select("", true); }, 80); return; }   // 폰: 접힌 목록도 처음처럼 펴고 전국 화면
        select("", true);
    }
    /* 2026-12-16: 폰 "뒤로가기" — 큰 지도를 열면 기록 한 칸(tm:1), 노선을 고르면 한 칸 더(tm:2).
       뒤로가기: 노선 보던 중이면 전체 보기로, 전체 보기면 큰 지도 닫기 (홈을 떠나지 않아요) */
    function hs() { return (history.state && history.state.tm) || 0; }
    function pickRoute(code, show) {   // 목록·선·막대에서 노선을 고를 때. show: 정체·서행 먼저 보여 주기 (노선 목록에서 고를 때만, 2026-12-25)
        if (!code) { unpick(); return; }
        stepTo({ t: "route", sel: code });
        try { if (hs() === 2) history.replaceState({ tm: 2, r: code }, ""); else if (hs() === 1) history.pushState({ tm: 2, r: code }, ""); } catch (e) {}
        if (!show) { select(code, true); return; }
        if (!(map && map.getLayer("trf-line"))) { select(code, true); waitGo = function () { if (sel === code) routeGo(code); }; return; }   // 지도가 아직이면 뜬 뒤에
        routeGo(code);
    }
    function unpick() {          // "전체 보기" 버튼·같은 노선 다시 누르기
        stepsClear();
        if (hs() === 2) { history.back(); return; }   // → popstate에서 전체 보기로
        select("", true);
    }
    function onPop() {
        if (!modal) return;
        if (undoGo) { undoGo = null; undoShow(); return; }   // ↺ 되돌리기
        if (hs() === 2 && history.state.r && R[history.state.r]) { stepTo({ t: "route", sel: history.state.r }); select(history.state.r, true); return; }   // 앞으로가기
        if (hs() === 1) { stepsClear(); if (sel) select("", true); return; }   // 노선 → 전체 보기
        close(true);                                              // 전체 보기 → 큰 지도 닫기
    }
    function select(code, fit, solo) {   // solo: 다른 도로는 아예 숨김 (정체 구간 보여 줄 때, 2026-12-18 19:5x)
        if ((code || "") !== sel) curJam = -1;
        sel = code || ""; isSolo = !!solo; if (fit) { atSec = false; foldSoon(FOLD_IDLE); }
        if (popup) { popup.remove(); popup = null; }   // 2026-12-18 20:0x: 전체 보기·다른 노선으로 바꾸면 정체 말풍선도 닫기 (확대 중이던 것도 멈춤)
        jamPopFor = null; if (map) map.off("movestart", jamStop);
        jamDots(true);
        drawList(); drawSel(); drawMini(); hoverBar("");
        if (sel) sideTop();
        layReset();   // 2026-12-19 20:5x: 노선 고르기·전체 보기 땐 휴게소·돌발상황 숨김 (직접 확대하면 보임)
        if (map && map.getLayer("trf-line")) drawShields();
        if (!map || !map.getLayer("trf-line")) return;
        var op = sel ? ["case", ["==", ["get", "c"], sel], 1, solo ? 0 : 0.18] : 1;
        map.setPaintProperty("trf-line", "line-opacity", op);
        map.setPaintProperty("trf-case", "line-opacity", sel ? ["case", ["==", ["get", "c"], sel], 1, solo ? 0 : 0.12] : 0.95);
        var hot = ["all", ["==", ["get", "c"], sel || "none"], [">=", ["get", "g"], 2]];   // 고른 노선의 서행·정체 구간은 굵게
        ["trf-hot", "trf-hotcase"].forEach(function (id) { if (map.getLayer(id)) map.setFilter(id, hot); });   // 굵기는 따로 그린 줄로 (배율에만 따라야 확대 도중 두 방향이 안 벌어짐)
        ["trf-sh", "trf-sh2"].forEach(function (id) { if (map.getLayer(id)) map.setPaintProperty(id, "icon-opacity", sel ? ["case", ["==", ["get", "c"], sel], 1, solo ? 0 : 0.35] : 1); });
        if (map.getLayer("ic-dot")) ["icon-opacity", "text-opacity"].forEach(function (k) { map.setPaintProperty("ic-dot", k, sel ? ["case", ["in", "|" + sel + "|", ["get", "c"]], 1, solo ? 0 : 0.4] : 1); });
        if (map.getLayer("jam-dot")) { var jf = sel ? ["==", ["get", "c"], sel] : null; map.setFilter("jam-dot", jf); map.setFilter("jam-label", jf); }
        var icf = ["in", "|" + (sel || "none") + "|", ["get", "c"]];
        if (map.getLayer("ic-sel-dot")) map.setFilter("ic-sel-dot", icf);
        pins.forEach(function (p) { p.remove(); }); pins = [];
        if (!sel) { if (fit) fitAll(); return; }
        var r = R[sel], b = new maplibregl.LngLatBounds();
        r.segs.forEach(function (i) { lineOf(D.s[i]).forEach(function (p) { b.extend(p); }); });
        if (fit && !b.isEmpty()) map.fitBounds(b, { padding: { top: 50, bottom: 40, left: 40, right: 40 }, maxZoom: 11, duration: fit > 1 ? fit : 700 });
        [["from", r.fromPt, "기점 " + (r.from || "")], ["to", r.toPt, "종점 " + (r.to || "")]].forEach(function (x) {
            if (!x[1]) return;
            var el = document.createElement("div"), pin = document.createElement("div");   // 바깥 div는 MapLibre가 위치를 잡고, 안쪽이 말풍선
            pin.className = "tm-pin " + x[0]; pin.textContent = x[2]; el.appendChild(pin);
            pins.push(new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, -4] }).setLngLat(x[1]).addTo(map));
        });
    }
    /* ---------- 폰: 확대·이동하면 목록 접기 ---------- */
    function isPhone() { return !!(window.matchMedia && window.matchMedia("(max-width: 760px)").matches); }
    /* 2026-12-24 20:02 사용자: 폰에서 목록을 내려 도로를 누르면(정체·서행을 차례로 볼 때도) 목록이 맨 위로 — "전체 보기"와 서행·정체 막대가 바로 보이게 */
    function sideTop() {
        if (!modal || !isPhone()) return;
        var sd = modal.querySelector(".tm-side"); if (!sd) return;
        sd.scrollTop = 0; requestAnimationFrame(function () { sd.scrollTop = 0; });
    }
    function setMini(on) {
        var dlg = modal && modal.querySelector(".tm-dlg"); if (!dlg) return;
        if (dlg.classList.contains("mini") === !!on) return;
        dlg.classList.toggle("mini", !!on);
        if (on) drawMini(); else { if (sel) sideTop(); foldSoon(FOLD_IDLE); }
        requestAnimationFrame(function () { if (map) map.resize(); });
    }
    /* 폰: 아래 노선 목록을 저절로 접어 지도가 크게 보이게 (2026-12-26 사용자)
       15:30 큰 지도를 열면 2초(FOLD_OPEN) 뒤 / 16:01 전체 보기로 돌아오면 3초(FOLD_IDLE) 뒤, 그 전이라도 지도 아무 곳(바다 포함)을 누르면 바로
       16:19 도로를 고른 뒤에도 입력이 없으면. → 목록이 펴져 있으면 언제든: 목록을 만지거나 밀 때마다 새로 셈
       16:47 3초 → 4초 (처음 열 때 2초는 그대로) */
    var FOLD_OPEN = 2000, FOLD_IDLE = 4000, foldT = null;
    function foldSoon(ms) {
        clearTimeout(foldT);
        if (!isPhone() || !modal) return;
        var m = modal;
        foldT = setTimeout(function () { if (modal === m) foldNow(true); }, ms);
    }
    /* 2026-12-26 16:22 사용자: 폰에서 지도 출처 글씨(OpenFreeMap·OpenStreetMap)도 저절로 접기.
       출처는 꼭 있어야 하고, OpenStreetMap 지침은 "지도를 만지면 바로, 아니면 5초 뒤" 접는 것까지 허용(접어도 ⓘ는 남김) → 5초(ATTR_MS) */
    var ATTR_MS = 5000;
    function attrFold() {
        var a = modal && modal.querySelector(".maplibregl-ctrl-attrib"); if (!a || !isPhone()) return;
        a.classList.remove("maplibregl-compact-show"); a.removeAttribute("open");
    }
    function foldNow(refit) {   // refit: 넓어진 자리에 전국(또는 고른 도로 전체)을 다시 맞춤. 차례로 보는 중이거나 사용자가 움직여 둔 지도는 그 자리 그대로
        clearTimeout(foldT);
        if (!isPhone() || !modal || !map || modal.querySelector(".tm-dlg.mini")) return;
        setMini(true); map.resize();
        if (!refit || tour) return;
        if (!sel) { if (cv.t === "all") fitAll(); } else if (cv.t === "route" && !atSec) goHome();
    }
    function centerRoute() {   // 고른 노선이 없으면 지도 가운데에 가장 가까운 고속도로
        if (!map || !map.getLayer("trf-line")) return "";
        var c = map.project(map.getCenter()), best = "", bd = Infinity;
        map.queryRenderedFeatures([[c.x - 70, c.y - 70], [c.x + 70, c.y + 70]], { layers: ["trf-line"] }).forEach(function (f) {
            var g = f.geometry, pts = g.type === "LineString" ? g.coordinates : [].concat.apply([], g.coordinates || []);
            pts.forEach(function (q) { var p = map.project(q), d = (p.x - c.x) * (p.x - c.x) + (p.y - c.y) * (p.y - c.y); if (d < bd) { bd = d; best = f.properties.c; } });
        });
        return best;
    }
    function drawMini() {
        var b = modal && modal.querySelector(".tm-mini"); if (!b) return;
        var code = sel || centerRoute(), r = code && R[code];
        b.setAttribute("data-c", r ? code : "");
        b.innerHTML = r ? shieldHTML(code) + '<span class="nm">' + esc(r.name) + '</span><span class="more">목록 ▲</span>'
            : '<span class="nm">🚗 고속도로 노선</span><span class="more">목록 ▲</span>';
    }
    /* 2026-12-16 09:4x: 큰 지도 첫 화면에도 고속도로 번호 표지 (정체는 선 색으로 보이니 번호만) */
    var shields = [], SH_HIDE = 8.5;   // 09:5x: 노선마다 번호 1개 (전체 보기·노선 고른 뒤 모두), 줌 8.5 이상이면 숨김 — PC·폰 같음
    function drawShields() {   // 노선마다 번호 표지 한 개 (Worker의 r: 노선 가운데쯤 자리). 노선을 고르면 그 노선 것만
        shields.forEach(function (m) { m.remove(); }); shields = [];
        if (!map) return;
        var r = D.r || {}, z = map.getZoom();
        Object.keys(r).forEach(function (code) {
            if (!ROUTE_NO[code] || (sel && code !== sel)) return;
            if (!sel && z < 6.6 && MAJOR.indexOf(code) < 0) return;   // 전국 화면에선 주요 노선만
            var el = document.createElement("div"); el.className = "tm-shm"; el.innerHTML = shieldHTML(code);
            el.title = R[code] ? R[code].name : code;
            el.addEventListener("click", function (ev) { ev.stopPropagation(); if (byTouch) foldNow(false); if (sel !== code) pickRoute(code, true); });
            shields.push(new maplibregl.Marker({ element: el }).setLngLat([r[code][1], r[code][2]]).addTo(map));
        });
        shields.forEach(function (m) { m.getElement().style.display = z >= SH_HIDE ? "none" : ""; });   // 확대하면 숨김 (IC 이름이 대신), 다시 축소하면 보임
    }
    function hoverBar(code) {   // 2026-12-17: PC — 마우스를 올린 도로 이름을 지도 아래에. 다른 도로에 닿을 때까지 남아 있어서 마우스를 옮겨 누를 수 있음
        var b = modal && modal.querySelector(".tm-hv"); if (!b) return;
        var r = code && code !== sel && R[code];
        if (!r) { hoverWait(); b.classList.remove("on"); b.removeAttribute("data-c"); return; }
        if (b.getAttribute("data-c") === code) { b.classList.add("on"); return; }
        b.setAttribute("data-c", code);
        b.innerHTML = shieldHTML(code) + '<span class="nm">' + esc(r.name) + '</span><span class="go">이 노선 보기</span>';
        b.classList.add("on");
    }
    /* 2026-12-17 18:4x: 막대 바꾸는 방식 다시 —
       (전) 선 밖으로 1~2px만 벗어나도 기다림이 처음부터라 다른 도로로 거의 안 바뀜, 처음 지나친 도로는 바로 떠서 고정
       (후) 마우스 둘레 7px 안의 도로를 봄. 처음 뜰 때도 HV_FIRST, 바꿀 때 HV_WAIT 동안 그 도로 가까이 있어야 함
            (중간에 0.25초 넘게 떨어지면 취소 → 지나가는 선은 무시) */
    /* 2026-12-26 15:03 사용자 "그래라": 마우스를 새 도로 위에 딱 멈추면 움직임이 없어 0.25초 규칙에 걸려 앞 도로 이름이 남았음
       → hvNow(지금 마우스 밑 도로)가 그 도로면 바꿈 */
    var hvNow = "", hvT = null, hvC = "", seen = {}, HV_FIRST = 300, HV_WAIT = 500, HV_GAP = 250;
    function hoverWait() { clearTimeout(hvT); hvT = null; hvC = ""; }
    function roadAt(pt) {
        var L = ["trf-line"], f = map.queryRenderedFeatures(pt, { layers: L });
        if (!f.length) f = map.queryRenderedFeatures([[pt.x - 7, pt.y - 7], [pt.x + 7, pt.y + 7]], { layers: L });
        if (!f.length) return "";
        var b = modal.querySelector(".tm-hv"), cur = b && b.getAttribute("data-c");
        for (var i = 0; i < f.length; i++) { var c = f[i].properties.c; if (c === hvC || c === cur) return c; }   // 두 도로가 가까우면 지금 것 먼저
        return f[0].properties.c;
    }
    function hoverSeen(code) {
        hvNow = code || "";
        if (!code || code === sel) return;
        var now = Date.now(); seen[code] = now;
        var b = modal && modal.querySelector(".tm-hv"); if (!b) return;
        var cur = b.classList.contains("on") ? b.getAttribute("data-c") : "";
        if (cur === code) { if (hvC) hoverWait(); return; }
        if (hvC === code) return;   // 이미 기다리는 중
        hoverWait(); hvC = code;
        (function tick(c) {
            hvT = setTimeout(function () {
                hvT = null;
                if (!modal || hvC !== c) return;
                if (hvNow === c || Date.now() - (seen[c] || 0) < HV_GAP) { hvC = ""; hoverBar(c); } else hvC = "";
            }, cur ? HV_WAIT : HV_FIRST);
        })(code);
    }
    function goHome() {   // 처음 위치: 전체 보기면 처음 전국 화면, 노선을 보는 중이면 그 노선을 처음 보여 준 화면
        if (!map) return;
        if (popup) { popup.remove(); popup = null; }
        layReset();
        if (sel && R[sel]) {
            var b = new maplibregl.LngLatBounds();
            R[sel].segs.forEach(function (i) { lineOf(D.s[i]).forEach(function (p) { b.extend(p); }); });
            if (!b.isEmpty()) { map.fitBounds(b, { padding: { top: 50, bottom: 40, left: 40, right: 40 }, maxZoom: 11, duration: 700 }); return; }
        }
        fitAll();
    }
    function HomeControl() {}
    /* 2026-12-23 19:36: 집 모양 → 되돌아가는 동그라미 화살표 */
    HomeControl.prototype.onAdd = function () {
        var c = document.createElement("div"); c.className = "maplibregl-ctrl maplibregl-ctrl-group";
        c.innerHTML = '<button type="button" class="tm-home" title="되돌리기 (계속 누르면 전국 화면)" aria-label="되돌리기"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 8.2A8.4 8.4 0 1 1 3.6 12.6"/><path d="M4 3.4v5h5"/></svg></button>';   // 2026-12-19: ⌂ 글자 → 집 모양 선 아이콘
        c.querySelector("button").addEventListener("click", undo);
        return c;
    };
    HomeControl.prototype.onRemove = function () {};
    function AllControl() {}
    AllControl.prototype.onAdd = function () {
        var c = document.createElement("div"); c.className = "maplibregl-ctrl tm-allc";
        c.innerHTML = '<button type="button" class="tm-all" title="처음 전국 화면으로">전체 보기</button>';
        c.querySelector("button").addEventListener("click", goAll);
        return c;
    };
    AllControl.prototype.onRemove = function () {};
    function fitAll() { if (map) map.fitBounds([[125.9, 34.3], [129.65, 38.45]], { padding: 20, duration: 600 }); }

    /* 2026-12-28 13:24 사용자: 바탕색을 흰색 대신 크림. 16:50 조금 더 여리게(시안 1). 바탕 지도(positron)는 그대로 두고 색만 바꿈 — 색을 바꾸려면 BASE만 고치기 */
    var BASE = { land: "#faf3e4", water: "#c6e0ec", wood: "#f0ebd5", city: "#f5ead5", edge: "#e8dcc5", road: "#fffdf8", line: "#c5b69d", text: "#33291c", halo: "#fffaf0", sea: "#3f6d8a" };
    function baseColors() {
        function put(id, k, v) { try { map.setPaintProperty(id, k + "-transition", { duration: 0 }); map.setPaintProperty(id, k, v); } catch (e) {} }
        (map.getStyle().layers || []).forEach(function (l) {
            var id = l.id;
            if (l.type === "background") put(id, "background-color", BASE.land);
            else if (l.type === "fill") {
                if (id === "water") put(id, "fill-color", BASE.water);
                else if (id === "park" || id === "landcover_wood") put(id, "fill-color", BASE.wood);
                else if (id === "landuse_residential") put(id, "fill-color", BASE.city);
                else if (id === "building") { put(id, "fill-color", BASE.city); put(id, "fill-outline-color", BASE.edge); }
                else if (id === "road_area_pier") put(id, "fill-color", BASE.land);
            } else if (l.type === "line") {
                if (id === "waterway") put(id, "line-color", BASE.water);
                else if (id === "road_pier") put(id, "line-color", BASE.land);
                else if (/^boundary/.test(id)) put(id, "line-color", BASE.line);
                else if (/^(highway|tunnel).*casing/.test(id)) put(id, "line-color", BASE.edge);
                else if (/^(highway|tunnel)/.test(id)) put(id, "line-color", BASE.road);
            } else if (l.type === "symbol" && /^(label|water_name|highway-name|airport)/.test(id)) {
                put(id, "text-color", /^water/.test(id) ? BASE.sea : BASE.text); put(id, "text-halo-color", BASE.halo);
            }
        });
    }
    function koreanLabels() {   // 바탕 지도 글자를 한국어 이름으로
        var st = map.getStyle();
        (st.layers || []).forEach(function (l) {
            if (l.type !== "symbol" || !l.layout || !l.layout["text-field"]) return;
            try { map.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:ko"], ["get", "name"]]); } catch (e) {}
        });
    }

    /* ---------- 2026-12-19: 돌발상황(사고·공사·날씨) · 휴게소(기름값) ----------
       돌발상황: Worker 자료 D.ev (5분마다) — 전국 화면부터 보임
       휴게소: Worker ?rest=1 (큰 지도 열 때 한 번) — 줌 8.5부터, 고른 노선의 휴게소는 6.5부터. 왼쪽 위 칸으로 켜고 끄기(기억) */
    var REST_URL = (window.TRAFFIC_WORKER || "https://steep-frog-46b3.sumerboy.workers.dev/") + "?rest=1";
    var evMarks = [], raMarks = [], restData = null, LAY_KEY = "tm-layers-v1";
    var EV_NAME = { acc: "사고", brk: "고장차", jam: "정체", ped: "보행자", work: "작업", wx: "날씨 특보" };   // 2026-12-26 17:16 사용자: 날씨 → 날씨 특보
    function triSvg(c, t) { return '<svg viewBox="0 0 24 22"><path d="M12 1.5 23 20.5H1z" fill="' + c + '" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="17.6" text-anchor="middle" font-size="11" font-weight="900" fill="#fff" font-family="Arial,sans-serif">' + t + "</text></svg>"; }
    var CONE_SVG = '<svg viewBox="0 0 24 22"><path d="M12 1.5 23 20.5H1z" fill="#f59e0b" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.2 9.5h5.6l2.2 7H7z" fill="#fff"/><path d="M8.2 13h7.6" stroke="#f59e0b" stroke-width="1.6"/></svg>';
    var WX_SVG = '<svg viewBox="0 0 24 22"><circle cx="12" cy="11" r="10" fill="#2563eb" stroke="#fff" stroke-width="1.6"/><path d="M12 5.5c2.4 3.2 3.6 5.2 3.6 6.8a3.6 3.6 0 0 1-7.2 0c0-1.6 1.2-3.6 3.6-6.8z" fill="#fff"/></svg>';   // 날씨(비·눈·안개·강풍)
    var FORK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M16.5 21V3c-2.2 1.5-3.2 4-3.2 7.5h3.2"/></svg>';
    var PUMP_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M2.5 21h14M7 7.5h5v4H7zM15 12h2a1.8 1.8 0 0 1 1.8 1.8V17a1.6 1.6 0 0 0 3.2 0V9l-3.5-3.5"/></svg>';
    function evSvg(k) {
        if (k === "acc") return triSvg("#e11d2e", "!");
        if (k === "brk") return triSvg("#f97316", "!");
        if (k === "jam") return triSvg("#e11d2e", "≋");
        if (k === "ped") return triSvg("#7c3aed", "!");
        if (k === "work") return CONE_SVG;
        if (k === "wx") return WX_SVG;
        return triSvg("#f97316", "!");
    }
    function layers() { try { var v = JSON.parse(localStorage.getItem(LAY_KEY) || "{}"); return { ev: v.ev !== false, ra: v.ra !== false }; } catch (e) { return { ev: true, ra: true }; } }
    function setLayer(k, on) {
        var v = layers(); v[k] = on; try { localStorage.setItem(LAY_KEY, JSON.stringify(v)); } catch (e) {}
        if (!on) iconPops(k === "ev" ? evMarks : raMarks);   // 21:3x 끈 쪽 말풍선도 닫기
        layerClass();
    }
    function iconPops(list) { list.forEach(function (m) { var p = m.getPopup && m.getPopup(); if (p && p.isOpen()) p.remove(); }); }
    function layerClass() {
        if (!map) return; var v = layers(), box = map.getContainer();
        box.classList.toggle("ev-off", !v.ev); box.classList.toggle("ra-off", !v.ra);
        var c = modal && modal.querySelector(".tm-lay");
        if (c) { c.querySelector('[data-l="ev"]').classList.toggle("on", v.ev); c.querySelector('[data-l="ra"]').classList.toggle("on", v.ra); }
    }
    function roadName(nm) { return String(nm || "").replace(/선(\(|$)/, "고속도로$1"); }
    /* 21:2x: 휴게소·돌발 아이콘(또는 말풍선) 위를 누르거나 마우스를 올렸으면 아래 도로는 무시 — 그 아이콘 말풍선만 */
    function onIcon(e) { var t = e && e.originalEvent && e.originalEvent.target; return !!(t && t.closest && t.closest(".tm-ev, .tm-ra, .maplibregl-popup")); }
    /* 22:1x: 아이콘 말풍선은 저절로 닫힘 — 사고·공사·날씨 10초, 휴게소·기름값 5초 (✕로 바로 닫아도 됨) */
    function autoClose(pp, ms) {
        var t = null;
        pp.on("open", function () { clearTimeout(t); t = setTimeout(function () { if (pp.isOpen()) pp.remove(); }, ms); });
        pp.on("close", function () { clearTimeout(t); t = null; });
        return pp;
    }
    function drawEvents() {
        evMarks.forEach(function (m) { m.remove(); }); evMarks = [];
        if (!map || !D || !D.ev) return;
        var seen = {};
        D.ev.forEach(function (e) {
            if (e[0] === "jam") return;   // 2026-12-23 사용자: 정체 삼각형은 뺌 — 빨간 삼각형은 사고만 (정체는 빨간 선·빨간 점·정체 목록으로 보임)
            var key = e[0] + "|" + e[1] + "|" + e[2]; if (seen[key]) return; seen[key] = 1;   // 21:3x 같은 자리·같은 종류는 하나만 (글자 띄어쓰기만 다른 것이 겹쳐 쌓이던 것)
            var el = document.createElement("div"); el.className = "tm-ev" + (e[0] === "acc" ? " acc" : ""); el.setAttribute("data-c", e[7] || ""); el.innerHTML = evSvg(e[0]);
            el.setAttribute("title", (EV_NAME[e[0]] || "") + " · " + roadName(e[3]));
            var html = '<div class="tm-ip"><b>' + esc(EV_NAME[e[0]] || "알림") + "</b> · " + esc(roadName(e[3])) + (e[4] ? " " + esc(e[4]) : "") +
                (e[5] ? "<br>" + esc(e[5]) : "") + (e[6] ? '<br><span class="sub">' + esc(e[6]) + "부터</span>" : "") + "</div>";
            evMarks.push(new maplibregl.Marker({ element: el }).setLngLat([e[1], e[2]])
                .setPopup(autoClose(new maplibregl.Popup({ offset: 14, maxWidth: narrow() ? "210px" : "260px", focusAfterOpen: false }).setHTML(html), 10000)).addTo(map));
        });
        accAway();
    }
    function accAway() { evMarks.forEach(function (m) { var el = m.getElement(); el.classList.toggle("away", isSolo && el.getAttribute("data-c") !== sel); }); }   // 정체 구간을 보여 줄 때처럼 다른 도로가 안 보이면 그 도로의 사고도 숨김
    /* 2026-12-26 16:23 사용자: 기름값은 도로마다 최저가만, 돋보이게.
       도로(노선 코드)별로 휘발유·경유·LPG 가장 싼 값과 그 휴게소들. 값이 있는 휴게소가 2곳 이상인 도로만 "최저가"라고 함(비교할 곳이 없으면 값만) */
    var FUEL = [[5, "휘발유"], [6, "경유"], [7, "LPG"]];
    function won(v) { return +String(v || "").replace(/[^0-9]/g, "") || 0; }   // "1,748원" → 1748, 안 파는 곳("X")은 0
    function restLows() {
        var by = {};
        restData.forEach(function (r) {
            var o = by[r[3]] || (by[r[3]] = {});
            FUEL.forEach(function (f) {
                var v = won(r[f[0]]); if (!v) return;
                var q = o[f[0]] || (o[f[0]] = { v: v, n: 0, at: [] }); q.n++;
                if (v < q.v) { q.v = v; q.at = []; }
                if (v === q.v) q.at.push(r[0]);
            });
        });
        return by;
    }
    function wonText(v) { return String(v).replace(/(\d)(?=(\d{3})+$)/g, "$1,"); }
    function drawRest() {
        raMarks.forEach(function (m) { m.remove(); }); raMarks = [];
        if (!map || !restData) return;
        var lows = restLows();
        function lowOf(r) { var L = lows[r[3]] || {}; return FUEL.filter(function (f) { var q = L[f[0]]; return f[0] !== 7 && q && q.n > 1 && won(r[f[0]]) === q.v; }); }   // 이름표는 휘발유·경유만 (LPG는 말풍선에)
        var tagged = restData.filter(function (r) { return lowOf(r).length; });
        restData.forEach(function (r) {
            var el = document.createElement("div"), L = lows[r[3]] || {}; el.className = "tm-ra"; el.innerHTML = FORK_SVG;
            el.setAttribute("data-c", r[3]); el.setAttribute("title", r[0]);
            var tag = lowOf(r), down = false;
            if (tag.length) {   // 상·하행이 마주 보면 겹치지 않게 북쪽 것은 위로, 남쪽 것은 아래로
                down = tagged.some(function (o) { return o !== r && Math.abs(o[1] - r[1]) < 0.12 && Math.abs(o[2] - r[2]) < 0.05 && (o[2] > r[2] || (o[2] === r[2] && tagged.indexOf(o) < tagged.indexOf(r))); });
                el.className += " low" + (down ? " dn" : "");
                el.innerHTML = '<span class="pu">' + PUMP_SVG + "</span><span>" + tag.map(function (f) { return '<span class="fr"><i>' + f[1] + "</i>" + wonText(L[f[0]].v) + "</span>"; }).join("") + '</span><span class="lo">최저</span>';
            }
            var many = FUEL.some(function (f) { return L[f[0]] && L[f[0]].n > 1; });
            var rows = FUEL.map(function (f) {
                var q = L[f[0]]; if (!q || (many && q.n < 2)) return "";
                var here = won(r[f[0]]) === q.v;
                return "<tr><td>" + f[1] + '</td><td class="pr">' + wonText(q.v) + "원</td>" + (many ? '<td class="wh">' + (here ? '<span class="tm-here">여기</span>' :
                    esc(q.at[0].replace(/휴게소$/, "")) + (q.at.length > 1 ? " 외 " + (q.at.length - 1) + "곳" : "")) + "</td>" : "") + "</tr>";
            }).join("");
            var none = !FUEL.some(function (f) { return won(r[f[0]]); });
            var html = '<div class="tm-ip"><b>' + esc(r[0]) + '</b><br><span class="sub">' + esc(roadName(r[4])) + (none ? " · 주유소 정보 없음" : "") + "</span>" +
                (rows ? (many ? '<div class="tm-lt">이 도로 휴게소 최저가</div>' : "") + "<table>" + rows + "</table>" : "") + "</div>";
            raMarks.push(new maplibregl.Marker(tag.length ? { element: el, anchor: down ? "top" : "bottom", offset: [0, down ? 7 : -7] } : { element: el }).setLngLat([r[1], r[2]])
                .setPopup(autoClose(new maplibregl.Popup({ offset: 13, maxWidth: narrow() ? "240px" : "280px", focusAfterOpen: false }).setHTML(html), 5000)).addTo(map));
        });
        restVis();
    }
    var userZoomed = false, LAY_ZOOM = 8, EV_ZOOM = 7, EV_ZOOM_PHONE = 6.4, homeZ = 0, userAct = 0;   // 2026-12-26 17:16 폰은 전국 화면이 6 근처라 조금만 확대해도 보이게
      // 22:4x 폰은 처음 줌이 5.5쯤이라 사고·공사·날씨는 조금 덜 확대해도 보이게
    // 2026-12-26 18:47 사용자: PC에서는 사고·공사가 안 보임 → PC도 전국 화면(homeZ)에서 휠을 두세 칸만 확대하면 보이게 (예전엔 7까지 열 칸쯤 굴려야 했음)
    function restVis() {   // 2026-12-19 20:5x: 사용자가 직접 확대했고(버튼·휠·두 손가락·더블클릭) 줌 8 이상일 때만 휴게소·돌발상황 보임
        if (!map) return;
        var z = map.getZoom(), evHide = !(userZoomed && z >= (isPhone() ? EV_ZOOM_PHONE : Math.min(EV_ZOOM, homeZ + 0.25))), raHide = !(userZoomed && z >= LAY_ZOOM), box = map.getContainer();
        box.classList.toggle("ev-hide", evHide); box.classList.toggle("ra-hide", raHide);
        if (evHide) iconPops(evMarks.filter(function (m) { return !m.getElement().classList.contains("acc"); })); if (raHide) iconPops(raMarks);   // 21:3x 아이콘이 숨으면 그 말풍선도 닫기
    }
    function layReset() { userZoomed = false; iconPops(evMarks); accAway(); restVis(); }   // 전체 보기·노선 고르기·처음 위치·정체 구간 보기 때 다시 숨김
    function loadRest() {
        if (restData) { drawRest(); return; }
        fetch(REST_URL, { cache: "default" }).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
            .then(function (j) { if (j && j.r && j.r.length) { restData = j.r; drawRest(); } }).catch(function () {});
    }
    function LayerControl() {}
    LayerControl.prototype.onAdd = function () {
        var c = document.createElement("div"); c.className = "maplibregl-ctrl tm-lay";
        c.innerHTML = '<button type="button" data-l="ra"><span class="ck"></span><span class="ic ra">' + FORK_SVG + "</span>휴게소·기름값</button>" +   // 21:0x: 휴게소 위, 사고·공사 아래
            '<button type="button" data-l="ev"><span class="ck"></span><span class="ic">' + triSvg("#e11d2e", "!") + "</span>사고·공사·날씨 특보</button>";
        c.addEventListener("click", function (e) {
            var b = e.target.closest && e.target.closest("button[data-l]"); if (!b) return;
            setLayer(b.getAttribute("data-l"), !b.classList.contains("on"));
        });
        return c;
    };
    LayerControl.prototype.onRemove = function () {};

    function addTraffic() {
        map.addSource("trf", { type: "geojson", data: featureCollection(D), tolerance: 0 });   // 선을 줄여 그리지 않게 (줄이면 확대 도중 두 방향이 어긋나 벌어져 보임)
        function ramp(f) { var e = ["interpolate", ["linear"], ["zoom"]]; ROAD.forEach(function (x, n) { e.push(x[0], f(x, n)); }); return e; }
        var off = ramp(function (x) { return x[3]; });
        addPics();
        map.addLayer({ id: "trf-case", type: "line", source: "trf", layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#ffffff", "line-width": ramp(function (x, n) { return x[1] + ROAD_EDGE[n]; }), "line-offset": off, "line-opacity": 0.95 } });
        map.addLayer({ id: "trf-line", type: "line", source: "trf", layout: { "line-cap": "butt", "line-join": "round", "line-sort-key": ["get", "g"] },
            paint: { "line-color": ["match", ["get", "g"], 1, LINE[1], 2, LINE[2], 3, LINE[3], LINE[0]], "line-width": ramp(function (x) { return x[1]; }), "line-offset": off } });
        /* 고른 노선의 서행·정체는 바깥쪽으로만 더 굵게 (가운데에서 두 방향이 맞붙은 자리는 그대로) */
        var hotOff = ramp(function (x) { return x[3] + (x[2] - x[1]) / 2; }), none = ["==", ["get", "c"], "none"];
        map.addLayer({ id: "trf-hotcase", type: "line", source: "trf", filter: none, layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#ffffff", "line-width": ramp(function (x, n) { return x[2] + ROAD_EDGE[n]; }), "line-offset": hotOff, "line-opacity": 0.95 } }, "trf-line");
        map.addLayer({ id: "trf-hot", type: "line", source: "trf", filter: none, layout: { "line-cap": "butt", "line-join": "round", "line-sort-key": ["get", "g"] },
            paint: { "line-color": ["match", ["get", "g"], 2, LINE[2], LINE[3]], "line-width": ramp(function (x) { return x[2]; }), "line-offset": hotOff } });
        /* 노선 번호: 확대하면(SH_HIDE~) 도로를 따라 띄엄띄엄. IC 이름과 겹치는 자리는 저절로 빠짐 */
        [["trf-sh", 1, SH_HIDE], ["trf-sh2", 2, 10.5]].forEach(function (x) {
            map.addLayer({ id: x[0], type: "symbol", source: "trf", minzoom: x[2], filter: ["==", ["get", "sh"], x[1]],
                layout: { "symbol-placement": "line-center", "icon-image": ["concat", "sh-", ["get", "c"]], "icon-rotation-alignment": "viewport", "icon-padding": 6 } });
        });
        /* IC·JC: 덜 확대한 화면에선 숨기고(2026-12-16 사용자), 고른 노선은 8.5~, 모든 도로는 9.5~. 자리가 모자라면 JC 먼저 */
        map.addSource("ic", { type: "geojson", data: icCollection(D) });
        var font = ["Noto Sans Bold"];
        [["ic-dot", 9.5, null], ["ic-sel-dot", 8.5, ["in", "|none|", ["get", "c"]]]].forEach(function (x) {
            var L = { id: x[0], type: "symbol", source: "ic", minzoom: x[1],
                layout: { "icon-image": ["get", "p"], "icon-padding": 1, "text-field": ["get", "m"], "text-font": font, "text-size": ["interpolate", ["linear"], ["zoom"], 8.5, 11.5, 13, 13.5], "text-offset": [0, 0.75], "text-anchor": "top", "text-padding": 1, "symbol-sort-key": ["get", "r"] },
                paint: { "text-color": ["case", ["==", ["get", "j"], 1], "#1238c8", "#1a1a1a"], "text-halo-color": "#ffffff", "text-halo-width": 1.7 } };
            if (x[2]) L.filter = x[2];
            map.addLayer(L);
        });
        font = ["Noto Sans Regular"];
        map.addSource("jam", { type: "geojson", data: jamCollection() });
        map.addLayer({ id: "jam-dot", type: "circle", source: "jam",
            paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 5.5, 9, 7, 13, 8], "circle-color": COLOR[3], "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
        map.addLayer({ id: "jam-label", type: "symbol", source: "jam", minzoom: 7.2,
            layout: { "text-field": ["get", "v"], "text-font": font, "text-size": 11.5, "text-offset": [0, -1.15], "text-anchor": "bottom", "text-allow-overlap": false, "text-padding": 2 },
            paint: { "text-color": "#b4231d", "text-halo-color": "#ffffff", "text-halo-width": 2 } });
        map.on("mouseenter", "jam-dot", function () { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "jam-dot", function () { map.getCanvas().style.cursor = ""; });
        map.on("click", "jam-dot", function (e) { if (byTouch || onIcon(e)) return; var f = e.features && e.features[0]; if (f) { e.preventDefault(); showJam(+f.properties.k); } });
        map.on("mouseenter", "trf-line", function () { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "trf-line", function () { map.getCanvas().style.cursor = ""; });
        /* 2026-12-26 15:54 사용자: 도로를 누르자마자(마우스를 올려도) 뜨던 "● 원활" 같은 말풍선은 폰·PC 모두 없앰.
           15:56 → 지도를 확대했을 때 구간을 누르면 그때만 뜸 (roadPick). 정체·서행을 차례로 볼 때의 말풍선은 그대로 */
        map.on("click", "trf-line", function (e) {
            if (byTouch || e.defaultPrevented || onIcon(e)) return;   // 손가락은 아래 tapMap에서. 빨간 점·휴게소·돌발 아이콘을 누른 경우도 뺌
            var f = (e.features || []).filter(function (x) { return !isSolo || x.properties.c === sel; })[0]; if (f) roadPick(f, e.lngLat);   // 숨겨 둔 도로는 안 고름
        });
        map.on("click", tapMap);
    }
    /* 지도 위 도로를 눌렀을 때: 화면은 그대로 두고 그 도로만 진하게. 확대한 상태면 누른 구간의 원활·서행·정체도 말풍선으로.
       확대한 상태 = 배율 SEC_ZOOM(IC 이름이 보이는 배율) 이상이고, 도로 전체를 맞춰 보여 주는 화면(cv "route")이 아닐 때 — 짧은 도로는 전체 화면도 배율이 커서 */
    var SEC_ZOOM = 8.5, SEC_MS = 3000;   // 2026-12-26 17:33 사용자: 구간 말풍선은 3초 뒤 저절로 닫힘 (✕로 바로 닫아도 됨)
    function roadPick(f, at) {
        var s = D.s[f.properties.i], code = f.properties.c, r = R[code];
        if (popup) { popup.remove(); popup = null; }
        if (!s || !r) return;
        var zoomed = map.getZoom() >= SEC_ZOOM && (atSec && sel === code ? userZoomed : cv.t !== "route");   // 2026-12-31 17:54 사용자: 차례 보기가 확대해 둔 채 멈춘 화면(직접 더 확대하지 않음)에서 그 도로를 누르면 처음부터 다시 차례로
        if (!zoomed) {   // 2026-12-26 16:17 사용자: 지도에서 도로를 바로 눌러도 정체·서행이 하나라도 있으면 목록에서 고를 때와 같게 차례로 확대 → 도로 전체
            if (sel === code && tourOff && Date.now() - tourOff.at < 1000 && tourOff.ran > 600) { tourOff = null; return; }   // 차례 보기를 멈추려고 누른 것
            if (routePlan(code)) { if (sel === code && cv.t === "route") routeGo(code); else pickRoute(code, true); return; }
        }
        if (sel !== code) {
            try { if (hs() === 2) history.replaceState({ tm: 2, r: code }, ""); else if (hs() === 1) history.pushState({ tm: 2, r: code }, ""); } catch (er) {}
            if (cv.t !== "all") stepTo({ t: "free", sel: code });   // 확대한 채 다른 도로를 누름 → ↺는 이 도로 전체부터
            var uz = userZoomed; select(code, false);
            if (uz) { userZoomed = true; restVis(); }   // 2026-12-26 17:16 확대해 둔 채 도로를 누르면 사고·휴게소 표시는 그대로 (18:47 화면이 그대로인 모든 경우로 넓힘, 폰은 도로 근처만 눌러도 골라져서 늘 숨었음)
        }
        if (!zoomed) return;
        var to = s[6] === "E" ? r.to : r.from;
        popup = autoClose(new maplibregl.Popup({ closeButton: true, maxWidth: narrow() ? "220px" : "260px", focusAfterOpen: false }), SEC_MS).setLngLat(at)
            .setHTML('<div class="tm-pop"><b>' + esc(r.name) + "</b><br>" + (to ? esc(to) + " 방향 · " : "") + esc(nameA(s) || "?") + " → " + esc(nameB(s) || "?") +
                '<br><span style="color:' + COLOR[s[4]] + ';font-weight:800">● ' + GRADE[s[4]] + "</span></div>").addTo(map);
    }
    /* 2026-12-26 15:54 사용자: 폰에서 도로가 잘 안 눌리고 주변이 확대만 됨 →
       손가락은 도로에서 TAP_ROAD(24px, 약 4mm) 안이면 가장 가까운 도로를 고름. 두 번 톡 = 확대는 도로에서 그보다 먼 빈 곳에서만.
       손가락이 조금(TAP_SLOP px) 밀려도 끌기가 아니라 누르기로 봄 */
    var TAP_ROAD = 24, TAP_JAM = 12, TAP_SLOP = 10, byTouch = false, lastTap = null;
    function near(pt, layer, px) {   // 손가락 둘레 px 안에서 가장 가까운 것
        if (!map.getLayer(layer)) return null;
        var best = null, bd = px;
        map.queryRenderedFeatures([[pt.x - px, pt.y - px], [pt.x + px, pt.y + px]], { layers: [layer] }).forEach(function (f) {
            if (layer === "trf-line" && isSolo && f.properties.c !== sel) return;   // 숨겨 둔 도로는 안 고름
            var g = f.geometry, L = g.type === "Point" ? [[g.coordinates]] : g.type === "LineString" ? [g.coordinates] : g.coordinates;
            L.forEach(function (ln) {
                var a = null;
                ln.forEach(function (q) {
                    var b = map.project(q), d;
                    if (!a) d = Math.hypot(pt.x - b.x, pt.y - b.y);
                    else {
                        var vx = b.x - a.x, vy = b.y - a.y, n = vx * vx + vy * vy, t = n ? Math.max(0, Math.min(1, ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / n)) : 0;
                        d = Math.hypot(pt.x - a.x - vx * t, pt.y - a.y - vy * t);
                    }
                    if (d <= bd) { bd = d; best = f; }
                    a = b;
                });
            });
        });
        return best;
    }
    function tapMap(e) {
        if (!byTouch || onIcon(e)) return;
        var j = near(e.point, "jam-dot", TAP_JAM);
        if (j) { lastTap = null; foldNow(false); showJam(+j.properties.k); return; }
        var f = near(e.point, "trf-line", TAP_ROAD);
        if (f) { lastTap = null; foldNow(true); roadPick(f, e.lngLat); return; }
        foldNow(true);
        var now = Date.now(), p = e.point;   // 빈 곳: 두 번 톡 = 확대
        if (lastTap && now - lastTap.t < 400 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40) {
            lastTap = null;
            map.easeTo({ zoom: map.getZoom() + 1, around: e.lngLat, duration: 300 }, { originalEvent: e.originalEvent });
        } else lastTap = { t: now, x: p.x, y: p.y };
    }

    function flash(i) {   // 노선 막대 칸을 누르면 그 구간으로 이동
        var s = D.s[i]; if (!s || !map) return;
        var b = new maplibregl.LngLatBounds(); lineOf(s).forEach(function (p) { b.extend(p); });
        stepTo({ t: "free", sel: sel }); atSec = false;
        map.fitBounds(b, { padding: 80, maxZoom: 13, duration: 600 });
    }

    /* 2026-12-16 17:0x: PC에서 머리줄(제목 줄)을 잡고 끌면 창이 마우스를 따라 움직임. 창이 화면을 꽉 채우는 폰·좁은 화면에선 안 함 */
    function canDrag() { return !(window.matchMedia && window.matchMedia("(max-width: 760px), (hover: none) and (pointer: coarse) and (max-height: 520px)").matches); }
    function dragSetup() {
        var dlg = modal.querySelector(".tm-dlg"), h = modal.querySelector(".tm-h"), dx = 0, dy = 0, st = null;
        function mark() { dlg.classList.toggle("dragok", canDrag()); if (!canDrag()) { dx = dy = 0; dlg.style.transform = ""; } }
        mark();
        function clamp() {   // 머리줄이 화면 밖으로 다 나가지 않게
            dlg.style.transform = "";
            var r = dlg.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
            dx = Math.min(Math.max(dx, 140 - r.right), W - 140 - r.left);
            dy = Math.min(Math.max(dy, -r.top), H - 50 - r.top);
            dlg.style.transform = (dx || dy) ? "translate(" + dx + "px," + dy + "px)" : "";
        }
        h.addEventListener("pointerdown", function (e) {
            if (!canDrag() || e.button !== 0 || (e.target.closest && e.target.closest("button,a"))) return;
            st = { x: e.clientX - dx, y: e.clientY - dy };
            dlg.classList.add("dragging");
            try { h.setPointerCapture(e.pointerId); } catch (x) {}
            e.preventDefault();
        });
        h.addEventListener("pointermove", function (e) {
            if (!st) return;
            dx = e.clientX - st.x; dy = e.clientY - st.y;
            dlg.style.transform = "translate(" + dx + "px," + dy + "px)";
        });
        function end() { if (!st) return; st = null; dlg.classList.remove("dragging"); clamp(); }
        h.addEventListener("pointerup", end); h.addEventListener("pointercancel", end);
        h.addEventListener("dblclick", function (e) { if (!canDrag() || (e.target.closest && e.target.closest("button,a"))) return; dx = dy = 0; dlg.style.transform = ""; });   // 두 번 누르면 가운데로
        modal.__rs = function () { mark(); if (canDrag()) clamp(); };
        window.addEventListener("resize", modal.__rs);
    }
    function open(d, opts) {
        opts = opts || {};
        if (modal) close();
        stepsClear(); undoGo = null; waitGo = null;
        D = geoFix(d); joinDirs(d); R = buildRoutes(d); sel = ""; onClose = opts.onClose || null;
        tab = jams().length ? "jam" : "major";   // 19:3x: 정체가 있으면 정체 목록부터
        if (!document.getElementById("tm-css")) { var st = document.createElement("style"); st.id = "tm-css"; st.textContent = css; document.head.appendChild(st); }
        modal = document.createElement("div");
        modal.className = "tm-modal";
        modal.innerHTML =
            '<div class="tm-dlg" role="dialog" aria-modal="true" aria-label="전국 고속도로 교통상황 지도">' +
            '<div class="tm-h"><h3>🚗 전국 고속도로 교통상황</h3><span class="tm-time">' + esc(timeText(d)) + '</span><button type="button" class="tm-x" aria-label="닫기">✕</button></div>' +
            '<div class="tm-warn" hidden></div>' +
            '<div class="tm-b"><div class="tm-map"><div class="tm-load">지도를 불러오는 중...</div><button type="button" class="tm-hv" aria-label="이 노선 보기"></button></div>' +
            '<div class="tm-side"><button type="button" class="tm-mini" aria-label="노선 목록 펼치기"></button><div class="tm-tabs"><button type="button" data-t="major">주요 노선</button><button type="button" data-t="all">전체 노선 (가나다)</button><button type="button" data-t="jam">🔴 정체<span class="n">0</span></button><button type="button" class="tm-fold" aria-label="목록 접기">▼</button></div>' +
            '<div class="tm-sel"></div><div class="tm-list"></div>' +
            '<div class="tm-leg"><span><i style="background:' + LINE[1] + '"></i>원활 <em>80km/h 이상</em></span><span><i style="background:' + LINE[2] + '"></i>서행 <em>40~80km/h</em></span><span><i style="background:' + LINE[3] + '"></i>정체 <em>40km/h 미만</em></span><span><i style="background:' + COLOR[0] + '"></i>정보 없음</span></div></div></div>' +
            '<div class="tm-f"><span>10분마다 새 정보 · 진행 방향 오른쪽 줄이 그 방향</span><a class="tm-src" href="https://www.its.go.kr/" target="_blank" rel="noopener noreferrer">출처: 국가교통정보센터</a></div></div>';
        document.body.appendChild(modal);
        drawTime(d);
        modal.__ov = document.body.style.overflow; document.body.style.overflow = "hidden";
        drawList();
        ["pointerdown", "wheel", "keydown"].forEach(function (ev) { modal.addEventListener(ev, tourStop, { capture: true, passive: true }); });   // 화면을 만지면 정체 구간 차례로 보기 멈춤
        modal.addEventListener("click", function (e) {
            var t = e.target;
            if (t === modal || (t.closest && t.closest(".tm-x"))) { close(); return; }
            var mb = t.closest && t.closest(".tm-mini");
            if (mb) {   // 17:1x: 한 줄의 도로 이름을 누르면 그 도로만 (목록에서 고를 때와 같게), "목록 ▲"는 펼치기만
                var mc = (t.closest(".more") ? "" : mb.getAttribute("data-c")) || "";
                setMini(false);
                if (mc && R[mc] && mc !== sel) requestAnimationFrame(function () { requestAnimationFrame(function () { if (modal) pickRoute(mc, true); }); });
                return;
            }
            if (t.closest && t.closest(".tm-fold")) { setMini(true); return; }
            var hv = t.closest && t.closest(".tm-hv"); if (hv) { var hc = hv.getAttribute("data-c"); hoverBar(""); if (hc && R[hc] && hc !== sel) pickRoute(hc, true); return; }
            if (t.closest && t.closest(".tm-tipx")) { tipDone(); return; }
            var sj = t.closest && t.closest(".tm-sj"); if (sj) { tipDone(); showJam(+sj.getAttribute("data-j")); return; }   // 2026-12-19: 고른 노선의 정체 구간 → 바로 확대
            var jb = t.closest && t.closest(".tm-j"); if (jb) { showJam(+jb.getAttribute("data-j")); return; }
            var b = t.closest && t.closest(".tm-r"); if (b) { var c = b.getAttribute("data-c"); if (c === sel) unpick(); else pickRoute(c, true); return; }
            var tb = t.closest && t.closest(".tm-tabs button[data-t]"); if (tb) { tab = tb.getAttribute("data-t"); drawList(); return; }
            var cell = t.closest && t.closest(".tm-bar i"); if (cell) { tipDone(); flash(+cell.getAttribute("data-i")); }
        });
        dragSetup();
        document.addEventListener("keydown", onKey);
        try { if (hs() !== 1) history.pushState({ tm: 1 }, ""); } catch (e) {}
        window.addEventListener("popstate", onPop);
        return loadLib().then(function () {
            if (!modal) return;
            var box = modal.querySelector(".tm-map");
            map = new maplibregl.Map({ container: box, style: STYLE, bounds: [[125.9, 34.3], [129.65, 38.45]], fitBoundsOptions: { padding: 20 },
                minZoom: 5, maxZoom: 16, maxBounds: [[122, 32], [133, 40]], attributionControl: { compact: true }, clickTolerance: window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? TAP_SLOP : 3, dragRotate: false, pitchWithRotate: false });
            map.touchZoomRotate.disableRotation();
            map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
            map.addControl(new HomeControl(), "top-right");   // 2026-12-17: 확대·축소 버튼 바로 아래 "⌂ 처음 위치"
            map.addControl(new AllControl(), "top-right"); allBtn();   // 2026-12-31: ＋－ 왼쪽 옆 "전체 보기"
            box.addEventListener("mouseleave", function () { hvNow = ""; hoverBar(""); });
            box.addEventListener("mousemove", function () { hvNow = ""; }, true);   // 도로 이름 막대·버튼 위로 가면 비움 (도로 위면 바로 아래 map mousemove가 다시 적음)
            var pcDbl = !isPhone() && !!(window.matchMedia && window.matchMedia("(hover: hover)").matches);
            map.doubleClickZoom.disable();   // 더블클릭(PC)·두 번 톡(폰, tapMap)을 직접 처리 (MapLibre 기본 확대가 먼저 일어나서)
            byTouch = false; lastTap = null;
            ["pointerdown", "scroll"].forEach(function (ev) { modal.querySelector(".tm-side").addEventListener(ev, function () { foldSoon(FOLD_IDLE); }, { capture: true, passive: true }); });   // 목록을 만지거나 밀면 3초를 새로 셈
            /* 휠·두 손가락 확대도 "사용자가 움직임"으로 (이 지도판은 휠 신호에 originalEvent를 안 붙여 줌) */
            function byHand(e) { userAct = Date.now(); var ev = { originalEvent: e }; gestStart(ev); jamStop(ev); }
            box.addEventListener("wheel", byHand, { capture: true, passive: true });
            box.addEventListener("touchmove", function (e) { if (e.touches && e.touches.length > 1) byHand(e); }, { capture: true, passive: true });
            box.addEventListener("pointerdown", function (e) { byTouch = e.pointerType === "touch"; if (!(e.target.closest && e.target.closest(".maplibregl-ctrl-attrib"))) attrFold(); }, { capture: true, passive: true });
            /* 2026-12-17 18:5x: 도로 위(둘레 7px) 더블클릭 = 그 노선으로 (확대 안 함), 빈 곳 더블클릭 = 확대 (그대로) */
            map.on("dblclick", function (e) {
                if (!pcDbl || byTouch) return;   // 손가락 두 번 톡은 tapMap에서
                if (onIcon(e)) { e.preventDefault(); return; }   // 21:2x 아이콘 위 더블클릭은 무시
                var c = map.getLayer("trf-line") ? roadAt(e.point) : "";
                if (isSolo && c !== sel) c = "";
                if (c && c === sel && tour) return;   // 첫 번째 누르기로 차례 보기가 이미 시작됨
                if (!c || !R[c]) {   // 빈 곳: 기본 더블클릭 확대와 같게 (Shift면 축소)
                    var oe = e.originalEvent || {};
                    map.easeTo({ zoom: map.getZoom() + (oe.shiftKey ? -1 : 1), around: e.lngLat, duration: 300 }, { originalEvent: oe });
                    return;
                }
                if (popup) { popup.remove(); popup = null; }
                hoverBar("");
                if (c === sel) { stepTo({ t: "route", sel: c }); goHome(); } else pickRoute(c, true);
            });
            map.on("mousemove", function (e) { if (onIcon(e)) return; if (!isPhone() && map.getLayer("trf-line") && window.matchMedia && window.matchMedia("(hover: hover)").matches) hoverSeen(roadAt(e.point)); });
            ["zoomstart", "dragstart"].forEach(function (ev) { map.on(ev, function (e) { if (e && e.originalEvent && isPhone()) setMini(true); }); });
            map.on("movestart", gestStart);   // ↺ 되돌리기용
            map.on("moveend", function () { if (modal && modal.querySelector(".tm-dlg.mini")) drawMini(); });
            /* 2026-12-24 16:5x: "load"(바탕 그림을 모두 받은 때)는 바탕 서버가 느리거나 지도가 계속 움직이면 안 와서 도로가 안 그려졌음
               → 지도 설계도(style)만 오면 바로 도로를 그림. 그 전에 누른 도로는 기억했다가(waitGo) 그린 뒤 이어서 보여 줌 */
            map.once("style.load", function () {
                var ld = box.querySelector(".tm-load"); if (ld) ld.remove();
                try { baseColors(); } catch (e) {}
                try { koreanLabels(); } catch (e) {}
                addTraffic();
                drawShields();
                try { map.addControl(new LayerControl(), "top-left"); layerClass(); drawEvents(); loadRest(); var z0 = homeZ = map.getZoom(); map.on("zoomstart", function () { z0 = map.getZoom(); }); map.on("zoom", function (e) { if (((e && e.originalEvent) || Date.now() - userAct < 800) && map.getZoom() > z0) userZoomed = true; restVis(); }); restVis(); } catch (e) {}   // 2026-12-19 돌발상황·휴게소
                var lastZ = map.getZoom();
                map.on("zoom", function () { var z = map.getZoom(); shields.forEach(function (m) { m.getElement().style.display = z >= SH_HIDE ? "none" : ""; }); });
                map.on("zoomend", function () { var z = map.getZoom(); if ((z < 6.6) !== (lastZ < 6.6)) drawShields(); lastZ = z; });
                var go = waitGo; waitGo = null;
                if (go) go(); else if (opts.select) pickRoute(opts.select); else if (sel) select(sel, true); else foldSoon(FOLD_OPEN);
                var m0 = modal; setTimeout(function () { if (modal === m0) attrFold(); }, ATTR_MS);
            });
            window.__tm = { map: map, select: select, routes: R };   // 시험용
        });
    }
    /* 2026-12-24 16:35 사용자: 30분(WARN_MIN) 이상 묵었을 때부터만 안내 문구 (작은 칸 traffic.js와 같게). 오른쪽 위 기준 시각은 늘 보여 줌 */
    var WARN_MIN = 30;
    function ageMin(d) {
        if (!(d && d.t && d.t.length >= 12)) return 0;
        return Math.floor((Date.now() - Date.UTC(+d.t.slice(0, 4), +d.t.slice(4, 6) - 1, +d.t.slice(6, 8), +d.t.slice(8, 10) - 9, +d.t.slice(10, 12))) / 60000);
    }
    function warnText(d) { var h = warnText0(d); return d.src === "its" ? h.replace(/도로공사/g, "국가교통정보센터") : h; }   // 2026-12-28
    function waiting(d) { return !!(window.__trafficWait && window.__trafficWait(d)); }   // 2026-12-28: 옛 자료를 두고 새로 받는 중
    function warnText0(d) {
        if (waiting(d)) return ageMin(d) < WARN_MIN && !d.off ? "" : "📡 새 교통 정보를 받는 중이에요";
        if (!d.thin && !d.off && ageMin(d) < WARN_MIN) return "";
        var lm = lateMin(d);
        if (d.why === "net" && (d.off || d.stale)) return "📡 <b>새 교통 정보를 받아 오지 못하고 있어요.</b> <b>" + esc(timeText(d).replace(" 기준", "")) + "</b> " + (d.off ? "이후 정보가 없어 도로를 회색으로 보여 드려요." : "마지막 정보를 보여 드려요.") + " 다시 받는 중이에요.";   // 2026-12-24
        if (d.off) return "⏱ <b>" + esc(timeText(d).replace(" 기준", "")) + "</b> 이후 새 정보가 오지 않아 도로를 회색으로 보여 드려요. 정보가 다시 오면 저절로 바뀌어요.";   // 2026-12-21
        return d.stale ? "⚠️ 도로공사에서 데이터가 오고 있지 않아요. <b>" + esc(timeText(d).replace(" 기준", "")) + "</b> 마지막 정상 정보를 보여 드려요."
            : d.thin ? "⚠️ 도로공사에서 데이터가 오고 있지 않아요. 지금은 일부 구간만 보여요."
            : lm ? "⏱ 도로공사 정보가 늦어지고 있어요. <b>" + esc(timeText(d)) + "</b> (" + lateText(lm) + "전) 정보예요. 새 정보가 오면 바로 바뀌어요." : "";
    }
    function drawTime(d) {   // 2026-12-18: 시간 칸 + 안내 줄 (열 때·5분마다)
        var tt = modal.querySelector(".tm-time"), w = modal.querySelector(".tm-warn"), lm = !waiting(d) && ageMin(d) >= WARN_MIN ? ageMin(d) : 0, wt = warnText(d);   // 2026-12-24 16:39 사용자: "n분 늦음"·노란색도 30분부터
        tt.textContent = timeText(d) + (lm ? " · " + lateText(lm) + "늦음" : "");
        tt.classList.toggle("late", !!lm);
        tt.title = lm ? (d.src === "its" ? "국가교통정보센터" : "도로공사") + " 정보가 " + lateText(lm) + "늦어지고 있어요" : "";
        w.innerHTML = wt; w.hidden = !wt;
        var sa = modal.querySelector(".tm-src"), its = d.src === "its";   // 2026-12-28: 도로 색이 어느 자료인지 (사고·휴게소는 늘 도로공사)
        if (sa) { sa.textContent = "출처: " + (its ? "국가교통정보센터" : "한국도로공사"); sa.title = "지금 도로 색: " + (its ? "국가교통정보센터" : "한국도로공사") + " · 사고·공사·휴게소: 한국도로공사"; sa.href = its ? "https://www.its.go.kr/" : "https://data.ex.co.kr/"; }
    }
    function update(d) {   // 5분마다 새 데이터
        if (!modal) return;
        D = geoFix(d); joinDirs(d); R = buildRoutes(d);
        if (!map || !map.getSource("trf")) { drawTime(d); drawList(); return; }   // 2026-12-28: 지도가 아직 안 열렸으면 새 자료를 버리지 않고 두었다가 열릴 때 그걸로 그림
        map.getSource("trf").setData(featureCollection(d));
        if (map.getSource("ic")) map.getSource("ic").setData(icCollection(d));
        if (map.getSource("jam")) map.getSource("jam").setData(jamCollection());
        drawShields();
        drawTime(d);
        drawList(); drawSel();
        drawEvents();   // 2026-12-19
    }

    window.TrafficMap = { open: open, update: update, close: close, isOpen: function () { return !!modal; }, lineOf: lineRaw };
})();
