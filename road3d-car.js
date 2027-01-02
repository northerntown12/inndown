/* 로드 트립 3D — 자동차 만들기 (2027-01-02)
   사진·외부 모형 없이 숫자로 차체 모양을 만듦. 실제 차를 따라 하지 않은 우리만의 모양.
   buildCar(모양, 색) → { group, wheels, paint, brake } */
import * as T from "./road3d-lib.js?v=10";

/* 점들을 부드럽게 잇기 (넘치지 않는 곡선) */
export function curve(pts) {
    const n = pts.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
    for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    return function (x) {
        if (x <= pts[0][0]) return pts[0][1];
        if (x >= pts[n - 1][0]) return pts[n - 1][1];
        let i = 0; while (x > pts[i + 1][0]) i++;
        const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
    };
}
const mix = (a, b, t) => a + (b - a) * t;

/* 차 모양 표: 앞이 -z, 길이·폭은 미터 */
export const SHAPES = {
    sport: {
        L: 2.24, W: 0.97, nF: 5, nR: 8, wheelR: 0.345, wheelW: 0.27, arch: 0.4, axF: -1.34, axR: 1.33, sill: 0.17,
        deck: curve([[-2.24, 0.47], [-2.1, 0.6], [-1.6, 0.71], [-0.95, 0.81], [-0.4, 0.88], [0.9, 0.95], [1.6, 0.955], [2.05, 0.95], [2.24, 0.86]]),
        side: curve([[-2.24, 0.45], [-2.05, 0.6], [-1.36, 0.8], [-0.7, 0.775], [0, 0.785], [0.7, 0.87], [1.32, 0.95], [1.9, 0.93], [2.24, 0.84]]),
        plan: curve([[-2.24, 0.955], [-1.34, 0.985], [-0.3, 0.94], [0.3, 0.945], [1.3, 1], [2.24, 0.965]]),
        cab: [-0.95, 1.86], roof: curve([[-0.95, 0.8], [-0.55, 0.99], [-0.12, 1.165], [0.25, 1.215], [0.6, 1.195], [1.2, 1.07], [1.86, 0.94]]),
        cabW: curve([[-0.95, 0.74], [-0.4, 0.8], [0.4, 0.8], [1.2, 0.74], [1.86, 0.6]]), roofZ: [-0.1, 0.78], rearGlass: 0.9, tail: "strip", spokes: 10
    },
    sedan: {
        L: 2.4, W: 0.92, nF: 5, nR: 7, wheelR: 0.33, wheelW: 0.22, arch: 0.38, axF: -1.42, axR: 1.38, sill: 0.2,
        deck: curve([[-2.4, 0.6], [-2.2, 0.74], [-1.5, 0.87], [-0.9, 0.95], [0.5, 1], [1.6, 1.04], [2.2, 1.04], [2.4, 0.95]]),
        side: curve([[-2.4, 0.56], [-2.15, 0.74], [-1.4, 0.88], [-0.5, 0.9], [0.6, 0.94], [1.5, 1], [2.1, 1], [2.4, 0.9]]),
        plan: curve([[-2.4, 0.95], [-1.4, 1], [0, 0.98], [1.4, 1], [2.4, 0.95]]),
        cab: [-1.0, 1.9], roof: curve([[-1, 0.94], [-0.3, 1.32], [0.15, 1.44], [0.7, 1.43], [1.25, 1.28], [1.9, 1.03]]),
        cabW: curve([[-1, 0.76], [-0.3, 0.8], [0.9, 0.79], [1.9, 0.66]]), roofZ: [-0.2, 1.0], rearGlass: 1.1, tail: "pair", spokes: 5
    },
    van: {
        L: 2.45, W: 0.95, nF: 6, nR: 12, wheelR: 0.35, wheelW: 0.22, arch: 0.4, axF: -1.5, axR: 1.45, sill: 0.24,
        deck: curve([[-2.45, 0.7], [-2.25, 0.92], [-1.8, 1.06], [-1.3, 1.1], [2.3, 1.12], [2.45, 1.08]]),
        side: curve([[-2.45, 0.66], [-2.2, 0.9], [-1.6, 1.02], [0, 1.04], [2.3, 1.06], [2.45, 1.02]]),
        plan: curve([[-2.45, 0.96], [-1.4, 1], [2.45, 0.99]]),
        cab: [-1.75, 2.42], roof: curve([[-1.75, 1.04], [-1.2, 1.55], [-0.75, 1.83], [0, 1.9], [2, 1.9], [2.25, 1.84], [2.42, 1.1]]),
        cabW: curve([[-1.75, 0.8], [-1, 0.86], [2.1, 0.87], [2.42, 0.82]]), roofZ: [-0.72, 2.2], rearGlass: 2.22, tail: "pair", spokes: 5
    },
    /* --- 고를 수 있는 차 3종 (sq = 네모난 정도, pil = 옆 창 사이 기둥, bed = 짐칸) --- */
    lux: {
        L: 2.5, W: 0.95, nF: 6, nR: 9, wheelR: 0.365, wheelW: 0.25, arch: 0.415, axF: -1.55, axR: 1.5, sill: 0.2, sq: 0.35, tum: 0.9,
        deck: curve([[-2.5, 0.72], [-2.36, 0.86], [-1.6, 0.97], [-0.95, 1.02], [0.6, 1.06], [1.6, 1.09], [2.3, 1.1], [2.5, 1.05]]),
        side: curve([[-2.5, 0.68], [-2.32, 0.83], [-1.5, 0.94], [-0.5, 0.965], [0.6, 1.0], [1.5, 1.04], [2.25, 1.05], [2.5, 0.99]]),
        plan: curve([[-2.5, 0.96], [-1.5, 1], [0, 0.985], [1.5, 1], [2.5, 0.96]]),
        cab: [-1.05, 1.74], roof: curve([[-1.05, 1.0], [-0.5, 1.32], [-0.02, 1.475], [0.5, 1.5], [0.95, 1.445], [1.35, 1.285], [1.74, 1.08]]),
        cabW: curve([[-1.05, 0.78], [-0.3, 0.82], [0.9, 0.81], [1.74, 0.7]]), roofZ: [-0.14, 1.0], rearGlass: 1.08, pil: [[0.37, 0.43]], tail: "own", spokes: 14,
        eye: [1.3, -0.55], tg: [0.7, 0.83, 2.6], plate: [0, 0.56], look: 0.08
    },
    off: {
        L: 2.14, W: 0.95, nF: 11, nR: 16, wheelR: 0.44, wheelW: 0.29, arch: 0.5, axF: -1.32, axR: 1.28, sill: 0.5, sq: 1, tum: 0.3, wo: 0.05,
        deck: curve([[-2.14, 1.06], [-2.02, 1.15], [-0.95, 1.21], [2.14, 1.22]]), side: curve([[-2.14, 1.03], [-2.0, 1.12], [-0.9, 1.17], [2.14, 1.18]]),
        plan: curve([[-2.14, 0.96], [-1.3, 0.99], [0, 1], [2.14, 0.985]]),
        cab: [-1.0, 2.1], roof: curve([[-1.0, 1.15], [-0.76, 1.6], [-0.56, 1.89], [-0.1, 1.965], [1.8, 1.95], [1.99, 1.9], [2.1, 1.2]]),
        cabW: curve([[-1, 0.84], [-0.5, 0.87], [2.1, 0.87]]), roofZ: [-0.52, 1.95], rearGlass: 1.99, pil: [[-0.52, -0.47], [0.28, 0.38], [1.1, 1.22], [1.84, 1.95]], tail: "own", spokes: 6,
        eye: [1.62, -0.9], tg: [0.8, 1.0, 2.24], plate: [-0.55, 0.77], rr: 0.64, dark: 1, look: 0.3, cam: 1.42
    },
    truck: {
        L: 2.78, W: 1.0, nF: 10, nR: 18, wheelR: 0.435, wheelW: 0.29, arch: 0.5, axF: -1.78, axR: 1.62, sill: 0.47, sq: 0.8, tum: 0.45, wo: 0.03,
        deck: curve([[-2.78, 1.05], [-2.64, 1.17], [-2.2, 1.22], [-1.1, 1.25], [2.78, 1.24]]), side: curve([[-2.78, 1.01], [-2.6, 1.12], [-1.7, 1.18], [-0.6, 1.17], [0.6, 1.18], [1.6, 1.215], [2.78, 1.21]]),
        plan: curve([[-2.78, 0.965], [-1.75, 1], [-0.4, 0.975], [1.6, 1], [2.78, 0.985]]),
        cab: [-1.2, 0.56], roof: curve([[-1.2, 1.18], [-0.78, 1.57], [-0.42, 1.85], [-0.05, 1.93], [0.28, 1.92], [0.4, 1.86], [0.56, 1.22]]),
        cabW: curve([[-1.2, 0.84], [-0.5, 0.88], [0.56, 0.87]]), roofZ: [-0.36, 0.38], rearGlass: 0.4, pil: [[0.27, 0.38]], bed: [0.7, 2.66, 0.94], tail: "own", spokes: 6,
        eye: [1.66, -0.95], tg: [0.86, 1.0, 2.88], plate: [0, 0.6], rr: 0.68, look: 0.3, cam: 1.18
    }
};

/* 격자 → 면. cell(i,j)이 준 이름끼리 묶음. 묶음이 달라도 결은 이어지게 법선은 한꺼번에 계산 */
function grid(rows, cell) {
    const R = rows.length, C = rows[0].length, pos = new Float32Array(R * C * 3), parts = {}, all = [];
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) pos.set(rows[i][j], (i * C + j) * 3);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) {
        const a = i * C + j, b = a + 1, c = a + C, d = c + 1, k = cell ? cell(i, j) : "a";
        if (!k) continue;
        (parts[k] = parts[k] || []).push(a, b, c, b, d, c); all.push(a, b, c, b, d, c);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(all); g.computeVertexNormals();
    const out = {};
    for (const k in parts) { const q = new T.BufferGeometry(); q.setAttribute("position", g.attributes.position); q.setAttribute("normal", g.attributes.normal); q.setIndex(parts[k]); out[k] = compact(q); }
    return out;
}
function compact(g) {   // 안 쓰는 점 빼기
    const idx = g.index.array, map = new Map(), P = [], N = [], I = [], p = g.attributes.position.array, n = g.attributes.normal.array;
    for (const v of idx) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); } I.push(map.get(v)); }
    const q = new T.BufferGeometry(); q.setAttribute("position", new T.Float32BufferAttribute(P, 3)); q.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); q.setIndex(I); return q;
}
/* 조종점 → 부드러운 선(캣멀롬) */
function spline(cp, n) {
    const out = [], S = cp.length - 1;
    for (let k = 0; k <= n; k++) {
        const u = k / n * S, i = Math.min(S - 1, Math.floor(u)), t = u - i;
        const a = cp[Math.max(0, i - 1)], b = cp[i], c = cp[i + 1], d = cp[Math.min(S, i + 2)];
        const f = q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
        out.push([f(0), f(1)]);
    }
    return out;
}
const mirror = half => half.concat(half.slice(0, -1).reverse().map(p => [-p[0], p[1]]));

function loftBody(S, seg, low) {
    const K = S.sq || 0, B = S.bed, zs = [], na = low ? 8 : 14, nm = low ? 13 : 30, ne = low ? 5 : 9, add = z => zs.push(Math.max(-S.L, Math.min(S.L, z)));
    for (let i = 0; i <= ne; i++) { const e = 0.34 * Math.pow(i / ne, 2.2); add(-S.L + e); add(S.L - e); }
    for (let i = 1; i < nm; i++) add(mix(-S.L + 0.34, S.L - 0.34, i / nm));
    for (const ax of [S.axF, S.axR]) { for (let i = 0; i <= na; i++) add(ax - S.arch * Math.cos(Math.PI * i / na)); add(ax - S.arch - 0.002); add(ax + S.arch + 0.002); }
    if (B) for (const q of [B[0], B[1]]) { add(q - 0.001); add(q + 0.001); }
    zs.sort((a, b) => a - b);
    const Z = zs.filter((z, i) => !i || z - zs[i - 1] > 0.0011);
    const rows = Z.map(z => {
        const t = Math.abs(z) / S.L, n = z < 0 ? S.nF : S.nR, w = S.W * S.plan(z) * Math.max(0.0, Math.pow(Math.max(0, 1 - Math.pow(t, n)), 1 / n));
        let yb = S.sill + 0.05 * Math.pow(t, 10);
        for (const ax of [S.axF, S.axR]) { const q = z - ax; if (Math.abs(q) <= S.arch + 0.0005) yb = Math.max(yb, S.wheelR + Math.sqrt(Math.max(0, S.arch * S.arch - q * q))); }
        const ys = Math.max(S.side(z), yb + 0.03), yc = Math.max(S.deck(z), yb + 0.03), h = ys - yb;
        const half = spline([[w * 0.95, yb], [w * 0.995, yb + h * 0.3], [w, yb + h * 0.55], [w * mix(0.975, 0.99, K), yb + h * 0.8], [w * mix(0.9, 0.962, K), ys - h * 0.02], [w * mix(0.78, 0.9, K), mix(ys, yc, 0.3) + 0.012], [w * 0.4, mix(ys, yc, 0.85) + 0.006], [0, yc]], seg);
        if (B && z > B[0] && z < B[1]) {      // 짐칸: 난간까지 올라간 뒤 바닥으로 내려감
            const n1 = Math.round(seg * 0.6), out = spline([[w * 0.95, yb], [w * 0.995, yb + h * 0.3], [w, yb + h * 0.55], [w * 0.99, yb + h * 0.8], [w * 0.965, ys]], n1), inn = [[w * 0.89, ys + 0.004], [w * 0.885, B[2]], [0, B[2]]], m = seg - n1;
            for (let i = 1; i <= m; i++) out.push(i <= 2 ? inn[i - 1] : [inn[1][0] * (1 - (i - 2) / (m - 2)), B[2]]); return mirror(out).map(p => [p[0], p[1], z]);
        }
        return mirror(half).map(p => [p[0], p[1], z]);
    });
    return grid(rows, null).a;
}
function loftCabin(S, seg, low) {
    const [z0, z1] = S.cab, N = low ? 20 : 44, rows = [], Z = [];
    for (let i = 0; i <= N; i++) Z.push(mix(z0, z1, i / N));
    for (const e of [S.roofZ[0], S.roofZ[1], S.rearGlass]) { let b = 0; Z.forEach((z, i) => { if (Math.abs(z - e) < Math.abs(Z[b] - e)) b = i; }); Z[b] = e; }
    if (S.pil) { for (const p of S.pil) for (const e of p) if (!Z.some(z => Math.abs(z - e) < 0.004)) Z.push(e); Z.sort((a, b) => a - b); }
    for (const z of Z) {
        const yb = S.side(z) - 0.05, top = Math.max(S.roof(z), yb + 0.01), h = top - yb, w = S.cabW(z), c = Math.max(0.55, 1 - 0.34 * Math.min(1, h / 0.5) * (S.tum || (S === SHAPES.van ? 0.35 : 1)));
        const half = spline([[w, yb], [mix(w, w * c, 0.35), yb + h * 0.36], [mix(w, w * c, 0.72), yb + h * 0.7], [w * c * 0.97, yb + h * 0.9], [w * c * 0.8, yb + h * 0.975], [w * c * 0.4, top - h * 0.004], [0, top]], seg);
        rows.push(mirror(half).map(p => [p[0], p[1], z]));
    }
    const C = rows[0].length - 1;
    return grid(rows, (i, j) => {
        const z = (Z[i] + Z[i + 1]) / 2, v = Math.min(j, C - 1 - j) / seg;      // v: 0 옆 아래 → 1 지붕 가운데
        if (S.pil && v < 0.52 && S.pil.some(p => z > p[0] && z < p[1])) return "paint";
        if (z > S.roofZ[0] && z < S.roofZ[1]) return v > (S.sq > 0.5 ? 0.47 : 0.52) ? "paint" : (S === SHAPES.van && z > 0.35 && v < 0.52) ? "paint" : "glass";
        if (z < S.roofZ[0]) return v > 0.5 && v < 0.6 ? "paint" : "glass";
        if (z >= S.rearGlass) return v < 0.6 ? "paint" : "glass";
        return v > 0.5 && v < 0.62 ? "paint" : v >= 0.62 ? "glass" : "glass";
    });
}
/* 차체 겉면에 딱 붙는 조각: 바깥에서 광선을 쏘아 닿는 자리를 찾음 */
function patcher(mesh) {
    /* 세모들을 방향마다 바둑판 칸에 나눠 담아, 쏜 자리의 칸만 살펴봄 (전부 살피는 것보다 수십 배 빠름) */
    const tri = []; for (const m of mesh) { const p = m.geometry.attributes.position.array, ix = m.geometry.index ? m.geometry.index.array : null, n = ix ? ix.length : p.length / 3; for (let i = 0; i < n; i += 3) { const t = []; for (let k = 0; k < 3; k++) { const q = (ix ? ix[i + k] : i + k) * 3; t.push(p[q], p[q + 1], p[q + 2]); } tri.push(t); } }
    const N = 56, H = 3.2, cell = v => Math.max(0, Math.min(N - 1, Math.floor((v + H) / (2 * H) * N))), boxes = [];
    const bins = ax => boxes[ax] || (boxes[ax] = (() => { const a = (ax + 1) % 3, b = (ax + 2) % 3, g = Array.from({ length: N * N }, () => []); for (const t of tri) { const a0 = cell(Math.min(t[a], t[a + 3], t[a + 6])), a1 = cell(Math.max(t[a], t[a + 3], t[a + 6])), b0 = cell(Math.min(t[b], t[b + 3], t[b + 6])), b1 = cell(Math.max(t[b], t[b + 3], t[b + 6])); for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) g[i * N + j].push(t); } return g; })());
    function hit(p, dir) {
        const ax = dir[0] ? 0 : dir[1] ? 1 : 2, a = (ax + 1) % 3, b = (ax + 2) % 3, x = p[a], y = p[b], sg = Math.sign(dir[ax]); let best = Infinity;
        for (const t of bins(ax)[cell(x) * N + cell(y)]) { const x0 = t[a], y0 = t[b], x1 = t[a + 3] - x0, y1 = t[b + 3] - y0, x2 = t[a + 6] - x0, y2 = t[b + 6] - y0, D = x1 * y2 - x2 * y1; if (Math.abs(D) < 1e-12) continue; const u = ((x - x0) * y2 - x2 * (y - y0)) / D, v = (x1 * (y - y0) - (x - x0) * y1) / D; if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue; const q = (t[ax] + u * (t[ax + 3] - t[ax]) + v * (t[ax + 6] - t[ax]) - p[ax]) * sg; if (q >= 0 && q < best) best = q; }
        if (best === Infinity) return null; const r = [p[0], p[1], p[2]]; r[ax] += best * sg; return r;
    }
    return function (dir, pts, nu, nv, lift) {     // pts(u,v) → 시작점, dir 방향으로 쏨
        const rows = [];
        for (let i = 0; i <= nu; i++) {
            const r = [];
            for (let j = 0; j <= nv; j++) {
                const h = hit(pts(i / nu, j / nv), dir);
                if (h) r.push([h[0] - dir[0] * lift, h[1] - dir[1] * lift, h[2] - dir[2] * lift]);
                else r.push(null);
            }
            rows.push(r);
        }
        const R = rows.length, C = rows[0].length, P = [], I = [];
        rows.forEach(r => r.forEach(p => P.push(...(p || [0, 0, 0]))));
        for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) if (rows[i][j] && rows[i + 1][j] && rows[i][j + 1] && rows[i + 1][j + 1]) { const a = i * C + j; I.push(a, a + 1, a + C, a + 1, a + C + 1, a + C); }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
    };
}
const clean = g => { for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k); return g.index ? g : g; };
function merge(list) { return T.mergeGeometries(list.map(g => { g = clean(g.index ? g.toNonIndexed() : g); return g; }), false); }
const at = (g, x, y, z, rx, ry, rz) => { const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)); m.setPosition(x, y, z); return g.applyMatrix4(m); };

/* ---------- 바퀴 ---------- */
function wheelGeo(S, fine) {
    const R = S.wheelR, w = S.wheelW / 2, seg = fine ? 40 : 14, V = (x, y) => new T.Vector2(x, y);
    const rr = R * (S.rr || (fine ? 0.76 : 0.7));
    const tire = new T.LatheGeometry([V(rr, -w * 0.92), V(R * 0.9, -w), V(R * 0.985, -w * 0.8), V(R, -w * 0.5), V(R, w * 0.5), V(R * 0.985, w * 0.8), V(R * 0.9, w), V(rr, w * 0.92)], seg);
    const rim = [new T.LatheGeometry([V(rr, w * 0.94), V(rr * 1.005, w * 0.99), V(rr * 0.95, w * 0.96), V(rr * 0.92, w * 0.6), V(rr * 0.9, -w * 0.9)], seg)];
    const n = S.spokes;
    for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, b = new T.BoxGeometry(rr * 0.86, w * 0.22, rr * (n > 6 ? 0.085 : 0.2), 3, 1, 1), p = b.attributes.position;
        for (let k = 0; k < p.count; k++) { const x = p.getX(k) + rr * 0.43, f = x / (rr * 0.86); p.setX(k, x + rr * 0.06); p.setY(k, p.getY(k) + w * mix(0.62, 0.9, f)); p.setZ(k, p.getZ(k) * mix(0.75, 1.5, f * f)); }
        b.computeVertexNormals(); b.rotateY(a); rim.push(b);
    }
    rim.push(at(new T.CylinderGeometry(rr * 0.17, rr * 0.2, w * 0.3, 20), 0, w * 0.68, 0));
    const disc = at(new T.CylinderGeometry(rr * 0.72, rr * 0.72, 0.02, seg), 0, w * 0.1, 0);
    const back = at(new T.CircleGeometry(rr * 0.95, seg), 0, -w * 0.3, 0, -Math.PI / 2);
    return { tire: merge([tire]), rim: merge(rim), disc: merge([disc]), back: merge([back]) };
}

let plateTex = null;
function plate() {
    if (plateTex) return plateTex;
    const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d");
    g.fillStyle = "#f4f4f0"; g.fillRect(0, 0, 256, 64); g.strokeStyle = "#333"; g.lineWidth = 3; g.strokeRect(4, 4, 248, 56);
    g.font = "800 34px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#1d2433"; g.fillText("WOW  2027", 128, 34);
    plateTex = new T.CanvasTexture(c); plateTex.colorSpace = T.SRGBColorSpace; return plateTex;
}

/* 모서리가 둥근 상자 */
function rbox(w, h, d, r, n) {
    const g = new T.BoxGeometry(w, h, d, n || 4, n || 4, n || 4), p = g.attributes.position, c = new T.Vector3(), q = new T.Vector3(), H = [w / 2 - r, h / 2 - r, d / 2 - r];
    for (let i = 0; i < p.count; i++) {
        q.fromBufferAttribute(p, i); const e = [w / 2, h / 2, d / 2], a = [q.x, q.y, q.z].map((v, k) => { const t = v / e[k] * 2; return Math.abs(t) >= 1 ? Math.sign(t) * (H[k] + r * Math.min(1, Math.abs(t) - 1 + (Math.abs(t) >= 1.999 ? 1 : 0))) : t * H[k]; });
        c.set(Math.max(-H[0], Math.min(H[0], a[0])), Math.max(-H[1], Math.min(H[1], a[1])), Math.max(-H[2], Math.min(H[2], a[2]))); q.set(a[0], a[1], a[2]).sub(c); if (q.lengthSq() > 1e-12) q.normalize().multiplyScalar(r); q.add(c); p.setXYZ(i, q.x, q.y, q.z);
    }
    g.computeVertexNormals(); return g;
}
/* 바퀴 위 덮개(검은 테) */
function flare(S, s, ax, out, r1) {
    const rows = [], r0 = S.arch - 0.012, xi = S.W * 0.9, xo = S.W + out;
    for (let i = 0; i <= 22; i++) { const a = mix(-0.16, Math.PI + 0.16, i / 22), c = (r, x) => [s * x, S.wheelR + Math.sin(a) * r, ax - Math.cos(a) * r]; rows.push([c(r0, xi), c(r0, xo), c(r1 - 0.02, xo), c(r1, xo - 0.02), c(r1 + 0.012, xi)]); }
    return grid(rows, null).a;
}
const bar = (x, y, z, w, h, d, rx, ry, rz) => at(new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
function pipeZ(x, y, z, r, len) { return at(new T.LatheGeometry([new T.Vector2(r, -len), new T.Vector2(r, 0), new T.Vector2(r * 0.88, 0.004), new T.Vector2(r * 0.84, -len * 0.7)], 20), x, y, z, Math.PI / 2); }
/* 차마다 다른 꾸밈 */
const DETAIL = {
    lux(c) {
        const { S, W, back, front, sideP, putAll } = c, L = S.L;
        /* 앞: 가로 은빛 살 그릴 + 가는 눈 */
        c.gloss.push(front(-0.43, 0.43, 0.42, 0.74, 30, 0.006, (x, v) => (v - 0.5) * 0.05 * (1 - Math.pow(x / 0.43, 2)))); for (let i = 0; i < 6; i++) c.chrome.push(front(-0.4, 0.4, 0.455 + i * 0.048, 0.465 + i * 0.048, 26, 0.016));
        c.chrome.push(front(-0.45, 0.45, 0.742, 0.756, 30, 0.014)); c.chrome.push(front(-0.45, 0.45, 0.404, 0.416, 30, 0.014)); for (const s of [-1, 1]) c.chrome.push(front(s * 0.44 - 0.008, s * 0.44 + 0.008, 0.41, 0.75, 1, 0.014));
        c.black.push(front(-W * 0.52, W * 0.52, 0.25, 0.33, 24, 0.006));
        for (const s of [-1, 1]) {
            const g = (a, b, lo, hi, l) => front(s > 0 ? a : -b, s > 0 ? b : -a, lo, hi, 16, l, x => (Math.abs(x) - a) / (b - a) * 0.03); c.lens.push(g(0.5, 0.86, 0.655, 0.745, 0.006)); c.head.push(g(0.52, 0.845, 0.717, 0.733, 0.014)); for (let i = 0; i < 3; i++) c.head.push(g(0.55 + i * 0.1, 0.61 + i * 0.1, 0.675, 0.7, 0.013));
            c.chrome.push(front(s > 0 ? W * 0.6 : -W * 0.86, s > 0 ? W * 0.86 : -W * 0.6, 0.285, 0.297, 10, 0.012));
        }
        /* 뒤: 한 줄로 이어진 가는 등 + 네모 배기구 */
        c.gloss.push(back(-W * 0.89, W * 0.89, 0.795, 0.865, 44, 0.006)); c.tail.push(back(-W * 0.88, W * 0.88, 0.838, 0.852, 50, 0.015)); for (const s of [-1, 1]) c.tail.push(back(s > 0 ? W * 0.56 : -W * 0.88, s > 0 ? W * 0.88 : -W * 0.56, 0.806, 0.826, 14, 0.015));
        c.black.push(back(-W * 0.76, W * 0.76, 0.265, 0.4, 30, 0.006)); c.chrome.push(back(-W * 0.76, W * 0.76, 0.402, 0.413, 30, 0.012)); for (const s of [-1, 1]) { c.chrome.push(at(rbox(0.25, 0.075, 0.08, 0.03), s * 0.5, 0.33, L - 0.005)); c.black.push(bar(s * 0.5, 0.33, L + 0.036, 0.2, 0.042, 0.006)); }
        c.line.push(back(-W * 0.72, W * 0.72, 0.955, 0.962, 30, 0.004));
        for (const s of [-1, 1]) {
            const P = (a, lo, hi, n, m, l, tilt) => a.push(sideP(s, (u, v) => [mix(n[0], n[1], u) + (v - 0.5) * (tilt || 0), mix(lo, hi, v)], m, 1, l));
            if (c.fine) { const D = (z, y1, t) => c.line.push(sideP(s, (u, v) => [z + 0.005 * (u * 2 - 1) + (v - 0.5) * t, mix(0.3, y1, v)], 1, 12, 0.003)); D(-0.72, 0.9, 0.05); D(0.4, 0.94, 0); D(1.2, 0.97, -0.28); c.line.push(sideP(s, (u, v) => [mix(-0.74, 1.06, u), 0.296 + 0.007 * v], 24, 1, 0.003)); c.line.push(putAll([0, -1, 0], (u, v) => { const z = mix(-1.1, -2.34, v); return [s * (mix(0.7, 0.5, v) + 0.005 * (u * 2 - 1)), 3, z]; }, 1, 18, 0.003)); }
            P(c.chrome, 0.845, 0.865, [0.16, 0.34], 6, 0.014); P(c.chrome, 0.875, 0.895, [0.94, 1.12], 6, 0.014); P(c.chrome, 0.275, 0.287, [-1.05, 1.02], 20, 0.008);
            /* 창 둘레 은빛 띠 */
            c.chrome.push(putAll([-s, 0, 0], (u, v) => { const z = mix(-0.8, 1.45, s > 0 ? 1 - u : u); return [s * 3, S.side(z) + 0.004 + 0.013 * v, z]; }, 40, 1, 0.006));
            c.paint.push(at(rbox(0.2, 0.12, 0.12, 0.05), s * 1.0, 1.09, -0.6, 0, s * 0.2, 0)); c.black.push(bar(s * 0.88, 1.03, -0.6, 0.16, 0.025, 0.06)); c.chrome.push(bar(s * 1.0, 1.06, -0.665, 0.16, 0.012, 0.01, 0, s * 0.2, 0));
        }
    },
    off(c) {
        const { S, W, back, front, sideP } = c, L = S.L, spare = wheelGeo(S, c.fine);
        /* 앞: 네모 그릴, 둥근 모서리 네모 등, 튼튼한 앞범퍼와 견인 고리 */
        c.gloss.push(front(-0.84, 0.84, 0.8, 1.02, 30, 0.008)); for (let i = 0; i < 3; i++) c.black.push(bar(0, 0.845 + i * 0.065, -L - 0.02, 0.98, 0.022, 0.03));
        for (const s of [-1, 1]) {
            c.lens.push(at(rbox(0.25, 0.19, 0.06, 0.03), s * 0.68, 0.91, -L - 0.005)); const k = s * 0.68, z = -L - 0.04; c.head.push(bar(k, 0.985, z, 0.2, 0.018, 0.012), bar(k, 0.835, z, 0.2, 0.018, 0.012), bar(k - 0.092, 0.91, z, 0.018, 0.16, 0.012), bar(k + 0.092, 0.91, z, 0.018, 0.16, 0.012), at(new T.CylinderGeometry(0.045, 0.045, 0.012, 20), k, 0.91, z, Math.PI / 2));
            c.chrome.push(at(new T.TorusGeometry(0.05, 0.014, 8, 18), s * 0.5, 0.56, -L - 0.17, 0, Math.PI / 2, 0)); c.head.push(at(new T.CylinderGeometry(0.045, 0.045, 0.01, 18), s * 0.74, 0.68, -L - 0.14, Math.PI / 2));
            for (const ax of [S.axF, S.axR]) c.black.push(flare(S, s, ax, 0.07, S.arch + 0.085));
            /* 옆 발판, 아래 검은 몰딩, 문 손잡이, 경첩 */
            c.black.push(at(rbox(0.16, 0.05, 1.5, 0.02), s * (W + 0.02), 0.44, -0.02)); for (const z2 of [-0.55, 0.5]) c.black.push(bar(s * (W - 0.1), 0.46, z2, 0.2, 0.03, 0.05));
            const P = (a, lo, hi, n, m, l) => a.push(sideP(s, (u, v) => [mix(n[0], n[1], u), mix(lo, hi, v)], m, 2, l)); P(c.black, 0.52, 0.62, [-0.74, 0.7], 16, 0.01);
            c.black.push(at(rbox(0.035, 0.035, 0.17, 0.012), s * (W + 0.012), 1.04, 0.14), at(rbox(0.035, 0.035, 0.17, 0.012), s * (W + 0.012), 1.04, 0.92));
            if (c.fine) { const D = z3 => c.line.push(sideP(s, (u, v) => [z3 + 0.006 * (u * 2 - 1), mix(0.52, 1.13, v)], 1, 10, 0.004)); D(-0.76); D(0.33); D(1.08); }
            c.black.push(at(rbox(0.24, 0.2, 0.1, 0.03), s * 1.07, 1.3, -0.72, 0, s * 0.15, 0), bar(s * 0.93, 1.24, -0.72, 0.14, 0.03, 0.05)); c.chrome.push(bar(s * 1.07, 1.3, -0.668, 0.19, 0.15, 0.004, 0, s * 0.15, 0));
            /* 지붕 짐받이 */
            c.black.push(at(rbox(0.045, 0.045, 2.1, 0.015), s * 0.68, 2.07, 0.72)); for (const z4 of [-0.25, 0.72, 1.68]) c.black.push(bar(s * 0.68, 2.0, z4, 0.04, 0.12, 0.05));
            c.tail.push(at(rbox(0.12, 0.3, 0.05, 0.02), s * 0.83, 1.0, L + 0.01)); c.gloss.push(at(rbox(0.15, 0.34, 0.04, 0.02), s * 0.83, 1.0, L + 0.002));
        }
        for (let i = 0; i < 7; i++) c.black.push(bar(0, 2.06, -0.28 + i * 0.335, 1.36, 0.025, 0.04));
        c.gloss.push(at(rbox(1.16, 0.085, 0.09, 0.025), 0, 2.08, -0.42)); for (let i = 0; i < 8; i++) c.head.push(bar(-0.49 + i * 0.14, 2.08, -0.467, 0.1, 0.045, 0.006));
        c.black.push(at(rbox(1.9, 0.2, 0.2, 0.05), 0, 0.64, -L - 0.05), at(rbox(1.86, 0.18, 0.16, 0.04), 0, 0.6, L + 0.05)); c.chrome.push(at(new T.BoxGeometry(0.9, 0.02, 0.34), 0, 0.5, -L + 0.02, 0.5));
        /* 뒤에 단 여분 바퀴 */
        const sw = [spare.tire, spare.back].map(g => at(g.clone(), 0.15, 1.06, L + 0.16, Math.PI / 2)); c.black.push(...sw); c.gloss.push(at(spare.rim.clone(), 0.15, 1.06, L + 0.16, Math.PI / 2)); c.black.push(bar(0.15, 1.06, L + 0.04, 0.3, 0.3, 0.1)); c.line.push(back(-0.72, -0.71, 0.72, 1.12, 1, 0.004), back(0.73, 0.74, 0.72, 1.12, 1, 0.004));
    },
    truck(c) {
        const { S, W, front, sideP } = c, L = S.L, B = S.bed;
        /* 앞: 큰 그릴과 은빛 가로대 */
        c.gloss.push(front(-0.66, 0.66, 0.74, 1.05, 30, 0.008)); for (let i = 0; i < 4; i++) c.black.push(bar(0, 0.775 + i * 0.075, -L - 0.016, 1.26, 0.026, 0.03)); c.chrome.push(at(rbox(1.34, 0.055, 0.04, 0.018), 0, 0.9, -L - 0.03));
        c.chrome.push(at(rbox(1.96, 0.16, 0.2, 0.05), 0, 0.6, -L - 0.04)); c.black.push(at(rbox(1.8, 0.14, 0.16, 0.04), 0, 0.47, -L + 0.03));
        for (const s of [-1, 1]) {
            c.lens.push(at(rbox(0.25, 0.27, 0.07, 0.03), s * 0.81, 0.9, -L + 0.012)); const z = -L - 0.03; c.head.push(bar(s * 0.81, 1.01, z, 0.2, 0.02, 0.012), bar(s * 0.9, 0.9, z, 0.022, 0.22, 0.012), bar(s * 0.81, 0.79, z, 0.2, 0.02, 0.012)); for (let i = 0; i < 2; i++) c.head.push(at(rbox(0.11, 0.055, 0.012, 0.005), s * 0.785, 0.865 + i * 0.075, z));
            c.head.push(at(rbox(0.13, 0.05, 0.02, 0.008), s * 0.72, 0.6, -L - 0.145));
            for (const ax of [S.axF, S.axR]) c.black.push(flare(S, s, ax, 0.045, S.arch + 0.055));
            c.chrome.push(at(rbox(0.09, 0.06, 2.1, 0.025), s * (W + 0.03), 0.42, -0.12)); for (const z2 of [-0.85, 0.6]) c.black.push(bar(s * (W - 0.1), 0.45, z2, 0.22, 0.03, 0.05));
            c.chrome.push(at(rbox(0.035, 0.035, 0.18, 0.012), s * (W - 0.008), 1.05, 0.1));
            if (c.fine) { const D = (z3, hi) => c.line.push(sideP(s, (u, v) => [z3 + 0.006 * (u * 2 - 1), mix(0.5, hi, v)], 1, 10, 0.004)); D(-0.98, 1.13); D(0.32, 1.14); D(0.64, 1.17); c.line.push(sideP(s, (u, v) => [mix(-0.5, 0.95, u), 0.63 + 0.008 * v], 20, 1, 0.003)); }
            c.black.push(at(rbox(0.24, 0.24, 0.11, 0.035), s * 1.12, 1.36, -0.88, 0, s * 0.15, 0), bar(s * 0.96, 1.28, -0.88, 0.16, 0.03, 0.06)); c.chrome.push(bar(s * 1.12, 1.36, -0.823, 0.19, 0.19, 0.004, 0, s * 0.15, 0));
            /* 짐칸 난간과 옆벽 */
            c.black.push(at(rbox(0.13, 0.03, B[1] - B[0] + 0.04, 0.012), s * W * 0.925, 1.222, (B[0] + B[1]) / 2)); c.line.push(bar(s * W * 0.868, (B[2] + 1.21) / 2, (B[0] + B[1]) / 2, 0.012, 1.21 - B[2], B[1] - B[0] - 0.01));
            /* 뒤 세로 등, 배기구 */
            c.gloss.push(at(rbox(0.15, 0.42, 0.06, 0.025), s * 0.88, 0.98, L - 0.012)); c.tail.push(at(rbox(0.1, 0.13, 0.05, 0.02), s * 0.885, 1.1, L + 0.004), at(rbox(0.1, 0.13, 0.05, 0.02), s * 0.885, 0.87, L + 0.004)); c.chrome.push(pipeZ(s * 0.66, 0.43, L + 0.05, 0.05, 0.2)); c.black.push(at(new T.CircleGeometry(0.04, 16), s * 0.66, 0.43, L + 0.03));
            /* 짐칸 앞 검은 쇠틀 */
            c.black.push(at(rbox(0.06, 0.72, 0.06, 0.025), s * 0.8, 1.55, 0.8), at(rbox(0.05, 0.05, 1.0, 0.02), s * 0.8, 1.56, 1.24, 0.72));
        }
        c.black.push(at(rbox(1.66, 0.06, 0.06, 0.025), 0, 1.9, 0.8)); c.gloss.push(at(rbox(0.9, 0.08, 0.07, 0.02), 0, 1.97, 0.8)); for (let i = 0; i < 6; i++) c.head.push(bar(-0.35 + i * 0.14, 1.97, 0.762, 0.1, 0.045, 0.006));
        c.line.push(bar(0, B[2] + 0.008, (B[0] + B[1]) / 2, W * 1.72, 0.01, B[1] - B[0] - 0.01), bar(0, (B[2] + 1.2) / 2, B[1] - 0.012, W * 1.72, 1.2 - B[2], 0.01), bar(0, (B[2] + 1.2) / 2, B[0] + 0.012, W * 1.72, 1.2 - B[2], 0.01)); for (let i = -5; i <= 5; i++) c.black.push(bar(i * 0.15, B[2] + 0.018, (B[0] + B[1]) / 2, 0.05, 0.014, B[1] - B[0] - 0.05));
        c.line.push(bar(0, 0.76, L + 0.002, 1.56, 0.008, 0.01)); for (const s of [-1, 1]) c.line.push(bar(s * 0.78, 0.98, L + 0.002, 0.008, 0.44, 0.01)); c.black.push(at(rbox(0.34, 0.07, 0.03, 0.012), 0, 1.12, L + 0.006));
        c.chrome.push(at(rbox(1.94, 0.15, 0.18, 0.04), 0, 0.6, L + 0.03 - 0.1));
    }
};

/* 여러 대가 같이 쓰는 재질 */
let MAT = null;
function mats() {
    if (MAT) return MAT;
    const std = o => new T.MeshStandardMaterial(o);
    MAT = {
        glass: std({ color: 0x0a0d12, metalness: 0.2, roughness: 0.04, envMapIntensity: 1.5 }),
        black: std({ color: 0x0b0c0e, metalness: 0.1, roughness: 0.55, side: T.DoubleSide }),
        gloss: std({ color: 0x08090b, metalness: 0.3, roughness: 0.18, side: T.DoubleSide }),
        line: std({ color: 0x050506, roughness: 0.9, side: T.DoubleSide }),
        tire: std({ color: 0x131416, roughness: 0.88 }),
        rim: std({ color: 0xc9ccd2, metalness: 0.95, roughness: 0.22, side: T.DoubleSide }),
        rimDark: std({ color: 0x3a3d44, metalness: 0.95, roughness: 0.28, side: T.DoubleSide }),
        disc: std({ color: 0x77797d, metalness: 0.9, roughness: 0.4 }),
        caliper: std({ color: 0xf5891f, metalness: 0.2, roughness: 0.35 }),
        chrome: std({ color: 0xe6e8ec, metalness: 1, roughness: 0.12, side: T.DoubleSide }),
        head: std({ color: 0xffffff, emissive: 0xfff1d8, emissiveIntensity: 2.6, roughness: 0.2, side: T.DoubleSide }),
        lens: std({ color: 0x1a1d22, metalness: 0.5, roughness: 0.06, envMapIntensity: 1.6, side: T.DoubleSide }),
        plate: new T.MeshStandardMaterial({ map: plate(), roughness: 0.5 })
    };
    return MAT;
}

const GEO = {};
function geos(type, fine) {
    const key = type + fine; if (GEO[key]) return GEO[key];
    const S = SHAPES[type], body = loftBody(S, fine ? 26 : 9, !fine), cab = loftCabin(S, fine ? 24 : 10, !fine), G = {};
    const tmp = new T.Mesh(body, new T.MeshBasicMaterial({ side: T.DoubleSide })), tc = new T.Mesh(cab.glass, tmp.material), tp = new T.Mesh(cab.paint, tmp.material);
    const put = patcher([tmp]), putAll = patcher([tmp, tc, tp]);
    const back = (x0, x1, y0, y1, n, lift, shape) => put([0, 0, -1], (u, v) => { const x = mix(x0, x1, u), yy = shape ? shape(x) : 0; return [x, mix(y0, y1, v) + yy, 6]; }, n, 3, lift);
    const front = (x0, x1, y0, y1, n, lift, shape) => put([0, 0, 1], (u, v) => { const x = mix(x1, x0, u), yy = shape ? shape(x, v) : 0; return [x, mix(y0, y1, v) + yy, -6]; }, n, 4, lift);
    const sideP = (sx, f, n, nv, lift) => put([-sx, 0, 0], (u, v) => { const p = f(sx > 0 ? 1 - u : u, v); return [sx * 3, p[1], p[0]]; }, n, nv, lift);
    G.body = merge([body, cab.paint]); G.glass = merge([cab.glass]);
    const W = S.W, sp = type === "sport", yt = S.deck(S.L - 0.05);
    /* 뒤: 검은 띠 + 등 */
    const tail = [], black = [], gloss = [], line = [], chrome = [], head = [], lens = [], own = [];
    if (S.tail === "own") DETAIL[type]({ S, W, back, front, sideP, putAll, tail, black, gloss, line, chrome, head, lens, paint: own, fine });
    else if (S.tail === "strip") {
        gloss.push(back(-W * 0.86, W * 0.86, 0.665, 0.795, 48, 0.006));
        tail.push(back(-W * 0.84, W * 0.84, 0.716, 0.738, 60, 0.016));
        for (const s of [-1, 1]) { tail.push(back(s > 0 ? W * 0.5 : -W * 0.85, s > 0 ? W * 0.85 : -W * 0.5, 0.752, 0.772, 16, 0.016)); tail.push(back(s > 0 ? W * 0.5 : -W * 0.85, s > 0 ? W * 0.85 : -W * 0.5, 0.684, 0.702, 16, 0.016)); }
        black.push(back(-W * 0.8, W * 0.8, 0.2, 0.42, 40, 0.005, x => 0.04 * Math.pow(Math.abs(x) / W, 2)));
        for (let i = -3; i <= 3; i++) gloss.push(at(new T.BoxGeometry(0.014, 0.13, 0.2), i * 0.13, 0.275, S.L - 0.075));
        for (const x of [-0.52, -0.4, 0.4, 0.52]) { const q = new T.LatheGeometry([new T.Vector2(0.05, -0.09), new T.Vector2(0.052, 0.08), new T.Vector2(0.046, 0.085), new T.Vector2(0.042, -0.06)], 24); chrome.push(at(q, x, 0.34, S.L - 0.02, Math.PI / 2)); black.push(at(new T.CircleGeometry(0.043, 20), x, 0.34, S.L + 0.0)); }
        /* 뒤 날개(낮은 덕테일) */
        const rows = []; for (let i = 0; i <= 30; i++) { const x = mix(-W * 0.8, W * 0.8, i / 30), e = 1 - Math.pow(Math.abs(x) / (W * 0.8), 6), b = S.deck(2.0) - 0.035 * Math.pow(Math.abs(x) / W, 2) - 0.02; rows.push([[x, b, 1.84], [x, b + 0.03 * e, 1.98], [x, b + 0.072 * e, 2.16 - 0.05 * Math.pow(x / W, 2)], [x, b + 0.055 * e, 2.18 - 0.05 * Math.pow(x / W, 2)], [x, b - 0.03, 2.12]]); }
        gloss.push(grid(rows, null).a);
        /* 앞: 공기 구멍, 전조등 */
        black.push(front(-W * 0.5, W * 0.5, 0.2, 0.33, 30, 0.006)); for (const s of [-1, 1]) black.push(front(s > 0 ? W * 0.58 : -W * 0.86, s > 0 ? W * 0.86 : -W * 0.58, 0.22, 0.4, 14, 0.006, (x, v) => 0));
    } else {
        const h0 = yt * 0.72, h1 = yt * 0.86, v = type === "van";
        for (const s of [-1, 1]) tail.push(v ? back(s > 0 ? W * 0.76 : -W * 0.9, s > 0 ? W * 0.9 : -W * 0.76, 0.62, 0.94, 6, 0.014) : back(s > 0 ? W * 0.52 : -W * 0.93, s > 0 ? W * 0.93 : -W * 0.52, h0, h1, 14, 0.008));
        if (!v) chrome.push(back(-W * 0.5, W * 0.5, h0 + 0.05, h0 + 0.07, 16, 0.008));
        black.push(back(-W * 0.82, W * 0.82, S.sill + 0.07, S.sill + 0.19, 24, 0.01));
        black.push(front(-W * 0.55, W * 0.55, S.sill + 0.08, S.sill + 0.3, 20, 0.006));
    }
    /* 전조등: 앞 위에서 비스듬히 본 가는 눈 모양 */
    if (S.tail !== "own") for (const s of [-1, 1]) {
        const y0 = sp ? 0.5 : S.side(-S.L + 0.1) * 0.86, xa = W * (sp ? 0.5 : 0.5), xb = W * 0.9;
        const f = (a, b, lo, hi, n, l) => front(s > 0 ? a : -b, s > 0 ? b : -a, lo, hi, n, l, x => (Math.abs(x) - a) / (b - a) * (sp ? 0.07 : 0.03));
        lens.push(f(xa, xb, y0 - 0.045, y0 + 0.05, 16, 0.006)); head.push(f(xa + 0.03, xb - 0.02, y0 + 0.012, y0 + 0.032, 16, 0.013));
    }
    if (fine && sp) {
        /* 문·보닛 선, 옆 공기 구멍, 손잡이 */
        for (const s of [-1, 1]) {
            const z1 = -0.72, z2 = 0.5, L = (z, y0, y1) => line.push(sideP(s, (u, v) => [z + 0.006 * (u * 2 - 1) + (v - 0.5) * 0.1, mix(y0, y1, v)], 1, 14, 0.003));
            L(z1, 0.25, 0.755); L(z2, 0.25, 0.83);
            line.push(sideP(s, (u, v) => [mix(z1 - 0.05, z2 - 0.05, u), 0.245 + 0.008 * v], 20, 1, 0.003));
            gloss.push(sideP(s, (u, v) => [mix(0.72, 0.9, u) + (v - 0.5) * 0.16, mix(0.46, 0.7, v)], 4, 8, 0.005));
            gloss.push(sideP(s, (u, v) => [mix(0.2, 0.38, u), 0.715 + 0.022 * v], 8, 1, 0.006));
            line.push(putAll([0, -1, 0], (u, v) => { const z = mix(-0.98, -2.0, v); return [s * (mix(0.66, 0.5, v) + 0.005 * (u * 2 - 1) * (s > 0 ? 1 : 1)), 3, z]; }, 1, 18, 0.003));
        }
        gloss.push(at(new T.BoxGeometry(W * 1.86, 0.03, 0.9), 0, 0.165, 0));
        for (const s of [-1, 1]) gloss.push(at(new T.BoxGeometry(0.05, 0.05, 1.7), s * W * 0.91, 0.165, 0));
    }
    /* 옆 거울 */
    const mir = [...own], mz = S.cab[0] + (type === "van" ? 0.55 : 0.42), my = S.side(mz) + 0.13;
    if (S.tail !== "own") for (const s of [-1, 1]) {
        const m = new T.SphereGeometry(0.1, fine ? 20 : 10, fine ? 14 : 8); m.scale(1.05, 0.62, 0.62); mir.push(at(m, s * (W * 0.99), my, mz, 0, s * 0.25, 0));
        black.push(at(new T.BoxGeometry(0.16, 0.02, 0.05), s * W * 0.88, my - 0.05, mz)); chrome.push(at(new T.CircleGeometry(0.07, 16).scale(1.15, 0.68, 1), s * (W * 0.99), my, mz + 0.056, 0, s * 0.25, 0));
    }
    G.body = merge([G.body, ...mir]);
    /* 바닥·바퀴 집 */
    black.push(at(new T.BoxGeometry(W * 1.3, 0.36, S.L * 1.9), 0, S.sill + 0.17, 0));
    for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) { const c = new T.CylinderGeometry(S.arch + 0.004, S.arch + 0.004, 0.5, 28, 1, true, -0.15, Math.PI + 0.3); black.push(at(c, s * W * 0.68, S.wheelR, z, 0, 0, Math.PI / 2)); black.push(at(new T.CircleGeometry(S.arch + 0.02, 24, -0.15, Math.PI + 0.3), s * (W * 0.68 - 0.25), S.wheelR, z, 0, Math.PI / 2, 0)); }      // 바퀴 집 안쪽 벽(뒤가 비쳐 보이지 않게)
    for (const [k, l] of Object.entries({ tail, black, gloss, line, chrome, head, lens })) if (l.length) G[k] = merge(l);
    G.wheel = wheelGeo(S, fine);
    GEO[key] = G; return G;
}

/* 색을 점마다 넣어 한 덩어리로 (그리기 명령 줄이기) */
function tint(g, hex) { g = clean((g.index ? g.toNonIndexed() : g.clone())); const c = new T.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute("color", new T.BufferAttribute(a, 3)); return g; }
const lump = l => T.mergeVertices(T.mergeGeometries(l.filter(q => q[0]).map(q => tint(q[0], q[1]))));
let VMAT = null;
const vmats = () => VMAT || (VMAT = { dark: new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.34, side: T.DoubleSide }), wheel: new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.8, side: T.DoubleSide }), whole: new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.27, envMapIntensity: 1.25, side: T.DoubleSide }), lamp: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }) });
const wheelAt = (S, s, z) => { const m = new T.Matrix4().makeRotationZ(s > 0 ? -Math.PI / 2 : Math.PI / 2); m.setPosition(s * (S.W - S.wheelW / 2 - 0.02 + (S.wo || 0)), S.wheelR, z); return m; };
const LOWG = {};
/* 다른 차: 통째로 두 덩어리(차 + 등). 가까우면 바퀴만 따로 굴림 */
export function buildTraffic(type, color) {
    const S = SHAPES[type], G = geos(type, false), V = vmats(), group = new T.Group(), body = new T.Group(), wheels = [], W = G.wheel, key = type + color;
    const own = LOWG[key] || (LOWG[key] = (() => {
        const base = [[G.body, color], [G.glass, 0x07090d], [G.black, 0x0b0c0e], [G.gloss, 0x08090b], [G.chrome, 0xc8cace], [G.lens, 0x1a1d22], [at(new T.PlaneGeometry(0.42, 0.105), 0, 0.5, S.L + 0.012), 0xd8d8d2]], wh = [[W.tire, 0x131416], [W.rim, 0x8a8d94], [W.back, 0x0b0c0e]], all = [];
        for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) for (const q of wh) all.push([q[0].clone().applyMatrix4(wheelAt(S, s, z)), q[1]]);
        return { body: lump(base), wheel: lump(wh), wheels: lump(all), lamp: lump([[G.head, 0xfff1d8], [G.tail, 0xff1a20]]) };
    })());
    const b = new T.Mesh(own.body, V.whole); b.castShadow = true; body.add(b, new T.Mesh(own.lamp, V.lamp)); const still = new T.Mesh(own.wheels, V.wheel); body.add(still); group.add(body);
    for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) { const piv = new T.Group(), sp = new T.Group(); piv.applyMatrix4(wheelAt(S, s, z)); sp.add(new T.Mesh(own.wheel, V.wheel)); piv.add(sp); group.add(piv); wheels.push({ piv, sp, s, front: z < 0 }); }
    return { group, body, wheels, shape: S, near(on) { still.visible = !on; for (const w of wheels) w.piv.visible = on; } };
}
/* 빨리 돌 때 바퀴살 위에 겹치는 흐릿한 원판(네 바퀴를 한 덩어리로) */
let blurTex = null;
function blurMap() {
    if (blurTex) return blurTex; const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, v, a] of [[0, 235, 1], [0.15, 225, 1], [0.2, 120, 0.95], [0.3, 200, 0.95], [0.5, 165, 0.92], [0.75, 130, 0.9], [0.88, 110, 0.88], [0.93, 220, 1], [1, 230, 1]]) q.addColorStop(t, "rgba(" + v + "," + v + "," + (v + 4) + "," + a + ")");
    g.fillStyle = q; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill(); blurTex = new T.CanvasTexture(c); blurTex.colorSpace = T.SRGBColorSpace; return blurTex;
}
function blurWheels(S) {
    const l = [], rr = S.wheelR * (S.rr || 0.76); for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) l.push(at(new T.CircleGeometry(rr * 0.97, 32), 0, S.wheelW / 2 * 1.04, 0, -Math.PI / 2).applyMatrix4(wheelAt(S, s, z)));
    const m = new T.Mesh(T.mergeGeometries(l), new T.MeshStandardMaterial({ map: blurMap(), color: S.dark ? 0x33363c : 0xc2c5cb, metalness: 0.55, roughness: 0.38, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; return m;
}
/* 내 차 */
export function buildCar(type, color) {
    const S = SHAPES[type], G = geos(type, true), M = mats(), V = vmats(), group = new T.Group(), body = new T.Group(), wheels = [], W = G.wheel;
    const paint = new T.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, side: T.DoubleSide });
    const brake = new T.MeshStandardMaterial({ color: 0x5a0508, emissive: 0xff0810, emissiveIntensity: 1.1, roughness: 0.3, side: T.DoubleSide });
    const add = (g, m, sh) => { const q = new T.Mesh(g, m); q.castShadow = !!sh; body.add(q); };
    const cal = []; for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) cal.push([at(new T.BoxGeometry(0.1, 0.07, 0.2), 0.15, 0.03, 0).applyMatrix4(wheelAt(S, s, z)), 0xf5891f]);
    add(G.body, paint, true); add(G.glass, M.glass, true); add(G.chrome, M.chrome); add(G.head, M.head); add(G.tail, brake); add(lump([[G.black, 0x0b0c0e], [G.gloss, 0x08090b], [G.line, 0x050506], [G.lens, 0x1a1d22], ...cal]), V.dark);
    const pl = new T.Mesh(new T.PlaneGeometry(0.42, 0.105), M.plate); pl.position.set(S.plate ? S.plate[0] : 0, S.plate ? S.plate[1] : 0.55, S.L + (S.plate ? 0.03 : 0.012)); body.add(pl); group.add(body);
    const tg = lump([[W.tire, 0x131416], [W.back, 0x0b0c0e], [W.disc, 0x77797d]]);
    for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) { const piv = new T.Group(), sp = new T.Group(); piv.applyMatrix4(wheelAt(S, s, z)); const t = new T.Mesh(tg, V.wheel); t.castShadow = true; sp.add(t, new T.Mesh(W.rim, S.dark ? M.rimDark : M.rim)); piv.add(sp); group.add(piv); wheels.push({ piv, sp, s, front: z < 0 }); }
    const blur = blurWheels(S); group.add(blur);
    return { group, body, wheels, paint, brake, blur, shape: S };
}
