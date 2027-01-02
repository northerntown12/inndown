/* ===== 오늘의 유튜브 (youtube.html) — 2026-12-21 =====
   - 탭: 인기 · 예능 · 여행 · 차박 · 게임 · 스포츠 · 뉴스 · 요리·맛집 · 반려동물 · 과학·기술 · 지식·교양 · 자동차 · 운동·건강 · 일상 브이로그 · 영화·드라마 · 운영자 Picks(늘 맨 끝) (한국)
   - 목록은 Worker(square-hill-7399) /youtube?cat=… 에서 받아요. AI로 만든 영상은 서버에서 뺍니다
     (유튜브의 "변경되거나 합성된 콘텐츠" 표시 + 제목·설명·태그 낱말)
   - 누르면 이 창 위쪽에서 공식 유튜브 플레이어로 재생 (새 창·새 탭을 열지 않음)
   - 마지막으로 본 탭은 이 브라우저에 기억 (ytTab.v1)
   - 2026-12-27: 그림 자리 미리보기 (아래 "그림 자리 미리보기")
   ================================================================== */
(function () {
    "use strict";
    var API = window.YT_API || "https://square-hill-7399.sumerboy.workers.dev/youtube";
    var EN = document.documentElement.lang === "en";
    var TABS = [
        ["pop", "🔥", "인기", "Trending"],          /* 12-21 17:29 순서: 인기 예능 여행 차박 게임 스포츠 뉴스 */
        ["ent", "😂", "예능", "Entertainment"],
        ["travel", "✈️", "여행", "Travel"],
        ["camp", "🚐", "차박", "Car camping"],
        ["game", "🎮", "게임", "Gaming"],
        ["sports", "⚽", "스포츠", "Sports"],
        ["news", "📰", "뉴스", "News"],
        ["food", "🍳", "요리·맛집", "Food"],            /* 12-21 17:36 추가, 12-31 "요리·먹방" → "요리·맛집" */
        ["pets", "🐶", "반려동물", "Pets"],
        ["tech", "🔬", "과학·기술", "Sci & Tech"],  /* AI를 다룬 영상은 됨, AI로 만든 영상만 뺌 */
        ["learn", "📚", "지식·교양", "Learn"],           /* 12-22 추가: 정치 이야기는 뺌 */
        ["autos", "🚗", "자동차", "Cars"],
        ["fit", "💪", "운동·건강", "Fitness"],
        ["daily", "🏡", "일상 브이로그", "Daily vlogs"],   /* 12-23 추가 (17:10부터 영어도) */
        ["movie", "🎬", "영화·드라마", "Movies & TV"],   /* 12-23 추가 (12-24부터 영어도): 공식·리뷰 채널 */
        ["comedy", "🎭", "코미디", "Comedy"],          /* 12-26 추가 (03:16부터 한국어도) */
        ["diy", EN ? "🔨" : "🏠", "집·살림", "DIY & Home"],   /* 12-26 추가 (03:16부터 한국어도): 한국은 집 꾸미기 + 정리·살림 */
        ["docu", "🎞️", "다큐", "Documentary"],          /* 12-26 03:16 추가: 한국어 사이트만 */
        ["style", "💄", "패션·뷰티", "Style & Beauty"],   /* 12-31 18:31 추가 (18:41부터 영어도), 인증 채널만 */
        ["fish", "⛰️", "등산·낚시", "Hiking & Fishing"],   /* 12-31 18:31 추가 (19:08 낚시 → 등산·낚시): 한국어 사이트만, 인증 채널만 */
        ["canada", "CA", "캐나다", "Canada"],         /* 12-26 19:29 추가: 영어 사이트만. 캐나다 유튜브 인기 목록 50위, 영국 탭 바로 왼쪽. "CA" = 캐나다 국기 그림 */
        ["brit1", "UK", "영국 1", "British 1"],         /* 12-26 추가: 영어 사이트만. TV·방송. "UK" = 영국 국기 그림 */
        ["brit2", "UK", "영국 2", "British 2"],         /* 자동차·요리·역사·유튜버 */
        ["picks", "✨", "운영자 Picks", "More Picks"]   /* 12-22 17:30: 운영자가 직접 넣는 영상 — Cloudflare KV trends-store 의 yt-picks */
    ];
    if (EN) TABS = TABS.filter(function (t) { return ["picks", "docu", "fish"].indexOf(t[0]) < 0; });   /* 운영자 Picks·다큐·낚시는 한국어 사이트만 (영화·드라마는 12-24부터 영어도) */
    else TABS = TABS.filter(function (t) { return ["brit1", "brit2", "canada"].indexOf(t[0]) < 0; });   /* 영국·캐나다 탭은 영어 사이트만 */
    /* 12-23 사용자 규칙: 운영자 Picks는 항상 맨 끝 — 위 목록 어디에 새 분야를 더해도 */
    TABS = TABS.filter(function (t) { return t[0] !== "picks"; }).concat(TABS.filter(function (t) { return t[0] === "picks"; }));
    var KEY = "ytTab.v1";
    var SHOW = 30;   /* 몇 위까지 보여 줄지 (12-22: 12 → 30, PC 3칸 × 10줄) */
    /* 12-23: 50위까지 보여 주는 탭 (worker-trends.js 의 show 와 같이) */
    var SHOW50 = EN ? ["pop", "ent", "travel", "camp", "food", "pets", "autos", "game", "sports", "tech", "learn", "daily", "movie", "comedy", "diy", "style", "fit", "brit1", "brit2", "canada"] : ["pop", "ent", "game", "travel", "food", "daily", "movie", "comedy", "diy", "docu", "style", "fish", "camp", "sports", "pets", "tech", "learn", "autos", "fit"];
    /* 12-31: 새 영상(3일 안)을 먼저 보여 주는 탭 (worker-trends.js 의 tier 와 같이, 12-31 17:11부터 영어도) */
    var NEW_FIRST = EN ? ["ent", "travel", "camp", "sports", "food", "pets", "tech", "learn", "autos", "fit", "daily", "movie", "comedy", "diy", "style", "canada", "brit1", "brit2"] : ["ent", "travel", "camp", "sports", "food", "pets", "tech", "learn", "autos", "fit", "daily", "movie", "comedy", "diy", "docu", "style", "fish"];
    var $ = function (id) { return document.getElementById(id); };
    var tabsEl = $("ytTabs"), listEl = $("ytList"), headEl = $("ytHead"), stage = $("ytStage");
    var cache = {}, cur = null, playing = null;

    function T(ko, en) { return EN ? en : ko; }
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

    /* 조회수: 12,345 → 1.2만회 / 3,400,000 → 340만회 (영문 1.2K views) */
    function views(n) {
        n = +n || 0;
        if (EN) return (n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + "M" : n >= 1e3 ? (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + "K" : n) + " views";
        if (n >= 1e8) return (n / 1e8).toFixed(n < 1e9 ? 1 : 0).replace(/\.0$/, "") + "억회";
        if (n >= 1e4) return (n / 1e4).toFixed(n < 1e5 ? 1 : 0).replace(/\.0$/, "") + "만회";
        if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "천회";
        return n + "회";
    }
    function ago(iso) {
        var s = (Date.now() - Date.parse(iso)) / 1000;
        if (!(s >= 0)) return "";
        var m = s / 60, h = m / 60, d = h / 24;
        if (EN) return m < 60 ? Math.max(1, Math.floor(m)) + " min ago" : h < 24 ? Math.floor(h) + " hr ago" : d < 30 ? Math.floor(d) + " days ago" : Math.floor(d / 30) + " mo ago";
        return m < 60 ? Math.max(1, Math.floor(m)) + "분 전" : h < 24 ? Math.floor(h) + "시간 전" : d < 30 ? Math.floor(d) + "일 전" : Math.floor(d / 30) + "개월 전";
    }
    function dur(iso) {   /* PT1H2M3S → 1:02:03 */
        var m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || "");
        if (!m) return "";
        var h = +m[1] || 0, mi = +m[2] || 0, s = +m[3] || 0;
        var p = function (x) { return (x < 10 ? "0" : "") + x; };
        return h ? h + ":" + p(mi) + ":" + p(s) : mi + ":" + p(s);
    }
    function updatedText(iso) {
        try {
            var d = new Date(iso);
            var t = new Intl.DateTimeFormat(EN ? "en-US" : "ko-KR", { timeZone: EN ? "America/New_York" : "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
            return T(t + " 기준", "as of " + t + " ET");
        } catch (e) { return ""; }
    }

    /* 글 속 "Picks"만 발랄한 글씨(Chewy)로, 글자마다 살짝 통통 */
    function fun(node, text) {
        var i = text.indexOf("Picks");
        if (i < 0) { node.textContent = text; return node; }
        node.appendChild(document.createTextNode(text.slice(0, i)));
        var w = el("span", "yt-fun"); w.setAttribute("aria-label", "Picks"); w.setAttribute("role", "text");
        "Picks".split("").forEach(function (c) { var s = el("i", "", c); s.setAttribute("aria-hidden", "true"); w.appendChild(s); });
        node.appendChild(w);
        return node;
    }

    /* 영국 국기: 윈도우에서는 국기 이모지가 "GB" 글자로 보여서 그림으로 (lang.js 국기와 같은 모양) */
    var UK_FLAG = '<svg class="yt-flag" viewBox="0 0 60 40" aria-hidden="true"><clipPath id="ytUkT"><path d="M30 20h30v20zv20H0zH0V0zV0h30z"/></clipPath><rect width="60" height="40" fill="#012169"/>' +
        '<path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" stroke-width="4" clip-path="url(#ytUkT)"/>' +
        '<path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="12"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/></svg>';
    /* 캐나다 국기 (단풍잎은 직접 그림) */
    var CA_FLAG = '<svg class="yt-flag" viewBox="0 0 60 40" aria-hidden="true"><path d="M0 0h60v40H0z" fill="#fff"/><path d="M0 0h15v40H0zM45 0h15v40H45z" fill="#d52b1e"/>' +
        '<path d="M30 6l-2.6 4.8-2.6-1.3 1.4 7-3.2-3.4-.7 1.9-3.8-.8 1.3 3.8-1.5.8 6 4.9-.8 2.3 5.7-.9-.3 7.9h2.2l-.3-7.9 5.7.9-.8-2.3 6-4.9-1.5-.8 1.3-3.8-3.8.8-.7-1.9-3.2 3.4 1.4-7-2.6 1.3z" fill="#d52b1e"/></svg>';
    function label(node, icon, text) {
        if (icon !== "UK" && icon !== "CA") return fun(node, icon + " " + text);
        node.innerHTML = icon === "CA" ? CA_FLAG : UK_FLAG;
        node.appendChild(document.createTextNode(" " + text));
        return node;
    }

    /* 탭 그리기 */
    TABS.forEach(function (t) {
        var b = el("button", "yt-tab"); b.type = "button"; b.setAttribute("role", "tab"); b.dataset.cat = t[0];
        label(b, t[1], EN ? t[3] : t[2]);
        b.addEventListener("click", function () { show(t[0]); });
        tabsEl.appendChild(b);
    });

    function load(cat) {
        if (window.YT_DEMO) return Promise.resolve(window.YT_DEMO[cat] || { items: [] });
        if (cache[cat] && Date.now() - cache[cat].at < 10 * 60 * 1000) return Promise.resolve(cache[cat].d);
        return fetch(API + "?cat=" + cat + (EN ? "&geo=US" : "")).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (d) { cache[cat] = { at: Date.now(), d: d }; return d; });
    }

    /* ===== 내 보관함 (2026-12-31 사용자) — 이 브라우저에만 저장 (ytSave.v1), 서버로 보내지 않음 ===== */
    var SKEY = "ytSave.v1", SMAX = 100, BOX = "box", before = "pop";
    var ICON_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.8h11a1 1 0 0 1 1 1v15.4L12 15.8l-6.5 4.4V4.8a1 1 0 0 1 1-1z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
    /* 저장 모양: { id, at: 저장한 때, title·channel·views·published·duration, f: 그 정보를 받은 때, c: 마지막으로 확인한 때, g: 볼 수 없는 나라(KR·US) }
       유튜브 규칙(III.E.4): 받은 정보는 30일 안에 새로 받거나 지움 → 보관함을 열 때 하루 지난 것은 새로 받고, 못 받은 채 30일이 지나면 번호만 남기고 지움 */
    var DAY = 864e5, GEO = EN ? "US" : "KR", INFO = ["title", "channel", "views", "published", "duration", "ext", "f"];
    function saved() { try { var a = JSON.parse(localStorage.getItem(SKEY)); return Array.isArray(a) ? a.filter(function (x) { return x && /^[\w-]{11}$/.test(x.id); }) : []; } catch (e) { return []; } }
    function store(a) { try { localStorage.setItem(SKEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
    function strip(x) { INFO.forEach(function (k) { delete x[k]; }); return x; }
    (function () { var a = saved(), n = 0; a.forEach(function (x) { if (x.f && !(Date.now() - x.f < 30 * DAY)) { strip(x); n++; } }); if (n) store(a); })();
    var asking = false;
    function refreshBox() {   /* 보관함을 열 때: 오래된 것만 50개씩 새로 받음 */
        var need = saved().filter(function (x) { var age = Date.now() - (x.c || 0); return !(age >= 0 && age < (x.title || x.g ? DAY : 6e4)) || (x.g && x.g !== GEO && !x.title); }).map(function (x) { return x.id; });
        if (!need.length || asking || window.YT_DEMO) return;
        asking = true;
        var jobs = []; for (var i = 0; i < need.length; i += 50) jobs.push(need.slice(i, i + 50));
        Promise.all(jobs.map(function (ids) {
            return fetch(API + "?ids=" + ids.join(",") + (EN ? "&geo=US" : "")).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
                if (d.kind !== "youtube-ids") return;   /* 서버가 아직 예전 판이면 그대로 둠 */
                var by = {}, gone = d.gone || [], now = Date.now(); (d.items || []).forEach(function (v) { by[v.id] = v; });
                store(saved().map(function (x) {
                    var v = by[x.id];
                    if (v) { INFO.forEach(function (k) { if (k !== "f") x[k] = v[k]; }); x.f = x.c = now; delete x.g; }
                    else if (gone.indexOf(x.id) >= 0) { x.g = GEO; x.c = now; }
                    return x;
                }));
            });
        }).map(function (p) { return p.catch(function () {}); })).then(function () { asking = false; if (cur === BOX) drawBox(); });
    }
    function isSaved(id) { return saved().some(function (x) { return x.id === id; }); }
    function toggleSave(v) {
        var a = saved(), n = a.length; a = a.filter(function (x) { return x.id !== v.id; });
        if (a.length === n) {
            if (n >= SMAX) { toast(T("보관함이 가득 찼어요 (" + SMAX + "개). 본 영상을 먼저 빼 주세요.", "Your list is full (" + SMAX + "). Remove a few first.")); return; }
            a.unshift({ id: v.id, title: v.title, channel: v.channel, views: v.views, published: v.published, duration: v.duration, ext: v.ext, at: Date.now(), f: Date.now(), c: Date.now() });
        }
        if (!store(a)) { toast(T("이 브라우저에서는 저장할 수 없어요.", "This browser can't save videos.")); return; }
        toast(a.length > n ? T("🔖 보관함에 넣었어요", "🔖 Saved") : T("보관함에서 뺐어요", "Removed"));
        paintSaves();
    }
    function saveBtn(v) {
        var b = el("button", "yt-save"); b.type = "button"; b._v = v;
        b.addEventListener("click", function (e) { e.stopPropagation(); toggleSave(v); if (cur === BOX) drawBox(); });
        paintSave(b); return b;
    }
    function paintSave(b) {
        var on = isSaved(b._v.id);
        b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
        b.innerHTML = ICON_MARK + "<span>" + (!on ? T("저장", "Save") : cur === BOX ? T("빼기", "Remove") : T("저장됨", "Saved")) + "</span>";
    }
    function paintSaves() { [].forEach.call(document.querySelectorAll(".yt-save"), paintSave); [].forEach.call(document.querySelectorAll(".yt-box-n"), function (x) { x.textContent = saved().length; }); }
    function boxBtn() {
        var b = el("button", "yt-box" + (cur === BOX ? " on" : "")); b.type = "button";
        b.innerHTML = cur === BOX ? T("← 목록으로", "← Back") : ICON_MARK + T("내 보관함", "My list") + ' <i class="yt-box-n">' + saved().length + "</i>";
        b.addEventListener("click", function () { if (cur === BOX) show(before); else { before = cur; showBox(); } });
        return b;
    }
    var toastT = null;
    function toast(t) { var x = $("ytToast") || document.body.appendChild(el("div", "yt-toast")); x.id = "ytToast"; x.setAttribute("role", "status"); x.textContent = t; x.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(function () { x.classList.remove("on"); }, 1800); }
    /* 2026-12-31 18:45 사용자: 영상을 보다가 탭(내 보관함도 같음)을 누르면 위쪽 재생을 끄고 새 목록의 맨 위로 (예전: 위에서 계속 재생) */
    function leave() { if (!stage.hidden) { stop(); window.scrollTo(0, 0); } }
    function showBox() {
        leave();
        cur = BOX; endPreview(); clearTimeout(firstT);
        drawBox(); refreshBox(); paintSaves();
    }
    function drawBox() {
        [].forEach.call(tabsEl.children, function (b) { b.classList.remove("on"); b.setAttribute("aria-selected", false); });
        var a = saved();
        headEl.innerHTML = ""; headEl.appendChild(el("b", "", T("🔖 내 보관함", "🔖 My list"))); headEl.appendChild(el("span", "", T(a.length + "개 · 이 기기에만 저장돼요", a.length + " saved · on this device only"))); headEl.appendChild(boxBtn());
        listEl.className = "yt-list picks box"; listEl.innerHTML = "";
        if (!a.length) { listEl.appendChild(el("li", "yt-msg", T("아직 저장한 영상이 없어요. 영상 아래 “저장”을 누르면 여기에 모여요.", "Nothing saved yet. Tap “Save” under a video to keep it here."))); return; }
        a.forEach(function (v, i) {
            if (v.g === GEO) { v = { id: v.id, gone: true }; v.title = T("볼 수 없게 된 영상이에요", "This video is no longer available"); }
            else if (!v.title) v = { id: v.id, title: T("영상 정보를 불러오지 못했어요 (누르면 재생돼요)", "Couldn't load the details (tap to play)") };
            listEl.appendChild(row(v, i + 1));
        });
    }

    function show(cat) {
        leave();
        cur = cat; listEl.classList.remove("box");
        endPreview();
        try { localStorage.setItem(KEY, cat); } catch (e) {}
        [].forEach.call(tabsEl.children, function (b) { var on = b.dataset.cat === cat; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
        var tab = TABS.filter(function (t) { return t[0] === cat; })[0];
        headEl.innerHTML = "";
        headEl.appendChild(cat === "pop" ? fun(el("b", ""), T("🔥 지금 인기 영상 순위", "🔥 Top trending videos")) : cat === "picks" ? fun(el("b", ""), T("✨ 운영자 Picks", "✨ More Picks")) : label(el("b", ""), tab[1], (EN ? tab[3] : tab[2]) + (NEW_FIRST.indexOf(cat) >= 0 ? T(" 새 인기 영상", " — new & popular") : T(" 인기 영상 순위", " — top videos now"))));
        headEl.appendChild(boxBtn());
        paintSaves();
        listEl.classList.toggle("picks", cat === "picks");   /* 운영자 Picks는 순위가 아니라 번호 숨김 */
        listEl.innerHTML = "";
        listEl.appendChild(el("li", "yt-msg", T("불러오는 중…", "Loading…")));
        load(cat).then(function (d) {
            if (cur !== cat) return;
            listEl.innerHTML = "";
            if (d.updated) headEl.insertBefore(el("span", "", updatedText(d.updated)), headEl.querySelector(".yt-box"));
            var items = (d.items || []).slice(0, cat === "picks" || SHOW50.indexOf(cat) >= 0 ? 50 : SHOW);
            if (!items.length) { listEl.appendChild(el("li", "yt-msg", cat === "picks" ? T("영상을 고르고 있어요. 곧 채워질 거예요!", "Our picks are on the way — check back soon!") : T("지금은 보여 드릴 영상이 없어요.", "Nothing to show right now."))); return; }
            var lead = 0; while (lead < items.length - 1 && items[lead].ext) lead++;   /* 미리보기는 여기서 재생되는 첫 영상 (보통은 1위) */
            var auto = cat !== "picks";   /* 2027-01-02 사용자: 운영자 Picks는 저절로 재생하지 않음 */
            items.forEach(function (v, i) { listEl.appendChild(row(v, i, auto && i === lead)); });
            if (auto) firstSoon(); else clearTimeout(firstT);
        }, function () {
            if (cur !== cat) return;
            listEl.innerHTML = "";
            listEl.appendChild(el("li", "yt-msg", T("지금은 목록을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.", "Couldn't load the list. Please try again soon.")));
        });
    }

    /* 2026-12-31 23:11 사용자: 주인이 다른 사이트 재생을 막은 영상(ext)은 목록에 보여 주고, 누르면 유튜브를 새 창으로 */
    function ytUrl(v) { return "https://www.youtube.com/watch?v=" + encodeURIComponent(v.id); }
    function openYt(v) { endPreview(); if (!stage.hidden) stop(); window.open(ytUrl(v), "_blank", "noopener"); }
    function ytLink(v) {
        var a = el("a", "yt-out", T("유튜브에서 보기 ↗", "Watch on YouTube ↗"));
        a.href = ytUrl(v); a.target = "_blank"; a.rel = "noopener"; a.title = T("이 영상은 유튜브에서만 볼 수 있어요 (새 창)", "This video plays on YouTube only (new tab)");
        a.addEventListener("click", function (e) { e.stopPropagation(); endPreview(); if (!stage.hidden) stop(); });
        return a;
    }

    /* 2027-01-02 사용자: 모든 순위에 채널 이름 · 조회수 · 유튜브 주소. 주소를 누르면 유튜브가 새 창으로 */
    function viewsText(v) { return v.views == null ? "" : EN ? views(v.views) : "조회수\u00a0" + views(v.views); }
    function addr(v) {
        var a = el("a", "yt-url", "youtu.be/" + v.id);
        a.href = "https://youtu.be/" + encodeURIComponent(v.id); a.target = "_blank"; a.rel = "noopener"; a.title = T("유튜브에서 열기 (새 창)", "Open on YouTube (new tab)");
        a.addEventListener("click", function (e) { e.stopPropagation(); endPreview(); if (!stage.hidden) stop(); });
        return a;
    }

    function row(v, i, lead) {
        var li = el("li", "yt-item"); li.tabIndex = 0; li.setAttribute("role", "button");
        li.dataset.id = v.id;
        if (playing === v.id) li.classList.add("on");
        var th = el("span", "yt-thumb");
        var img = el("img"); img.loading = "lazy"; img.alt = ""; 
        /* 12-27: 그림이 커져서 큰 그림(hq720)을 쓰고, 없는 영상은 예전 작은 그림으로 (유튜브는 없는 그림 대신 폭 120짜리 회색 그림을 줌) */
        var small = v.thumb || ("https://i.ytimg.com/vi/" + v.id + "/mqdefault.jpg"), big = "https://i.ytimg.com/vi/" + v.id + "/hq720.jpg";
        img.onerror = function () { if (img.src !== small) img.src = small; else img.style.visibility = "hidden"; };
        img.onload = function () { if (img.naturalWidth <= 120 && img.src !== small) img.src = small; };
        img.src = big;
        th.appendChild(img);
        if (v.duration) th.appendChild(el("span", "yt-dur", dur(v.duration)));
        li.appendChild(th);
        var info = el("span", "yt-info");
        info.appendChild(el("span", "yt-rank", String(i + 1)));   /* 12-27: 순위 숫자는 제목 왼쪽 (시안 2) */
        info.appendChild(el("p", "yt-t", v.title));
        var m = el("div", "yt-m");
        m.appendChild(el("b", "", v.channel || ""));
        if (v.channel) m.appendChild(el("i", "yt-dot", " · "));
        if (v.views != null) m.appendChild(document.createTextNode(viewsText(v) + (v.published ? " · " + ago(v.published) : "")));
        if (!v.gone) { if (v.views != null) m.appendChild(document.createTextNode(" · ")); m.appendChild(addr(v)); }   /* 주소는 조회수 옆에 나란히 (2027-01-02) */
        info.appendChild(m);
        if (v.note) info.appendChild(el("p", "yt-note", "💬 " + v.note));   /* 운영자 한마디 */
        info.appendChild(saveBtn(v));
        if (v.ext) info.appendChild(ytLink(v));
        if (lead && !v.ext) info.appendChild(tools(li, v));   /* 12-28 11:59 사용자: 미리보기·스피커·확대 단추는 1위만 */
        li.appendChild(info);
        li._v = v;
        if (v.ext) li._noPv = true;   /* 우리 페이지에서는 재생이 안 되니 미리보기도 안 함 */
        else if (lead) watch(li);
        if (v.gone) li.classList.add("gone");
        var go = function () { if (v.gone) return; if (v.ext) openYt(v); else play(v); };
        li.addEventListener("click", go);
        li.addEventListener("keydown", function (e) { if (e.target === li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(); } });
        return li;
    }

    /* ===== 그림 자리 미리보기 (2026-12-27 사용자: 유튜브처럼, 처음엔 음소거) =====
       - 2026-12-28 11:59 사용자: PC도 폰처럼 1위만 미리보기. 2위부터는 마우스를 올려도 재생하지 않고 스피커·확대 단추도 없음(누르면 크게)
       - PC·폰 모두 페이지를 열거나 분야를 바꾸면 1위만 저절로 재생. PC는 1위에서 마우스를 떼면 다시 그림, 0.7초 올리면 다시 재생
       - 스피커 단추를 누르면 소리가 나고, 다음 미리보기에도 이어짐 (페이지를 새로 열면 다시 음소거)
       - 유튜브 규칙: 플레이어 위에 아무것도 얹지 않기 → 스피커·크게 단추는 그림 바로 아래 오른쪽, 재생 중엔 시간 표시도 숨김.
         200×200 이상일 때만, 절반 넘게 보일 때만, 한 번에 하나만 (위쪽 큰 화면이 열려 있으면 안 함) */
    var HOVER_MS = 700, REST_MS = 700, sound = false, pv = null, pvT = null, apiQ = null;
    var FINE = !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);
    var CALM = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) || !!(navigator.connection && navigator.connection.saveData);   /* 움직임 줄이기·데이터 절약을 켠 사람은 안 함 */
    var ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z" fill="currentColor"/><path d="M15.6 9.6l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    var ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z" fill="currentColor"/><path d="M15.3 9.2a4 4 0 0 1 0 5.6M17.8 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    var ICON_BIG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    function tools(li, v) {
        var box = el("span", "yt-tools");
        var s = el("button", "yt-snd"), b = el("button", "yt-big");
        s.type = b.type = "button";
        b.innerHTML = ICON_BIG + "<span>" + T("확대", "Enlarge") + "</span>"; b.title = T("확대 — 위쪽 큰 화면으로 보기", "Enlarge — open in the big player"); b.setAttribute("aria-label", b.title);   /* 12-27 09:49 사용자: 영상 안 확대 단추와 헷갈리지 않게 글씨 */
        s.addEventListener("click", function (e) { e.stopPropagation(); setSound(!sound); });
        b.addEventListener("click", function (e) { e.stopPropagation(); play(v); });
        box.appendChild(s); box.appendChild(b);
        paintSound(s);
        return box;
    }
    function paintSound(b) {
        b.innerHTML = sound ? ICON_ON : ICON_OFF;
        b.title = sound ? T("소리 끄기", "Mute") : T("소리 켜기", "Unmute");
        b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", sound ? "true" : "false");
    }
    function applySound() { if (pv && pv.player && pv.ready) { try { if (sound) { pv.player.unMute(); if (!pv.player.getVolume()) pv.player.setVolume(60); } else pv.player.mute(); } catch (e) {} } }
    function setSound(on) { sound = on; [].forEach.call(listEl.querySelectorAll(".yt-snd"), paintSound); applySound(); }

    function withApi(fn) {   /* 공식 IFrame Player API — 미리보기를 처음 쓸 때만 불러옴 */
        if (window.YT && window.YT.Player) { fn(); return; }
        if (apiQ) { apiQ.push(fn); return; }
        apiQ = [fn];
        window.onYouTubeIframeAPIReady = function () { var q = apiQ; apiQ = []; q.forEach(function (f) { f(); }); };
        var sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(sc);
    }
    function shown(node) {   /* 화면에 보이는 비율 (위에 붙어 있는 주황 막대 아래부터) */
        var r = node.getBoundingClientRect(), top = 0, bar = document.querySelector(".yt-top");
        if (bar) top = Math.max(0, bar.getBoundingClientRect().bottom);
        return r.height ? Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, top)) / r.height : 0;
    }
    function canPreview(li) {
        var th = li.querySelector(".yt-thumb"), r = th.getBoundingClientRect();
        return !CALM && !li._noPv && stage.hidden && !document.hidden && r.width >= 200 && r.height >= 200 && shown(th) > 0.5;
    }
    function endPreview() {
        clearTimeout(pvT);
        if (!pv) return;
        var p = pv; pv = null;
        p.li.classList.remove("pv");
        try { if (p.player && p.player.destroy) p.player.destroy(); } catch (e) {}
        if (p.box.parentNode) p.box.parentNode.removeChild(p.box);
    }
    function startPreview(li) {
        if (pv && pv.li === li) return;
        endPreview();
        if (!canPreview(li)) return;
        var v = li._v, me = pv = { li: li, player: null, ready: false, box: el("span", "yt-pv") };
        var f = el("iframe");
        f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(v.id) + "?autoplay=1&mute=1&playsinline=1&rel=0&fs=0&enablejsapi=1&origin=" + encodeURIComponent(location.origin) + (EN ? "" : "&hl=ko");
        f.title = v.title;
        f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen";
        f.setAttribute("allowfullscreen", "");
        f.referrerPolicy = "strict-origin-when-cross-origin";
        me.box.appendChild(f);
        li.querySelector(".yt-thumb").appendChild(me.box);
        li.classList.add("pv");
        withApi(function () {
            if (pv !== me) return;
            me.player = new YT.Player(f, { events: {
                onReady: function () { if (pv !== me) return; me.ready = true; if (sound) applySound(); },
                onStateChange: function (e) { if (pv === me && e.data === 0) endPreview(); },
                onError: function () { li._noPv = true; if (pv === me) endPreview(); }
            } });
        });
    }
    function watch(li) {
        if (!FINE) return;
        li.addEventListener("mouseenter", function () { clearTimeout(pvT); pvT = setTimeout(function () { startPreview(li); }, HOVER_MS); });
        li.addEventListener("mouseleave", function () { clearTimeout(pvT); if (pv && pv.li === li) endPreview(); });
    }
    /* PC·폰: 페이지를 열거나 분야를 바꾸면 1위가 소리 없이 저절로 재생 (12-27 00:14, 00:56 폰도 1위만, 12-28 PC도 1위만 — 사용자) */
    var firstT = null;
    function firstSoon() {
        clearTimeout(firstT);
        firstT = setTimeout(function () { var li = [].filter.call(listEl.querySelectorAll(".yt-item"), function (x) { return !x._v.ext; })[0]; if (li && !pv) startPreview(li); }, REST_MS);
    }
    window.addEventListener("scroll", function () {
        if (pv && shown(pv.li.querySelector(".yt-thumb")) <= 0.5) endPreview();
    }, { passive: true });
    window.addEventListener("resize", function () { if (pv && !canPreview(pv.li)) endPreview(); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) endPreview(); });

    /* 재생: 이 창 위쪽에서 (공식 유튜브 퍼가기 플레이어) */
    /* 2026-12-31 20:05 사용자: 목록에서 미리 재생되던 영상을 크게 열면 보던 데부터 이어서 (예전: 처음부터). 2초 전이거나 거의 끝(5초 안)이면 처음부터 */
    function heldAt(v) {
        try {
            if (!pv || !pv.ready || !pv.li._v || pv.li._v.id !== v.id) return 0;
            var t = Math.floor(pv.player.getCurrentTime() || 0), len = pv.player.getDuration() || 0;
            return t >= 2 && !(len && t > len - 5) ? t : 0;
        } catch (e) { return 0; }
    }
    function play(v) {
        var from = heldAt(v);
        endPreview();
        playing = v.id;
        var fr = $("ytFrame");
        fr.innerHTML = "";
        var f = el("iframe");
        f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(v.id) + "?autoplay=1&rel=0&playsinline=1" + (from ? "&start=" + from : "") + (EN ? "" : "&hl=ko");
        f.title = v.title;
        f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen";
        f.setAttribute("allowfullscreen", "");
        f.referrerPolicy = "strict-origin-when-cross-origin";
        fr.appendChild(f);
        $("ytNowT").textContent = v.title;
        $("ytNowC").textContent = "";
        var nm = stage.querySelector(".yt-now-m") || stage.appendChild(el("div", "yt-now-m"));   /* 큰 화면 아래: 채널 · 조회수 · 주소 */
        nm.innerHTML = "";
        if (v.channel) nm.appendChild(el("b", "", v.channel));
        if (v.views != null) nm.appendChild(el("span", "", viewsText(v)));
        nm.appendChild(addr(v));
        var old = stage.querySelector(".yt-save"); if (old) old.remove();
        $("ytClose").parentNode.insertBefore(saveBtn(v), $("ytClose"));
        stage.hidden = false;
        [].forEach.call(listEl.children, function (x) { x.classList.toggle("on", x.dataset.id === v.id); });
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
    function stop() {
        playing = null;
        $("ytFrame").innerHTML = "";
        stage.hidden = true;
        [].forEach.call(listEl.children, function (x) { x.classList.remove("on"); });
    }
    $("ytClose").addEventListener("click", stop);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !stage.hidden) stop(); });

    /* ===== 빠른 이동 단추: 처음 · 중간 · 끝 (2027-01-02 사용자) =====
       오른쪽 아래에 늘 떠 있음. 유튜브 규칙 때문에 재생 화면과 겹치는 동안은 숨김. 영상이 10개보다 적으면 안 보임 */
    var nav = document.body.appendChild(el("nav", "yt-jump"));
    nav.setAttribute("aria-label", T("빠른 이동", "Quick jump")); nav.hidden = true;
    function jump(where) {
        var it = listEl.querySelectorAll(".yt-item"), y = 0;
        if (where === "end") y = document.documentElement.scrollHeight;
        else if (where === "mid") {
            var k = it[Math.ceil(it.length / 2) - 1], bar = document.querySelector(".yt-top");
            if (k.classList.contains("on")) k = k.nextElementSibling || k;   /* 크게 보는 중인 영상은 목록에서 숨겨져 있음 */
            y = k.getBoundingClientRect().top + window.pageYOffset - (bar ? bar.offsetHeight : 0) - 12;
        }
        window.scrollTo({ top: y, behavior: CALM ? "auto" : "smooth" });
    }
    [["top", "M6 14l6-6 6 6M6 5h12", T("처음", "Top"), T("맨 처음으로", "Go to the top")],
     ["mid", "M8 8l4-4 4 4M8 16l4 4 4-4M5 12h14", T("중간", "Middle"), T("목록 가운데로", "Go to the middle")],
     ["end", "M6 10l6 6 6-6M6 19h12", T("끝", "End"), T("맨 끝으로", "Go to the end")]].forEach(function (x) {
        var b = el("button", ""); b.type = "button"; b.title = x[3]; b.setAttribute("aria-label", x[3]);
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + x[1] + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>' + x[2] + "</span>";
        b.addEventListener("click", function () { jump(x[0]); });
        nav.appendChild(b);
    });
    function paintNav() {
        nav.hidden = listEl.querySelectorAll(".yt-item").length < 10;
        if (nav.hidden) return;
        var n = nav.getBoundingClientRect();
        nav.classList.toggle("off", [].some.call(document.querySelectorAll(".yt-pv, .yt-frame iframe"), function (f) {
            var r = f.getBoundingClientRect();
            return r.width && r.left < n.right + 4 && r.right > n.left - 4 && r.top < n.bottom + 4 && r.bottom > n.top - 4;
        }));
    }
    /* 폰: 글을 가리지 않게 화면을 움직일 때만 보이고, 멈춘 뒤 2.5초 지나면 사라짐 (PC는 늘 보임) */
    var restT = null;
    function wake() { nav.classList.remove("rest"); clearTimeout(restT); restT = setTimeout(function () { nav.classList.add("rest"); }, 2500); }
    window.addEventListener("scroll", function () { paintNav(); wake(); }, { passive: true });
    wake();
    window.addEventListener("resize", paintNav);
    if (window.MutationObserver) new MutationObserver(paintNav).observe(document.querySelector(".yt-main"), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

    window.addEventListener("storage", function (e) { if (e.key === SKEY) { paintSaves(); if (cur === BOX) drawBox(); } });   /* 다른 창에서 저장·빼기 한 것 맞추기 */

    var first = "pop";
    try { var s = localStorage.getItem(KEY); if (s && TABS.some(function (t) { return t[0] === s; })) first = s; } catch (e) {}
    show(first);
})();
