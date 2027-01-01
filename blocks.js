/* =========================================================
   블록 쌓기 3D (blocks.html / blocks-en.html, 2027-01-01)
   - 좌우로 움직이는 블록을 때맞춰 놓아 탑을 쌓아요. 삐져나온 만큼 잘려 나가요.
   - 3D는 외부 도구 없이 WebGL로 직접 그려요. WebGL이 안 되는 기기는 2D 입체 그림으로 그려요(Flat).
   - 기억(이 기기에만): blocksRecord.v1(빠르기별 최고 층·판 수), blocksSettings.v1(빠르기), blocksMuted.v1(소리)
   ========================================================= */
(function () {
    "use strict";
    var EN = document.documentElement.lang === "en";
    function T(ko, en) { return EN ? en : ko; }
    function $(id) { return document.getElementById(id); }

    /* ---------- 바꾸기 쉬운 숫자 ---------- */
    var FULL = 3;            // 첫 블록 한 변
    var BH = 0.62;           // 블록 높이
    var GROW_FROM = 3;       // 몇 번 연속 정확하면 블록이 다시 커지기 시작하는지
    var GROW = 0.2;          // 한 번에 커지는 크기
    var SPEEDS = {           // v: 처음 빠르기(1초에), up: 한 층마다, max: 가장 빠를 때, ok: "정확"으로 쳐 주는 차이
        easy:   { v: 2.5, up: 0.018, max: 4.4, ok: 0.19 },
        normal: { v: 3.5, up: 0.032, max: 6.8, ok: 0.13 },
        fast:   { v: 4.8, up: 0.045, max: 9.0, ok: 0.11 }
    };
    var DROP_WAIT = 0.18;    // 새 블록이 나온 직후 두 번 눌림 막기(초)

    /* ---------- 저장 ---------- */
    function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v && typeof v === "object" ? v : d; } catch (e) { return d; } }
    function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장이 막힌 브라우저 */ } }
    function num(v) { v = Math.floor(Number(v)); return v > 0 && isFinite(v) ? v : 0; }
    var rec = load("blocksRecord.v1", {});
    function recOf(k) { var r = rec[k] && typeof rec[k] === "object" ? rec[k] : {}; return { best: num(r.best), plays: num(r.plays), streak: num(r.streak) }; }
    var lv = load("blocksSettings.v1", {}).speed;
    if (!Object.prototype.hasOwnProperty.call(SPEEDS, lv)) lv = "normal";
    var muted = false;
    try { muted = localStorage.getItem("blocksMuted.v1") === "1"; } catch (e) {}
    var CALM = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    /* ---------- 화면 조각 ---------- */
    var stage = $("sStage"), canvas = $("sCanvas"), elFloor = $("sFloor"), elBest = $("sBest"), elBig = $("sBig"), elPop = $("sPop"),
        elMsg = $("sMsg"), elMsgT = $("sMsgTitle"), elMsgS = $("sMsgSub"), elDone = $("sDone"), elDoneT = $("sDoneTitle"), elDoneS = $("sDoneSub"),
        btnPause = $("sPause"), btnNew = $("sNew"), btnSound = $("sSound"), seg = $("sSeg"), elRec = $("sRecord");

    /* ---------- 소리 (Web Audio, 파일 없음) ---------- */
    var AC = null, master = null;
    function audio() {
        if (muted) return null;
        try {
            if (!AC) {
                var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
                AC = new C(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
            }
            if (AC.state !== "running" && AC.resume) { var p = AC.resume(); if (p && p.catch) p.catch(function () {}); }
        } catch (e) { return null; }
        return AC;
    }
    function tone(f, at, len, vol, type, to) {
        var a = audio(); if (!a) return;
        try {
            var t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
            o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
            o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.03);
        } catch (e) {}
    }
    var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
    function sndPlace() { tone(190, 0, 0.13, 0.5, "triangle", 95); tone(420, 0, 0.05, 0.12, "square", 210); }
    function sndPerfect(n) { var f = SCALE[Math.min(n - 1, SCALE.length - 1)]; tone(f, 0, 0.5, 0.32, "sine"); tone(f * 2, 0, 0.3, 0.1, "sine"); tone(190, 0, 0.1, 0.3, "triangle", 110); }
    function sndMiss() { tone(330, 0, 0.5, 0.3, "triangle", 80); tone(165, 0.06, 0.55, 0.25, "sine", 50); }
    function sndRecord() { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.12 * i, 0.4, 0.28, "triangle"); }); }

    /* ---------- 놀이 상태 ---------- */
    var state = "ready";             // ready | play | pause | over
    var tower, mover, debris, rings, floors, combo, bestCombo, perfects, hue0, moveT, sinceSpawn, cardAt, newRecord, resumeGuard = 0;
    var cam = { x: 0, y: 0, z: 0, d: 20, yaw: Math.PI / 4, far: 0 };
    var skyLv = 0, clock = 0;

    function hsl(h, s, l) {
        h = ((h % 360) + 360) % 360 / 60; var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
        if (h < 1) { r = c; g = x; } else if (h < 2) { r = x; g = c; } else if (h < 3) { g = c; b = x; } else if (h < 4) { g = x; b = c; } else if (h < 5) { r = x; b = c; } else { r = c; b = x; }
        return [r + m, g + m, b + m];
    }
    function colorOf(i) { return hsl(hue0 + i * 6, 0.66, 0.6 + 0.05 * Math.sin(i * 0.5)); }
    function topBlock() { return tower[tower.length - 1]; }
    function speedNow() { var s = SPEEDS[lv]; return Math.min(s.max, s.v + s.up * floors); }

    function setup() {
        hue0 = Math.floor(Math.random() * 360);
        tower = [{ x: 0, y: 0, z: 0, w: FULL, d: FULL, c: colorOf(0) }];
        debris = []; rings = []; floors = 0; combo = 0; bestCombo = 0; perfects = 0; newRecord = false; cardAt = 0;
        spawn();
        cam.x = cam.z = 0; cam.y = 0; cam.yaw = Math.PI / 4; cam.far = 0; skyLv = 0;
    }
    function spawn() {
        var t = topBlock(), ax = tower.length % 2 ? "x" : "z";
        mover = { ax: ax, x: t.x, z: t.z, y: t.y + BH, w: t.w, d: t.d, c: colorOf(tower.length) };
        mover.range = Math.max(2.6, (ax === "x" ? t.w : t.d) + 0.8);
        mover.side = Math.floor(tower.length / 2) % 2 ? 1 : -1;    // 번갈아 반대쪽에서 나옴
        moveT = 0; sinceSpawn = 0; placeMover();
    }
    /* 일정한 빠르기로 왔다 갔다(세모 물결): 끝에서 시작 */
    function placeMover() {
        var r = mover.range, p = moveT % (4 * r), off = p < 2 * r ? -r + p : 3 * r - p, t = topBlock();
        mover[mover.ax] = t[mover.ax] + off * mover.side;
    }

    function addDebris(x, y, z, w, d, c, vx, vz) {
        if (debris.length > 60) debris.shift();
        debris.push({ x: x, y: y, z: z, w: w, h: BH, d: d, c: c, vx: vx, vy: 0, vz: vz, rx: 0, rz: 0, sx: vz * 1.1, sz: -vx * 1.1, life: 0 });
    }
    function burst(n) {
        if (CALM) return; var t = topBlock();
        for (var i = 0; i < n; i++) {
            var a = Math.random() * 6.283, s = 1.5 + Math.random() * 3, k = 0.1 + Math.random() * 0.1;
            debris.push({ x: t.x, y: t.y + BH, z: t.z, w: k, h: k, d: k, c: hsl(Math.random() * 360, 0.85, 0.65), vx: Math.cos(a) * s, vy: 5 + Math.random() * 4, vz: Math.sin(a) * s, rx: 0, rz: 0, sx: Math.random() * 9, sz: Math.random() * 9, life: 0 });
        }
    }

    function drop() {
        if (state !== "play" || sinceSpawn < DROP_WAIT) return;
        var t = topBlock(), ax = mover.ax, sk = ax === "x" ? "w" : "d", size = t[sk], diff = mover[ax] - t[ax], over = size - Math.abs(diff), dir = diff < 0 ? -1 : 1;
        if (over <= 0.03) {     // 완전히 빗나감
            addDebris(mover.x, mover.y, mover.z, mover.w, mover.d, mover.c, ax === "x" ? dir * 1.2 : 0, ax === "z" ? dir * 1.2 : 0);
            mover = null; gameOver(); return;
        }
        var b = { x: t.x, y: mover.y, z: t.z, w: t.w, d: t.d, c: mover.c };
        floors++;
        if (Math.abs(diff) <= SPEEDS[lv].ok) {      // 정확: 안 잘림
            combo++; perfects++; if (combo > bestCombo) bestCombo = combo;
            if (combo >= GROW_FROM) b[sk] = Math.min(FULL, b[sk] + GROW);
            rings.push({ x: b.x, y: b.y - BH / 2 + 0.02, z: b.z, w: b.w, d: b.d, life: 0 });
            pop(combo >= 2 ? T("정확! ×", "Perfect! ×") + combo : T("정확!", "Perfect!"));
            sndPerfect(combo);
        } else {
            combo = 0; b[sk] = over; b[ax] = t[ax] + diff / 2;
            var cut = Math.abs(diff), cx = t[ax] + dir * (size / 2 + cut / 2);
            addDebris(ax === "x" ? cx : b.x, b.y, ax === "z" ? cx : b.z, ax === "x" ? cut : b.w, ax === "z" ? cut : b.d, mover.c, ax === "x" ? dir * 1.1 : 0, ax === "z" ? dir * 1.1 : 0);
            sndPlace();
        }
        tower.push(b); spawn(); paintScore();
        if (floors === 10 || floors === 25 || floors % 50 === 0) { pop(floors + T("층! 🎉", " floors! 🎉")); burst(26); }
    }

    function gameOver() {
        state = "over"; sndMiss();
        var r = recOf(lv); r.plays++; if (bestCombo > r.streak) r.streak = bestCombo;
        newRecord = floors > r.best; if (newRecord) r.best = floors;
        rec[lv] = r; save("blocksRecord.v1", rec);
        cardAt = clock + 1.1; paintAll();
    }
    function showCard() {
        cardAt = 0;
        elDoneT.textContent = floors + T("층", floors === 1 ? " floor" : " floors") + (newRecord ? T(" · 새 기록! 🎉", " · New best! 🎉") : "");
        elDoneS.textContent = T("정확하게 놓은 블록 " + perfects + "개 · 최고 " + recOf(lv).best + "층", "Perfect drops: " + perfects + " · Best: " + recOf(lv).best);
        elDone.hidden = false; if (newRecord) { sndRecord(); burst(34); }
        try { $("sAgain").focus({ preventScroll: true }); } catch (e) {}
    }
    function toReady() { state = "ready"; setup(); paintAll(); wake(); }
    function start() { setup(); state = "play"; audio(); paintAll(); focusStage(); showStage(); wake(); }
    function showStage() {   // 폰을 눕혔을 때처럼 놀이 화면이 잘려 있으면 다 보이게 올려 줌
        var r = stage.getBoundingClientRect(); if (r.top < 0 || r.bottom > window.innerHeight + 1) { try { stage.scrollIntoView({ block: r.height < window.innerHeight ? "center" : "start" }); } catch (e) {} }
    }
    function pause() { if (state !== "play") return; state = "pause"; paintAll(); wake(); }
    function resume() { if (state !== "pause") return; state = "play"; sinceSpawn = 0; audio(); paintAll(); focusStage(); wake(); }
    function focusStage() { try { stage.focus({ preventScroll: true }); } catch (e) {} }

    /* ---------- 글자·단추 ---------- */
    var popTimer = 0;
    function pop(txt) {
        elPop.textContent = txt; elPop.classList.remove("show"); void elPop.offsetWidth; elPop.classList.add("show");
        clearTimeout(popTimer); popTimer = setTimeout(function () { elPop.classList.remove("show"); }, 900);
    }
    function paintScore() { elFloor.textContent = floors; elBig.textContent = floors; elBest.textContent = Math.max(recOf(lv).best, floors); }
    function paintAll() {
        paintScore();
        stage.classList.toggle("playing", state === "play");
        elBig.hidden = state === "ready";
        elMsg.hidden = !(state === "ready" || state === "pause");
        elMsgT.textContent = state === "pause" ? T("잠깐 멈췄어요", "Paused") : T("블록 쌓기 3D", "Block Stack 3D");
        elMsgS.textContent = state === "pause" ? T("화면을 누르면 이어서 해요", "Tap to continue") : T("화면을 누르면 시작해요", "Tap to start");
        if (state !== "over") elDone.hidden = true;
        btnPause.disabled = !(state === "play" || state === "pause");
        btnPause.textContent = state === "pause" ? T("계속하기", "Resume") : T("일시정지", "Pause");
        var lock = state === "play" || state === "pause";
        Array.prototype.forEach.call(seg.querySelectorAll("button"), function (b) {
            var on = b.getAttribute("data-s") === lv; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.disabled = lock && !on;
        });
        var r = recOf(lv);
        elRec.textContent = r.plays ? T("이 빠르기 기록: 최고 " + r.best + "층 · 연속 정확 " + r.streak + "번 · " + r.plays + "판", "This speed: best " + r.best + " · longest perfect streak " + r.streak + " · games " + r.plays) : "";
        btnSound.classList.toggle("muted", muted);
        var s = muted ? T("소리 켜기", "Turn sound on") : T("소리 끄기", "Turn sound off"); btnSound.title = s; btnSound.setAttribute("aria-label", s);
    }

    /* ---------- 누르기 ----------
       놓기 = 누르는 순간(pointerdown), 시작·계속 = 눌렀다 뗄 때(click) → 폰에서 화면을 밀어 내리다 시작되는 일이 없게 */
    var eatClick = false;
    function inCard(e) { return !!(e.target.closest && e.target.closest("button, a, .s-done-card")); }
    stage.addEventListener("pointerdown", function (e) {
        eatClick = false;
        if (inCard(e) || e.isPrimary === false || (e.pointerType === "mouse" && e.button !== 0)) return;
        if (state === "play") { eatClick = true; if (e.cancelable) e.preventDefault(); drop(); }
    });
    stage.addEventListener("click", function (e) {
        if (eatClick) { eatClick = false; return; }
        if (inCard(e)) return;
        if (state === "ready") start(); else if (state === "pause") resume();
    });
    stage.addEventListener("contextmenu", function (e) { if (state === "play") e.preventDefault(); });
    document.addEventListener("keydown", function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var onCtl = e.target.closest && e.target.closest("button, a, input, select, textarea, summary");
        var go = e.key === " " || e.key === "Spacebar" || e.key === "Enter";
        if (go) {
            if (onCtl) return;                       // 단추에 초점이 있으면 그 단추가 눌리게
            if (state === "over") { if (!elDone.hidden) { e.preventDefault(); if (!e.repeat) start(); } else e.preventDefault(); return; }
            e.preventDefault(); if (e.repeat) return;
            if (state === "play") drop(); else if (state === "ready") start(); else resume();
        } else if ((e.key === "p" || e.key === "P" || e.key === "Escape") && !e.repeat) { if (state === "play") pause(); else if (state === "pause" && e.key !== "Escape") resume(); }
    });
    $("sAgain").addEventListener("click", start);
    btnNew.addEventListener("click", function () { toReady(); focusStage(); });
    btnPause.addEventListener("click", function () { if (state === "play") { pause(); } else resume(); });
    $("sExit").addEventListener("click", function () {      // 다른 게임과 같이: 창 닫기, 안 닫히면 홈으로
        try { window.close(); } catch (e) {}
        setTimeout(function () { if (!window.closed) location.href = T("index.html", "index-en.html"); }, 250);
    });
    btnSound.addEventListener("click", function () {
        muted = !muted; try { localStorage.setItem("blocksMuted.v1", muted ? "1" : "0"); } catch (e) {}
        paintAll(); if (!muted) tone(659.25, 0, 0.2, 0.25, "sine"); if (state === "play") focusStage();
    });
    seg.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("button[data-s]"); if (!b || b.disabled) return;
        var s = b.getAttribute("data-s"); if (s === lv || state === "play" || state === "pause") return;
        lv = s; save("blocksSettings.v1", { speed: lv }); toReady();
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); else wake(); });
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);

    /* ---------- 하늘: 층이 오르면 낮 → 노을 → 밤 → 새벽 → 낮 ---------- */
    var SKY = [ // 층, 위 색, 아래 색, 별, 해·달(빛 색, 세기)
        [0,   [0.36, 0.66, 0.93], [0.86, 0.95, 1.00], 0,   [1.00, 0.97, 0.80], 0.75],
        [18,  [0.38, 0.62, 0.90], [1.00, 0.90, 0.74], 0,   [1.00, 0.90, 0.62], 0.85],
        [32,  [0.45, 0.36, 0.66], [1.00, 0.62, 0.45], 0.1, [1.00, 0.72, 0.42], 0.95],
        [48,  [0.13, 0.13, 0.36], [0.52, 0.34, 0.60], 0.7, [0.96, 0.90, 0.80], 0.6],
        [68,  [0.03, 0.04, 0.16], [0.13, 0.19, 0.44], 1,   [0.92, 0.95, 1.00], 0.8],
        [100, [0.05, 0.05, 0.20], [0.10, 0.36, 0.46], 1,   [0.92, 0.95, 1.00], 0.8],
        [125, [0.24, 0.30, 0.60], [1.00, 0.74, 0.70], 0.3, [1.00, 0.85, 0.70], 0.8],
        [145, [0.36, 0.66, 0.93], [0.86, 0.95, 1.00], 0,   [1.00, 0.97, 0.80], 0.75]
    ];
    function mix(a, b, t) { return a + (b - a) * t; }
    function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
    function skyAt(l) {
        l = l % 145; var i = 0; while (i < SKY.length - 2 && l >= SKY[i + 1][0]) i++;
        var a = SKY[i], b = SKY[i + 1], t = (l - a[0]) / (b[0] - a[0]);
        return { top: mix3(a[1], b[1], t), bot: mix3(a[2], b[2], t), star: mix(a[3], b[3], t), sun: mix3(a[4], b[4], t), glow: mix(a[5], b[5], t) };
    }

    /* ---------- 카메라 계산 ---------- */
    var W = 1, H = 1, DPR = 1, FOV = 30 * Math.PI / 180, PITCH = 0.56;
    function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
    /* 좌표는 카메라가 보는 점을 0으로 옮겨서 넘김 → 탑이 아주 높아도 폰에서 떨리지 않음 */
    function viewProj() {
        var cp = Math.cos(PITCH), sp = Math.sin(PITCH), d = cam.d, ex = Math.sin(cam.yaw) * cp * d, ey = sp * d, ez = Math.cos(cam.yaw) * cp * d;
        var fx = ex / d, fy = ey / d, fz = ez / d;                         // 카메라 쪽 방향
        var rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);               // 오른쪽
        var ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;           // 위
        var view = new Float32Array([rx, ux, fx, 0, 0, uy, fy, 0, rz, uz, fz, 0, -(rx * ex + rz * ez), -(ux * ex + uy * ey + uz * ez), -d, 1]);
        var f = 1 / Math.tan(FOV / 2), n = Math.max(0.5, d * 0.1), far = d * 3 + 60;
        var proj = new Float32Array([f / (W / H), 0, 0, 0, 0, f, 0, 0, 0, 0, (far + n) / (n - far), -1, 0, 0, 2 * far * n / (n - far), 0]);
        return { m: mul(proj, view), e: [ex, ey, ez] };
    }
    function distFor(halfH, halfW) { var t = Math.tan(FOV / 2); return Math.max(halfH / t, halfW / (t * (W / H))); }

    /* 구름: 상자 몇 개씩 뭉친 덩어리. 탑 뒤쪽에만, 올라가면 아래로 지나가고 위에서 다시 나옴 */
    var clouds = []; (function () {
        for (var i = 0; i < 7; i++) clouds.push({ side: (i % 2 ? 1 : -1) * (4.5 + (i * 2.7) % 6), back: 9 + (i * 3.1) % 7, y: i * 3.4 - 9, s: 0.8 + (i * 0.37) % 0.6, v: 0.12 + (i * 0.05) % 0.12 });
    })();

    /* 그릴 것 모으기: 상자 {x,y,z(가운데), a,b,c(반쪽 크기), col, al, rx, rz, sh} */
    function boxes() {
        var out = [], i, b, t = topBlock(), far = cam.far;
        var from = far > 0.02 ? 0 : Math.max(0, tower.length - 26);
        if (from === 0) out.push({ x: 0, y: -BH / 2 - 7, z: 0, a: FULL / 2, b: 7, c: FULL / 2, col: hsl(hue0 - 8, 0.4, 0.5), al: 1 });   // 받침 기둥
        for (i = from; i < tower.length; i++) { b = tower[i]; out.push({ x: b.x, y: b.y, z: b.z, a: b.w / 2, b: BH / 2, c: b.d / 2, col: b.c, al: 1, sh: i === tower.length - 1 && mover ? [mover.x, mover.z, mover.w / 2, mover.d / 2] : null }); }
        if (mover) out.push({ x: mover.x, y: mover.y, z: mover.z, a: mover.w / 2, b: BH / 2, c: mover.d / 2, col: mover.c, al: 1 });
        for (i = 0; i < debris.length; i++) { b = debris[i]; out.push({ x: b.x, y: b.y, z: b.z, a: b.w / 2, b: b.h / 2, c: b.d / 2, col: b.c, al: 1, rx: b.rx, rz: b.rz }); }
        return out;
    }

    /* ---------- WebGL로 그리기 ---------- */
    function GL3(gl) {
        var VS = "attribute vec3 aP; attribute vec3 aN; uniform mat4 uVP; uniform vec3 uC; uniform vec3 uS; uniform mat3 uR; varying vec3 vL; varying vec3 vN; varying vec3 vF; varying vec3 vW; varying vec3 vS;" +
            "void main(){ vL = aP * uS; vF = abs(aN); vN = uR * aN; vS = uS; vec3 w = uR * vL + uC; vW = w; gl_Position = uVP * vec4(w, 1.0); }";
        var PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
        var FS = PREC + "varying vec3 vL; varying vec3 vN; varying vec3 vF; varying vec3 vW; varying vec3 vS; uniform vec4 uCol; uniform vec3 uTop; uniform vec3 uBot; uniform float uH; uniform vec2 uFog; uniform vec4 uSh; uniform float uShOn; uniform float uFlat;" +
            "void main(){ vec3 n = normalize(vN); vec3 sky = mix(uBot, uTop, clamp(gl_FragCoord.y / uH, 0.0, 1.0));" +
            " if (uFlat > 0.5) { gl_FragColor = vec4(mix(uCol.rgb, sky, 1.0 - uCol.a), 1.0); return; }" +
            " float li = 0.60 + 0.46 * max(n.y, 0.0) + 0.26 * max(n.x, 0.0) + 0.06 * max(n.z, 0.0) - 0.12 * max(-n.y, 0.0);" +
            " vec3 e = (vS - abs(vL)) + vF * 9.0; float m = min(e.x, min(e.y, e.z)); float edge = 1.0 - smoothstep(0.0, 0.055, m);" +
            " float side = 1.0 - step(0.5, vF.y); li -= side * 0.10 * clamp(0.5 - vL.y / (2.0 * vS.y), 0.0, 1.0);" +
            " if (uShOn > 0.5 && vF.y > 0.5 && vL.y > 0.0) { vec2 q = abs(vW.xz - uSh.xy + vec2(0.10, 0.05)) - uSh.zw; float s = 1.0 - smoothstep(-0.10, 0.16, max(q.x, q.y)); li *= 1.0 - 0.38 * s; }" +
            " vec3 c = uCol.rgb * li; c = mix(c, vec3(1.0), edge * 0.22); c = mix(c, uTop, 0.06);" +
            " float f = clamp((uFog.x - vW.y) / uFog.y, 0.0, 1.0); c = mix(c, sky, f * f * (3.0 - 2.0 * f)); gl_FragColor = vec4(mix(sky, c, uCol.a), 1.0); }";
        var BV = "attribute vec2 aQ; void main(){ gl_Position = vec4(aQ, 0.0, 1.0); }";
        var BF = PREC + "uniform vec2 uR2; uniform vec3 uTop; uniform vec3 uBot; uniform vec3 uSun; uniform float uGlow; uniform float uStar; uniform float uUp; uniform float uT;" +
            "float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }" +
            "void main(){ vec2 u = gl_FragCoord.xy / uR2; vec3 c = mix(uBot, uTop, clamp(u.y, 0.0, 1.0)); vec2 p = (gl_FragCoord.xy - vec2(uR2.x * 0.84, uR2.y * 0.80)) / uR2.y; float r = length(p);" +
            " c += uSun * uGlow * (0.30 * exp(-r * 7.0)); c = mix(c, uSun, smoothstep(0.050, 0.044, r) * uGlow);" +
            " if (uStar > 0.01) { vec2 g = gl_FragCoord.xy / uR2.y * 26.0 + vec2(0.0, uUp); vec2 id = mod(floor(g), 512.0); vec2 f = fract(g) - 0.5; float k = h(id); if (k > 0.80) { vec2 o = vec2(h(id + 7.0), h(id + 13.0)) * 0.6 - 0.3; float s = smoothstep(0.075, 0.0, length(f - o)); c += s * uStar * (0.55 + 0.45 * sin(uT * 1.7 + k * 90.0)) * (0.35 + 0.65 * u.y); } }" +
            " gl_FragColor = vec4(c, 1.0); }";
        function prog(v, f) {
            var p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (x) {
                var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
                if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || "shader"); gl.attachShader(p, s);
            });
            gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || "link"); return p;
        }
        function locs(p, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(p, n); }); return o; }
        var pb = prog(VS, FS), ps = prog(BV, BF);
        var ub = locs(pb, ["uVP", "uC", "uS", "uR", "uCol", "uTop", "uBot", "uH", "uFog", "uSh", "uShOn", "uFlat"]), us = locs(ps, ["uR2", "uTop", "uBot", "uSun", "uGlow", "uStar", "uUp", "uT"]);
        var v = [], ix = [], F = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
        F.forEach(function (f, k) {
            var a = f[0], s = f[1], p = (a + 1) % 3, q = (a + 2) % 3;
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { var P = [0, 0, 0], N = [0, 0, 0]; P[a] = s; P[p] = c[0] * s; P[q] = c[1]; N[a] = s; v.push(P[0], P[1], P[2], N[0], N[1], N[2]); });
            var o = k * 4; ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
        });
        var vb = gl.createBuffer(), ib = gl.createBuffer(), qb = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var aP = gl.getAttribLocation(pb, "aP"), aN = gl.getAttribLocation(pb, "aN"), aQ = gl.getAttribLocation(ps, "aQ"), R = new Float32Array(9);
        gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);

        this.draw = function (sky, vp, list) {
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.disable(gl.DEPTH_TEST); gl.useProgram(ps);
            [aP, aN].forEach(function (a) { gl.disableVertexAttribArray(a); });
            gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(aQ); gl.vertexAttribPointer(aQ, 2, gl.FLOAT, false, 0, 0);
            gl.uniform2f(us.uR2, canvas.width, canvas.height); gl.uniform3fv(us.uTop, sky.top); gl.uniform3fv(us.uBot, sky.bot); gl.uniform3fv(us.uSun, sky.sun);
            gl.uniform1f(us.uGlow, sky.glow); gl.uniform1f(us.uStar, sky.star); gl.uniform1f(us.uUp, (cam.y * 0.35) % 512); gl.uniform1f(us.uT, CALM ? 0 : clock % 1000);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.disableVertexAttribArray(aQ);
            gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(pb);
            gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
            gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 24, 12);
            gl.uniformMatrix4fv(ub.uVP, false, vp.m); gl.uniform3fv(ub.uTop, sky.top); gl.uniform3fv(ub.uBot, sky.bot); gl.uniform1f(ub.uH, canvas.height);
            var deep = mix(3.2, 400, cam.far); gl.uniform2f(ub.uFog, mix(-2.2, -2.2 - cam.y * 2, cam.far), deep);
            for (var i = 0; i < list.length; i++) {
                var b = list[i], ca = Math.cos(b.rx || 0), sa = Math.sin(b.rx || 0), cb = Math.cos(b.rz || 0), sb = Math.sin(b.rz || 0);
                R[0] = cb; R[1] = sb * ca; R[2] = sb * sa; R[3] = -sb; R[4] = cb * ca; R[5] = cb * sa; R[6] = 0; R[7] = -sa; R[8] = ca;
                gl.uniformMatrix3fv(ub.uR, false, R); gl.uniform3f(ub.uC, b.x - cam.x, b.y - cam.y, b.z - cam.z); gl.uniform3f(ub.uS, b.a, b.b, b.c);
                gl.uniform4f(ub.uCol, b.col[0], b.col[1], b.col[2], b.al); gl.uniform1f(ub.uFlat, b.flat ? 1 : 0); gl.uniform1f(ub.uShOn, b.sh ? 1 : 0);
                if (b.sh) gl.uniform4f(ub.uSh, b.sh[0] - cam.x, b.sh[1] - cam.z, b.sh[2], b.sh[3]);
                gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
            }
        };
    }

    /* ---------- WebGL이 안 될 때: 2D로 입체 그리기 ---------- */
    function Flat(g) {
        function css(c) { return "rgb(" + Math.round(Math.min(1, c[0]) * 255) + "," + Math.round(Math.min(1, c[1]) * 255) + "," + Math.round(Math.min(1, c[2]) * 255) + ")"; }
        var FC = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]], LI = [[0.86, 0.60], [1.06, 0.48], [0.66, 0.60]];
        this.draw = function (sky, vp, list) {
            var w = canvas.width, h = canvas.height, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, css(sky.top)); gr.addColorStop(1, css(sky.bot)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
            list = list.slice().sort(function (a, b) { return (a.back || 0) !== (b.back || 0) ? (b.back || 0) - (a.back || 0) : a.y - b.y; });
            list.forEach(function (b) {
                var ca = Math.cos(b.rx || 0), sa = Math.sin(b.rx || 0), cb = Math.cos(b.rz || 0), sb = Math.sin(b.rz || 0), C = [b.x - cam.x, b.y - cam.y, b.z - cam.z], S = [b.a, b.b, b.c];
                function rot(p) { var x = cb * p[0] - sb * p[1], y = sb * p[0] + cb * p[1]; return [x, ca * y - sa * p[2], sa * y + ca * p[2]]; }
                FC.forEach(function (f) {
                    var a = f[0], s = f[1], N = [0, 0, 0]; N[a] = s; var n = rot(N), m = [C[0] + n[0] * S[a], C[1] + n[1] * S[a], C[2] + n[2] * S[a]];
                    if ((vp.e[0] - m[0]) * n[0] + (vp.e[1] - m[1]) * n[1] + (vp.e[2] - m[2]) * n[2] <= 0) return;
                    var p = (a + 1) % 3, q = (a + 2) % 3; g.beginPath();
                    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c, i) {
                        var P = [0, 0, 0]; P[a] = s * S[a]; P[p] = c[0] * S[p]; P[q] = c[1] * S[q]; P = rot(P); var X = P[0] + C[0], Y = P[1] + C[1], Z = P[2] + C[2], M = vp.m, k = M[3] * X + M[7] * Y + M[11] * Z + M[15];
                        var sx = ((M[0] * X + M[4] * Y + M[8] * Z + M[12]) / k * 0.5 + 0.5) * w, sy = (0.5 - (M[1] * X + M[5] * Y + M[9] * Z + M[13]) / k * 0.5) * h; if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy);
                    });
                    g.closePath(); var li = b.flat ? 1 : LI[a][s > 0 ? 0 : 1], col = [b.col[0] * li, b.col[1] * li, b.col[2] * li]; g.globalAlpha = b.al; g.fillStyle = css(col); g.fill(); if (!b.flat) { g.strokeStyle = css(mix3(col, [1, 1, 1], 0.25)); g.lineWidth = Math.max(1, DPR); g.stroke(); } g.globalAlpha = 1;
                });
            });
        };
    }

    var view = null, glc = null;
    function makeView() {
        view = null;
        if (!glc) {
            var o = { antialias: true, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: false };
            try { glc = canvas.getContext("webgl", o) || canvas.getContext("experimental-webgl", o); } catch (e) { glc = null; }
        }
        if (glc) { try { view = new GL3(glc); return; } catch (e) { swapCanvas(); glc = null; } }
        var g = canvas.getContext("2d"); if (g) view = new Flat(g);
    }
    function swapCanvas() {   // WebGL을 한 번 쓴 캔버스에는 2D를 못 그려서 새 것으로 바꿈
        var n = canvas.cloneNode(false); canvas.parentNode.replaceChild(n, canvas); canvas = n; watchLost(); W = H = 0; size();
    }
    function watchLost() {
        canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); view = null; pause(); });
        canvas.addEventListener("webglcontextrestored", function () { makeView(); wake(); });
    }

    /* ---------- 크기 ---------- */
    var dprCap = 2;
    function size() {
        var w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight), d = Math.min(dprCap, window.devicePixelRatio || 1);
        var pw = Math.round(w * d), ph = Math.round(h * d);
        if (W === w && H === h && canvas.width === pw && canvas.height === ph) return;
        W = w; H = h; DPR = d; canvas.width = pw; canvas.height = ph; wake();
    }
    if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
    window.addEventListener("resize", size); window.addEventListener("orientationchange", function () { setTimeout(size, 250); });

    /* ---------- 매 화면 ---------- */
    var raf = 0, last = 0, slow = 0, frames = 0, idle = 0;
    function wake() { idle = 0; if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
    function ease(k, dt) { return 1 - Math.exp(-k * dt); }
    function update(dt) {
        clock += dt; var i, b;
        if (mover) { sinceSpawn += dt; moveT += dt * (state === "ready" ? 1.8 : speedNow()); placeMover(); }
        for (i = debris.length - 1; i >= 0; i--) {
            b = debris[i]; b.life += dt; b.vy -= 15 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sx * dt; b.rz += b.sz * dt;
            if (b.life > 3.2) debris.splice(i, 1);
        }
        for (i = rings.length - 1; i >= 0; i--) { rings[i].life += dt; if (rings[i].life > 0.55) rings.splice(i, 1); }
        for (i = 0; i < clouds.length; i++) { b = clouds[i]; if (!CALM) b.side += b.v * dt; if (b.side > 13) b.side = -13; while (b.y < cam.y - 13) b.y += 24; while (b.y > cam.y + 12) b.y -= 24; }
        var t = topBlock(), tx = t.x, ty = t.y - 0.9, tz = t.z, d = distFor(4.7, 3.55), k = 4.5;
        if (state === "over") {      // 끝나면 탑 전체가 보이게 물러나며 천천히 돎
            var hgt = t.y, show = Math.min(hgt, 22), half = Math.max(4.7, show * 0.5 + 3.6);
            ty = hgt - half * (cardShown() ? 0.5 : 0.3); d = distFor(half, 3.55); k = 2.2;
            cam.far += ((show > 5 ? 1 : 0) - cam.far) * ease(2, dt); if (!CALM) cam.yaw += 0.16 * dt;
        } else { cam.far += (0 - cam.far) * ease(8, dt); }
        var e = ease(k, dt); cam.x += (tx - cam.x) * e; cam.y += (ty - cam.y) * e; cam.z += (tz - cam.z) * e; cam.d += (d - cam.d) * (state === "over" ? e : ease(9, dt));
        skyLv += (floors - skyLv) * ease(1.6, dt);
        if (cardAt && clock >= cardAt) showCard();
    }
    function cardShown() { return !elDone.hidden; }
    function render() {
        if (!view) return;
        var sky = skyAt(Math.max(0, skyLv)), vp = viewProj(), list = [], i, c, r;
        var rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw), bx = -Math.sin(cam.yaw), bz = -Math.cos(cam.yaw), cc = mix3([1, 1, 1], sky.top, 0.18 + sky.star * 0.55);
        if (cam.far < 0.5) for (i = 0; i < clouds.length; i++) {
            c = clouds[i]; var px = cam.x + rx * c.side + bx * c.back, pz = cam.z + rz * c.side + bz * c.back, al = 0.62 * (1 - cam.far * 2) * (1 - Math.max(0, sky.star - 0.2) * 0.6);
            list.push({ x: px, y: c.y, z: pz, a: 1.5 * c.s, b: 0.3 * c.s, c: 0.9 * c.s, col: cc, al: al, flat: true, back: 3 });
            list.push({ x: px + rx * 0.3 * c.s, y: c.y + 0.45 * c.s, z: pz + rz * 0.3 * c.s, a: 0.8 * c.s, b: 0.25 * c.s, c: 0.6 * c.s, col: cc, al: al, flat: true, back: 2 });
        }
        list = list.concat(boxes());
        for (i = 0; i < rings.length; i++) { r = rings[i]; var p = r.life / 0.55, g = 0.12 + p * 0.75; list.push({ x: r.x, y: r.y, z: r.z, a: r.w / 2 + g, b: 0.012, c: r.d / 2 + g, col: [1, 1, 1], al: 0.75 * (1 - p), flat: true }); }
        view.draw(sky, vp, list);
    }
    function tick(now) {
        raf = 0; if (document.hidden) return;
        var dt = last ? (now - last) / 1000 : 0.016; last = now; if (!(dt > 0)) dt = 0.001;
        /* 느린 기기: 화면 점 수를 줄여 부드럽게 */
        if (state === "play" && dt < 0.5) { frames++; if (dt > 0.03) slow++; if (frames >= 90) { if (slow > 55 && dprCap > 1) { dprCap = dprCap > 1.5 ? 1.5 : 1; size(); } frames = slow = 0; } }
        dt = Math.min(dt, 0.05);
        if (state !== "pause") update(dt);
        render();
        idle = state === "over" && cardShown() ? idle + dt : 0;
        if (state === "pause" || idle > 40 || (CALM && idle > 6)) return;      // 멈춤·오래 둔 결과 화면에서는 쉬기(배터리)
        raf = raf || requestAnimationFrame(tick);
    }

    watchLost(); setup(); size(); makeView(); cam.d = distFor(4.7, 3.55); cam.y = -0.9; paintAll(); wake();
})();
