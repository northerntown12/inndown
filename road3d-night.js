/* 로드 트립 3D — 터널과 밤 도시 (2027-01-02)
   해안도로(0~3.6km) 다음: 터널(3.6~4.06km) → 밤 도시(4.06~6.4km). 빛은 모두 그림에 미리 칠해서 아주 가벼움
   mood(s) = 자리에 따라 노을 → 터널 → 밤으로 하늘·안개·빛 바꾸기 */
import * as T from "./road3d-lib.js?v=11";

const say = (ko, en) => document.documentElement.lang === "en" ? en : ko;      // 영어 페이지면 영어 글
/* 밤 하늘 한 장. 배경용(별·달)과 차에 비치는 용(간판 불빛) 두 가지 */
export function bakeNight(r, size, shine) {
    const float = !!r.getContext().getExtension("EXT_color_buffer_float");
    const rt = new T.WebGLRenderTarget(size, size / 2, { type: float ? T.HalfFloatType : T.UnsignedByteType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); rt.texture.mapping = T.EquirectangularReflectionMapping; rt.texture.wrapS = T.RepeatWrapping;
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { shine: { value: shine ? 1 : 0 } }, vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `varying vec2 v;uniform float shine;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
void main(){float ph=(v.x-.5)*6.2831853,th=(v.y-.5)*3.1415927;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));float y=max(d.y,0.);
 vec3 c=mix(vec3(.20,.10,.24),vec3(.045,.045,.15),smoothstep(0.,.22,y));c=mix(c,vec3(.010,.016,.06),smoothstep(.15,.75,y));
 vec2 q=d.xz/(y+.14);float cl=smoothstep(.45,.8,fb(q*.8+3.));c=mix(c,vec3(.13,.08,.17),cl*.55*smoothstep(.03,.2,y)*(1.-smoothstep(.4,.9,y)));
 vec2 g=vec2(ph*cos(th)*90.,th*90.),i=floor(g);float s=h(i);vec2 o=fract(g)-.5-.3*(vec2(h(i+7.),h(i+13.))-.5);c+=vec3(.85,.9,1.1)*step(.965,s)*smoothstep(.16,.0,length(o))*(.3+1.4*fract(s*371.))*smoothstep(.06,.3,y)*(1.-cl*.8);
 vec3 mo=normalize(vec3(.30,.34,-1.));float a=max(dot(d,mo),0.);c+=vec3(.30,.32,.46)*pow(a,60.)*.5+vec3(.5,.5,.6)*pow(a,900.)*.5;float di=smoothstep(.99962,.99974,a);c=mix(c,vec3(1.9,1.8,1.55)*(.72+.4*n(d.xy*70.)),di);
 if(shine>.5){float e=d.y;vec2 k=vec2(floor(v.x*26.),floor((e+.05)*9.));float z=h(k+3.);vec3 nc=.5+.5*cos(6.2831*(z+vec3(0.,.33,.67)));vec2 f=abs(fract(vec2(v.x*26.,(e+.05)*9.))-.5);
  c+=nc*2.6*step(.45,h(k))*smoothstep(.45,.2,f.x)*smoothstep(.45,.2,f.y)*step(0.,e+.05)*smoothstep(.55,.2,e);
  float lp=smoothstep(.10,.03,abs(fract(v.x*8.)-.5))*smoothstep(.05,.0,abs(e-.78));c+=vec3(9.,7.,4.6)*lp;c+=vec3(.05,.045,.07);}
 if(d.y<0.)c=shine>.5?mix(c*.35,vec3(.03,.03,.05),smoothstep(0.,-.3,d.y)):vec3(.10,.055,.13);
 gl_FragColor=vec4(c,1.);}` });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(), tm = r.toneMapping; sc.add(q); q.frustumCulled = false; r.toneMapping = 0; r.setRenderTarget(rt); r.render(sc, new T.Camera()); r.setRenderTarget(null); r.toneMapping = tm; m.dispose(); q.geometry.dispose(); return rt.texture;
}

export function buildNight(scene, W, k) {
    const { at, strip, part, canvas, tex, rng, mix, sm, clamp, fbm, noise, ground, paint, join, put, bake, sign, dot, mGround, mPole, lampGeo, rT, aniso, HALF, LEN, CE, T0, T1 } = k, R = rng(99), END = CE, WT = HALF + 1;
    const top = d => 4.3 + 3.5 * Math.sqrt(Math.max(0, 1 - Math.pow(d / WT, 2)));      // 터널 천장 높이
    k.zone(1);

    /* ---------- 밤길 재질: 가로등 빛 웅덩이 + 젖은 길에 비친 간판 + 내 전조등 ---------- */
    const beam = { hp: { value: new T.Vector3() }, hd: { value: new T.Vector3(0, 0, -1) }, hk: { value: 1 } }; W.beam = beam;
    const nightMat = (map, kind, side) => {
        const m = new T.MeshBasicMaterial({ map, side: side || T.FrontSide });
        m.onBeforeCompile = s => {
            Object.assign(s.uniforms, beam); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 wq;").replace("#include <project_vertex>", "#include <project_vertex>\nwq=(modelMatrix*vec4(position,1.)).xyz;");
            s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 wq;uniform vec3 hp,hd;uniform float hk;\nvec3 neon(float i,float e){float z=fract(sin(i*12.9898+e*4.1)*43758.5);return (.5+.5*cos(6.2831*(z+vec3(0.,.33,.67))))*(.35+.9*fract(z*7.3));}")
                .replace("#include <opaque_fragment>", `{ float s=vMapUv.y*12.,d=(vMapUv.x-.5)*16.4; vec3 V=normalize(cameraPosition-wq); float gr=pow(1.-clamp(V.y,0.,1.),4.); vec3 base=diffuseColor.rgb,L;
` + (kind === "tunnel" ? `float a=min(fract(s/12.),1.-fract(s/12.))*12.; float p=exp(-a*a/7.); L=vec3(1.15,.66,.30)*(.20+.52*p); vec3 sh=vec3(1.5,.82,.34)*exp(-pow((abs(d)-5.2)/.9,2.))*gr*(.10+.34*p);`
                : `float a=(fract(s/40.)-.5)*40.; a=20.-abs(a); float p=exp(-a*a/62.)*(exp(-pow((d-6.)/5.,2.))+exp(-pow((d+6.)/5.,2.))); L=vec3(.085,.08,.135)+vec3(.80,.58,.36)*p;
 float e=d<0.?0.:1.,c=s/13.+e*.37,i=floor(c),f=smoothstep(.35,.65,fract(c)); vec3 nn=mix(neon(i,e),neon(i+1.,e),f); float ad=abs(d),w=ad>8.2?.55*exp(-(ad-8.2)/5.):exp(-(8.2-ad)/2.2); nn=mix(nn,vec3(.95,.62,.34),.35); L+=nn*w*.20; vec3 sh=(ad>8.2?0.:1.)*(nn*gr*(w*.55+.06)+vec3(1.3,.95,.55)*gr*p*.22);`) + `
 vec2 r=wq.xz-hp.xz; float fw=dot(r,hd.xz),la=r.x*hd.z-r.y*hd.x; float b=smoothstep(.6,7.,fw)*exp(-fw/34.)*exp(-pow(la/(1.25+fw*.17),2.)); L+=vec3(1.35,1.26,1.08)*b*hk;
 outgoingLight=base*L*1.9+sh; }
#include <opaque_fragment>`);
        }; m.customProgramCacheKey = () => "night" + kind; return m;
    };
    const mTR = nightMat(rT, "tunnel"), mCR = nightMat(rT, "city"), roadP = [[-HALF, 0], [0, 0.06], [HALF, 0]], roadU = (j, q) => [j / 2, q / 12];
    const even = (a, b, n) => (b - a) / Math.round((b - a) / n);      // 조각 길이에 딱 맞는 간격(틈 없게)
    const cut = (a, b, n, f) => { const L = (b - a) / Math.round((b - a) / n); for (let s = a; s < b - 1; s += L) f(s, s + L); };
    cut(T0, T1, 230, (a, b) => part(strip(a, b, (b - a) / 76, roadP, roadU, mTR), a, b, 900));

    /* ---------- 터널 ---------- */
    {
        const tT = tex(canvas(1024, 512, (g, w, h) => {      // 가로 = 벽에서 벽까지, 세로 = 24m(등 2개)
            g.fillStyle = "#1f1712"; g.fillRect(0, 0, w, h); const r = rng(4);
            for (const s of [0, 1]) { const x = u => s ? w - u : u; { const q = g.createLinearGradient(s ? w : 0, 0, s ? w - 250 : 250, 0); q.addColorStop(0, "#2e241c"); q.addColorStop(0.5, "#4b3b2e"); q.addColorStop(1, "#3a2c21"); g.fillStyle = q; } g.fillRect(s ? w - 250 : 0, 0, 250, h); g.fillStyle = "#b8621c"; g.fillRect(x(s ? 128 : 116), 0, 12, h); g.fillStyle = "rgba(40,28,20,.5)"; for (let y = 0; y < h; y += 32) g.fillRect(s ? w - 250 : 0, y, 250, 1.5); for (let u = 0; u < 250; u += 25) g.fillRect(x(u), 0, 2, h); g.fillStyle = "#241b15"; g.fillRect(x(s ? 256 : 250), 0, 6, h); g.fillRect(x(s ? 30 : 0), 0, 30, h); }
            g.fillStyle = "rgba(20,14,10,.5)"; for (let y = 0; y < h; y += 128) g.fillRect(256, y, w - 512, 3);
            for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,220,170" : "0,0,0"},${r() * 0.07})`; g.fillRect(r() * w, r() * h, 2 + r() * 20, 1 + r() * 5); }
            for (let n = -1; n <= 2; n++) for (const x of [340, w - 340]) { const y = n * 256; g.save(); g.translate(x, y); g.scale(1.45, 0.82); const q = g.createRadialGradient(0, 0, 0, 0, 0, 230); q.addColorStop(0, "rgba(255,170,84,.80)"); q.addColorStop(0.28, "rgba(255,140,52,.30)"); q.addColorStop(0.62, "rgba(255,120,40,.09)"); q.addColorStop(1, "rgba(255,120,30,0)"); g.globalCompositeOperation = "lighter"; g.fillStyle = q; g.fillRect(-240, -240, 480, 480); g.restore(); }
            for (let n = 0; n <= 2; n++) for (const x of [340, w - 340]) { g.fillStyle = "#fff3d6"; g.fillRect(x - 11, n * 256 - 34, 22, 68); }
        }), true, true, aniso), mT = new T.MeshBasicMaterial({ map: tT, side: T.DoubleSide });
        const prof = [[-WT, -0.1], [-WT, 2.2], [-WT, 4.3]], N = 12; for (let i = 1; i < N; i++) { const a = Math.PI * i / N; prof.push([-Math.cos(a) * WT, 4.3 + Math.sin(a) * 3.5]); } prof.push([WT, 4.3], [WT, 2.2], [WT, -0.1]);
        let len = [0]; prof.forEach((p, i) => { if (i) len.push(len[i - 1] + Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1])); }); const all = len[len.length - 1];
        cut(T0, T1, 115, (a, b) => part(strip(a, b, 11.5, prof, (j, q) => [len[j] / all, q / 24], mT), a, b, 900));
        const mK = new T.MeshBasicMaterial({ color: 0x3a2c22 }); for (const s of [-1, 1]) { const p = [[HALF, 0], [HALF + 0.02, 0.3], [WT, 0.32]].map(q => [q[0] * s, q[1]]); if (s < 0) p.reverse(); part(strip(T0, T1, 11.5, p, () => [0, 0], mK), T0, T1, 900); }
        /* 비상구 표시등 */
        const gl = []; for (let s = T0 + 50; s < T1; s += 70) for (const e of [-1, 1]) { const o = at(s, e * (WT - 0.06)), g = new T.BoxGeometry(0.08, 0.5, 1.1); paint(g, 0); gl.push(paint(put(new T.BoxGeometry(0.08, 0.5, 1.1), o.x, o.y + 2.7, o.z, 0, -o.a, 0), [0.1, 1.5, 0.55])); }
        part((m => { scene.add(m); return m; })(new T.Mesh(join(gl), new T.MeshBasicMaterial({ vertexColors: true }))), T0, T1, 500);
        /* 산: 터널 위를 덮는 언덕 + 입구 벽 */
        const lid = (s, d) => { const b = at(s, 0).y, q = s - T0, o = at(s, d), h = b + 12.5 + (2.5 + 20 * sm(0, 90, q)) * (0.35 + 1.1 * fbm(o.x / 40, o.z / 40, 3)); return d < 0 ? Math.max(h + Math.max(0, -d - 20) * 0.25, ground(s, d) + 1.2) : mix(h, -6, sm(16, 92, d)); };
        const D = [-300, -215, -150, -105, -74, -52, -36, -25, -17, -WT, 0, WT, 17, 25, 36, 50, 70, 95], rk = (x, y, z, up) => { const n = 0.65 + 0.6 * noise(x / 3.2 + z / 4, y / 1.3), g = [0.20 * n, 0.24 * n, 0.09 * n], r = [0.66 * n, 0.47 * n, 0.36 * n]; return g.map((v, i) => mix(r[i], v, up)); };
        { const P = [], C = [], U = [], I = [], S = []; for (let s = T0; s <= T0 + 200; s += 12.5) S.push(s); S.forEach((s, i) => D.forEach((d, j) => { const o = at(s, d), y = lid(s, d); P.push(o.x, y, o.z); U.push(o.x / 7, o.z / 7); C.push(...rk(o.x, y, o.z, 0.8)); if (i && j) { const w = D.length, a = (i - 1) * w + j - 1; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } }));
            const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, mGround); scene.add(m); k.zone(0); part(m, T0, T0 + 200, 2600); }
        { const P = [], C = [], U = [], I = [], X = []; for (let d = -110; d <= 92; d += 1.7) X.push(d); for (let i = 0; i <= 20; i++) X.push(mix(-WT, WT, i / 20)); X.push(-WT - 0.01, WT + 0.01); X.sort((a, b) => a - b); const V = 14;
            X.forEach((d, i) => { const in1 = Math.abs(d) <= WT + 1e-6, o = at(T0, d), b = at(T0, 0).y, lo = in1 ? b + top(d) : Math.min(ground(T0, d), b) - 3, hi = Math.max(lid(T0, d), lo); for (let j = 0; j <= V; j++) { const y = mix(lo, hi, j / V), bu = ((noise(d / 5, y / 4) - 0.5) * 4.2 + (noise(d / 1.9, y / 1.5) - 0.5) * 1.5 - 0.8) * (in1 || Math.abs(d) < WT + 2 || j === V ? 0 : 1); const q = at(T0 + bu, d); P.push(q.x, y, q.z); U.push(d / 7, y / 7); C.push(...rk(o.x, y * 1.4, o.z, 0.12)); if (i && j) { const w = V + 1, a = (i - 1) * w + j - 1; if (X[i] - X[i - 1] > 0.005) I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } } });
            const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const q = mGround.clone(); q.side = T.DoubleSide; const m = new T.Mesh(g, q); m.receiveShadow = true; scene.add(m); part(m, T0, T0, 2600); }
        /* 입구 둘레 돌 테두리 */
        { const P = [], I = [], M = 40, ring = []; for (let i = 0; i <= 6; i++) ring.push([-WT, mix(-0.5, 4.3, i / 6), -1, 0]); for (let i = 1; i < M; i++) { const a = Math.PI * i / M; ring.push([-Math.cos(a) * WT, 4.3 + Math.sin(a) * 3.5, -Math.cos(a), Math.sin(a)]); } for (let i = 0; i <= 6; i++) ring.push([WT, mix(4.3, -0.5, i / 6), 1, 0]);
            ring.forEach((p, i) => { for (const [e, z] of [[0, 0.01], [0, -1.3], [1.05, -1.3], [1.05, 0.01]]) { const o = at(T0 + z, p[0] + p[2] * e); P.push(o.x, o.y + p[1] + p[3] * e, o.z); } if (i) for (let j = 0; j < 3; j++) { const a = (i - 1) * 4 + j; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); } });
            let g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x9a8b7c, roughness: 0.85, side: T.DoubleSide })); m.castShadow = true; scene.add(m); part(m, T0, T0, 2000); }
        /* 입구 위 덤불과 소나무 */
        { const Lb = [], Lp = []; for (let i = 0; i < 150; i++) { const d = -70 + R() * 120, s = T0 + 0.6 + Math.pow(R(), 1.6) * 50, o = at(s, d), h = R() < 0.24 && Math.abs(d) > 11 ? 0 : 1, z = h ? 0.7 + R() * 1.3 : 0.6 + R() * 0.5; if (Math.abs(d) < 6 && s < T0 + 6) continue; (h ? Lb : Lp).push(new T.Matrix4().makeRotationY(R() * 6).scale(new T.Vector3(z, z, z)).setPosition(o.x, lid(s, d) - 0.25, o.z)); } const m = new T.Mesh(bake([[k.bushGeo, Lb], [k.pineGeo, Lp]]), k.mVC); scene.add(m); k.zone(0); part(m, T0, T0 + 60, 1500); k.zone(1); }
        sign(T0 - 1.5, (c, w, h) => { c.fillStyle = "#14402c"; c.fillRect(0, 0, w, h); c.strokeStyle = "#fff"; c.lineWidth = 5; c.strokeRect(7, 7, w - 14, h - 14); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 " + say(62, 56) + "px 'Noto Sans KR', sans-serif"; c.fillText(say("노을 터널", "Sunset Tunnel"), w / 2, h / 2 + 2); }, 8, 1.6, 10.1, 0.5);
        k.zone(1);
    }

    /* ---------- 밤 도시 ---------- */
    k.zone(2);
    const P0 = T1 - 1, mVB = new T.MeshBasicMaterial({ vertexColors: true }), zero = () => [0, 0];
    cut(P0, END, 240, (a, b) => part(strip(a, b, (b - a) / 80, roadP, roadU, mCR), a, b, 1500));
    const walk = tex(canvas(1024, 768, (g, w, h) => { g.fillStyle = "#77727a"; g.fillRect(0, 0, w, h); const r = rng(8); for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { const v = 96 + r() * 40 | 0; g.fillStyle = `rgb(${v},${v - 3},${v + 6})`; g.fillRect(x + 1, y + 1, 30, 30); } }), true, true, aniso), mWalk = nightMat(walk, "city", T.DoubleSide);
    for (const e of [-1, 1]) cut(P0, END, 240, (a, b) => part(strip(a, b, even(a, b, 6), [[HALF - 0.02, 0.0], [HALF + 0.05, 0.17], [HALF + 5.4, 0.19]].map(q => [q[0] * e, q[1]]), (j, q) => [0.5 + e * [HALF, HALF + 0.05, HALF + 5.4][j] / 16.4, q / 12], mWalk), a, b, 700));
    const mFlat = new T.MeshBasicMaterial({ color: 0x0b0a12, side: T.DoubleSide }); cut(P0, END, 240, (a, b) => { for (const e of [-1, 1]) part(strip(a, b, even(a, b, 24), [[e * (HALF + 5.3), 0.1], [e * 330, -0.5]], zero, mFlat), a, b, 1500); });

    /* 창문 무늬: 한 장을 모든 건물이 자리만 바꿔 씀 (가로 8칸 = 30m, 세로 10층 = 35m) */
    const tW = tex(canvas(512, 640, (g, w, h) => {
        g.fillStyle = "#1a1926"; g.fillRect(0, 0, w, h); const r = rng(21), on = ["#ffd58a", "#ffc46a", "#ffe7bd", "#bcd8ff", "#ffb35a", "#f6e6ff"];
        for (let y = 0; y < 10; y++) { const all = r() < 0.12; for (let x = 0; x < 8; x++) { const X = x * 64 + 9, Y = y * 64 + 14, lit = all || r() < 0.44; g.fillStyle = lit ? on[Math.floor(r() * on.length)] : "#0d0f1b"; g.globalAlpha = lit ? 0.55 + r() * 0.45 : 1; g.fillRect(X, Y, 46, 36); g.globalAlpha = 1; if (lit) { g.fillStyle = "rgba(30,20,20,.35)"; if (r() > 0.5) g.fillRect(X, Y, 46, 6 + r() * 16); if (r() > 0.6) g.fillRect(X + r() * 30, Y + 14, 9, 22); } g.fillStyle = "#1a1926"; g.fillRect(X + 22, Y, 2, 36); } g.fillStyle = "#262434"; g.fillRect(0, y * 64, w, 4); }
    }), true, true, aniso), mB = new T.MeshBasicMaterial({ map: tW, vertexColors: true, side: T.DoubleSide });
    /* 가게 12곳(지어낸 이름)과 세로 간판 12개를 한 장에 */
    const NAMES = say([["별빛 카페", "#ff9f43"], ["동네 책방", "#7bd88f"], ["꽃 집", "#ff7eb6"], ["국수 한 그릇", "#ffd166"], ["아침 빵집", "#ffb86b"], ["약 국", "#4ade80"], ["편의점 24", "#5ab0ff"], ["문구점", "#c792ff"], ["레코드", "#ff5d73"], ["도시락", "#ffc857"], ["안 경", "#67e8f9"], ["자전거", "#a3e635"]],
        [["Starlight Cafe", "#ff9f43"], ["Corner Books", "#7bd88f"], ["Flowers", "#ff7eb6"], ["Noodle Bowl", "#ffd166"], ["Morning Bakery", "#ffb86b"], ["Pharmacy", "#4ade80"], ["24h Market", "#5ab0ff"], ["Stationery", "#c792ff"], ["Records", "#ff5d73"], ["Lunch Box", "#ffc857"], ["Eyewear", "#67e8f9"], ["Bicycles", "#a3e635"]]), UP = say(["카페", "책방", "꽃집", "국수", "빵집", "약국", "노래방", "영화관", "레코드", "호텔", "안경", "미용실"], ["CAFE", "BOOKS", "ROSES", "NOODLE", "BREAD", "PHARMACY", "SING", "CINEMA", "MUSIC", "HOTEL", "OPTICS", "SALON"]), FONT = "'Noto Sans KR', 'Malgun Gothic', sans-serif";
    const tS = tex(canvas(2048, 2048, g => {
        const r = rng(31); g.fillStyle = "#000"; g.fillRect(0, 0, 2048, 2048);
        NAMES.forEach((n, i) => { const x = i % 4 * 512, y = Math.floor(i / 4) * 340; g.fillStyle = "#191521"; g.fillRect(x, y, 512, 340); const q = g.createLinearGradient(0, y + 130, 0, y + 330); const ly = i % 3; q.addColorStop(0, ["#ffe2a6", "#e9f1ff", "#ffd3a0"][ly]); q.addColorStop(1, ["#b8692c", "#7f9ac0", "#a5502e"][ly]); g.fillStyle = q; g.fillRect(x + 16, y + 132, 330, 190); g.fillRect(x + 372, y + 132, 118, 200); g.fillStyle = "rgba(60,30,20,.55)"; if (ly === 0) { for (let j = 0; j < 4; j++) { const X = x + 50 + j * 82; g.beginPath(); g.arc(X, y + 226, 14, 0, 7); g.fill(); g.fillRect(X - 20, y + 240, 40, 60); g.fillRect(X - 34, y + 282, 68, 6); } for (let j = 0; j < 5; j++) { g.fillStyle = "#fffbe6"; g.beginPath(); g.arc(x + 50 + j * 65, y + 158, 9, 0, 7); g.fill(); } }
            else if (ly === 1) for (let m = 0; m < 3; m++) { g.fillStyle = "rgba(40,50,80,.5)"; g.fillRect(x + 16, y + 186 + m * 48, 330, 5); for (let j = 0; j < 20; j++) { g.fillStyle = `hsla(${r() * 360},65%,58%,.85)`; const q2 = 16 + r() * 18; g.fillRect(x + 22 + j * 16, y + 186 + m * 48 - q2, 12, q2); } }
            else { for (let j = 0; j < 3; j++) { g.fillRect(x + 36 + j * 108, y + 250, 82, 70); g.fillStyle = `hsla(${r() * 360},70%,62%,.9)`; for (let m = 0; m < 5; m++) { g.beginPath(); g.arc(x + 48 + j * 108 + m * 15, y + 240 - r() * 16, 10, 0, 7); g.fill(); } g.fillStyle = "rgba(60,30,20,.55)"; } } g.fillStyle = "#191521"; g.fillRect(x + 178, y + 130, 7, 195); g.fillRect(x + 428, y + 130, 5, 205);
            g.fillStyle = "#100d18"; g.fillRect(x + 6, y + 10, 500, 92); g.shadowColor = n[1]; g.shadowBlur = 26; g.strokeStyle = n[1]; g.lineWidth = 5; g.strokeRect(x + 14, y + 18, 484, 76); g.fillStyle = n[1]; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 " + say(54, 48) + "px " + FONT; g.fillText(n[0], x + 256, y + 58); g.shadowBlur = 8; g.fillStyle = "#fff"; g.globalAlpha = 0.72; g.fillText(n[0], x + 256, y + 58); g.globalAlpha = 1; g.shadowBlur = 0;
            for (let j = 0; j < 16; j++) { g.fillStyle = j % 2 ? n[1] : "#efe7dc"; g.globalAlpha = 0.75; g.fillRect(x + j * 32, y + 104, 32, 24); } g.globalAlpha = 1; });
        UP.forEach((n, i) => { const x = i * 170, y = 1040, c = NAMES[(i * 5 + 3) % 12][1]; g.fillStyle = "#0d0a14"; g.fillRect(x, y, 166, 620); g.shadowColor = c; g.shadowBlur = 24; g.strokeStyle = c; g.lineWidth = 7; g.strokeRect(x + 16, y + 16, 134, 588); const l = [...n], st = 560 / l.length; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 " + Math.min(118, st * 0.82) + "px " + FONT; l.forEach((q, j) => { g.fillStyle = c; g.shadowBlur = 24; g.fillText(q, x + 83, y + 30 + st * (j + 0.5)); g.shadowBlur = 0; g.globalAlpha = 0.7; g.fillStyle = "#fff"; g.fillText(q, x + 83, y + 30 + st * (j + 0.5)); g.globalAlpha = 1; }); });
        /* 옥상 큰 간판 */ [[say("노을 음악회", "Sunset Concert"), "#ff6b9d", "#3b1a4a"], [say("밤 시장", "Night Market"), "#ffd166", "#5a1f1a"], [say("별 보는 날", "Stargazing"), "#8ec5ff", "#14234f"]].forEach((b, i) => { const x = i * 682, y = 1690; const q = g.createLinearGradient(x, y, x + 660, y + 340); q.addColorStop(0, b[2]); q.addColorStop(1, b[1]); g.fillStyle = q; g.fillRect(x, y, 664, 340); for (let j = 0; j < 40; j++) { g.fillStyle = `rgba(255,255,255,${r() * 0.5})`; g.beginPath(); g.arc(x + r() * 660, y + r() * 336, 1 + r() * 4, 0, 7); g.fill(); } g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 " + say(112, 84) + "px " + FONT; g.fillText(b[0], x + 332, y + 172); });
    }), true, false, aniso), mS = new T.MeshBasicMaterial({ map: tS, side: T.DoubleSide, vertexColors: true });

    /* 상자 건물: 창문은 미터에 맞춰 반복 */
    const quad = (B, a, b, c, d, uv, col, col2) => { const n = B.p.length / 3; for (const q of [a, b, c, d]) B.p.push(...q); B.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); B.c.push(...col, ...col, ...(col2 || col), ...(col2 || col)); B.i.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const geo = B => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(B.p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(B.u, 2)); g.setAttribute("color", new T.Float32BufferAttribute(B.c, 3)); g.setIndex(B.i); g.computeBoundingSphere(); return g; }, blank = () => ({ p: [], u: [], c: [], i: [] });
    const TINT = [[1, 0.86, 0.72], [0.78, 0.88, 1.1], [1.05, 0.8, 0.95], [0.9, 0.9, 0.9], [1.1, 0.95, 0.75]], red = [], trees = [], lights = [], lampM = [], warm = [];
    cut(P0, END, 120, (S0, S1) => {
        const B = blank(), N = blank();
        const tower = (s, d, w, dp, h, shop) => {      // s 가운데, d 앞면
            const e = Math.sign(d), o = at(s, d), ca = Math.cos(o.a), sa = Math.sin(o.a), Pq = (al, out, y) => [o.x + sa * al + ca * e * out, o.y + y, o.z - ca * al + sa * e * out], t = TINT[Math.floor(R() * TINT.length)], br = 0.75 + R() * 0.45, c = t.map(v => v * br), dk = c.map(v => v * 0.62), y0 = shop ? 4.4 : -1, U0 = Math.floor(R() * 8) / 8, V0 = Math.floor(R() * 10) / 10, uw = Math.max(2, Math.round(w / 2.9)) / 8, ud = Math.max(2, Math.round(dp / 2.9)) / 8, vh = Math.max(1, Math.round((h - y0) / 3.5)) / 10, a = w / 2;
            const f = e > 0 ? [[-a, 0], [a, 0], [a, dp], [-a, dp]] : [[a, 0], [-a, 0], [-a, dp], [a, dp]];
            [[0, 1, uw, c, dk], [3, 0, ud, dk, dk], [1, 2, ud, dk, dk]].forEach(q => { const A = f[q[0]], Z = f[q[1]]; quad(B, Pq(Z[0], Z[1], y0), Pq(A[0], A[1], y0), Pq(A[0], A[1], h), Pq(Z[0], Z[1], h), [U0, V0, U0 + q[2], V0 + vh], q[3], q[4]); });
            if (h > 52 && R() < 0.5) red.push(...Pq(0, dp / 2, h + 1.2));
            if (shop) {
                const n = Math.max(1, Math.round(w / 7)), z = w / n; for (let i = 0; i < n; i++) { const q = Math.floor(R() * 12), u = q % 4 / 4, v = 1 - Math.floor(q / 4) * 340 / 2048, L = -a + i * z, x0 = e > 0 ? L + z : L, x1 = e > 0 ? L : L + z; quad(N, Pq(x1, 0.02, 0.15), Pq(x0, 0.02, 0.15), Pq(x0, 0.02, 4.5), Pq(x1, 0.02, 4.5), [u + 0.248, v - 0.165, u + 0.002, v - 0.002], [0.66 + R() * 0.4, 0.62 + R() * 0.34, 0.6 + R() * 0.3]); }
                for (const x of [-a, a]) quad(B, Pq(x, 0, 0), Pq(x, dp, 0), Pq(x, dp, 4.5), Pq(x, 0, 4.5), [0, 0, 0.01, 0.01], [0.3, 0.3, 0.35]);
                if (R() < 0.8) { const q = Math.floor(R() * 12), u = q * 170 / 2048, x = -a + 1 + R() * (w - 2), y = 5.6 + R() * 3, hh = 4.4 + R() * 1.6; const l = Pq(x, -1.75, y), r = Pq(x, -0.25, y), l2 = Pq(x, -1.75, y + hh), r2 = Pq(x, -0.25, y + hh), U = [u, 1 - 1660 / 2048, u + 166 / 2048, 1 - 1040 / 2048]; if (e > 0) quad(N, l, r, r2, l2, U, [1.35, 1.35, 1.35]); else quad(N, r, l, l2, r2, U, [1.35, 1.35, 1.35]); }
                if (h < 24 && R() < 0.4) { const q = Math.floor(R() * 3), u = q * 682 / 2048, l = Pq(-2, 1, h + 0.6), r = Pq(-2, 10, h + 0.6), l2 = Pq(-2, 1, h + 5.4), r2 = Pq(-2, 10, h + 5.4), U = [u, 1 - 2030 / 2048, u + 664 / 2048, 1 - 1690 / 2048]; if (e > 0) quad(N, l, r, r2, l2, U, [1.2, 1.2, 1.2]); else quad(N, r, l, l2, r2, U, [1.2, 1.2, 1.2]); }
            }
        };
        for (const e of [-1, 1]) {
            for (let s = Math.max(S0, T1 + 14) + 1; s < S1 - 8;) { const w = Math.min(12 + R() * 9, S1 - s); tower(s + w / 2, e * (HALF + 5.4), w - 0.8, 13, 11 + Math.pow(R(), 1.7) * 26, true); s += w; }
            for (let s = S0 + R() * 8; s < S1; s += 24 + R() * 10) tower(s, e * (HALF + 24 + R() * 8), 15 + R() * 8, 16, 26 + R() * 36);
            for (let s = S0 + R() * 14; s < S1; s += 34 + R() * 18) tower(s, e * (HALF + 62 + R() * 30), 18 + R() * 12, 20, 42 + Math.pow(R(), 1.5) * 78);
        }
        const mB1 = new T.Mesh(geo(B), mB), mN = new T.Mesh(geo(N), mS); scene.add(mB1, mN); part(mB1, S0, S1, 1500); part(mN, S0, S1, 650);
        /* 가로등·가로수 (한 덩어리) */
        const L = [], Tr = [], Q = new T.Matrix4();
        for (let s = Math.ceil((S0 + 20) / 40) * 40 - 20; s < S1; s += 40) for (const e of [-1, 1]) { /* 길 무늬의 빛 웅덩이(40m 간격)와 같은 자리 */ const q = s + 20, o = at(q, e * (HALF + 1.1)); if (q < T1 + 6) continue; L.push(new T.Matrix4().makeRotationY(-o.a + (e > 0 ? Math.PI : 0)).setPosition(o.x, o.y + 0.1, o.z)); const g = at(q, e * (HALF - 1.6)); lights.push(g.x, g.y + 7.5, g.z); }
        for (let s = S0 + 10; s < S1; s += 20) for (const e of [-1, 1]) { if (s < T1 + 16 || R() < 0.2) continue; const o = at(s, e * (HALF + 1.5)), h = 0.9 + R() * 0.25; Tr.push(Q.clone().makeScale(h, h, h).setPosition(o.x, o.y + 0.1, o.z)); for (let i = 0; i < 11; i++) { const a = R() * 6.28, y = 2.9 + R() * 2.1; warm.push(o.x + Math.cos(a) * 1.6, o.y + y, o.z + Math.sin(a) * 1.6); } }
        const g = bake([[lampGeo, L], [treeGeo, Tr]]); if (g) { const m = new T.Mesh(g, mVB); scene.add(m); part(m, S0, S1, 420); }
    });
    /* 빛 점들: 가로등, 나무 꼬마전구, 높은 건물의 빨간 등 */
    const pts = (a, c, size, op) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(a, 3)); const m = new T.Points(g, new T.PointsMaterial({ map: dot, color: c, size, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: op })); m.frustumCulled = false; scene.add(m); part(m, T1, END, 9999); return m; };
    pts(lights, 0xffdca8, 3.4, 0.95); pts(warm, 0xffc46a, 0.62, 1); const rd = pts(red, 0xff3020, 5, 0.9); W.update.push(t => { rd.material.opacity = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 2)), 2); });
    /* 도시 표지판 */
    const gantry = (s, a, b) => { const g = sign(s, (c, w, h) => { c.fillStyle = "#123f8a"; c.fillRect(0, 0, w, h); c.strokeStyle = "#fff"; c.lineWidth = 6; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 64px " + FONT; c.fillText(a, w / 2, h * 0.34); c.font = "700 46px " + FONT; c.fillText(b, w / 2, h * 0.73); }, 7.6, 3, 7.4, 0.75); g.children[0].position.x = 4.2; for (const x of [HALF + 0.6]) { const q = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 9, 8), mPole); q.position.set(x, 4.3, -0.2); g.add(q); const z = new T.Mesh(new T.BoxGeometry(9.2, 0.2, 0.2), mPole); z.position.set(4.3, 8.5, -0.15); g.add(z); } };
    gantry(T1 + 150, say("밤 도시", "Night City"), say("도착까지 ", "Finish ") + ((LEN - T1 - 150) / 1000).toFixed(1) + " km"); gantry(CE - 600, say("새벽 숲길", "Dawn Forest"), "0.6 km");
    k.zone(0);
}

/* 밤 도시 가로수(줄기 + 둥근 잎) 모양 */
let treeGeo = null;
export function setTree(g) { treeGeo = g; }
