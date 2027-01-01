/* =========================================================
   블록 쌓기 3D (blocks.html / blocks-en.html, 2027-01-01)
   - 좌우로 움직이는 블록을 때맞춰 놓아 탑을 쌓아요. 삐져나온 만큼 잘려 나가요.
   - 3D는 외부 도구 없이 직접 그려요. 고급(HD, WebGL2) → 가벼운 것(GL3, WebGL) → 2D 입체 그림(Flat) 순으로, 기기에 맞는 것을 저절로 골라요.
   - 끝난 뒤 "탑 보기": 밀어서 돌리기·위아래 훑기, 휠·두 손가락으로 확대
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
    var SPEEDS = {           // (2027-01-01 사용자: 셋 다 20% 느리게) v: 처음 빠르기(1초에), up: 한 층마다, max: 가장 빠를 때, ok: "정확"으로 쳐 주는 차이
        easy:   { v: 2.0, up: 0.0144, max: 3.52, ok: 0.19 },
        normal: { v: 2.8, up: 0.0256, max: 5.44, ok: 0.13 },
        fast:   { v: 3.84, up: 0.036, max: 7.2, ok: 0.11 }
    };
    /* 2027-01-01 사용자: 위 빠르기에서 PC는 5%, 폰·태블릿(손가락으로 쓰는 기기)은 15% 더 느리게 */
    var PACE = window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? 0.85 : 0.95;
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
        elMsg = $("sMsg"), elMsgT = $("sMsgTitle"), elMsgS = $("sMsgSub"), elAfter = $("sAfter"), elDone = $("sDone"), elDoneT = $("sDoneTitle"), elDoneS = $("sDoneSub"),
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
    var cam = { x: 0, y: 0, z: 0, d: 20, yaw: Math.PI / 4, far: 0, pitch: 0.56 };
    var pulse = { y: 0, a: 0 }, look = null;      // pulse: "정확!" 때 탑을 따라 내려가는 빛 / look: 탑 보기에서 손으로 돌린 값
    var skyLv = 0, clock = 0;

    function hsl(h, s, l) {
        h = ((h % 360) + 360) % 360 / 60; var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
        if (h < 1) { r = c; g = x; } else if (h < 2) { r = x; g = c; } else if (h < 3) { g = c; b = x; } else if (h < 4) { g = x; b = c; } else if (h < 5) { r = x; b = c; } else { r = c; b = x; }
        return [r + m, g + m, b + m];
    }
    function colorOf(i) { return hsl(hue0 + i * 6, 0.66, 0.6 + 0.05 * Math.sin(i * 0.5)); }
    function topBlock() { return tower[tower.length - 1]; }
    function speedNow() { var s = SPEEDS[lv]; return Math.min(s.max, s.v + s.up * floors) * PACE; }

    function setup() {
        hue0 = Math.floor(Math.random() * 360);
        tower = [{ x: 0, y: 0, z: 0, w: FULL, d: FULL, c: colorOf(0) }];
        debris = []; rings = []; floors = 0; combo = 0; bestCombo = 0; perfects = 0; newRecord = false; cardAt = 0;
        spawn();
        cam.x = cam.z = 0; cam.y = 0; cam.yaw = Math.PI / 4; cam.far = 0; cam.pitch = 0.56; skyLv = 0; pulse.a = 0; look = null;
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
            debris.push({ bit: true, x: t.x, y: t.y + BH, z: t.z, w: k, h: k, d: k, c: hsl(Math.random() * 360, 0.85, 0.65), vx: Math.cos(a) * s, vy: 5 + Math.random() * 4, vz: Math.sin(a) * s, rx: 0, rz: 0, sx: Math.random() * 9, sz: Math.random() * 9, life: 0 });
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
            pulse.y = b.y; pulse.a = Math.min(1, 0.45 + combo * 0.08);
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
    function showStage() {
        if (full) return;   // 폰을 눕혔을 때처럼 놀이 화면이 잘려 있으면 다 보이게 올려 줌
        var r = stage.getBoundingClientRect(); if (r.top < 0 || r.bottom > window.innerHeight + 1) { try { stage.scrollIntoView({ block: r.height < window.innerHeight ? "center" : "start" }); } catch (e) {} }
    }
    function pause() { if (state !== "play") return; state = "pause"; paintAll(); wake(); }
    function resume() { if (state !== "pause") return; state = "play"; sinceSpawn = 0; audio(); paintAll(); focusStage(); wake(); }
    /* ---------- 전체 화면 (2027-01-01) ----------
       브라우저 전체 화면 기능을 쓰고, 그게 없는 기기(아이폰 등)는 놀이 화면을 창 가득 채움 */
    var full = false;
    function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
    function setFull(on) {
        if (on === full) return; full = on; stage.classList.toggle("full", on); document.documentElement.classList.toggle("s-noscroll", on); paintFull(); size(); wake();
        if (!on) setTimeout(showStage, 60);
    }
    function paintFull() {
        var s = full ? T("전체 화면 끝내기", "Exit full screen") : T("전체 화면", "Full screen"), b = $("sFull"); b.title = s; b.setAttribute("aria-label", s); b.classList.toggle("on", full);
        $("sQuit").hidden = !full;
        $("sFullPause").hidden = !(full && state === "play"); $("sFullSound").hidden = !full; $("sFullSound").classList.toggle("muted", muted);
        var m = muted ? T("소리 켜기", "Turn sound on") : T("소리 끄기", "Turn sound off"); $("sFullSound").title = m; $("sFullSound").setAttribute("aria-label", m);
    }
    function goFull() {
        setFull(true); var f = stage.requestFullscreen || stage.webkitRequestFullscreen;
        if (f) try { var p = f.call(stage, { navigationUI: "hide" }); if (p && p.catch) p.catch(function () {}); } catch (e) {}      // 안 되면 창 가득 채운 채로
    }
    function outFull() { if (fsEl()) { var f = document.exitFullscreen || document.webkitExitFullscreen; try { var p = f.call(document); if (p && p.catch) p.catch(function () {}); } catch (e) {} } setFull(false); }
    ["fullscreenchange", "webkitfullscreenchange"].forEach(function (n) { document.addEventListener(n, function () { if (fsEl() === stage) setFull(true); else if (!fsEl()) setFull(false); }); });
    $("sFull").addEventListener("click", function () { pause(); if (full) outFull(); else goFull(); focusStage(); });
    $("sQuit").addEventListener("click", function () { pause(); outFull(); $("sExit").click(); });      // 전체 화면의 [종료] = 위쪽 종료 단추와 같음
    $("sFullPause").addEventListener("click", function () { pause(); focusStage(); });
    $("sFullSound").addEventListener("click", function () { btnSound.click(); focusStage(); });
    $("sFullGo").addEventListener("click", function () { goFull(); if (state === "ready") start(); });

    /* ---------- 탑 보기 (2027-01-01 사용자: 장기·오목의 판 보기처럼) ---------- */
    function fitLook() {        // 탑 전체가 화면에 들어오게
        var h = topBlock().y, half = h / 2 + 2.1; look.y = h / 2 - half * 0.20; look.p = 0.3; look.d = look.fit = distFor(half * 1.22, 2.9);
    }
    function viewTower() {
        if (state !== "over") return; var sx = 0, sz = 0; tower.forEach(function (b) { sx += b.x; sz += b.z; });
        look = { yaw: cam.yaw, at: clock, held: false, cx: sx / tower.length, cz: sz / tower.length }; fitLook();
        elDone.hidden = true; elAfter.hidden = false; stage.classList.add("viewing"); paintTop(); focusStage(); showStage(); wake();
    }
    function viewResult() { if (state !== "over") return; look = null; elAfter.hidden = true; elDone.hidden = false; stage.classList.remove("viewing"); paintTop(); wake(); try { $("sAgain").focus({ preventScroll: true }); } catch (e) {} }
    function paintTop() { elBig.hidden = state === "ready" || !!look; }
    function zoomLook(k) { if (!look) return; look.d = Math.max(distFor(2.6, 1.9), Math.min(look.fit * 1.25, look.d * k)); look.at = clock; wake(); }
    function moveLook(dx, dy) {  // 좌우 = 돌리기, 위아래 = 탑을 따라 훑기
        if (!look) return; look.yaw -= dx * 0.008; look.y = Math.max(-0.5, Math.min(topBlock().y + 0.6, look.y + dy * 2 * Math.tan(FOV / 2) * look.d / H)); look.at = clock; wake();
    }
    var fingers = {}, pinch = 0;
    function spread() { var k = Object.keys(fingers); if (k.length < 2) return 0; var a = fingers[k[0]], b = fingers[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
    stage.addEventListener("pointerdown", function (e) { if (!look || inCard(e) || (e.pointerType === "mouse" && e.button !== 0)) return; fingers[e.pointerId] = { x: e.clientX, y: e.clientY }; pinch = spread(); look.held = true; try { stage.setPointerCapture(e.pointerId); } catch (err) {} });
    stage.addEventListener("pointermove", function (e) {
        var f = fingers[e.pointerId]; if (!look || !f) return; var dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
        if (Object.keys(fingers).length > 1) { var s = spread(); if (pinch > 10 && s > 10) zoomLook(pinch / s); pinch = s; } else moveLook(dx, dy);
    });
    function lift(e) { delete fingers[e.pointerId]; pinch = spread(); if (look && !Object.keys(fingers).length) { look.held = false; look.at = clock; } }
    stage.addEventListener("pointerup", lift); stage.addEventListener("pointercancel", lift); stage.addEventListener("lostpointercapture", lift);
    stage.addEventListener("wheel", function (e) { if (!look) return; e.preventDefault(); zoomLook(Math.exp(Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0022)); }, { passive: false });
    $("sView").addEventListener("click", viewTower); $("sBack").addEventListener("click", viewResult); $("sAfterAgain").addEventListener("click", start);
    $("sFit").addEventListener("click", function () { if (look) { fitLook(); look.at = clock; wake(); } });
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
        if (state !== "over") { look = null; fingers = {}; } paintTop(); stage.classList.toggle("viewing", !!look);
        elMsg.hidden = !(state === "ready" || state === "pause");
        elMsgT.textContent = state === "pause" ? T("잠깐 멈췄어요", "Paused") : T("블록 쌓기 3D", "Block Stack 3D");
        elMsgS.textContent = state === "pause" ? T("화면을 누르면 이어서 해요", "Tap to continue") : T("화면을 누르면 시작해요", "Tap to start");
        if (state !== "over") { elDone.hidden = true; elAfter.hidden = true; }
        btnPause.disabled = !(state === "play" || state === "pause");
        btnPause.textContent = state === "pause" ? T("계속하기", "Resume") : T("일시정지", "Pause");
        var lock = state === "play" || state === "pause";
        Array.prototype.forEach.call(seg.querySelectorAll("button"), function (b) {
            var on = b.getAttribute("data-s") === lv; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.disabled = lock && !on;
        });
        var r = recOf(lv);
        elRec.textContent = r.plays ? T("이 빠르기 기록: 최고 " + r.best + "층 · 연속 정확 " + r.streak + "번 · " + r.plays + "판", "This speed: best " + r.best + " · longest perfect streak " + r.streak + " · games " + r.plays) : "";
        paintFull(); $("sFullGo").hidden = state !== "ready" || full;
        btnSound.classList.toggle("muted", muted);
        var s = muted ? T("소리 켜기", "Turn sound on") : T("소리 끄기", "Turn sound off"); btnSound.title = s; btnSound.setAttribute("aria-label", s);
    }

    /* ---------- 누르기 ----------
       놓기 = 누르는 순간(pointerdown), 시작·계속 = 눌렀다 뗄 때(click) → 폰에서 화면을 밀어 내리다 시작되는 일이 없게 */
    var eatClick = false;
    function inCard(e) { return !!(e.target.closest && e.target.closest("button, a, .s-done-card, .s-after")); }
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
            if (state === "over") { e.preventDefault(); if (!elDone.hidden && !e.repeat) start(); return; }
            e.preventDefault(); if (e.repeat) return;
            if (state === "play") drop(); else if (state === "ready") start(); else resume();
        } else if (look && /^Arrow/.test(e.key) && !onCtl) { e.preventDefault(); moveLook(e.key === "ArrowLeft" ? -22 : e.key === "ArrowRight" ? 22 : 0, e.key === "ArrowUp" ? 30 : e.key === "ArrowDown" ? -30 : 0); }
        else if (look && (e.key === "+" || e.key === "=" || e.key === "-")) { zoomLook(e.key === "-" ? 1.15 : 0.87); }
        else if (look && e.key === "Escape") viewResult();
        else if (e.key === "Escape" && full && !fsEl() && state !== "play") outFull();
        else if ((e.key === "p" || e.key === "P" || e.key === "Escape") && !e.repeat) { if (state === "play") pause(); else if (state === "pause" && e.key !== "Escape") resume(); }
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
        lv = s; keep(); toReady(); focusStage();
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
        var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), d = cam.d, ex = Math.sin(cam.yaw) * cp * d, ey = sp * d, ez = Math.cos(cam.yaw) * cp * d;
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
        if (from === 0) out.push({ x: 0, y: -BH / 2 - 7, z: 0, a: FULL / 2, b: 7, c: FULL / 2, col: hsl(hue0 - 8, 0.4, 0.5), al: 1, plain: true });   // 받침 기둥
        for (i = from; i < tower.length; i++) { b = tower[i]; out.push({ x: b.x, y: b.y, z: b.z, a: b.w / 2, b: BH / 2, c: b.d / 2, col: b.c, al: 1, sh: i === tower.length - 1 && mover ? [mover.x, mover.z, mover.w / 2, mover.d / 2] : null }); }
        if (mover) out.push({ x: mover.x, y: mover.y, z: mover.z, a: mover.w / 2, b: BH / 2, c: mover.d / 2, col: mover.c, al: 1 });
        for (i = 0; i < debris.length; i++) { b = debris[i]; out.push({ x: b.x, y: b.y, z: b.z, a: b.w / 2, b: b.h / 2, c: b.d / 2, col: b.c, al: 1, rx: b.rx, rz: b.rz, plain: b.bit, em: b.bit ? 0.5 : 0 }); }
        return out;
    }

    /* ---------- 고급 그래픽 (WebGL2): 둥근 모서리 에나멜+금장식 블록, 진짜 그림자, 하늘 반사, 구름바다, 빛 번짐 ----------
       안 되는 기기·너무 느린 기기는 아래의 GL3(가벼운 그림)로 저절로 바뀜 */
    var SKYHD = [ // 층, 하늘 위, 지평선, 구름 밝은 쪽, 구름 그늘, 구름 틈, 해·달 빛, [해 높이, 별, 오로라, 빛 세기]
        [0,   [.10, .36, .80], [.66, .84, .98], [.95, .97, 1.0], [.50, .65, .88], [.16, .42, .80], [1.0, .95, .82], [.155, 0, 0, 1]],
        [18,  [.16, .36, .76], [1.0, .86, .66], [1.0, .95, .86], [.66, .64, .80], [.30, .44, .72], [1.0, .84, .55], [.13, 0, 0, 1]],
        [32,  [.20, .16, .46], [1.0, .52, .28], [1.0, .68, .48], [.50, .30, .50], [.26, .17, .40], [1.0, .60, .28], [.09, .08, 0, .95]],
        [48,  [.05, .05, .22], [.60, .28, .48], [.52, .38, .64], [.18, .15, .36], [.08, .07, .20], [.95, .72, .66], [-.10, .7, 0, .72]],
        [68,  [.01, .02, .09], [.10, .20, .44], [.28, .36, .60], [.06, .09, .21], [.02, .03, .09], [.84, .91, 1.0], [.165, 1, .15, .66]],
        [100, [.01, .03, .10], [.07, .32, .40], [.22, .42, .56], [.05, .10, .20], [.02, .04, .09], [.84, .91, 1.0], [.17, 1, 1, .66]],
        [125, [.14, .20, .52], [1.0, .66, .56], [1.0, .80, .76], [.44, .40, .62], [.26, .28, .50], [1.0, .76, .58], [.07, .25, 0, .92]],
        [145, [.10, .36, .80], [.66, .84, .98], [.95, .97, 1.0], [.50, .65, .88], [.16, .42, .80], [1.0, .95, .82], [.155, 0, 0, 1]]
    ];
    function skyHD(l) {
        l = l % 145; var i = 0; while (i < SKYHD.length - 2 && l >= SKYHD[i + 1][0]) i++;
        var a = SKYHD[i], b = SKYHD[i + 1], t = (l - a[0]) / (b[0] - a[0]), k = [1, 2, 3, 4, 5, 6].map(function (n) { return mix3(a[n], b[n], t); });
        return { zen: k[0], hor: k[1], lit: k[2], shd: k[3], gap: k[4], sun: k[5], p: a[7].map(function (v, n) { return mix(v, b[7][n], t); }) };
    }
    function HD(gl) {
        var H3 = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow;\n";
        var PAL = "uniform vec3 uZen, uHor, uLit, uShd, uGap, uSun; uniform vec4 uP; uniform vec3 uSD; uniform float uT, uUp;\n" +
            "float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n";
        var RAY = "uniform vec2 uRes; uniform vec3 uF, uRi, uUu; uniform float uTan; vec3 ray(vec2 fc){ vec2 q = (fc / uRes * 2. - 1.) * vec2(uRes.x / uRes.y, 1.) * uTan; return normalize(uF + uRi * q.x + uUu * q.y); }\n";
        var TRI = "#version 300 es\nin vec2 aQ; void main(){ gl_Position = vec4(aQ, 0., 1.); }";
        /* 1) 하늘·구름바다 (작게 그려서 부드럽게 늘림) */
        var F_SKY = H3 + PAL + RAY + "out vec4 o;\n" +
            "float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }\n" +
            "float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }\n" +
            "void main(){ vec3 d = ray(gl_FragCoord.xy); vec3 c; float sd = max(dot(d, uSD), 0.);\n" +
            " vec3 haze = uHor + uSun * .10 * pow(sd, 6.) * uP.w;\n" +
            " if (d.y > 0.) { c = mix(haze, uZen, pow(clamp(d.y * 1.7, 0., 1.), .62)); vec2 q = d.xz / (d.y + .12); float w = fb(q * 1.1 + vec2(uT * .006, 0.)); c = mix(c, mix(uLit, uHor, .35), smoothstep(.50, .86, w) * .55 * smoothstep(.02, .22, d.y));\n" +
            "  if (uP.z > .01) { float a = 0.; for (int k = 0; k < 3; k++) { float fk = float(k); float x = atan(d.x, d.z) * (3. + fk) + uT * (.03 + .02 * fk) + 3. * fb(vec2(d.x * 2. + fk, uT * .03)); float r = .5 + .5 * sin(x * 2.3 + fk * 2.); a += pow(r, 5.) * smoothstep(.02, .12, d.y) * smoothstep(.62, .14, d.y) * (.6 + .4 * vn(vec2(x * 9., d.y * 3.))); } c += mix(vec3(.10, .95, .55), vec3(.50, .25, .95), clamp(d.y * 2.2, 0., 1.)) * a * .42 * uP.z; } }\n" +
            " else { float t = 1. / (-d.y + .012); vec2 q = d.xz * t * (1.15 + uUp * .004) + vec2(uT * .012, uT * .02); float n = fb(q), m = fb(q + uSD.xz * .22); float den = smoothstep(.30, .62, n); float li = clamp(.55 + (n - m) * 3.4, 0., 1.); vec3 cl = mix(uShd, uLit, li); cl += uSun * .14 * pow(sd, 5.) * li * uP.w; vec3 gp = uGap;\n" +
            "  if (uP.y > .3) { vec2 g = q * 26.; float k = h1(floor(g)); gp += vec3(1., .72, .36) * step(.86, k) * smoothstep(.42, .05, length(fract(g) - .5)) * (uP.y - .3) * .9; }\n" +
            "  c = mix(gp, cl, den); c = mix(c, haze, exp(d.y * 9.) * .96); }\n" +
            " c += uSun * (.26 * pow(sd, 90.) + .07 * pow(sd, 10.)) * uP.w; o = vec4(min(c, 1.) , 1.); }";
        /* 2) 배경 깔기 + 선명한 해·별 */
        var F_BG = H3 + PAL + RAY + "uniform sampler2D uSky; out vec4 o;\n" +
            "void main(){ vec3 d = ray(gl_FragCoord.xy), c = texture(uSky, gl_FragCoord.xy / uRes).rgb; float gl = 0.;\n" +
            " if (uP.y > .02 && d.y > 0.) { vec2 g = vec2(atan(d.x, d.z) * 34., d.y * 46.), f = fract(g) - .5; float k = h1(floor(g)); if (k > .72) { vec2 j = vec2(h1(floor(g) + 7.), h1(floor(g) + 13.)) * .6 - .3; float s = smoothstep(.11, 0., length(f - j)) * (.55 + .45 * sin(uT * 1.9 + k * 80.)) * uP.y * smoothstep(0., .18, d.y) * (k > .96 ? 1.6 : .8); c += s; gl += s * .5; } }\n" +
            " float a = acos(clamp(dot(d, uSD), -1., 1.)), e = smoothstep(-.03, .03, d.y); float disc = smoothstep(.062, .056, a) * e; vec3 sc = mix(uSun, vec3(1.), .7); c = mix(c, sc, disc); gl += disc * .55;\n" +
            " o = vec4(c, clamp(gl, 0., 1.)); }";
        /* 3) 블록 */
        var V_BOX = H3 + "in vec3 aS; in vec3 aN; uniform mat4 uVP, uLM; uniform vec3 uC, uS; uniform mat3 uR; uniform float uRad; out vec3 vL, vN, vW, vS, vO; out vec3 vH;\n" +
            "void main(){ vec3 p = aS * (uS - uRad) + aN * uRad; vL = p; vO = aN; vN = uR * aN; vS = uS; vW = uR * p + uC; vec4 l = uLM * vec4(vW + vN * .03, 1.); vH = l.xyz * .5 + .5; gl_Position = uVP * vec4(vW, 1.); }";
        var F_BOX = H3 + PAL + "in vec3 vL, vN, vW, vS, vO, vH; uniform vec3 uCol, uEye, uLd; uniform vec2 uFog, uPul, uRes; uniform float uMat, uEm; uniform sampler2DShadow uSh; uniform sampler2D uSky; out vec4 o;\n" +
            "vec3 L2(vec3 c){ return c * c; }\n" +
            "vec3 env(vec3 d){ float y = d.y; vec3 c = y > 0. ? mix(L2(uHor), L2(uZen), pow(y, .5)) : mix(L2(uHor), L2(mix(uShd, uLit, .45)), smoothstep(0., .3, -y)); float s = max(dot(d, uSD), 0.); c += L2(uSun) * (pow(s, 90.) * 3. + pow(s, 8.) * .5) * uP.w;\n" +
            " vec3 r = normalize(vec3(uLd.z, 0., -uLd.x)); float bx = dot(d, r), by = dot(d, normalize(uLd + vec3(0., .5, 0.))); c += vec3(1.3) * smoothstep(.86, .93, by) * smoothstep(.34, .26, abs(bx)) * (.35 + .65 * uP.w); return c; }\n" +
            "float shadow(){ if (any(lessThan(vH, vec3(.01))) || any(greaterThan(vH, vec3(.99)))) return 1.; vec2 t = 1.3 / vec2(textureSize(uSh, 0)); float s = 0.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uSh, vec3(vH.xy + vec2(i, j) * t, vH.z - .0016)); return s / 9.; }\n" +
            "void main(){ vec3 n = normalize(vN), v = normalize(uEye - vW), a = pow(uCol, vec3(2.9)); float side = 1. - smoothstep(.35, .75, abs(vO.y)); float gold = 0., glow = uEm;\n" +
            " if (uMat > .5) { float fw = fwidth(vL.y) + .002, by = vL.y + vS.y; gold = side * (smoothstep(.055 - fw, .055 + fw, by) - smoothstep(.125 - fw, .125 + fw, by));\n" +
            "  float q = min(vS.x, vS.z); if (q > .34) { vec2 e = vS.xz - abs(vL.xz); float m = min(e.x, e.y), w = fwidth(m) + .002, top = smoothstep(.8, .95, vO.y); gold = max(gold, top * (smoothstep(.17 - w, .17 + w, m) - smoothstep(.215 - w, .215 + w, m))); } }\n" +
            " float sh = shadow(), nl = max(dot(n, uLd), 0.), nv = max(dot(n, v), .02); vec3 h = normalize(uLd + v); float nh = max(dot(n, h), 0.), vh = max(dot(v, h), 0.);\n" +
            " vec3 key = mix(vec3(1.), L2(uSun), .55) * 2.5 * uP.w; vec3 amb = mix(L2(uShd) * .55 + .05, L2(mix(uHor, uZen, .35)) * .9 + .10, n.y * .5 + .5) * .72;\n" +
            " float ao = 1. - side * .42 * exp(-(vL.y + vS.y) * 9.); ao *= mix(1., .55 + .45 * sh, step(.5, n.y) * .7);\n" +
            " float ro = mix(.26, .22, gold), al = ro * ro, a2 = al * al, dn = nh * nh * (a2 - 1.) + 1., D = a2 / (3.1416 * dn * dn), k = al * .5, G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);\n" +
            " vec3 f0 = mix(vec3(.05), vec3(1., .60, .16), gold), F = f0 + (1. - f0) * pow(1. - vh, 5.), Fv = f0 + (1. - f0) * pow(1. - nv, 5.) * .75;\n" +
            " vec3 dif = a * (1. - gold) * (key * nl * sh * .70 + amb); dif += a * a * .10 * (1. - gold) * uP.w; vec3 sp = min(D * G, 6.) * F * key * nl * sh; vec3 rf = env(reflect(-v, n)) * Fv * mix(.85, 1.15, gold) * mix(.55, 1., sh);\n" +
            " vec3 c = (dif + rf) * ao + sp; float ni = clamp(uP.y * 1.1 - .1, 0., 1.); c += gold * vec3(1., .62, .22) * ni * 1.1; glow += gold * ni * .75; float pu = uPul.y * exp(-pow((vW.y - uPul.x) * 1.1, 2.)); c += (a * 1.1 + gold * vec3(1., .7, .3) * .8 + .03) * pu; glow += pu * (.35 + gold * .6); c += a * uEm * 2.2;\n" +
            " c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.1)); glow += smoothstep(1.2, 3.5, max(sp.r, sp.g)) * .5;\n" +
            " float f = clamp((uFog.x - vW.y) / uFog.y, 0., 1.); f = f * f * (3. - 2. * f); vec3 sky = texture(uSky, gl_FragCoord.xy / uRes).rgb; o = vec4(mix(c, sky, f), clamp(glow, 0., 1.) * (1. - f)); }";
        var V_SH = H3 + "in vec3 aS; in vec3 aN; uniform mat4 uLM; uniform vec3 uC, uS; uniform mat3 uR; uniform float uRad; void main(){ gl_Position = uLM * vec4(uR * (aS * (uS - uRad) + aN * uRad) + uC, 1.); }";
        var F_SH = H3 + "void main(){}";
        /* 4) "정확!" 빛 고리 */
        var V_RG = H3 + "in vec2 aQ; uniform mat4 uVP; uniform vec3 uC; uniform vec2 uE; out vec2 v; void main(){ v = aQ * uE; gl_Position = uVP * vec4(uC.x + v.x, uC.y, uC.z + v.y, 1.); }";
        var F_RG = H3 + "in vec2 v; uniform vec3 uB; uniform float uA; uniform vec3 uK; out vec4 o; void main(){ vec2 q = abs(v) - uB.xy; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uB.z; float g = exp(-abs(d) * 16.) + .35 * exp(-abs(d) * 4.5); g *= uA; o = vec4(uK * g, g * .8); }";
        /* 5) 빛 번짐·마무리 */
        var F_DN = H3 + "uniform sampler2D uI; uniform vec2 uPx; uniform float uFirst; out vec4 o; void main(){ vec2 u = gl_FragCoord.xy * uPx; vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 k = vec2(i % 2, i / 2) - .5; vec4 t = texture(uI, u + k * uPx); s += uFirst > .5 ? vec4(t.rgb * t.a + max(t.rgb - .93, 0.) * .5, 1.) : t; } o = s * .25; }";
        var F_BL = H3 + "uniform sampler2D uI; uniform vec2 uPx, uDr; out vec4 o; void main(){ vec2 u = gl_FragCoord.xy * uPx, d = uDr * uPx; vec3 c = texture(uI, u).rgb * .227; c += (texture(uI, u + d * 1.385).rgb + texture(uI, u - d * 1.385).rgb) * .316; c += (texture(uI, u + d * 3.23).rgb + texture(uI, u - d * 3.23).rgb) * .0702; o = vec4(c, 1.); }";
        var F_END = H3 + "uniform sampler2D uI, uB1, uB2; uniform vec2 uRes; out vec4 o; void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 c = texture(uI, u).rgb, b = texture(uB1, u).rgb * .62 + texture(uB2, u).rgb * .85; c = 1. - (1. - c) * (1. - min(b, 1.)); vec2 q = u - .5; c *= 1. - dot(q, q) * .42; c = mix(vec3(dot(c, vec3(.3, .6, .1))), c, 1.08); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); o = vec4(c + (n - .5) / 255., 1.); }";

        function prog(vs, fs) {
            var p = gl.createProgram();
            [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || "shader"); gl.attachShader(p, s); });
            gl.bindAttribLocation(p, 0, vs.indexOf("aQ") > 0 ? "aQ" : "aS"); if (vs.indexOf("aQ") < 0) gl.bindAttribLocation(p, 1, "aN");
            gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || "link");
            var u = { p: p }, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return u;
        }
        var P = { sky: prog(TRI, F_SKY), bg: prog(TRI, F_BG), box: prog(V_BOX, F_BOX), sh: prog(V_SH, F_SH), ring: prog(V_RG, F_RG), dn: prog(TRI, F_DN), bl: prog(TRI, F_BL), end: prog(TRI, F_END) };

        /* 둥근 상자: 꼭짓점 = 모서리 부호(aS) + 둥근 방향(aN). 부호가 바뀌는 자리의 겹친 점들이 저절로 옆면·윗면이 됨 */
        var N = 4, vt = [], ix = [], cols = 4 * (N + 1), rows = 2 * (N + 1), i, j;
        for (i = 0; i < rows; i++) for (j = 0; j < cols; j++) {
            var hi = i <= N, la = (hi ? 1 - i / N : -(i - N - 1) / N) * Math.PI / 2, qd = Math.floor(j / (N + 1)), lo = (qd + (j % (N + 1)) / N) * Math.PI / 2, mid = (qd + 0.5) * Math.PI / 2;
            vt.push(Math.cos(mid) > 0 ? 1 : -1, hi ? 1 : -1, Math.sin(mid) > 0 ? 1 : -1, Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
        }
        for (i = 0; i < rows - 1; i++) for (j = 0; j < cols; j++) { var a = i * cols + j, b = i * cols + (j + 1) % cols, c = a + cols, d = b + cols; ix.push(a, b, c, b, d, c); }
        [[0, 1], [(rows - 1) * cols, 0]].forEach(function (x) { var q = [0, 1, 2, 3].map(function (k) { return x[0] + k * (N + 1); }); if (x[1]) ix.push(q[0], q[2], q[1], q[0], q[3], q[2]); else ix.push(q[0], q[1], q[2], q[0], q[2], q[3]); });
        var nIx = ix.length;
        function vao(fill) { var v = gl.createVertexArray(); gl.bindVertexArray(v); fill(); gl.bindVertexArray(null); return v; }
        var vBox = vao(function () {
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vt), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
            gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        });
        function vq(arr) { return vao(function () { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }); }
        var vTri = vq([-1, -1, 3, -1, -1, 3]), vQuad = vq([-1, -1, 1, -1, -1, 1, 1, 1]);

        function tex(w, h, depth) {
            var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
            if (depth) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
            else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
        }
        function target(w, h, depth) {
            var t = tex(w, h, depth), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error("fbo"); return { t: t, f: f, w: w, h: h };
        }
        var SHN = 1024, shT = target(SHN, SHN, true), T0 = null, MS = 0, RW = 0, RH = 0;
        function free(o) { if (!o) return; gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); }
        function alloc() {
            if (T0) { [T0.sky, T0.col, T0.b1, T0.b1x, T0.b2, T0.b2x].forEach(free); gl.deleteFramebuffer(T0.ms); gl.deleteRenderbuffer(T0.rc); gl.deleteRenderbuffer(T0.rd); T0 = null; }
            var w = RW = canvas.width, h = RH = canvas.height, q = Math.min(1, 520 / Math.max(w, h)), m = function (v, k) { return Math.max(2, Math.round(v * k)); }, o = {};
            o.sky = target(m(w, q), m(h, q)); o.col = target(w, h); o.b1 = target(m(w, .25), m(h, .25)); o.b1x = target(o.b1.w, o.b1.h); o.b2 = target(m(w, .0625), m(h, .0625)); o.b2x = target(o.b2.w, o.b2.h);
            MS = msaa; var n = Math.min(msaa, gl.getParameter(gl.MAX_SAMPLES) || 0); o.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o.ms);
            o.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, o.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, o.rc);
            o.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, o.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.rd);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error("msaa"); T0 = o;
        }
        function bind(f, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); }
        function use(p, tx) { gl.useProgram(p.p); (tx || []).forEach(function (x, k) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x[1]); gl.uniform1i(p[x[0]], k); }); }
        function tri() { gl.bindVertexArray(vTri); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        var S = null, SD = [0, 0, 1], UP = 0;
        function pal(p) { gl.uniform3fv(p.uZen, S.zen); gl.uniform3fv(p.uHor, S.hor); if (p.uLit) gl.uniform3fv(p.uLit, S.lit); if (p.uShd) gl.uniform3fv(p.uShd, S.shd); if (p.uGap) gl.uniform3fv(p.uGap, S.gap); gl.uniform3fv(p.uSun, S.sun); gl.uniform4fv(p.uP, S.p); gl.uniform3fv(p.uSD, SD); if (p.uT) gl.uniform1f(p.uT, CALM ? 0 : clock % 4000); if (p.uUp) gl.uniform1f(p.uUp, UP); }
        function rays(p, w, h) {
            var pt = Math.max(0.05, cam.pitch - 0.36), cp = Math.cos(pt), sp = Math.sin(pt), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
            gl.uniform2f(p.uRes, w, h); gl.uniform3f(p.uF, -sy * cp, -sp, -cy * cp); gl.uniform3f(p.uRi, cy, 0, -sy); gl.uniform3f(p.uUu, -sy * sp, cp, -cy * sp); gl.uniform1f(p.uTan, Math.max(0.46, 0.34 * h / w));
        }
        var R = new Float32Array(9);
        function put(p, b) {
            var ca = Math.cos(b.rx || 0), sa = Math.sin(b.rx || 0), cb = Math.cos(b.rz || 0), sb = Math.sin(b.rz || 0);
            R[0] = cb; R[1] = sb * ca; R[2] = sb * sa; R[3] = -sb; R[4] = cb * ca; R[5] = cb * sa; R[6] = 0; R[7] = -sa; R[8] = ca;
            gl.uniformMatrix3fv(p.uR, false, R); gl.uniform3f(p.uC, b.x - cam.x, b.y - cam.y, b.z - cam.z); gl.uniform3f(p.uS, b.a, b.b, b.c); gl.uniform1f(p.uRad, Math.min(0.065, Math.min(b.a, b.b, b.c) * 0.5));
        }
        alloc();
        this.hd = true;
        this.draw = function (sky, vp, list, rg) {
            if (RW !== canvas.width || RH !== canvas.height || MS !== msaa) alloc();
            S = skyHD(Math.max(0, skyLv)); UP = Math.max(0, skyLv * BH);
            var az = Math.PI * 1.25 - 0.27, el = S.p[0], ce = Math.cos(el); SD = [Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce];       // 해는 처음 화면의 오른쪽 위 지평선 쪽
            var ty = cam.yaw - Math.PI / 4, lx = 0.66, ly = 0.92, lz = 0.30, ln = Math.hypot(lx, ly, lz), Ld = [(lx * Math.cos(ty) + lz * Math.sin(ty)) / ln, ly / ln, (lz * Math.cos(ty) - lx * Math.sin(ty)) / ln];
            var far = cam.far, rad = Math.max(8.5, Math.min(90, cam.d * 0.36)), rz = rad * 2.2 + 8, sn = Math.hypot(Ld[0], Ld[2]), s = [Ld[2] / sn, 0, -Ld[0] / sn], t = [Ld[1] * s[2], Ld[2] * s[0] - Ld[0] * s[2], -Ld[1] * s[0]];
            var LM = new Float32Array([s[0] / rad, t[0] / rad, -Ld[0] / rz, 0, 0, t[1] / rad, -Ld[1] / rz, 0, s[2] / rad, t[2] / rad, -Ld[2] / rz, 0, 0, 0, 0, 1]), i, p;
            gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.colorMask(true, true, true, true);
            /* 그림자 */
            bind(shT.f, SHN, SHN); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); p = P.sh; use(p); gl.uniformMatrix4fv(p.uLM, false, LM); gl.bindVertexArray(vBox);
            for (i = 0; i < list.length; i++) { if (list[i].em) continue; put(p, list[i]); gl.drawElements(gl.TRIANGLES, nIx, gl.UNSIGNED_SHORT, 0); }
            /* 하늘 */
            gl.disable(gl.DEPTH_TEST); bind(T0.sky.f, T0.sky.w, T0.sky.h); p = P.sky; use(p); pal(p); rays(p, T0.sky.w, T0.sky.h); tri();
            /* 장면 */
            bind(T0.ms, RW, RH); p = P.bg; use(p, [["uSky", T0.sky.t]]); pal(p); rays(p, RW, RH); tri();
            gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); p = P.box; use(p, [["uSh", shT.t], ["uSky", T0.sky.t]]); pal(p); gl.uniformMatrix4fv(p.uVP, false, vp.m); gl.uniformMatrix4fv(p.uLM, false, LM); gl.uniform3fv(p.uEye, vp.e); gl.uniform3fv(p.uLd, Ld); gl.uniform2f(p.uRes, RW, RH);
            gl.uniform2f(p.uFog, mix(-2.4, -cam.y - 0.6, far), mix(4.6, 8 + cam.d * 0.06, far)); gl.uniform2f(p.uPul, pulse.y - cam.y, pulse.a); gl.bindVertexArray(vBox);
            for (i = 0; i < list.length; i++) { put(p, list[i]); gl.uniform3fv(p.uCol, list[i].col); gl.uniform1f(p.uMat, list[i].plain ? 0 : 1); gl.uniform1f(p.uEm, list[i].em || 0); gl.drawElements(gl.TRIANGLES, nIx, gl.UNSIGNED_SHORT, 0); }
            if (rg.length) {
                gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE); p = P.ring; use(p); gl.uniformMatrix4fv(p.uVP, false, vp.m); gl.bindVertexArray(vQuad);
                for (i = 0; i < rg.length; i++) { var r = rg[i], k = r.life / 0.55; gl.uniform3f(p.uC, r.x - cam.x, r.y - cam.y, r.z - cam.z); gl.uniform2f(p.uE, r.w / 2 + 2.6, r.d / 2 + 2.6); gl.uniform3f(p.uB, r.w / 2, r.d / 2, 0.05 + (1 - (1 - k) * (1 - k)) * 1.3); gl.uniform1f(p.uA, (1 - k) * 1.1); gl.uniform3f(p.uK, 1, 0.86, 0.5); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
                gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
            }
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T0.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T0.col.f); gl.blitFramebuffer(0, 0, RW, RH, 0, 0, RW, RH, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            /* 빛 번짐 */
            gl.disable(gl.DEPTH_TEST);
            function down(from, to, first) { bind(to.f, to.w, to.h); use(P.dn, [["uI", from.t]]); gl.uniform2f(P.dn.uPx, 1 / to.w, 1 / to.h); gl.uniform1f(P.dn.uFirst, first); tri(); }
            function blur(a, b) { [[a, b, 1, 0], [b, a, 0, 1]].forEach(function (x) { bind(x[1].f, a.w, a.h); use(P.bl, [["uI", x[0].t]]); gl.uniform2f(P.bl.uPx, 1 / a.w, 1 / a.h); gl.uniform2f(P.bl.uDr, x[2], x[3]); tri(); }); }
            down(T0.col, T0.b1, 1); blur(T0.b1, T0.b1x); down(T0.b1, T0.b2, 0); blur(T0.b2, T0.b2x); blur(T0.b2, T0.b2x);
            bind(null, RW, RH); use(P.end, [["uI", T0.col.t], ["uB1", T0.b1.t], ["uB2", T0.b2.t]]); gl.uniform2f(P.end.uRes, RW, RH); tri(); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
        };
    }

    /* ---------- 가볍게 그리기 (WebGL 1) ---------- */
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

    var view = null, glc = null, glc2 = null, light = false;      // light: 고급 그래픽을 안 씀
    function lighter() { light = true; swapCanvas(); glc = glc2 = null; dprCap = 2; lstep = 0; makeView(); size(); wake(); }
    function makeView() {
        view = null;
        if (!glc) {
            var o = { antialias: true, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: false };
            if (!light) try { glc2 = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false }); } catch (e) { glc2 = null; }
            if (glc2 && !light) glc = glc2;
            else try { glc = canvas.getContext("webgl", o) || canvas.getContext("experimental-webgl", o); } catch (e) { glc = null; }
        }
        if (glc2 && !light) { try { view = new HD(glc2); return; } catch (e) { light = true; swapCanvas(); glc = glc2 = null; makeView(); return; } }
        if (glc) { try { view = new GL3(glc); return; } catch (e) { swapCanvas(); glc = null; } }
        var g = canvas.getContext("2d"); if (g) view = new Flat(g);
    }
    function swapCanvas() {   // WebGL을 한 번 쓴 캔버스에는 2D를 못 그려서 새 것으로 바꿈
        var n = canvas.cloneNode(false); canvas.parentNode.replaceChild(n, canvas); canvas = n; try { var x = glc && glc.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); } catch (e) {} watchLost(); W = H = 0; size();
    }
    function watchLost() {
        var me = canvas;      // 바꾸기 전 캔버스의 소식은 무시
        me.addEventListener("webglcontextlost", function (e) { if (me !== canvas) return; e.preventDefault(); view = null; pause(); });
        me.addEventListener("webglcontextrestored", function () { if (me === canvas) { makeView(); wake(); } });
    }

    /* ---------- 크기 ---------- */
    var autoQ = true;
    /* 그림 단계: [화면 점 배율 한도, 계단 줄이기(MSAA)]. 느리면 한 단계씩 내려가고, 맨 끝은 가벼운 그림(GL3) */
    var STEPS = [[2, 4], [1.5, 4], [1, 4], [1, 2], [0.8, 2], [0.65, 2]], LSTEPS = [2, 1.5, 1], step = 0, lstep = 0;
    (function () { var q = load("blocksSettings.v1", {}).q; if (typeof q === "number" && q > 0) step = Math.min(STEPS.length - 1, Math.floor(q) - 1); })();   // 지난번보다 한 단계 좋게 시작해 봄
    var dprCap = STEPS[step][0], msaa = STEPS[step][1];
    function keep() { save("blocksSettings.v1", { speed: lv, q: light ? STEPS.length : step }); }
    function slower() {
        var r = window.devicePixelRatio || 1;
        if (view && view.hd) {
            var was = Math.min(dprCap, r), wm = msaa;
            do { step++; } while (step < STEPS.length && Math.min(STEPS[step][0], r) >= was && STEPS[step][1] >= wm);
            if (step >= STEPS.length) { step = STEPS.length - 1; lighter(); } else { dprCap = STEPS[step][0]; msaa = STEPS[step][1]; size(); }
        } else { var w2 = Math.min(dprCap, r); while (lstep < LSTEPS.length - 1) { lstep++; if (Math.min(LSTEPS[lstep], r) < w2) break; } dprCap = LSTEPS[lstep]; size(); }
        keep();
    }
    function size() {
        var w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight), d = Math.min(dprCap, window.devicePixelRatio || 1);
        var pw = Math.round(w * d), ph = Math.round(h * d);
        if (W === w && H === h && canvas.width === pw && canvas.height === ph) return;
        W = w; H = h; DPR = d; canvas.width = pw; canvas.height = ph; wake();
    }
    if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
    window.addEventListener("resize", size); window.addEventListener("orientationchange", function () { setTimeout(size, 250); });

    /* ---------- 매 화면 ---------- */
    var raf = 0, last = 0, frames = 0, spent = 0, warm = 0, idle = 0;
    function wake() { idle = 0; if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
    function ease(k, dt) { return 1 - Math.exp(-k * dt); }
    function update(dt) {
        clock += dt; var i, b;
        if (mover) { sinceSpawn += dt; moveT += dt * (state === "ready" ? 1.8 : speedNow()); placeMover(); }
        for (i = debris.length - 1; i >= 0; i--) {
            b = debris[i]; b.life += dt; b.vy -= 15 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sx * dt; b.rz += b.sz * dt;
            if (b.life > 3.2) debris.splice(i, 1);
        }
        if (pulse.a > 0) { pulse.y -= 15 * dt; pulse.a = Math.max(0, pulse.a - dt * 1.1); }
        for (i = rings.length - 1; i >= 0; i--) { rings[i].life += dt; if (rings[i].life > 0.55) rings.splice(i, 1); }
        for (i = 0; i < clouds.length; i++) { b = clouds[i]; if (!CALM) b.side += b.v * dt; if (b.side > 13) b.side = -13; while (b.y < cam.y - 13) b.y += 24; while (b.y > cam.y + 12) b.y -= 24; }
        var t = topBlock(), tx = t.x, ty = t.y - 0.9, tz = t.z, d = distFor(4.7, 3.55), k = 4.5;
        if (state === "over") {      // 끝나면 탑 전체가 보이게 물러나며 천천히 돎
            var hgt = t.y, show = Math.min(hgt, 22), half = Math.max(4.7, show * 0.5 + 3.6), pit = 0.5;
            ty = hgt - half * (cardShown() ? 0.5 : 0.3); d = distFor(half, 3.55); k = 2.2;
            if (look) { ty = look.y; d = look.d; k = 9; pit = look.p; tx = look.cx; tz = look.cz; cam.yaw += (look.yaw - cam.yaw) * ease(12, dt); if (!CALM && !look.held && clock - look.at > 2.5) look.yaw += 0.18 * dt; }
            else if (!CALM) cam.yaw += 0.16 * dt;
            cam.far += ((look ? 1 : show > 5 ? 1 : 0) - cam.far) * ease(2, dt); cam.pitch += (pit - cam.pitch) * ease(3, dt);
        } else { cam.far += (0 - cam.far) * ease(8, dt); cam.pitch += (PITCH - cam.pitch) * ease(8, dt); }
        var e = ease(k, dt); cam.x += (tx - cam.x) * e; cam.y += (ty - cam.y) * e; cam.z += (tz - cam.z) * e; cam.d += (d - cam.d) * (state === "over" ? e : ease(9, dt));
        skyLv += (floors - skyLv) * ease(1.6, dt);
        if (cardAt && clock >= cardAt) showCard();
    }
    function cardShown() { return !elDone.hidden; }
    function render() {
        if (!view) return;
        var sky = skyAt(Math.max(0, skyLv)), vp = viewProj(), list = [], i, c, r;
        var rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw), bx = -Math.sin(cam.yaw), bz = -Math.cos(cam.yaw), cc = mix3([1, 1, 1], sky.top, 0.18 + sky.star * 0.55);
        if (view.hd) { try { view.draw(sky, vp, boxes(), rings); } catch (err) { lighter(); } return; }
        if (cam.far < 0.5) for (i = 0; i < clouds.length; i++) {
            c = clouds[i]; var px = cam.x + rx * c.side + bx * c.back, pz = cam.z + rz * c.side + bz * c.back, al = 0.62 * (1 - cam.far * 2) * (1 - Math.max(0, sky.star - 0.2) * 0.6);
            list.push({ x: px, y: c.y, z: pz, a: 1.5 * c.s, b: 0.3 * c.s, c: 0.9 * c.s, col: cc, al: al, flat: true, back: 3 });
            list.push({ x: px + rx * 0.3 * c.s, y: c.y + 0.45 * c.s, z: pz + rz * 0.3 * c.s, a: 0.8 * c.s, b: 0.25 * c.s, c: 0.6 * c.s, col: cc, al: al, flat: true, back: 2 });
        }
        list = list.concat(boxes());
        for (i = 0; i < rings.length; i++) { r = rings[i]; var p = r.life / 0.55, g = 0.12 + p * 0.75; list.push({ x: r.x, y: r.y, z: r.z, a: r.w / 2 + g, b: 0.012, c: r.d / 2 + g, col: [1, 1, 1], al: 0.75 * (1 - p), flat: true }); }
        view.draw(sky, vp, list);
    }
    var base = null;
    function judge(dt) {       // 45장마다 평균 속도를 보고, 느리면 그림 단계를 낮춤
        if (++warm <= 15) return;                              // 처음 몇 장은 준비 시간이라 안 셈
        frames++; spent += Math.min(dt, 0.25); if (frames < 45) return;
        var av = spent / frames, hd = view && view.hd; frames = spent = 0;
        if (av <= 0.0235) return;
        warm = 8;
        /* 절전 모드(초당 30장)처럼 낮춰도 안 빨라지면 그림 탓이 아님 → 처음 단계로 되돌리고 그만 */
        if (!base) base = { av: av, step: step, n: 0 };
        else if (hd && av < 0.037 && ++base.n >= 2 && av > base.av * 0.93) { step = base.step; dprCap = STEPS[step][0]; msaa = STEPS[step][1]; size(); keep(); autoQ = false; return; }
        if (hd && av > 0.07) step = Math.max(step, STEPS.length - 2);
        slower();
    }
    function tick(now) {
        raf = 0; if (document.hidden) return;
        var dt = last ? (now - last) / 1000 : 0.016; last = now; if (!(dt > 0)) dt = 0.001;
        /* 느린 기기: 그림 단계를 낮춤 (slower) */
        if ((state === "play" || state === "ready") && dt < 0.5 && autoQ && !document.hidden) {
            judge(dt);
        }
        dt = Math.min(dt, 0.05);
        if (state !== "pause") update(dt);
        render();
        idle = state === "over" && (cardShown() || look) ? idle + dt : 0;
        if (state === "pause" || idle > 40 || (CALM && idle > 6)) return;      // 멈춤·오래 둔 결과 화면에서는 쉬기(배터리)
        raf = raf || requestAnimationFrame(tick);
    }

    watchLost(); setup(); size(); makeView(); cam.d = distFor(4.7, 3.55); cam.y = -0.9; paintAll(); wake();
})();
