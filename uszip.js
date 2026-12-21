/* ===== US ZIP Code lookup (영문 도구 모음 tools-en.html) — 2026-12-20 =====
   - ZIP → City: 5자리 ZIP을 넣으면 도시·주·카운티·시간대·지금 시각
   - City → ZIP: 주를 고르고 도시 이름을 넣으면 그 도시의 ZIP 목록 (누르면 그 ZIP 자세히)
   - 자료는 사이트 안 파일(uszip/…json)에서만 읽어요. 방문자가 넣은 값은 어디로도 보내지 않아요.
     uszip/idx.json  : {"902":"CA", …}  ZIP 앞 3자리 → 주
     uszip/idx.json 값이 ["DC","MD","VA"]처럼 여럿이면 차례로 찾아요
     만드는 법: GeoNames US.zip(CC BY 4.0, www.geonames.org) → build_uszip.py (시간대는 좌표로 timezonefinder). 1년에 한 번쯤 새로
     uszip/CA.json   : {"c":[도시…], "k":[카운티…], "t":[시간대…], "z":[["90210",도시번호,카운티번호,시간대번호,위도,경도], …]}
   - 마지막 검색은 이 브라우저에 기억 (usZip.v1)
   ================================================================== */
(function () {
    "use strict";
    var box = document.getElementById("uszip-widget");
    if (!box) return;

    var BASE = (window.USZIP_BASE || "uszip/");
    var KEY = "usZip.v1";
    var STATES = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],["MH","Marshall Islands"],["AA","Armed Forces Americas"],["AE","Armed Forces Europe"],["AP","Armed Forces Pacific"]];
    var SNAME = {}; STATES.forEach(function (s) { SNAME[s[0]] = s[1]; });

    /* ---------- 자료 읽기 (한 번 읽은 것은 기억) ---------- */
    var cache = {};
    function getJSON(name) {
        if (cache[name]) return cache[name];
        if (window.USZIP_DATA) {                      /* 시안·시험용: 페이지에 넣은 자료 */
            var d = window.USZIP_DATA[name];
            cache[name] = d ? Promise.resolve(d) : Promise.reject(new Error("missing"));
            return cache[name];
        }
        cache[name] = fetch(BASE + name + ".json").then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.json();
        });
        cache[name].catch(function () { delete cache[name]; });
        return cache[name];
    }
    function rec(st, data, z) {
        return { zip: z[0], city: data.c[z[1]], county: data.k[z[2]] || "", tz: data.t[z[3]] || "", lat: z[4], lon: z[5], st: st };
    }
    function findZip(zip) {
        return getJSON("idx").then(function (idx) {
            var sts = idx[zip.slice(0, 3)];
            if (!sts) return null;
            if (!Array.isArray(sts)) sts = [sts];          /* 앞 3자리가 두 주 이상에 걸친 곳(예: 205 = DC·MD·VA) */
            return Promise.all(sts.map(function (st) {
                return getJSON(st).then(function (data) {
                    for (var i = 0; i < data.z.length; i++) if (data.z[i][0] === zip) return rec(st, data, data.z[i]);
                    return null;
                });
            })).then(function (L) { return L.filter(Boolean)[0] || null; });
        });
    }

    /* ---------- 화면 ---------- */
    var css = document.createElement("style");
    /* 2026-12-21: 밝은 색 (색은 .uz 변수만 바꾸면 됨) */
    css.textContent =
        ".uz{--bg:linear-gradient(160deg,#f0fbf6 0%,#dcf4e8 100%);--bd:#b5e0cb;--fg:#17463a;--sub:#4b6d62;--acc:#1f9a6a;--accfg:#fff;--acch:#187d56;" +   /* 12-21 민트(B) */
        "--seg:#cdebdd;--segfg:#4b6d62;--on:#fff;--onfg:#17463a;--dig:#1f9a6a;--digbg:#fff;--time:#fff;--chip:#fff;--chipfg:#17463a;--chipbd:#b5e0cb;--line:#c3e6d5;--inbd:#b5e0cb}" +
        ".uz{max-width:300px;padding:12px 14px 10px;border-radius:12px;background:var(--bg);border:1px solid var(--bd);color:var(--fg);font-size:.95rem;box-sizing:border-box}" +
        ".uz *{box-sizing:border-box}" +
        ".uz-title{margin:0 0 9px;font-size:1.05rem;text-align:center;color:var(--fg)}" +
        ".uz-flag{display:inline-block;margin-left:7px;padding:2px 8px 3px;border-radius:999px;background:var(--acc);color:var(--accfg);font-size:.68rem;font-weight:800;line-height:1.3;letter-spacing:.04em;vertical-align:3px}" +
        ".uz-seg{display:flex;margin:0 0 9px;padding:3px;border-radius:10px;background:var(--seg)}" +
        ".uz-seg button{flex:1;min-height:32px;font:inherit;font-size:.85rem;font-weight:700;color:var(--segfg);background:none;border:0;border-radius:8px;cursor:pointer}" +
        ".uz-seg button.on{color:var(--onfg);background:var(--on);box-shadow:0 1px 3px rgba(0,0,0,.12)}" +
        ".uz-row{display:flex;gap:6px}" +
        ".uz-in,.uz-sel{min-width:0;height:38px;padding:0 10px;font:inherit;font-size:1rem;color:#1f2a44;background:#fff;border:1px solid var(--inbd);border-radius:8px}" +
        ".uz-in:focus,.uz-sel:focus{outline:2px solid var(--acc);outline-offset:-1px}" +
        ".uz-in{flex:1}.uz-in::placeholder{color:#8a94a6}" +
        ".uz-zipin{letter-spacing:.18em;font-variant-numeric:tabular-nums;text-align:center;font-weight:700}" +
        ".uz-sel{width:74px;padding:0 4px 0 8px;font-weight:700;cursor:pointer}" +
        ".uz-go{height:38px;padding:0 13px;font:inherit;font-size:.95rem;font-weight:700;color:var(--accfg);background:var(--acc);border:0;border-radius:8px;cursor:pointer;white-space:nowrap}" +
        ".uz-go:hover{background:var(--acch)}" +
        ".uz-res{margin-top:10px;padding-top:9px;border-top:1px solid var(--line);text-align:center}" +
        ".uz-res:empty{display:none}" +
        ".uz-zip{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;max-width:200px;margin:0 auto;cursor:pointer}" +
        ".uz-d{display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;border:1.5px solid var(--dig);border-radius:5px;background:var(--digbg);font-size:1.35rem;font-weight:800;font-variant-numeric:tabular-nums;color:var(--dig)}" +
        ".uz-city{margin-top:7px;font-size:1.12rem;font-weight:800;line-height:1.25;color:var(--fg)}" +
        ".uz-sub{margin-top:2px;font-size:.82rem;color:var(--sub)}" +
        ".uz-time{display:flex;align-items:center;justify-content:center;gap:7px;margin:8px auto 0;padding:6px 10px;max-width:240px;border-radius:9px;background:var(--time);border:1px solid var(--line)}" +
        ".uz-clock{white-space:nowrap;font-size:1.25rem;font-weight:800;font-variant-numeric:tabular-nums;color:var(--fg)}" +
        ".uz-tz{font-size:.78rem;line-height:1.2;text-align:left;color:var(--sub)}" +
        ".uz-acts{display:flex;justify-content:center;gap:8px;margin-top:9px}" +
        ".uz-btn{font:inherit;padding:5px 13px;font-size:.82rem;color:var(--fg);background:#fff;border:1px solid var(--chipbd);border-radius:14px;cursor:pointer;text-decoration:none;white-space:nowrap}" +
        ".uz-btn:hover{border-color:var(--acc);color:var(--acc)}" +
        ".uz-list-h{font-size:.85rem;color:var(--sub);margin-bottom:7px}" +
        ".uz-list-h b{color:var(--fg)}" +
        ".uz-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;max-height:132px;overflow:auto;padding:1px}" +
        ".uz-chip{font:inherit;padding:4px 9px;font-size:.9rem;font-weight:700;font-variant-numeric:tabular-nums;color:var(--chipfg);background:var(--chip);border:1px solid var(--chipbd);border-radius:7px;cursor:pointer}" +
        ".uz-chip:hover{background:var(--acc);border-color:var(--acc);color:var(--accfg)}" +
        ".uz-map{margin-top:9px}.uz-mapc{position:relative;height:200px;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#eef3ee}" +
        ".uz-mapw{display:flex;align-items:center;justify-content:center;height:100%;font-size:.8rem;color:var(--sub)}" +
        ".uz-mapf{margin-top:3px;font-size:.62rem;color:var(--sub);opacity:.85}" +
        ".uz-msg{min-height:1.2em;padding-top:6px;font-size:.78rem;text-align:center;color:var(--sub)}" +
        ".uz-src{margin-top:2px;font-size:.66rem;text-align:center;color:var(--sub);opacity:.8}.uz-src a{color:inherit}" +
        "@media (max-width:600px){.uz{max-width:none;font-size:1rem}.uz-in,.uz-sel,.uz-go{height:44px}.uz-seg button{min-height:38px}}";
    document.head.appendChild(css);

    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

    box.classList.add("uz");
    var title = el("h3", "uz-title", "US ZIP Code");
    title.appendChild(el("span", "uz-flag", "USA"));
    box.appendChild(title);

    var seg = el("div", "uz-seg"); seg.setAttribute("role", "tablist");
    var bZip = el("button", "on", "ZIP → City"), bCity = el("button", "", "City → ZIP");
    bZip.type = bCity.type = "button";
    seg.appendChild(bZip); seg.appendChild(bCity); box.appendChild(seg);

    /* ZIP → City 줄 */
    var rowZip = el("form", "uz-row");
    var inZip = el("input", "uz-in uz-zipin");
    inZip.type = "text"; inZip.inputMode = "numeric"; inZip.maxLength = 5; inZip.placeholder = "e.g. 90210"; inZip.autocomplete = "off";
    inZip.setAttribute("aria-label", "5-digit ZIP code");
    var goZip = el("button", "uz-go", "Look up"); goZip.type = "submit";
    rowZip.appendChild(inZip); rowZip.appendChild(goZip); box.appendChild(rowZip);

    /* City → ZIP 줄 */
    var rowCity = el("form", "uz-row"); rowCity.hidden = true;
    var sel = el("select", "uz-sel"); sel.setAttribute("aria-label", "State");
    STATES.forEach(function (s) { var o = el("option", "", s[0]); o.value = s[0]; o.title = s[1]; sel.appendChild(o); });
    var inCity = el("input", "uz-in"); inCity.type = "text"; inCity.placeholder = "City"; inCity.autocomplete = "off";
    inCity.setAttribute("aria-label", "City name");
    var dl = el("datalist"); dl.id = "uz-cities-" + Math.random().toString(36).slice(2, 7); inCity.setAttribute("list", dl.id);
    var goCity = el("button", "uz-go", "Find"); goCity.type = "submit";
    rowCity.appendChild(sel); rowCity.appendChild(inCity); rowCity.appendChild(goCity); rowCity.appendChild(dl); box.appendChild(rowCity);

    var res = el("div", "uz-res");
    var msg = el("div", "uz-msg");
    box.appendChild(res); box.appendChild(msg);
    /* 출처: GeoNames 우편번호 자료 (CC BY 4.0 — geonames.org 링크로 출처 표시) */
    var src = el("div", "uz-src", "Data: ");
    var gl = el("a", "", "GeoNames"); gl.href = "https://www.geonames.org/"; gl.target = "_blank"; gl.rel = "noopener";
    src.appendChild(gl); src.appendChild(document.createTextNode(" (CC BY 4.0)"));
    box.appendChild(src);

    /* ---------- 기억 ---------- */
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    function save() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} }

    /* ---------- 지금 시각 ---------- */
    var clockTimer = null;
    function tzLabel(tz) {
        try {
            var parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "long" }).formatToParts(new Date());
            for (var i = 0; i < parts.length; i++) if (parts[i].type === "timeZoneName") return parts[i].value;
        } catch (e) {}
        return tz;
    }
    function tick(clk, tzEl, tz) {
        try {
            clk.textContent = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date());
            var day = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(new Date());
            tzEl.innerHTML = "";
            tzEl.appendChild(document.createTextNode(tzLabel(tz)));
            tzEl.appendChild(el("br"));
            tzEl.appendChild(document.createTextNode(day + " · local time"));
        } catch (e) { clk.textContent = ""; }
    }

    function copy(text) {
        var done = function () { msg.textContent = "Copied: " + text; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { msg.textContent = text; });
        else msg.textContent = text;
    }

    /* ---------- 작은 지도 (MapLibre + OpenFreeMap, 누를 때만 불러옴) ---------- */
    var ML_VER = "5.24.1", mlP = null;
    function loadML() {
        if (window.maplibregl) return Promise.resolve();
        if (mlP) return mlP;
        mlP = new Promise(function (ok, no) {
            var l = document.createElement("link"); l.rel = "stylesheet";
            l.href = "https://cdn.jsdelivr.net/npm/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.css";
            document.head.appendChild(l);
            var sc = document.createElement("script");
            sc.src = "https://cdn.jsdelivr.net/npm/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.js";
            sc.onload = function () { ok(); }; sc.onerror = function () { mlP = null; no(new Error("maplibre")); };
            document.head.appendChild(sc);
        });
        return mlP;
    }
    function drawMap(boxEl, lat, lon) {
        var cv = el("div", "uz-mapc"), cr = el("div", "uz-mapf", "© OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors");
        boxEl.appendChild(cv); boxEl.appendChild(cr);
        cv.appendChild(el("div", "uz-mapw", "Loading map…"));
        loadML().then(function () {
            cv.innerHTML = "";
            var m = new maplibregl.Map({ container: cv, style: window.USZIP_MAP_STYLE || "https://tiles.openfreemap.org/styles/liberty",
                center: [lon, lat], zoom: 11.5, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: false });
            m.touchZoomRotate.disableRotation();
            m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
            new maplibregl.Marker({ color: "#1f9a6a" }).setLngLat([lon, lat]).addTo(m);
            boxEl.__map = m;
        }, function () { cv.innerHTML = ""; cv.appendChild(el("div", "uz-mapw", "Couldn't load the map.")); });
    }
    /* GeoNames 카운티 이름에는 "County"가 없어서 붙여 줌 (LA는 Parish, AK·"(city)"·이미 붙은 것은 그대로) */
    function countyLabel(c, st) {
        c = String(c || "").trim();
        if (!c || st === "DC" || c === SNAME[st]) return "";
        if (/\(CA\)$/.test(c)) return c.replace(/\s*\(CA\)$/, " Census Area");
        if (/\(city\)?$/i.test(c)) return c.replace(/\s*\(city\)?$/i, " (city)");
        if (st === "VA" && /^(Charles|James) City$/.test(c)) return c + " County";
        if (/County|Parish|Borough|Census Area|Municipality|City|city/.test(c) || st === "AK") return c;
        return c + (st === "LA" ? " Parish" : " County");
    }
    function showRecord(r) {
        clearInterval(clockTimer);
        res.innerHTML = "";
        var zip = el("div", "uz-zip"); zip.title = "Click to copy the ZIP code";
        for (var i = 0; i < 5; i++) zip.appendChild(el("span", "uz-d", r.zip.charAt(i)));
        zip.addEventListener("click", function () { copy(r.zip); });
        res.appendChild(zip);
        var mil = /^(AA|AE|AP)$/.test(r.st);   /* 군 우편(APO/FPO): "APO AP"처럼 이미 주 글자가 들어 있음 */
        res.appendChild(el("div", "uz-city", mil ? r.city : r.city + ", " + r.st));
        var cl = countyLabel(r.county, r.st);
        res.appendChild(el("div", "uz-sub", (cl ? cl + " · " : "") + (SNAME[r.st] || r.st)));
        if (r.tz) {
            var t = el("div", "uz-time"), clk = el("span", "uz-clock"), tzEl = el("span", "uz-tz");
            t.appendChild(clk); t.appendChild(tzEl); res.appendChild(t);
            tick(clk, tzEl, r.tz);
            clockTimer = setInterval(function () { tick(clk, tzEl, r.tz); }, 15000);
        }
        var acts = el("div", "uz-acts");
        var cp = el("button", "uz-btn", "Copy"); cp.type = "button";
        cp.addEventListener("click", function () { copy((mil ? r.city : r.city + ", " + r.st) + " " + r.zip); });
        /* 2026-12-21: 지도는 칸 안에서만 (새 창·새 탭을 열지 않음).
           홈이 연 도구 창(toolsWin)에서 새 탭이 열리면 홈 창이 앞으로 와서 도구 창이 닫힌 것처럼 보였음 →
           OpenStreetMap 끼워 넣기(링크가 새 탭으로 열림) 대신 MapLibre + OpenFreeMap 지도(교통 지도와 같은 것), 출처는 글자로만 */
        var map = el("button", "uz-btn", "📍 Map"); map.type = "button";
        map.setAttribute("aria-expanded", "false");
        acts.appendChild(cp); acts.appendChild(map); res.appendChild(acts);
        var mbox = el("div", "uz-map"); mbox.hidden = true; res.appendChild(mbox);
        map.addEventListener("click", function () {
            var open = mbox.hidden;
            mbox.hidden = !open;
            map.setAttribute("aria-expanded", String(open));
            map.textContent = open ? "📍 Hide map" : "📍 Map";
            if (open && !mbox.firstChild) drawMap(mbox, +r.lat, +r.lon);
            else if (open && mbox.__map) mbox.__map.resize();
        });
        msg.textContent = "";
    }

    function lookupZip(zip, quiet) {
        zip = String(zip || "").replace(/\D/g, "").slice(0, 5);
        inZip.value = zip;
        if (zip.length !== 5) { if (!quiet) msg.textContent = "Enter a 5-digit ZIP code."; return; }
        msg.textContent = "Looking up…";
        findZip(zip).then(function (r) {
            if (!r) { clearInterval(clockTimer); res.innerHTML = ""; msg.textContent = "No place found for ZIP " + zip + "."; return; }
            showRecord(r);
            saved.mode = "zip"; saved.zip = zip; save();
        }, function () { msg.textContent = "Couldn't load the ZIP data. Try again soon."; });
    }

    /* "St. Louis" = "Saint Louis", "Ft Myers" = "Fort Myers", "Mt Vernon" = "Mount Vernon", 대소문자·점·여러 칸 무시 */
    function norm(t) {
        return String(t).toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim()
            .replace(/^st /, "saint ").replace(/ st /g, " saint ").replace(/^ft /, "fort ").replace(/^mt /, "mount ");
    }
    var stData = null;
    function loadState(st) {
        return getJSON(st).then(function (d) {
            stData = { st: st, d: d };
            dl.innerHTML = "";
            d.c.forEach(function (c) { var o = el("option"); o.value = c; dl.appendChild(o); });
            return stData;
        });
    }
    function lookupCity(st, city, quiet) {
        city = String(city || "").trim();
        if (!city) { if (!quiet) msg.textContent = "Type a city name."; return; }
        msg.textContent = "Looking up…";
        loadState(st).then(function (s) {
            var key = norm(city), ci = -1;
            for (var i = 0; i < s.d.c.length; i++) if (norm(s.d.c[i]) === key) { ci = i; break; }
            clearInterval(clockTimer); res.innerHTML = "";
            if (ci < 0) { msg.textContent = "No city named \"" + city + "\" in " + (SNAME[st] || st) + "."; return; }
            var zips = s.d.z.filter(function (z) { return z[1] === ci; });
            var h = el("div", "uz-list-h");
            h.appendChild(el("b", "", s.d.c[ci] + ", " + st));
            h.appendChild(document.createTextNode(" · " + zips.length + " ZIP code" + (zips.length === 1 ? "" : "s")));
            res.appendChild(h);
            var chips = el("div", "uz-chips");
            zips.forEach(function (z) {
                var b = el("button", "uz-chip", z[0]); b.type = "button";
                b.title = "Show details for " + z[0];
                b.addEventListener("click", function () { setMode("zip"); lookupZip(z[0]); });
                chips.appendChild(b);
            });
            res.appendChild(chips);
            msg.textContent = zips.length > 1 ? "Tap a ZIP for details." : "";
            inCity.value = s.d.c[ci];
            saved.mode = "city"; saved.st = st; saved.city = s.d.c[ci]; save();
        }, function () { msg.textContent = "Couldn't load the ZIP data. Try again soon."; });
    }

    function setMode(m) {
        var z = m === "zip";
        bZip.classList.toggle("on", z); bCity.classList.toggle("on", !z);
        bZip.setAttribute("aria-selected", z); bCity.setAttribute("aria-selected", !z);
        rowZip.hidden = !z; rowCity.hidden = z;
        if (!z && (!stData || stData.st !== sel.value)) loadState(sel.value).catch(function () {});
    }
    bZip.addEventListener("click", function () { setMode("zip"); inZip.focus(); });
    bCity.addEventListener("click", function () { setMode("city"); inCity.focus(); });
    inZip.addEventListener("input", function () {
        var v = inZip.value.replace(/\D/g, "").slice(0, 5);
        if (v !== inZip.value) inZip.value = v;
        if (v.length === 5) lookupZip(v, true);
    });
    rowZip.addEventListener("submit", function (e) { e.preventDefault(); lookupZip(inZip.value); });
    rowCity.addEventListener("submit", function (e) { e.preventDefault(); lookupCity(sel.value, inCity.value); });
    sel.addEventListener("change", function () { inCity.value = ""; saved.st = sel.value; save(); loadState(sel.value).catch(function () {}); });

    /* 처음: 기억한 것 다시 보여 주기 */
    if (saved.st && SNAME[saved.st]) sel.value = saved.st; else sel.value = "CA";
    sel.title = SNAME[sel.value];
    sel.addEventListener("change", function () { sel.title = SNAME[sel.value]; });
    if (saved.mode === "city" && saved.city) { setMode("city"); inCity.value = saved.city; lookupCity(sel.value, saved.city, true); }
    else if (saved.zip) lookupZip(saved.zip, true);
})();
