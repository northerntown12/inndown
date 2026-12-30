window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* 그림 조각 맞추기 (puzzle.html / puzzle-en.html, 2026-12-08)
   - 그림을 고르고 조각 수(12·24·48)를 정하면, 조각이 판 둘레에 흩어져요
   - 조각을 끌어서 제자리 가까이 놓으면 "착" 붙어요 (돌리기 없음, 시간 제한 없음)
   - 하던 퍼즐은 이 기기에 저장 (puzzleState.v1), 기록 (puzzleRecord.v1), 소리 (puzzleMuted.v1), 배경음악 (puzzleMusic.v1)
   - 배경음악 puzzle-music.mp3: "달빛 산책" (2026-12-30, 이 게임을 위해 직접 작곡·합성한 곡)
   - 그림: puzzle-img 폴더의 SVG 3장 (열기구 언덕·바닷가 마을·눈 오는 마을, 이 게임을 위해 그림)
   - "내 사진으로"는 이 브라우저 안에서만 쓰고 어디로도 보내지 않아요 (저장도 안 함) */
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const stage = $("pStage");
    if (!stage) return;
    const EN = !!window.SITE_EN;

    const PICS = [
        { id: "balloons", src: "puzzle-img/balloons.svg", ko: "열기구 언덕", en: "Balloon hills", a: 4 / 3 },
        { id: "village", src: "puzzle-img/village.svg", ko: "바닷가 마을", en: "Seaside village", a: 4 / 3 },
        { id: "winter", src: "puzzle-img/winter.svg", ko: "눈 오는 마을", en: "Snowy village", a: 4 / 3 },
        /* 2026-12-20 사용자: 중간 1장 + 아주 복잡한 2장 더함 */
        { id: "tulips", src: "puzzle-img/tulips.svg", ko: "튤립 풍차", en: "Tulip windmill", a: 4 / 3 },
        { id: "reef", src: "puzzle-img/reef.svg", ko: "바닷속 산호초", en: "Coral reef", a: 4 / 3 },
        { id: "candy", src: "puzzle-img/candy.svg", ko: "사탕 가게", en: "Candy shop", a: 4 / 3 }
    ];   /* 2026-12-08 사용자: 그림은 이 3장만 (사진 3장 뺌). 그림을 더하려면 여기에 한 줄 (a = 가로÷세로, 4/3 또는 3/4) */
    const SIZES = [
        { n: 12, ko: "쉬움", en: "Easy", land: [4, 3], port: [3, 4] },
        { n: 24, ko: "보통", en: "Medium", land: [6, 4], port: [4, 6] },
        { n: 48, ko: "어려움", en: "Hard", land: [8, 6], port: [6, 8] }
    ];
    const SNAP = 0.3;                 // 제자리에서 칸 크기의 30% 안이면 붙음
    const STATE_KEY = "puzzleState.v1", REC_KEY = "puzzleRecord.v1", MUTE_KEY = "puzzleMuted.v1", SET_KEY = "puzzleSettings.v1", BGM_KEY = "puzzleMusic.v1";

    /* ---------- 저장 ---------- */
    function load(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
    function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    let record = load(REC_KEY, { done: 0, best: {} });
    if (!record.best) record.best = {};
    let settings = load(SET_KEY, { pic: "balloons", n: 24, ghost: true });

    /* ---------- 소리 (Web Audio) ---------- */
    let muted = load(MUTE_KEY, false), ac = null;
    function audio() {
        if (muted) return null;
        try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { return null; }
        return ac;
    }
    function tone(f, t0, dur, vol, type) {
        const a = audio(); if (!a) return;
        const o = a.createOscillator(), g = a.createGain();
        o.type = type || "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, a.currentTime + t0);
        g.gain.exponentialRampToValueAtTime(vol, a.currentTime + t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
        o.connect(g); g.connect(a.destination);
        o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.02);
    }
    function sndPick() { tone(740, 0, 0.07, 0.05); }
    function sndDrop() { tone(330, 0, 0.06, 0.04, "triangle"); }
    function sndSnap() {   // 나무 조각이 "착" 끼워지는 소리
        const a = audio(); if (!a) return;
        const len = Math.floor(a.sampleRate * 0.05), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
        s.buffer = buf; f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 1.2; g.gain.value = 0.5;
        s.connect(f); f.connect(g); g.connect(a.destination); s.start();
        tone(520, 0, 0.12, 0.06, "triangle"); tone(780, 0.03, 0.12, 0.035);
    }
    function sndDone() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.5, 0.07, "triangle")); }
    function sndClick() { tone(600, 0, 0.05, 0.04); }

    /* ---------- 게임 상태 ---------- */
    let game = null;          // { pic, n, cols, rows, hE, vE, pieces: [{c,r,x,y,done,z}], t, finished }
    let srcImg = null;        // 그릴 그림 (Image 또는 canvas)
    let ownImg = null;        // 내 사진 (잘라 둔 canvas)
    let L = null;             // 배치 정보 { bx, by, bw, bh, cw, ch, pad, sw, sh }
    let zTop = 10, timerId = 0, lastTick = 0, started = false;
    const els = [];           // 조각 canvas
    const paths = [];         // 조각 모양 (Path2D, canvas 안 좌표)
    const board = $("pBoard"), ghost = $("pGhost"), grid = $("pGrid"), peek = $("pPeek");

    function picById(id) { return PICS.find(p => p.id === id) || (id === "own" && ownImg ? { id: "own", ko: "내 사진", en: "My photo", a: ownImg.width / ownImg.height } : null); }
    function sizeOf(n) { return SIZES.find(s => s.n === n) || SIZES[1]; }
    function fmtTime(s) { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); }

    /* 조각 테두리 모양: 가로 이음매 hE[r][c] (r=1..rows-1), 세로 이음매 vE[r][c] (c=1..cols-1), 값 ±1 */
    function makeEdges(cols, rows) {
        const hE = [], vE = [];
        for (let r = 0; r <= rows; r++) { hE.push([]); for (let c = 0; c < cols; c++) hE[r].push(r === 0 || r === rows ? 0 : (Math.random() < 0.5 ? 1 : -1)); }
        for (let r = 0; r < rows; r++) { vE.push([]); for (let c = 0; c <= cols; c++) vE[r].push(c === 0 || c === cols ? 0 : (Math.random() < 0.5 ? 1 : -1)); }
        return { hE, vE };
    }
    /* 조각 (c,r)의 네 변: 위·오른쪽·아래·왼쪽, 1 = 밖으로 튀어나옴, -1 = 안으로 들어감 */
    function sides(c, r) {
        return [-game.hE[r][c], game.vE[r][c + 1], game.hE[r + 1][c], -game.vE[r][c]];
    }
    /* 한 변 그리기: (x0,y0)→(x1,y1), 바깥쪽 = 진행 방향의 왼쪽(화면 좌표), m = 탭 크기 기준 */
    const TAB = [[0.36, 0], [0.42, 0, 0.43, 0.06, 0.39, 0.12], [0.33, 0.22, 0.42, 0.30, 0.50, 0.30], [0.58, 0.30, 0.67, 0.22, 0.61, 0.12], [0.57, 0.06, 0.58, 0, 0.64, 0]];
    function edge(p, x0, y0, x1, y1, sign, m) {
        if (!sign) { p.lineTo(x1, y1); return; }
        const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, nx = uy, ny = -ux;
        const P = (t, s) => [x0 + ux * t * len + nx * s * sign * m, y0 + uy * t * len + ny * s * sign * m];
        p.lineTo(...P(TAB[0][0], TAB[0][1]));
        for (let i = 1; i < TAB.length; i++) {
            const q = TAB[i];
            p.bezierCurveTo(...P(q[0], q[1]), ...P(q[2], q[3]), ...P(q[4], q[5]));
        }
        p.lineTo(x1, y1);
    }
    function piecePath(c, r) {
        const { cw, ch, pad } = L, m = Math.min(cw, ch), s = sides(c, r), p = new Path2D();
        const x = pad, y = pad;
        p.moveTo(x, y);
        edge(p, x, y, x + cw, y, s[0], m);
        edge(p, x + cw, y, x + cw, y + ch, s[1], m);
        edge(p, x + cw, y + ch, x, y + ch, s[2], m);
        edge(p, x, y + ch, x, y, s[3], m);
        p.closePath();
        return p;
    }

    /* ---------- 배치 계산 (창 크기에 맞춰) ---------- */
    function layout() {
        const pic = picById(game.pic), A = pic ? pic.a : game.cols / game.rows;   // 판 비율 = 그림 비율 (칸은 정사각형이 아닐 수 있음)
        const sw = stage.clientWidth, vh = window.innerHeight;
        const phone = sw < 700;
        let bw, bh;
        if (phone) {
            bw = sw - 20;
            bh = bw / A;
            if (bh > vh * 0.55) { bh = vh * 0.55; bw = bh * A; }
        } else {
            const maxH = Math.max(280, Math.min(520, vh - 300));
            bw = Math.min(sw * 0.52, maxH * A);
            bh = bw / A;
        }
        const cw = bw / game.cols, ch = bh / game.rows, pad = Math.ceil(Math.min(cw, ch) * 0.32);
        let sh, bx, by;
        if (phone) {
            bx = (sw - bw) / 2; by = 10;
            sh = by + bh + 16 + ch * 1.3;   // 조각 자리가 모자라면 slots()가 늘려요
        } else {
            bx = (sw - bw) / 2; by = Math.max(14, ch * 0.25);
            sh = Math.max(by + bh + Math.max(ch * 1.3, 60), Math.min(vh - 170, by + bh + ch * 3));
            /* 조각이 너무 겹치지 않게, 둘레 빈 곳이 모자라면 아래를 조금 늘림 (창 높이 안에서) */
            const need = game.pieces.filter(p => !p.done).length * cw * ch * 1.25;
            const have = 2 * Math.max(0, bx - 12) * sh + sw * (sh - by - bh);
            if (need > have) sh = Math.min(Math.max(sh, vh - 170), sh + (need - have) / (sw + 2 * Math.max(0, bx - 12)));
        }
        L = { bx, by, bw, bh, cw, ch, pad, sw, sh, phone };
        stage.style.height = Math.round(sh) + "px";
        board.style.left = bx + "px"; board.style.top = by + "px";
        board.style.width = bw + "px"; board.style.height = bh + "px";
        drawGrid();
    }
    /* 2026-12-13: 판의 안내선을 곧은 점선 → 실제 조각 모양(볼록·오목) 선으로, 그림을 가리지 않게 아주 흐리게 */
    function svgEdge(x0, y0, x1, y1, sign, m) {
        const f = v => v.toFixed(1);
        if (!sign) return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`;
        const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, nx = uy, ny = -ux;
        const P = (t, k) => f(x0 + ux * t * len + nx * k * sign * m) + " " + f(y0 + uy * t * len + ny * k * sign * m);
        let d = `M${f(x0)} ${f(y0)}L${P(TAB[0][0], TAB[0][1])}`;
        for (let i = 1; i < TAB.length; i++) { const q = TAB[i]; d += `C${P(q[0], q[1])} ${P(q[2], q[3])} ${P(q[4], q[5])}`; }
        return d + `L${f(x1)} ${f(y1)}`;
    }
    function drawGrid() {
        const g = grid, { bw, bh, cw, ch } = L, m = Math.min(cw, ch);
        let d = "";
        if (game.hE && game.vE) {
            for (let r = 1; r < game.rows; r++) for (let c = 0; c < game.cols; c++)      // 가로 이음매 = 아래 조각의 윗변과 같은 모양
                d += svgEdge(c * cw, r * ch, (c + 1) * cw, r * ch, -game.hE[r][c], m);
            for (let r = 0; r < game.rows; r++) for (let c = 1; c < game.cols; c++)      // 세로 이음매 = 오른쪽 조각의 왼변과 같은 모양
                d += svgEdge(c * cw, (r + 1) * ch, c * cw, r * ch, -game.vE[r][c], m);
        }
        g.setAttribute("viewBox", `0 0 ${bw.toFixed(1)} ${bh.toFixed(1)}`);
        g.innerHTML = `<path d="${d}" stroke="#fff" stroke-opacity="0.5" stroke-width="2.2" fill="none" stroke-linejoin="round"/>` +
                      `<path d="${d}" stroke="#5a4630" stroke-opacity="0.55" stroke-width="0.9" fill="none" stroke-linejoin="round"/>`;
    }

    /* 흩을 자리 (칸 단위, 판 왼쪽 위가 0,0) — 판 밖 빈 곳에서 고름 */
    function freeSpots(k) {
        const { bx, by, bw, bh, cw, ch, sw, sh } = L;
        const regs = [];
        const left = { x0: 6, x1: bx - cw - 6, y0: 6, y1: sh - ch - 6 }, right = { x0: bx + bw + 6, x1: sw - cw - 6, y0: 6, y1: sh - ch - 6 };
        const below = { x0: 6, x1: sw - cw - 6, y0: by + bh + 8, y1: sh - ch - 6 };
        [left, right, below].forEach(r => { if (r.x1 > r.x0 - cw * 0.3 && r.y1 > r.y0 - ch * 0.3) { r.x1 = Math.max(r.x1, r.x0); r.y1 = Math.max(r.y1, r.y0); r.area = (r.x1 - r.x0 + cw) * (r.y1 - r.y0 + ch); regs.push(r); } });
        if (!regs.length) regs.push({ x0: 6, x1: sw - cw - 6, y0: by + bh + 8, y1: by + bh + 8, area: 1 });
        const total = regs.reduce((s, r) => s + r.area, 0), out = [];
        for (let i = 0; i < k; i++) {
            let u = Math.random() * total, r = regs[0];
            for (const g of regs) { if (u < g.area) { r = g; break; } u -= g.area; }
            const px = r.x0 + Math.random() * (r.x1 - r.x0), py = r.y0 + Math.random() * (r.y1 - r.y0);
            out.push({ x: (px - bx) / cw, y: (py - by) / ch });
        }
        return out;
    }
    /* 판 밖 빈 곳의 칸 자리들 (px, 줄 맞춤). 폰은 자리가 모자라면 판 아래를 늘려요 */
    function slots(k) {
        const { bx, by, bw, bh, cw, ch, sw } = L, stepX = cw * 1.14, stepY = ch * 1.14, out = [];
        const fill = (x0, x1, y0, y1) => {
            const nx = Math.floor((x1 - x0) / stepX) + 1, ny = Math.floor((y1 - y0) / stepY) + 1;
            if (x1 < x0 || y1 < y0) return;
            const ox = x0 + ((x1 - x0) - (nx - 1) * stepX) / 2;
            for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) out.push({ x: ox + x * stepX, y: y0 + y * stepY });
        };
        const below = by + bh + Math.max(10, L.pad * 0.8);
        if (!L.phone) { fill(8, bx - cw - 8, 8, below - stepY); fill(bx + bw + 8, sw - cw - 8, 8, below - stepY); }
        fill(8, sw - cw - 8, below, L.sh - ch - 8);
        if (out.length < k && L.phone) {
            const perRow = Math.max(1, Math.floor((sw - cw - 16) / stepX) + 1);
            const need = by + bh + Math.max(10, L.pad * 0.8) + Math.ceil(k / perRow) * stepY + 8;
            if (need > L.sh + 1) { L.sh = need; stage.style.height = Math.round(need) + "px"; return slots(k); }
        }
        return out;
    }
    /* 처음 흩기: 자리를 섞고 살짝 흔들어 놓기 (자리가 모자라면 남는 조각은 아무 데나) */
    function scatter(list) {
        const sp = slots(list.length).sort(() => Math.random() - 0.5), j = 0.18;
        list.forEach((p, i) => {
            if (sp[i]) { p.x = (sp[i].x - L.bx) / L.cw + (Math.random() - 0.5) * j; p.y = (sp[i].y - L.by) / L.ch + (Math.random() - 0.5) * j; }
            else { const f = freeSpots(1)[0]; p.x = f.x; p.y = f.y; }
            clampPiece(p);
            p.z = ++zTop;
        });
    }
    /* 가지런히 정리: 남은 조각을 판 밖 빈 곳에 줄 맞춰 (가장자리 조각 먼저) */
    function tidy() {
        const left = game.pieces.filter(p => !p.done);
        if (!left.length) return;
        left.sort((a, b) => (isEdge(b) - isEdge(a)) || (Math.random() - 0.5));
        const sp = slots(left.length).sort((a, b) => (a.y - b.y) || (a.x - b.x));
        left.forEach((p, i) => {
            if (sp[i]) { p.x = (sp[i].x - L.bx) / L.cw; p.y = (sp[i].y - L.by) / L.ch; }
            else { const f = freeSpots(1)[0]; p.x = f.x; p.y = f.y; }
            p.z = ++zTop;
        });
        placeAll(true); save();
    }
    function isEdge(p) { return p.c === 0 || p.r === 0 || p.c === game.cols - 1 || p.r === game.rows - 1 ? 1 : 0; }

    /* ---------- 조각 그리기 ---------- */
    function renderPieces() {
        els.forEach(e => e.remove()); els.length = 0; paths.length = 0;
        const { cw, ch, pad, bw, bh } = L, dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = cw + pad * 2, H = ch + pad * 2;
        game.pieces.forEach((p, i) => {
            const cv = document.createElement("canvas");
            cv.className = "p-piece" + (p.done ? " done" : "");
            cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
            cv.style.width = W + "px"; cv.style.height = H + "px";
            const g = cv.getContext("2d"), path = piecePath(p.c, p.r);
            g.scale(dpr, dpr);
            g.save(); g.clip(path);
            g.drawImage(srcImg, pad - p.c * cw, pad - p.r * ch, bw, bh);
            /* 살짝 도드라진 테두리 (위·왼쪽 밝게, 아래·오른쪽 어둡게) */
            g.translate(1, 1); g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 2; g.stroke(path);
            g.translate(-2, -2); g.strokeStyle = "rgba(40,25,10,0.38)"; g.stroke(path);
            g.restore();
            g.strokeStyle = "rgba(40,25,10,0.28)"; g.lineWidth = 0.8; g.stroke(path);
            stage.appendChild(cv);
            els[i] = cv; paths[i] = path;
        });
        placeAll(false);
    }
    function place(i) {
        const p = game.pieces[i], cv = els[i];
        cv.style.transform = `translate(${L.bx + p.x * L.cw - L.pad}px, ${L.by + p.y * L.ch - L.pad}px)`;
        cv.style.zIndex = p.done ? 2 : 10 + (p.z || 0);
    }
    function placeAll(anim) {
        game.pieces.forEach((p, i) => {
            if (anim) { els[i].style.transition = "transform 0.35s ease"; setTimeout(() => { if (els[i]) els[i].style.transition = ""; }, 380); }
            place(i);
        });
    }
    function clampPiece(p) {
        const minX = (-L.bx + 2 - L.cw * 0.4) / L.cw, maxX = (L.sw - L.bx - L.cw * 0.6) / L.cw;
        const minY = (-L.by + 2 - L.ch * 0.4) / L.ch, maxY = (L.sh - L.by - L.ch * 0.6) / L.ch;
        p.x = Math.min(maxX, Math.max(minX, p.x)); p.y = Math.min(maxY, Math.max(minY, p.y));
    }

    /* ---------- 끌기 ---------- */
    let drag = null;
    function hit(px, py) {   // 맨 위 조각부터 모양 안에 있는지 확인
        let best = -1, bz = -1;
        game.pieces.forEach((p, i) => {
            if (p.done) return;
            const lx = px - (L.bx + p.x * L.cw - L.pad), ly = py - (L.by + p.y * L.ch - L.pad);
            if (lx < 0 || ly < 0 || lx > L.cw + 2 * L.pad || ly > L.ch + 2 * L.pad) return;
            const ctx = els[i].getContext("2d");
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
            const inside = ctx.isPointInPath(paths[i], lx, ly);
            ctx.restore();
            if (inside && (p.z || 0) > bz) { bz = p.z || 0; best = i; }
        });
        return best;
    }
    function local(e) { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    stage.addEventListener("pointerdown", function (e) {
        if (!game || game.finished || e.button > 0) return;
        const [px, py] = local(e), i = hit(px, py);
        if (i < 0) return;
        e.preventDefault();
        const p = game.pieces[i];
        p.z = ++zTop;
        drag = { i, id: e.pointerId, dx: px - (L.bx + p.x * L.cw), dy: py - (L.by + p.y * L.ch) };
        els[i].classList.add("lift"); place(i);
        stage.classList.add("grabbing");
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
        startTimer(); sndPick();
    });
    /* 폰: 조각을 잡을 때만 화면 스크롤을 막아요 (빈 곳을 밀면 화면이 움직임) */
    stage.addEventListener("touchstart", function (e) {
        if (!game || game.finished) return;
        const t = e.touches[0], r = stage.getBoundingClientRect();
        if (hit(t.clientX - r.left, t.clientY - r.top) >= 0) e.preventDefault();
    }, { passive: false });
    stage.addEventListener("pointermove", function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        const [px, py] = local(e), p = game.pieces[drag.i];
        p.x = (px - drag.dx - L.bx) / L.cw; p.y = (py - drag.dy - L.by) / L.ch;
        clampPiece(p); place(drag.i);
    });
    function endDrag(e) {
        if (!drag || (e && e.pointerId !== drag.id)) return;
        const i = drag.i, p = game.pieces[i];
        drag = null;
        els[i].classList.remove("lift");
        stage.classList.remove("grabbing");
        if (Math.abs(p.x - p.c) < SNAP && Math.abs(p.y - p.r) < SNAP) {
            p.x = p.c; p.y = p.r; p.done = true;
            els[i].classList.add("done", "snap");
            els[i].style.transition = "transform 0.12s ease-out";
            setTimeout(() => { if (els[i]) els[i].style.transition = ""; }, 150);
            place(i); sndSnap(); updateCount();
            if (game.pieces.every(q => q.done)) finish();
        } else { sndDrop(); place(i); }
        save();
    }
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    /* ---------- 시간 ---------- */
    function startTimer() {
        if (started || !game || game.finished) return;
        started = true; lastTick = Date.now();
        timerId = setInterval(tick, 500);
    }
    function tick() {
        if (!game || game.finished) return;
        const now = Date.now();
        if (!document.hidden) game.t += (now - lastTick) / 1000;
        lastTick = now;
        $("pTime").textContent = fmtTime(game.t);
    }
    function stopTimer() { clearInterval(timerId); started = false; }
    function updateCount() {
        const d = game.pieces.filter(p => p.done).length;
        $("pCount").textContent = d + " / " + game.pieces.length;
    }

    /* ---------- 완성 ---------- */
    function finish() {
        tick(); stopTimer(); game.finished = true;
        const key = game.pic + "-" + game.n, prev = record.best[key];
        const isBest = game.pic !== "own" && (!prev || game.t < prev);
        if (game.pic !== "own") { record.done = (record.done || 0) + 1; if (isBest) record.best[key] = Math.round(game.t); store(REC_KEY, record); }
        board.classList.add("no-ghost");
        setTimeout(function () { showPeek(true); peek.classList.add("keep"); }, 300);   // 이음매 없는 완성 그림으로
        setTimeout(sndDone, 250);
        confetti();
        const pic = picById(game.pic);
        $("pDoneTitle").textContent = T("완성! 🎉", "Complete! 🎉");
        $("pDoneSub").innerHTML = (EN ? pic.en : pic.ko) + " · " + game.n + T("조각", " pieces") + " · " + T("걸린 시간 ", "Time ") + "<b>" + fmtTime(game.t) + "</b>" +
            (isBest && prev ? T(" · 최고 기록!", " · New best!") : (prev && game.pic !== "own" ? T(" · 최고 ", " · Best ") + fmtTime(prev) : ""));
        $("pDone").hidden = false; $("pAfter").hidden = true;
        playBtns(false);
        store(STATE_KEY, null);
        paintRecord();
    }
    function confetti() {
        const box = $("pConfetti"); box.innerHTML = "";
        const cols = ["#ff6b6b", "#ffd84a", "#5fd0b4", "#8a5ad9", "#4a7bd9", "#ff9ec4"];
        for (let i = 0; i < 70; i++) {
            const c = document.createElement("i");
            c.style.left = Math.random() * 100 + "%";
            c.style.background = cols[i % cols.length];
            c.style.setProperty("--fall", (L.sh + 60) + "px");
            c.style.setProperty("--spin", (Math.random() * 720 - 360) + "deg");
            c.style.animationDuration = (1.6 + Math.random() * 1.6) + "s";
            c.style.animationDelay = (Math.random() * 0.6) + "s";
            box.appendChild(c);
        }
        setTimeout(() => { box.innerHTML = ""; }, 4200);
    }

    /* 2026-12-20: 다 맞춘 뒤엔 정리하기·밑그림·그림 보기가 할 일이 없어서 흐리게(못 누름), 새로 시작하면 다시 켬 */
    function playBtns(on) { ["pTidy", "pGhostBtn", "pPeekBtn"].forEach(id => { const b = $(id); if (b) b.disabled = !on; }); }

    /* ---------- 새 퍼즐 / 이어서 ---------- */
    function loadImage(pic) {
        return new Promise((res, rej) => {
            if (pic.id === "own") return res(ownImg);
            const im = new Image();
            im.onload = () => res(im); im.onerror = rej;
            im.src = pic.src;
        });
    }
    function setPictureEls(pic) {
        const src = pic.id === "own" ? ownImg.toDataURL("image/jpeg", 0.9) : pic.src;
        ghost.src = src; peek.src = src;
    }
    async function begin(picId, n, saved) {
        const pic = picById(picId);
        if (!pic) return;
        stopTimer();
        $("pDone").hidden = true; $("pAfter").hidden = true; $("pConfetti").innerHTML = "";
        playBtns(true); peek.classList.remove("keep", "show");
        try { srcImg = await loadImage(pic); } catch (e) { $("pHint").textContent = T("그림을 불러오지 못했어요. 잠시 뒤 다시 해 보세요.", "Couldn't load the picture. Please try again."); return; }
        const sz = sizeOf(n), [cols, rows] = pic.a >= 1 ? sz.land : sz.port;
        if (saved) game = saved;
        else {
            const e = makeEdges(cols, rows), pieces = [];
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) pieces.push({ c, r, x: 0, y: 0, done: false, z: 0 });
            game = { pic: picId, n, cols, rows, hE: e.hE, vE: e.vE, pieces, t: 0, finished: false };
        }
        zTop = 10 + game.pieces.reduce((m, p) => Math.max(m, p.z || 0), 0);
        board.classList.toggle("no-ghost", !settings.ghost);
        setPictureEls(pic);
        layout();
        if (!saved) scatter(game.pieces.slice());
        else { if (L.phone) slots(game.pieces.filter(p => !p.done).length); game.pieces.forEach(clampPiece); }
        renderPieces();
        updateCount();
        $("pTime").textContent = fmtTime(game.t);
        $("pHint").textContent = L.phone ? T("조각을 손가락으로 끌어 제자리에 놓으면 착 붙어요. 빈 곳을 밀면 화면이 움직여요.", "Drag a piece onto its spot and it snaps in. Swipe empty space to scroll.")
                                         : T("조각을 끌어 제자리 가까이 놓으면 착 붙어요. 시간 제한 없이 천천히 즐기세요.", "Drag a piece near its spot and it snaps in. No time limit — take it easy.");
        settings.pic = picId; settings.n = n; store(SET_KEY, settings);
        paintSeg();
        save();
        if (saved && game.t > 0) startTimer();
    }
    function save() {
        if (!game || game.finished || game.pic === "own") return;
        store(STATE_KEY, { v: 1, pic: game.pic, n: game.n, cols: game.cols, rows: game.rows, hE: game.hE, vE: game.vE, t: Math.round(game.t),
            pieces: game.pieces.map(p => ({ c: p.c, r: p.r, x: +p.x.toFixed(3), y: +p.y.toFixed(3), done: p.done, z: p.z })) });
    }
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", function () { if (document.hidden) save(); else lastTick = Date.now(); });

    /* ---------- 창 크기 바뀌면 다시 배치 ---------- */
    let rsT = 0, lastW = 0;
    window.addEventListener("resize", function () {
        clearTimeout(rsT);
        rsT = setTimeout(function () {
            if (!game || stage.clientWidth === lastW) return;
            lastW = stage.clientWidth;
            layout(); if (L.phone) slots(game.pieces.filter(p => !p.done).length);
            game.pieces.forEach(p => { if (!p.done) clampPiece(p); }); renderPieces();
            if (peek.classList.contains("keep")) showPeek(true);
            if (!$("pAfter").hidden) placeAfter();
        }, 180);
    });

    /* ---------- 그림 고르기 창 ---------- */
    let pickPic = settings.pic, pickN = settings.n;
    function paintPick() {
        const box = $("pPics"); box.innerHTML = "";
        PICS.concat([{ id: "own" }]).forEach(p => {
            const b = document.createElement("button");
            b.type = "button"; b.className = "p-pic" + (pickPic === p.id ? " on" : "");
            if (p.id === "own") {
                b.innerHTML = ownImg ? `<img alt="" src="${ownImg.toDataURL("image/jpeg", 0.7)}"><span>${T("내 사진", "My photo")}</span>`
                                     : `<div class="p-own-ic" aria-hidden="true">＋</div><span>${T("내 사진으로", "Use my photo")}</span>`;
                b.addEventListener("click", function () { sndClick(); if (!ownImg || pickPic === "own") $("pFile").click(); else { pickPic = "own"; paintPick(); } });
            } else {
                const best = record.best[p.id + "-" + pickN];
                b.innerHTML = `<img alt="" src="${p.src}" loading="lazy"><span>${EN ? p.en : p.ko}</span>` + (best ? `<em class="p-best">⏱ ${fmtTime(best)}</em>` : "");
                b.addEventListener("click", function () { sndClick(); pickPic = p.id; paintPick(); });
            }
            b.setAttribute("aria-pressed", pickPic === p.id ? "true" : "false");
            box.appendChild(b);
        });
        const sbox = $("pSizes"); sbox.querySelectorAll(".p-size").forEach(e => e.remove());
        SIZES.forEach(s => {
            const b = document.createElement("button");
            b.type = "button"; b.className = "p-size" + (pickN === s.n ? " on" : "");
            b.innerHTML = s.n + T("조각", " pieces") + `<small>${EN ? s.en : s.ko}</small>`;
            b.setAttribute("aria-pressed", pickN === s.n ? "true" : "false");
            b.addEventListener("click", function () { sndClick(); pickN = s.n; paintPick(); });
            sbox.appendChild(b);
        });
        $("pPickClose").hidden = !game;
    }
    function openPick() { pickPic = (game && game.pic) || settings.pic; pickN = (game && game.n) || settings.n; if (pickPic === "own" && !ownImg) pickPic = "balloons"; paintPick(); $("pPick").hidden = false; }
    function closePick() { $("pPick").hidden = true; }
    $("pStart").addEventListener("click", function () { sndClick(); closePick(); begin(pickPic, pickN, null); });
    $("pPickClose").addEventListener("click", function () { sndClick(); closePick(); });
    $("pFile").addEventListener("change", function () {
        const f = this.files && this.files[0]; this.value = "";
        if (!f) return;
        const url = URL.createObjectURL(f), im = new Image();
        im.onload = function () {
            /* 가로 사진은 4:3, 세로 사진은 3:4로 가운데를 잘라 써요 (긴 쪽 1200px) */
            const land = im.width >= im.height, A = land ? 4 / 3 : 3 / 4;
            let sw = im.width, sh = im.height, sx = 0, sy = 0;
            if (sw / sh > A) { sw = sh * A; sx = (im.width - sw) / 2; } else { sh = sw / A; sy = (im.height - sh) / 2; }
            const k = Math.min(1, 1200 / Math.max(sw, sh)), cv = document.createElement("canvas");
            cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
            cv.getContext("2d").drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
            URL.revokeObjectURL(url);
            ownImg = cv; pickPic = "own"; paintPick();
        };
        im.onerror = function () { URL.revokeObjectURL(url); };
        im.src = url;
    });

    /* ---------- 버튼 ---------- */
    $("pNew").addEventListener("click", function () { sndClick(); openPick(); });
    $("pTidy").addEventListener("click", function () { if (!game || game.finished) return; sndClick(); tidy(); });
    const gBtn = $("pGhostBtn");
    function paintGhostBtn() { gBtn.classList.toggle("on", !!settings.ghost); gBtn.setAttribute("aria-pressed", settings.ghost ? "true" : "false"); }
    gBtn.addEventListener("click", function () {
        sndClick(); settings.ghost = !settings.ghost; store(SET_KEY, settings);
        if (game && !game.finished) board.classList.toggle("no-ghost", !settings.ghost);
        paintGhostBtn();
    });
    /* 그림 보기: 누르고 있는 동안(또는 한 번 누르면 2.5초) 완성 그림을 판 위에 */
    let peekT = 0;
    function showPeek(on) {
        clearTimeout(peekT);
        if (!L || (!on && peek.classList.contains("keep"))) return;
        peek.style.left = L.bx + "px"; peek.style.top = L.by + "px"; peek.style.width = L.bw + "px"; peek.style.height = L.bh + "px";
        peek.classList.toggle("show", on);
    }
    const pv = $("pPeekBtn");
    pv.addEventListener("pointerdown", function () { if (game) showPeek(true); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => pv.addEventListener(ev, function () { peekT = setTimeout(() => showPeek(false), 1800); }));
    pv.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showPeek(true); peekT = setTimeout(() => showPeek(false), 2500); } });
    $("pExit").addEventListener("click", function () {
        sndClick(); save();
        setTimeout(function () {
            window.close();
            setTimeout(function () { if (!window.closed) location.href = T("index.html", "index-en.html"); }, 250);
        }, 120);
    });
    $("pAgain").addEventListener("click", function () { sndClick(); begin(game.pic, game.n, null); });
    $("pOther").addEventListener("click", function () { sndClick(); openPick(); });
    /* 2026-12-20: 판 보기 — 완성 창을 내리고 맞춘 그림 전체를 봄. 그림 바로 아래(자리가 없으면 그림 아래쪽 안)에 작은 단추 줄:
       결과 보기(완성 창 다시) · 다시 하기(같은 그림·같은 조각 수) · 다른 그림(그림 고르기) */
    function placeAfter() {
        const bar = $("pAfter");
        if (!L) return;
        const h = bar.offsetHeight || 52, below = L.by + L.bh + 10;
        bar.style.top = (below + h <= stage.clientHeight - 4 ? below : Math.max(4, L.by + L.bh - h - 10)) + "px";
    }
    function viewBoard(on) {
        if (!game || !game.finished) return;
        $("pDone").hidden = on; $("pAfter").hidden = !on;
        $("pConfetti").innerHTML = "";
        if (on) { placeAfter(); $("pAfterRes").focus({ preventScroll: true }); }
        else $("pView").focus({ preventScroll: true });
    }
    $("pView").addEventListener("click", function () { sndClick(); viewBoard(true); });
    $("pAfterRes").addEventListener("click", function () { sndClick(); viewBoard(false); });
    $("pAfterAgain").addEventListener("click", function () { sndClick(); begin(game.pic, game.n, null); });
    $("pAfterOther").addEventListener("click", function () { sndClick(); openPick(); });
    /* 2026-12-20: 위 막대 조각 수 단추 — 지금 그림 그대로 조각 수만 바꿔 새로 시작.
       맞춘 조각이 있으면(완성 전) 한 번 물어봄 */
    const seg = $("pSeg");
    function paintSeg() {
        if (!seg) return;
        const n = game ? game.n : settings.n;
        seg.querySelectorAll("button").forEach(b => { const on = +b.dataset.n === n; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    }
    if (seg) seg.addEventListener("click", function (e) {
        const b = e.target.closest("button[data-n]"); if (!b) return;
        const n = +b.dataset.n;
        sndClick();
        if (!game) { settings.n = n; store(SET_KEY, settings); pickN = n; paintSeg(); if (!$("pPick").hidden) paintPick(); return; }
        if (n === game.n && !game.finished) return;
        const placed = game.pieces.filter(p => p.done).length;
        if (!game.finished && placed > 0 &&
            !window.confirm(T("지금 퍼즐은 처음부터 다시 시작돼요. " + n + "조각으로 바꿀까요?", "Your current puzzle will start over. Switch to " + n + " pieces?"))) return;
        closePick();
        begin(game.pic, n, null);
    });
    const mBtn = $("pSound");
    function paintMute() {
        mBtn.classList.toggle("muted", muted);
        mBtn.setAttribute("aria-label", muted ? T("소리 켜기", "Sound on") : T("소리 끄기", "Sound off"));
        mBtn.title = mBtn.getAttribute("aria-label");
    }
    mBtn.addEventListener("click", function () { muted = !muted; store(MUTE_KEY, muted); paintMute(); sndClick(); });

    /* ---------- 배경음악 (2026-12-30) ----------
       화면을 처음 누를 때 받아서 틀고(그 전에는 받지도 않음), 다른 창·탭으로 가면 멈췄다가 돌아오면 이어서.
       끄기: ♪ 버튼 (기기에 기억). 크기: BGM_VOL (파일 자체도 조각 소리보다 작게 만들어 둠, 아이폰은 이 값이 안 먹음) */
    const BGM_SRC = "puzzle-music.mp3?v=1", BGM_VOL = 0.9;
    const nBtn = $("pMusic");
    let musicOn = load(BGM_KEY, true) !== false, bgm = null, bgmBad = 0;
    function bgmPlay() {
        if (!musicOn || document.hidden || bgmBad > 2) return;
        if (!bgm) {
            bgm = new Audio(); bgm.loop = true; bgm.preload = "auto"; bgm.volume = BGM_VOL; bgm.src = BGM_SRC;
            const me = bgm;
            bgm.addEventListener("error", function () { if (bgm === me) { bgm = null; bgmBad++; } });   // 못 받으면 다음에 누를 때 다시 (세 번까지)
        }
        if (!bgm.paused) return;
        const p = bgm.play(); if (p && p.catch) p.catch(function () { });      // 아직 허락 전이면 다음에 누를 때 다시
    }
    function bgmStop() { if (bgm) bgm.pause(); }
    function paintMusic() {
        if (!nBtn) return;
        nBtn.classList.toggle("muted", !musicOn);
        nBtn.setAttribute("aria-label", musicOn ? T("배경음악 끄기", "Music off") : T("배경음악 켜기", "Music on"));
        nBtn.title = nBtn.getAttribute("aria-label");
    }
    let bgmTouched = false;
    if (nBtn) {
        nBtn.addEventListener("click", function () {
            musicOn = !musicOn; store(BGM_KEY, musicOn); paintMusic(); sndClick();
            if (musicOn) { bgmTouched = true; bgmBad = 0; bgmPlay(); } else bgmStop();
        });
        ["pointerup", "click", "keydown"].forEach(function (ev) {
            document.addEventListener(ev, function (e) {
                if (e.target && e.target.closest && e.target.closest("#pMusic, #pExit, a")) return;   // ♪는 위에서, 나가는 버튼·링크에서는 틀지 않음
                bgmTouched = true; bgmPlay();
            }, true);
        });
        document.addEventListener("visibilitychange", function () { if (document.hidden) bgmStop(); else if (bgmTouched) bgmPlay(); });
        window.addEventListener("pagehide", bgmStop);
        paintMusic();
    }

    function paintRecord() {
        const el = $("pRecord"); if (!el) return;
        el.innerHTML = T("완성한 퍼즐 <b>", "Puzzles finished <b>") + (record.done || 0) + T("</b>개", "</b>");
    }

    /* 처음: 하던 퍼즐이 있으면 이어서, 없으면 그림 고르기 */
    paintMute(); paintGhostBtn(); paintRecord(); paintSeg();
    const saved = load(STATE_KEY, null);
    lastW = stage.clientWidth;
    if (saved && saved.v === 1 && picById(saved.pic) && saved.pieces && saved.pieces.length === saved.cols * saved.rows) {
        saved.finished = false;
        begin(saved.pic, saved.n, saved);
    } else {
        game = null; openPick();
    }
    window.__puzzle = { get game() { return game; }, get L() { return L; }, begin, hit, get bgm() { return bgm; }, finishNow: function () { game.pieces.forEach(p => { p.x = p.c; p.y = p.r; p.done = true; }); renderPieces(); updateCount(); finish(); } };
})();
