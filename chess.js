window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* =========================================================
   체스 — 컴퓨터·온라인 대결 (chess.html / chess-en.html) — 2026-12-26
   - 창 구조·버튼·설정·온라인 대결은 장기(janggi.js)와 같아요. 규칙과 판 모양만 체스
   - 규칙·컴퓨터는 chess-engine.js (웹 워커로 따로 계산해서 화면이 안 멈춰요)
   - 내 편: 백(먼저 둠) / 흑(나중에 둠). 내 말은 늘 아래쪽에 보여요
   - 폰이 끝줄에 닿으면 말 고르는 창(#cPromo), 설정에서 "항상 퀸"도 가능
   - 무승부: 둘 수 없음(스테일메이트)·같은 모양 3번·50수·말 부족은 자동으로 판정
   - 기기에 기억: 하던 판 chessState.v1, 설정 chessSettings.v1, 기록 chessRecord.v1, 소리 chessMuted.v1
   - 온라인 서버는 ONLINE_URL (오목·장기와 같은 Worker, 주소 뒤에 /c/...)
   ========================================================= */
(function () {
    "use strict";
    var C = window.Chess;
    var $ = function (id) { return document.getElementById(id); };
    if (!C || !$("cBoard")) return;
    var EN = !!window.SITE_EN;

    function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
    function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ } }

    var ONLINE_URL = window.CHESS_ONLINE_URL || "https://omok-online.sumerboy.workers.dev";
    var mode = "ai", ON = null;                // "ai" 컴퓨터와 / "online" 온라인 대결
    var onlineMove = null, onlineCanMove = null, onlinePaint = null, onlineAgain = null, onlineRecordText = null, autoOnline = null;
    var LEVELS = { easy: T("쉬움", "Easy"), normal: T("보통", "Normal"), hard: T("어려움", "Hard") };
    var NAME = EN ? { 1: "King", 2: "Queen", 3: "Rook", 4: "Bishop", 5: "Knight", 6: "Pawn" }
                  : { 1: "킹", 2: "퀸", 3: "룩", 4: "비숍", 5: "나이트", 6: "폰" };
    var LET = { 1: "K", 2: "Q", 3: "R", 4: "B", 5: "N", 6: "P" };
    function pieceSvg(p) { return '<svg viewBox="0 0 45 45" aria-hidden="true"><use href="#cp-' + LET[Math.abs(p)] + '"/></svg>'; }

    /* ---------- 설정 · 기록 ---------- */
    var settings = load("chessSettings.v1", null) || {};
    settings = {
        side: settings.side === -1 ? -1 : 1,
        level: LEVELS[settings.level] ? settings.level : "normal",
        promo: settings.promo === "queen" ? "queen" : "ask",
        coord: settings.coord !== false
    };
    var record = load("chessRecord.v1", null) || {};
    var muted = !!load("chessMuted.v1", false);

    /* ---------- 소리 (Web Audio) ---------- */
    var actx = null, noiseBuf = null;
    function audio() {
        if (muted) return null;
        try {
            if (!actx) {
                var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
                actx = new AC();
                noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.25), actx.sampleRate);
                var d = noiseBuf.getChannelData(0);
                for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
            }
            if (actx.state === "suspended") actx.resume();
            return actx;
        } catch (e) { return null; }
    }
    function marimba(freq, at, vol, len) {
        var a = audio(); if (!a) return;
        var t = a.currentTime + 0.02 + (at || 0), v = vol || 0.24;
        [[1, v, len || 0.28], [4, v * 0.22, 0.06]].forEach(function (h) {
            var o = a.createOscillator(); o.type = "sine"; o.frequency.value = freq * h[0];
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(h[1], t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + h[2]);
            o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + h[2] + 0.03);
        });
    }
    /* 나무 말을 판에 "딱" 놓는 소리 */
    function sndPlace(cap) {
        var a = audio(); if (!a) return;
        var t = a.currentTime + 0.01;
        var src = a.createBufferSource(); src.buffer = noiseBuf;
        var bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = cap ? 1500 : 1900; bp.Q.value = 2.2;
        var g = a.createGain(); g.gain.setValueAtTime(cap ? 1.4 : 1.0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        src.connect(bp); bp.connect(g); g.connect(a.destination); src.start(t);
        var o = a.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(cap ? 220 : 300, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
        var g2 = a.createGain(); g2.gain.setValueAtTime(cap ? 0.35 : 0.22, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        o.connect(g2); g2.connect(a.destination); o.start(t); o.stop(t + 0.12);
    }
    function sndPick() { marimba(784, 0, 0.12, 0.08); }
    function sndCheck() { marimba(659, 0.05, 0.26, 0.2); marimba(988, 0.17, 0.28, 0.35); }
    function sndWin() { [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { marimba(f, i * 0.08, 0.24, 0.4); }); }
    function sndLose() { [494, 440, 392, 330].forEach(function (f, i) { marimba(f, i * 0.16, 0.22, 0.4); }); }
    function sndDraw() { marimba(587, 0, 0.22, 0.3); marimba(587, 0.18, 0.22, 0.4); }
    function sndBtn() { marimba(523, 0, 0.18, 0.12); marimba(784, 0.07, 0.18, 0.16); }

    /* ---------- 판 상태 ----------
       hist = 처음부터 둔 수 목록. 판(st)·잡은 말(caps)·모양 번호(keys)는 늘 hist에서 다시 만들어요 */
    var st, hist, caps, keys, over, selected, legalCache, thinking, lastMove, gameSide, gameLevel, started = false;
    var elBoard = $("cBoard"), elPieces = $("cPieces"), elMarks = $("cMarks");
    var cell = 60, margin = 14;

    function sideName(s) { return s > 0 ? T("백", "White") : T("흑", "Black"); }
    function isMine(p) { return p && (p > 0) === (gameSide > 0); }
    function iMoved() { return hist.length > (gameSide > 0 ? 0 : 1); }   // 내가 한 수라도 뒀나 (흑이면 백의 첫 수는 빼고)
    function moveCount() { return Math.ceil(hist.length / 2); }      // 체스는 백·흑 한 번씩을 1수로 세요
    function setGame(moves) {
        var g = C.replay(moves);
        hist = moves; st = g.st; caps = g.caps; keys = g.keys;
        var m = moves.length ? moves[moves.length - 1] : 0;
        lastMove = m ? [C.from(m), C.to(m)] : null;
    }
    /* 내 말이 늘 아래: 흑을 고르면 판을 180도 돌려 보여요 */
    function view(i) { return gameSide > 0 ? [C.X(i), C.Y(i)] : [7 - C.X(i), 7 - C.Y(i)]; }
    function fromView(vx, vy) { return gameSide > 0 ? C.I(vx, vy) : C.I(7 - vx, 7 - vy); }

    function newGame() {
        stopThinking(); hidePromo();
        gameSide = settings.side; gameLevel = settings.level;
        setGame([]); over = null; selected = -1;
        $("cResult").hidden = true;
        refreshLegal(); draw(); persist();
        showStart(false);
    }
    /* [▶ 시작] 판: 새 판이면 "준비됐어요", 하던 판이면 "이어서 두기" */
    function showStart(resume) {
        started = false;
        $("cStartTitle").textContent = resume ? T("하던 판이 있어요", "Game in progress") : T("준비됐어요", "Ready");
        $("cStartSub").textContent = T("내 편 ", "You: ") + sideName(gameSide) + (gameSide > 0 ? T(" (먼저)", " (first)") : T(" (나중)", " (second)")) +
            " · " + T("난이도 ", "Level: ") + LEVELS[gameLevel] + (resume ? "\n" + T(moveCount() + "수까지 뒀어요", "Move " + moveCount()) : "");
        $("cStartBtn").textContent = resume ? T("▶ 이어서 두기", "▶ Continue") : T("▶ 시작", "▶ Start");
        $("cStart").hidden = false;
        paintStatus();
    }
    function startGame() {
        if (started) return;
        started = true; $("cStart").hidden = true;
        sndBtn(); paintStatus();
        if (!over && st.side !== gameSide) computerTurn();
    }
    function persist() { save("chessState.v1", { moves: hist, over: !!over, side: gameSide, level: gameLevel }); }
    function restore() {
        var s = load("chessState.v1", null);
        if (!s || !Array.isArray(s.moves) || s.over) return false;
        /* 저장된 수가 모두 규칙에 맞는지 확인하며 다시 두기 (망가진 기록이면 새 판) */
        var t = C.initial();
        for (var i = 0; i < s.moves.length; i++) {
            if (C.legalMoves(t).indexOf(s.moves[i]) < 0) return false;
            C.makeMove(t, s.moves[i]);
        }
        setGame(s.moves); over = null; selected = -1;
        gameSide = s.side === -1 ? -1 : 1; gameLevel = LEVELS[s.level] ? s.level : "normal";
        return true;
    }

    /* ---------- 그리기 ---------- */
    function layout() {
        var w = Math.min($("cWrap").clientWidth || 560, 620), vh = window.innerHeight || 800;
        margin = w < 480 ? 7 : 14;
        cell = Math.max(32, Math.min(Math.floor((w - margin * 2) / 8), Math.floor((vh - 245) / 8.45), 74));
        elBoard.style.setProperty("--cell", cell + "px");
        elBoard.style.width = elBoard.style.height = (cell * 8 + margin * 2) + "px";
        drawSquares();
    }
    function drawSquares() {
        var s = "", W = cell * 8, f = cell < 50 ? 8 : 11;
        for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++)
            s += '<rect x="' + x * cell + '" y="' + y * cell + '" width="' + cell + '" height="' + cell + '" class="' + ((x + y) % 2 ? "c-sq-d" : "c-sq-l") + '"/>';
        if (settings.coord) for (var k = 0; k < 8; k++) {
            s += '<text x="2.5" y="' + (k * cell + f + 1) + '" font-size="' + f + '" class="' + (k % 2 ? "c-co-l" : "c-co-d") + '">' + (gameSide > 0 ? 8 - k : k + 1) + "</text>";
            s += '<text x="' + ((k + 1) * cell - 2.5) + '" y="' + (W - 3) + '" text-anchor="end" font-size="' + f + '" class="' + (k % 2 ? "c-co-d" : "c-co-l") + '">' + "abcdefgh"[gameSide > 0 ? k : 7 - k] + "</text>";
        }
        var el = $("cSquares");
        el.setAttribute("viewBox", "0 0 " + W + " " + W);
        el.style.left = el.style.top = margin + "px"; el.style.width = el.style.height = W + "px";
        el.innerHTML = s;
    }
    function pos(vx, vy) { return [margin + (vx + 0.5) * cell, margin + (vy + 0.5) * cell]; }
    function posOf(i) { var v = view(i); return pos(v[0], v[1]); }
    function sqMark(i, cls) { var p = posOf(i); return '<span class="c-hl ' + cls + '" style="left:' + p[0] + "px;top:" + p[1] + 'px"></span>'; }
    function pieceHtml(p, i, cls, tag, extra) {
        var xy = posOf(i), sz = Math.round(cell * 0.94);
        return "<" + tag + ' class="c-pc ' + (p > 0 ? "white" : "black") + cls + '" ' + (extra || "") + ' style="left:' + xy[0] + "px;top:" + xy[1] + "px;width:" + sz + "px;height:" + sz + 'px">' + pieceSvg(p) + "</" + tag + ">";
    }
    function draw() {
        layout();
        var html = "", b = st.b, checkK = (!(over && over.kind === "online" && !over.mate) && C.inCheck(st)) ? C.kingOf(b, st.side) : -1;
        for (var i = 0; i < 64; i++) {
            var p = b[i]; if (!p) continue;
            html += pieceHtml(p, i, (i === selected ? " sel" : "") + (i === checkK ? " checked" : ""), "button",
                'type="button" data-i="' + i + '" aria-label="' + sideName(p) + " " + NAME[Math.abs(p)] + " " + C.name(i) + '"');
        }
        elPieces.innerHTML = html;
        if (pendingSlide) { var ps = pendingSlide; pendingSlide = null; runSlide(ps); }
        var hl = "", marks = "";
        if (lastMove) hl += sqMark(lastMove[0], "last") + sqMark(lastMove[1], "last");
        if (checkK >= 0) hl += sqMark(checkK, "check");
        if (selected >= 0) {
            hl += sqMark(selected, "pick");
            var seen = {};
            legalCache.forEach(function (m) {
                var to = C.to(m);
                if (C.from(m) !== selected || seen[to]) return;
                seen[to] = 1;
                var xy = posOf(to), cap = b[to] || (Math.abs(b[selected]) === C.P && C.X(to) !== C.X(selected));
                marks += '<span class="c-dot' + (cap ? " cap" : "") + '" data-i="' + to + '" style="left:' + xy[0] + "px;top:" + xy[1] + 'px"></span>';
            });
        }
        $("cHl").innerHTML = hl;
        elMarks.innerHTML = marks;
        paintStatus();
    }
    function paintStatus() {
        if (mode === "online") { if (onlinePaint) onlinePaint(); return; }   // 온라인: 글은 온라인 부분이 씀
        var el = $("cStatus"), chk = !over && st.side === gameSide && C.inCheck(st), txt;
        if (over) txt = over.text;
        else if (!started) txt = T("[▶ 시작]을 누르면 시작해요", "Press [▶ Start] to begin");
        else if (thinking) txt = T("컴퓨터가 생각하는 중", "Computer is thinking");
        else if (st.side === gameSide) txt = (chk ? T("체크! 킹을 지키세요 · ", "Check! Protect your king · ") : "") + T("내 차례예요", "Your move") + " (" + sideName(gameSide) + ")";
        else txt = T("컴퓨터 차례", "Computer's move");
        el.textContent = txt;
        el.className = "c-status" + (thinking ? " think" : "") + (chk ? " danger" : "");
        $("cUndo").disabled = !started || !!thinking || !iMoved();
        $("cResign").disabled = !started || !!thinking || !!over || !iMoved();
    }

    /* ---------- 말이 미끄러져 가는 모습 (장기와 같은 빠르기) ---------- */
    var SLIDE_OPP = 750, SLIDE_ME = 260;
    var pendingSlide = null;
    function slideTime(byMe) {
        try { if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return 0; } catch (e) {}
        return byMe ? SLIDE_ME : SLIDE_OPP;
    }
    function glide(f, t, ms) {
        var btn = elPieces.querySelector('.c-pc[data-i="' + t + '"]');
        if (!btn || !btn.animate || !ms) return btn;
        var a = posOf(f), b = posOf(t), dx = a[0] - b[0], dy = a[1] - b[1];
        btn.style.zIndex = 3;
        var an = btn.animate([
            { translate: dx + "px " + dy + "px", scale: 1.08 },
            { translate: (dx * 0.5) + "px " + (dy * 0.5) + "px", scale: 1.12, offset: 0.5 },
            { translate: "0px 0px", scale: 1 }
        ], { duration: ms, easing: "cubic-bezier(.35,.05,.25,1)" });
        an.onfinish = an.oncancel = function () { btn.style.zIndex = ""; };
        return btn;
    }
    function runSlide(ps) {
        var f = C.from(ps.m), t = C.to(ps.m), btn = glide(f, t, ps.ms);
        if (!btn || !ps.ms) return;
        if (Math.abs(st.b[t]) === C.K && Math.abs(f - t) === 2) glide(t > f ? f + 3 : f - 4, (f + t) >> 1, ps.ms);   // 캐슬링: 룩도 같이
        if (ps.cap && ps.cap[0]) {   // 잡힌 말은 도착할 때까지 그 자리에 보였다가 사라짐
            var d = document.createElement("div");
            d.innerHTML = pieceHtml(ps.cap[0], ps.cap[1], "", "span");
            var g = d.firstChild; g.style.pointerEvents = "none"; g.style.zIndex = 1;
            elPieces.insertBefore(g, elPieces.firstChild);
            g.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: ps.ms + 180, fill: "forwards" })
                .onfinish = function () { if (g.parentNode) g.parentNode.removeChild(g); };
        }
    }
    /* 이번 draw() 때 미끄러지게 예약하고, 소리는 도착할 때 */
    function slideMove(m, cap, byMe) {
        var ms = slideTime(byMe), hit = !!(cap && cap[0]);
        pendingSlide = { m: m, cap: cap, ms: ms };
        if (ms > 60) setTimeout(function () { sndPlace(hit); }, ms - 40); else sndPlace(hit);
    }

    /* ---------- 두기 ---------- */
    var DRAW_TEXT = {
        stalemate: T("체크는 아닌데 둘 수 있는 수가 없어서 비겼어요 (스테일메이트)", "Stalemate — no legal moves, but not in check"),
        repeat: T("같은 모양이 3번 나와서 비겼어요", "Draw — the same position came up 3 times"),
        fifty: T("50수 동안 말을 잡거나 폰을 움직이지 않아서 비겼어요", "Draw — 50 moves without a capture or pawn move"),
        material: T("남은 말로는 체크메이트를 만들 수 없어서 비겼어요", "Draw — not enough pieces left for checkmate"),
        bare: T("시간이 다 됐지만, 상대에게 킹만 남아 있어서 비겼어요", "Time ran out, but the other side has only a king — draw"),
        long: T("너무 길어져서 비겼어요", "Draw — the game went on too long")
    };
    function refreshLegal() { legalCache = over ? [] : C.legalMoves(st); }
    function doMove(m) {
        var byMe = st.side === gameSide;
        setGame(hist.concat(m)); selected = -1;
        slideMove(m, caps[caps.length - 1], byMe);
        afterMove();
    }
    function afterMove() {
        refreshLegal();
        var res = C.outcome(st, keys);
        if (res === "mate") {
            var lost = st.side === gameSide;
            finish(lost ? "lose" : "win", lost ? T("체크메이트예요. 졌어요 😢", "Checkmate. You lost 😢") : T("체크메이트! 이겼어요 🎉", "Checkmate! You won 🎉"));
        } else if (res) finish("draw", DRAW_TEXT[res]);
        else if (C.inCheck(st)) { sndCheck(); toast(T("체크!", "Check!")); }
        draw(); persist();
        if (!over && st.side !== gameSide) computerTurn();
    }
    function finish(kind, text) {
        over = { kind: kind, text: text }; legalCache = [];
        var r = record[gameLevel] || (record[gameLevel] = { w: 0, l: 0, d: 0 });
        if (kind === "win") r.w++; else if (kind === "lose") r.l++; else r.d++;
        save("chessRecord.v1", record); paintRecord();
        if (kind === "win") sndWin(); else if (kind === "lose") sndLose(); else sndDraw();
        var mine = over;
        setTimeout(function () {
            if (over !== mine || mode === "online") return;
            $("cResultTitle").textContent = kind === "win" ? T("이겼어요! 🎉", "You won! 🎉") : kind === "lose" ? T("졌어요", "You lost") : T("비겼어요", "Draw");
            $("cResultSub").textContent = text + "\n" + T("난이도 ", "Level: ") + LEVELS[gameLevel] + " · " + T(moveCount() + "수", moveCount() + (moveCount() === 1 ? " move" : " moves"));
            $("cResult").hidden = false;
        }, 900);
    }

    /* ---------- 폰 승격: 어떤 말로 바꿀지 고르는 창 ---------- */
    var promoDone = null;
    function askPromo(cands, done) {
        promoDone = done;
        var box = $("cPromoBtns"); box.innerHTML = "";
        [C.Q, C.R, C.B, C.N].forEach(function (t) {
            var m = cands.filter(function (x) { return C.promo(x) === t; })[0]; if (!m) return;
            var b = document.createElement("button");
            b.type = "button"; b.className = "c-promo-btn " + (gameSide > 0 ? "white" : "black");
            b.innerHTML = pieceSvg(t) + "<span>" + NAME[t] + "</span>";
            b.addEventListener("click", function () { var f = promoDone; hidePromo(); if (f) f(m); });
            box.appendChild(b);
        });
        $("cPromo").hidden = false;
    }
    function hidePromo() { promoDone = null; $("cPromo").hidden = true; }
    $("cPromo").addEventListener("click", function (e) { e.stopPropagation(); });
    $("cPromoCancel").addEventListener("click", function () { hidePromo(); selected = -1; draw(); });

    /* ---------- 컴퓨터 ---------- */
    var worker = null, reqId = 0;
    try { worker = new Worker("chess-engine.js?v=1");   /* ?v= 번호: 엔진을 고치면 같이 올리기 (html도) */ } catch (e) { worker = null; }
    function stopThinking() { reqId++; thinking = false; }
    function computerTurn() {
        if (over) return;
        thinking = true; paintStatus();
        var id = ++reqId, t0 = Date.now(), moves = hist.slice(), level = gameLevel;
        function apply(m) {
            if (id !== reqId || over || m == null) return;
            /* 너무 빨리 두면 눈으로 따라가기 어려워서, 생각한 시간까지 합쳐 1.1~1.6초쯤 뒤에 둬요 */
            var wait = Math.max(0, 1100 + Math.random() * 500 - (Date.now() - t0));
            setTimeout(function () {
                if (id !== reqId || over) return;
                thinking = false; doMove(m);
            }, wait);
        }
        function here() { setTimeout(function () { if (id === reqId) apply(C.bestMove(moves, level)); }, 60); }
        if (worker) {
            worker.onmessage = function (e) { if (e.data && e.data.id === id) apply(e.data.move); };
            worker.onerror = function () { worker = null; here(); };
            worker.postMessage({ id: id, moves: moves, level: level });
        } else here();
    }

    /* ---------- 누르기 ---------- */
    elBoard.addEventListener("click", function (e) {
        if (mode === "online") { if (!onlineCanMove || !onlineCanMove()) return; }
        else if (!started || over || thinking || st.side !== gameSide) return;
        var hit = e.target.closest("[data-i]");
        var target = e.detail === 0 && hit ? +hit.dataset.i : pointAt(e);
        if (target < 0) return;
        if (selected >= 0 && target !== selected) {
            var list = legalCache.filter(function (m) { return C.from(m) === selected && C.to(m) === target; });
            var go = function (m) { if (mode === "online") { if (onlineCanMove()) onlineMove(m); } else doMove(m); };
            if (list.length === 1) { go(list[0]); return; }
            if (list.length > 1) {
                if (settings.promo === "queen") go(list.filter(function (m) { return C.promo(m) === C.Q; })[0]);
                else { sndPick(); askPromo(list, go); }
                return;
            }
            /* 말이 원래 갈 수 있는 자리인데 막힌 경우 → 이유를 알려 줌 */
            var bad = isMine(st.b[target]) ? [] : C.pseudoMoves(st).filter(function (m) { return C.from(m) === selected && C.to(m) === target; });
            if (bad.length) {
                toast(C.isCastle(st.b, bad[0])
                    ? (C.inCheck(st) ? T("체크를 받는 동안에는 캐슬링할 수 없어요", "You can't castle while in check")
                                     : T("킹이 지나가거나 도착할 칸이 공격받고 있어서 캐슬링할 수 없어요", "You can't castle through or into an attacked square"))
                    : C.inCheck(st) ? T("체크를 막아야 해요 — 그렇게 두면 킹이 잡혀요", "You must answer the check — your king would be taken")
                    : T("그렇게 두면 킹이 잡혀요", "Your king would be taken after that move"));
                return;
            }
        }
        if (isMine(st.b[target])) {
            if (selected === target) { selected = -1; draw(); return; }
            selected = target; sndPick();
            if (!legalCache.some(function (m) { return C.from(m) === target; }))
                toast(C.inCheck(st) ? T("체크를 막아야 해요", "You must answer the check") : T("이 말은 지금 갈 곳이 없어요", "This piece can't move now"));
            draw();
        } else if (selected >= 0) { selected = -1; draw(); }
    });
    function pointAt(e) {
        var r = elBoard.getBoundingClientRect();
        var vx = Math.floor((e.clientX - r.left - margin) / cell), vy = Math.floor((e.clientY - r.top - margin) / cell);
        if (vx < 0 || vx > 7 || vy < 0 || vy > 7) return -1;
        return fromView(vx, vy);
    }

    var toastTimer = null;
    function toast(t) {
        var el = $("cToast"); el.textContent = t; el.classList.toggle("long", t.length > 12);
        el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
        clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, t.length > 12 ? 2200 : 1300);
    }

    /* ---------- 버튼 ---------- */
    $("cUndo").addEventListener("click", function () {
        if (!started || thinking || !iMoved()) return;
        stopThinking(); hidePromo();
        if (over) {
            var r = record[gameLevel], k = over.kind === "win" ? "w" : over.kind === "lose" ? "l" : "d";   // 끝난 판을 무르면 그 판의 기록도 되돌림 (12-27)
            if (r && r[k] > 0) { r[k]--; save("chessRecord.v1", record); paintRecord(); }
            over = null; $("cResult").hidden = true;
        }
        /* 내 차례가 될 때까지 (보통 컴퓨터 수 + 내 수) 되돌리기 */
        var n = hist.length;
        do { n--; } while (n > 0 && (n % 2 === 0 ? 1 : -1) !== gameSide);
        setGame(hist.slice(0, n)); selected = -1;
        sndBtn(); refreshLegal(); draw(); persist();
        if (st.side !== gameSide) computerTurn();
    });
    var resignArm = 0;
    $("cResign").addEventListener("click", function () {
        if (!started || thinking || over || !iMoved()) return;
        if (Date.now() - resignArm > 2500) { resignArm = Date.now(); toast(T("한 번 더 누르면 기권해요", "Tap again to resign")); return; }
        stopThinking(); hidePromo(); selected = -1; finish("lose", T("기권했어요", "You resigned")); draw(); persist();
    });
    $("cNew").addEventListener("click", function () { sndBtn(); readSettings(); newGame(); });
    $("cAgain").addEventListener("click", function () {
        sndBtn();
        if (mode === "online") { if (onlineAgain) onlineAgain(); return; }
        readSettings(); newGame();
    });
    $("cStartBtn").addEventListener("click", startGame);
    $("cLook").addEventListener("click", function () { $("cResult").hidden = true; });
    $("cExit").addEventListener("click", function () {
        sndBtn();
        setTimeout(function () {
            window.close();
            setTimeout(function () { if (!window.closed) location.href = T("index.html", "index-en.html"); }, 250);
        }, 300);
    });

    /* 설정 */
    function readSettings() {
        settings.side = $("cSideBlack").checked ? -1 : 1;
        settings.level = $("cLevel").value;
        settings.promo = $("cPromoSet").value === "queen" ? "queen" : "ask";
        settings.coord = $("cCoord").checked;
        save("chessSettings.v1", settings);
    }
    function paintSettings() {
        $("cSideWhite").checked = settings.side > 0; $("cSideBlack").checked = settings.side < 0;
        $("cLevel").value = settings.level; $("cPromoSet").value = settings.promo;
        $("cCoord").checked = settings.coord;
    }
    ["cSideWhite", "cSideBlack", "cLevel"].forEach(function (id) {
        $(id).addEventListener("change", function () {
            readSettings();
            /* 아직 한 수도 안 둔 새 판이면 바로 바꿔서 보여주고, 두는 중이면 [새 게임]부터 */
            if (!started && !hist.length) newGame();
            else toast(T("[새 게임]을 누르면 적용돼요", "Applies when you start a new game"));
        });
    });
    /* 폰 승격·좌표는 바로 적용 */
    $("cPromoSet").addEventListener("change", readSettings);
    $("cCoord").addEventListener("change", function () { readSettings(); draw(); });

    function paintRecord() {
        $("cRecord").innerHTML = "<b>" + T("내 기록", "My record") + "</b><br>" + Object.keys(LEVELS).map(function (k) {
            var r = record[k] || { w: 0, l: 0, d: 0 };
            return LEVELS[k] + " · " + T(r.w + "승 " + r.l + "패" + (r.d ? " " + r.d + "무" : ""), r.w + "W " + r.l + "L" + (r.d ? " " + r.d + "D" : ""));
        }).join("<br>") + (onlineRecordText ? "<br>" + onlineRecordText() : "");
    }

    /* 소리 버튼 */
    var btnSound = $("cSound");
    function syncSound() {
        btnSound.classList.toggle("muted", muted);
        var l = muted ? T("소리 켜기", "Sound on") : T("소리 끄기", "Sound off");
        btnSound.setAttribute("aria-label", l); btnSound.title = l;
    }
    btnSound.addEventListener("click", function () { muted = !muted; save("chessMuted.v1", muted); syncSound(); if (!muted) sndBtn(); });
    syncSound();

    /* 마우스로 누른 버튼은 바로 초점 빼기 */
    document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("button"); if (b && e.detail > 0) b.blur(); });
    var rz = null;
    window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(draw, 120); });

    /* ======================= 온라인 대결 =======================
       장기·오목 온라인과 같은 구조·같은 버튼. 서버: Cloudflare Worker "omok-online"의 /c/... 주소
       - 방 만들기(코드 4자리, 링크 공유) / 코드로 입장 / 빠른 매칭, 한 수 1분, 백·흑은 무작위(한 판 더는 바꿔서)
       - 둘 수 있는 수·체크메이트·무승부·시간 초과는 서버가 최종 판정
       - 새로고침하거나 새 탭으로 다시 열어도 같은 방으로 돌아옴 (localStorage chessOnline.v1, 30분)
       ========================================================= */
    var elOnBtn = $("coOnlineBtn");
    if (elOnBtn) (function () {
        var elBox = $("coBox"), elLobby = $("coLobby"), elWait = $("coWait"), elPlay = $("coPlay");
        var elErr = $("coErr"), elInfo = $("coInfo"), elWaitMsg = $("coWaitMsg"), elCodeBox = $("coCodeBox");
        var btnOnResign = $("coResign"), btnRematch = $("coRematch"), btnStop = $("coStop"), btnNewOpp = $("coNewOpp"), inCode = $("coCodeIn");
        var SESSION_KEY = "chessOnline.v1";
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
        var onlineRecord = load("chessOnlineRecord.v1", { w: 0, l: 0, d: 0 });
        /* 2026-12-27 14:16: 온라인 전적은 한 판에 한 번만 — 끝난 뒤 새로고침하면 또 세던 것. 마지막으로 센 판을 이 기기에 기억 */
        function countOnline(me, games, kind) {
            var id = me.code + ":" + String(me.token).slice(0, 8) + ":" + games;
            if (load("chessOnlineDone.v1", "") === id) return;
            save("chessOnlineDone.v1", id);
            onlineRecord = load("chessOnlineRecord.v1", onlineRecord); onlineRecord[kind]++;
            save("chessOnlineRecord.v1", onlineRecord);
            paintRecord();
        }
        var LIMIT = 60;                                        // 한 수 1분 (서버가 보낸 limit로 다시 맞춤)
        var fanfareAt = 0;

        /* ---------- 소리 (온라인에서만 쓰는 것) ---------- */
        function sndTick(last) { marimba(last ? 1320 : 990, 0, 0.14, 0.07); }
        function sndBuzz() { marimba(196, 0, 0.22, 0.18); }
        function sndChat() { marimba(880, 0, 0.12, 0.08); marimba(1320, 0.07, 0.12, 0.1); }
        var COUNT_NOTES = { 5: 523, 4: 587, 3: 659, 2: 698, 1: 784 };
        function sndCount(n) { marimba(COUNT_NOTES[n] || 659, 0, 0.24, 0.3); }
        function sndGo() { marimba(784, 0, 0.26, 0.25); marimba(1047, 0.09, 0.3, 0.45); }
        function sndFanfare() {
            fanfareAt = Date.now();
            [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.33], [784, 0.62], [1047, 0.74]].forEach(function (n) { marimba(n[0], n[1], 0.24, 0.4); });
        }

        /* ---------- 남은 시간 동그라미 (html은 안 고치고 여기서 만듦, 온라인에서만 보임) ---------- */
        var elTimer = document.createElement("div");
        elTimer.className = "co-timer idle"; elTimer.hidden = true;
        elTimer.setAttribute("role", "timer"); elTimer.setAttribute("aria-label", T("남은 시간(초)", "Time left (s)"));
        elTimer.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="co-tr-bg" cx="22" cy="22" r="19"/><circle class="co-tr" cx="22" cy="22" r="19"/></svg><span>60</span>';
        $("cSound").parentNode.insertBefore(elTimer, $("cSound"));
        var elTimerNum = elTimer.querySelector("span"), elTimerRing = elTimer.querySelector(".co-tr");
        var RING = 2 * Math.PI * 19;
        var timerId = 0, turnEnd = 0, lastTick = 0, timerMine = true;
        function startTimer(ms, mine) {
            stopTimer();
            timerMine = mine !== false;
            turnEnd = Date.now() + (ms == null ? LIMIT * 1000 : ms);
            lastTick = LIMIT + 1;
            timerShow(timerMine ? "run" : "opp");
            timerId = setInterval(timerStep, 200);
            timerStep();
        }
        function stopTimer() { if (timerId) { clearInterval(timerId); timerId = 0; } }
        function timerStep() {
            var rem = Math.max(0, (turnEnd - Date.now()) / 1000);
            var sec = Math.min(LIMIT, Math.ceil(rem));
            elTimerNum.textContent = sec;
            elTimerRing.style.strokeDashoffset = (RING * (1 - Math.min(1, rem / LIMIT))).toFixed(2);
            elTimer.classList.toggle("warn", sec <= 10 && timerMine);
            if (timerMine && sec <= 5 && sec >= 1 && sec < lastTick) sndTick(sec === 1);
            lastTick = sec;
            if (rem <= 0) { stopTimer(); elTimerNum.textContent = "0"; }   // 시간 초과는 서버가 판정
        }
        function timerShow(m) {
            elTimer.className = "co-timer " + m;
            elTimerRing.style.strokeDashoffset = m === "end" ? elTimerRing.style.strokeDashoffset : "0";
            if (m === "idle") elTimerNum.textContent = LIMIT;
        }

        /* ---------- 결과 창에 [그만할래요]·[종료] (온라인에서만 보임) ---------- */
        var btnStop2 = document.createElement("button");
        btnStop2.type = "button"; btnStop2.className = "g-btn co-stop co-only"; btnStop2.textContent = T("그만할래요", "I'm done");
        var btnResultExit = document.createElement("button");
        btnResultExit.type = "button"; btnResultExit.className = "g-btn g-exit co-only"; btnResultExit.textContent = T("종료", "Exit");
        $("cAgain").insertAdjacentElement("afterend", btnStop2);
        btnStop2.insertAdjacentElement("afterend", btnResultExit);

        function api(path, body, signal) {
            /* Content-Type을 안 붙이면 text/plain 요청이라 사전 확인(OPTIONS) 없이 바로 감 */
            return fetch(ONLINE_URL + "/c" + path, { method: "POST", body: JSON.stringify(body || {}), signal: signal, cache: "no-store" })
                .then(function (r) { return r.json(); });
        }
        function onErr(msg) { elErr.textContent = msg || ""; elErr.hidden = !msg; }
        function netErrText() { return T("온라인 서버에 연결하지 못했어요. 잠시 뒤 다시 해 보세요.", "Couldn't reach the online server. Please try again shortly."); }
        function isPhone() { return !!(window.matchMedia && window.matchMedia("(max-width: 760px)").matches); }
        function setStatus(text, cls) { var st = $("cStatus"); st.textContent = text; st.className = "c-status" + (cls ? " " + cls : ""); }
        function sideTag(s) { return sideName(s); }
        function showView(v) {
            elLobby.hidden = v !== "lobby"; elWait.hidden = v !== "wait"; elPlay.hidden = v !== "play";
            var pre = v === "lobby" || v === "wait";
            var was = document.body.classList.contains("co-pre");
            document.body.classList.toggle("co-pre", pre);
            if (isPhone()) {
                if (pre && !was) window.scrollTo(0, 0);
                if (!pre && was) setTimeout(function () { var row = document.querySelector(".c-statusrow"); if (row) row.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50);
            }
        }
        function setBusy(b) { [].forEach.call(elLobby.querySelectorAll("button, input"), function (el) { el.disabled = b; }); }

        /* 판을 처음 모양으로 (기다리는 동안) */
        function resetBoard() {
            gameSide = 1; hidePromo();
            setGame([]); over = null; selected = -1; legalCache = []; started = false;
            $("cResult").hidden = true; $("cStart").hidden = true;
        }
        function enterOnline() {
            stopThinking();
            mode = "online";
            document.body.classList.add("co-mode");
            elBox.hidden = false; elTimer.hidden = false;
            stopTimer(); resetBoard();
            showView("lobby"); onErr(""); setBusy(false);
            timerShow("idle");
            draw();
            setStatus(T("온라인 대결 · 빠른 매칭이나 방 만들기를 고르세요", "Online · choose Quick match or Create a room"));
        }
        function leaveOnline(silent) {
            if (ON) {
                if (ON.status === "playing" && ON.state) countOnline(ON, ON.state.games, "l");   // 두는 중에 나가면 기권패 (12-27)
                var b = JSON.stringify({ code: ON.code, token: ON.token });
                try { if (!(navigator.sendBeacon && navigator.sendBeacon(ONLINE_URL + "/c/leave", b))) api("/leave", { code: ON.code, token: ON.token }).catch(function () {}); } catch (e) {}
                if (ON.abort) ON.abort.abort();
            }
            ON = null;
            sessDel();
            stopTimer(); hideUndo();
            if (!silent) {
                mode = "ai";
                document.body.classList.remove("co-mode", "co-pre");
                elBox.hidden = true; elTimer.hidden = true;
                $("cResult").hidden = true;
                $("cAgain").textContent = T("새 게임", "New game"); $("cAgain").hidden = false;   // 상대가 나간 뒤 숨겨 둔 것 되돌리기 (12-27)
                /* 하던 컴퓨터 대국이 있으면 이어서 */
                if (restore()) { refreshLegal(); draw(); if (hist.length) showStart(true); else newGame(); }
                else newGame();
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
            body = body || {};
            api(path, body).then(function (res) {
                setBusy(false);
                if (res.error) {
                    onErr(res.error === "noroom" ? T("그런 방이 없어요. 코드를 다시 확인해 주세요.", "No room with that code. Please check it.")
                        : res.error === "full" ? T("이미 대결이 시작된 방이에요.", "That room is already playing.")
                        : res.error === "badcode" ? T("방 코드 4자리를 넣어 주세요.", "Please enter the 4-character room code.")
                        : res.error === "path" ? T("체스 온라인 서버가 아직 준비되지 않았어요.", "The chess online server isn't ready yet.")
                        : netErrText());
                    return;
                }
                ON = { code: res.code, token: res.token, ver: 0, status: "waiting", quick: !!res.quick || path === "/quick", gameKey: "", via: path };
                /* 링크(?room=)로 들어온 주소는 지워 둬요 — 나중에 새로고침해도 예전 방 코드로 다시 들어가지 않게 */
                try { if (/[?&]room=/.test(location.search) && history.replaceState) history.replaceState(null, "", location.pathname); } catch (e) {}
                sessSave({ code: ON.code, token: ON.token, quick: ON.quick }); ON.savedAt = Date.now();
                showWaiting();
                poll();
            }).catch(function () { setBusy(false); onErr(netErrText()); });
        }
        function showWaiting() {
            showView("wait");
            resetBoard(); draw();
            timerShow("idle");
            $("coCodeShow").textContent = ON.code;
            elCodeBox.hidden = ON.quick;
            elWaitMsg.textContent = ON.quick ? T("상대를 찾는 중이에요…", "Looking for an opponent…")
                                             : T("친구에게 방 코드나 링크를 보내 주세요. 들어오면 바로 시작해요.", "Send the room code or link to a friend. The game starts when they join.");
            setStatus(ON.quick ? T("빠른 매칭 · 상대를 찾는 중", "Quick match · finding an opponent") : T("방 ", "Room ") + ON.code + T(" · 상대를 기다리는 중", " · waiting for your opponent"), "think");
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

        /* ---------- 입장 팡파레 + 축하 띠 ---------- */
        function celebrateJoin(via) {
            var msg = via === "/join" ? T("🎉 방에 들어왔어요! 함께 둬요", "🎉 You're in! Let's play")
                    : via === "/quick" ? T("🎉 상대를 찾았어요!", "🎉 Opponent found!")
                    : T("🎉 친구가 들어왔어요!", "🎉 Your friend joined!");
            sndFanfare();
            if (actx && actx.state !== "running") {
                var t0 = Date.now();
                var once = function () { document.removeEventListener("pointerdown", once, true); if (Date.now() - t0 < 6000) sndFanfare(); };
                document.addEventListener("pointerdown", once, true);
            }
            var old = elBoard.querySelector(".co-join-banner"); if (old) old.remove();
            var el = document.createElement("div");
            el.className = "co-join-banner"; el.setAttribute("role", "status");
            var html = "<p>" + msg + "</p>", colors = ["#ff5e8a", "#ffd166", "#7bdcb5", "#8ab4ff", "#c79bff", "#ff9f6b"];
            for (var i = 0; i < 26; i++) {
                html += '<i style="left:' + (Math.random() * 100).toFixed(1) + "%;background:" + colors[i % colors.length] +
                        ";animation-delay:" + (Math.random() * 0.5).toFixed(2) + "s;animation-duration:" + (1.4 + Math.random() * 0.9).toFixed(2) + 's"></i>';
            }
            el.innerHTML = html;
            elBoard.appendChild(el);
            setTimeout(function () { el.classList.add("out"); }, 2400);
            setTimeout(function () { el.remove(); }, 2900);
        }

        /* ---------- 시작 카운트다운 5·4·3·2·1 ---------- */
        function showCountdown(s) {
            var me = ON;
            if (me.cdKey === me.gameKey) return;
            me.cdKey = me.gameKey;
            me.cdUntil = Date.now() + s.startIn;
            timerShow("idle");
            var first = s.you > 0 ? T("내가 백이라 먼저 둬요", "You're White — you go first")
                                  : T("상대가 백이라 먼저 둬요 · 나는 흑", "Your opponent is White and goes first · you're Black");
            setStatus(T("곧 시작해요 · ", "Starting soon · ") + first, "think");
            var old = elBoard.querySelector(".co-countdown"); if (old) old.remove();
            var el = document.createElement("div");
            el.className = "co-countdown";
            el.innerHTML = "<b></b><small>" + first + "</small>";
            elBoard.appendChild(el);
            var num = el.querySelector("b"), last = -1;
            (function tick() {
                if (ON !== me || me.cdKey !== me.gameKey) { el.remove(); return; }
                var left = me.cdUntil - Date.now(), n = Math.ceil(left / 1000);
                if (left <= 0) {
                    num.textContent = T("시작!", "Go!"); num.className = "go"; sndGo();
                    setTimeout(function () { el.classList.add("out"); }, 450);
                    setTimeout(function () { el.remove(); }, 800);
                    me.cdUntil = 0;
                    var st = me.state;
                    if (st && st.status === "playing" && st.moves.length === 0) {
                        var s2 = {}; for (var k in st) s2[k] = st[k];
                        s2.startIn = 0; s2.left = LIMIT * 1000; s2._go = true;
                        applyState(s2);
                    }
                    return;
                }
                if (n !== last) {
                    last = n; num.textContent = n; num.className = ""; void num.offsetWidth; num.className = "pop";
                    if (Date.now() - fanfareAt > 1300) sndCount(n);
                }
                setTimeout(tick, 100);
            })();
        }

        /* ---------- 서버 상태를 화면에 ---------- */
        function applyState(s) {
            if (!ON || !s || s.ver < ON.ver) return;
            var wasWaiting = ON.status === "waiting";
            if (s.limit) LIMIT = Math.round(s.limit / 1000);
            ON.ver = s.ver; ON.status = s.status; ON.state = s;
            if (s.status === "waiting") { showWaiting(); return; }

            showView("play");
            if (wasWaiting && !ON.resumed && !ON.joinCelebrated && s.status === "playing" && s.games === 1) { ON.joinCelebrated = true; celebrateJoin(ON.via); }
            ON.resumed = false;
            handleUndoNote(s);
            var gameKey = ON.code + ":" + s.games;
            var newGameStarted = ON.gameKey !== gameKey;
            if (newGameStarted) { ON.gameKey = gameKey; ON.recorded = false; $("cResult").hidden = true; }

            var prevLen = newGameStarted ? 0 : (ON.shownLen || 0);
            var changed = newGameStarted || s.moves.length !== hist.length || s.moves[s.moves.length - 1] !== hist[hist.length - 1];
            if (changed || s.status !== "playing" || s.undoReq) hidePromo();
            gameSide = s.you; setGame(s.moves.slice());
            var lm = hist.length ? hist[hist.length - 1] : null, turn = st.side;
            var oppNew = s.moves.length > prevLen && (s.moves.length - 1) % 2 === (gameSide > 0 ? 1 : 0);   // 마지막 수가 상대 것
            ON.shownLen = s.moves.length;
            if (oppNew) {
                slideMove(lm, caps[caps.length - 1], false);
            }
            if (newGameStarted && s.status === "playing" && !(s.startIn > 400 && s.moves.length === 0)) sndBtn();
            started = true; thinking = false;
            if (selected >= 0 && !(isMine(st.b[selected]) && turn === gameSide)) selected = -1;

            if (s.status === "over") { hideUndo(); legalCache = []; onlineFinish(s); updatePanel(s); draw(); return; }
            over = null;
            if (s.status === "playing" && s.startIn > 400 && s.moves.length === 0) { legalCache = []; showCountdown(s); updatePanel(s); draw(); return; }
            if (s.undoReq) { legalCache = []; selected = -1; showUndo(s); updatePanel(s); draw(); return; }
            hideUndo();
            var check = C.inCheck(st);
            if (turn === gameSide) {
                legalCache = C.legalMoves(st);
                startTimer(s.left, true);
                setStatus((s._go ? T("시작! ", "Go! ") : "") + (check ? T("체크! 킹을 지키세요 · ", "Check! Protect your king · ") : "") +
                    T("내 차례예요 (", "Your move (") + sideTag(gameSide) + ") · " + T(LIMIT >= 60 && LIMIT % 60 === 0 ? (LIMIT / 60) + "분 안에" : LIMIT + "초 안에", "within " + (LIMIT >= 60 && LIMIT % 60 === 0 ? (LIMIT / 60) + " min" : LIMIT + "s")), check ? "danger" : "");
                if (check && oppNew) { sndCheck(); toast(T("체크!", "Check!")); }
            } else {
                legalCache = [];
                startTimer(s.left, false);
                setStatus(T("상대 차례예요 (", "Opponent's move (") + sideTag(-gameSide) + ")" + (s.oppHere ? "" : T(" · 상대 연결 확인 중", " · checking opponent")), "think");
            }
            updatePanel(s);
            draw();
        }
        /* 온라인에서는 아래 줄의 무르기·기권 대신 오른쪽 칸 버튼을 써요 */
        onlinePaint = function () { $("cUndo").disabled = true; $("cResign").disabled = true; };
        function canMove() {
            var s = ON && ON.state;
            return !!(s && s.status === "playing" && !ON.sending && !s.undoReq && !(ON.cdUntil && Date.now() < ON.cdUntil) && st.side === gameSide && !over);
        }
        onlineCanMove = canMove;

        function updatePanel(s) {
            paintUndo(s);
            var opp = s.oppLeft ? T("나감", "left") : s.oppDeclined ? T("그만함", "done") : (s.oppHere ? T("접속 중", "online") : T("연결 끊김?", "offline?"));
            elInfo.innerHTML = T("방 ", "Room ") + "<b>" + s.code + "</b> · " + T("나 ", "Me ") + '<b class="' + (s.you > 0 ? "white" : "black") + '">' + sideTag(s.you) + "</b>" +
                " · " + T("상대 ", "Opponent ") + '<span class="co-opp ' + (s.oppHere && !s.oppLeft ? "on" : "off") + '">' + opp + "</span>";
            var playing = s.status === "playing";
            var ended = !playing && (s.oppLeft || s.oppDeclined || s.meDeclined);
            btnOnResign.hidden = !playing;
            btnRematch.hidden = playing || s.meDeclined;
            btnStop.hidden = playing || ended;
            btnNewOpp.hidden = !ended;
            btnStop.classList.toggle("co-stop-hot", !playing && !!s.rematchOpp && !s.rematchMe);
            $("cAgain").hidden = ended; btnStop2.hidden = ended;
            if (ended) $("cResult").hidden = true;
            if (!playing) {
                btnRematch.disabled = s.oppLeft || s.oppDeclined || s.rematchMe;
                btnRematch.textContent = s.oppLeft ? T("상대가 나갔어요", "Opponent left")
                    : s.oppDeclined ? T("상대가 그만하기로 했어요", "Opponent has stopped")
                    : s.rematchMe ? T("상대를 기다리는 중…", "Waiting for opponent…")
                    : s.rematchOpp ? T("한 판 더! (상대가 원해요)", "Rematch! (opponent wants one)")
                    : T("한 판 더 (백·흑 바꿔서)", "Rematch (swap sides)");
                btnRematch.classList.toggle("g-primary", !!s.rematchOpp && !s.rematchMe && !s.oppLeft && !s.oppDeclined);
                if (s.meDeclined) setStatus(T("그만하기로 했어요 · 새 대결을 찾거나 컴퓨터와 둘 수 있어요", "You stopped · find a new game or play the computer"));
                else if (s.oppDeclined) setStatus(T("상대가 그만하기로 했어요 👋", "Your opponent doesn't want a rematch 👋"));
            }
        }

        /* 수 두기 (먼저 내 화면에 두고 서버에 보냄) */
        function sendMove(m) {
            var me = ON; if (!me) return;
            setGame(hist.concat(m));
            slideMove(m, caps[caps.length - 1], true);
            selected = -1; legalCache = [];
            me.sending = true; me.shownLen = hist.length;
            setStatus(T("보내는 중", "Sending"), "think");
            startTimer(LIMIT * 1000, false);
            draw();
            api("/move", { code: me.code, token: me.token, m: m }).then(function (res) {
                if (ON !== me) return;
                me.sending = false;
                if (res.error && res.error !== "busy") {
                    sndBuzz();
                    onErr(res.error === "notyourturn" ? T("지금은 상대 차례예요.", "It's your opponent's turn.")
                        : res.error === "notplaying" ? "" : T("그 수는 둘 수 없어요.", "That move isn't allowed."));
                    me.shownLen = 0;
                }
                if (res.state) applyState(res.state);
                poll();
            }).catch(function () {
                if (ON !== me) return;
                me.sending = false; me.shownLen = 0;
                onErr(netErrText());
                poll();
            });
        }
        onlineMove = sendMove;

        function onlineFinish(s) {
            over = { kind: "online", text: "", mate: s.reason === "mate" };
            selected = -1;
            stopTimer(); timerShow("end");
            var iWin = s.winner === gameSide, draw0 = s.winner === 0;
            var msg, title;
            if (draw0) { msg = DRAW_TEXT[s.reason] || T("무승부예요", "It's a draw"); title = T("무승부", "Draw"); }
            else if (s.reason === "timeout") { msg = iWin ? T("상대 시간 초과! 이겼어요 🎉", "Opponent ran out of time! You win 🎉") : T("시간 초과로 졌어요", "You ran out of time"); title = iWin ? T("승리! 🎉", "Victory! 🎉") : T("시간 초과 ⏰", "Time's up ⏰"); }
            else if (s.reason === "resign") { msg = iWin ? T("상대가 기권했어요. 이겼어요 🎉", "Your opponent resigned. You win 🎉") : T("기권했어요", "You resigned"); title = iWin ? T("승리! 🎉", "Victory! 🎉") : T("기권", "Resigned"); }
            else if (s.reason === "left") { msg = iWin ? T("상대가 나갔어요. 이겼어요", "Your opponent left. You win") : T("나가서 졌어요", "You left the game"); title = iWin ? T("승리!", "Victory!") : T("패배", "Defeat"); }
            else { msg = iWin ? T("체크메이트! 이겼어요 🎉", "Checkmate! You win 🎉") : T("체크메이트예요. 졌어요 😢", "Checkmate. You lost 😢"); title = iWin ? T("승리! 🎉", "Victory! 🎉") : T("패배", "Defeat"); }
            over.text = msg;
            setStatus(msg, draw0 ? "" : (iWin ? "win" : "lose"));
            if (!ON.recorded) {
                ON.recorded = true;
                countOnline(ON, s.games, draw0 ? "d" : iWin ? "w" : "l");
                if (iWin) sndWin(); else if (!draw0) sndLose(); else sndDraw();
                var key = ON.gameKey;
                setTimeout(function () {
                    var st = ON && ON.state;
                    if (!ON || ON.gameKey !== key || ON.status !== "over" || (st && (st.oppLeft || st.oppDeclined || st.meDeclined))) return;
                    $("cResultTitle").textContent = title;
                    $("cResultSub").textContent = msg + "\n" + T("온라인", "Online") + " · " + T("나 ", "Me ") + sideTag(gameSide) + " · " + T(moveCount() + "수", moveCount() + (moveCount() === 1 ? " move" : " moves"));
                    $("cAgain").textContent = T("한 판 더", "Rematch");
                    $("cAgain").hidden = false; btnStop2.hidden = false;
                    $("cResult").hidden = false;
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
        onlineAgain = function () { $("cResult").hidden = true; onlineRematch(); };

        /* ---------- 무르기 요청/대답 (오목과 같음: 한 판에 3번, 10초 안에 대답, 그동안 시계 멈춤) ---------- */
        var btnUndoReq = document.createElement("button");
        btnUndoReq.type = "button"; btnUndoReq.className = "g-btn co-undo-req"; btnUndoReq.hidden = true;
        btnOnResign.insertAdjacentElement("afterend", btnUndoReq);
        var elUndoAsk = document.createElement("div");
        elUndoAsk.className = "co-undo-ask"; elUndoAsk.hidden = true;
        elUndoAsk.innerHTML = '<div class="co-undo-card" role="alertdialog" aria-live="assertive"><p class="co-undo-t"></p><p class="co-undo-d"></p>' +
            '<div class="co-undo-b"><button type="button" class="g-btn g-primary" data-a="1">' + T("↩ 허락", "↩ Allow") + "</button>" +
            '<button type="button" class="g-btn co-stop" data-a="0">' + T("✋ 거절", "✋ Decline") + "</button></div>" +
            '<div class="co-undo-bar"><i></i></div></div>';
        elBoard.appendChild(elUndoAsk);
        var elUndoBar = elUndoAsk.querySelector(".co-undo-bar i");
        function undoErrText(e) {
            return e === "limit" ? T("이번 판의 무르기를 다 썼어요", "No undos left this game")
                 : e === "nomove" ? T("아직 무를 수가 없어요", "Nothing to undo yet")
                 : e === "pending" ? T("이미 무르기 요청 중이에요", "An undo request is already pending")
                 : e === "notstarted" ? T("시작한 뒤에 쓸 수 있어요", "Wait until the game starts")
                 : e === "nopending" ? "" : T("무르기를 하지 못했어요", "Couldn't undo");
        }
        btnUndoReq.addEventListener("click", function () {
            sndBtn();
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
            ev.stopPropagation();
            sndBtn();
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
            btnUndoReq.hidden = !playing;
            if (!playing) return;
            var mySlot = gameSide > 0 ? 0 : 1;
            var mine = s.moves.some(function (m, i) { return i % 2 === mySlot; });
            btnUndoReq.disabled = !mine || !!s.undoReq || s.undoLeft <= 0 || s.startIn > 300 || (ON && ON.cdUntil > Date.now());
            btnUndoReq.textContent = s.undoReq === "me" ? T("↩ 무르기 요청 중…", "↩ Undo requested…")
                : T("↩ 무르기 요청", "↩ Ask to undo") + " (" + T(s.undoLeft + "번 남음", s.undoLeft + " left") + ")";
        }
        function showUndo(s) {
            stopTimer(); timerShow("idle"); elTimerNum.textContent = "⏸";
            var key = s.undoReq + ":" + s.games + ":" + s.moves.length;
            var fresh = ON.undoKey !== key; ON.undoKey = key;
            if (s.undoReq === "opp") {
                elUndoAsk.querySelector(".co-undo-t").textContent = T("상대가 무르기를 요청했어요", "Your opponent asks to undo");
                elUndoAsk.querySelector(".co-undo-d").textContent = T("허락하면 상대의 마지막 수까지 되돌리고 상대가 다시 둬요", "If you allow, their last move is taken back and they play again");
                elUndoAsk.hidden = false;
                if (fresh) {
                    sndChat();
                    elUndoBar.style.transition = "none"; elUndoBar.style.width = (s.undoWait / 100) + "%";
                    void elUndoBar.offsetWidth;
                    elUndoBar.style.transition = "width " + s.undoWait + "ms linear"; elUndoBar.style.width = "0%";
                }
                setStatus(T("무르기 요청이 왔어요 · 허락할까요? (시계 멈춤)", "Undo request · allow it? (clock paused)"), "think");
            } else {
                elUndoAsk.hidden = true;
                setStatus(T("무르기 요청 중… 상대의 대답을 기다려요 (시계 멈춤)", "Undo requested… waiting for your opponent (clock paused)"), "think");
            }
        }
        function hideUndo() { elUndoAsk.hidden = true; if (ON) ON.undoKey = ""; }
        function flashBoard(msg) {
            var old = elBoard.querySelector(".co-flash"); if (old) old.remove();
            var el = document.createElement("div");
            el.className = "co-flash"; el.textContent = msg; el.setAttribute("role", "status");
            elBoard.appendChild(el);
            setTimeout(function () { el.classList.add("out"); }, 2000);
            setTimeout(function () { el.remove(); }, 2400);
        }
        function handleUndoNote(s) {
            var n = s.undoNote;
            if (!ON.undoInit) { ON.undoInit = true; ON.undoNoteT = n ? n.t : 0; return; }
            if (!n || !n.t || ON.undoNoteT === n.t) return;
            ON.undoNoteT = n.t;
            if (n.r === "ok") ON.shownLen = Infinity;   // 되돌린 뒤 판이 새로 그려질 때 상대의 앞 수가 다시 움직이거나 소리 나지 않게 (12-27: 0이면 오히려 다시 움직였음)
            var msg = n.mine
                ? (n.r === "ok" ? T("상대가 무르기를 허락했어요 ↩ 다시 두세요", "Undo allowed ↩ play again")
                   : n.r === "no" ? T("상대가 무르기를 거절했어요", "Your opponent declined the undo")
                   : T("상대가 대답하지 않아 무르기가 취소됐어요", "No answer — undo canceled"))
                : (n.r === "ok" ? T("무르기를 허락했어요 ↩", "You allowed the undo ↩")
                   : n.r === "no" ? T("무르기를 거절했어요", "You declined the undo")
                   : T("대답 시간이 지나 무르기를 거절했어요", "Time ran out — undo declined"));
            flashBoard(msg);
            if (n.r === "ok") sndBtn(); else sndBuzz();
        }

        /* ======================= 온라인 대화 (오목과 같음) =======================
           방 코드(친구) 방: 자유 글 100자 + 이모지 / 빠른 매칭(모르는 사람): 정해진 말만
           🔇 대화 끄기: 이 기기만 (chessChatOff.v1), 폰에서는 화면 아래에 붙음(접기 chessChatMin.v1) */
        /* 정해진 말 (번호 순서를 바꾸지 마세요: 서버는 번호 0~7만 받아요) */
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
        var chatOff = !!load("chessChatOff.v1", false);
        var chatCode = "", chatUnread = 0, chatBusyUntil = 0;
        var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
        var elChat = document.createElement("div");
        elChat.className = "co-chat"; elChat.hidden = true;
        elChat.innerHTML =
            '<div class="co-chat-head"><span>💬 ' + T("대화", "Chat") + '</span><button type="button" class="co-chat-off"></button></div>' +
            '<div class="co-chat-body">' +
                '<div class="co-chat-log" role="log" aria-live="polite" aria-label="' + T("대화 내용", "Messages") + '"></div>' +
                '<div class="co-chat-presets" aria-label="' + T("정해진 말", "Quick phrases") + '"></div>' +
                '<div class="co-chat-free">' +
                    '<div class="co-chat-form"><input type="text" maxlength="100" autocomplete="off" enterkeyhint="send" placeholder="' + T("메시지 (100자까지)", "Message (up to 100 chars)") + '" aria-label="' + T("보낼 메시지", "Message") + '">' +
                    '<button type="button" class="g-btn co-chat-send">' + T("보내기", "Send") + "</button></div>" +
                    '<div class="co-chat-emo"></div>' +
                "</div>" +
                '<p class="co-chat-note"></p>' +
            "</div>" +
            '<p class="co-chat-offmsg" hidden>' + T("대화를 껐어요. 다시 켜면 그동안 온 대화도 볼 수 있어요.", "Chat is off. Turn it back on to see messages.") + "</p>";
        elPlay.appendChild(elChat);
        var chatMinBtn = document.createElement("button");
        chatMinBtn.type = "button"; chatMinBtn.className = "co-chat-min";
        elChat.querySelector(".co-chat-head").insertBefore(chatMinBtn, elChat.querySelector(".co-chat-off"));
        var chatMin = !!load("chessChatMin.v1", false);
        var dockMq = window.matchMedia ? window.matchMedia("(max-width: 760px)") : { matches: false };
        var chatLog = elChat.querySelector(".co-chat-log"), chatIn = elChat.querySelector("input"),
            chatSendBtn = elChat.querySelector(".co-chat-send"), chatNote = elChat.querySelector(".co-chat-note"),
            chatOffBtn = elChat.querySelector(".co-chat-off"), chatBody = elChat.querySelector(".co-chat-body"),
            chatOffMsg = elChat.querySelector(".co-chat-offmsg"), chatFree = elChat.querySelector(".co-chat-free");
        function docked() { return elChat.classList.contains("co-chat-dock"); }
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
            if (document.body.style.paddingBottom !== v) document.body.style.paddingBottom = v;
        }
        function placeChat() {
            if (dockMq.matches) { if (elChat.parentNode !== document.body) document.body.appendChild(elChat); elChat.classList.add("co-chat-dock"); }
            else { if (elChat.parentNode !== elPlay) elPlay.appendChild(elChat); elChat.classList.remove("co-chat-dock"); }
            paintChatMin();
        }
        if (dockMq.addEventListener) dockMq.addEventListener("change", placeChat); else if (dockMq.addListener) dockMq.addListener(placeChat);
        chatMinBtn.addEventListener("click", function () {
            sndBtn();
            chatMin = !chatMin; if (!chatMin) chatUnread = chatOff ? chatUnread : 0;
            save("chessChatMin.v1", chatMin);
            paintChatMin();
            if (!chatMin) chatLog.scrollTop = chatLog.scrollHeight;
        });
        setInterval(function () {
            var st = ON && ON.state;
            var show = !!(st && st.status !== "waiting" && !elPlay.hidden && mode === "online");
            if (elChat.hidden === show) elChat.hidden = !show;
            syncDockPad();
        }, 300);
        CHAT_PRESETS.forEach(function (txt, i) {
            var b = document.createElement("button");
            b.type = "button"; b.textContent = txt;
            b.addEventListener("click", function () { sndBtn(); sendChat({ p: i }); });
            elChat.querySelector(".co-chat-presets").appendChild(b);
        });
        CHAT_EMOJI.forEach(function (em) {
            var b = document.createElement("button");
            b.type = "button"; b.textContent = em; b.setAttribute("aria-label", em);
            b.addEventListener("click", function () {
                if (Array.from(chatIn.value).length + Array.from(em).length > 100) return;
                chatIn.value += em;
                if (!coarse) chatIn.focus();
            });
            elChat.querySelector(".co-chat-emo").appendChild(b);
        });
        /* 2026-11-25: PC에서 메시지 입력칸이 좁아서 — 입력칸을 한 줄 통째로 쓰고, 이모지·보내기는 그 아래 줄로 (모양은 css) */
        (function () { var f = elChat.querySelector(".co-chat-form"), e = elChat.querySelector(".co-chat-emo"); if (f && e) f.appendChild(e); })();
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
            paintChatMin();
        }
        chatOffBtn.addEventListener("click", function () {
            sndBtn();
            chatOff = !chatOff; chatUnread = 0;
            save("chessChatOff.v1", chatOff);
            paintChatOff();
        });
        function chatRow(m) {
            var row = document.createElement("div");
            row.className = "co-msg " + (m.mine ? "mine" : "theirs");
            var who = document.createElement("small");
            who.textContent = m.mine ? T("나", "Me") : T("상대", "Opponent");
            var b = document.createElement("span");
            b.textContent = (m.p !== null && m.p !== undefined) ? (CHAT_PRESETS[m.p] || "…") : (m.text || "");   // 글은 textContent로만 (안전)
            row.appendChild(who); row.appendChild(b);
            chatLog.appendChild(row);
            while (chatLog.children.length > 60) chatLog.removeChild(chatLog.firstChild);
        }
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
            if (chatCode !== me.code) {
                chatCode = me.code; chatLog.innerHTML = ""; chatUnread = 0;
                chatFree.hidden = !!me.quick;
                chatDefaultNote(); paintChatOff();
            }
            me.cver = s.cver;
            var first = !me.chatLoaded; me.chatLoaded = true;
            chatReceive(me, s.chat, first);
            elChat.hidden = s.status === "waiting";
        }
        function sendChat(payload) {
            var me = ON; if (!me) return;
            if (Date.now() < chatBusyUntil) return;
            if (payload.text !== undefined) {
                payload.text = payload.text.replace(/\s+/g, " ").trim();
                if (!payload.text) return;
            }
            chatBusyUntil = Date.now() + 1000;
            payload.code = me.code; payload.token = me.token; payload.cid = me.cid || 0;
            chatSendBtn.disabled = true;
            setTimeout(function () { chatSendBtn.disabled = false; }, 1000);
            api("/chat", payload).then(function (res) {
                if (ON !== me) return;
                if (res.error) {
                    chatNoteSet(res.error === "slow" ? T("조금 천천히 보내 주세요 🙂", "Please slow down a little 🙂")
                        : res.error === "presetonly" ? T("모르는 상대와는 정해진 말만 보낼 수 있어요.", "Only quick phrases with random opponents.")
                        : res.error === "nopartner" ? T("상대가 들어오면 대화할 수 있어요.", "You can chat once your opponent joins.")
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
        chatSendBtn.addEventListener("click", function () { sndBtn(); sendChat({ text: chatIn.value }); });
        chatIn.addEventListener("keydown", function (ev) {
            if (ev.key !== "Enter" || ev.isComposing || ev.keyCode === 229) return;   // 한글 조합 중 Enter는 무시
            ev.preventDefault();
            sendChat({ text: chatIn.value });
        });
        placeChat();

        /* ---------- 버튼 ---------- */
        elOnBtn.addEventListener("click", function () { sndBtn(); enterOnline(); });
        $("coQuick").addEventListener("click", function () { sndBtn(); begin("/quick"); });
        $("coCreate").addEventListener("click", function () { sndBtn(); begin("/create"); });
        $("coJoin").addEventListener("click", function () { sndBtn(); begin("/join", { code: inCode.value }); });
        inCode.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); $("coJoin").click(); } });
        inCode.addEventListener("input", function () { inCode.value = inCode.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4); });
        $("coCancel").addEventListener("click", function () { sndBtn(); var q = ON; leaveOnline(true); if (q) enterOnline(); });
        function roomLink() { return location.origin + location.pathname + "?room=" + (ON ? ON.code : ""); }
        function inviteText() { return T("🎮 체스 한 판 해요! 아래 링크를 누르면 바로 들어와요 (방 코드 ", "🎮 Let's play chess! Tap the link to join (room code ") + (ON ? ON.code : "") + ")"; }
        $("coCopy").addEventListener("click", function () {
            sndBtn();
            if (!ON) return;
            var link = roomLink(), text = inviteText() + "\n" + link;
            var done = function () { $("coCopy").textContent = T("복사했어요 ✓", "Copied ✓"); setTimeout(function () { $("coCopy").textContent = T("링크 복사", "Copy link"); }, 1800); };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { prompt(T("이 링크를 복사하세요", "Copy this link"), link); });
            else prompt(T("이 링크를 복사하세요", "Copy this link"), link);
        });
        if (navigator.share) {
            var shareBtn = document.createElement("button");
            shareBtn.type = "button"; shareBtn.className = "g-btn co-share";
            shareBtn.textContent = T("📤 카톡 등으로 보내기", "📤 Share (KakaoTalk etc.)");
            $("coCopy").insertAdjacentElement("afterend", shareBtn);
            shareBtn.addEventListener("click", function () {
                sndBtn();
                if (!ON) return;
                navigator.share({ title: T("체스 한 판 해요!", "Let's play chess!"), text: inviteText(), url: roomLink() }).catch(function () {});
            });
        }
        btnOnResign.addEventListener("click", function () {
            sndBtn();
            var me = ON; if (!me || me.status !== "playing") return;
            if (!confirm(T("정말 기권할까요?", "Resign this game?"))) return;
            api("/resign", { code: me.code, token: me.token }).then(function (res) { if (ON === me && res.state) applyState(res.state); }).catch(function () { onErr(netErrText()); });
        });
        btnRematch.addEventListener("click", function () { sndBtn(); onlineRematch(); });
        function onlineDecline() {
            var me = ON; if (!me || me.status !== "over") return;
            $("cResult").hidden = true;
            btnStop.disabled = true;
            api("/decline", { code: me.code, token: me.token }).then(function (res) {
                btnStop.disabled = false;
                if (ON === me && res.state) applyState(res.state);
            }).catch(function () { btnStop.disabled = false; onErr(netErrText()); });
        }
        btnStop.addEventListener("click", function () { sndBtn(); onlineDecline(); });
        btnStop2.addEventListener("click", function () { sndBtn(); onlineDecline(); });
        btnNewOpp.addEventListener("click", function () { sndBtn(); leaveOnline(true); enterOnline(); });
        $("coBack").addEventListener("click", function () {
            sndBtn();
            if (ON && ON.status === "playing" && !confirm(T("두는 중에 나가면 기권으로 져요. 나갈까요?", "Leaving now counts as resigning. Leave?"))) return;
            leaveOnline(false);
        });
        /* 종료: 두는 중이면 "기권으로 져요" 한 번 묻고 창 닫기 */
        function onlineExit() {
            sndBtn();
            if (ON && ON.status === "playing" && !confirm(T("두는 중에 나가면 기권으로 져요. 종료할까요?", "Leaving now counts as resigning. Exit?"))) return;
            if (ON) leaveOnline(true);
            setTimeout(function () {
                window.close();
                setTimeout(function () { if (!window.closed) location.href = T("index.html", "index-en.html"); }, 250);
            }, 300);
        }
        var btnOnExit = document.createElement("button");
        btnOnExit.type = "button"; btnOnExit.className = "g-btn g-exit co-on-exit";
        btnOnExit.textContent = T("✖ 종료", "✖ Exit"); btnOnExit.title = T("체스 창 닫기", "Close chess");
        btnOnExit.addEventListener("click", onlineExit);
        btnNewOpp.insertAdjacentElement("afterend", btnOnExit);
        btnResultExit.addEventListener("click", onlineExit);
        /* 기록 칸에 온라인 전적 한 줄 */
        onlineRecordText = function () {
            var r = onlineRecord;
            return T("온라인 · " + r.w + "승 " + r.l + "패" + (r.d ? " " + r.d + "무" : ""), "Online · " + r.w + "W " + r.l + "L" + (r.d ? " " + r.d + "D" : ""));
        };

        /* 주소에 ?room=ABCD 가 있으면 바로 그 방으로 / 새로고침이면 하던 방으로 */
        autoOnline = function () {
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
        };
    })();

    /* 시작 */
    paintSettings(); paintRecord();
    if (restore()) {
        refreshLegal(); draw();
        if (hist.length) showStart(true); else newGame();
    } else newGame();
    if (!legalCache) refreshLegal();
    if (autoOnline) autoOnline();
})();
