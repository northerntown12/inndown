/* =========================================================
   지금 뜨는 검색어 (2026-11-29) — 홈 뉴스 줄 바로 위 한 줄
   - 목록: Google 트렌드 "실시간 인기"(한국), Cloudflare Worker(worker-trends.js)가 받아 줌
   - 검색어 글자를 누르면 구글 검색, 옆의 작은 N은 네이버 검색 (새 탭)
   - 3초마다 다음 검색어로 굴러감, ▾(또는 PC에서 마우스 올리기)로 1~10위 펼치기
   - 10분마다 다시 받음. 못 받으면 줄 전체를 숨김(TRENDS_URL이 비어 있어도 숨김)
   ========================================================= */
(function () {
    "use strict";

    // ↓ Cloudflare에 Worker를 만든 뒤 주소를 넣기 (비어 있으면 줄이 안 보여요)
    var TRENDS_URL = "https://square-hill-7399.sumerboy.workers.dev/";

    var ROLL_MS = 3000;            // 다음 검색어로 넘어가는 간격
    var REFRESH_MS = 10 * 60000;   // 다시 받는 간격 (10분, 2026-11-29 30분→10분)

    var bar = document.getElementById("trendBar");
    if (!bar) return;
    var url = window.__TRENDS_URL || TRENDS_URL;
    var demo = window.__TRENDS_DEMO || null;   // 미리 보기용
    if (!url && !demo) return;

    var en = (document.documentElement.lang || "").indexOf("en") === 0;
    function T(ko, e) { return en ? e : ko; }
    var finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function gUrl(q) { return "https://www.google.com/search?q=" + encodeURIComponent(q); }
    function nUrl(q) { return "https://search.naver.com/search.naver?query=" + encodeURIComponent(q); }
    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    function rowHtml(it, i, tag) {
        return "<" + tag + ' class="tr-item">' +
            '<a class="tr-q" href="' + gUrl(it.q) + '" target="_blank" rel="noopener noreferrer" title="' + esc(T("구글에서 검색: ", "Search Google: ") + it.q) + '">' +
            '<b class="tr-rank">' + (i + 1) + "</b><span class=\"tr-word\">" + esc(it.q) + "</span></a>" +
            '<a class="tr-n" href="' + nUrl(it.q) + '" target="_blank" rel="noopener noreferrer" title="' + esc(T("네이버에서 검색: ", "Search Naver: ") + it.q) + '" aria-label="' + esc(T("네이버에서 검색: ", "Search Naver: ") + it.q) + '">N</a>' +
            "</" + tag + ">";
    }
    function timeLabel(iso) {
        var d = iso ? new Date(iso) : new Date();
        if (isNaN(d)) d = new Date();
        var h = d.getHours(), m = d.getMinutes();
        return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
    }

    /* ---------- 뼈대 ---------- */
    bar.innerHTML =
        '<button type="button" class="tr-label" aria-expanded="false" aria-controls="trendPanel">' +
            '<span class="tr-fire" aria-hidden="true">🔥</span><span class="tr-long">' + T("지금 뜨는 검색어", "Trending now") + '</span><span class="tr-short">' + T("급상승", "Trending") + "</span>" +
        "</button>" +
        '<div class="tr-roll" aria-live="off"><ul class="tr-list"></ul></div>' +
        '<a class="tr-src" href="https://trends.google.com/trending?geo=KR" target="_blank" rel="noopener noreferrer" title="Data source: Google Trends"><span class="tr-time"></span><span class="tr-by">Google<span class="tr-by2"> ' + T("트렌드", "Trends") + "</span></span></a>" +
        '<button type="button" class="tr-more" aria-expanded="false" aria-controls="trendPanel" aria-label="' + T("1~10위 펼치기", "Show top 10") + '">▾</button>' +
        '<div class="tr-panel" id="trendPanel" hidden>' +
            '<ol class="tr-top"></ol>' +
            '<p class="tr-note">' + T("글자를 누르면 구글, <b>N</b>을 누르면 네이버에서 검색해요 · 10분마다 바뀌어요", "Tap a word to search Google, or <b>N</b> for Naver · Updates every 10 minutes") +
            ' · <a href="https://trends.google.com/trending?geo=KR" target="_blank" rel="noopener noreferrer">Data source: Google Trends</a></p>' +
        "</div>";

    var list = bar.querySelector(".tr-list");
    var top = bar.querySelector(".tr-top");
    var panel = bar.querySelector(".tr-panel");
    var btnMore = bar.querySelector(".tr-more");
    var btnLabel = bar.querySelector(".tr-label");
    var elTime = bar.querySelector(".tr-time");

    var items = [], idx = 0, timer = null, paused = false;

    function render(data) {
        items = (data && data.items || []).filter(function (it) { return it && it.q; }).slice(0, 10);
        if (!items.length) { bar.hidden = true; return; }
        var h = "";
        items.forEach(function (it, i) { h += rowHtml(it, i, "li"); });
        h += rowHtml(items[0], 0, "li").replace('class="tr-item"', 'class="tr-item tr-clone" aria-hidden="true"');   // 끊김 없이 돌기용
        list.innerHTML = h;
        list.querySelectorAll(".tr-clone a").forEach(function (a) { a.tabIndex = -1; });
        var t = "";
        items.forEach(function (it, i) { t += rowHtml(it, i, "li"); });
        top.innerHTML = t;
        elTime.textContent = timeLabel(data.updated) + " " + T("기준 · ", "· ");
        idx = 0;
        setPos(false);
        bar.hidden = false;
        start();
    }

    function setPos(anim) {
        list.style.transition = anim && !reduce ? "transform 0.45s cubic-bezier(0.4, 0, 0.2, 1)" : "none";
        list.style.transform = "translateY(" + (-idx * 100 / (items.length + 1)) + "%)";
    }
    function step() {
        if (paused || items.length < 2) return;
        idx++;
        setPos(true);
        if (idx === items.length) {           // 복제한 1위에 왔으면 진짜 1위로 순간 이동
            setTimeout(function () { idx = 0; setPos(false); }, reduce ? 0 : 480);
        }
    }
    function start() { clearInterval(timer); timer = setInterval(step, ROLL_MS); }

    /* ---------- 펼치기 ---------- */
    var openTimer = null, closeTimer = null;
    function setOpen(open) {
        panel.hidden = !open;
        bar.classList.toggle("tr-open", open);
        btnMore.setAttribute("aria-expanded", open ? "true" : "false");
        btnLabel.setAttribute("aria-expanded", open ? "true" : "false");
        paused = open;
    }
    function toggle() { setOpen(panel.hidden); }
    btnMore.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
    btnLabel.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
    document.addEventListener("click", function (e) { if (!panel.hidden && !bar.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) { setOpen(false); btnMore.focus(); } });

    if (finePointer) {
        bar.addEventListener("mouseenter", function () {
            clearTimeout(closeTimer);
            paused = true;
            openTimer = setTimeout(function () { setOpen(true); }, 350);
        });
        bar.addEventListener("mouseleave", function () {
            clearTimeout(openTimer);
            closeTimer = setTimeout(function () { setOpen(false); }, 250);
        });
    }
    // 키보드로 굴러가는 칸에 들어오면 멈추기
    bar.addEventListener("focusin", function () { paused = true; });
    bar.addEventListener("focusout", function () { if (panel.hidden) paused = false; });
    document.addEventListener("visibilitychange", function () { if (document.hidden) clearInterval(timer); else if (items.length) start(); });

    /* ---------- 받아 오기 ---------- */
    function load() {
        if (demo) { render(demo); return; }
        fetch(url, { cache: "no-store" })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(render)
            .catch(function () { if (!items.length) bar.hidden = true; });
    }
    load();
    setInterval(load, REFRESH_MS);
})();
