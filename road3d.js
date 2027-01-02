/* 로드 트립 3D — 2027-01-02: 차 4종 + 노을 해안도로 → 터널 → 밤 도시 → 숲길 → 사막 11km
   road3d-lib.js  = 3D 그리기 도구 three.js (MIT 라이선스, 우리 사이트에 같이 둠)
   road3d-sound.js = 엔진 소리   road3d-car.js = 자동차 모양   road3d-world.js = 길·바다·산·나무   road3d-night.js = 터널·밤 도시   road3d-wild.js = 숲길·사막   이 파일 = 운전·화면·소리
   기억(이 기기에만): road3dSettings.v1 { car, color, muted, cam, q(그림 단계), bests(차마다 기록) } */
import * as T from "./road3d-lib.js?v=12";
import { buildCar, buildTraffic } from "./road3d-car.js?v=12";
import { ENGINES, prepare, gearbox, makeEngine } from "./road3d-sound.js?v=12";
import { bakeNight } from "./road3d-night.js?v=12";
import { bakeWild } from "./road3d-wild.js?v=13";
import { buildWorld, bakeSky, skyMesh, at, SUN, SUN2, SUN3, LEN, CE, DT, T0, T1, HALF, LANE } from "./road3d-world.js?v=13";

const say = (ko, en) => document.documentElement.lang === "en" ? en : ko;      // 영어 페이지면 영어 글
const DEV = /[?&]dev/.test(location.search);      // 주소 끝에 ?dev 를 붙이면 그림 단계·초당 장수가 보임(시험용)
const $ = id => document.getElementById(id), root = $("rd"), view = $("rdView");
const KEY = "road3dSettings.v1";
let set = { car: "sport", color: 0, muted: false, cam: 0, q: null, best: 0 };
try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && typeof v === "object") set = Object.assign(set, v); } catch (e) {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {} };
const touch = matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 0 && !matchMedia("(pointer: fine)").matches);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (k, dt) => 1 - Math.exp(-k * dt);

/* 그림 단계: 위쪽이 좋은 그림. pr = 화면 점 배율, sh = 그림자(0 = 없음), v = 자세히 보는 거리, lite = 땅·나무를 가벼운 재질로 */
const STEPS = [{ pr: 2, sh: 2048, v: 1 }, { pr: 1.5, sh: 2048, v: 1 }, { pr: 1.25, sh: 1024, v: 1 }, { pr: 1, sh: 1024, v: 0.85 }, { pr: 1, sh: 1024, v: 0.7, lite: 1 }, { pr: 1, sh: 0, v: 0.6, lite: 1 }, { pr: 0.85, sh: 0, v: 0.5, lite: 1 }, { pr: 0.7, sh: 0, v: 0.42, lite: 1 }];
if (set.qv !== 3) { set.qv = 3; set.q = set.q >= 4 ? 5 : set.q; set.cap = 0; }      // 2027-01-02: 단계 표가 바뀜
if (set.aa === undefined && set.q >= 3) { set.aa = 0; set.q = 2; }      // 느린 기기: 계단 줄이기를 끄고 대신 좋은 그림(그림자·질감)으로
const CRUISE = 31;                                 // 그냥 두면 약 110km/h
/* 차 4종. top 최고 속도(초속 m), acc 가속 [출발, 고속], brake 브레이크, grip 옆으로 움직이는 힘, roll 기우는 정도, soft 부딪혔을 때 남는 속도, push 앞차를 미는 힘, star 화면 표시 [속도, 조종, 튼튼함] */
const CARS = {
    sport: { name: say("스포츠카", "Sports car"), engine: "v8", text: say("가장 빠르고 날카로워요 · 묵직한 8기통", "Fastest and sharpest · deep V8"), top: 66, acc: [15, 3.2], brake: 34, grip: 10.5, roll: 1, soft: 0, push: 3.2, star: [5, 5, 2] },
    lux: { name: say("세단", "Sedan"), engine: "v12", text: say("조용하고 부드러워요 · 고급스러운 12기통", "Smooth and calm · refined V12"), top: 61, acc: [13, 3], brake: 32, grip: 9.4, roll: 1.25, soft: 0.1, push: 3.4, star: [4, 4, 3] },
    off: { name: say("오프로드차", "Off-roader"), engine: "off6", text: say("부딪혀도 잘 버텨요 · 힘센 6기통", "Shrugs off bumps · strong six"), top: 52, acc: [12, 2.6], brake: 30, grip: 8.8, roll: 1.7, soft: 0.55, push: 5, star: [2, 3, 5] },
    truck: { name: say("픽업트럭", "Pickup"), engine: "big8", text: say("묵직하게 밀고 나가요 · 굵은 8기통", "Heavy and hard to stop · big V8"), top: 55, acc: [12.5, 2.8], brake: 28, grip: 8.3, roll: 1.6, soft: 0.45, push: 5.5, star: [3, 2, 5] }
}, IDS = Object.keys(CARS);
if (!Object.hasOwn(CARS, set.car)) set.car = "sport";
if (!set.bests || typeof set.bests !== "object" || set.road !== 3) set.bests = {}; set.road = 3;      // 길이 11km로 바뀌어 기록은 새로 시작
let C = CARS[set.car], TOP = C.top;
const COLORS = [[say("빨강", "Red"), 0xb80a1c], [say("주황", "Orange"), 0xe8560a], [say("파랑", "Blue"), 0x0d3f9c], [say("흰색", "White"), 0xe9e9ee], [say("검정", "Black"), 0x0e0f13], [say("초록", "Green"), 0x0b4a38]];
if (!(set.color >= 0 && set.color < COLORS.length)) set.color = 0;

function fail(html) { $("rdLoad").innerHTML = "<b>" + say("로드 트립", "Road Trip") + " 3D</b><span>" + html + "</span>"; $("rdLoad").classList.remove("off"); }
const load = (t, p) => { $("rdLoadT").textContent = t; $("rdLoadB").style.width = p + "%"; return new Promise(r => setTimeout(r, 30)); };

let R, scene, cam, world, car, sun, blob, traffic = [], lights = [], state = "load", step = 1, raf = 0, last = 0, time = 0;
const me = { s: 14, d: LANE * 1.5, v: 0, vl: 0, steer: 0, yaw: 0, roll: 0, pitch: 0, hit: 0, shake: 0, t: 0, pass: 0, close: 0, top: 0, fin: 0, gear: 1, zone: 0 };
const key = { l: 0, r: 0, g: 0, b: 0, last: 0 }, orbit = { a: 2.45, e: 0.13, auto: true, drag: null }, cs = { a: 0, d: 0, x: 0, f: 62 };
const MOOD = {}, O = {}, O2 = {}, v3 = new T.Vector3(), look = new T.Vector3();

const ENGINE_VOL = 0.34, WIND = 0.154;      // 엔진 크기, 바람 크기(사용자가 고른 맨 처음 소리 0.24에서 20%씩 두 번 줄임. 소리 종류는 그대로 둘 것)
const banks = {}, newBox = () => gearbox(ENGINES[C.engine], TOP / 66); let box = newBox();
const bankFor = k => banks[k] || (banks[k] = { data: null, job: prepare(k, 44100).then(b => { banks[k].data = b; }).catch(() => {}) });
/* ---------------- 차 고르기 ---------------- */
const made = {};
function pickCar(id) {
    set.car = id; C = CARS[id]; TOP = C.top; if (car) scene.remove(car.group);
    if (!made[id]) {
        const c = made[id] = buildCar(id, COLORS[set.color][1]), S = c.shape, g = S.tg || [0.68, 0.73, 2.42], b = blob.clone(); b.scale.set(S.W / 0.97 * (S.wo ? 1.06 : 1), 1, S.L / 2.24); c.group.add(b);
        c.tailGlow = [-1, 1].map(s => { const m = new T.Sprite(new T.SpriteMaterial({ map: world.dot, color: 0xff2010, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.3 })); m.position.set(s * g[0], g[1], g[2]); m.scale.set(1.1, 0.6, 1); c.group.add(m); return m; });
    }
    car = made[id]; car.paint.color.set(COLORS[set.color][1]); scene.add(car.group); box = newBox();
}
/* 시작 준비 */
async function boot() {
    await load(say("그래픽을 켜는 중…", "Starting the graphics…"), 8);
    try { R = new T.WebGLRenderer({ canvas: view, antialias: set.aa !== 0 && !/[?&]aa=0/.test(location.search), powerPreference: "high-performance" }); } catch (e) { fail(say("이 기기에서는 3D 그림을 켤 수 없어요.<br>다른 브라우저(크롬)에서 열어 보세요.", "3D graphics can't start on this device.<br>Please try another browser, such as Chrome.")); return; }
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.98; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    view.addEventListener("webglcontextlost", e => { e.preventDefault(); cancelAnimationFrame(raf); state = "lost"; engineOff(); fail(say("그래픽이 잠시 끊겼어요.<br>새로고침하면 다시 할 수 있어요.", "The graphics stopped for a moment.<br>Refresh the page to play again.")); });
    scene = new T.Scene(); cam = new T.PerspectiveCamera(60, 1, 0.25, 7000);
    await load(say("하늘에 노을을 그리는 중…", "Painting the sunset…"), 20);
    const sky = bakeSky(R, Math.min(R.capabilities.maxTextureSize, set.q >= 3 ? 2048 : touch ? 3072 : 4096));
    const night = bakeNight(R, set.q >= 3 ? 1024 : 2048), shine = bakeNight(R, 2048, true), low = bakeSky(R, 2048), dawn = bakeWild(R, 2048, 0, SUN2), morn = bakeWild(R, 2048, 1, SUN3);      // 차에 비치는 그림은 모두 2048로 같아야 재질을 다시 안 만듦(멈칫 방지). 더 크면 그래픽 기억 장치를 너무 씀
    MOOD.sky = { k: { value: 0 }, t: { value: sky }, t2: { value: night } }; scene.add(skyMesh(MOOD.sky)); const pm = new T.PMREMGenerator(R); MOOD.envs = [low, shine, dawn.texture, morn.texture].map(q => pm.fromEquirectangular(q).texture); MOOD.skies = [sky, night, dawn.texture, morn.texture]; MOOD.dir = new T.Vector3().copy(SUN); scene.environment = MOOD.envs[0]; scene.environmentIntensity = 0.9; pm.dispose(); shine.dispose(); low.dispose();
    sun = new T.DirectionalLight(0xffa860, 4.6); sun.castShadow = true; const c = sun.shadow.camera; c.left = -34; c.right = 34; c.top = 26; c.bottom = -20; c.near = 1; c.far = 190; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
    MOOD.hemi = new T.HemisphereLight(0x8a8fc4, 0x6a4436, 0.5); scene.add(MOOD.hemi); MOOD.sun = sun; MOOD.R = R;
    await load(say("바다와 산을 만드는 중…", "Building the sea and hills…"), 38);
    world = buildWorld(scene, R, Math.min(8, R.capabilities.getMaxAnisotropy()));
    await load(say("자동차를 조립하는 중…", "Putting the cars together…"), 70);
    const bt = blobTex(); blob = new T.Mesh(new T.PlaneGeometry(2.7, 5.6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, color: 0 })); blob.position.y = 0.03;
    const KIND = [["sedan", 0x8f9499], ["van", 0xe6e2d8], ["sedan", 0x1d3c6b], ["sedan", 0xd9d4c8], ["van", 0x3e6b70], ["sedan", 0x6b1620], ["sedan", 0x22252b], ["van", 0xd0a24a]];
    KIND.forEach((k, i) => { const q = buildTraffic(k[0], k[1]), b = blob.clone(); q.group.add(b); scene.add(q.group); const on = i >= 5; let red = null; if (!on) { red = new T.Sprite(new T.SpriteMaterial({ map: world.dot, color: 0xff2818, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.7 })); red.scale.set(2.6, 0.9, 1); red.position.set(0, 0.8, q.shape.L + 0.15); red.visible = false; q.group.add(red); } traffic.push({ car: q, red, on, s: 0, d: 0, v: 0, spin: 0, seen: false, lane: 0 }); if (on) { const g = [-1, 1].map(s => { const m = new T.Sprite(new T.SpriteMaterial({ map: world.dot, color: 0xfff0d0, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.85 })); m.scale.setScalar(1.5); m.position.set(s * 0.66, 0.66, -q.shape.L - 0.1); q.group.add(m); return m; }); lights.push(...g); } });
    pickCar(set.car);
    step = Number.isInteger(set.q) ? clamp(set.q, 0, STEPS.length - 1) : touch ? 1 : 2;   // 폰은 그래픽이 좋아서 높은 단계부터
    applyStep(); size(); ui(); reset();
    await load(say("엔진 소리를 다듬는 중…", "Tuning the engine…"), 84); await bankFor(C.engine).job; (async () => { for (const k of IDS) await bankFor(CARS[k].engine).job; })();      // 나머지 차 엔진은 뒤에서 천천히
   
    await load(say("거의 다 됐어요…", "Almost ready…"), 94);
    garage(); frame(0); if (R.compileAsync) { try { await Promise.race([R.compileAsync(scene, cam), new Promise(r => setTimeout(r, 6000))]); } catch (e) {} }
    scene.traverse(o => { const t = o.material && o.material.map; if (t && R.initTexture) R.initTexture(t); });      // 밤 그림도 미리 올려 둠
    frame(0); $("rdLoadB").style.width = "100%"; $("rdLoad").classList.add("off"); root.classList.remove("is-load");
    last = 0; raf = requestAnimationFrame(tick);
}
function blobTex() { const c = document.createElement("canvas"); c.width = 128; c.height = 256; const g = c.getContext("2d"), m = g.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const a = Math.max(0, Math.abs(x - 63.5) / 63.5 - 0.55) / 0.45, b = Math.max(0, Math.abs(y - 127.5) / 127.5 - 0.68) / 0.32, q = clamp(1 - Math.hypot(a, b), 0, 1); m.data[(y * 128 + x) * 4 + 3] = 255 * q * q * (3 - 2 * q); } g.putImageData(m, 0, 0); return new T.CanvasTexture(c); }

/* 화면 점 배율. 보통 노트북(배율 1)은 단계마다 조금씩만 줄여서 그림자·질감을 오래 지킴 */
const LOW1 = [1, 1, 0.92, 0.86, 0.84];
function ratio(q) { const d = window.devicePixelRatio || 1, i = STEPS.indexOf(q); return d < 1.2 && i < 5 ? LOW1[i] : q.pr < 1 ? q.pr : Math.min(d, q.pr); }
function applyStep() {
    const q = STEPS[step]; R.setPixelRatio(ratio(q)); world.lite(!!q.lite);
    const on = q.sh > 0; if (sun.castShadow !== on) sun.castShadow = on;
    if (on && sun.shadow.mapSize.x !== q.sh) { sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
}
let W = 1, Hh = 1;
function size() { W = Math.max(1, root.clientWidth); Hh = Math.max(1, root.clientHeight); R.setSize(W, Hh, false); cam.aspect = W / Hh; cam.updateProjectionMatrix(); }
const fovFor = f => { const a = W / Hh; return a >= 1.25 ? f : clamp(2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.25 / a * (a < 0.8 ? 0.72 : 1)) * 180 / Math.PI, f, 88); };   // 세로 폰은 옆이 잘리지 않게 넓게

/* ---------------- 놀이 ---------------- */
function reset() {
    Object.assign(me, { s: 14, d: LANE * 1.5, v: 0, vl: 0, steer: 0, yaw: 0, roll: 0, pitch: 0, hit: 0, shake: 0, t: 0, pass: 0, close: 0, top: 0, fin: 0, gear: 1, zone: 0 });
    $("rdPop").classList.remove("on"); $("rdPop").textContent = "";      // 지난번 글이 다시 나오지 않게
    let a = 150, b = 230; traffic.forEach((c, i) => { if (c.on) { place(c, b); b += 190; } else { place(c, a); a += 95; } });
    me.fps = [0, 1, 2, 3, 4].map(() => [0, 0]); me.keys = [0, 0, 0, 0, 0]; box = newBox(); cs.a = at(me.s, 0).a; cs.d = me.d; stat.all = []; for (const k in key) key[k] = 0;
}
function place(c, s) { c.s = s; c.lane = Math.random() < 0.5 ? 0.5 : 1.5; c.d = (c.on ? -1 : 1) * LANE * c.lane; c.v = c.on ? -(21 + Math.random() * 6) : 17 + Math.random() * 7; c.spin = 0; c.seen = false; c.near = 9; c.push = 0;
    if (!c.on) for (const o of traffic) if (o !== c && !o.on && Math.abs(o.s - s) < 26 && o.lane === c.lane) { c.lane = 2 - c.lane; c.d = LANE * c.lane; } }
function garage() { state = "garage"; reset(); me.d = LANE * 0.5; orbit.a = 2.45; orbit.e = 0.13; orbit.auto = true; show(); }
function go() { if (state === "garage" || state === "done") { const d = state === "garage" ? me.d : LANE * 1.5; reset(); me.d = cs.d = d; } audio(); rev = 0; state = "play"; cs.in = 0; show(); try { view.focus({ preventScroll: true }); } catch (e) {} stat.reset(); }
function pause(on) { if (on && state === "play") { state = "pause"; } else if (!on && state === "pause") { state = "play"; stat.reset(); } else return; for (const k in key) key[k] = 0; show(); last = 0; }
/* 새 구간에 들어가면 이름을 한 번 띄움 */
function place2() { const z = me.s < T0 ? 0 : me.s < T1 ? 1 : me.s < CE ? 2 : me.s < DT ? 3 : 4; if (z > me.zone) pop(["", say("노을 터널", "Sunset Tunnel"), say("밤 도시 🌃", "Night City 🌃"), say("숲길 🌲", "Forest Road 🌲"), say("아침 사막 🌵", "Desert Morning 🌵")][z]); me.zone = z; }
function pop(t) { const e = $("rdPop"); e.textContent = t; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); }

function drive(dt) {
    const run = state === "play", o = at(me.s, me.d, O);
    if (run) me.t += dt;
    let want = run ? (key.g ? TOP : CRUISE) : state === "done" ? 13 : 0;
    if (key.b && run) { me.v = Math.max(0, me.v - C.brake * dt); } else if (me.v < want) me.v = Math.min(want, me.v + (key.g ? mix(C.acc[0], C.acc[1], me.v / TOP) : 9) * dt); else me.v = Math.max(want, me.v - (state === "done" ? 14 : 5.5) * dt);
    me.v = Math.max(0, me.v - o.slope * 3 * dt);
    const st = !run ? 0 : key.l && key.r ? key.last : key.r - key.l;      // 둘 다 눌려 있으면 나중에 누른 쪽(한쪽 글쇠가 걸려도 서로 지우지 않게)
    me.steer += (st - me.steer) * ease(st ? 5.5 : 8, dt);
    const grip = Math.min(me.v * 0.3, C.grip), tl = state === "done" ? (LANE * 1.5 - me.d) * 0.8 : me.steer * grip;
    const old = me.vl; me.vl += (tl - me.vl) * ease(7, dt);
    me.d += (me.vl - o.k * me.v * me.v * 0.11) * dt; me.s += me.v * dt;
    const lim = HALF - 1.12;
    if (Math.abs(me.d) > lim) { const g = Math.sign(me.d); me.d = lim * g; if (me.vl * g > 2.4) { me.v *= mix(0.9, 1, C.soft); bump(0.35); } me.vl = -me.vl * 0.25; me.v = Math.max(Math.min(me.v, 12), me.v - 16 * (1 - C.soft * 0.5) * dt); }
    me.yaw += ((me.v > 1 ? Math.atan2(me.vl, Math.max(me.v, 9)) * 1.15 : 0) - me.yaw) * ease(9, dt);
    me.roll += (clamp(((me.vl - old) / Math.max(dt, 0.001) * 0.0028 + o.k * me.v * me.v * 0.004) * C.roll, -0.085, 0.085) - me.roll) * ease(5, dt);
    me.pitch += ((key.b && me.v > 2 ? 0.028 : key.g && me.v < TOP - 4 ? -0.016 : 0) * C.roll - me.pitch) * ease(5, dt);
    me.top = Math.max(me.top, me.v); me.hit = Math.max(0, me.hit - dt); me.shake = Math.max(0, me.shake - dt * 1.9);
    if (run) box.step(me.v * 3.6, key.g, key.b, dt);
    if (run && me.s >= LEN) finish();
}
function bump(p) { me.shake = Math.max(me.shake, p); sndHit(p); const f = $("rdFlash"); f.style.transition = "none"; f.style.opacity = p; void f.offsetWidth; f.style.transition = "opacity .6s"; f.style.opacity = 0; if (navigator.vibrate && touch) try { navigator.vibrate(40 * p + 20); } catch (e) {} }
function others(dt) {
    for (const c of traffic) {
        let v = c.v;
        if (!c.on) { for (const o of traffic) if (o !== c && !o.on && o.lane === c.lane && o.s > c.s && o.s - c.s < 13) v = Math.min(v, o.v * 0.98); if (state !== "garage" && Math.abs(me.d - c.d) < 1.8 && me.s > c.s && me.s - c.s < 9) v = Math.min(v, me.v); }
        if (state !== "garage" && state !== "pause") c.s += v * dt;
        if (c.push) { c.d += c.push * dt; c.push *= Math.exp(-2.5 * dt); c.d = clamp(c.d, -HALF + 1.2, HALF - 1.2); }
        const ds = c.s - me.s, dd = Math.abs(c.d - me.d);
        if (state === "play") {
            if (Math.abs(ds) < c.car.shape.L + car.shape.L - 0.1 && dd < 1.85 + car.shape.W - 1 && !me.hit) {
                me.hit = 1.5; const g = Math.sign(me.d - c.d) || 1; c.push = -g * C.push; me.vl = g * mix(5, 3, C.soft);
                if (c.on) { me.v *= mix(0.18, 0.6, C.soft); bump(1); pop(say("쾅! 조심하세요", "Crash! Careful!")); } else if (ds > 0) { me.v = Math.min(me.v, Math.max(c.v * 0.62, me.v * C.soft * 1.3)); bump(0.7); pop(say("앗, 부딪혔어요", "Oops, a bump!")); } else bump(0.4);
                c.near = 0;
            }
            if (Math.abs(ds) < 5.3) c.near = Math.min(c.near, dd);
            if (!c.seen && ds < -5.4 && ds > -30) { c.seen = true; if (c.near > 1.9) { if (!c.on) me.pass++; if (c.near < 2.75 && me.v > 24) { me.close++; pop(say("아슬아슬! 👏", "So close! 👏")); } } }
        }
        if (ds < -45 || ds > 900) { let far = 0; for (const o of traffic) if (o.on === c.on && o !== c) far = Math.max(far, o.s); place(c, Math.max(me.s + 330 + Math.random() * 60, far + (c.on ? 110 : 55) + Math.random() * 90)); }
        const vis = c.s < LEN + 560 && c.s > -60 && Math.abs(c.s - me.s) < 560; c.car.group.visible = vis && !(state === "garage" && Math.abs(c.s - me.s) < 30);
        if (vis) { const nr = Math.abs(ds) < (STEPS[step].lite ? 26 : 70); if (c.near2 !== nr) { c.near2 = nr; c.car.near(nr); }
            pose(c.car, c.s, c.d, c.on ? Math.PI : 0, 0, 0, v * dt, 0); if (c.on) { const q = clamp(1.3 + Math.abs(ds) * 0.016, 1.3, 4.2); for (const g of c.car.group.children) if (g.isSprite) g.scale.setScalar(q); } }
    }
}
function pose(c, s, d, turn, yaw, roll, dist, steer) {
    const o = at(s, d, O2); c.group.position.set(o.x, o.y + 0.02, o.z); c.group.rotation.order = "YXZ"; c.group.rotation.set(Math.atan(o.slope) * (turn ? -1 : 1), -o.a - yaw + turn, 0); c.body.rotation.z = roll;
    /* 한 장면에 바퀴살 한 칸쯤 돌면 멈춘 것처럼 보임 → 0.3칸까지만 돌리고, 빠를 때는 흐릿한 원판을 겹침 */
    const gap = 6.2831853 / c.shape.spokes, turnBy = Math.min(Math.abs(dist) / c.shape.wheelR, gap * 0.3); c.spin = ((c.spin || 0) + Math.sign(dist) * turnBy) % 6.2831853;
    for (const w of c.wheels) { w.sp.rotation.y = (w.s > 0 ? 1 : -1) * c.spin * (turn ? 1 : 1); if (w.front) { w.piv.rotation.order = "YXZ"; w.piv.rotation.y = -steer; } }
}

/* ---------------- 카메라 ---------------- */
function camera(dt) {
    const p = car.group.position, o = at(me.s, me.d, O); let f = 50;
    if (state === "garage") {
        if (orbit.auto && !orbit.drag) orbit.a += dt * 0.16;
        const tall = W / Hh < 0.8, r = (tall ? 8.4 : 6.3) * (1 + (car.shape.L - 2.24) * 0.3) * (car.shape.cam || 1), low = tall ? -0.95 : Hh < 460 ? -0.75 : -0.8; v3.set(Math.sin(orbit.a) * Math.cos(orbit.e) * r, 0.62 + Math.sin(orbit.e) * r, Math.cos(orbit.a) * Math.cos(orbit.e) * r); v3.applyAxisAngle(UP, -o.a);
        cam.position.copy(p).add(v3); cam.position.y = Math.max(cam.position.y, p.y + 0.28); look.copy(p); look.y += 0.62 + low + (car.shape.look || 0); f = 42;
    } else if (state === "done" && me.fin > 0) {
        me.fin += dt; const a = -o.a - 0.75 - me.fin * 0.06; cam.position.set(p.x + Math.sin(a) * 7.4, p.y + 1.7, p.z + Math.cos(a) * 7.4); look.copy(p); look.y += 0.7; if (W >= 900) { look.x += Math.cos(a) * 1.9; look.z -= Math.sin(a) * 1.9; } f = 46;
    } else {
        cs.in = Math.min(1, (cs.in || 0) + dt / 1.3);
        cs.a += Math.atan2(Math.sin(o.a + me.yaw * 0.45 - cs.a), Math.cos(o.a + me.yaw * 0.45 - cs.a)) * ease(6.5, dt); const k = me.v / TOP, sa = Math.sin(cs.a), ca = Math.cos(cs.a);
        if (set.cam === 1) { const b = car.group, E = car.shape.eye || [1.13, -0.62]; v3.set(0, E[0], E[1]).applyQuaternion(b.quaternion).add(p); cam.position.copy(v3); look.set(0, E[0] - 0.21, -14).applyQuaternion(b.quaternion).add(p); f = 62 + 14 * k; }
        else { const hi = (car.shape.look || 0) * 1.9, far = (set.cam === 2 ? 11.5 : 5.9 + 0.9 * k) + (car.shape.L - 2.24) + hi, up = (set.cam === 2 ? 5.6 : 1.95 + 0.1 * k) + hi; cam.position.set(p.x - sa * far, p.y + up - o.slope * far * 0.6, p.z + ca * far); look.set(p.x + sa * 9, p.y + 1.02 + hi * 0.55 + o.slope * 7, p.z - ca * 9); f = 54 + 17 * k; }
        if (cs.in < 1 && cs.p0) { const e = cs.in * cs.in * (3 - 2 * cs.in); cam.position.lerpVectors(cs.p0, cam.position, e); look.lerpVectors(cs.l0, look, e); f = mix(42, f, e); }
        const q = me.shake * me.shake * 0.28 + (me.v > 50 ? 0.006 * (me.v - 50) / 16 : 0); if (q) { cam.position.x += (Math.random() - 0.5) * q; cam.position.y += (Math.random() - 0.5) * q; }
    }
    if (state === "garage") { cs.p0 = cs.p0 || new T.Vector3(); cs.l0 = cs.l0 || new T.Vector3(); cs.p0.copy(cam.position); cs.l0.copy(look); }
    cam.lookAt(look); cs.f += (f - cs.f) * (dt ? ease(7, dt) : 1); const F = fovFor(cs.f); if (Math.abs(cam.fov - F) > 0.01) { cam.fov = F; cam.updateProjectionMatrix(); }
}
const UP = new T.Vector3(0, 1, 0), snap = new T.Vector3();
function frame(dt) {
    /* 화면이 밀려도 차와 글쇠는 제 속도로: 긴 시간은 잘게 나눠 계산 */
    for (let left = dt, h; left > 1e-6 || h === undefined; left -= h) { h = Math.min(left, 1 / 30); time += h; if (state !== "pause") { if (state !== "garage") drive(h); others(state === "garage" ? 0 : h); } }
    pose(car, me.s, me.d, 0, me.yaw, me.roll, me.v * dt, me.steer * 0.3); car.body.rotation.x = me.pitch; car.body.position.y = state === "play" && me.v > 3 ? Math.sin(time * 31) * 0.0025 : 0;
    const bl = state === "garage" ? 0 : clamp((me.v - 5) / 17, 0, 1); car.blur.visible = bl > 0.02; car.blur.material.opacity = bl * 0.86;
    car.group.visible = !(me.hit > 0 && Math.floor(me.hit * 9) % 2 && state === "play"); const br = state !== "garage" && key.b; car.brake.emissiveIntensity = br ? 4.2 : 1.1; car.tailGlow.forEach(g => { g.material.opacity = br ? 0.85 : 0.2; });
    camera(dt);
    /* 해 그림자는 차 둘레만. 그림자가 떨리지 않게 1m씩 옮김 */
    const a = at(me.s, 0, O2).a, fw = state === "garage" ? 0 : 13; snap.set(Math.round(car.group.position.x + Math.sin(a) * fw), Math.round(car.group.position.y), Math.round(car.group.position.z - Math.cos(a) * fw)); sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(MOOD.dir, 95);
    world.sea.position.x = cam.position.x; world.sea.position.z = cam.position.z; world.far.position.set(cam.position.x, 0, cam.position.z); world.wildFar.position.set(cam.position.x, at(me.s, 0, O2).y - 4, cam.position.z);
    world.sunGlow.forEach(g => g.position.copy(cam.position).addScaledVector(MOOD.dir, 3000)); world.update.forEach(f => f(time));
    /* 자리마다 하늘·빛 바꾸기 + 내 전조등이 길을 비추는 자리 */
    const nt = world.mood(me.s, MOOD); { const p = car.group.position, h = a + me.yaw; world.beam.hp.value.set(p.x + Math.sin(a) * car.shape.L, p.y, p.z - Math.cos(a) * car.shape.L); world.beam.hd.value.set(Math.sin(h), 0, -Math.cos(h)); }
    for (const c of traffic) if (c.red) c.red.visible = nt > 0.3; if (state === "play") place2();
    world.cull(me.s, STEPS[step].v); R.render(scene, cam);
}
function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!last) { last = now; return; }
    const raw = now - last; last = now; const dt = Math.min(0.25, raw / 1000);
    if (state === "pause") return;
    frame(dt); hud(); engine(); revUp(dt); judge(Math.min(raw, 400));
}

/* ---------------- 속도에 맞춰 그림 낮추기·올리기 ----------------
   60장마다 가운데 값으로 봄(한두 번 끊기는 것에 속지 않게).
   - 느리면 한 단계 낮춤. 두 번 낮춰도 안 빨라지면 그림 탓이 아니므로 되돌리고 그만
   - 3번 이어서 여유 있으면 한 단계 올려 봄. 느려지면 바로 되돌리고 그 위는 45초 뒤에 다시 해 봄(실패할 때마다 두 배씩 오래 쉼)
   - 계단 줄이기(antialias)를 켠 채 5/8 아래로 끝나면, 다음에 열 때부터 계단 줄이기를 끔 */
const SLOW = 23.5, FINE = 18.6, OKUP = 20.5;
const stat = { buf: [], skip: 30, before: 0, bad: 0, stop: false, fps: 0, all: [], from: 0, good: 0, up: false, slow: 0, stopEnd: 0, reset() { this.buf = []; this.skip = 20; this.good = 0; } };
set.cap = 0; delete set.capAt; let capWait = 45e3, capEnd = 0;
function goStep(n) { step = clamp(n, 0, STEPS.length - 1); set.q = step; keep(); applyStep(); size(); stat.skip = 40; stat.good = 0; }
const capAt = n => { set.cap = n; capEnd = time + capWait / 1000; capWait = Math.min(capWait * 2, 12e5); };
function judge(ms) {
    if (stat.skip > 0) { stat.skip--; return; }
    stat.buf.push(ms); if (stat.buf.length < 60) return;
    const s = stat.buf.slice().sort((a, b) => a - b), m = s[30]; stat.buf = []; stat.fps = Math.round(1000 / m); if (state === "play") { stat.all.push(stat.fps); const z = me.fps[me.zone]; z[0] += stat.fps; z[1]++; }
    if (DEV) $("rdFps").textContent = say("그림 ", "Picture ") + (STEPS.length - step) + "/" + STEPS.length + say(" · 초당 " + stat.fps + "장", " · " + stat.fps + " fps");
    if (stat.up) { stat.up = false; if (m > OKUP) { capAt(step + 1); goStep(step + 1); return; } }
    if (set.cap && time > capEnd) { set.cap = 0; stat.good = 0; } if (stat.stop) { if (time < stat.stopEnd) return; stat.stop = false; stat.bad = 0; }
    if (stat.before) { stat.bad = m > stat.before * 0.93 ? stat.bad + 1 : 0; if (stat.bad >= 2) { stat.stop = true; stat.stopEnd = time + 300; stat.before = 0; goStep(stat.from); return; } }
    stat.slow = m > SLOW ? stat.slow + 1 : 0; if (stat.slow === 1 && m < 34 && !stat.before) { stat.good = 0; return; }      // 잠깐 느려진 것에는 안 속음
    if (m > SLOW && step < STEPS.length - 1) { if (!stat.before || !stat.bad) stat.from = step; stat.before = m; goStep(step + 1); return; }
    if (stat.before && m <= SLOW) capAt(step);                 // 낮춰서 부드러워짐 → 이 위로는 안 올림
    stat.before = 0; stat.bad = 0;
    stat.good = m < FINE ? stat.good + 1 : 0;
    if (stat.good >= 3 && step > (set.cap || 0) && better(step - 1)) { stat.up = true; goStep(step - 1); }
}
/* 한 단계 위가 이 화면에서 정말 달라지는지 (점 배율이 화면보다 커 봐야 소용없음) */
function better(n) { const a = STEPS[n], b = STEPS[n + 1]; return ratio(a) !== ratio(b) || a.sh !== b.sh || a.v !== b.v || !!a.lite !== !!b.lite; }

/* ---------------- 화면 글씨 ---------------- */
const fmt = t => Math.floor(t / 60) + ":" + (t % 60 < 10 ? "0" : "") + (t % 60).toFixed(1); let hudT = 0;
function hud() {
    if (state !== "play" || ++hudT % 3) return; const k = me.v * 3.6, g = me.gear = box.gear;
    $("rdSpd").textContent = Math.round(k); $("rdGear").textContent = g; $("rdArc").style.strokeDasharray = clamp(me.v / TOP * 100, 0, 100) + " 200"; $("rdProg").style.width = clamp(me.s / LEN * 100, 0, 100) + "%"; $("rdLeft").textContent = Math.max(0, (LEN - me.s) / 1000).toFixed(1) + " km"; $("rdTime").textContent = fmt(me.t); $("rdPass").textContent = say("추월 ", "Passed ") + me.pass;
}
function finish() {
    state = "done"; me.fin = 0.001; const old = set.bests[set.car], nb = !old || me.t < old; if (nb) { set.bests[set.car] = Math.round(me.t * 10) / 10; keep(); } sndWin();
    const av = stat.all.length ? Math.round(stat.all.reduce((a, b) => a + b, 0) / stat.all.length) : stat.fps;
    $("rdCardT").textContent = say("도착했어요! 🏁", "You made it! 🏁"); $("rdCardB").innerHTML = "<dl><dt>" + say("걸린 시간", "Time") + "</dt><dd>" + fmt(me.t) + (nb ? " 🏆" : "") + "</dd><dt>" + C.name + say(" 최고 기록", " best") + "</dt><dd>" + fmt(set.bests[set.car]) + "</dd><dt>" + say("최고 속도", "Top speed") + "</dt><dd>" + Math.round(me.top * 3.6) + " km/h</dd><dt>" + say("추월", "Cars passed") + "</dt><dd>" + me.pass + say("대", "") + "</dd><dt>" + say("아슬아슬", "Close calls") + "</dt><dd>" + me.close + say("번", "") + "</dd>" + (!DEV ? "" : "<dt>" + say("화면 부드러움", "Smoothness") + "</dt><dd>" + say("초당 " + (av || "–") + "장", (av || "–") + " fps") + "</dd><dt>" + say("그림 단계", "Picture level") + "</dt><dd>" + (STEPS.length - step) + " / " + STEPS.length + "</dd>") + "</dl>" + (!DEV ? "" : "<p class=\"rd-zone\">" + [say("해안", "Coast"), say("터널", "Tunnel"), say("도시", "City"), say("숲길", "Forest"), say("사막", "Desert")].map((n, i) => "<span>" + n + " <b>" + (me.fps[i][1] ? Math.round(me.fps[i][0] / me.fps[i][1]) : "–") + "</b><br>" + say("좌우 " + me.keys[i] + "번", "steer " + me.keys[i]) + "</span>").join("") + "</p>");
    $("rdAgain").textContent = say("다시 달리기", "Drive again"); setTimeout(() => { if (state === "done") show(); }, 900); show(true);
}
function show(hold) {
    const g = state === "garage", p = state === "play", q = state === "pause", d = state === "done" && !hold;
    $("rdStart").hidden = !g; $("rdHud").hidden = !(p || q); $("rdPause").hidden = !p; $("rdPad").hidden = !(p && touch); root.classList.toggle("has-pad", touch); $("rdCam").hidden = g || state === "done"; $("rdLang").hidden = !g;
    if (q) { $("rdCardT").textContent = say("잠깐 멈춤", "Paused"); $("rdCardB").innerHTML = ""; $("rdAgain").textContent = say("계속 달리기", "Keep driving"); } $("rdCard").hidden = !(q || d);
    if (g || q || state === "done") engineOff();
}

/* ---------------- 소리 (파일 없이 만듦) ---------------- */
let ac = null, eng = null, mg = null;
function audio() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { ac = new C(); } catch (e) { return; } mg = ac.createGain(); mg.gain.value = set.muted ? 0 : 0.5; mg.connect(ac.destination);
        const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const w = ac.createBufferSource(), wf = ac.createBiquadFilter(), wg = ac.createGain(); wg.gain.value = 0; w.buffer = n; w.loop = true; wf.type = "bandpass"; wf.frequency.value = 600; wf.Q.value = 0.5; w.connect(wf); wf.connect(wg); wg.connect(mg); w.start();
        /* 터널 안 울림: 소리를 조금 늦게 다시 들려줌 */
        const d1 = ac.createDelay(1), d2 = ac.createDelay(1), lp = ac.createBiquadFilter(), fb = ac.createGain(), wet = ac.createGain(); d1.delayTime.value = 0.067; d2.delayTime.value = 0.113; lp.type = "lowpass"; lp.frequency.value = 1500; fb.gain.value = 0.46; wet.gain.value = 0; mg.connect(d1); d1.connect(d2); d2.connect(lp); lp.connect(fb); fb.connect(d1); d1.connect(wet); lp.connect(wet); wet.connect(ac.destination);
        eng = { wg, wf, wet, n, car: null, kind: "" }; }
    if (ac.state === "suspended") ac.resume().catch(() => {});
}
/* 고른 차의 엔진으로 바꿔 끼우기(소리가 다 만들어졌을 때) */
function fitEngine() { const b = banks[C.engine]; if (!eng || eng.kind === C.engine || !b || !b.data) return; if (eng.car) { const o = eng.car; o.off(ac.currentTime); setTimeout(() => o.stop(), 900); } eng.car = makeEngine(ac, mg, b.data); eng.kind = C.engine; }
/* 시작 화면에서 차를 고르면 "부릉" 한 번 */
let rev = 0;
function revUp(dt) {
    if (!rev || state !== "garage" || !eng) return; fitEngine(); if (!eng.car || eng.kind !== C.engine) return; rev += dt; const E = ENGINES[C.engine], q = rev - 0.01, k = q < 0.35 ? 0 : q < 1 ? (q - 0.35) / 0.65 : Math.max(0, 1 - (q - 1) / 0.9);
    box.rpm = mix(E.idle, E.red * 0.62, k * k * (3 - 2 * k)); box.load = q > 0.35 && q < 1 ? 1 : 0.12; box.pop = 0; eng.car.update(box, ac.currentTime, ENGINE_VOL * 0.8, false); if (q > 2.6) { rev = 0; eng.car.off(ac.currentTime); }
}
function engine() { if (!eng || state !== "play") return; fitEngine(); const t = ac.currentTime; if (eng.car && eng.kind === C.engine) eng.car.update(box, t, ENGINE_VOL, set.cam === 1); eng.wg.gain.setTargetAtTime(Math.pow(me.v / 66, 2) * WIND + 0.01, t, 0.2); eng.wf.frequency.setTargetAtTime(380 + me.v * 15, t, 0.2); eng.wet.gain.setTargetAtTime(me.s > T0 && me.s < T1 ? 0.62 : 0, t, 0.15); }
function engineOff() { if (eng) { const t = ac.currentTime; if (eng.car) eng.car.off(t); eng.wg.gain.setTargetAtTime(0, t, 0.25); } }
function sndHit(p) { if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = eng.n; f.type = "lowpass"; f.frequency.value = 260 + 900 * (1 - p); g.gain.setValueAtTime(0.9 * p, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); s.connect(f); f.connect(g); g.connect(mg); s.start(t); s.stop(t + 0.4); }
function sndWin() { if (!ac) return; [523, 659, 784, 1047].forEach((q, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + 0.1 + i * 0.13; o.type = "triangle"; o.frequency.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.9 : 0.25)); o.connect(g); g.connect(mg); o.start(t); o.stop(t + 1); }); }

/* ---------------- 단추와 글쇠 ---------------- */
function ui() {
    $("rdHelp").innerHTML = touch ? say("차를 밀어서 돌려 볼 수 있어요 · 가만히 두면 저절로 달려요", "Swipe to spin the car · it drives by itself") : say("<b>← →</b> 차 고르기 · 끌어서 돌려 보기<br>달릴 때: 저절로 가고 <b>← →</b> 방향 · <b>↑</b> 가속 · <b>↓</b> 브레이크 · <b>C</b> 시점 · <b>P</b> 멈춤", "<b>← →</b> choose a car · drag to spin it<br>Driving: rolls by itself · <b>← →</b> steer · <b>↑</b> gas · <b>↓</b> brake · <b>C</b> view · <b>P</b> pause");
    const cars = () => { IDS.forEach((id, i) => { const b = $("rdCars").children[i]; b.classList.toggle("on", id === set.car); b.setAttribute("aria-pressed", id === set.car); }); $("rdCarT").textContent = C.text; $("rdStar").innerHTML = [say("속도", "Speed"), say("조종", "Grip"), say("튼튼함", "Tough")].map((n, i) => "<span>" + n + " <i role=\"img\" aria-label=\"" + say("5점 가운데 " + C.star[i] + "점", C.star[i] + " out of 5") + "\">" + "<u></u>".repeat(C.star[i]) + "<s></s>".repeat(5 - C.star[i]) + "</i></span>").join(""); };
    const choose = id => { if (state !== "garage" || id === set.car) return; pickCar(id); keep(); cars(); stat.reset(); me.hit = 0; audio(); rev = 0.01; bankFor(C.engine); };
    IDS.forEach(id => { const b = document.createElement("button"); b.type = "button"; b.textContent = CARS[id].name; b.addEventListener("click", () => choose(id)); $("rdCars").appendChild(b); }); cars();
    COLORS.forEach((c, i) => { const b = document.createElement("button"); b.type = "button"; b.title = c[0]; b.setAttribute("aria-label", c[0]); b.style.background = "#" + c[1].toString(16).padStart(6, "0"); b.addEventListener("click", () => { set.color = i; keep(); paintCols(); car.paint.color.set(c[1]); }); $("rdCols").appendChild(b); });
    const paintCols = () => [...$("rdCols").children].forEach((b, i) => { b.classList.toggle("on", i === set.color); b.setAttribute("aria-pressed", i === set.color); }); paintCols();
    const snd = () => { $("rdSnd").textContent = set.muted ? "🔇" : "🔊"; if (mg) mg.gain.setTargetAtTime(set.muted ? 0 : 0.5, ac.currentTime, 0.03); }, mute = () => { set.muted = !set.muted; keep(); snd(); }, nextCam = () => { set.cam = ((set.cam | 0) + 1) % 3; keep(); pop([say("차 뒤에서", "Behind the car"), say("운전석에서", "Driver's seat"), say("위에서", "From above")][set.cam]); }; snd();
    const fs = () => { const d = document, on = d.fullscreenElement || d.webkitFullscreenElement; try { const p = on ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (root.requestFullscreen || root.webkitRequestFullscreen).call(root); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
    if (!(root.requestFullscreen || root.webkitRequestFullscreen)) $("rdFull").hidden = true;
    const exit = () => { engineOff(); try { window.close(); } catch (e) {} setTimeout(() => { location.href = say("index.html", "index-en.html"); }, 150); };
    $("rdGo").addEventListener("click", go); $("rdAgain").addEventListener("click", () => { if (state === "pause") { audio(); pause(false); } else { cs.p0 = null; go(); } }); $("rdGarage").addEventListener("click", garage); $("rdPause").addEventListener("click", () => pause(true)); $("rdSnd").addEventListener("click", mute); $("rdCam").addEventListener("click", nextCam); $("rdFull").addEventListener("click", fs); $("rdExit").addEventListener("click", exit);
    root.querySelectorAll(".rd-top button").forEach(b => b.addEventListener("click", () => b.blur()));
    const MAP = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "g", KeyW: "g", Space: "g", ArrowDown: "b", KeyS: "b" };
    addEventListener("keydown", e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; const k = MAP[e.code];
        if (state === "play" && k) { if (!key[k] && (k === "l" || k === "r")) { key.last = k === "l" ? -1 : 1; me.keys[me.zone]++; } key[k] = 1; e.preventDefault(); return; }
        if (state === "garage" && (k === "l" || k === "r") && !e.repeat) { choose(IDS[(IDS.indexOf(set.car) + (k === "r" ? 1 : IDS.length - 1)) % IDS.length]); e.preventDefault(); return; }
        if (e.repeat) return; if (e.code === "KeyM") mute(); else if (e.code === "KeyF") fs(); else if (e.code === "KeyC" && state === "play") nextCam(); else if (e.code === "KeyP" || e.code === "Escape") pause(state === "play");
        else if ((e.code === "Enter" || e.code === "Space") && !(document.activeElement && document.activeElement.tagName === "BUTTON")) { if (state === "garage") go(); else if (!$("rdCard").hidden) $("rdAgain").click(); e.preventDefault(); }
    });
    /* 글쇠를 뗌. 반대쪽이 2.5초 넘게 눌린 채로 남아 있으면 걸린 것으로 보고 같이 풂 */
    const downAt = { l: 0, r: 0 }; addEventListener("keyup", e => { const k = MAP[e.code]; if (!k) return; key[k] = 0; const o = k === "l" ? "r" : k === "r" ? "l" : ""; if (o && key[o] && performance.now() - downAt[o] > 2500) key[o] = 0; });
    addEventListener("keydown", e => { const k = MAP[e.code]; if (k === "l" || k === "r") downAt[k] = performance.now(); });
    root.querySelectorAll(".rd-pad button").forEach(b => { const k = b.dataset.k, on = e => { e.preventDefault(); if (k === "l" || k === "r") { key.last = k === "l" ? -1 : 1; me.keys[me.zone]++; } key[k] = 1; b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch (x) {} }, off = () => { key[k] = 0; b.classList.remove("on"); }; b.addEventListener("pointerdown", on); ["pointerup", "pointercancel", "lostpointercapture"].forEach(n => b.addEventListener(n, off)); b.addEventListener("contextmenu", e => e.preventDefault()); });
    view.addEventListener("pointerdown", e => { if (state !== "garage") return; orbit.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { view.setPointerCapture(e.pointerId); } catch (x) {} });
    view.addEventListener("pointermove", e => { const d = orbit.drag; if (!d || d.id !== e.pointerId) return; orbit.a -= (e.clientX - d.x) * 0.008; orbit.e = clamp(orbit.e + (e.clientY - d.y) * 0.005, 0.02, 0.75); d.x = e.clientX; d.y = e.clientY; orbit.auto = false; });
    ["pointerup", "pointercancel"].forEach(n => view.addEventListener(n, () => { orbit.drag = null; }));
    addEventListener("resize", size); if (window.ResizeObserver) new ResizeObserver(size).observe(root);
    document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(true); engineOff(); } last = 0; stat.reset(); }); addEventListener("blur", () => { for (const k in key) key[k] = 0; if (state === "play") pause(true); });
}
window.__road3d = { me, key, set, stat, traffic, CARS, pickCar, get eng() { return eng; }, get car() { return car; }, get state() { return state; }, get step() { return step; }, get R() { return R; }, get cam() { return cam; }, goStep, go, garage, pause, frame, jump(s) { me.s = s; }, skip(t) { time += t; }, get aa() { return R.getContext().getContextAttributes().antialias; }, finish, judge, STEPS };   // 시험용
boot().catch(e => { console.error(e); fail(say("불러오지 못했어요. 새로고침해 보세요.", "Couldn't load. Please refresh the page.")); });
