/* =========================================================
   체스 규칙 + 컴퓨터 (chess-engine.js) — 2026-12-26, 처음부터 직접 작성 (다른 체스 프로그램 코드 안 씀)
   - 판: 8×8, 칸 번호 i = y * 8 + x (y 0 = 위쪽 8줄(흑), y 7 = 아래쪽 1줄(백), x 0 = a)
   - 말 번호: 1 킹 · 2 퀸 · 3 룩 · 4 비숍 · 5 나이트 · 6 폰, 백(먼저) = 양수, 흑 = 음수
   - 수 번호: m = 승격말*10000 + 출발칸*100 + 도착칸 (승격이 아니면 승격말 = 0)
   - 판 상태 st: { b 말 배열, side 차례, castle 캐슬링 권리(1 백 킹쪽·2 백 퀸쪽·4 흑 킹쪽·8 흑 퀸쪽), ep 앙파상 칸(-1 없음), half 50수 세기, h1·h2 모양 번호 }
   - ⚠ 위쪽 "규칙" 부분은 온라인 서버(omok-online-worker.js)에도 똑같이 들어 있어요. 규칙을 고치면 서버도 같이!
   ========================================================= */
/* ===== 규칙 시작 ===== */
(function (global) {
    "use strict";
    var K = 1, Q = 2, R = 3, B = 4, N = 5, P = 6;
    function X(i) { return i & 7; }
    function Y(i) { return i >> 3; }
    function I(x, y) { return y * 8 + x; }
    function from(m) { return ((m / 100) | 0) % 100; }
    function to(m) { return m % 100; }
    function promo(m) { return (m / 10000) | 0; }

    /* 칸마다 갈 수 있는 자리를 미리 계산: RAY[방향][칸], 방향 0~3 곧게 · 4~7 대각선 */
    var DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    var RAY = [], KT = [], NT = [], i, d;
    for (d = 0; d < 8; d++) {
        RAY.push([]);
        for (i = 0; i < 64; i++) {
            var r = [], x = X(i) + DIRS[d][0], y = Y(i) + DIRS[d][1];
            while (x >= 0 && x < 8 && y >= 0 && y < 8) { r.push(I(x, y)); x += DIRS[d][0]; y += DIRS[d][1]; }
            RAY[d].push(r);
        }
    }
    for (i = 0; i < 64; i++) {
        var kt = [], nt = [];
        for (d = 0; d < 8; d++) if (RAY[d][i].length) kt.push(RAY[d][i][0]);
        [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(function (v) {
            var nx = X(i) + v[0], ny = Y(i) + v[1];
            if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) nt.push(I(nx, ny));
        });
        KT.push(kt); NT.push(nt);
    }

    /* 같은 모양 찾기용 번호 (정해진 씨앗이라 화면·서버가 늘 같은 값) */
    var seed = 20261226;
    function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }
    var Z1 = new Int32Array(13 * 64), Z2 = new Int32Array(13 * 64), ZC1 = new Int32Array(16), ZC2 = new Int32Array(16), ZE1 = new Int32Array(8), ZE2 = new Int32Array(8);
    for (i = 0; i < 13 * 64; i++) { Z1[i] = rnd(); Z2[i] = rnd(); }
    for (i = 0; i < 16; i++) { ZC1[i] = rnd(); ZC2[i] = rnd(); }
    for (i = 0; i < 8; i++) { ZE1[i] = rnd(); ZE2[i] = rnd(); }
    var ZS1 = rnd(), ZS2 = rnd();

    /* 말이 이 칸을 떠나거나 도착하면 사라지는 캐슬링 권리 */
    var CMASK = new Int32Array(64).fill(15);
    CMASK[60] = 12; CMASK[63] = 14; CMASK[56] = 13; CMASK[4] = 3; CMASK[7] = 11; CMASK[0] = 7;

    function rehash(st) {
        var a = 0, c = 0;
        for (var i = 0; i < 64; i++) if (st.b[i]) { a ^= Z1[(st.b[i] + 6) * 64 + i]; c ^= Z2[(st.b[i] + 6) * 64 + i]; }
        if (st.side < 0) { a ^= ZS1; c ^= ZS2; }
        a ^= ZC1[st.castle]; c ^= ZC2[st.castle];
        if (st.ep >= 0) { a ^= ZE1[st.ep & 7]; c ^= ZE2[st.ep & 7]; }
        st.h1 = a; st.h2 = c;
    }
    function initial() { return fromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"); }
    function fromFen(f) {
        var p = f.split(" "), b = new Int8Array(64), i = 0;
        p[0].split("").forEach(function (c) {
            if (c === "/") return;
            if (c >= "1" && c <= "8") { i += +c; return; }
            var t = " kqrbnp".indexOf(c.toLowerCase());
            b[i++] = c === c.toLowerCase() ? -t : t;
        });
        var cs = p[2] || "-", st = {
            b: b, side: p[1] === "b" ? -1 : 1,
            castle: (cs.indexOf("K") >= 0 ? 1 : 0) | (cs.indexOf("Q") >= 0 ? 2 : 0) | (cs.indexOf("k") >= 0 ? 4 : 0) | (cs.indexOf("q") >= 0 ? 8 : 0),
            ep: -1, half: +(p[4] || 0), h1: 0, h2: 0
        };
        if (p[3] && p[3] !== "-") {
            var e = I("abcdefgh".indexOf(p[3][0]), 8 - +p[3][1]);
            if (epUseful(b, e, st.side)) st.ep = e;
        }
        rehash(st);
        return st;
    }
    /* 앙파상 칸 e를 side 편 폰이 실제로 노릴 수 있나 */
    function epUseful(b, e, side) {
        var y = Y(e) + side, x = X(e);
        return (x > 0 && b[I(x - 1, y)] === side * P) || (x < 7 && b[I(x + 1, y)] === side * P);
    }

    /* 칸 s를 by 편이 공격하고 있나 */
    function attacked(b, s, by) {
        var i, t, l, d, r, p;
        l = NT[s]; for (i = 0; i < l.length; i++) if (b[l[i]] === by * N) return true;
        l = KT[s]; for (i = 0; i < l.length; i++) if (b[l[i]] === by) return true;
        var y = Y(s) + by, x = X(s);         // 백 폰(by=1)은 아래(y+1)에서 위로 잡음
        if (y >= 0 && y < 8) {
            if (x > 0 && b[y * 8 + x - 1] === by * P) return true;
            if (x < 7 && b[y * 8 + x + 1] === by * P) return true;
        }
        for (d = 0; d < 8; d++) {
            r = RAY[d][s];
            for (i = 0; i < r.length; i++) {
                p = b[r[i]]; if (!p) continue;
                t = p * by;
                if (t === Q || t === (d < 4 ? R : B)) return true;
                break;
            }
        }
        return false;
    }
    function kingOf(b, side) { for (var i = 0; i < 64; i++) if (b[i] === side) return i; return -1; }
    function inCheck(st, side) { side = side || st.side; return attacked(st.b, kingOf(st.b, side), -side); }

    /* 말이 움직이는 방법대로 갈 수 있는 수 (내 킹이 잡히는지는 아직 안 봄). capsOnly = 잡는 수·승격만 */
    function pseudoMoves(st, capsOnly) {
        var b = st.b, s = st.side, out = [], i, j, k, l, p, t, r, d;
        for (i = 0; i < 64; i++) {
            p = b[i] * s; if (p <= 0) continue;
            if (p === P) {
                var x = i & 7, f = i - 8 * s, last = (f >> 3) === (s > 0 ? 0 : 7);
                if (!b[f] && (!capsOnly || last)) {
                    if (last) addPromo(out, i, f);
                    else {
                        out.push(i * 100 + f);
                        if ((i >> 3) === (s > 0 ? 6 : 1) && !b[f - 8 * s]) out.push(i * 100 + f - 8 * s);
                    }
                }
                for (k = -1; k <= 1; k += 2) {
                    if (x + k < 0 || x + k > 7) continue;
                    t = f + k;
                    if (b[t] * s < 0) { if (last) addPromo(out, i, t); else out.push(i * 100 + t); }
                    else if (t === st.ep) out.push(i * 100 + t);
                }
            } else if (p === N || p === K) {
                l = p === N ? NT[i] : KT[i];
                for (j = 0; j < l.length; j++) { t = b[l[j]] * s; if (t < 0 || (t === 0 && !capsOnly)) out.push(i * 100 + l[j]); }
            } else {
                for (d = p === B ? 4 : 0; d < (p === R ? 4 : 8); d++) {
                    r = RAY[d][i];
                    for (j = 0; j < r.length; j++) {
                        t = b[r[j]] * s;
                        if (t > 0) break;
                        if (t < 0) { out.push(i * 100 + r[j]); break; }
                        if (!capsOnly) out.push(i * 100 + r[j]);
                    }
                }
            }
        }
        if (!capsOnly) {      // 캐슬링: 권리가 있고 사이가 비었으면 (체크 여부는 legal에서)
            var h = s > 0 ? 60 : 4, c = s > 0 ? st.castle : st.castle >> 2;
            if ((c & 1) && !b[h + 1] && !b[h + 2]) out.push(h * 100 + h + 2);
            if ((c & 2) && !b[h - 1] && !b[h - 2] && !b[h - 3]) out.push(h * 100 + h - 2);
        }
        return out;
    }
    function addPromo(out, f, t) { out.push(20000 + f * 100 + t, 50000 + f * 100 + t, 30000 + f * 100 + t, 40000 + f * 100 + t); }
    function isCastle(b, m) { var f = from(m), t = to(m); return (b[f] === 1 || b[f] === -1) && Math.abs(f - t) === 2; }
    /* 이 수를 두어도 내 킹이 안전한가 */
    function legal(st, m) {
        var s = st.side;
        if (isCastle(st.b, m)) {
            var f = from(m), t = to(m);
            if (attacked(st.b, f, -s) || attacked(st.b, (f + t) >> 1, -s) || attacked(st.b, t, -s)) return false;
            return true;
        }
        var u = makeMove(st, m), ok = !attacked(st.b, kingOf(st.b, s), -s);
        undoMove(st, m, u);
        return ok;
    }
    function legalMoves(st) { return pseudoMoves(st, false).filter(function (m) { return legal(st, m); }); }
    function hasLegal(st) { var l = pseudoMoves(st, false); for (var i = 0; i < l.length; i++) if (legal(st, l[i])) return true; return false; }

    /* 두기. 돌려주는 값은 되돌리기용: [잡은 말, 잡은 칸, 캐슬링 권리, 앙파상, 50수 세기, h1, h2] */
    function makeMove(st, m) {
        var b = st.b, f = from(m), t = to(m), pr = promo(m), p = b[f], s = st.side, a = p * s;
        var cs = t, h1 = st.h1, h2 = st.h2, z;
        if (a === P && t === st.ep && !b[t]) cs = t + 8 * s;       // 앙파상: 지나간 폰을 잡음
        var cap = b[cs], u = [cap, cs, st.castle, st.ep, st.half, h1, h2];
        if (cap) { z = (cap + 6) * 64 + cs; h1 ^= Z1[z]; h2 ^= Z2[z]; b[cs] = 0; }
        z = (p + 6) * 64 + f; h1 ^= Z1[z]; h2 ^= Z2[z]; b[f] = 0;
        var np = pr ? pr * s : p;
        z = (np + 6) * 64 + t; h1 ^= Z1[z]; h2 ^= Z2[z]; b[t] = np;
        if (a === K && (t - f === 2 || f - t === 2)) {             // 캐슬링: 룩도 옮김
            var rf = t > f ? f + 3 : f - 4, rt = (f + t) >> 1, rk = s * R;
            z = (rk + 6) * 64 + rf; h1 ^= Z1[z]; h2 ^= Z2[z]; b[rf] = 0;
            z = (rk + 6) * 64 + rt; h1 ^= Z1[z]; h2 ^= Z2[z]; b[rt] = rk;
        }
        h1 ^= ZC1[st.castle]; h2 ^= ZC2[st.castle];
        st.castle &= CMASK[f] & CMASK[t];
        h1 ^= ZC1[st.castle]; h2 ^= ZC2[st.castle];
        if (st.ep >= 0) { h1 ^= ZE1[st.ep & 7]; h2 ^= ZE2[st.ep & 7]; }
        st.ep = -1;
        if (a === P && (t - f === 16 || f - t === 16) && epUseful(b, (f + t) >> 1, -s)) {
            st.ep = (f + t) >> 1; h1 ^= ZE1[st.ep & 7]; h2 ^= ZE2[st.ep & 7];
        }
        st.half = (cap || a === P) ? 0 : st.half + 1;
        st.side = -s; st.h1 = h1 ^ ZS1; st.h2 = h2 ^ ZS2;
        return u;
    }
    function undoMove(st, m, u) {
        var b = st.b, f = from(m), t = to(m), s = -st.side, p = promo(m) ? s * P : b[t];
        b[t] = 0; b[f] = p;
        if (u[0]) b[u[1]] = u[0];
        if (p === s && (t - f === 2 || f - t === 2)) {
            b[(f + t) >> 1] = 0; b[t > f ? f + 3 : f - 4] = s * R;
        }
        st.side = s; st.castle = u[2]; st.ep = u[3]; st.half = u[4]; st.h1 = u[5]; st.h2 = u[6];
    }

    /* 남은 말로는 아무도 체크메이트를 만들 수 없나: 킹만 / 킹+비숍·나이트 하나 / 같은 색 칸 비숍끼리만 */
    function deadPosition(b) {
        var n = 0, bis = [0, 0], kn = 0;
        for (var i = 0; i < 64; i++) {
            var t = Math.abs(b[i]); if (!t || t === K) continue;
            if (t === Q || t === R || t === P) return false;
            n++;
            if (t === N) kn++; else bis[(X(i) + Y(i)) & 1]++;
        }
        return n <= 1 || (!kn && (!bis[0] || !bis[1]));
    }
    function bareKing(b, side) { for (var i = 0; i < 64; i++) if (b[i] * side > 1) return false; return true; }
    function key(st) { return st.h1 + ":" + st.h2; }
    /* 처음 판부터 다시 두어 지금 판 만들기: { st, caps[수마다 잡은 말], keys[모양 번호], undo } */
    function replay(moves) {
        var st = initial(), caps = [], keys = [key(st)], undo = [];
        for (var i = 0; i < moves.length; i++) { var u = makeMove(st, moves[i]); undo.push(u); caps.push([u[0], u[1]]); keys.push(key(st)); }
        return { st: st, caps: caps, keys: keys, undo: undo };
    }
    /* 판이 끝났나: "mate" 체크메이트 / "stalemate" 둘 수 없음 / "material" 말 부족 / "fifty" 50수 / "repeat" 같은 모양 3번 / null 계속 */
    function outcome(st, keys) {
        if (!hasLegal(st)) return inCheck(st) ? "mate" : "stalemate";
        if (deadPosition(st.b)) return "material";
        if (st.half >= 100) return "fifty";
        if (keys) { var k = key(st), n = 0; for (var i = 0; i < keys.length; i++) if (keys[i] === k) n++; if (n >= 3) return "repeat"; }
        return null;
    }
    function name(i) { return "abcdefgh"[X(i)] + (8 - Y(i)); }

    global.Chess = {
        K: K, Q: Q, R: R, B: B, N: N, P: P, X: X, Y: Y, I: I, from: from, to: to, promo: promo, name: name,
        initial: initial, fromFen: fromFen, legalMoves: legalMoves, pseudoMoves: pseudoMoves, legal: legal, isCastle: isCastle,
        inCheck: inCheck, attacked: attacked, kingOf: kingOf, makeMove: makeMove, undoMove: undoMove,
        replay: replay, outcome: outcome, key: key, bareKing: bareKing, deadPosition: deadPosition
    };
})(typeof window !== "undefined" ? window : globalThis);
/* ===== 규칙 끝 ===== */

/* =========================================================
   컴퓨터 — 알파베타 탐색 + 잡기 수 끝까지 보기 (서버에는 안 들어가는 부분)
   쉬움 = 1수 앞 + 크게 흔들기 / 보통 = 2수 앞 / 어려움 = 1.5초 안에서 깊게
   ========================================================= */
(function (global) {
    "use strict";
    var C = global.Chess, MATE = 100000;
    var VAL = [0, 0, 950, 500, 330, 320, 100], PH = [0, 0, 4, 2, 1, 1, 0];
    /* 자리 점수 (백 기준, 가운데에서 먼 정도와 앞으로 나간 정도로 계산) */
    var MG = [], EG = [];
    (function () {
        for (var t = 0; t <= 6; t++) { MG.push(new Int16Array(64)); EG.push(new Int16Array(64)); }
        for (var i = 0; i < 64; i++) {
            var x = i & 7, y = i >> 3, fx = Math.abs(x - 3.5), md = fx + Math.abs(y - 3.5), adv = 6 - y;
            MG[5][i] = 24 - 9 * md; EG[5][i] = 16 - 6 * md;
            MG[4][i] = 14 - 4 * md - (y === 7 ? 8 : 0); EG[4][i] = 10 - 3 * md;
            MG[3][i] = (y === 1 ? 16 : 0) + (y === 7 && fx < 2 ? 8 : 0); EG[3][i] = y === 1 ? 12 : 0;
            MG[2][i] = 4 - 2 * md + (y < 5 ? -4 : 0); EG[2][i] = 16 - 5 * md;
            MG[1][i] = (y === 7 ? 0 : -28 * (7 - y)) + (y === 7 && (x === 6 || x === 1 || x === 2) ? 30 : 0) - (fx < 2 ? 12 : 0);
            EG[1][i] = 36 - 11 * md;
            if (y > 0 && y < 7) {
                MG[6][i] = [0, 2, 6, 14, 28, 60][adv] + (fx < 1 ? (adv === 0 ? -14 : adv < 4 ? 16 : 6) : fx < 2 && adv > 0 ? 6 : 0);
                EG[6][i] = [0, 6, 16, 34, 62, 110][adv];
            }
        }
    })();
    var wf = new Int8Array(10), bf = new Int8Array(10), wt = new Int8Array(10);
    function evaluate(st) {
        var b = st.b, mg = 0, eg = 0, ph = 0, i, p, t, x, wb = 0, bb = 0;
        wf.fill(0); bf.fill(0); wt.fill(9);
        for (i = 0; i < 64; i++) {
            p = b[i]; if (!p) continue;
            if (p > 0) {
                mg += VAL[p] + MG[p][i]; eg += VAL[p] + EG[p][i]; ph += PH[p];
                if (p === 6) { x = (i & 7) + 1; wf[x]++; } else if (p === 4) wb++;
            } else {
                t = -p; mg -= VAL[t] + MG[t][i ^ 56]; eg -= VAL[t] + EG[t][i ^ 56]; ph += PH[t];
                if (t === 6) { x = (i & 7) + 1; bf[x]++; if (wt[x] === 9) wt[x] = i >> 3; } else if (t === 4) bb++;
            }
        }
        if (wb > 1) { mg += 25; eg += 40; } if (bb > 1) { mg -= 25; eg -= 40; }
        /* 폰 모양: 겹폰·외톨이·통과한 폰, 룩의 열린 줄 */
        var firstB = wt, wLast = new Array(10).fill(-1);
        for (i = 63; i >= 0; i--) if (b[i] === 6 && wLast[(i & 7) + 1] < 0) wLast[(i & 7) + 1] = i >> 3;
        for (i = 0; i < 64; i++) {
            p = b[i]; if (!p) continue; x = (i & 7) + 1; var y = i >> 3;
            if (p === 6) {
                if (wf[x] > 1) { mg -= 6; eg -= 10; }
                if (!wf[x - 1] && !wf[x + 1]) { mg -= 10; eg -= 12; }
                if (y <= firstB[x] && y <= firstB[x - 1] && y <= firstB[x + 1]) { mg += 4 * (6 - y); eg += 14 * (6 - y); }
            } else if (p === -6) {
                if (bf[x] > 1) { mg += 6; eg += 10; }
                if (!bf[x - 1] && !bf[x + 1]) { mg += 10; eg += 12; }
                if (y >= wLast[x] && y >= wLast[x - 1] && y >= wLast[x + 1]) { mg -= 4 * (y - 1); eg -= 14 * (y - 1); }
            } else if (p === 3) { if (!wf[x]) mg += bf[x] ? 8 : 16; }
            else if (p === -3) { if (!bf[x]) mg -= wf[x] ? 8 : 16; }
        }
        /* 끝판: 이기는 쪽이 상대 킹을 구석으로 몰고 내 킹을 가까이 */
        if (ph <= 8) {
            var adv = eg > 250 ? 1 : eg < -250 ? -1 : 0;
            if (adv) {
                var ek = C.kingOf(b, -adv), mk = C.kingOf(b, adv);
                var edge = Math.abs((ek & 7) - 3.5) + Math.abs((ek >> 3) - 3.5);
                var near = 14 - Math.abs((ek & 7) - (mk & 7)) - Math.abs((ek >> 3) - (mk >> 3));
                eg += adv * (edge * 9 + near * 4);
            }
        }
        if (ph > 24) ph = 24;
        var v = (mg * ph + eg * (24 - ph)) / 24;
        return (st.side > 0 ? v : -v) + 8 | 0;
    }

    var TSZ = 1 << 18, tk = null, tm, ts, td, tf;
    var nodes, stopAt, stopped, killers, histo, past;
    function late() { if ((++nodes & 1023) === 0 && Date.now() > stopAt) stopped = true; return stopped; }
    function order(st, list, hm, ply) {
        var b = st.b, sc = new Array(list.length), i, m, f, t, c;
        for (i = 0; i < list.length; i++) {
            m = list[i]; f = C.from(m); t = C.to(m); c = Math.abs(b[t]);
            sc[i] = m === hm ? 1e9 : c ? 1e7 + VAL[c] * 16 - VAL[Math.abs(b[f])] : m >= 20000 ? 9e6 + (m < 30000 ? 1 : 0) :
                    killers && (killers[ply * 2] === m || killers[ply * 2 + 1] === m) ? 8e6 : histo ? histo[f * 64 + t] : 0;
        }
        for (i = 1; i < list.length; i++) {
            var v = sc[i], mv = list[i], j = i - 1;
            while (j >= 0 && sc[j] < v) { sc[j + 1] = sc[j]; list[j + 1] = list[j]; j--; }
            sc[j + 1] = v; list[j + 1] = mv;
        }
        return list;
    }
    function quiesce(st, a, be, ply) {
        if (late()) return 0;
        var v = evaluate(st);
        if (v >= be || ply > 60) return v;
        if (v > a) a = v;
        var s = st.side, list = order(st, C.pseudoMoves(st, true), 0, 0);
        for (var i = 0; i < list.length; i++) {
            var m = list[i];
            if (m >= 30000) continue;                                                  // 승격은 퀸만 봐요
            if (m < 10000 && v + VAL[Math.abs(st.b[C.to(m)]) || 6] + 150 < a) continue;     // 잡아도 모자람
            var u = C.makeMove(st, m);
            if (C.attacked(st.b, C.kingOf(st.b, s), -s)) { C.undoMove(st, m, u); continue; }
            var r = -quiesce(st, -be, -a, ply + 1);
            C.undoMove(st, m, u);
            if (stopped) return 0;
            if (r > v) v = r;
            if (r > a) { a = r; if (a >= be) return a; }
        }
        return v;
    }
    function isPast(st) {
        for (var i = past.length - 3, n = st.half; i >= 0 && n >= 0; i -= 2, n -= 2) if (past[i] === st.h1) return true;
        return false;
    }
    function hasBig(b, s) { for (var i = 0; i < 64; i++) { var p = b[i] * s; if (p > 1 && p < 6) return true; } return false; }
    function search(st, depth, a, be, ply, canNull) {
        if (late()) return 0;
        if (ply && (st.half >= 100 || isPast(st) || C.deadPosition(st.b))) return 0;
        var s = st.side, check = C.attacked(st.b, C.kingOf(st.b, s), -s);
        if (check) depth++;
        if (depth <= 0) return quiesce(st, a, be, ply);
        var h = st.h1 & (TSZ - 1), hm = 0, a0 = a;
        if (tk[h] === st.h2) {
            hm = tm[h];
            if (ply && td[h] >= depth) {
                var q = ts[h]; if (q > MATE - 500) q -= ply; else if (q < -MATE + 500) q += ply;
                if (tf[h] === 0 || (tf[h] === 1 && q >= be) || (tf[h] === 2 && q <= a)) return q;
            }
        }
        var r, u, i, m;
        if (canNull && !check && depth >= 3 && be < MATE - 500 && hasBig(st.b, s) && evaluate(st) >= be) {     // 한 번 쉬어도 이기면 더 안 봄
            var oe = st.ep, o1 = st.h1, o2 = st.h2, nx = { b: st.b, side: st.side, castle: st.castle, ep: st.ep, half: st.half, h1: o1, h2: o2 };
            nx.side = -s; nx.ep = -1; nx.half = 0; nx.h1 = o1 ^ 0x55aa1357; nx.h2 = o2 ^ 0x2468ace1;
            past.push(nx.h1);
            r = -search(nx, depth - 3, -be, -be + 1, ply + 1, false);
            past.pop();
            if (stopped) return 0;
            if (r >= be) return r > MATE - 500 ? be : r;
        }
        var list = order(st, C.pseudoMoves(st, false), hm, ply), best = -MATE * 2, bm = 0, n = 0;
        for (i = 0; i < list.length; i++) {
            m = list[i];
            if (C.isCastle(st.b, m) && !C.legal(st, m)) continue;
            var quiet = !st.b[C.to(m)] && m < 10000;
            u = C.makeMove(st, m);
            if (C.attacked(st.b, C.kingOf(st.b, s), -s)) { C.undoMove(st, m, u); continue; }
            n++; past.push(st.h1);
            if (n > 1) {
                var red = quiet && !check && depth >= 3 && n > 4 ? (n > 12 ? 2 : 1) : 0;
                r = -search(st, depth - 1 - red, -a - 1, -a, ply + 1, true);
                if (r > a && (red || r < be)) r = -search(st, depth - 1, -be, -a, ply + 1, true);
            } else r = -search(st, depth - 1, -be, -a, ply + 1, true);
            past.pop(); C.undoMove(st, m, u);
            if (stopped) return 0;
            if (r > best) { best = r; bm = m; }
            if (r > a) a = r;
            if (a >= be) {
                if (quiet) {
                    if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
                    var k = C.from(m) * 64 + C.to(m); histo[k] = Math.min(1e6, histo[k] + depth * depth);
                }
                break;
            }
        }
        if (!n) return check ? -MATE + ply : 0;
        tk[h] = st.h2; tm[h] = bm; td[h] = depth; tf[h] = best <= a0 ? 2 : best >= be ? 1 : 0;
        ts[h] = best > MATE - 500 ? best + ply : best < -MATE + 500 ? best - ply : best;
        return best;
    }

    /* 컴퓨터가 둘 수 고르기. moves = 처음부터 둔 수 목록 */
    function bestMove(moves, level) {
        var g = C.replay(moves), st = g.st, list = C.legalMoves(st);
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        if (!tk) { tk = new Int32Array(TSZ); tm = new Int32Array(TSZ); ts = new Int32Array(TSZ); td = new Int8Array(TSZ); tf = new Int8Array(TSZ); }
        tk.fill(0); td.fill(-1);
        killers = new Int32Array(400); histo = new Int32Array(4096); nodes = 0; stopped = false;
        past = g.keys.map(function (k) { return +k.split(":")[0]; });
        var t0 = Date.now(), i, m, u, sc, pick;
        if (level === "easy" || level === "normal") {
            stopAt = t0 + 800;
            var noise = level === "easy" ? 130 : 12, bestS = -1e9;
            pick = list[0];
            order(st, list, 0, 0);
            for (i = 0; i < list.length; i++) {
                m = list[i];
                if (m >= 30000) continue;
                u = C.makeMove(st, m); past.push(st.h1);
                sc = -(level === "easy" ? quiesce(st, -MATE, MATE, 1) : search(st, 1, -MATE, MATE, 1, false));
                if (level === "easy" && !C.legalMoves(st).length) sc = C.inCheck(st) ? MATE : 0;
                past.pop(); C.undoMove(st, m, u);
                if (stopped) break;
                if (sc < MATE - 500) sc += (Math.random() * 2 - 1) * noise;
                if (sc > bestS) { bestS = sc; pick = m; }
            }
            return pick;
        }
        /* 어려움: 한 수씩 더 깊게, 시간이 되면 멈춤. 첫 두 수는 비슷한 수 중에서 무작위 */
        stopAt = t0 + 1500; pick = list[0];
        var opening = moves.length < 4;
        order(st, list, 0, 0);
        for (var depth = 1; depth <= 24; depth++) {
            var a = -MATE * 2, bm = 0, cand = [];
            for (i = 0; i < list.length; i++) {
                m = list[i];
                u = C.makeMove(st, m); past.push(st.h1);
                var lo = opening ? a - 25 : a;
                sc = -search(st, depth - 1, -MATE * 2, -lo, 1, true);
                past.pop(); C.undoMove(st, m, u);
                if (stopped) break;
                if (sc > lo || !bm) cand.push([m, sc]);
                if (sc > a) { a = sc; bm = m; }
            }
            if (bm && (!stopped || i > 0)) {
                if (opening && !stopped) { cand = cand.filter(function (c) { return c[1] >= a - 20; }); pick = cand[(Math.random() * cand.length) | 0][0]; }
                else if (!opening) pick = bm;
                list.splice(list.indexOf(bm), 1); list.unshift(bm);
            }
            if (stopped || Math.abs(a) > MATE - 500 || (opening && depth >= 6)) break;
            if (Date.now() - t0 > 900) break;
        }
        return pick;
    }
    C.bestMove = bestMove; C.evaluate = evaluate;
    C._info = function () { return nodes; };

    /* 웹 워커로 불렸을 때: 화면이 안 멈추게 따로 계산 */
    if (typeof window === "undefined" && typeof importScripts === "function") {
        self.onmessage = function (e) { var d = e.data; self.postMessage({ id: d.id, move: bestMove(d.moves, d.level) }); };
    }
})(typeof window !== "undefined" ? window : globalThis);
