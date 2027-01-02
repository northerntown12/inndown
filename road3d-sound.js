/* 로드 트립 3D — 엔진 소리 (2027-01-02)
   녹음 파일 없이 계산으로 만듦: 실린더가 차례로 터지는 압력파 → 배기관 두 줄에서 울림 → 머플러 → 찌그러짐.
   회전수 6가지 × (밟을 때 / 뗐을 때)를 미리 만들어 두고, 회전수에 맞춰 이어 붙여 섞음 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
/* 엔진 성격: fire = 한 바퀴 반복(720도) 안의 터지는 각도, bank = 어느 배기관으로 나가나, pipe = 배기관 길이(초), body = 울림통 [주파수, 폭, 크기] */
export const ENGINES = {
    v8:   { name: "묵직한 8기통", red: 6900, idle: 820, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 1, 0, 1, 0, 0, 1], pipe: [0.0118, 0.0139], ref: 0.58, body: [[72, 1.1, 1.15], [135, 1.3, 0.95], [290, 1.5, 0.55], [620, 1.6, 0.48], [1450, 1.3, 0.34], [2900, 1.1, 0.15]], rasp: 0.36, drive: 1.7, uneven: 0.2 },
    six:  { name: "날카로운 6기통", red: 8200, idle: 950, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], pipe: [0.0079, 0.0086], ref: 0.5, body: [[110, 1.1, 0.8], [235, 1.3, 1.0], [520, 1.5, 0.75], [1150, 1.5, 0.5], [2500, 1.2, 0.26]], rasp: 0.5, drive: 2.2, uneven: 0.11 },
    v12:  { name: "고급스러운 12기통", red: 7000, idle: 800, fire: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], bias: 0.58, pipe: [0.0112, 0.0121], ref: 0.46, body: [[62, 1, 1.3], [122, 1.2, 1.4], [240, 1.3, 1.05], [500, 1.4, 0.6], [1150, 1.5, 0.3], [2700, 1.2, 0.1]], rasp: 0.24, drive: 1.7, uneven: 0.13 },   // bias = 두 배기관 크기 차이(낮고 두툼한 소리)
    big8: { name: "굵은 8기통", red: 5700, idle: 680, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 1, 0, 1, 0, 0, 1], pipe: [0.0152, 0.0181], ref: 0.62, body: [[54, 1.1, 1.35], [104, 1.3, 1.1], [215, 1.5, 0.6], [470, 1.6, 0.36], [1050, 1.3, 0.24], [2300, 1.1, 0.09]], rasp: 0.34, drive: 1.9, uneven: 0.26 },
    off6: { name: "힘센 6기통", red: 5900, idle: 740, fire: [0, 120, 240, 360, 480, 600], bank: [0, 0, 0, 1, 1, 1], pipe: [0.0126, 0.0133], ref: 0.55, body: [[82, 1.1, 1.1], [168, 1.4, 1.05], [395, 1.6, 0.7], [860, 1.6, 0.42], [1900, 1.3, 0.24]], rasp: 0.58, drive: 2.1, uneven: 0.17 }
};
const BASE = [900, 1400, 2150, 3300, 4900, 7000];
const rng = a => () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* 한 회전수의 소리 한 토막(처음과 끝이 이어짐) */
export function renderLoop(E, rpm, load, sr) {
    const R = rng(rpm * 2 + load * 7 + E.fire.length), cyc = 120 / rpm * sr, K = Math.max(6, Math.round(1.25 * sr / cyc)), n = Math.round(cyc * K), A = [new Float32Array(n), new Float32Array(n)], nc = E.fire.length, own = E.fire.map(() => 1 + (R() - 0.5) * 2 * E.uneven);
    const rise = 0.00022 * sr, fall = (load ? 0.0017 : 0.0026) * sr * Math.pow(3000 / rpm, 0.35), noise = E.rasp * (load ? 1 : 0.55);
    for (let k = 0; k < K; k++) for (let c = 0; c < nc; c++) {
        const t0 = (k + E.fire[c] / 720) * cyc + (R() - 0.5) * cyc * 0.0035, amp = own[c] * (E.bank[c] ? E.bias || 1 : 1) * (1 + (R() - 0.5) * (load ? 0.14 : 0.42)), b = A[E.bank[c]], i0 = Math.ceil(t0), len = Math.min(n - 1, Math.ceil(fall * 7)); let w = 0;
        for (let i = 0; i < len; i++) { const x = i0 + i - t0, p = (1 - Math.exp(-x / rise)) * (Math.exp(-x / fall) - 0.46 * Math.exp(-x / (fall * 2.15))); w += (R() * 2 - 1 - w) * 0.62; b[(i0 + i) % n] += amp * (p * 1.9 + w * noise * Math.exp(-x / (fall * 1.5))); }
    }
    /* 배기관: 끝에서 뒤집혀 되돌아오는 파 */
    const out = new Float32Array(n);
    for (let q = 0; q < 2; q++) { const x = A[q], D = Math.round(E.pipe[q] * sr), y = new Float32Array(D); let j = 0, lp = 0; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { lp += (y[j] - lp) * 0.5; const v = x[i] - E.ref * lp; y[j] = v; j = (j + 1) % D; if (pass) out[i] += v; } }
    /* 울림통 + 찌그러짐 */
    const res = new Float32Array(n);
    for (const [f, q, g] of E.body) { const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const gg = g * (load ? 1 : f > 400 ? 0.45 : 0.9); for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const x = out[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; if (pass) res[i] += y * gg * 2.2; } }
    let m = 0; for (let i = 0; i < n; i++) { res[i] += out[i] * 0.07; m += res[i] * res[i]; } m = Math.sqrt(m / n) || 1;
    const dr = E.drive * (load ? 1 : 0.7); let dc = 0, e = 0; for (let i = 0; i < n; i++) { res[i] = Math.tanh(res[i] / m * 0.62 * dr); dc += res[i]; } dc /= n; for (let i = 0; i < n; i++) { res[i] -= dc; e += res[i] * res[i]; } e = 0.24 / Math.sqrt(e / n); for (let i = 0; i < n; i++) res[i] *= e; return res;
}
/* 미리 만들기: 따로 도는 일꾼(Worker)에게 맡겨 화면이 안 끊김. 일꾼을 못 쓰는 기기는 조금씩 나눠서 직접 */
const INSIDE = typeof document === "undefined"; let man = null, no = 0; const waits = {};
if (INSIDE) onmessage = e => { const q = e.data, d = renderLoop(ENGINES[q.kind], q.rpm, q.load, q.sr); postMessage({ id: q.id, d }, [d.buffer]); };
const here = (kind, rpm, load, sr) => new Promise(r => setTimeout(() => r(renderLoop(ENGINES[kind], rpm, load, sr)), 12));
const giveUp = () => { man = 0; for (const k in waits) { waits[k](null); delete waits[k]; } };
async function one(kind, rpm, load, sr) {
    if (man === null) { try { man = new Worker(import.meta.url, { type: "module" }); man.onmessage = e => { const f = waits[e.data.id]; delete waits[e.data.id]; if (f) f(e.data.d); }; man.onerror = giveUp; } catch (e) { man = 0; } }
    if (man) { const d = await new Promise(r => { const id = ++no; waits[id] = r; man.postMessage({ id, kind, rpm, load, sr }); setTimeout(() => { if (waits[id]) giveUp(); }, 6000); }); if (d) return d; }
    return here(kind, rpm, load, sr);
}
export async function prepare(kind, sr) { const E = ENGINES[kind], L = []; for (const rpm of BASE) for (const load of [1, 0]) L.push({ rpm, load, data: await one(kind, rpm, load, sr) }); return { E, L, sr }; }

/* 변속기: 살살 달리면 일찍, 밟으면 높은 회전까지 */
export const HI = [0, 52, 88, 128, 172, 216, 262];
/* k = 이 차의 최고 속도에 맞춘 비율 */
export function gearbox(E, k = 1) {
    const g = { gear: 1, rpm: E.idle, cut: 0, wait: 0, pop: 0, load: 0, was: 0 };
    g.step = (kmh, gas, brake, dt) => {
        g.cut = Math.max(0, g.cut - dt); g.wait = Math.max(0, g.wait - dt); const at = q => E.red * kmh / (HI[q] * k), now = at(g.gear);
        if (!g.wait) { const up = gas ? E.red * 0.965 : E.red * 0.56, dn = gas ? E.red * 0.44 : E.red * 0.235; if (now > up && g.gear < 6) { g.gear++; g.cut = 0.17; g.wait = gas ? 0.42 : 0.6; } else if (g.gear > 1 && now < dn && at(g.gear - 1) < E.red * 0.93) { g.gear--; g.wait = 0.24; g.cut = gas ? 0.06 : 0.1; } }
        let want = at(g.gear); if (g.gear === 1) want = Math.max(want, E.idle + (gas ? 1900 : 700) * clamp(1 - kmh / 50, 0, 1) * (kmh > 0.5 || gas ? 1 : 0)); want = clamp(want, E.idle, E.red);
        g.rpm += (want - g.rpm) * (1 - Math.exp(-(want < g.rpm ? 13 : 17) * dt));
        const L = brake ? 0 : g.cut > 0.05 ? 0.12 : gas ? 1 : kmh > 90 && kmh < 122 ? 0.36 : 0.2; g.load += (L - g.load) * (1 - Math.exp(-(L > g.load ? 12 : 16) * dt)); if (g.was && !gas && g.rpm > E.red * 0.55) g.pop = 0.75; g.pop = Math.max(0, g.pop - dt); g.was = gas; return g;
    };
    return g;
}
export function makeEngine(ac, dest, bank) {
    const { E, L, sr } = bank, out = ac.createGain(), lp = ac.createBiquadFilter(), low = ac.createBiquadFilter(), V = []; out.gain.value = 0; lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 0.4; low.type = "lowshelf"; low.frequency.value = 130; low.gain.value = 3; lp.connect(low); low.connect(out); out.connect(dest);
    for (const l of L) { const b = ac.createBuffer(1, l.data.length, sr), s = ac.createBufferSource(), g = ac.createGain(); b.copyToChannel(l.data, 0); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(lp); s.playbackRate.value = E.idle / l.rpm; V.push({ l, s, g }); }
    const t0 = ac.currentTime + 0.02; for (const v of V) v.s.start(t0);      // 모두 같은 순간에 시작 → 폭발 순서가 늘 겹쳐서 섞어도 소리가 안 깎임
    const nb = ac.createBuffer(1, sr * 0.25, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.016)) + Math.sin(i / sr * 2 * Math.PI * 95) * Math.exp(-i / (sr * 0.03)) * 0.9;
    let nextPop = 0;
    return {
        E, update(g, t, vol, inside) {
            const r = g.rpm, k = 0.035; let i = 0; while (i < BASE.length - 2 && r > BASE[i + 1]) i++; const f = clamp(Math.log(r / BASE[i]) / Math.log(BASE[i + 1] / BASE[i]), 0, 1);
            for (const v of V) { const b = BASE.indexOf(v.l.rpm), w = b === i ? Math.cos(f * Math.PI / 2) : b === i + 1 ? Math.sin(f * Math.PI / 2) : 0, q = v.l.load ? Math.sin(g.load * Math.PI / 2) : Math.cos(g.load * Math.PI / 2); v.g.gain.setTargetAtTime(w * q, t, k); v.s.playbackRate.setTargetAtTime(r / v.l.rpm, t, 0.03); }
            const n = r / E.red; lp.frequency.setTargetAtTime((inside ? 650 : 1100) + (inside ? 1700 : 5200) * (0.25 + 0.75 * g.load) * Math.pow(n, 0.9), t, 0.06); out.gain.setTargetAtTime(vol * mix(0.42, 1, g.load) * mix(0.62, 1, Math.pow(n, 0.8)), t, 0.05);
            if (g.pop > 0 && t > nextPop) { nextPop = t + 0.05 + Math.random() * 0.13; const s = ac.createBufferSource(), a = ac.createGain(); s.buffer = nb; s.playbackRate.value = 0.8 + Math.random() * 0.6; a.gain.value = vol * (0.5 + Math.random() * 0.9) * g.pop; s.connect(a); a.connect(low); s.start(t + 0.01); }
        }, off(t) { out.gain.setTargetAtTime(0, t, 0.15); }, stop() { V.forEach(v => { try { v.s.stop(); } catch (e) {} }); out.disconnect(); }
    };
}

/* 바람: 빗소리처럼 들리는 높은 "쏴아"를 없애고, 낮은 "우웅" + 천천히 출렁이는 "휘이" 두 겹으로 */
export function makeWind(ac, dest) {
    const sr = ac.sampleRate, n = Math.round(sr * 7), fade = Math.round(sr * 0.5), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), raw = new Float32Array(n + fade);
    let p = 0, q = 0, m = 0; for (let i = 0; i < raw.length; i++) { p += (Math.random() * 2 - 1 - p) * 0.06; q += (p - q) * 0.25; raw[i] = q; }      // 낮은 쪽이 많은 잡음
    for (let i = 0; i < n; i++) { const k = i < fade ? i / fade : 1; d[i] = raw[i] * Math.sqrt(k) + (i < fade ? raw[n + i] * Math.sqrt(1 - k) : 0); m += d[i] * d[i]; } m = 0.2 / Math.sqrt(m / n); for (let i = 0; i < n; i++) d[i] *= m;
    const out = ac.createGain(), cut = ac.createBiquadFilter(), node = (type, f, Q) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = Q; return x; }; out.gain.value = 0; cut.type = "lowpass"; cut.frequency.value = 900; cut.Q.value = 0.3; cut.connect(out); out.connect(dest);
    const src = (rate, at) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.start(0, at); return s; }, low = node("lowpass", 180, 0.4), hi = node("bandpass", 340, 1.3), gl = ac.createGain(), gh = ac.createGain(); gl.gain.value = 0.7; gh.gain.value = 0;
    src(1, 0).connect(low); low.connect(gl); gl.connect(cut); src(1.13, 3).connect(hi); hi.connect(gh); gh.connect(cut);
    return {
        update(k, vol, t) {      // k = 속도(0~1)
            const gust = 0.5 + 0.24 * Math.sin(t * 0.83) + 0.16 * Math.sin(t * 1.91 + 1.3) + 0.1 * Math.sin(t * 3.37 + 0.6);      // 0~1 사이로 출렁임
            out.gain.setTargetAtTime(vol * (Math.pow(k, 1.5) + 0.03), t, 0.2); low.frequency.setTargetAtTime(130 + 170 * k, t, 0.2); hi.frequency.setTargetAtTime(230 + 260 * k + 130 * k * gust, t, 0.25); gh.gain.setTargetAtTime((0.7 + 1.5 * gust) * k, t, 0.25);
        }, off(t) { out.gain.setTargetAtTime(0, t, 0.25); }
    };
}
