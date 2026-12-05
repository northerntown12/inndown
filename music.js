/* =========================================================
   오늘의 유튜브 음악 (2026-12-02 시안) — 홈 왼쪽 위 시계·종이 칸 자리
   - 페이지가 다 열린 뒤(1.2초 뒤) 오늘의 1위 영상을 소리 없이 30초 (시계+종이 칸을 잠깐 덮음, 200px 이상)
   - 끝나면 시계·펜글씨로 돌아가고, 종이 칸 아래쪽 띠 "🎵 오늘의 1위 · 곡 제목 ▶"가 반짝
   - 띠를 누르면 소리 켜고 처음부터 (닫기 ✕), ▾를 누르면 1~30위 목록
   - 자동 재생은 한 번 방문(탭)에 한 번, 화면에 절반 넘게 보일 때만 (유튜브 규칙)
   - 폰: 자동 재생 없음, 띠만. 누르면 영상 열림
   - 2026-12-02 19:4x: 폰에서는 띠가 "fine..."을 가려서 띠를 시계·종이 칸 아래로 뺌
   - 20:0x: 우리 "⤢ 크게" 버튼은 없앰 (사용자 선택) → 크게 보려면 유튜브 플레이어 자체 전체 화면 버튼(⛶, fs:1).
     폰에서는 "✕ 닫기"를 영상 바로 아래 가운데에 (오른쪽 끝에서 가려지던 것)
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
        /* 목록 모양 (12-03 07:5x 되살림 — 12-02 20:0x "크게" 버튼을 지울 때 실수로 같이 지워졌음) */
        ".mu-list{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:60;margin:0;padding:6px;list-style:none;max-height:340px;overflow:auto;" +
        "background:#fffaf0;border:1px solid #e3cfa6;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);text-align:left}" +
        ".mu-list li{display:block;margin:0;padding:0;list-style:none;text-align:left}" +
        ".mu-list li::marker{content:none}" +
        ".mu-list button{display:flex;align-items:center;justify-content:flex-start;gap:7px;width:100%;margin:0;padding:5px 6px;border:0;border-radius:6px;background:none;box-shadow:none;" +
        "text-align:left;cursor:pointer;font:600 12px/1.35 'Segoe UI','Malgun Gothic',sans-serif;color:#3b2412;text-decoration:none}" +
        ".mu-list button:hover,.mu-list button.on{background:#f6e3bf}" +
        ".mu-list b{flex:none;width:18px;text-align:right;color:#b0702a}" +
        ".mu-list span{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}" +
        ".mu-list i{flex:none;margin-left:auto;padding-left:6px;font:600 10px/1.6 'Segoe UI',sans-serif;font-style:normal;color:#a08a6a}" +
        ".mu-list .mu-src{display:block;padding:6px 6px 2px;font:600 10.5px/1.3 'Segoe UI',sans-serif;color:#8a7458;text-align:left}" +
        ".mu-list .mu-src a{color:#8a5a2a}" +
        /* 재생 중에는 뒤쪽 시계·펜글씨 숨김 (폰에서 닫기 줄 사이로 종이가 비치던 것, 12-02 22:59) */
        ".dc-home.mu-open>:not(.mu-stage):not(.mu-list){visibility:hidden}" +
        /* 12-03 PC: 재생 중 영상 바로 위(빈 공간 약 20px)에 반투명 안내 바 — 곡 이름 + ▾ 차트 + ✕ (영상 위에는 안 얹음) */
        ".dc-home.mu-open .mu-list:not(.mu-below){top:calc(max(200px,100%) + 6px)}" +
        ".mu-top{position:absolute;left:0;right:0;top:-27px;height:24px;display:flex;align-items:center;border-radius:999px;overflow:hidden;z-index:2;" +
        "background:rgba(43,26,14,.72);box-shadow:0 1px 4px rgba(0,0,0,.25);font:700 11px/24px 'Segoe UI','Malgun Gothic',sans-serif;color:#fff3c4}" +
        ".mu-top .mu-tt{flex:1 1 auto;min-width:0;padding:0 6px 0 9px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
        ".mu-top button{flex:none;height:24px;min-width:26px;padding:0 7px;border:0;border-left:1px solid rgba(255,243,196,.25);background:none;color:inherit;font:inherit;cursor:pointer}" +
        ".mu-top button:hover{background:rgba(255,255,255,.14)}" +
        ".mu-ctl button{height:20px;padding:0 9px;border:0;border-radius:999px;background:#2b1a0e;color:#fff3c4;font:700 11px/20px 'Segoe UI','Malgun Gothic',sans-serif;cursor:pointer}" +
        /* 폰: 단추를 영상 바로 아래 가운데에 (오른쪽 끝에서 가려지지 않게) */
        ".dc-mobile .dc-home.mu-open{height:222px!important}" +
        ".mu-stage.mu-m{position:absolute;right:auto;height:222px;background:transparent;z-index:50}" +
        ".mu-stage.mu-m iframe{height:200px;bottom:auto;background:#000}" +
        ".mu-stage.mu-m .mu-ctl{top:auto;bottom:0;left:0;right:0;justify-content:center;gap:6px}" +
        /* 12-03 18:1x: 폰 단추 45% 작게 (30px → 17px, 사용자 요청). 아래 빈 줄도 236 → 222px */
        ".mu-stage.mu-m .mu-ctl button{height:17px;padding:0 9px;font-size:7.5px;line-height:17px}" +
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
        var carol = false;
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
            var head = carol ? T("오늘의 캐롤 · ", "Today's carol · ") : T("오늘의 YouTube 음악 · ", "Today's YouTube music · ");
            title.textContent = (cur === 0 ? head : "") + name(it);
            bar.title = it.title + (it.channel ? " — " + it.channel : "") + " (YouTube)";
        }
        function fillList(data) {
            var h = "";
            items.forEach(function (it, i) {
                h += '<li><button type="button" data-i="' + i + '" title="' + esc(it.title + " — " + (it.channel || "")) + '"><b>' + (i + 1) + "</b><span>" + esc(name(it)) + "</span>" +
                    (it.rank ? "<i>" + T("YouTube " + it.rank + "위", "YouTube #" + it.rank) + "</i>" : "") + "</button></li>";
            });
            h += '<li class="mu-src">' + (carol
                ? T("출처: YouTube 캐롤 인기 영상(조회수 기준) · 모든 곡은 공식 뮤직비디오임. 6시간마다(0·6·12·18시) 순서 바뀜(12월 31일까지).<br>재생시 ", "Source: popular YouTube Christmas music videos (by views) · all official music videos · order changes every 6 hours (12 and 6 o'clock, AM/PM, US Eastern time) until Dec 31<br>Playback is subject to the ")
                : T("출처: YouTube 한국 인기 음악 순위 · 모든 곡은 공식 뮤직비디오임. 매일 자정 업데이트.<br>재생시 ", "Source: YouTube popular music chart (US) · all official music videos · updated daily at midnight US Eastern time<br>Playback is subject to the ")) +
                '<a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">' + T("YouTube 약관", "YouTube Terms of Service") + "</a>" + T(" 적용", "") + "</li>";
            list.innerHTML = h;
        }
        function setList(open) {
            list.hidden = !open; more.setAttribute("aria-expanded", open ? "true" : "false");
            more.textContent = open ? "▴" : "▾";
            if (open) [].forEach.call(list.querySelectorAll("button"), function (b) { b.classList.toggle("on", +b.getAttribute("data-i") === cur); });
            armListClose();
        }
        /* 12-03: 순위 목록은 마우스가 목록·띠 밖에 있거나(PC) 손가락이 떨어진 채(폰) 5초 지나면 닫힘 */
        var LIST_CLOSE_MS = 5000, listIn = false, listTimer = null;
        function armListClose() {
            clearTimeout(listTimer);
            if (list.hidden || listIn) return;
            listTimer = setTimeout(function () { if (!list.hidden && !listIn) setList(false); }, LIST_CLOSE_MS);
        }
        var finePtr = !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);   // 폰의 가짜 마우스 무시
        [list, bar].forEach(trackList);
        function trackList(el) {
            if (finePtr) {
                el.addEventListener("mouseenter", function () { listIn = true; clearTimeout(listTimer); });
                el.addEventListener("mouseleave", function () { listIn = false; armListClose(); });
            }
            el.addEventListener("touchstart", function () { listIn = true; clearTimeout(listTimer); }, { passive: true });
            el.addEventListener("touchend", function () { listIn = false; armListClose(); }, { passive: true });
            el.addEventListener("touchcancel", function () { listIn = false; armListClose(); }, { passive: true });
        }
        /* 12-03 폰: "⛶ 전체 화면" 한 번에 — 영상 틀(iframe)을 전체 화면으로 + 가로로 돌리기 (유튜브 ⛶·삼성 도우미가 폰에서 바로 풀리던 것) */
        function goFull() {
            var fr = stage && stage.querySelector("iframe"); if (!fr) return;
            var rq = fr.requestFullscreen || fr.webkitRequestFullscreen || fr.webkitEnterFullscreen;
            if (!rq) return;
            try {
                var pr = rq.call(fr);
                var turn = function () { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () { }); } catch (e) { /* 무시 */ } };
                if (pr && pr.then) pr.then(turn).catch(function () { /* 무시 */ }); else turn();
            } catch (e) { /* 무시 */ }
        }
        document.addEventListener("fullscreenchange", function () {
            if (!document.fullscreenElement) { try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* 무시 */ } }
        });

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
        function placeStage() {
            if (!stage || !stage.classList.contains("mu-m")) return;
            if (document.fullscreenElement || document.webkitFullscreenElement) return;   // 전체 화면 중엔 그대로
            var r = home.getBoundingClientRect();
            if (!r.width) return;   // 시계 칸이 잠깐 안 보이면 그대로
            var op = stage.offsetParent || document.documentElement;
            var pr = op === document.body && getComputedStyle(op).position === "static" ? { left: -window.scrollX, top: -window.scrollY } : op.getBoundingClientRect();
            stage.style.left = Math.round(r.left - pr.left) + "px";
            stage.style.top = Math.round(r.top - pr.top) + "px";
            stage.style.width = Math.round(r.width) + "px";
        }
        window.addEventListener("resize", function () { setTimeout(placeStage, 60); });
        window.addEventListener("orientationchange", function () { setTimeout(placeStage, 300); });
        document.addEventListener("fullscreenchange", function () { setTimeout(placeStage, 300); });
        if (window.ResizeObserver) { try { new ResizeObserver(function () { placeStage(); }).observe(home); } catch (e) { /* 무시 */ } }
        function close(shine) {
            clearTimeout(autoTimer);
            if (player) { try { player.destroy(); } catch (e) { /* 무시 */ } player = null; }
            if (stage) { clearInterval(stage._iv); stage.remove(); stage = null; }
            home.classList.remove("mu-open");
            bar.hidden = false;
            if (shine) { bar.classList.remove("mu-shine"); void bar.offsetWidth; bar.classList.add("mu-shine"); }
        }
        /* 12-03 17:4x: 연속 재생 — 띠·목록으로 직접 틀면 곡이 끝날 때 다음 곡, 마지막 곡 다음엔 1번으로 (닫을 때까지 계속).
           같은 플레이어에서 영상만 바꿔서(loadVideoById) 폰 전체 화면도 그대로 이어지고 소리도 안 끊김. 처음 자동 30초는 그대로 */
        var errRun = 0;
        function nextTrack(isErr) {
            if (!player || !items.length) return;
            errRun = isErr ? errRun + 1 : 0;
            if (errRun >= items.length) { close(true); return; }   // 모든 곡이 안 되면 닫기
            cur = (cur + 1) % items.length;
            label();
            var tt = stage && stage.querySelector(".mu-tt"); if (tt) { tt.textContent = (carol ? "🎄 " : "🎵 ") + title.textContent; tt.title = bar.title; }
            if (!list.hidden) [].forEach.call(list.querySelectorAll("button"), function (b) { b.classList.toggle("on", +b.getAttribute("data-i") === cur); });
            try { player.loadVideoById(items[cur].id); } catch (e) { play(cur, false); }
        }
        function play(i, auto) {
            var it = items[i]; if (!it) return;
            cur = i; label(); setList(false);
            close(false);
            home.classList.add("mu-open");
            stage = document.createElement("div"); stage.className = "mu-stage";
            var ctl;
            if (mobile) {   // 폰: 영상 아래 가운데 — ⛶ 전체 화면 + ✕ 닫기 (안내 바는 원래 영상 아래에 보임)
                ctl = '<div class="mu-ctl"><button type="button" class="mu-fs">⛶ ' + T("전체 화면", "Full screen") + '</button><button type="button" class="mu-close">✕ ' + T("닫기", "Close") + "</button></div>";
            } else {        // PC: 영상 바로 위 반투명 안내 바 (자동 재생 때도)
                ctl = '<div class="mu-top"><span class="mu-tt"></span><button type="button" class="mu-tmore" aria-label="' + T("차트 보기", "Chart") + '">▾</button>' +
                    '<button type="button" class="mu-close" aria-label="' + T("닫기", "Close") + '">✕</button></div>';
            }
            stage.innerHTML = '<div class="mu-slot"></div>' + ctl;
            if (mobile) {
                /* 12-03 08:3x 폰: 영상을 시계 칸 밖(body)에 따로 두고 시계 칸 자리에 맞춰 띄움.
                   폰을 가로로 돌리면 clock.js가 시계 칸을 PC 배치로 옮기는데, 영상이 그 안에 있으면 같이 옮겨져
                   다시 불러오느라 전체 화면이 바로 풀렸음 */
                stage.classList.add("mu-m");
                document.body.appendChild(stage);
                placeStage();
                stage._iv = setInterval(placeStage, 800);   // 위쪽 그림이 늦게 열려 자리가 밀려도 따라감
            } else {
                home.appendChild(stage);
            }
            var tt = stage.querySelector(".mu-tt"); if (tt) { tt.textContent = (carol ? "🎄 " : "🎵 ") + title.textContent; tt.title = bar.title; }
            var cb = stage.querySelector(".mu-close"); if (cb) cb.addEventListener("click", function (e) { e.stopPropagation(); close(false); });
            var tm = stage.querySelector(".mu-tmore"); if (tm) tm.addEventListener("click", function (e) { e.stopPropagation(); setList(list.hidden); });
            var top = stage.querySelector(".mu-top"); if (top) trackList(top);
            var fb = stage.querySelector(".mu-fs"); if (fb) fb.addEventListener("click", function (e) { e.stopPropagation(); goFull(); });
            var vars = { autoplay: 1, playsinline: 1, rel: 0, controls: 1, fs: 1, start: auto ? START_SEC : 0 };   // fs:1 = 유튜브 전체 화면 버튼
            if (auto) { vars.mute = 1; vars.end = START_SEC + PLAY_SEC; }
            withYT(function () {
                if (!stage) return;
                /* 20:1x: 유튜브 API가 만드는 틀에는 allow에 "fullscreen"이 없어서 삼성 인터넷 등에서 전체 화면(⛶)이
                   가로로 됐다가 바로 돌아옴 → 틀을 직접 만들어 allow="…; fullscreen" + allowfullscreen 넣고 API에 붙임 */
                var q = [];
                vars.enablejsapi = 1; vars.origin = location.origin;
                for (var k in vars) q.push(k + "=" + encodeURIComponent(vars[k]));
                var fr = document.createElement("iframe");
                fr.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen");
                fr.setAttribute("allowfullscreen", "");
                fr.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
                fr.setAttribute("title", it.title);
                fr.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(it.id) + "?" + q.join("&");
                var slot = stage.querySelector(".mu-slot");
                slot.parentNode.replaceChild(fr, slot);
                player = new YT.Player(fr, {
                    events: {
                        onReady: function (e) { if (auto) e.target.mute(); e.target.playVideo(); },
                        onStateChange: function (e) {
                            if (e.data === 1) errRun = 0;
                            if (e.data === 0) { if (auto) close(true); else nextTrack(false); }   // 12-03: 직접 들을 땐 끝나면 다음 곡 (연속 재생)
                        },
                        onError: function () {   // 퍼가기 막힌 영상 등 → 다음 곡으로
                            if (auto) { if (i + 1 < items.length && i < 5) play(i + 1, true); else close(true); }
                            else nextTrack(true);
                        }
                    }
                });
            });
            if (auto) autoTimer = setTimeout(function () { close(true); }, (PLAY_SEC + 20) * 1000);   // 늦게 열려도 50초 뒤엔 닫기
        }

        bar.querySelector(".mu-play").addEventListener("click", function (e) { e.stopPropagation(); play(cur, false); });
        more.addEventListener("click", function (e) { e.stopPropagation(); setList(list.hidden); });
        list.addEventListener("click", function (e) { var b = e.target.closest("button[data-i]"); if (b) { e.stopPropagation(); play(+b.getAttribute("data-i"), false); } });
        document.addEventListener("click", function (e) { if (!list.hidden && !list.contains(e.target) && !bar.contains(e.target) && !(stage && stage.contains(e.target))) setList(false); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!list.hidden) setList(false); else if (stage) close(false); } });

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
            carol = data.mode === "carol";   // 12월: 오늘의 캐롤 (12-03)
            var ic = bar.querySelector('.mu-play span[aria-hidden]'); if (ic) ic.textContent = carol ? "🎄" : "🎵";
            cur = 0; label(); fillList(data);
            var later = function () { setTimeout(autoStart, AUTO_DELAY); };
            if (document.readyState === "complete") later(); else window.addEventListener("load", later);
        }
        if (window.__MUSIC_DEMO) got(window.__MUSIC_DEMO);
        /* 12-03: 영문 홈은 ?geo=US (미국, 12월엔 영어 캐롤) */
        else if (MUSIC_URL) fetch(MUSIC_URL + (en ? "?geo=US" : ""), { cache: "no-store" }).then(function (r) { return r.json(); }).then(got).catch(function () { /* 못 받으면 아무것도 안 보임 */ });
    }

    var tries = 0;
    (function wait() { if (boot() || ++tries > 50) return; setTimeout(wait, 200); })();
})();
