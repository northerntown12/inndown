/* 로드 트립 3D — 해안도로 세상 (2027-01-02)
   길·바다·산·나무·집·하늘을 모두 코드로 만듦. 그림 파일 없음 */
import * as T from "./road3d-lib.js?v=12";
import { buildNight, setTree } from "./road3d-night.js?v=12";
import { buildWild } from "./road3d-wild.js?v=13";

/* ---------- 작은 도구 ---------- */
const say = (ko, en) => document.documentElement.lang === "en" ? en : ko;      // 영어 페이지면 영어 글
export function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const H = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise(x, y) { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return mix(mix(H(a, b), H(a + 1, b), s), mix(H(a, b + 1), H(a + 1, b + 1), s), t); }
const fbm = (x, y, o) => { let f = 0, a = 0.5; for (let i = 0; i < (o || 4); i++) { f += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return f; };

/* ---------- 길 ---------- */
/* 해안도로 0~T0, 터널 T0~T1, 밤 도시 T1~CE, 새벽 숲길 CE~DT, 아침 사막 DT~LEN */
export const LEN = 11000, CE = 6400, DT = 8600, T0 = 3600, T1 = 4060, CO = T0 - 440, STEP = 2, HALF = 8.2, LANE = 3.6;
const dirOf = (el, az) => new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
export const SUN2 = dirOf(0.2, 0.62), SUN3 = dirOf(0.66, 1.05);      // 새벽 해, 아침 해
export const SUN = (() => { const el = 0.125, az = 0.62; return new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); })();
const N0 = -120 / STEP, N1 = (LEN + 700) / STEP, X = [], Y = [], Z = [], A = [], K = [];
(function () {
    let x = 0, z = 0;
    const head = s => { const e = sm(20, 260, s); return e * (0.42 * Math.sin(s / 330) + 0.3 * Math.sin(s / 173 + 1.1) - 0.3 * Math.sin(1.1) + 0.12 * Math.sin(s / 611)); };
    const pts = [];
    for (let i = 0; i <= N1; i++) { const s = i * STEP, a = head(s); pts.push([x, z, a]); x += Math.sin(a) * STEP; z -= Math.cos(a) * STEP; }
    for (let i = N0; i < 0; i++) { X.push(0); Z.push(-i * STEP); A.push(0); }
    pts.forEach(p => { X.push(p[0]); Z.push(p[1]); A.push(p[2]); });
    for (let i = 0; i < X.length; i++) { const s = (i + N0) * STEP; const fl = 1 - 0.72 * sm(T0 + 40, T1 + 60, s) + 0.62 * sm(CE - 60, CE + 300, s); Y.push(15 + (5.5 * Math.sin(s / 210 + 0.6) + 2.2 * Math.sin(s / 97)) * fl); K.push(i ? (A[i] - A[i - 1]) / STEP : 0); }
})();
export function at(s, d, out) {       // 길 위 s미터, 가운데에서 오른쪽으로 d미터
    const f = clamp(s / STEP - N0, 0, X.length - 1.001), i = Math.floor(f), t = f - i, a = mix(A[i], A[i + 1], t);
    out = out || {}; out.a = a; out.x = mix(X[i], X[i + 1], t) + Math.cos(a) * d; out.z = mix(Z[i], Z[i + 1], t) + Math.sin(a) * d; out.y = mix(Y[i], Y[i + 1], t);
    out.slope = (Y[i + 1] - Y[i]) / STEP; out.k = mix(K[i], K[i + 1], t); return out;
}
/* 땅 높이: d<0 산 쪽, d>0 바다 쪽 */
const shoreW = s => 20 + 46 * sm(0.42, 0.75, noise(s / 190 + 3.3, 7.7)) + 9 * noise(s / 37, 1.5);
function ground(s, d) {
    const p = at(s, d), e = Math.abs(d) - HALF;
    if (e <= 0) return p.y - 0.03;
    if (d < 0) {
        const r = noise(s / 260 + 11, 2.2), steep = 0.25 + 0.85 * r, h = Math.pow(Math.max(0, e - 1.5), 1.16) * steep * 0.52;
        return p.y - 0.12 + Math.min(h, 46 + 70 * r + 0.16 * e) * (0.62 + 0.76 * fbm(p.x / 52, p.z / 52, 4)) - sm(0, 3, e) * 0.35 + (e > 3 ? (fbm(p.x / 9, p.z / 9, 2) - 0.37) * Math.min(3, e * 0.12) : 0);
    }
    const w = shoreW(s), t = clamp(e / w, 0, 1), cliff = Math.pow(t, mix(1.5, 0.75, noise(s / 150, 5)));
    const y = mix(p.y - 0.15, 0.9, cliff) + (e > 2 && t < 1 ? (fbm(p.x / 11, p.z / 11, 3) - 0.44) * 5.5 * Math.sin(Math.PI * t) : 0);
    return e > w ? 0.9 - (e - w) * 0.16 : y;
}
/* 땅 그물의 가로 자리. surf = 실제로 그려진 면의 높이 (나무·집이 떠 보이지 않게 이 높이에 놓음) */
const GL = [0, 0.5, 2, 4, 7, 11, 17, 25, 36, 52, 74, 105, 150, 215, 300], GR = [0, 0.8, 2.2, 4, 7, 11, 16, 22, 30, 40, 53, 70, 95];
function surf(s, d) {
    const G = d < 0 ? GL : GR, g = d < 0 ? -1 : 1, e = clamp(Math.abs(d) - HALF, 0, G[G.length - 1] - 0.001); let j = 0; while (e >= G[j + 1]) j++;
    const u = (e - G[j]) / (G[j + 1] - G[j]), a = Math.floor(s / 6) * 6, t = (s - a) / 6, q = (x, k) => ground(x, g * (HALF + G[k]));
    return mix(mix(q(a, j), q(a, j + 1), u), mix(q(a + 6, j), q(a + 6, j + 1), u), t);
}

/* ---------- 그림 무늬 (코드로 그림) ---------- */
function canvas(w, h, f) { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); return c; }
function tex(c, srgb, rep, aniso) { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso || 1; return t; }

function roadTex(aniso) {
    /* 가로 = 길 폭(16.4m), 세로 = 12m */
    const r = rng(5), W = 1024, Hh = 768, m = W / (HALF * 2), u = d => (d + HALF) * m;
    return tex(canvas(W, Hh, g => {
        g.fillStyle = "#4a474a"; g.fillRect(0, 0, W, Hh);
        const im = g.getImageData(0, 0, W, Hh), a = im.data;
        for (let i = 0; i < a.length; i += 4) { const x = (i / 4) % W, n = (r() - 0.5) * 34 + (r() > 0.985 ? 30 : 0), d = Math.abs(x / m - HALF) % LANE, track = -9 * Math.exp(-Math.pow((d - 0.95) / 0.32, 2)) - 9 * Math.exp(-Math.pow((d - 2.65) / 0.32, 2)); a[i] += n + track; a[i + 1] += n + track; a[i + 2] += n + track; }
        g.putImageData(im, 0, 0);
        g.strokeStyle = "rgba(24,22,24,.22)"; g.lineWidth = 1.6; for (let k = 0; k < 3; k++) { let x = r() * W, y = r() * Hh * 0.6 + 60; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { x += (r() - 0.5) * 46; y += r() * 18; g.lineTo(x, y); } g.stroke(); }
        const line = (d, w, c, y0, y1) => { g.fillStyle = c; g.fillRect(u(d - w / 2), y0, w * m, y1 - y0); };
        line(-0.17, 0.13, "#e8b02c", 0, Hh); line(0.17, 0.13, "#e8b02c", 0, Hh);
        for (const s of [-1, 1]) { line(s * LANE, 0.13, "#e9e5dc", Hh * 0.2, Hh * 0.62); line(s * (LANE * 2 + 0.02), 0.15, "#e9e5dc", 0, Hh); }
        g.globalCompositeOperation = "multiply"; for (let k = 0; k < 2600; k++) { const v = 150 + r() * 90; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(r() * W, r() * Hh, 1 + r() * 5, 1 + r() * 3); }
    }), true, true, aniso);
}
function groundTex(aniso) {
    const r = rng(9);
    return tex(canvas(512, 512, (g, w, h) => {
        g.fillStyle = "#c9c9c9"; g.fillRect(0, 0, w, h);
        for (let k = 0; k < 14000; k++) { const v = 120 + r() * 135 | 0, x = r() * w, y = r() * h; g.strokeStyle = `rgba(${v},${v},${v},.5)`; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 7, y - r() * 11); g.stroke(); }
    }), true, true, aniso);
}
const softDot = (c0, c1) => tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, c0); q.addColorStop(0.25, c1); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), true);

/* ---------- 하늘: 시작할 때 한 번만 그려 두고 계속 씀 (그래서 가벼움) ---------- */
export function bakeSky(r, size) {
    const float = !!r.getContext().getExtension("EXT_color_buffer_float");
    const rt = new T.WebGLRenderTarget(size, size / 2, { type: float ? T.HalfFloatType : T.UnsignedByteType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    rt.texture.mapping = T.EquirectangularReflectionMapping; rt.texture.wrapS = T.RepeatWrapping;
    const m = new T.ShaderMaterial({ uniforms: { sun: { value: SUN } }, depthTest: false, depthWrite: false, toneMapped: false,
        vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `varying vec2 v;uniform vec3 sun;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
void main(){float ph=(v.x-.5)*6.2831853,th=(v.y-.5)*3.1415927;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));
 float y=d.y,s=max(dot(d,sun),0.);float az=max(dot(normalize(d.xz+1e-5),normalize(sun.xz)),0.);
 vec3 top=vec3(.045,.095,.30),mid=vec3(.25,.22,.44),low=mix(vec3(.78,.36,.36),vec3(1.12,.43,.12),pow(az,1.6));
 vec3 c=mix(low,mid,smoothstep(0.,.27,y));c=mix(c,top,smoothstep(.16,.85,y));
 c+=vec3(1.3,.42,.08)*pow(s,8.)*.42+vec3(2.1,1.0,.32)*pow(s,90.)*.7;
 if(y>.015){vec2 q=d.xz/(y+.11);float a=fb(q*vec2(.62,.95)+4.),b=fb(q*1.9+a*1.6+9.);float cl=smoothstep(.44,.74,a*.72+b*.42)*smoothstep(.015,.13,y);
  float edge=smoothstep(.5,.72,a*.72+b*.42);vec3 lit=mix(vec3(.72,.34,.42),vec3(2.2,.74,.22),pow(az,1.3)*.85+.08);vec3 dark=vec3(.20,.14,.26);
  c=mix(c,mix(lit,dark,smoothstep(.55,1.,a*.7+b*.5)*.75),cl*.92*mix(1.,.6,smoothstep(.4,.9,y)));
  float w=fb(vec2(q.x*.35+q.y*.2,q.y*3.2)+20.);c+=vec3(.9,.42,.28)*smoothstep(.52,.85,w)*.28*smoothstep(.1,.3,y)*(1.-smoothstep(.5,.9,y))*(.3+az);}
 float disc=smoothstep(.99945,.99972,s);c=mix(c,vec3(9.,6.2,3.4),disc*smoothstep(-.01,.01,y));
 if(y<0.){vec3 g=mix(low*.55,vec3(.10,.09,.12),smoothstep(0.,-.35,y));c=g;}
 gl_FragColor=vec4(c,1.);}` });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(), tm = r.toneMapping; sc.add(q); q.frustumCulled = false; r.toneMapping = 0;
    r.setRenderTarget(rt); r.render(sc, new T.Camera()); r.setRenderTarget(null); r.toneMapping = tm; m.dispose(); q.geometry.dispose();
    return rt.texture;
}

/* 하늘은 다른 것을 다 그린 뒤 빈 곳에만 그림 (가려질 곳을 그리지 않아서 빠름) */
export function skyMesh(u) {
    const m = new T.ShaderMaterial({ uniforms: { t: u.t, t2: u.t2, k: u.k, ip: { value: new T.Matrix4() }, iv: { value: new T.Matrix4() } }, depthWrite: false,
        vertexShader: "varying vec3 d;uniform mat4 ip,iv;void main(){vec4 q=ip*vec4(position.xy,1.,1.);d=(iv*vec4(q.xyz/q.w,0.)).xyz;gl_Position=vec4(position.xy,1.,1.);}",
        fragmentShader: "varying vec3 d;uniform sampler2D t,t2;uniform float k;void main(){vec3 n=normalize(d);vec2 q=vec2(atan(n.z,n.x)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5);vec3 c;if(k<=0.)c=texture2D(t,q).rgb;else if(k>=1.)c=texture2D(t2,q).rgb;else c=mix(texture2D(t,q).rgb,texture2D(t2,q).rgb,k);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
    const o = new T.Mesh(new T.PlaneGeometry(2, 2), m); o.frustumCulled = false; o.renderOrder = 50; o.matrixAutoUpdate = false;
    o.onBeforeRender = (r, s, c) => { m.uniforms.ip.value.copy(c.projectionMatrixInverse); m.uniforms.iv.value.copy(c.matrixWorld); }; return o;
}

/* ---------- 바다 ---------- */
function waterNormal() {
    const S = 256, h = new Float32Array(S * S), r = rng(3), W = [];
    for (let k = 0; k < 46; k++) { const f = 1 + Math.floor(r() * 13), g = Math.round((r() - 0.5) * 13); W.push([f, g, r() * 6.28, 1 / Math.pow(f * f + g * g, 0.62)]); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const w of W) v += w[3] * Math.sin((w[0] * x + w[1] * y) / S * 6.2831853 + w[2]); h[y * S + x] = v; }
    return tex(canvas(S, S, g => { const im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = (a, b) => h[((b + S) % S) * S + (a + S) % S], dx = (q(x - 1, y) - q(x + 1, y)) * 2.4, dy = (q(x, y - 1) - q(x, y + 1)) * 2.4, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4; im.data[i] = (dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }), false, true);
}
function sea(fogCol, fogD) {
    const t = waterNormal(); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
    const m = new T.ShaderMaterial({ uniforms: { time: { value: 0 }, sun: { value: SUN }, nm: { value: t }, fc: { value: fogCol }, fd: { value: fogD } },
        vertexShader: "varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
        fragmentShader: `varying vec3 w;uniform float time,fd;uniform vec3 sun,fc;uniform sampler2D nm;
void main(){vec3 V=cameraPosition-w;float L=length(V);V/=L;vec2 p=w.xz;
 vec3 a=texture2D(nm,p*.021+time*vec2(.012,.008)).xyz*2.-1.,b=texture2D(nm,p*.063+time*vec2(-.018,.021)).xyz*2.-1.,e=texture2D(nm,p*.0043+time*vec2(.004,-.003)).xyz*2.-1.;
 float q=mix(1.,.34,smoothstep(40.,900.,L));vec3 N=normalize(vec3((a.x*.5+b.x*.38+e.x*.5)*q,1.6,(a.y*.5+b.y*.38+e.y*.5)*q));
 vec3 R=reflect(-V,N);R.y=abs(R.y);float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);
 float az=max(dot(normalize(R.xz),normalize(sun.xz)),0.);vec3 low=mix(vec3(.70,.33,.34),vec3(1.08,.44,.14),az*az);
 vec3 sky=mix(low,vec3(.24,.21,.42),smoothstep(0.,.3,R.y));sky=mix(sky,vec3(.05,.10,.30),smoothstep(.2,.9,R.y));sky+=vec3(1.3,.42,.08)*pow(max(dot(R,sun),0.),8.)*.4;
 vec3 deep=mix(vec3(.012,.075,.115),vec3(.02,.15,.18),max(dot(N,V),0.));
 vec3 c=mix(deep,sky,clamp(F*1.05,0.,1.));
 float sp=pow(max(dot(normalize(V+sun),N),0.),420.)*7.+pow(max(dot(normalize(V+sun),N),0.),60.)*.55;c+=vec3(1.9,1.05,.5)*sp;
 float f=1.-exp(-fd*fd*L*L*.35);c=mix(c,mix(fc,vec3(1.15,.5,.18),pow(max(dot(-V,sun),0.),5.)),f*.85);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` });
    const g = new T.PlaneGeometry(9000, 9000, 1, 1); g.rotateX(-Math.PI / 2);
    const o = new T.Mesh(g, m); o.position.y = 0.15; return o;
}

/* ---------- 나무와 물건 모양 ---------- */
function paint(g, f) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const q = typeof f === "function" ? f(p.getX(i), p.getY(i), p.getZ(i), i) : f; c[i * 3] = q[0]; c[i * 3 + 1] = q[1]; c[i * 3 + 2] = q[2]; } g.setAttribute("color", new T.BufferAttribute(c, 3)); return g; }
function join(l) { return T.mergeGeometries(l.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) g.deleteAttribute(k); return g; })); }
const put = (g, x, y, z, rx, ry, rz) => { const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)); m.setPosition(x, y, z); return g.applyMatrix4(m); };
function rough(g, amt, f, sd) { g = T.mergeVertices(g.deleteAttribute("uv") && g.deleteAttribute("normal") && g); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * (fbm(x * f + sd, y * f + z * f * 1.3, 3) - 0.45) * 2; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(p.count * 2), 2)); return g; }

function palm(seed, low) {
    const r = rng(seed), H0 = 8.5, lean = 0.9, tr = [], segs = low ? 2 : 6, rs = low ? 4 : 7, leaf = [];
    const cx = t => lean * t * t, rad = t => mix(0.24, 0.13, t) + 0.1 * Math.exp(-t * 14), P = [], I = [], C = [], U = [];
    for (let i = 0; i <= segs * 2; i++) { const t = i / (segs * 2); for (let j = 0; j <= rs; j++) { const a = j / rs * 6.2832, q = rad(t) * (i % 2 ? 1.08 : 0.94); P.push(cx(t) + Math.cos(a) * q, t * H0, Math.sin(a) * q); const b = (i % 2 ? 0.34 : 0.24); C.push(b * 1.1, b * 0.9, b * 0.72); U.push(0, 0); } }
    for (let i = 0; i < segs * 2; i++) for (let j = 0; j < rs; j++) { const w = rs + 1, a = i * w + j; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); tr.push(g);
    const n = low ? 9 : 17;
    for (let k = 0; k < n; k++) {
        const a = k / n * 6.2832 * 2.02 + r() * 0.3, up = k < n * 0.45 ? 0.75 + r() * 0.35 : 0.12 + r() * 0.3, L = 3.2 + r() * 0.8, S = low ? 3 : 6, pos = [], uv = [], ix = [], ca = Math.cos(a), sa = Math.sin(a);
        for (let i = 0; i <= S; i++) { const t = i / S, x = L * t * (1 - 0.16 * t), y = L * (up * t - (0.72 + up * 0.55) * t * t), w = 0.62 * Math.sin(Math.PI * Math.pow(t * 0.94 + 0.06, 0.7)) + 0.03; for (const e of [-1, 0, 1]) { const dx = -sa * e * w, dz = ca * e * w, q = y - Math.abs(e) * w * 0.42; pos.push(cx(1) + ca * x + dx, H0 + q, sa * x + dz); uv.push(e * 0.5 + 0.5, t); } }
        for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) { const q = i * 3 + j; ix.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
        const f = new T.BufferGeometry(); f.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); f.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); f.setIndex(ix); f.computeVertexNormals();
        const nn = f.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, nn.getX(i) * 0.4, Math.abs(nn.getY(i)) * 0.6 + 0.5, nn.getZ(i) * 0.4);
        const s = 0.8 + r() * 0.4; leaf.push(paint(f, [0.55 * s, 0.68 * s, 0.34 * s]));
    }
    return { trunk: join(tr), leaf: join(leaf) };
}
function leafTex() {
    return tex(canvas(128, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.lineCap = "round"; for (let i = 0; i < 58; i++) { const y = h - 6 - i / 58 * (h - 12); for (const s of [-1, 1]) { g.strokeStyle = i % 3 ? "#e8f0c8" : "#c7d79a"; g.lineWidth = 6.2; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * 34, y - 10, w / 2 + s * 62, y - 26); g.stroke(); } } g.strokeStyle = "#f0e8b0"; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 4); g.stroke(); }), true);
}
const green = (y0, y1, a, b) => (x, y, z) => { const t = clamp((y - y0) / (y1 - y0), 0, 1), n = 0.8 + 0.45 * noise(x * 2.3 + 9, z * 2.3 + y); return [mix(a[0], b[0], t) * n, mix(a[1], b[1], t) * n, mix(a[2], b[2], t) * n]; };
function pine(low) {     // 우산 모양 소나무
    const l = [], tr = [0.2, 0.13, 0.09];
    l.push(paint(put(new T.CylinderGeometry(0.13, 0.26, 5.4, 7, 1), 0.1, 2.6, 0, 0, 0, -0.05), tr)); for (const a of [0.5, 2.4, 4.4]) l.push(paint(put(new T.CylinderGeometry(0.05, 0.11, 2.4, 5, 1), 0.25 + Math.cos(a) * 0.75, 5.7, Math.sin(a) * 0.75, Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75), tr));
    [[0.2, 7, 0, 2.5], [1.9, 6.6, 0.7, 1.7], [-1.5, 6.6, 1, 1.7], [-0.5, 6.5, -1.8, 1.7], [1.1, 6.6, -1.3, 1.5]].forEach((b, i) => { const g = rough(new T.IcosahedronGeometry(1, low ? 0 : 1), low ? 0.2 : 0.5, 1.9, i * 7); g.scale(b[3], b[3] * 0.5, b[3]); g.computeVertexNormals(); l.push(paint(put(g, b[0], b[1], b[2]), green(5.8, 8, [0.045, 0.085, 0.05], [0.2, 0.29, 0.1]))); });
    return join(l);
}
function cypress(low) { const g = rough(new T.SphereGeometry(1, low ? 5 : 10, low ? 5 : 11), 0.35, 2.3, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = clamp((p.getY(i) + 1) / 2, 0, 1), w = 0.95 * Math.pow(1 - t, 0.55) + 0.05; p.setXYZ(i, p.getX(i) * w * 1.15, 0.5 + t * 8.2, p.getZ(i) * w * 1.15); } g.computeVertexNormals(); return join([paint(g, green(0, 8, [0.035, 0.07, 0.045], [0.14, 0.21, 0.09])), paint(put(new T.CylinderGeometry(0.1, 0.14, 1, 6, 1), 0, 0.4, 0), [0.2, 0.13, 0.09])]); }
function bush(low) { const l = []; [[0, 0.35, 0, 0.9], [0.7, 0.28, 0.3, 0.6], [-0.6, 0.25, -0.3, 0.65]].forEach((b, i) => { const g = rough(new T.IcosahedronGeometry(1, low ? 0 : 1), 0.5, 2, i * 5 + 1); g.scale(b[3], b[3] * 0.72, b[3]); g.computeVertexNormals(); l.push(paint(put(g, b[0], b[1], b[2]), green(0, 1, [0.06, 0.1, 0.045], [0.27, 0.33, 0.13]))); }); return join(l); }
function rock() { const g = rough(new T.IcosahedronGeometry(1, 1), 0.95, 1.1, 2); g.scale(1, 0.72, 1.15); const q = g.toNonIndexed(); q.computeVertexNormals(); return join([paint(q, (x, y, z) => { const n = 0.7 + 0.6 * noise(x * 3, y * 4 + z); return [0.36 * n, 0.29 * n, 0.25 * n]; })]); }
function lamp() { const l = []; const c = [0.11, 0.115, 0.13]; l.push(paint(put(new T.CylinderGeometry(0.06, 0.1, 7, 8, 1), 0, 3.5, 0), c), paint(put(new T.CylinderGeometry(0.16, 0.18, 0.5, 8, 1), 0, 0.25, 0), c), paint(put(new T.CylinderGeometry(0.045, 0.06, 2.6, 6, 1), 1.2, 7.25, 0, 0, 0, -1.35), c), paint(put(new T.BoxGeometry(0.85, 0.1, 0.28), 2.7, 7.5, 0, 0, 0, 0.1), c)); return join(l); }
function post() { return join([paint(put(new T.BoxGeometry(0.12, 1.0, 0.16), 0, 0.35, 0), [0.42, 0.42, 0.45])]); }
function house(r, k) {
    const l = [], wl = [], w = 6 + r() * 3.5, d = 6 + r() * 3, h = k ? 6.2 : 3.5 + r() * 0.8, v = [[0.92, 0.86, 0.76], [0.9, 0.72, 0.56], [0.86, 0.82, 0.78], [0.88, 0.62, 0.48]][Math.floor(r() * 4)], rf = [0.48, 0.17, 0.09];
    l.push(paint(put(new T.BoxGeometry(w, h + 6, d), 0, h / 2 - 3, 0), (x, y) => { const q = 0.82 + 0.18 * clamp(y / h, 0, 1); return [v[0] * q * 0.8, v[1] * q * 0.8, v[2] * q * 0.8]; }));
    const rg = new T.BufferGeometry(), e = 0.5, a = w / 2 + e, b = d / 2 + e, y0 = h - 0.1, y1 = h + 1.7, q = a * 0.45, V = [[-a, y0, -b], [a, y0, -b], [a, y0, b], [-a, y0, b], [-q, y1, 0], [q, y1, 0]], F = [[0, 4, 1], [1, 4, 5], [1, 5, 2], [2, 5, 3], [3, 5, 4], [3, 4, 0]], P = []; F.forEach(f => f.forEach(i => P.push(...V[i]))); rg.setAttribute("position", new T.Float32BufferAttribute(P, 3)); rg.setAttribute("uv", new T.Float32BufferAttribute(new Array(36).fill(0), 2)); rg.computeVertexNormals(); l.push(paint(rg, rf));
    const fl = k ? 2 : 1; for (let f = 0; f < fl; f++) for (const s of [-1, 1]) { for (let i = -1; i <= 1; i++) { const lit = r() > 0.35, c = lit ? [1, 0.72, 0.36] : [0.06, 0.07, 0.1]; (lit ? wl : l).push(paint(put(new T.PlaneGeometry(0.95, 1.25), i * w * 0.29, 1.7 + f * 2.8, s * (d / 2 + 0.02), 0, s > 0 ? 0 : Math.PI), c)); } for (let i = -1; i <= 1; i += 2) { const lit = r() > 0.4; (lit ? wl : l).push(paint(put(new T.PlaneGeometry(0.95, 1.25), s * (w / 2 + 0.02), 1.7 + f * 2.8, i * d * 0.24, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2), lit ? [1, 0.72, 0.36] : [0.06, 0.07, 0.1])); } }
    l.push(paint(put(new T.BoxGeometry(0.7, 1.8, 0.7), w * 0.25, h + 1.2, d * 0.15), [0.6, 0.5, 0.42]));
    return { wall: join(l), win: wl.length ? join(wl) : null };
}
function boat() { const l = []; const h = new T.SphereGeometry(1, 14, 8, 0, 6.2832, Math.PI / 2, Math.PI / 2); h.scale(1.1, 0.9, 3.4); l.push(paint(h, [0.85, 0.85, 0.86])); l.push(paint(put(new T.CylinderGeometry(0.05, 0.06, 9, 6), 0, 4.5, -0.3), [0.5, 0.4, 0.3])); const s = (a, c) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(a, 3)); g.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2)); g.computeVertexNormals(); l.push(paint(g, c)); }; s([0, 0.9, -0.1, 0, 8.8, -0.25, 0.5, 0.9, 3], [1, 0.86, 0.72]); s([0, 0.7, -0.5, 0, 7.6, -0.4, 0.35, 0.7, -3.1], [1, 0.8, 0.66]); return join(l); }

/* 가벼운 재질일 때 하늘빛(위·아래) */
const AMB = [["mGround", ".30,.24,.31", ".20,.13,.13"], ["mVC", ".32,.26,.33", ".20,.13,.13"], ["mVC2", ".34,.27,.33", ".22,.15,.14"], ["mLeaf", ".36,.29,.34", ".22,.15,.14"], ["mWall", ".32,.26,.33", ".20,.13,.13"]];
/* 같은 모양 여러 개 + 자리표 → 한 덩어리 (그리기 명령을 줄임. 오래된 컴퓨터는 이 횟수가 가장 느림) */
function bake(list, uv) {      // [[모양, [자리표…]], …]
    let nv = 0, ni = 0; list = list.map(q => [q[0].index ? q[0] : (q[0] = T.mergeVertices(q[0])), q[1]]); for (const [g, L] of list) { nv += g.attributes.position.count * L.length; ni += g.index.count * L.length; }
    if (!nv) return null;
    /* 방향과 색은 작은 숫자(1바이트)로 담아 그래픽카드에 올리는 양을 절반으로 줄임 */
    const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), C = new Uint8Array(nv * 4).fill(255), U = uv ? new Float32Array(nv * 2) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0;
    for (const [g, L] of list) { const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, u = g.attributes.uv && g.attributes.uv.array, x = g.index.array, m = p.length / 3;
        for (const M of L) { const e = M.elements, q = 1 / Math.hypot(e[0], e[1], e[2]);
            for (let i = 0; i < m; i++) { const a = i * 3, b = (v + i) * 3, h = (v + i) * 4; for (let j = 0; j < 3; j++) { P[b + j] = e[j] * p[a] + e[4 + j] * p[a + 1] + e[8 + j] * p[a + 2] + e[12 + j]; N[h + j] = Math.max(-127, Math.min(127, (e[j] * n[a] + e[4 + j] * n[a + 1] + e[8 + j] * n[a + 2]) * q * 127)); C[h + j] = Math.max(0, Math.min(255, c[a + j] * 255 + 0.5)); } if (u && U) { U[(v + i) * 2] = u[i * 2]; U[(v + i) * 2 + 1] = u[i * 2 + 1]; } }
            for (let i = 0; i < x.length; i++) I[k++] = x[i] + v; v += m; } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("normal", new T.BufferAttribute(N, 4, true)); g.setAttribute("color", new T.BufferAttribute(C, 4, true)); if (U) g.setAttribute("uv", new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
}
/* ---------- 모두 놓기 ---------- */
export function buildWorld(scene, r, aniso) {
    const fogCol = new T.Color(0.66, 0.34, 0.29), fogD = 0.00115, W = { update: [], parts: [], coast: [], fewHide: [] }; let zn = 0; const part = (m, s0, s1, max, min, cast) => { W.parts.push({ m, s0, s1, max, min: min || 0, cast: !!cast, z: zn }); return m; };
    scene.fog = new T.FogExp2(fogCol.clone(), fogD);
    const R = rng(2027), CH = 120, chunks = []; for (let s = -120; s < T0 + 110; s += CH) chunks.push(s);
    const rT = roadTex(aniso), gT = groundTex(Math.min(4, aniso));
    const mRoad = new T.MeshStandardMaterial({ map: rT, roughness: 0.62, metalness: 0, envMapIntensity: 0.85 });
    const mGround = new T.MeshStandardMaterial({ map: gT, vertexColors: true, roughness: 1, envMapIntensity: 0.7 });
    const mVC = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.8 }), mVC2 = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide, envMapIntensity: 0.9 });
    const mLeaf = new T.MeshStandardMaterial({ vertexColors: true, map: leafTex(), alphaTest: 0.42, side: T.DoubleSide, roughness: 0.65, envMapIntensity: 1.1 });
    const mRail = new T.MeshStandardMaterial({ color: 0xa9abb0, metalness: 0.85, roughness: 0.38, side: T.DoubleSide }), mWall = new T.MeshStandardMaterial({ color: 0x8a7b6e, roughness: 0.95 });
    const mWin = new T.MeshBasicMaterial({ vertexColors: true });

    /* 길과 난간: 120m 조각마다 (안 보이는 조각은 안 그림) */
    const strip = (s0, s1, step, prof, uvf, mat, cast, recv) => {
        const P = [], U = [], I = [], n = prof.length, M = Math.round((s1 - s0) / step), o = {};
        for (let i = 0; i <= M; i++) { const s = s0 + i * step; for (let j = 0; j < n; j++) { at(s, prof[j][0], o); P.push(o.x, o.y + prof[j][1], o.z); const u = uvf(j, s); U.push(u[0], u[1]); } }
        for (let i = 0; i < M; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; I.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
        const m = new T.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = !!recv; m.matrixAutoUpdate = false; scene.add(m); return m;
    };
    const C2 = CH * 2, chunk2 = chunks.filter((q, i) => i % 2 === 0), zero = () => [0, 0];
    for (const s of chunk2) part(strip(s, Math.min(T0, s + C2), 3, [[-HALF, 0], [0, 0.06], [HALF, 0]], (j, q) => [j / 2, q / 12], mRoad, false, true), s, s + C2, 1900);
    for (const s of chunks) if (s < T0) part(strip(s, s + CH, 3, [[HALF + 0.34, 0.5], [HALF + 0.28, 0.58], [HALF + 0.36, 0.66], [HALF + 0.28, 0.74], [HALF + 0.34, 0.82]], zero, mRail, true, false), s, s + CH, 620, 0, true);
    for (const s of chunk2) part(strip(s, Math.min(T0, s + C2), 3, [[-HALF - 0.95, -0.4], [-HALF - 0.9, 0.55], [-HALF - 0.5, 0.58], [-HALF - 0.42, -0.1]], zero, mWall, false, true), s, s + C2, 900);
    /* 땅 */
    const OL = GL, OR = GR;
    const col = (s, d, x, y, z, nY) => {
        const n = noise(x / 14, z / 14), m = noise(x / 3.1, z / 3.1), e = Math.abs(d) - HALF; let c;
        const q0 = sm(0.35, 0.68, noise(x / 41 + 5, z / 41)), grass = [mix(mix(0.11, 0.2, n), mix(0.34, 0.46, n), q0), mix(mix(0.2, 0.27, n), mix(0.3, 0.36, n), q0), mix(0.065, 0.13, q0) + 0.03 * m], rk = [0.40 * (0.7 + 0.5 * m), 0.29 * (0.7 + 0.5 * m), 0.235 * (0.7 + 0.5 * m)], sand = [0.72, 0.52, 0.36];
        const st = sm(0.84, 0.62, nY); c = grass.map((v, i) => mix(v, rk[i], st));
        if (d > 0) { const q = sm(4.2, 1.9, y); c = c.map((v, i) => mix(v, sand[i], q)); if (y < 1.1) { const w = sm(1.1, 0.3, y); c = c.map(v => v * (1 - 0.45 * w)); } }
        if (e < 1.6) { const q = 1 - sm(0.4, 1.6, e); c = c.map((v, i) => mix(v, [0.40, 0.33, 0.26][i], q)); }
        return c;
    };
    const land = {};
    for (const s0 of chunk2) for (const side of [-1, 1]) {
        const O = side < 0 ? OL : OR, n = O.length, step = 6, M = C2 / step, P = [], U = [], I = [], C = [], o = {};
        for (let i = -1; i <= M + 1; i++) for (let j = 0; j < n; j++) { const s = s0 + i * step, d = side * (HALF + O[j] - (j ? 0 : 0.35)); at(s, d, o); P.push(o.x, ground(s, d), o.z); U.push(o.x / 7, o.z / 7); }
        for (let i = 0; i < M + 2; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; if (side > 0) I.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); else I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
        for (let i = -1, k = 0; i <= M + 1; i++) for (let j = 0; j < n; j++, k++) C.push(...col(s0 + i * step, side * (HALF + O[j]), P[k * 3], P[k * 3 + 1], P[k * 3 + 2], g.attributes.normal.getY(k)));
        g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I.slice((n - 1) * 6, -(n - 1) * 6)); if (side < 0) { land[s0] = g; continue; }
        const m = new T.Mesh(T.mergeGeometries([land[s0], g]), mGround); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); part(m, s0, s0 + C2, 2600);
    }
    /* 같은 물건은 한꺼번에: 120m마다 한 묶음. 멀리 있는 나무는 단순한 모양으로 바꿔 그림 */
    const bag = {}, V = new T.Vector3(), Q = new T.Quaternion(), Eu = new T.Euler(), Sc = new T.Vector3();
    const drop = (k, s, d, scale, ry, sink, yy) => { const o = at(s, d), b = Math.floor((s + 120) / 120), y = (yy != null ? yy : surf(s, d)) - (sink || 0); Eu.set(0, ry != null ? ry : R() * 6.28, 0); ((bag[k] = bag[k] || {})[b] = bag[k][b] || []).push(new T.Matrix4().compose(V.set(o.x, y, o.z), Q.setFromEuler(Eu), typeof scale === "number" ? Sc.set(scale, scale, scale) : Sc.copy(scale))); return [o.x, y, o.z]; };
    for (let s = -90; s < CO + 430; s += 4) drop("post", s, HALF + 0.45, 1, -at(s, 0).a, 0, at(s, 0).y);
    for (let s = -60; s < CO + 430; s += 26) { if (noise(s / 220, 8) > 0.38) drop("palm", s + R() * 4, HALF + 2.3 + R() * 0.8, 0.85 + R() * 0.35, null, 0.25); if (noise(s / 220, 31) > 0.5) drop("palm", s + 13 + R() * 4, -HALF - 2.6 - R() * 1.2, 0.85 + R() * 0.4, null, 0.25); }
    for (let s = -100; s < CO + 430; s += 5) {
        for (let k = 0; k < 2; k++) { const d = -HALF - 6 - Math.pow(R(), 1.5) * 120, q = noise(s / 90, d / 60 + 4); if (R() < q * 0.95) drop(R() < 0.3 ? "cyp" : "pine", s + R() * 5, d, 0.75 + R() * 0.85, null, 0.4); }
        if (R() < 0.75) drop("bush", s + R() * 5, -HALF - 1.7 - R() * 9, 0.5 + R() * 0.9, null, 0.1);
        if (R() < 0.62) drop("bush", s + R() * 5, HALF + 1.4 + R() * 10, 0.45 + R() * 0.8, null, 0.1);
        if (R() < 0.34) drop("rock", s + R() * 5, HALF + 7 + R() * (shoreW(s) - 2), 0.5 + R() * R() * 3.4, null, 0.3);
        if (R() < 0.2) drop("rock", s + R() * 5, -HALF - 3.5 - R() * 40, 0.4 + R() * 1.6, null, 0.3);
    }
    const lampAt = []; for (let s = 10; s < CO + 430; s += 64) { const a = at(s, 0).a; drop("lamp", s, -HALF - 1.5, 1, -a, 0.1, at(s, 0).y); lampAt.push(at(s, -HALF + 1.2)); }
    /* 120m마다: 큰 것(나무) 자세한·단순한 두 벌, 작은 것(기둥·덤불·바위·가로등) 한 벌, 야자 잎 두 벌 */
    const mv = g => T.mergeVertices(g), pl = palm(4), pL = palm(4, true), HI = { pine: mv(pine()), cyp: mv(cypress()), palm: mv(pl.trunk) }, LOW = { pine: mv(pine(true)), cyp: mv(cypress(true)), palm: mv(pL.trunk) }, SM = { post: mv(post()), bush: mv(bush()), rock: mv(rock()), lamp: mv(lamp()) }, leafs = [mv(pl.leaf), mv(pL.leaf)];
    const nb = Math.max(...Object.values(bag).flatMap(o => Object.keys(o).map(Number)));
    for (let b = 0; b <= nb; b++) {
        const s0 = b * 120 - 120, pick = S => Object.keys(S).filter(k => bag[k] && bag[k][b]).map(k => [S[k], bag[k][b]]), putM = (list, mat, max, min, cast) => { const g = bake(list, mat === mLeaf); if (!g) return; const m = new T.Mesh(g, mat); m.matrixAutoUpdate = false; scene.add(m); part(m, s0, s0 + 124, max, min, cast); };
        putM(pick(HI), mVC, 190, 0, true); putM(pick(LOW), mVC, 1400, 190, false); putM(pick(SM), mVC, 330, 0, false);
        if (bag.palm && bag.palm[b]) { putM([[leafs[0], bag.palm[b]]], mLeaf, 210, 0, true); putM([[leafs[1], bag.palm[b]]], mLeaf, 1300, 210, false); }
    }
    /* 집 */
    const hr = rng(77), wall = {}, win = {};
    for (let s = 90; s < CO + 410; s += 21) { if (noise(s / 210, 55) < 0.56) continue; for (const d of [-26, -47, -70]) { if (hr() < 0.42) continue; const q = s + hr() * 9, dd = d - hr() * 9, o = at(q, dd), h = house(hr, hr() > 0.45), m = new T.Matrix4().makeRotationY(-o.a + Math.PI / 2 * Math.floor(hr() * 4) + (hr() - 0.5) * 0.3); m.setPosition(o.x, surf(q, dd) + 0.9, o.z); const b = Math.floor(s / 240); h.wall.applyMatrix4(m); (wall[b] = wall[b] || []).push(h.wall); if (h.win) { h.win.applyMatrix4(m); (win[b] = win[b] || []).push(h.win); } } }
    for (const b in wall) { const m = new T.Mesh(join(wall[b]), mVC); scene.add(m); part(m, b * 240, b * 240 + 250, 2000, 0, true); if (win[b]) { const q = new T.Mesh(join(win[b]), mWin); scene.add(q); part(q, b * 240, b * 240 + 250, 1000); } }

    const extra = [];      // 느린 기기에서는 빼는 것
    /* 먼 산과 섬 (겹겹이) */
    const ridges = [], ridge = (dist, a0, a1, hgt, seed, c0) => { const P = [], C = [], I = [], n = 150; for (let i = 0; i <= n; i++) { const t = i / n, a = mix(a0, a1, t), e = Math.pow(Math.sin(Math.PI * t), 0.55), h = hgt * e * (0.25 + 1.15 * fbm(t * 7 + seed, seed, 5)); P.push(Math.sin(a) * dist, -6, -Math.cos(a) * dist, Math.sin(a) * dist, h, -Math.cos(a) * dist); C.push(c0[0] * 1.25, c0[1] * 1.15, c0[2] * 1.1, c0[0], c0[1], c0[2]); if (i < n) { const q = i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I); ridges.push(g); };
    const far = new T.Group(); scene.add(far); W.far = far;
    ridge(4300, -2.2, 0.16, 760, 3.1, [0.50, 0.29, 0.36]); ridge(3500, -2.4, -0.02, 520, 8.4, [0.40, 0.235, 0.29]); ridge(2700, -2.6, -0.3, 400, 15.2, [0.29, 0.175, 0.21]); ridge(4200, 0.86, 1.3, 210, 21.7, [0.58, 0.32, 0.33]); ridge(3900, 1.7, 2.4, 260, 33.3, [0.42, 0.27, 0.36]);

    { const m = new T.Mesh(T.mergeGeometries(ridges), new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })); m.frustumCulled = false; far.add(m); }
    const w = sea(fogCol, fogD); scene.add(w); W.sea = w;
    /* 물가 거품 */
    const foam = tex(canvas(256, 64, g => { const q = rng(6); g.clearRect(0, 0, 256, 64); for (let i = 0; i < 900; i++) { const y = q() * 64, a = Math.sin(y / 64 * Math.PI) * 0.5; g.fillStyle = `rgba(255,236,220,${a * q()})`; g.beginPath(); g.arc(q() * 256, y, 1 + q() * 4, 0, 7); g.fill(); } }), true, true);
    const mFoam = new T.MeshBasicMaterial({ map: foam, transparent: true, depthWrite: false, opacity: 0.75 });
    for (const s0 of chunk2) { const P = [], U = [], I = [], M = 40; for (let i = 0; i <= M; i++) { const s = s0 + i * 6, sw = shoreW(s) + HALF; for (const e of [1.5, 9.5]) { const o = at(s, sw + e); P.push(o.x, 0.42 - (e > 5 ? 0.16 : 0), o.z); U.push(s / 16, e > 5 ? 1 : 0); } if (i < M) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const fm = new T.Mesh(g, mFoam); scene.add(fm); part(fm, s0, s0 + C2, 800); }
    W.update.push(t => { w.material.uniforms.time.value = t; foam.offset.y = Math.sin(t * 0.7) * 0.16; foam.offset.x = t * 0.01; });
    /* 돛단배 */
    const bg = boat(), boats = []; for (let i = 0; i < 9; i++) { const o = at(250 + i * 390, 210 + R() * 520), m = new T.Mesh(bg, mVC2); m.position.set(o.x, 0.3, o.z); m.rotation.y = R() * 6; m.scale.setScalar(1.3 + R()); scene.add(m); boats.push(m); if (i % 2) extra.push(m); }
    W.update.push(t => boats.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.8 + i) * 0.05; b.position.y = 0.3 + Math.sin(t + i * 2) * 0.12; }));
    /* 등대 */
    { const s = 1500, d = 74, o = at(s, d), g = new T.Group(), l = []; l.push(paint(put(rough(new T.IcosahedronGeometry(1, 2), 0.7, 1.4, 9).scale(26, 9, 22), 0, 0, 0), (x, y, z) => { const n = 0.7 + 0.5 * noise(x / 3, z / 3 + y); return y > 5 ? [0.24 * n, 0.27 * n, 0.12 * n] : [0.36 * n, 0.28 * n, 0.23 * n]; }));
      for (let i = 0; i < 5; i++) l.push(paint(put(new T.CylinderGeometry(2.25 - i * 0.22 - 0.22, 2.25 - i * 0.22, 3.6, 20), 0, 9 + i * 3.6, 0), i % 2 ? [0.72, 0.08, 0.06] : [0.92, 0.9, 0.86]));
      l.push(paint(put(new T.CylinderGeometry(1.9, 1.9, 0.3, 20), 0, 25.4, 0), [0.15, 0.15, 0.17]), paint(put(new T.ConeGeometry(1.5, 1.6, 16), 0, 28.6, 0), [0.72, 0.08, 0.06])); g.add(new T.Mesh(join(l), mVC)); const lt = new T.Mesh(new T.CylinderGeometry(1, 1, 2.2, 12), new T.MeshBasicMaterial({ color: 0xffe9b0 })); lt.position.y = 26.7; g.add(lt); g.position.set(o.x, 0, o.z); scene.add(g); W.lhouse = g; W.light = new T.Vector3(o.x, 26.7, o.z); }
    /* 갈매기 */
    { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute([0, 0, -0.2, 0, 0, 0.25, -1.1, 0.3, 0.1, 0, 0, -0.2, 1.1, 0.3, 0.1, 0, 0, 0.25], 3)); const m = new T.MeshBasicMaterial({ color: 0x54424a, side: T.DoubleSide }), L = []; for (let i = 0; i < 14; i++) { const q = new T.Mesh(g, m); extra.push(q); L.push([q, 300 + Math.floor(i / 5) * 1200 + (i % 5) * 9, 30 + (i % 5) * 7, 14 + (i % 3) * 3]); scene.add(q); } W.update.push(t => L.forEach((b, i) => { const o = at(b[1] + 40 * Math.sin(t * 0.12 + i), b[2] + 30 * Math.cos(t * 0.15 + i)); b[0].position.set(o.x, o.y + b[3], o.z); b[0].rotation.y = t * 0.1 + i; b[0].scale.y = Math.sin(t * 6 + i * 2) * 1.6; })); }
    /* 표지판·결승문 */
    const sign = (s, f, w, h, y, glow) => { const c = canvas(512, Math.round(512 * h / w), f), o = at(s, 0), g = new T.Group(), m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex(c, true, false, aniso), roughness: 0.5, emissive: 0xffffff, emissiveMap: tex(c, true), emissiveIntensity: glow || 0.22 })); m.position.y = y; g.add(m); g.position.set(o.x, o.y, o.z); g.rotation.y = -o.a; scene.add(g); part(g, s, s, 800); return g; };
    const mPole = new T.MeshStandardMaterial({ color: 0x5d6068, metalness: 0.7, roughness: 0.4 });
    for (let k = 1; k <= 3; k++) { const g = sign(k * 1000, (c, w, h) => { c.fillStyle = "#14623f"; c.fillRect(0, 0, w, h); c.strokeStyle = "#fff"; c.lineWidth = 9; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "700 74px 'Noto Sans KR', sans-serif"; c.fillText(say("노을 해안도로", "Sunset Coast"), w / 2, h * 0.42); c.font = "800 66px 'Noto Sans KR', sans-serif"; c.fillText(say("터널까지 ", "Tunnel ") + (3.6 - k).toFixed(1) + " km", w / 2, h * 0.82); }, 3.4, 2.1, 4.1); g.children[0].position.x = 0; const o = at(k * 1000, HALF + 2.3); g.position.set(o.x, o.y, o.z); for (const x of [-1, 1]) { const q = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 5.4, 8), mPole); q.position.set(x, 2.4, -0.08); g.add(q); } }
    const arch = (s, txt) => { const g = sign(s, (c, w, h) => { c.fillStyle = "#1b1f33"; c.fillRect(0, 0, w, h); c.fillStyle = "#f5891f"; c.fillRect(0, h - 7, w, 7); c.textBaseline = "middle"; c.font = "800 40px Arial, 'Noto Sans KR', sans-serif"; if (txt) { const q = h / 4; c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); c.fillStyle = "#111"; for (let y = 0; y < 4; y++) for (let x = 0; x * q < w; x++) if ((x + y) % 2) c.fillRect(x * q, y * q, q, q); c.fillStyle = "#c8141e"; c.fillRect(w * 0.27, 0, w * 0.46, h); c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText(txt, w / 2, h / 2 + 1); } else { const a = "wowezbox", b = ".com", wa = c.measureText(a).width, wb = c.measureText(b).width, x = (w - wa - wb) / 2; c.textAlign = "left"; c.fillStyle = "#fff"; c.fillText(a, x, h / 2 - 3); c.fillStyle = "#f5891f"; c.fillText(b, x + wa, h / 2 - 3); } }, HALF * 2 + 1.6, 1.9, 6.6); for (const x of [-1, 1]) { const q = new T.Mesh(new T.BoxGeometry(0.5, 7.9, 0.5), mPole); q.position.set(x * (HALF + 0.9), 3.6, -0.3); q.castShadow = true; g.add(q); } const q = new T.Mesh(new T.BoxGeometry(HALF * 2 + 2.3, 2.1, 0.4), mPole); q.position.set(0, 6.6, -0.26); q.castShadow = true; g.add(q); };
    arch(38); 

    /* 빛 번짐 그림(가벼운 방식): 해, 가로등, 등대 */
    const dot = softDot("rgba(255,255,255,1)", "rgba(255,190,110,.55)"), spr = (c, s, op, far2) => { const m = new T.Sprite(new T.SpriteMaterial({ map: dot, color: c, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: op, sizeAttenuation: true })); m.scale.setScalar(s); scene.add(m); return m; };
    W.sunGlow = [spr(0xff8a38, 2100, 0.2), spr(0xffc880, 560, 0.55)];
{ const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(lampAt.flatMap(o => [o.x, o.y + 7.45, o.z]), 3)); const m = new T.Points(g, new T.PointsMaterial({ map: dot, color: 0xffc980, size: 2.6, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.8 })); m.frustumCulled = false; scene.add(m); W.lampPts = m; }
    W.lhGlow = spr(0xfff0c0, 30, 0.9); W.lhGlow.position.copy(W.light); W.update.push(t => { const q = Math.pow(Math.max(0, Math.sin(t * 1.1)), 12); W.lhGlow.material.opacity = 0.25 + 0.75 * q; W.lhGlow.scale.setScalar(14 + 34 * q); });
    W.dot = dot;
    /* 해안에서만 보이는 것(터널에 들어가면 숨김) */
    W.coast.push(...extra, ...boats, w, far, W.lhGlow, W.lampPts, W.lhouse);
    setTree(T.mergeVertices(join([paint(put(new T.CylinderGeometry(0.09, 0.13, 2.6, 6, 1), 0, 1.3, 0), [0.05, 0.035, 0.03]), ...[[0, 3.9, 0, 1.35], [0.7, 3.4, 0.3, 0.9], [-0.6, 3.5, -0.4, 0.95]].map((b, i) => { const g = rough(new T.IcosahedronGeometry(1, 1), 0.5, 2, i * 5 + 2); g.scale(b[3], b[3] * 0.95, b[3]); g.computeVertexNormals(); return paint(put(g, b[0], b[1], b[2]), green(2.6, 5, [0.012, 0.016, 0.014], [0.05, 0.062, 0.03])); })])));
    buildNight(scene, W, { at, strip, part, canvas, tex, rng, mix, sm, clamp, fbm, noise, ground, paint, join, put, bake, sign, dot, mGround, mPole, lampGeo: SM.lamp, bushGeo: SM.bush, pineGeo: HI.pine, mVC, rT, aniso, HALF, LEN, CE, T0, T1, zone: z => { zn = z; } });
    buildWild(scene, W, { at, strip, part, canvas, tex, rng, mix, sm, clamp, fbm, noise, paint, join, put, rough, bake, sign, arch, bushGeo: SM.bush, rockGeo: SM.rock, rT, gT, aniso, HALF, LEN, CE, DT, zone: z => { zn = z; } });
    /* 오래된 그래픽용: 땅·나무·집·담을 가벼운 재질로 바꿔 그림(색은 거의 같음). 화면을 흐리게 하는 것보다 낫다 */
    const light = new Map(), mk = (m, up, dn) => {
        const q = new T.MeshLambertMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side, alphaTest: m.alphaTest });
        q.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += mix(vec3(" + dn + "), vec3(" + up + "), normalize(vNormal).y * .5 + .5) * diffuseColor.rgb;"); };
        q.customProgramCacheKey = () => "lite" + up; light.set(m, q);
    };
    AMB.forEach(a => mk({ mGround, mVC, mVC2, mLeaf, mWall }[a[0]], a[1], a[2]));
    {   /* 길: 가벼운 재질 + 해 쪽 반짝임 */
        const q = new T.MeshLambertMaterial({ map: rT }); q.customProgramCacheKey = () => "liteRoad";
        q.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n vec3 nn=normalize(vNormal),vv=normalize(vViewPosition);reflectedLight.indirectDiffuse+=vec3(.19,.15,.22)*diffuseColor.rgb;\n#if NUM_DIR_LIGHTS > 0\n float fr=pow(1.-max(dot(nn,vv),0.),4.),sp=max(dot(reflect(-vv,nn),directionalLights[0].direction),0.);reflectedLight.indirectDiffuse+=(vec3(.30,.19,.20)*fr*.16+vec3(1.25,.58,.2)*(pow(sp,20.)*.55+pow(sp,5.)*.07)*(.2+fr));\n#endif\n"); };
        light.set(mRoad, q);
    }
    const swap = []; scene.traverse(o => { if (o.isMesh && light.has(o.material)) swap.push([o, o.material, light.get(o.material)]); });
    W.lite = on => { for (const s of swap) s[0].material = on ? s[2] : s[1]; W.few = on; };
    /* 차 자리에서 먼 것은 숨기기. view = 보는 거리 배율(느린 기기는 작게) */
    /* 자리마다 다른 하늘·안개·빛: 해안 노을 → 터널(주황 등) → 밤 도시 */
    const FC = [fogCol, new T.Color(0.085, 0.048, 0.026), new T.Color(0.082, 0.05, 0.115)], HC = [new T.Color(0x8a8fc4), new T.Color(0xffa860), new T.Color(0x8f93ff)];
    W.mood = (s, L) => {      // L = { sun, hemi, sky, envs:[노을, 밤], R }
        const a = sm(T0 - 6, T0 + 34, s), b = sm(T1 - 50, T1 + 14, s), n = sm(T0 + 60, T1 - 110, s), f = scene.fog;
        f.color.copy(FC[0]).lerp(FC[1], a).lerp(FC[2], b); f.density = mix(mix(fogD, 0.0034, a), 0.0017, b);
        L.sun.intensity = 4.6 * (1 - a); L.hemi.intensity = mix(mix(0.5, 0.5, a), 0.9, b); L.hemi.color.copy(HC[0]).lerp(HC[1], a).lerp(HC[2], b); L.sky.k.value = n; L.sky.t.value = L.skies[0]; L.sky.t2.value = L.skies[1]; L.dir.copy(SUN); L.sun.color.setHex(0xffa860);
        const night = s > T0 + 22, e = L.envs[night ? 1 : 0]; if (scene.environment !== e) scene.environment = e; scene.environmentIntensity = night ? mix(0.85, 1.7, b) : mix(0.9, 0.45, a); scene.environmentRotation.y = night ? s * 0.021 : 0;
        W.beam.hk.value = mix(0.35, 1, b); L.R.shadowMap.autoUpdate = s < T0 + 60; W.sunGlow[0].material.opacity = 0.2; W.sunGlow[1].material.opacity = 0.55;
        if (s > CE - 300) wild(s, L); return b * (1 - sm(CE, CE + 420, s));
    };
    /* 밤 → 새벽 숲 → 아침 사막 */
    const W2 = { fog: [new T.Color(0.66, 0.47, 0.32), new T.Color(0.80, 0.60, 0.46)], sun: [new T.Color(0xffc48a), new T.Color(0xfff0da)], hemi: [new T.Color(0xa8b8d8), new T.Color(0xbfd4ff)], up: [0x2a3058, 0x9aa0b0, 0x8796b8].map(h => new T.Color(h)), dn: [0x15172c, 0x5c5040, 0x7c5c42].map(h => new T.Color(h)), gc: [new T.Color(0.1, 0.1, 0.2), new T.Color(0.95, 0.66, 0.38), new T.Color(0.5, 0.46, 0.42)] };
    function wild(s, L) {
        const p = sm(CE - 250, CE + 420, s), q = sm(DT - 150, DT + 190, s), f = scene.fog, up = sm(CE - 40, CE + 480, s);
        f.color.copy(FC[2]).lerp(W2.fog[0], p).lerp(W2.fog[1], q); f.density = mix(mix(0.0017, 0.0054, p), 0.00052, q);
        L.sky.k.value = q > 0 ? q : p; L.sky.t.value = L.skies[q > 0 ? 2 : 1]; L.sky.t2.value = L.skies[q > 0 ? 3 : 2];
        L.sun.intensity = mix(4.8 * up, 4.9, q); L.sun.color.copy(W2.sun[0]).lerp(W2.sun[1], q); L.dir.copy(SUN2).lerp(SUN3, q).normalize();
        L.hemi.intensity = mix(mix(0.9, 0.35, p), 0.4, q); L.hemi.color.copy(HC[2]).lerp(W2.hemi[0], p).lerp(W2.hemi[1], q);
        const sw = [CE + 90, DT + 20], e = s < sw[0] ? 1 : s < sw[1] ? 2 : 3, near = Math.min(Math.abs(s - sw[0]), Math.abs(s - sw[1])); if (scene.environment !== L.envs[e]) scene.environment = L.envs[e]; scene.environmentIntensity = [0, 1.7, 0.95, 0.9][e] * mix(0.4, 1, sm(0, 50, near)); scene.environmentRotation.y = e === 1 ? s * 0.021 : 0;
        W.beam.hk.value = 1 - sm(CE + 60, CE + 420, s); L.R.shadowMap.autoUpdate = s > CE - 120;
        const A = W.amb; A.aU.value.copy(W2.up[0]).lerp(W2.up[1], p).lerp(W2.up[2], q); A.aD.value.copy(W2.dn[0]).lerp(W2.dn[1], p).lerp(W2.dn[2], q); A.gc.value.copy(W2.gc[0]).lerp(W2.gc[1], p).lerp(W2.gc[2], q);
        W.shaft.opacity = 0.11 * sm(CE + 250, CE + 500, s); W.sunGlow[0].material.opacity = mix(0.24 * p, 0.04, q); W.sunGlow[1].material.opacity = mix(0.45 * p, 0.3, q);
    }
    W.cull = (s, view) => { const z0 = s < T0 + 26, z1 = s > T0 - 900 && s < T1 + 60, z2 = s > T0 + 60 && s < CE + 40, z3 = s > CE - 1000 && s < DT + 60, z4 = s > DT - 420, z5 = s > DT - 1200; for (const g of W.sunGlow) g.visible = z0 || s > CE - 100; W.wood.visible = s > CE - 100 && s < DT + 30; W.sands.visible = s > DT - 60; for (const q of W.coast) q.visible = z0; if (z0 && W.few) for (const q of extra) q.visible = false; for (const p of W.parts) { if (!(p.z === 0 ? z0 : p.z === 1 ? z1 : p.z === 2 ? z2 : p.z === 3 ? z3 : p.z === 4 ? z4 : z5)) { p.m.visible = false; continue; } const d = s < p.s0 ? p.s0 - s : s > p.s1 ? s - p.s1 : 0, back = s > p.s1 + 90; p.m.visible = !back && d <= p.max * view && (!p.min || d > p.min * view); if (p.cast) p.m.castShadow = d < 45; } if (W.few) for (const q of W.fewHide) q.visible = false; };
    return W;
}
