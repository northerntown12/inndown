/* =========================================================
   오늘의 유튜브 음악 (2026-12-02 시안) — 홈 왼쪽 위 시계·종이 칸 자리
   - 페이지가 다 열린 뒤(1.2초 뒤) 오늘의 1위 영상을 소리 없이 30초 (시계+종이 칸을 잠깐 덮음, 200px 이상)
   - 끝나면 시계·펜글씨로 돌아가고, 종이 칸 아래쪽 띠 "🎵 오늘의 1위 · 곡 제목 ▶"가 반짝
   - 띠를 누르면 소리 켜고 처음부터 (닫기 ✕), ▾를 누르면 1~30위 목록
   - 자동 재생은 한 번 방문(탭)에 한 번, 화면에 절반 넘게 보일 때만 (유튜브 규칙)
   - 폰: 자동 재생 없음, 띠만. 누르면 영상 열림
   - 2026-12-02 19:4x: 폰에서는 띠가 "fine..."을 가려서 띠를 시계·종이 칸 아래로 뺌. 직접 틀 때 "⤢ 크게" 버튼
     (안드로이드 등은 전체 화면 + 가로로 돌리기, 아이폰처럼 안 되는 곳은 화면 가득 검은 바탕에 크게)
   - 목록: MUSIC_URL(Cloudflare Worker square-hill-7399의 /music) — 유튜브 한국 음악 인기 순위 곡마다 공식 뮤직비디오, 매일 자정(한국 시각) 바뀜
   - 띠에는 순위 숫자 없이 "가수 - 곡"(1위 곡에 MV가 없으면 첫 곡이 실제로는 4위일 수 있어서), ▾ 목록에는 실제 유튜브 순위를 작게
   - YouTube 출처 표시 + 약관 링크 (YouTube API 규칙). 목록을 못 받으면 띠도 안 보임 → 시계·펜글씨만
   ========================================================= */
(function () {
    "use strict";
    var MUSIC_URL = "https://square-hill-7399.sumerboy.workers.dev/music";
    var PLAY_SEC = 30;         // 자동으로 보여 주는 길이 (초)
    var START_SEC = 0;         // 몇 초부터 틀지 (0 = 처음부터)
    var AUTO_DELAY = 1200;     // 페이지가 다 열리고 나서 기다리는 시간
    var SEEN_KEY = "muAutoplayed.v1";

    var en = (document.documentElement.lang || "").indexOf("en") === 0;
    function T(ko, e) { return en ? e : ko; }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

    var css =
        ".mu-bar{position:absolute;left:6px;right:6px;bottom:6px;height:24px;display:flex;z-index:3;border-radius:999px;overflow:hidden;" +
        "background:rgba(43,26,14,.82);box-shadow:0 1px 4px rgba(0,0,0,.35);font:700 11px/24px 'Segoe UI','Malgun Gothic',sans-serif;color:#fff3c4}" +
        ".mu-play{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:4px;padding:0 4px 0 9px;border:0;background:none;color:inherit;font:inherit;cursor:pointer;text-align:left}" +
        ".mu-t{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
        ".mu-tri{flex:none;width:0;height:0;border-left:7px solid #ffcf5c;border-top:4.5px solid transparent;border-bottom:4.5px solid transparent}" +
        ".mu-more{flex:none;width:24px;border:0;border-left:1px solid rgba(255,243,196,.25);background:none;color:inherit;cursor:pointer;font-size:11px}" +
        ".mu-play:hover,.mu-more:hover{background:rgba(255,255,255,.12)}" +
        ".mu-bar.mu-shine{animation:muShine 1.4s ease 2}" +
        "@keyframes muShine{0%,100%{box-shadow:0 1px 4px rgba(0,0,0,.35)}50%{box-shadow:0 0 0 3px #ffcf5c,0 0 14px #ffcf5c}}" +
        ".mu-stage{position:absolute;left:0;top:0;right:0;height:max(200px,100%);z-index:40;background:#000;border-radius:6px;overflow:visible}" +
        ".mu-stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:6px}" +
        ".mu-ctl{position:absolute;right:0;top:-24px;display:flex;gap:4px}" +
        ".mu-ctl button{height:20px;padding:0 9px;border:0;border-radius:999px;background:#2b1a0e;color:#fff3c4;font:700 11px/20px 'Segoe UI','Malgun Gothic',sans-serif;cursor:pointer}" +
        ".mu-stage.mu-big{position:fixed;left:0;top:0;right:0;bottom:0;width:auto;height:auto;z-index:2147483000;border-radius:0;background:#000}" +
        ".mu-stage.mu-big iframe{top:44px;height:calc(100% - 44px);border-radius:0}" +
        ".mu-stage.mu-big .mu-ctl{top:10px;right:10px}" +
        ".mu-stage.mu-big .mu-ctl button{height:26px;padding:0 13px;font-size:13px;line-height:26px}" +
        ".mu-list{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:60;margin:0;padding:6px;list-style:none;max-height:340px;overflow:auto;" +
        "background:#fffaf0;border:1px solid #e3cfa6;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);counter-reset:mu}" +
        ".mu-list button{display:flex;gap:7px;width:100%;padding:5px 6px;border:0;border-radius:6px;background:none;text-align:left;cursor:pointer;font:600 12px/1.35 'Segoe UI','Malgun Gothic',sans-serif;color:#3b2412}" +
        ".mu-list button:hover,.mu-list button.on{background:#f6e3bf}" +
        ".mu-list b{flex:none;width:18px;text-align:right;color:#b0702a}" +
        ".mu-list i{flex:none;margin-left:auto;padding-left:6px;font:600 10px/1.6 'Segoe UI',sans-serif;font-style:normal;color:#a08a6a}" +
        ".mu-list .mu-src a{color:#8a5a2a}" +
        ".mu-list span{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
        ".mu-list .mu-src{display:block;padding:6px 6px 2px;font:600 10.5px/1.3 'Segoe UI',sans-serif;color:#8a7458}" +
        ".dc-home.mu-open{z-index:41}" +
        ".dc-mobile .dc-home.mu-open{height:max(200px,var(--dc-h))}" +
        ".dc-mobile .mu-bar,.mu-bar.mu-below{position:relative;left:auto;right:auto;bottom:auto;margin:6px 0 0;height:28px;font-size:12.5px;line-height:28px}" +
        ".mu-list.mu-below{position:relative;top:auto;margin:6px 0 0;max-height:300px}" +
        ".mu-wrap-m{margin:0 0 14px}";

    function boot() {
        var home = document.querySelector(".tree-panel .dc-home") || document.querySelector(".dc-mobile .dc-home");
        var note = home && home.querySelector(".dc-note");
        if (!note) return false;
        var st = document.createElement("style"); st.id = "muStyle"; st.textContent = css; document.head.appendChild(st);
        start(home, note);
        return true;
    }

    function start(home, note) {
        var mobile = !!home.closest(".dc-mobile") || (window.matchMedia && window.matchMedia("(max-width: 768px)").matches);
        var items = [], cur = 0, stage = null, player = null, autoTimer = null;

        var bar = document.createElement("div");
        bar.className = "mu-bar"; bar.hidden = true;
        bar.innerHTML = '<button type="button" class="mu-play"><span aria-hidden="true">🎵</span><span class="mu-t"></span><i class="mu-tri" aria-hidden="true"></i></button>' +
            '<button type="button" class="mu-more" aria-expanded="false" aria-label="' + T("1~30위 보기", "Top 30") + '">▾</button>';
        var list = document.createElement("ol");
        list.className = "mu-list"; list.hidden = true;
        if (mobile) {
            /* 폰: 종이 칸이 낮아서(약 135px) 띠가 글씨를 가림 → 시계·종이 칸 바로 아래에 띠와 목록 */
            var wrapM = document.createElement("div"); wrapM.className = "mu-wrap-m";
            bar.classList.add("mu-below"); list.classList.add("mu-below");
            wrapM.appendChild(bar); wrapM.appendChild(list);
            var holder = home.closest(".dc-mobile") || home;
            holder.parentNode.insertBefore(wrapM, holder.nextSibling);
            if (holder.style) holder.style.marginBottom = "6px";
        } else {
            note.appendChild(bar);
            home.appendChild(list);
        }
        var title = bar.querySelector(".mu-t"), more = bar.querySelector(".mu-more");

        function name(it) {   // "가수 - 곡" (곡 제목에 이미 가수 이름이 들어 있으면 곡 제목만)
            if (!it.song) return it.title;
            if (!it.artist || it.song.toLowerCase().indexOf(it.artist.toLowerCase()) >= 0) return it.song;
            return it.artist + " - " + it.song;
        }
        function label() {
            var it = items[cur]; if (!it) return;
            title.textContent = (cur === 0 ? T("오늘의 YouTube 음악 · ", "Today's YouTube music · ") : "") + name(it);
            bar.title = it.title + (it.channel ? " — " + it.channel : "") + " (YouTube)";
        }
        function fillList(data) {
            var h = "";
            items.forEach(function (it, i) {
                h += '<li><button type="button" data-i="' + i + '" title="' + esc(it.title + " — " + (it.channel || "")) + '"><b>' + (i + 1) + "</b><span>" + esc(name(it)) + "</span>" +
                    (it.rank ? "<i>" + T("YouTube " + it.rank + "위", "YouTube #" + it.rank) + "</i>" : "") + "</button></li>";
            });
            h += '<li class="mu-src">' + T("출처: YouTube 한국 인기 음악 순위 · 곡마다 공식 뮤직비디오 · 매일 자정 바뀌어요<br>재생하면 ", "Source: YouTube popular music in Korea · official music videos · updated daily at midnight (KST)<br>Playback is subject to the ") +
                '<a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">' + T("YouTube 약관", "YouTube Terms of Service") + "</a>" + T("이 적용돼요", "") + "</li>";
            list.innerHTML = h;
        }
        function setList(open) {
            list.hidden = !open; more.setAttribute("aria-expanded", open ? "true" : "false");
            more.textContent = open ? "▴" : "▾";
            if (open) [].forEach.call(list.querySelectorAll("button"), function (b) { b.classList.toggle("on", +b.getAttribute("data-i") === cur); });
        }

        /* ---- 유튜브 플레이어 ---- */
        var apiWait = [];
        function withYT(fn) {
            if (window.YT && window.YT.Player) { fn(); return; }
            apiWait.push(fn);
            if (apiWait.length > 1) return;
            var prev = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (e) { /* 무시 */ } var w = apiWait; apiWait = []; w.forEach(function (f) { f(); }); };
            var s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
        }
        function unBig() {
            if (!stage) return;
            stage.classList.remove("mu-big");
            document.documentElement.style.overflow = "";
            var fe = document.fullscreenElement || document.webkitFullscreenElement;
            if (fe) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* 무시 */ } }
            try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* 무시 */ }
            var b = stage.querySelector(".mu-big-btn"); if (b) b.textContent = "⤢ " + T("크게", "Bigger");
        }
        function big() {
            if (!stage) return;
            if (stage.classList.contains("mu-big")) { unBig(); return; }
            stage.classList.add("mu-big");
            document.documentElement.style.overflow = "hidden";
            var b = stage.querySelector(".mu-big-btn"); if (b) b.textContent = "⤡ " + T("작게", "Smaller");
            var rq = stage.requestFullscreen || stage.webkitRequestFullscreen;
            if (rq) {
                try {
                    var pr = rq.call(stage);
                    var turn = function () { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () { }); } catch (e) { /* 무시 */ } };
                    if (pr && pr.then) pr.then(turn).catch(function () { /* 안 되면 화면 가득으로만 */ }); else turn();
                } catch (e) { /* 무시 */ }
            }
        }
        function onFs() { if (stage && stage.classList.contains("mu-big") && !(document.fullscreenElement || document.webkitFullscreenElement)) unBig(); }
        document.addEventListener("fullscreenchange", onFs);
        document.addEventListener("webkitfullscreenchange", onFs);
        function close(shine) {
            clearTimeout(autoTimer);
            unBig();
            if (player) { try { player.destroy(); } catch (e) { /* 무시 */ } player = null; }
            if (stage) { stage.remove(); stage = null; }
            home.classList.remove("mu-open");
            bar.hidden = false;
            if (shine) { bar.classList.remove("mu-shine"); void bar.offsetWidth; bar.classList.add("mu-shine"); }
        }
        function play(i, auto) {
            var it = items[i]; if (!it) return;
            cur = i; label(); setList(false);
            close(false);
            home.classList.add("mu-open");
            stage = document.createElement("div"); stage.className = "mu-stage";
            stage.innerHTML = '<div class="mu-slot"></div>' + (auto ? "" : '<div class="mu-ctl"><button type="button" class="mu-big-btn">⤢ ' + T("크게", "Bigger") + '</button><button type="button" class="mu-close">✕ ' + T("닫기", "Close") + "</button></div>");
            home.appendChild(stage);
            var cb = stage.querySelector(".mu-close"); if (cb) cb.addEventListener("click", function (e) { e.stopPropagation(); close(false); });
            var bb = stage.querySelector(".mu-big-btn"); if (bb) bb.addEventListener("click", function (e) { e.stopPropagation(); big(); });
            var vars = { autoplay: 1, playsinline: 1, rel: 0, controls: 1, start: auto ? START_SEC : 0 };
            if (auto) { vars.mute = 1; vars.end = START_SEC + PLAY_SEC; }
            withYT(function () {
                if (!stage) return;
                player = new YT.Player(stage.querySelector(".mu-slot"), {
                    width: "100%", height: "100%", videoId: it.id, host: "https://www.youtube-nocookie.com", playerVars: vars,
                    events: {
                        onReady: function (e) { if (auto) e.target.mute(); e.target.playVideo(); },
                        onStateChange: function (e) { if (e.data === 0) close(true); },
                        onError: function () {   // 퍼가기 막힌 영상 등 → 다음 곡으로
                            if (auto && i + 1 < items.length && i < 5) play(i + 1, true); else close(true);
                        }
                    }
                });
            });
            if (auto) autoTimer = setTimeout(function () { close(true); }, (PLAY_SEC + 20) * 1000);   // 늦게 열려도 50초 뒤엔 닫기
        }

        bar.querySelector(".mu-play").addEventListener("click", function (e) { e.stopPropagation(); play(cur, false); });
        more.addEventListener("click", function (e) { e.stopPropagation(); setList(list.hidden); });
        list.addEventListener("click", function (e) { var b = e.target.closest("button[data-i]"); if (b) { e.stopPropagation(); play(+b.getAttribute("data-i"), false); } });
        document.addEventListener("click", function (e) { if (!list.hidden && !list.contains(e.target) && !bar.contains(e.target)) setList(false); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!list.hidden) setList(false); else if (stage && stage.classList.contains("mu-big")) unBig(); else if (stage) close(false); } });

        /* 자동 재생: 한 번 방문(탭)에 한 번, 시계 칸이 화면에 절반 넘게 보일 때 */
        function autoStart() {
            var seen = false; try { seen = sessionStorage.getItem(SEEN_KEY) === "1"; } catch (e) { /* 무시 */ }
            if (mobile || seen) { bar.hidden = false; return; }
            var go = function () { try { sessionStorage.setItem(SEEN_KEY, "1"); } catch (e) { /* 무시 */ } play(0, true); };
            if (!("IntersectionObserver" in window)) { go(); return; }
            var io = new IntersectionObserver(function (en2) {
                if (en2[0].intersectionRatio > 0.5) { io.disconnect(); go(); }
            }, { threshold: [0, 0.5, 0.51, 1] });
            io.observe(home);
            bar.hidden = false;
        }
        function got(data) {
            items = (data && data.items || []).filter(function (it) { return it && it.id && it.title; }).slice(0, 30);
            if (!items.length) return;
            cur = 0; label(); fillList(data);
            var later = function () { setTimeout(autoStart, AUTO_DELAY); };
            if (document.readyState === "complete") later(); else window.addEventListener("load", later);
        }
        if (window.__MUSIC_DEMO) got(window.__MUSIC_DEMO);
        else if (MUSIC_URL) fetch(MUSIC_URL, { cache: "no-store" }).then(function (r) { return r.json(); }).then(got).catch(function () { /* 못 받으면 아무것도 안 보임 */ });
    }

    var tries = 0;
    (function wait() { if (boot() || ++tries > 50) return; setTimeout(wait, 200); })();
})();
