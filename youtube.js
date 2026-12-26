/* ===== 오늘의 유튜브 (youtube.html) — 2026-12-21 =====
   - 탭: 인기 · 예능 · 여행 · 차박 · 게임 · 스포츠 · 뉴스 · 요리·먹방 · 반려동물 · 과학·기술 · 지식·교양 · 자동차 · 운동·건강 · 일상 브이로그 · 영화·드라마 · 운영자 Picks(늘 맨 끝) (한국)
   - 목록은 Worker(square-hill-7399) /youtube?cat=… 에서 받아요. AI로 만든 영상은 서버에서 뺍니다
     (유튜브의 "변경되거나 합성된 콘텐츠" 표시 + 제목·설명·태그 낱말)
   - 누르면 이 창 위쪽에서 공식 유튜브 플레이어로 재생 (새 창·새 탭을 열지 않음)
   - 마지막으로 본 탭은 이 브라우저에 기억 (ytTab.v1)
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
        ["food", "🍳", "요리·먹방", "Food"],            /* 12-21 17:36 추가 */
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
        ["canada", "CA", "캐나다", "Canada"],         /* 12-26 19:29 추가: 영어 사이트만. 캐나다 유튜브 인기 목록 50위, 영국 탭 바로 왼쪽. "CA" = 캐나다 국기 그림 */
        ["brit1", "UK", "영국 1", "British 1"],         /* 12-26 추가: 영어 사이트만. TV·방송. "UK" = 영국 국기 그림 */
        ["brit2", "UK", "영국 2", "British 2"],         /* 자동차·요리·역사·유튜버 */
        ["picks", "✨", "운영자 Picks", "More Picks"]   /* 12-22 17:30: 운영자가 직접 넣는 영상 — Cloudflare KV trends-store 의 yt-picks */
    ];
    if (EN) TABS = TABS.filter(function (t) { return t[0] !== "picks" && t[0] !== "docu"; });   /* 운영자 Picks·다큐는 한국어 사이트만 (영화·드라마는 12-24부터 영어도) */
    else TABS = TABS.filter(function (t) { return ["brit1", "brit2", "canada"].indexOf(t[0]) < 0; });   /* 영국·캐나다 탭은 영어 사이트만 */
    /* 12-23 사용자 규칙: 운영자 Picks는 항상 맨 끝 — 위 목록 어디에 새 분야를 더해도 */
    TABS = TABS.filter(function (t) { return t[0] !== "picks"; }).concat(TABS.filter(function (t) { return t[0] === "picks"; }));
    var KEY = "ytTab.v1";
    var SHOW = 30;   /* 몇 위까지 보여 줄지 (12-22: 12 → 30, PC 3칸 × 10줄) */
    /* 12-23: 50위까지 보여 주는 탭 (worker-trends.js 의 show 와 같이) */
    var SHOW50 = EN ? ["pop", "ent", "game", "sports", "tech", "learn", "daily", "movie", "comedy", "diy", "fit", "brit1", "brit2", "canada"] : ["pop", "ent", "game", "travel", "food", "daily", "movie", "comedy", "diy", "docu", "camp", "sports", "pets", "tech", "learn", "autos", "fit"];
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

    function show(cat) {
        cur = cat;
        try { localStorage.setItem(KEY, cat); } catch (e) {}
        [].forEach.call(tabsEl.children, function (b) { var on = b.dataset.cat === cat; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
        var tab = TABS.filter(function (t) { return t[0] === cat; })[0];
        headEl.innerHTML = "";
        headEl.appendChild(cat === "pop" ? fun(el("b", ""), T("🔥 지금 인기 영상 순위", "🔥 Top trending videos")) : cat === "picks" ? fun(el("b", ""), T("✨ 운영자 Picks", "✨ More Picks")) : label(el("b", ""), tab[1], (EN ? tab[3] : tab[2]) + T(" 인기 영상 순위", " — top videos now")));
        listEl.classList.toggle("picks", cat === "picks");   /* 운영자 Picks는 순위가 아니라 번호 숨김 */
        listEl.innerHTML = "";
        listEl.appendChild(el("li", "yt-msg", T("불러오는 중…", "Loading…")));
        load(cat).then(function (d) {
            if (cur !== cat) return;
            listEl.innerHTML = "";
            if (d.updated) headEl.appendChild(el("span", "", updatedText(d.updated)));
            var items = (d.items || []).slice(0, cat === "picks" || SHOW50.indexOf(cat) >= 0 ? 50 : SHOW);
            if (!items.length) { listEl.appendChild(el("li", "yt-msg", cat === "picks" ? T("영상을 고르고 있어요. 곧 채워질 거예요!", "Our picks are on the way — check back soon!") : T("지금은 보여 드릴 영상이 없어요.", "Nothing to show right now."))); return; }
            items.forEach(function (v, i) { listEl.appendChild(row(v, i)); });
        }, function () {
            if (cur !== cat) return;
            listEl.innerHTML = "";
            listEl.appendChild(el("li", "yt-msg", T("지금은 목록을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.", "Couldn't load the list. Please try again soon.")));
        });
    }

    function row(v, i) {
        var li = el("li", "yt-item"); li.tabIndex = 0; li.setAttribute("role", "button");
        li.dataset.id = v.id;
        if (playing === v.id) li.classList.add("on");
        li.appendChild(el("span", "yt-rank", String(i + 1)));
        var th = el("span", "yt-thumb");
        var img = el("img"); img.loading = "lazy"; img.alt = ""; img.onerror = function () { img.style.visibility = "hidden"; }; img.src = v.thumb || ("https://i.ytimg.com/vi/" + v.id + "/mqdefault.jpg");
        th.appendChild(img);
        if (v.duration) th.appendChild(el("span", "yt-dur", dur(v.duration)));
        li.appendChild(th);
        var info = el("span", "yt-info");
        info.appendChild(el("p", "yt-t", v.title));
        var m = el("div", "yt-m");
        m.appendChild(el("b", "", v.channel || ""));
        m.appendChild(document.createTextNode(" · " + views(v.views) + (v.published ? " · " + ago(v.published) : "")));
        info.appendChild(m);
        if (v.note) info.appendChild(el("p", "yt-note", "💬 " + v.note));   /* 운영자 한마디 */
        li.appendChild(info);
        var go = function () { play(v); };
        li.addEventListener("click", go);
        li.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
        return li;
    }

    /* 재생: 이 창 위쪽에서 (공식 유튜브 퍼가기 플레이어) */
    function play(v) {
        playing = v.id;
        var fr = $("ytFrame");
        fr.innerHTML = "";
        var f = el("iframe");
        f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(v.id) + "?autoplay=1&rel=0&playsinline=1" + (EN ? "" : "&hl=ko");
        f.title = v.title;
        f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen";
        f.setAttribute("allowfullscreen", "");
        f.referrerPolicy = "strict-origin-when-cross-origin";
        fr.appendChild(f);
        $("ytNowT").textContent = v.title;
        $("ytNowC").textContent = v.channel || "";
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

    var first = "pop";
    try { var s = localStorage.getItem(KEY); if (s && TABS.some(function (t) { return t[0] === s; })) first = s; } catch (e) {}
    show(first);
})();
