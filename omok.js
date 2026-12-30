window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* =========================================================
   오목 화면 (omok.html) — 판 그리기, 누르기, 소리, 기록
   규칙·컴퓨터 생각은 omok-engine.js (OmokEngine)
   기기에 기억: 설정 omokSettings.v1, 소리 omokMuted.v1, 전적 omokRecord.v1
   ========================================================= */
(function () {
    "use strict";
    var E = window.OmokEngine, N = E.N;

    /* ---------- 저장 (브라우저가 막으면 그냥 넘어감) ---------- */
    function load(k, def) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
    function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

    /* 온라인 대결 서버 주소 (Cloudflare Worker "omok-online") — 다른 이름으로 만들었으면 여기만 바꾸기 */
    var ONLINE_URL = window.OMOK_ONLINE_URL || "https://omok-online.sumerboy.workers.dev";

    var LEVEL_NAME = { easy: T("쉬움", "Easy"), normal: T("보통", "Normal"), hard: T("어려움", "Hard") };
    var settings = load("omokSettings.v1", { level: "normal", color: 1 });
    if (!LEVEL_NAME[settings.level]) settings.level = "normal";
    if (settings.color !== 1 && settings.color !== 2) settings.color = 1;
    var muted = !!load("omokMuted.v1", false);
    var record = load("omokRecord.v1", {});

    /* ---------- 상태 ---------- */
    var board, history, human, ai, level, over, thinking, winCells, forbid, hover, preview, aiTimer;
    var pendingSettings = false;
    var started = false;                       // 시작 버튼을 눌렀나
    var everStarted = false;                   // 2026-12-13: 이 창에서 한 판이라도 시작했나 → 그 뒤로는 [한 번 더]
    var AI_LIMIT = 15, ONLINE_LIMIT = 30;      // 한 수 제한 시간(초): 컴퓨터와 둘 때 15초, 온라인 대결 30초 (2026-12-30, 온라인은 서버가 정한 값을 따라감)
    var TIME_LIMIT = AI_LIMIT;                 // 지금 쓰는 제한 시간. 넘기면 시간 초과 패배
    /* html에 적힌 "한 수 15초" 안내를 온라인 시간에 맞게. 온라인 시간이 이미 적힌 줄은 그대로 */
    (function () {
        var sm = document.querySelector(".om-on-head small");
        if (sm) sm.textContent = T("한 수 " + ONLINE_LIMIT + "초 · 렌주룰", ONLINE_LIMIT + "s per move · Renju");
        document.querySelectorAll("details li").forEach(function (li) {
            if (/15\s*(초|s\b|sec)/.test(li.textContent) && !/온라인|online/i.test(li.textContent) && !li.dataset.limitFixed) {
                li.dataset.limitFixed = "1";
                li.insertAdjacentHTML("beforeend", T(" (온라인 대결은 <b>" + ONLINE_LIMIT + "초</b>)", " (online: <b>" + ONLINE_LIMIT + "s</b>)"));
            }
        });
    })();
    var timerId = 0, turnEnd = 0, lastTick = 0, timerMine = true;
    var mode = "ai";                           // "ai" 컴퓨터와 / "online" 온라인 대결
    var ON = null;                             // 온라인 방 정보 {code, token, ver, ...}
    var onlineRecord = load("omokOnlineRecord.v1", { w: 0, l: 0, d: 0 });
    /* 2026-12-27 14:25: 온라인 전적은 한 판에 한 번만 — 끝난 뒤 새로고침하면 또 세던 것. 마지막으로 센 판을 이 기기에 기억 */
    function countOnline(me, games, kind) {
        var id = me.code + ":" + String(me.token).slice(0, 8) + ":" + games;
        if (load("omokOnlineDone.v1", "") === id) return;
        save("omokOnlineDone.v1", id);
        onlineRecord = load("omokOnlineRecord.v1", onlineRecord); onlineRecord[kind]++;
        save("omokOnlineRecord.v1", onlineRecord);
        showRecord();
    }

    /* ---------- 화면 요소 ---------- */
    var $ = function (id) { return document.getElementById(id); };
    var canvas = $("omBoard"), ctx = canvas.getContext("2d"), box = $("omBoardBox");
    var elStatus = $("omStatus"), elHint = $("omHint"), elNote = $("omNote");
    var elResult = $("omResult"), elResultTitle = $("omResultTitle"), elResultSub = $("omResultSub");
    var btnUndo = $("omUndo"), btnSound = $("omSound"), chkForbid = $("omShowForbid"), btnStart = $("omStart");
    var elTimer = $("omTimer"), elTimerNum = $("omTimerNum"), elTimerRing = $("omTimerRing");
    var RING = 2 * Math.PI * 19;
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

    /* ======================= 소리 (Web Audio로 직접 만듦) ======================= */
    var actx = null, noiseBuf = null;
    function audio() {
        if (muted) return null;
        try {
            if (!actx) {
                var AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                actx = new AC();
                noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.08), actx.sampleRate);
                var d = noiseBuf.getChannelData(0);
                for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
            }
            if (actx.state === "suspended") actx.resume();
            return actx;
        } catch (e) { return null; }
    }
    /* 나무판에 돌 놓는 "딱" 소리 */
    function sndStone(isAi) {
        var a = audio(); if (!a) return;
        var t = a.currentTime;
        var src = a.createBufferSource(); src.buffer = noiseBuf;
        var bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = isAi ? 1500 : 1900; bp.Q.value = 1.6;
        var g = a.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        src.connect(bp); bp.connect(g); g.connect(a.destination); src.start(t);
        var o = a.createOscillator(); o.type = "sine";
        o.frequency.setValueAtTime(isAi ? 260 : 300, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.09);
        var g2 = a.createGain(); g2.gain.setValueAtTime(0.35, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        o.connect(g2); g2.connect(a.destination); o.start(t); o.stop(t + 0.12);
    }
    function tones(list, type, vol) {
        var a = audio(); if (!a) return;
        var t = a.currentTime + 0.05;
        list.forEach(function (n) {
            var o = a.createOscillator(); o.type = type || "triangle"; o.frequency.value = n[0];
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t + n[1]);
            g.gain.exponentialRampToValueAtTime(vol || 0.22, t + n[1] + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + n[2]);
            o.connect(g); g.connect(a.destination); o.start(t + n[1]); o.stop(t + n[1] + n[2] + 0.05);
        });
    }
    function sndWin()  { tones([[523, 0, 0.18], [659, 0.13, 0.18], [784, 0.26, 0.18], [1047, 0.39, 0.45]]); }
    function sndLose() { tones([[392, 0, 0.25], [330, 0.2, 0.25], [262, 0.4, 0.5]], "sine", 0.2); }
    function sndBuzz() { tones([[140, 0, 0.16]], "square", 0.06); }
    /* 버튼 누를 때 "톡" (소리 꺼져 있으면 audio()가 null이라 안 남) */
    function sndClick() {
        var a = audio(); if (!a) return;
        var t = a.currentTime;
        var o = a.createOscillator(); o.type = "triangle";
        o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.05);
        var g = a.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.08);
    }
    function sndTick(last) { tones([[last ? 1320 : 990, 0, 0.07]], "sine", 0.12); }
    /* 2026-11-16: 시작 카운트다운 소리 — 높은 "삑" 대신 마림바처럼 통통 튀는 소리.
       5→1로 갈수록 음이 한 칸씩 올라가요 (솔·라·도·레·미). 음을 바꾸려면 COUNT_NOTES 숫자만 */
    var COUNT_NOTES = { 5: 392, 4: 440, 3: 523, 2: 587, 1: 659 };
    function marimba(freq, at, vol) {
        var a = audio(); if (!a) return;
        var t = a.currentTime + 0.03 + (at || 0), v = vol || 0.32;
        [[1, v, 0.32], [4, v * 0.28, 0.07]].forEach(function (h) {      // 기본음 + 나무 울림(4배음, 짧게)
            var o = a.createOscillator(); o.type = "sine"; o.frequency.value = freq * h[0];
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(h[1], t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + h[2]);
            o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + h[2] + 0.03);
        });
    }
    function sndCount(n) { marimba(COUNT_NOTES[n] || 659); }
    /* "시작!" — 도·미·솔·도 빠르게 올라가는 반짝 소리 */
    function sndGo() {
        marimba(784, 0, 0.26); marimba(988, 0.07, 0.26); marimba(1175, 0.14, 0.26); marimba(1568, 0.21, 0.3);
        tones([[1568, 0.21, 0.35], [2093, 0.28, 0.4]], "triangle", 0.07);
    }
    var fanfareAt = 0;
    /* 2026-11-17: 시작·종료 버튼 소리 — 높은 "삑" 대신 부드러운 마림바 두 음
       시작 = 도→솔 올라감, 종료 = 솔→도 내려감 */
    function sndStart() { marimba(523, 0, 0.28); marimba(784, 0.09, 0.3); }
    function sndExit()  { marimba(784, 0, 0.26); marimba(523, 0.1, 0.28); }

    /* ======================= 그리기 ======================= */
    var size = 0, dpr = 1, margin = 0, cell = 0, woodCanvas = null;

    /* 나무결 바탕 (크기가 바뀔 때만 새로 만듦) */
    function makeWood(px) {
        var c = document.createElement("canvas"); c.width = c.height = px;
        var g = c.getContext("2d");
        var grd = g.createLinearGradient(0, 0, px, px);
        grd.addColorStop(0, "#e7bd78"); grd.addColorStop(0.5, "#ddae63"); grd.addColorStop(1, "#d3a155");
        g.fillStyle = grd; g.fillRect(0, 0, px, px);
        var seed = 7;
        function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
        /* 결: 살짝 휘는 가로 줄 */
        for (var k = 0; k < 70; k++) {
            var y0 = rnd() * px, amp = 2 + rnd() * px * 0.012, freq = 0.5 + rnd() * 1.6, ph = rnd() * 6.28;
            g.beginPath();
            for (var x = 0; x <= px; x += px / 60) {
                var y = y0 + Math.sin(x / px * Math.PI * 2 * freq + ph) * amp;
                if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
            }
            g.strokeStyle = rnd() < 0.5 ? "rgba(140, 86, 30, " + (0.05 + rnd() * 0.08) + ")" : "rgba(255, 236, 190, " + (0.05 + rnd() * 0.07) + ")";
            g.lineWidth = (0.5 + rnd() * 2.2) * (px / 600);
            g.stroke();
        }
        /* 가장자리 살짝 어둡게 */
        var vg = g.createRadialGradient(px / 2, px / 2, px * 0.3, px / 2, px / 2, px * 0.75);
        vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(90, 50, 10, 0.22)");
        g.fillStyle = vg; g.fillRect(0, 0, px, px);
        return c;
    }

    function resize() {
        var r = box.getBoundingClientRect();
        var s = Math.round(r.width);
        if (!s) return;
        dpr = Math.min(window.devicePixelRatio || 1, 3);
        if (s !== size || canvas.width !== Math.round(s * dpr)) {
            size = s;
            canvas.width = canvas.height = Math.round(s * dpr);
            woodCanvas = makeWood(canvas.width);
        }
        margin = size / 15.5 * 0.75;
        cell = (size - margin * 2) / (N - 1);
        draw();
    }

    function px(i) { return margin + i * cell; }

    function drawStone(x, y, c, alpha, scale) {
        var cx = px(x), cy = px(y), r = cell * 0.46 * (scale || 1);
        ctx.save();
        ctx.globalAlpha = alpha == null ? 1 : alpha;
        if (alpha == null) {
            ctx.shadowColor = "rgba(40, 20, 0, 0.45)";
            ctx.shadowBlur = cell * 0.18; ctx.shadowOffsetX = cell * 0.05; ctx.shadowOffsetY = cell * 0.08;
        }
        var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
        if (c === 1) { g.addColorStop(0, "#6a6a6a"); g.addColorStop(0.45, "#222"); g.addColorStop(1, "#050505"); }
        else { g.addColorStop(0, "#ffffff"); g.addColorStop(0.6, "#f1eee8"); g.addColorStop(1, "#c9c3b6"); }
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
        ctx.restore();
    }

    function draw() {
        if (!size) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(woodCanvas, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        /* 줄 */
        ctx.strokeStyle = "rgba(55, 32, 10, 0.85)";
        ctx.lineWidth = Math.max(1, size / 600);
        ctx.beginPath();
        for (var i = 0; i < N; i++) {
            ctx.moveTo(px(0), px(i)); ctx.lineTo(px(N - 1), px(i));
            ctx.moveTo(px(i), px(0)); ctx.lineTo(px(i), px(N - 1));
        }
        ctx.stroke();
        ctx.lineWidth = Math.max(1.5, size / 300);
        ctx.strokeRect(px(0), px(0), cell * (N - 1), cell * (N - 1));
        /* 화점 */
        [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]].forEach(function (p) {
            ctx.beginPath(); ctx.arc(px(p[0]), px(p[1]), Math.max(2.2, cell * 0.11), 0, Math.PI * 2);
            ctx.fillStyle = "rgba(55, 32, 10, 0.9)"; ctx.fill();
        });

        /* 금수 표시 (사람이 흑이고 사람 차례일 때) */
        if (forbid && forbid.length && chkForbid.checked) {
            ctx.strokeStyle = "rgba(200, 40, 30, 0.85)"; ctx.lineWidth = Math.max(1.5, cell * 0.08);
            var d = cell * 0.18;
            forbid.forEach(function (p) {
                var cx = px(p[0]), cy = px(p[1]);
                ctx.beginPath(); ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d);
                ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d); ctx.stroke();
            });
        }

        /* 돌 */
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
            var v = board[y * N + x];
            if (!v) continue;
            if (dropAnim && dropAnim.x === x && dropAnim.y === y) {
                /* 2026-12-01: 컴퓨터 돌이 위에서 살짝 크게 내려앉는 모습 (DROP_MS) */
                var k = Math.min(1, (Date.now() - dropAnim.t0) / DROP_MS), e = 1 - Math.pow(1 - k, 3);
                if (k < 1) {
                    ctx.save();   // 퍼지는 고리
                    ctx.globalAlpha = 0.55 * (1 - k);
                    ctx.strokeStyle = v === 1 ? "#1b1b1b" : "#fffaf0"; ctx.lineWidth = Math.max(1.5, cell * 0.07);
                    ctx.beginPath(); ctx.arc(px(x), px(y), cell * (0.5 + 0.45 * k), 0, Math.PI * 2); ctx.stroke();
                    ctx.restore();
                }
                drawStone(x, y, v, k < 1 ? 0.45 + 0.55 * e : null, 1.35 - 0.35 * e);
                continue;
            }
            drawStone(x, y, v);
        }

        /* 마지막 수 표시 */
        if (history.length) {
            var last = history[history.length - 1];
            ctx.beginPath(); ctx.arc(px(last[0]), px(last[1]), cell * 0.12, 0, Math.PI * 2);
            ctx.fillStyle = "#e0402e"; ctx.fill();
        }

        /* 이긴 줄 */
        if (winCells) {
            ctx.strokeStyle = "#ffcc33"; ctx.lineWidth = Math.max(2, cell * 0.1);
            winCells.forEach(function (p) {
                ctx.beginPath(); ctx.arc(px(p[0]), px(p[1]), cell * 0.47, 0, Math.PI * 2); ctx.stroke();
            });
        }

        /* 미리보기 돌 (마우스 올림 / 폰에서 첫 번째 누름) */
        var g = preview || hover;
        if (g && canPlay() && !board[g[1] * N + g[0]]) {
            drawStone(g[0], g[1], human, preview ? 0.75 : 0.45);
            if (preview) {
                ctx.strokeStyle = "rgba(224, 64, 46, 0.9)"; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(px(g[0]), px(g[1]), cell * 0.5, 0, Math.PI * 2); ctx.stroke();
            }
        }
    }

    /* ======================= 게임 진행 ======================= */
    function canPlay() {
        if (mode === "online") return !!(ON && ON.status === "playing" && !ON.sending && started && !over && turn() === human);
        return started && !over && !thinking && turn() === human;
    }
    function turn() { return history.length % 2 === 0 ? 1 : 2; }

    function setStatus(text, cls) {
        elStatus.innerHTML = text;          // 돌 그림(<i>)이 들어가서 HTML로 넣음 (글은 모두 이 파일 안 문구)
        elStatus.className = "om-status" + (cls ? " " + cls : "");
    }
    function stoneName(c) { return c === 1 ? T("흑", "Black") : T("백", "White"); }
    /* "흑"·"백" 글자 바로 뒤에 작은 검은 돌·흰 돌 그림 */
    function stoneTag(c) { return stoneName(c) + '<i class="om-dot om-inline ' + (c === 1 ? "om-black" : "om-white") + '"></i>'; }

    function refreshForbid() {
        forbid = (human === 1 && !over && turn() === 1) ? E.forbiddenPoints(board) : [];
    }

    function newGame() {
        clearTimeout(aiTimer);
        board = new Int8Array(N * N);
        history = []; over = false; thinking = false; winCells = null; hover = null; preview = null; forbid = [];
        human = settings.color; ai = 3 - human; level = settings.level;
        pendingSettings = false; elNote.hidden = true;
        elResult.hidden = true;
        started = false;
        stopTimer(); timerShow("idle");
        btnStart.textContent = everStarted ? T("한 번 더", "Play again") : T("시작", "Start");
        syncButtons();
        setStatus((everStarted ? T("한 번 더 버튼을 누르세요 · ", "Press Play again · ") : T("시작 버튼을 누르세요 · ", "Press Start · ")) + LEVEL_NAME[level] + T(" · 내 돌 ", " · You: ") + stoneTag(human));
        updateUndo();
        draw();
    }

    /* 시작 버튼: 처음이면 시작, 두는 중이면 판을 비우고 다시 시작 */
    function startGame() {
        if (started) newGame();
        started = true; everStarted = true;
        btnStart.textContent = T("다시 시작", "Restart");
        /* 폰에서는 시작 버튼이 판 아래에 있어서, 판이 보이게 위로 올려 줌 */
        if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) {
            var row = document.querySelector(".om-statusrow");
            if (row && row.getBoundingClientRect().top < 0) row.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (ai === 1) aiMove(); else humanTurn("");
    }

    function humanTurn(prefix) {
        refreshForbid();
        setStatus((prefix || "") + T("내 차례예요 (", "Your turn (") + stoneTag(human) + ") · " + T(TIME_LIMIT + "초 안에 두세요", TIME_LIMIT + "s to move"));
        startTimer();
        updateUndo();
        draw();
    }

    /* ---------- 제한 시간 ---------- */
    function startTimer(ms, mine) {
        stopTimer();
        timerMine = mine !== false;
        turnEnd = Date.now() + (ms == null ? TIME_LIMIT * 1000 : ms);
        lastTick = TIME_LIMIT + 1;
        timerShow(timerMine ? "run" : "opp");
        timerId = setInterval(timerStep, 100);
        timerStep();
    }
    function stopTimer() { if (timerId) { clearInterval(timerId); timerId = 0; } }
    function timerStep() {
        var rem = Math.max(0, (turnEnd - Date.now()) / 1000);
        var sec = Math.min(TIME_LIMIT, Math.ceil(rem));
        elTimerNum.textContent = sec;
        elTimerRing.style.strokeDashoffset = (RING * (1 - Math.min(1, rem / TIME_LIMIT))).toFixed(2);
        elTimer.classList.toggle("warn", sec <= 5 && timerMine);
        if (timerMine && sec <= 5 && sec >= 1 && sec < lastTick) sndTick(sec === 1);
        lastTick = sec;
        if (rem <= 0) {
            stopTimer();
            if (mode === "online") { elTimerNum.textContent = "0"; return; }   // 온라인: 서버가 판정
            finish("timeout", null);
        }
    }
    /* idle: 시작 전 / run: 내 차례 / ai: 컴퓨터 차례 / end: 끝 */
    function timerShow(mode) {
        elTimer.className = "om-timer " + mode;
        elTimerRing.style.strokeDashoffset = mode === "run" ? "0" : (mode === "end" ? elTimerRing.style.strokeDashoffset : "0");
        if (mode === "idle") elTimerNum.textContent = TIME_LIMIT;
        if (mode === "ai") elTimerNum.textContent = "…";
    }

    function place(x, y, c) {
        board[y * N + x] = c;
        history.push([x, y, c]);
        sndStone(c === ai);
        var line = E.winLine(board, x, y);
        if (line) { finish(c === human ? "win" : "lose", line); return true; }
        if (history.length === N * N) { finish("draw", null); return true; }
        return false;
    }

    function humanMove(x, y) {
        if (!canPlay() || board[y * N + x]) return;
        if (human === 1 && E.isForbidden(board, x, y)) {
            sndBuzz();
            setStatus(T("금수 자리예요 (", "Forbidden move (") + E.forbiddenReason(board, x, y) + T("). 다른 곳에 두세요.", "). Play somewhere else."), "warn");
            preview = null; draw();
            return;
        }
        preview = null; hover = null; forbid = [];
        stopTimer();
        if (mode === "online") { onlineMove(x, y); return; }
        if (place(x, y, human)) return;
        aiMove();
    }

    /* 2026-12-01 사용자: "컴퓨터가 조금 더 느리게 두어서 더 잘 보이도록"
       AI_WAIT_MIN~AI_WAIT_MIN+AI_WAIT_RAND 밀리초 뒤에 두고(생각한 시간 포함), 돌은 DROP_MS 동안 내려앉음 */
    var AI_WAIT_MIN = 1600, AI_WAIT_RAND = 640, DROP_MS = 720;   /* 17:40 "2배 느리게" → 18:10 "20% 빠르게" (시간 ×0.8) */
    var dropAnim = null;
    function startDrop(x, y) {
        try { if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
        dropAnim = { x: x, y: y, t0: Date.now() };
        (function step() {
            if (!dropAnim) return;
            draw();
            if (Date.now() - dropAnim.t0 < DROP_MS) requestAnimationFrame(step); else { dropAnim = null; draw(); }
        })();
    }
    function aiMove() {
        thinking = true;
        stopTimer(); timerShow("ai");
        setStatus(T("컴퓨터 차례예요 (", "Computer's turn (") + stoneTag(ai) + T(") · 생각 중", ") · thinking"), "thinking");
        updateUndo();
        draw();
        var start = Date.now();
        aiTimer = setTimeout(function () {
            var m = E.chooseMove(board, ai, level);
            var wait = Math.max(0, AI_WAIT_MIN + Math.random() * AI_WAIT_RAND - (Date.now() - start));
            aiTimer = setTimeout(function () {
                thinking = false;
                if (!m) { finish("draw", null); return; }
                startDrop(m[0], m[1]);
                if (place(m[0], m[1], ai)) { updateUndo(); return; }
                humanTurn("");
            }, wait);
        }, 30);
    }

    function finish(kind, line) {
        over = true; thinking = false; winCells = line; forbid = []; preview = null; hover = null;
        stopTimer(); timerShow("end");
        if (kind === "timeout") elTimerNum.textContent = "0";
        btnStart.textContent = T("한 번 더", "Play again");
        var r = record[level] || (record[level] = { w: 0, l: 0, d: 0 });
        if (kind === "win") { r.w++; setStatus(T("이겼어요! 🎉", "You win! 🎉"), "win"); sndWin(); }
        else if (kind === "lose") { r.l++; setStatus(T("컴퓨터가 이겼어요", "The computer wins"), "lose"); sndLose(); }
        else if (kind === "timeout") { r.l++; setStatus(T("시간 초과! " + TIME_LIMIT + "초가 지나 졌어요", "Time's up! You lost after " + TIME_LIMIT + "s"), "lose"); sndLose(); }
        else { r.d++; setStatus(T("무승부예요", "It's a draw")); }
        save("omokRecord.v1", record);
        showRecord();
        updateUndo();
        draw();
        setTimeout(function () {
            if (!over) return;
            /* 2026-12-13: 컴퓨터 대결 결과 창 = 제목 + 난이도·수 + [판 보기] (다음 판은 아래 [한 번 더])
               이김 "승리! 🎉" / 짐·시간 초과 "패배 😭" / 비김 "무승부" */
            resultLook(true);
            elResultTitle.innerHTML = kind === "win" ? T("승리! 🎉", "Victory! 🎉")
                : kind === "draw" || (kind !== "lose" && kind !== "timeout") ? T("무승부", "Draw")
                : T("패배", "Defeat") + ' <span class="om-cry">😭</span>';
            elResultSub.textContent = T("난이도 ", "Level: ") + LEVEL_NAME[level] + " · " + history.length + T("수", " moves");   // 장기처럼 난이도·수
            elResultSub.hidden = false;
            elResult.hidden = false;
        }, 900);
    }

    /* 결과 창 모양: simple = 제목 + [판 보기]만 (컴퓨터 대결) / 아니면 제목·설명·버튼들 (온라인) */
    function resultLook(simple) {
        var card = elResult.querySelector(".om-result-card");
        if (card) card.classList.toggle("om-result-simple", simple);
        elResultSub.hidden = simple;
        var look = $("omLook"); if (look) look.hidden = !simple;
        if (mode !== "online") $("omAgain").hidden = simple;
    }

    function undo() {
        if (thinking || over) return;
        /* 컴퓨터의 마지막 수와 내 마지막 수를 함께 무름 */
        var removed = false;
        while (history.length) {
            var h = history.pop(); board[h[1] * N + h[0]] = 0;
            if (h[2] === human) { removed = true; break; }
        }
        if (!removed) return;
        preview = null; hover = null;
        refreshForbid();
        humanTurn(T("한 수 물렀어요 · ", "Move undone · "));
    }
    function updateUndo() {
        var mine = history.some(function (h) { return h[2] === human; });
        btnUndo.disabled = thinking || over || !mine;
    }

    function showRecord() {
        var rows = ["easy", "normal", "hard"].map(function (k) {
            var r = record[k] || { w: 0, l: 0, d: 0 };
            return "<span class=\"om-rec\"><b>" + LEVEL_NAME[k] + "</b> " + T(r.w + "승 " + r.l + "패" + (r.d ? " " + r.d + "무" : ""), r.w + "W " + r.l + "L" + (r.d ? " " + r.d + "D" : "")) + "</span>";
        });
        var o = onlineRecord;
        rows.push("<span class=\"om-rec\"><b>" + T("온라인", "Online") + "</b> " + T(o.w + "승 " + o.l + "패" + (o.d ? " " + o.d + "무" : ""), o.w + "W " + o.l + "L" + (o.d ? " " + o.d + "D" : "")) + "</span>");
        $("omRecord").innerHTML = T("내 전적 (이 기기)<br>", "My record (this device)<br>") + rows.join(" · ");
    }

    /* ======================= 온라인 대결 =======================
       서버: Cloudflare Worker (omok-online-worker.js) + D1
       - 방 만들기(코드 4자리, 링크 공유) / 코드로 입장 / 빠른 매칭
       - 상대 수는 /state 로 기다렸다 받음 (서버가 최대 20초 붙잡고 있다가 바뀌면 바로 대답)
       - 시간 초과·금수·승리는 서버가 최종 판정
       - 새로고침하거나 새 탭으로 다시 열어도 같은 방으로 돌아옴 (localStorage omokOnline.v1, 30분 — 2026-11-25)
       ========================================================= */
    var elOnBox = $("omOnlineBox"), elOnLobby = $("omOnLobby"), elOnWait = $("omOnWait"), elOnPlay = $("omOnPlay");
    var elOnErr = $("omOnErr"), elOnInfo = $("omOnInfo"), elWaitMsg = $("omWaitMsg"), elCodeBox = $("omCodeBox");
    var btnResign = $("omResign"), btnRematch = $("omRematch"), inCode = $("omCodeIn");
    /* 예전 omok.html이 브라우저에 남아 있어도 멈추지 않게 (없으면 보이지 않는 빈 버튼) */
    var btnStop = $("omStop") || document.createElement("button"),
        btnStop2 = $("omStop2") || document.createElement("button"),
        btnNewOpp = $("omNewOpp") || document.createElement("button");
    var SESSION_KEY = "omokOnline.v1";
    /* 2026-11-25: 두던 방을 이 기기에 기억해요 (localStorage). 폰에서 홈의 게임 카드를 다시 누르면 새 탭이 열려서,
       예전처럼 그 탭에만 기억하면(sessionStorage) 두던 방을 못 찾고 처음 화면이 나왔어요.
       30분 넘게 소식이 없던 방은 다시 들어가지 않아요 */
    var RESUME_MS = 30 * 60 * 1000;
    function sessSave(o) {
        o.t = Date.now();
        var v = JSON.stringify(o);
        try { localStorage.setItem(SESSION_KEY, v); } catch (e) {}
        try { sessionStorage.setItem(SESSION_KEY, v); } catch (e) {}
    }
    function sessLoad() {
        var v = null;
        try { v = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) {}
        if (!v) { try { v = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) {} }
        if (v && v.t && Date.now() - v.t > RESUME_MS) { sessDel(); return null; }
        return v;
    }
    function sessDel() {
        try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
        try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
    }
    function sessTouch(me) {                    // 두는 동안 20초마다 "아직 이 방에 있어요" 시각을 새로
        if (me.savedAt && Date.now() - me.savedAt < 20000) return;
        me.savedAt = Date.now();
        sessSave({ code: me.code, token: me.token, quick: me.quick });
    }

    function api(path, body, signal) {
        /* Content-Type을 안 붙이면 text/plain 요청이라 사전 확인(OPTIONS) 없이 바로 감 */
        return fetch(ONLINE_URL + path, { method: "POST", body: JSON.stringify(body || {}), signal: signal, cache: "no-store" })
            .then(function (r) { return r.json(); });
    }
    function onErr(msg) { elOnErr.textContent = msg || ""; elOnErr.hidden = !msg; }
    function netErrText() { return T("온라인 서버에 연결하지 못했어요. 잠시 뒤 다시 해 보세요.", "Couldn't reach the online server. Please try again shortly."); }
    function showView(v) {
        elOnLobby.hidden = v !== "lobby"; elOnWait.hidden = v !== "wait"; elOnPlay.hidden = v !== "play";
        /* 폰: 고르기·기다리기 동안은 온라인 안내를 판 위로 (한눈에 보이게) */
        var pre = v === "lobby" || v === "wait";
        var was = document.body.classList.contains("om-on-pre");
        document.body.classList.toggle("om-on-pre", pre);
        if (isPhone()) {
            if (pre && !was) window.scrollTo(0, 0);
            if (!pre && was) {                       // 대결 시작: 판이 보이게
                var row = document.querySelector(".om-statusrow");
                if (row) setTimeout(function () { row.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50);
            }
        }
    }
    function isPhone() { return !!(window.matchMedia && window.matchMedia("(max-width: 760px)").matches); }
    function setBusy(b) { [].forEach.call(elOnLobby.querySelectorAll("button, input"), function (el) { el.disabled = b; }); }

    function enterOnline() {
        stopTimer(); clearTimeout(aiTimer);
        mode = "online";
        TIME_LIMIT = ONLINE_LIMIT;
        document.body.classList.add("om-mode-online");
        elOnBox.hidden = false;
        resetBoard();
        showView("lobby"); onErr(""); setBusy(false);
        setStatus(T("온라인 대결 · 빠른 매칭이나 방 만들기를 고르세요", "Online · choose Quick match or Create a room"));
        timerShow("idle");
        draw();
    }
    function resetBoard() {
        board = new Int8Array(N * N);
        history = []; over = false; thinking = false; winCells = null; hover = null; preview = null; forbid = [];
        started = false; elResult.hidden = true;
    }
    function leaveOnline(silent) {
        if (ON) {
            if (ON.status === "playing" && ON.state) countOnline(ON, ON.state.games, "l");   // 두는 중에 나가면 기권패 (12-27)
            var b = JSON.stringify({ code: ON.code, token: ON.token });
            try { if (!(navigator.sendBeacon && navigator.sendBeacon(ONLINE_URL + "/leave", b))) api("/leave", { code: ON.code, token: ON.token }).catch(function () {}); } catch (e) {}
            if (ON.abort) ON.abort.abort();
        }
        ON = null;
        sessDel();
        if (!silent) {
            mode = "ai"; TIME_LIMIT = AI_LIMIT; document.body.classList.remove("om-mode-online", "om-on-pre"); elOnBox.hidden = true;
            $("omAgain").textContent = T("한 판 더", "Play again"); $("omAgain").hidden = false; btnStop2.hidden = true;
            newGame();
        }
    }
    function backToLobby(msg) {
        if (ON && ON.abort) ON.abort.abort();
        ON = null;
        sessDel();
        enterOnline();
        if (msg) onErr(msg);
    }

    /* 방 만들기 / 빠른 매칭 / 코드로 입장 */
    function begin(path, body) {
        audio(); onErr(""); setBusy(true);
        api(path, body).then(function (res) {
            setBusy(false);
            if (res.error) {
                onErr(res.error === "noroom" ? T("그런 방이 없어요. 코드를 다시 확인해 주세요.", "No room with that code. Please check it.")
                    : res.error === "full" ? T("이미 대결이 시작된 방이에요.", "That room is already playing.")
                    : res.error === "badcode" ? T("방 코드 4자리를 넣어 주세요.", "Please enter the 4-character room code.")
                    : netErrText());
                return;
            }
            ON = { code: res.code, token: res.token, ver: 0, status: "waiting", quick: !!res.quick || path === "/quick", gameKey: "", via: path };
            sessSave({ code: ON.code, token: ON.token, quick: ON.quick }); ON.savedAt = Date.now();
            showWaiting();
            poll();
        }).catch(function () { setBusy(false); onErr(netErrText()); });
    }
    function showWaiting() {
        showView("wait");
        resetBoard(); draw();
        timerShow("idle");
        $("omCodeShow").textContent = ON.code;
        elCodeBox.hidden = ON.quick;
        elWaitMsg.textContent = ON.quick ? T("상대를 찾는 중이에요…", "Looking for an opponent…")
                                         : T("친구에게 방 코드나 링크를 보내 주세요. 들어오면 바로 시작해요.", "Send the room code or link to a friend. The game starts when they join.");
        setStatus(ON.quick ? T("빠른 매칭 · 상대를 찾는 중", "Quick match · finding an opponent") : T("방 ", "Room ") + ON.code + T(" · 상대를 기다리는 중", " · waiting for your opponent"), "thinking");
    }

    /* 상태 받기 (끊기면 2초 뒤 다시) */
    function poll() {
        var me = ON; if (!me) return;
        if (me.abort) me.abort.abort();
        var ctl = window.AbortController ? new AbortController() : null;
        me.abort = ctl;
        api("/state", { code: me.code, token: me.token, ver: me.ver, cver: me.cver || 0, cid: me.cid || 0 }, ctl && ctl.signal).then(function (s) {
            if (ON !== me) return;
            /* 기억해 둔 방으로 다시 들어왔는데 방이 없거나 이미 끝나고 둘 중 하나가 나갔으면 → 조용히 컴퓨터와 두기로 */
            if (me.resumedFrom && !me.state && (s.error === "noroom" || s.error === "notyou" ||
                    (s.status === "over" && (s.meDeclined || s.oppLeft || s.oppDeclined)))) { sessDel(); ON = null; leaveOnline(false); return; }
            if (s.error === "noroom" || s.error === "notyou") { backToLobby(T("방이 사라졌어요. 다시 시작해 주세요.", "The room is gone. Please start again.")); return; }
            if (s.error) throw new Error(s.error);
            me.netFail = 0; onErr("");
            sessTouch(me);
            chatSync(s);
            if (!(me.sending && s.ver <= me.ver)) applyState(s);   // 내 수를 보내는 중에 온 옛 판(대화만 새것)은 그리지 않음 (12-27)
            setTimeout(function () { if (ON === me) poll(); }, 30);
        }).catch(function (e) {
            if (ON !== me || (e && e.name === "AbortError")) return;
            me.netFail = (me.netFail || 0) + 1;
            if (me.netFail >= 2) onErr(T("연결이 불안정해요. 다시 연결하는 중…", "Connection is unstable. Reconnecting…"));
            setTimeout(function () { if (ON === me) poll(); }, 2000);
        });
    }

    /* ===== 입장 팡파레 (2026-11-15) ===== */
    function sndFanfare() {
        fanfareAt = Date.now();
        tones([[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1047, 0.33, 0.28],
               [784, 0.62, 0.11], [1047, 0.74, 0.5]], "triangle", 0.22);
        tones([[262, 0.33, 0.28], [392, 0.74, 0.5]], "sine", 0.12);
    }
    function celebrateJoin(via) {
        var msg = via === "/join" ? T("🎉 방에 들어왔어요! 함께 두어요", "🎉 You're in! Let's play")
                : via === "/quick" ? T("🎉 상대를 찾았어요!", "🎉 Opponent found!")
                : T("🎉 친구가 들어왔어요!", "🎉 Your friend joined!");
        sndFanfare();
        /* 링크로 바로 들어오면 브라우저가 소리를 막을 수 있어요 → 처음 화면을 누를 때 한 번 더 */
        if (actx && actx.state !== "running") {
            var once = function () { document.removeEventListener("pointerdown", once, true); if (Date.now() - t0 < 6000) sndFanfare(); };
            var t0 = Date.now();
            document.addEventListener("pointerdown", once, true);
        }
        var box = $("omBoardBox");
        var old = box.querySelector(".om-join-banner"); if (old) old.remove();
        var el = document.createElement("div");
        el.className = "om-join-banner";
        el.setAttribute("role", "status");
        var html = '<p>' + msg + '</p>';
        var colors = ["#ff5e8a", "#ffd166", "#7bdcb5", "#8ab4ff", "#c79bff", "#ff9f6b"];
        for (var i = 0; i < 26; i++) {
            html += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + colors[i % colors.length] +
                    ';animation-delay:' + (Math.random() * 0.5).toFixed(2) + 's;animation-duration:' + (1.4 + Math.random() * 0.9).toFixed(2) + 's"></i>';
        }
        el.innerHTML = html;
        box.appendChild(el);
        setTimeout(function () { el.classList.add("out"); }, 2400);
        setTimeout(function () { el.remove(); }, 2900);
    }

    /* ===== 시작 카운트다운 (2026-11-15) ===== */
    function showCountdown(s) {
        var me = ON;
        if (me.cdKey === me.gameKey) return;                 // 이미 세는 중
        me.cdKey = me.gameKey;
        me.cdUntil = Date.now() + s.startIn;
        over = false; winCells = null; forbid = [];
        timerShow("idle");
        var first = s.you === 1 ? T("내가 흑 ● 이라 먼저 둬요", "You're black ● — you go first")
                                : T("상대가 흑 ● 이라 먼저 둬요 · 나는 백 ○", "Opponent is black ● and goes first · you're white ○");
        setStatus(T("곧 시작해요 · ", "Starting soon · ") + first, "thinking");
        var box = $("omBoardBox");
        var old = box.querySelector(".om-countdown"); if (old) old.remove();
        var el = document.createElement("div");
        el.className = "om-countdown";
        el.innerHTML = '<b></b><small>' + first + '</small>';
        box.appendChild(el);
        var num = el.querySelector("b"), last = -1;
        (function tick() {
            if (ON !== me || me.cdKey !== me.gameKey) { el.remove(); return; }
            var left = me.cdUntil - Date.now();
            var n = Math.ceil(left / 1000);
            if (left <= 0) {
                num.textContent = T("시작!", "Go!"); num.className = "go"; sndGo();
                setTimeout(function () { el.classList.add("out"); }, 450);
                setTimeout(function () { el.remove(); }, 800);
                me.cdUntil = 0;
                var st = me.state;
                if (st && st.status === "playing" && st.moves.length === 0) {
                    var s2 = {}; for (var k in st) s2[k] = st[k];
                    s2.startIn = 0; s2.left = TIME_LIMIT * 1000; s2._go = true;
                    applyState(s2);
                }
                return;
            }
            if (n !== last) {
                last = n; num.textContent = n; num.className = ""; void num.offsetWidth; num.className = "pop";
                if (Date.now() - fanfareAt > 1300) sndCount(n);   // 입장 팡파레가 울리는 중이면 첫 숫자는 조용히
            }
            setTimeout(tick, 100);
        })();
    }

    function applyState(s) {
        if (!ON || !s || s.ver < ON.ver) return;
        var wasWaiting = ON.status === "waiting";
        if (s.limit) TIME_LIMIT = Math.round(s.limit / 1000);       // 서버가 정한 온라인 제한 시간 (새 서버 30초, 예전 서버 20초)
        ON.ver = s.ver; ON.status = s.status; ON.state = s;
        if (s.status === "waiting") { showWaiting(); return; }

        showView("play");
        /* 2026-11-15: 상대가 들어와 첫 판이 시작되면 팡파레 + 축하 띠 (새로고침으로 돌아온 경우는 빼고) */
        if (wasWaiting && !ON.resumed && !ON.joinCelebrated && s.status === "playing" && s.games === 1) {
            ON.joinCelebrated = true;
            celebrateJoin(ON.via);
        }
        ON.resumed = false;
        handleUndoNote(s);
        human = s.you; ai = 3 - human;
        var gameKey = ON.code + ":" + s.games;
        var newGameStarted = ON.gameKey !== gameKey;
        if (newGameStarted) { ON.gameKey = gameKey; ON.recorded = false; elResult.hidden = true; }

        /* 판 다시 맞추기 (상대 새 수면 소리) */
        var prevLen = newGameStarted ? 0 : history.length;
        var oppNew = false;
        board = new Int8Array(N * N); history = [];
        s.moves.forEach(function (m, i) {
            var c = i % 2 === 0 ? 1 : 2;
            board[m[1] * N + m[0]] = c; history.push([m[0], m[1], c]);
            if (i >= prevLen && c !== human) oppNew = true;
        });
        if (oppNew) sndStone(true);
        if (newGameStarted && s.status === "playing" && !(s.startIn > 400 && s.moves.length === 0)) sndClick();   // 카운트다운이 있으면 "톡" 생략
        started = true; thinking = false; preview = null;

        if (s.status === "over") { hideUndo(); onlineFinish(s); updateOnlinePanel(s); draw(); return; }

        /* 2026-11-15: 시작 전 카운트다운 (상대가 들어오면 5초, 한 판 더는 1.5초) */
        if (s.status === "playing" && s.startIn > 400 && s.moves.length === 0) { showCountdown(s); updateOnlinePanel(s); draw(); return; }

        over = false; winCells = null;
        /* 2026-11-16 무르기 요청 중: 시계 멈추고 요청/대답 화면 */
        if (s.status === "playing" && s.undoReq) { showUndo(s); updateOnlinePanel(s); draw(); return; }
        hideUndo();
        if (s.toMove === human) {
            refreshForbid();
            startTimer(s.left, true);
            setStatus((s.startIn > 300 || s._go ? T("시작! ", "Go! ") : "") + T("내 차례예요 (", "Your turn (") + stoneTag(human) + ") · " + T(TIME_LIMIT + "초 안에 두세요", TIME_LIMIT + "s to move"));
        } else {
            forbid = [];
            startTimer(s.left, false);
            setStatus(T("상대 차례예요 (", "Opponent's turn (") + stoneTag(ai) + ")" + (s.oppHere ? "" : T(" · 상대 연결 확인 중", " · checking opponent")), "thinking");
        }
        updateOnlinePanel(s);
        draw();
    }

    function updateOnlinePanel(s) {
        paintUndo(s);
        var opp = s.oppLeft ? T("나감", "left") : s.oppDeclined ? T("그만함", "done") : (s.oppHere ? T("접속 중", "online") : T("연결 끊김?", "offline?"));
        elOnInfo.innerHTML = T("방 ", "Room ") + "<b>" + s.code + "</b> · " + T("나 ", "Me ") + stoneTag(s.you) +
            " · " + T("상대 ", "Opponent ") + '<span class="om-opp ' + (s.oppHere && !s.oppLeft ? "on" : "off") + '">' + opp + "</span>";
        var playing = s.status === "playing";
        var ended = !playing && (s.oppLeft || s.oppDeclined || s.meDeclined);   // 이 방에서 더 둘 수 없음
        btnResign.hidden = !playing;
        btnRematch.hidden = playing || s.meDeclined;
        btnStop.hidden = playing || ended;                 // 그만할래요
        btnNewOpp.hidden = !ended;                         // 새 대결 찾기
        btnStop.classList.toggle("om-stop-hot", !playing && !!s.rematchOpp && !s.rematchMe);
        $("omAgain").hidden = ended;
        btnStop2.hidden = ended;
        if (ended) elResult.hidden = true;
        if (!playing) {
            btnRematch.disabled = s.oppLeft || s.oppDeclined || s.rematchMe;
            btnRematch.textContent = s.oppLeft ? T("상대가 나갔어요", "Opponent left")
                : s.oppDeclined ? T("상대가 그만하기로 했어요", "Opponent has stopped")
                : s.rematchMe ? T("상대를 기다리는 중…", "Waiting for opponent…")
                : s.rematchOpp ? T("한 판 더! (상대가 원해요)", "Rematch! (opponent wants one)")
                : T("한 판 더 (흑백 바꿔서)", "Rematch (swap colors)");
            btnRematch.classList.toggle("om-primary", !!s.rematchOpp && !s.rematchMe && !s.oppLeft && !s.oppDeclined);
            if (s.meDeclined) setStatus(T("그만하기로 했어요 · 새 대결을 찾거나 컴퓨터와 둘 수 있어요", "You stopped · find a new game or play the computer"));
            else if (s.oppDeclined) setStatus(T("상대가 그만하기로 했어요 👋", "Your opponent doesn't want a rematch 👋"));
        }
    }

    function onlineMove(x, y) {
        var me = ON; if (!me) return;
        if (me.state && me.state.undoReq) { preview = null; draw(); onErr(T("무르기 대답을 기다리는 중이에요", "Waiting for the undo answer")); return; }
        if (me.cdUntil && Date.now() < me.cdUntil) { preview = null; draw(); onErr(T("곧 시작해요! 숫자가 끝나면 두세요", "Starting soon! Wait for the countdown")); return; }
        /* 먼저 내 화면에 놓고 서버에 보냄 */
        board[y * N + x] = human; history.push([x, y, human]);
        sndStone(false);
        me.sending = true;
        setStatus(T("보내는 중", "Sending"), "thinking");
        startTimer(TIME_LIMIT * 1000, false);
        draw();
        api("/move", { code: me.code, token: me.token, x: x, y: y }).then(function (res) {
            if (ON !== me) return;
            me.sending = false;
            if (res.error && res.error !== "busy") {
                if (res.error === "forbidden") sndBuzz();
                onErr(res.error === "forbidden" ? T("금수 자리라서 둘 수 없어요.", "That's a forbidden point.")
                    : res.error === "notyourturn" ? T("지금은 상대 차례예요.", "It's your opponent's turn.")
                    : res.error === "notplaying" ? "" : T("그 자리에 둘 수 없어요.", "You can't play there."));
            }
            if (res.state) applyState(res.state);
            poll();
        }).catch(function () {
            if (ON !== me) return;
            me.sending = false;
            onErr(netErrText());
            poll();                                   // 서버 상태로 다시 맞춤
        });
    }

    function onlineFinish(s) {
        over = true; forbid = []; preview = null; hover = null;
        stopTimer(); timerShow("end");
        var last = history[history.length - 1];
        winCells = (s.reason === "five" && last) ? E.winLine(board, last[0], last[1]) : null;
        var iWin = s.winner === human, draw0 = s.winner === 0;
        var msg, title;
        if (draw0) { msg = T("무승부예요", "It's a draw"); title = T("무승부", "Draw"); }
        else if (s.reason === "timeout") { msg = iWin ? T("상대 시간 초과! 이겼어요 🎉", "Opponent ran out of time! You win 🎉") : T("시간 초과로 졌어요", "You ran out of time"); title = iWin ? T("승리! 🎉", "Victory! 🎉") : T("시간 초과 ⏰", "Time's up ⏰"); }
        else if (s.reason === "resign") { msg = iWin ? T("상대가 기권했어요. 이겼어요 🎉", "Your opponent resigned. You win 🎉") : T("기권했어요", "You resigned"); title = iWin ? T("승리! 🎉", "Victory! 🎉") : T("기권", "Resigned"); }
        else if (s.reason === "left") { msg = iWin ? T("상대가 나갔어요. 이겼어요", "Your opponent left. You win") : T("나가서 졌어요", "You left the game"); title = iWin ? T("승리!", "Victory!") : T("패배", "Defeat"); }
        else { msg = iWin ? T("이겼어요! 🎉", "You win! 🎉") : T("상대가 이겼어요", "Your opponent wins"); title = iWin ? T("승리! 🎉", "Victory! 🎉") : T("패배", "Defeat"); }
        setStatus(msg, draw0 ? "" : (iWin ? "win" : "lose"));
        if (!ON.recorded) {
            ON.recorded = true;
            countOnline(ON, s.games, draw0 ? "d" : iWin ? "w" : "l");
            if (iWin) sndWin(); else if (!draw0) sndLose();
            var key = ON.gameKey;
            setTimeout(function () {
                var st = ON && ON.state;
                if (!ON || ON.gameKey !== key || ON.status !== "over" || (st && (st.oppLeft || st.oppDeclined || st.meDeclined))) return;
                resultLook(false);
                elResultTitle.textContent = title;
                elResultSub.innerHTML = T("온라인", "Online") + " · " + stoneTag(human) + " · " + history.length + T("수", " moves");
                $("omAgain").textContent = T("한 판 더", "Rematch");
                $("omAgain").hidden = false;
                btnStop2.hidden = false;
                elResult.hidden = false;
            }, 900);
        }
    }

    function onlineRematch() {
        var me = ON; if (!me || me.status !== "over") return;
        btnRematch.disabled = true;
        api("/rematch", { code: me.code, token: me.token }).then(function (res) {
            if (ON !== me) return;
            if (res.state) applyState(res.state);
        }).catch(function () { onErr(netErrText()); btnRematch.disabled = false; });
    }

    /* ======================= 온라인 무르기 (2026-11-16) =======================
       ↩ 무르기 요청 → 상대 화면에 [허락]/[거절] (10초 안에 대답 없으면 거절). 기다리는 동안 시계 멈춤
       허락하면 요청한 사람의 마지막 수까지 되돌리고 그 사람이 새 시간으로 다시 둬요. 한 판에 3번까지 (서버 UNDO_MAX)
       html은 안 고치고 여기서 버튼·창을 만들어요 */
    var btnUndoReq = document.createElement("button");
    btnUndoReq.type = "button"; btnUndoReq.className = "om-btn om-undo-req"; btnUndoReq.id = "omUndoReq"; btnUndoReq.hidden = true;
    btnResign.insertAdjacentElement("afterend", btnUndoReq);
    var elUndoAsk = document.createElement("div");
    elUndoAsk.className = "om-undo-ask"; elUndoAsk.hidden = true;
    elUndoAsk.innerHTML = '<div class="om-undo-card" role="alertdialog" aria-live="assertive"><p class="om-undo-t"></p><p class="om-undo-d"></p>' +
        '<div class="om-undo-b"><button type="button" class="om-btn om-primary" data-a="1">' + T("↩ 허락", "↩ Allow") + '</button>' +
        '<button type="button" class="om-btn om-stop" data-a="0">' + T("✋ 거절", "✋ Decline") + '</button></div>' +
        '<div class="om-undo-bar"><i></i></div></div>';
    $("omBoardBox").appendChild(elUndoAsk);
    var elUndoBar = elUndoAsk.querySelector(".om-undo-bar i");

    function undoErrText(e) {
        return e === "limit" ? T("이번 판의 무르기를 다 썼어요", "No undos left this game")
             : e === "nomove" ? T("아직 무를 수가 없어요", "Nothing to undo yet")
             : e === "pending" ? T("이미 무르기 요청 중이에요", "An undo request is already pending")
             : e === "notstarted" ? T("시작한 뒤에 쓸 수 있어요", "Wait until the game starts")
             : e === "path" ? T("무르기는 서버를 새로 붙여넣은 뒤에 쓸 수 있어요", "Undo needs the updated server")
             : e === "nopending" ? "" : T("무르기를 하지 못했어요", "Couldn't undo");
    }
    btnUndoReq.addEventListener("click", function () {
        sndClick();
        var me = ON; if (!me || !me.state) return;
        btnUndoReq.disabled = true;
        api("/undo", { code: me.code, token: me.token }).then(function (res) {
            if (ON !== me) return;
            if (res.error && res.error !== "busy") onErr(undoErrText(res.error));
            if (res.state) applyState(res.state); else paintUndo(me.state);
        }).catch(function () { if (ON === me) { onErr(netErrText()); paintUndo(me.state); } });
    });
    elUndoAsk.addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest("button[data-a]"); if (!b) return;
        sndClick();
        var me = ON; if (!me) return;
        elUndoAsk.hidden = true;
        api("/undoreply", { code: me.code, token: me.token, accept: b.getAttribute("data-a") === "1" }).then(function (res) {
            if (ON !== me) return;
            if (res.error && res.error !== "busy") { var t = undoErrText(res.error); if (t) onErr(t); }
            if (res.state) applyState(res.state);
        }).catch(function () { if (ON === me) onErr(netErrText()); });
    });

    function paintUndo(s) {
        var playing = s && s.status === "playing";
        btnUndoReq.hidden = !playing || typeof s.undoLeft !== "number";      // 예전 서버면 숨김
        if (btnUndoReq.hidden) return;
        var mine = s.moves.some(function (m, i) { return (i % 2 === 0 ? 1 : 2) === s.you; });
        btnUndoReq.disabled = !mine || !!s.undoReq || s.undoLeft <= 0 || s.startIn > 300 || (ON && ON.cdUntil > Date.now());
        btnUndoReq.textContent = s.undoReq === "me" ? T("↩ 무르기 요청 중…", "↩ Undo requested…")
            : T("↩ 무르기 요청", "↩ Ask to undo") + " (" + T(s.undoLeft + "번 남음", s.undoLeft + " left") + ")";
    }
    function showUndo(s) {
        stopTimer(); timerShow("idle"); elTimerNum.textContent = "⏸";
        forbid = []; preview = null;
        var key = s.undoReq + ":" + s.games + ":" + s.moves.length;
        var fresh = ON.undoKey !== key; ON.undoKey = key;
        if (s.undoReq === "opp") {
            elUndoAsk.querySelector(".om-undo-t").textContent = T("상대가 무르기를 요청했어요", "Your opponent asks to undo");
            elUndoAsk.querySelector(".om-undo-d").textContent = T("허락하면 상대의 마지막 수까지 되돌리고 상대가 다시 둬요", "If you allow, their last move is taken back and they play again");
            elUndoAsk.hidden = false;
            if (fresh) {
                sndChat();
                elUndoBar.style.transition = "none"; elUndoBar.style.width = (s.undoWait / 100) + "%";
                void elUndoBar.offsetWidth;
                elUndoBar.style.transition = "width " + s.undoWait + "ms linear"; elUndoBar.style.width = "0%";
            }
            setStatus(T("무르기 요청이 왔어요 · 허락할까요? (시계 멈춤)", "Undo request · allow it? (clock paused)"), "thinking");
        } else {
            elUndoAsk.hidden = true;
            setStatus(T("무르기 요청 중… 상대의 대답을 기다려요 (시계 멈춤)", "Undo requested… waiting for your opponent (clock paused)"), "thinking");
        }
    }
    function hideUndo() { elUndoAsk.hidden = true; if (ON) ON.undoKey = ""; }
    function flashBoard(msg) {
        var box = $("omBoardBox");
        var old = box.querySelector(".om-flash"); if (old) old.remove();
        var el = document.createElement("div");
        el.className = "om-flash"; el.textContent = msg; el.setAttribute("role", "status");
        box.appendChild(el);
        setTimeout(function () { el.classList.add("out"); }, 2000);
        setTimeout(function () { el.remove(); }, 2400);
    }
    function handleUndoNote(s) {
        var n = s.undoNote;
        if (!ON.undoInit) { ON.undoInit = true; ON.undoNoteT = n ? n.t : 0; return; }   // 들어오기 전 결과는 안 보여 줌
        if (!n || !n.t || ON.undoNoteT === n.t) return;
        ON.undoNoteT = n.t;
        var msg = n.mine
            ? (n.r === "ok" ? T("상대가 무르기를 허락했어요 ↩ 다시 두세요", "Undo allowed ↩ play again")
               : n.r === "no" ? T("상대가 무르기를 거절했어요", "Your opponent declined the undo")
               : T("상대가 대답하지 않아 무르기가 취소됐어요", "No answer — undo canceled"))
            : (n.r === "ok" ? T("무르기를 허락했어요 ↩", "You allowed the undo ↩")
               : n.r === "no" ? T("무르기를 거절했어요", "You declined the undo")
               : T("대답 시간이 지나 무르기를 거절했어요", "Time ran out — undo declined"));
        flashBoard(msg);
        if (n.r === "ok") sndClick(); else sndBuzz();
    }

    /* ======================= 온라인 대화 (2026-11-15) =======================
       - 두 사람만 보는 짧은 대화. 서버(/chat)가 하루 뒤 방과 함께 지워요
       - 방 코드(친구) 방: 자유 글 100자 + 이모지 / 빠른 매칭(모르는 사람): 아래 정해진 말만
       - 🔇 대화 끄기: 이 기기에서만 숨김 + 소리 안 남 (omokChatOff.v1). 다시 켜면 그동안 온 대화도 보여요
       - 상대 말이 오면 "톡" (소리 끄기 버튼을 따라감)
       - 화면은 이 js가 직접 만들어요 (omok.html은 고치지 않아도 됨)
       ========================================================= */
    /* 정해진 말 (번호 순서를 바꾸지 마세요: 서버는 번호 0~7만 받아요. 추가하려면 worker의 CHAT_PRESETS도 같이) */
    var CHAT_PRESETS = [
        T("안녕하세요 👋", "Hi 👋"),
        T("잘 부탁해요 🙂", "Have a good game 🙂"),
        T("좋은 수네요!", "Nice move!"),
        T("앗, 실수 😅", "Oops 😅"),
        T("음… 고민 중 🤔", "Hmm… thinking 🤔"),
        T("한 판 더?", "One more game?"),
        T("수고하셨어요 👍", "Good game 👍"),
        T("고마워요 😊", "Thank you 😊")
    ];
    var CHAT_EMOJI = ["😀", "😂", "👍", "👏", "😅", "🤔", "🎉", "😭"];
    var chatOff = !!load("omokChatOff.v1", false);
    var chatCode = "", chatUnread = 0, chatBusyUntil = 0;
    var elChat = document.createElement("div");
    elChat.className = "om-chat";
    elChat.hidden = true;
    elChat.innerHTML =
        '<div class="om-chat-head"><span>💬 ' + T("대화", "Chat") + '</span><button type="button" class="om-chat-off"></button></div>' +
        '<div class="om-chat-body">' +
            '<div class="om-chat-log" role="log" aria-live="polite" aria-label="' + T("대화 내용", "Messages") + '"></div>' +
            '<div class="om-chat-presets" aria-label="' + T("정해진 말", "Quick phrases") + '"></div>' +
            '<div class="om-chat-free">' +
                '<div class="om-chat-form"><input type="text" maxlength="100" autocomplete="off" enterkeyhint="send" placeholder="' + T("메시지 (100자까지)", "Message (up to 100 chars)") + '" aria-label="' + T("보낼 메시지", "Message") + '">' +
                '<button type="button" class="om-btn om-chat-send">' + T("보내기", "Send") + '</button></div>' +
                '<div class="om-chat-emo"></div>' +
            '</div>' +
            '<p class="om-chat-note"></p>' +
        '</div>' +
        '<p class="om-chat-offmsg" hidden>' + T("대화를 껐어요. 다시 켜면 그동안 온 대화도 볼 수 있어요.", "Chat is off. Turn it back on to see messages.") + '</p>';
    elOnPlay.appendChild(elChat);
    /* 2026-11-15: 폰에서는 대화창을 화면 아래에 붙여 늘 떠 있게 (판을 보면서 바로 대화). 접기/펴기 가능 (omokChatMin.v1) */
    var chatMinBtn = document.createElement("button");
    chatMinBtn.type = "button"; chatMinBtn.className = "om-chat-min";
    elChat.querySelector(".om-chat-head").insertBefore(chatMinBtn, elChat.querySelector(".om-chat-off"));
    var chatMin = !!load("omokChatMin.v1", false);
    var dockMq = window.matchMedia ? window.matchMedia("(max-width: 760px)") : { matches: false };
    function docked() { return elChat.classList.contains("om-chat-dock"); }
    function paintChatMin() {
        var min = docked() && chatMin;
        elChat.classList.toggle("is-min", min);
        chatMinBtn.hidden = !docked();
        chatMinBtn.textContent = min ? T("펴기 ▴", "Open ▴") + (chatUnread && !chatOff ? " (" + chatUnread + ")" : "") : T("접기 ▾", "Hide ▾");
        chatMinBtn.classList.toggle("has-new", min && chatUnread > 0 && !chatOff);
        syncDockPad();
    }
    function syncDockPad() {
        var v = docked() && !elChat.hidden ? (elChat.offsetHeight + 10) + "px" : "";
        if (document.body.style.paddingBottom !== v) document.body.style.paddingBottom = v;   // 판·버튼이 대화창에 가리지 않게 아래 여백
    }
    function placeChat() {
        if (dockMq.matches) { if (elChat.parentNode !== document.body) document.body.appendChild(elChat); elChat.classList.add("om-chat-dock"); }
        else { if (elChat.parentNode !== elOnPlay) elOnPlay.appendChild(elChat); elChat.classList.remove("om-chat-dock"); }
        paintChatMin();
    }
    if (dockMq.addEventListener) dockMq.addEventListener("change", placeChat); else if (dockMq.addListener) dockMq.addListener(placeChat);
    chatMinBtn.addEventListener("click", function () {
        sndClick();
        chatMin = !chatMin; if (!chatMin) chatUnread = chatOff ? chatUnread : 0;
        save("omokChatMin.v1", chatMin);
        paintChatMin();
        if (!chatMin) chatLog.scrollTop = chatLog.scrollHeight;
    });
    /* 대화창은 온라인 대결 화면에서만 (기다리는 중·컴퓨터와 둘 때는 숨김) */
    setInterval(function () {
        var st = ON && ON.state;
        var show = !!(st && st.status !== "waiting" && typeof st.cver === "number" && !elOnPlay.hidden && document.body.classList.contains("om-mode-online"));
        if (elChat.hidden === show) elChat.hidden = !show;
        syncDockPad();
    }, 300);
    var chatLog = elChat.querySelector(".om-chat-log"), chatIn = elChat.querySelector("input"),
        chatSendBtn = elChat.querySelector(".om-chat-send"), chatNote = elChat.querySelector(".om-chat-note"),
        chatOffBtn = elChat.querySelector(".om-chat-off"), chatBody = elChat.querySelector(".om-chat-body"),
        chatOffMsg = elChat.querySelector(".om-chat-offmsg"), chatFree = elChat.querySelector(".om-chat-free");
    CHAT_PRESETS.forEach(function (txt, i) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = txt;
        b.addEventListener("click", function () { sndClick(); sendChat({ p: i }); });
        elChat.querySelector(".om-chat-presets").appendChild(b);
    });
    CHAT_EMOJI.forEach(function (em) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = em; b.setAttribute("aria-label", em);
        b.addEventListener("click", function () {
            if (Array.from(chatIn.value).length + Array.from(em).length > 100) return;
            chatIn.value += em;
            if (!coarse) chatIn.focus();
        });
        elChat.querySelector(".om-chat-emo").appendChild(b);
    });
    /* 2026-11-25: PC에서 메시지 입력칸이 좁아서 — 입력칸을 한 줄 통째로 쓰고, 이모지·보내기는 그 아래 줄로 (모양은 css) */
    (function () { var f = elChat.querySelector(".om-chat-form"), e = elChat.querySelector(".om-chat-emo"); if (f && e) f.appendChild(e); })();

    function sndChat() { tones([[880, 0, 0.06], [1320, 0.07, 0.09]], "sine", 0.1); }
    function chatNoteSet(t, warn) { chatNote.textContent = t; chatNote.classList.toggle("warn", !!warn); }
    function chatDefaultNote() {
        chatNoteSet(ON && ON.quick ? T("모르는 상대와는 정해진 말만 보낼 수 있어요.", "With random opponents you can only send quick phrases.")
                                   : T("두 사람만 보여요 · 하루 뒤 지워져요", "Only you two can see this · deleted after a day"));
    }
    function paintChatOff() {
        chatOffBtn.textContent = chatOff ? "💬 " + T("대화 켜기", "Chat on") + (chatUnread ? " (" + chatUnread + ")" : "") : "🔇 " + T("대화 끄기", "Chat off");
        chatOffBtn.setAttribute("aria-pressed", chatOff ? "true" : "false");
        chatOffBtn.classList.toggle("has-new", chatOff && chatUnread > 0);
        chatBody.hidden = chatOff; chatOffMsg.hidden = !chatOff;
        if (!chatOff) chatLog.scrollTop = chatLog.scrollHeight;
        if (typeof paintChatMin === "function" && chatMinBtn) paintChatMin();
    }
    chatOffBtn.addEventListener("click", function () {
        sndClick();
        chatOff = !chatOff; chatUnread = 0;
        save("omokChatOff.v1", chatOff);
        paintChatOff();
    });
    function chatRow(m) {
        var row = document.createElement("div");
        row.className = "om-msg " + (m.mine ? "mine" : "theirs");
        var who = document.createElement("small");
        who.textContent = m.mine ? T("나", "Me") : T("상대", "Opponent");
        var b = document.createElement("span");
        b.textContent = (m.p !== null && m.p !== undefined) ? (CHAT_PRESETS[m.p] || "…") : (m.text || "");   // 글은 textContent로만 (안전)
        row.appendChild(who); row.appendChild(b);
        chatLog.appendChild(row);
        while (chatLog.children.length > 60) chatLog.removeChild(chatLog.firstChild);
    }
    /* 서버에서 온 대화 넣기 (/state, /chat 대답) */
    function chatReceive(me, list, quiet) {
        if (!list || !list.length) return;
        var gotNew = false;
        list.forEach(function (m) {
            if (m.id <= (me.cid || 0)) return;
            me.cid = m.id;
            chatRow(m);
            if (!m.mine) gotNew = true;
        });
        chatLog.scrollTop = chatLog.scrollHeight;
        if (gotNew && !quiet) {
            if (chatOff) { chatUnread++; paintChatOff(); }
            else { sndChat(); if (docked() && chatMin) { chatUnread++; paintChatMin(); } }
        }
    }
    function chatSync(s) {
        var me = ON; if (!me) return;
        if (typeof s.cver !== "number") { elChat.hidden = true; return; }    // 서버가 아직 예전 것(대화 없음)
        if (chatCode !== me.code) {                                          // 새 방: 대화 비우기
            chatCode = me.code; chatLog.innerHTML = ""; chatUnread = 0;
            chatFree.hidden = !!me.quick;
            chatDefaultNote(); paintChatOff();
        }
        me.cver = s.cver;
        var first = !me.chatLoaded; me.chatLoaded = true;
        chatReceive(me, s.chat, first);                                      // 들어오자마자 받은 예전 대화는 소리 없이
        elChat.hidden = s.status === "waiting";
    }
    function sendChat(payload) {
        var me = ON; if (!me) return;
        if (Date.now() < chatBusyUntil) return;
        if (payload.text !== undefined) {
            payload.text = payload.text.replace(/\s+/g, " ").trim();
            if (!payload.text) return;
        }
        chatBusyUntil = Date.now() + 1000;                                   // 1초에 1번
        payload.code = me.code; payload.token = me.token; payload.cid = me.cid || 0;
        chatSendBtn.disabled = true;
        setTimeout(function () { chatSendBtn.disabled = false; }, 1000);
        api("/chat", payload).then(function (res) {
            if (ON !== me) return;
            if (res.error) {
                chatNoteSet(res.error === "slow" ? T("조금 천천히 보내 주세요 🙂", "Please slow down a little 🙂")
                    : res.error === "presetonly" ? T("모르는 상대와는 정해진 말만 보낼 수 있어요.", "Only quick phrases with random opponents.")
                    : res.error === "nopartner" ? T("상대가 들어오면 대화할 수 있어요.", "You can chat once your opponent joins.")
                    : res.error === "path" ? T("대화 기능은 서버를 새로 붙여넣은 뒤에 쓸 수 있어요.", "Chat needs the updated server.")
                    : T("보내지 못했어요. 다시 해 보세요.", "Couldn't send. Please try again."), true);
                setTimeout(chatDefaultNote, 3000);
                return;
            }
            if (payload.text !== undefined) chatIn.value = "";
            chatReceive(me, res.chat, true);
        }).catch(function () {
            if (ON !== me) return;
            chatNoteSet(T("보내지 못했어요. 연결을 확인해 주세요.", "Couldn't send. Check your connection."), true);
            setTimeout(chatDefaultNote, 3000);
        });
    }
    chatSendBtn.addEventListener("click", function () { sndClick(); sendChat({ text: chatIn.value }); });
    chatIn.addEventListener("keydown", function (ev) {
        if (ev.key !== "Enter" || ev.isComposing || ev.keyCode === 229) return;   // 한글 조합 중 Enter는 무시
        ev.preventDefault();
        sendChat({ text: chatIn.value });
    });

    placeChat();
    $("omOnlineBtn").addEventListener("click", function () { sndClick(); enterOnline(); });
    $("omQuick").addEventListener("click", function () { sndClick(); begin("/quick"); });
    $("omCreate").addEventListener("click", function () { sndClick(); begin("/create"); });
    $("omJoin").addEventListener("click", function () { sndClick(); begin("/join", { code: inCode.value }); });
    inCode.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); $("omJoin").click(); } });
    inCode.addEventListener("input", function () { inCode.value = inCode.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4); });
    $("omCancel").addEventListener("click", function () { sndClick(); var q = ON; leaveOnline(true); if (q) enterOnline(); });
    $("omCopy").addEventListener("click", function () {
        sndClick();
        if (!ON) return;
        var link = roomLink(), text = inviteText() + "\n" + link;     // 카톡에 붙여넣으면 링크를 눌러 바로 입장
        var done = function () { $("omCopy").textContent = T("복사했어요 ✓", "Copied ✓"); setTimeout(function () { $("omCopy").textContent = T("링크 복사", "Copy link"); }, 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { prompt(T("이 링크를 복사하세요", "Copy this link"), link); });
        else prompt(T("이 링크를 복사하세요", "Copy this link"), link);
    });
    function roomLink() { return location.origin + location.pathname + "?room=" + (ON ? ON.code : ""); }
    function inviteText() { return T("🎮 오목 한 판 해요! 아래 링크를 누르면 바로 들어와요 (방 코드 ", "🎮 Let's play Omok! Tap the link to join (room code ") + (ON ? ON.code : "") + ")"; }
    /* 📤 보내기: 폰에서는 카톡 등 앱을 바로 고를 수 있어요 (navigator.share가 되는 브라우저만 버튼이 보여요) */
    if (navigator.share) {
        var shareBtn = document.createElement("button");
        shareBtn.type = "button"; shareBtn.className = "om-btn om-share"; shareBtn.id = "omShare";
        shareBtn.textContent = T("📤 카톡 등으로 보내기", "📤 Share (KakaoTalk etc.)");
        $("omCopy").insertAdjacentElement("afterend", shareBtn);
        shareBtn.addEventListener("click", function () {
            sndClick();
            if (!ON) return;
            navigator.share({ title: T("오목 한 판 해요!", "Let's play Omok!"), text: inviteText(), url: roomLink() }).catch(function () {});
        });
    }
    btnResign.addEventListener("click", function () {
        sndClick();
        var me = ON; if (!me || me.status !== "playing") return;
        if (!confirm(T("정말 기권할까요?", "Resign this game?"))) return;
        api("/resign", { code: me.code, token: me.token }).then(function (res) { if (ON === me && res.state) applyState(res.state); }).catch(function () { onErr(netErrText()); });
    });
    btnRematch.addEventListener("click", function () { sndClick(); onlineRematch(); });
    /* 그만할래요: 한 판 더를 하지 않기 (상대에게 알려 줌) */
    function onlineDecline() {
        var me = ON; if (!me || me.status !== "over") return;
        elResult.hidden = true;
        btnStop.disabled = true;
        api("/decline", { code: me.code, token: me.token }).then(function (res) {
            btnStop.disabled = false;
            if (ON === me && res.state) applyState(res.state);
        }).catch(function () { btnStop.disabled = false; onErr(netErrText()); });
    }
    btnStop.addEventListener("click", function () { sndClick(); onlineDecline(); });
    btnStop2.addEventListener("click", function () { sndClick(); onlineDecline(); });
    btnNewOpp.addEventListener("click", function () { sndClick(); leaveOnline(true); enterOnline(); });
    $("omBack").addEventListener("click", function () {
        sndClick();
        if (ON && ON.status === "playing" && !confirm(T("두는 중에 나가면 기권으로 져요. 나갈까요?", "Leaving now counts as resigning. Leave?"))) return;
        leaveOnline(false);
    });

    /* 주소에 ?room=ABCD 가 있으면 바로 그 방으로 / 새로고침이면 하던 방으로 */
    function autoOnline() {
        var saved = null;
        saved = sessLoad();
        var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search);
        if (saved && saved.code && saved.token && (!m || m[1].toUpperCase() === saved.code)) {
            enterOnline();
            ON = { code: saved.code, token: saved.token, ver: 0, status: "waiting", quick: !!saved.quick, gameKey: "", resumed: true, resumedFrom: true };
            showWaiting();
            poll();
            return;
        }
        if (m) { enterOnline(); inCode.value = m[1].toUpperCase(); begin("/join", { code: m[1] }); }
    }

    /* ======================= 입력 ======================= */
    function cellAt(ev) {
        var r = canvas.getBoundingClientRect();
        var x = Math.round((ev.clientX - r.left - margin) / cell);
        var y = Math.round((ev.clientY - r.top - margin) / cell);
        if (x < 0 || y < 0 || x >= N || y >= N) return null;
        return [x, y];
    }
    canvas.addEventListener("pointermove", function (ev) {
        if (ev.pointerType !== "mouse") return;
        var c = cellAt(ev);
        var same = (c && hover && c[0] === hover[0] && c[1] === hover[1]) || (!c && !hover);
        if (!same) { hover = c; draw(); }
    });
    canvas.addEventListener("pointerleave", function () { if (hover) { hover = null; draw(); } });
    canvas.addEventListener("pointerup", function (ev) {
        audio();                                     // 첫 누름에 소리 준비 (브라우저 정책)
        var c = cellAt(ev);
        if (!c || !canPlay() || board[c[1] * N + c[0]]) { if (preview) { preview = null; draw(); } return; }
        if (ev.pointerType === "mouse") { humanMove(c[0], c[1]); return; }
        /* 손가락: 첫 번째 누름 = 미리보기, 같은 자리 한 번 더 = 두기 */
        if (preview && preview[0] === c[0] && preview[1] === c[1]) { humanMove(c[0], c[1]); return; }
        preview = c;
        draw();
    });

    /* 설정 버튼 */
    function syncButtons() {
        [].forEach.call($("omLevel").children, function (b) { b.classList.toggle("on", b.dataset.v === settings.level); });
        [].forEach.call($("omColor").children, function (b) { b.classList.toggle("on", +b.dataset.v === settings.color); });
    }
    function changeSetting() {
        save("omokSettings.v1", settings);
        syncButtons();
        /* 아직 안 뒀거나 끝난 판이면 바로 새 게임, 두는 중이면 다음 판부터 */
        if (!started || over) newGame();
        else { pendingSettings = true; elNote.hidden = false; }
    }
    $("omLevel").addEventListener("click", function (ev) {
        var b = ev.target.closest("button"); if (!b) return;
        sndClick(); settings.level = b.dataset.v; changeSetting();
    });
    $("omColor").addEventListener("click", function (ev) {
        var b = ev.target.closest("button"); if (!b) return;
        sndClick(); settings.color = +b.dataset.v; changeSetting();
    });
    btnStart.addEventListener("click", function () { sndStart(); startGame(); });
    $("omAgain").addEventListener("click", function () {
        sndStart();
        if (mode === "online") { elResult.hidden = true; onlineRematch(); return; }
        newGame(); startGame();
    });
    btnUndo.addEventListener("click", function () { sndClick(); undo(); });
    /* 종료: 오목 창 닫기. 홈에서 새 창으로 연 경우만 닫힘 → 안 닫히면(주소로 직접 연 경우 등) 홈으로 */
    function exitOmok() {
        stopTimer(); clearTimeout(aiTimer);
        if (ON) leaveOnline(true);
        setTimeout(function () {
            window.close();
            setTimeout(function () { if (!window.closed) location.href = T("index.html", "index-en.html"); }, 250);
        }, 380);                                         // 종료 소리가 끝까지 들리게 조금 기다렸다 닫기
    }
    $("omExit").addEventListener("click", function () { sndExit(); exitOmok(); });

    /* 2026-11-16: 온라인 대결에도 종료 버튼 — 판이 끝났거나(이김·짐·그만할래요) 상대가 나갔으면 바로 나가고,
       두는 중이면 "기권으로 져요" 한 번 묻고 나가요. 대결 칸 아래 + 결과 창 두 곳 (html은 안 고치고 여기서 만듦) */
    function onlineExit() {
        sndExit();
        if (ON && ON.status === "playing" && !confirm(T("두는 중에 나가면 기권으로 져요. 종료할까요?", "Leaving now counts as resigning. Exit?"))) return;
        exitOmok();
    }
    var btnOnExit = document.createElement("button");
    btnOnExit.type = "button"; btnOnExit.className = "om-btn om-exit om-on-exit"; btnOnExit.id = "omOnExit";
    btnOnExit.textContent = T("✖ 종료", "✖ Exit");
    btnOnExit.title = T("오목 창 닫기", "Close Omok");
    btnOnExit.addEventListener("click", onlineExit);
    btnNewOpp.insertAdjacentElement("afterend", btnOnExit);
    var btnResultExit = document.createElement("button");
    btnResultExit.type = "button"; btnResultExit.className = "om-btn om-exit om-result-exit";
    btnResultExit.textContent = T("종료", "Exit");
    btnResultExit.addEventListener("click", onlineExit);
    btnStop2.insertAdjacentElement("afterend", btnResultExit);
    /* 2026-12-13: 결과 창 [판 보기] — 컴퓨터 대결 결과 창 (창을 닫고 판을 봄. 다음 판은 아래 [한 번 더]) */
    var btnLook = document.createElement("button");
    btnLook.type = "button"; btnLook.className = "om-btn om-look"; btnLook.id = "omLook"; btnLook.hidden = true;
    btnLook.textContent = T("판 보기", "View board");
    btnLook.addEventListener("click", function () { sndClick(); elResult.hidden = true; });
    $("omAgain").insertAdjacentElement("beforebegin", btnLook);
    function syncSound() {
        btnSound.classList.toggle("muted", muted);
        btnSound.setAttribute("aria-label", muted ? T("소리 켜기", "Sound on") : T("소리 끄기", "Sound off"));
        btnSound.title = muted ? T("소리 켜기", "Sound on") : T("소리 끄기", "Sound off");
    }
    btnSound.addEventListener("click", function () {
        muted = !muted; save("omokMuted.v1", muted); syncSound();
        if (!muted) sndStone(false);
    });
    chkForbid.addEventListener("change", draw);

    elHint.textContent = coarse
        ? T("한 번 누르면 미리보기, 같은 자리를 한 번 더 누르면 돌이 놓여요.", "Tap once to preview, tap the same spot again to place your stone.")
        : T("놓고 싶은 자리를 누르세요.", "Click where you want to place your stone.");

    window.addEventListener("resize", resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(box);

    syncSound();
    showRecord();
    newGame();
    resize();
    autoOnline();
})();
