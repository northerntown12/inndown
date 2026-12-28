/* =========================================================
   지금 뜨는 검색어 (2026-11-29) — 홈 뉴스 줄 바로 위 한 줄
   - 목록: Google 트렌드 "실시간 인기"(한국), Cloudflare Worker(worker-trends.js)가 받아 줌
   - 검색어 글자를 누르면 구글 검색, 옆의 작은 N은 네이버 검색 (새 탭)
   - 3초마다 다음 검색어로 굴러감, ▾(또는 PC에서 마우스 올리기)로 1~10위 펼치기
   - 10분마다 다시 받음. 못 받으면 줄 전체를 숨김(TRENDS_URL이 비어 있어도 숨김)
   - 2026-11-29 영문 홈: 미국(US) 기본 + [US | KR] 단추로 한국, 고른 것 기억 trendGeo.v1.
     영문 홈은 N(네이버) 단추 없이 글자 = 구글 검색만. 한국어 홈은 예전 그대로(한국만)
   - 2026-11-30: 08:23에서 멈춘 일 → 탭이 뒤에 있거나 PC가 잠들면 브라우저가 10분 타이머를 멈춰서
     다시 돌아와도 옛 목록이 남던 것. 이제 1분마다 "마지막으로 받은 지 10분 넘었나" 확인하고,
     탭으로 돌아오거나·창을 누르거나·인터넷이 다시 연결되면 바로 확인. 못 받으면 1분 뒤 다시,
     응답이 15초 넘게 없으면 끊고 다시 시도
   - 2026-11-30 16:45: 보이는 시각(서버가 구글에서 받은 시각)이 20분 가까이 늦을 수 있던 것 → 목록 시각이 10분 20초 지나면
     (단, 마지막으로 받은 지 2분은 지나야) 다시 받기. 그래서 보이는 시각이 대개 11~12분 안쪽
   - 2026-12-01: 한국어 홈에도 [KR | US] 단추. KR(왼쪽)이 기본, 오른쪽 US(파란 바탕·흰 글씨)를 누르면
     미국 검색어를 보여 주고 BACK_MS(5초) 뒤 저절로 한국으로 돌아옴 (US 단추 아래 줄어드는 막대).
     한국어 홈은 고른 나라를 기억하지 않음. 받은 목록은 나라별로 잠시 보관해서 돌아올 때 바로 보임
   - 2026-12-02: ① 펼친 1~10위는 마우스가 줄 밖에 있거나(PC) 손가락이 떨어져 있으면(폰) 10초 뒤 저절로 닫힘 (CLOSE_MS)
     ② 영문 홈도 한국어 홈처럼: 기본 US, KR을 누르면 한국 검색어를 10초 보여 주고 저절로 US로 (고른 나라 기억 안 함)
   - 2026-12-06: 한국어 홈 [KR | US/JP] — 오른쪽 단추 글자가 10초마다(ROTATE_MS, 처음 1분→15:10 10초) US ↔ JP로 위아래로 굴러가며 바뀜.
     보이는 나라를 누르면 그 나라 검색어 10초 → 한국으로 (해외를 보는 동안은 글자 안 바뀜, 돌아와도 글자 그대로).
     일본 검색어는 Worker가 붙인 한글 번역(ko)을 보여 주고, 마우스를 올리면 일본어 원문. 누르면 원문으로 구글 검색, N 없음.
     영문 홈의 한국 목록은 영어 번역(en)을 보여 주고, 마우스를 올리면 한글 원문. 누르면 한글 원문으로 구글 검색.
     번역이 없으면(AI 미연결·실패) 원문 그대로
   - 2026-12-07: (06:3x에 바뀜) PC에서 KR·US·JP 단추에 마우스를 올리면 그 나라 1~10위가 바로 펼쳐짐.
     한국어 홈에서 미국·일본 1~10위를 펼치면 칸 오른쪽 위에 다른 나라 단추(미국이면 JP, 일본이면 US) → 누르면 그 나라 1~10위
   - 2026-12-07 06:1x: 펼친 칸은 마우스·손가락이 없으면 3초 뒤 닫힘(06:5x 5초로). 보고 있는 나라 단추를 누르면 펼침 ⇄ 닫힘
     (닫혀 있을 때 누르면 다시 펼침, 닫혀도 검색어 칸에는 그 나라 검색어가 하나씩 굴러감)
   - 2026-12-07 06:15: 오른쪽 단추 더블클릭(US ↔ JP) 기능 삭제
   - 2026-12-07 06:3x: 마우스를 올려 저절로 펼치는 건 "급상승"에만. 펼친 채 KR·US/JP를 누르면 펼친 채 그 나라로
   - 2026-12-07 06:5x: 폰에서 "급상승"을 눌러 연 것도 마우스로 연 것과 같게 (한국 목록, KR 눌러도 안 닫힘)
   - 2026-12-07 06:4x: 펼친 칸 가운데 위에 "한국/미국/일본 실시간 검색 순위" 제목
   - 2026-12-07 06:4x: "급상승"으로 저절로 열리면 늘 한국 목록. 그 상태에서 KR을 눌러도 안 닫힘(한 번 더 누르면 닫힘).
     닫혀 있을 때 나라 단추를 누르면 그 나라 1~10위가 펼쳐지고, 같은 단추를 또 누르면 닫힘
   - 2026-12-28 17:35: 마우스를 올려 저절로 펼치던 것 모두 없앰 → "급상승"도 눌러야 1~10위가 뜸
   - 2026-12-28 17:46: 목록이 안 닫히던 네 경우 고침 (마우스를 그대로 둠 → 10초 / 다른 창·영상을 누름 → 5초 / 폰에서 줄이 바뀔 때 손 뗌)
   ========================================================= */
(function () {
    "use strict";

    // ↓ Cloudflare에 Worker를 만든 뒤 주소를 넣기 (비어 있으면 줄이 안 보여요)
    var TRENDS_URL = "https://square-hill-7399.sumerboy.workers.dev/";

    var ROLL_MS = 3000;            // 다음 검색어로 넘어가는 간격
    var BACK_MS = 10000;           // 다른 나라를 누른 뒤 원래 나라로 돌아오기까지 (10초, 12-01 18:00 5초→10초, 12-02 영문 홈도)
    var CLOSE_MS = 5000;           // 펼친 1~10위: 마우스가 밖에 있거나 손가락이 떨어진 채 5초 지나면 닫힘 (12-02 10초, 12-06 16:24 5초, 12-07 06:1x 3초, 06:5x 다시 5초)
    var REFRESH_MS = 10 * 60000;   // 다시 받는 간격 (10분, 2026-11-29 30분→10분)
    var ROTATE_MS = 10000;         // 한국어 홈 오른쪽 단추 글자 US ↔ JP 바뀌는 간격 (10초, 2026-12-06 15:10 1분→10초)

    var bar = document.getElementById("trendBar");
    if (!bar) return;
    var url = window.__TRENDS_URL || TRENDS_URL;
    var demo = window.__TRENDS_DEMO || null;   // 미리 보기용
    if (!url && !demo) return;

    var en = (document.documentElement.lang || "").indexOf("en") === 0;
    function T(ko, e) { return en ? e : ko; }
    var HOME = en ? "US" : "KR";      // 기본 나라 (영문 홈 미국, 한국어 홈 한국)
    var AWAYS = en ? ["KR"] : ["US", "JP"];   // 잠깐 보는 나라 (10초 뒤 HOME으로). 한국어 홈은 1분마다 US ↔ JP
    var awayIdx = 0;
    function away() { return AWAYS[awayIdx % AWAYS.length]; }
    var geo = HOME;                   // 2026-12-02: 영문 홈도 고른 나라를 기억하지 않음 (trendGeo.v1 안 씀)
    function srcUrl() { return "https://trends.google.com/trending?geo=" + geo; }
    var finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function gUrl(q) { return "https://www.google.com/search?q=" + encodeURIComponent(q); }
    /* 2026-12-06 15:2x: 일본 검색어는 일본어 구글(hl=ja, gl=jp)로 → 페이지가 일본어로 표시돼서 크롬·엣지가 "한국어로 번역"을 띄움
       (예전엔 한국어 화면에 일본어 결과가 섞여 브라우저가 번역할 페이지로 알아보지 못함) */
    function gUrlJa(q) { return "https://www.google.com/search?q=" + encodeURIComponent(q) + "&hl=ja&gl=jp&ie=UTF-8"; }
    /* 2026-12-07 18:5x: 한국어 홈의 미국·일본 검색어는 한국어 구글로 (한국어 화면, 한국 지역) */
    /* 2026-12-12: 한국어 홈 나라 단추 글자 KR/US/JP → 한국/미국/일본 */
    function geoName(g) { return en ? g : ({ KR: "한국", US: "미국", JP: "일본" })[g] || g; }
    function gUrlKo(q) { return "https://www.google.com/search?q=" + encodeURIComponent(q) + "&hl=ko&gl=kr"; }
    function nUrl(q) { return "https://search.naver.com/search.naver?query=" + encodeURIComponent(q); }
    /* 2026-12-20: 한국 검색어를 누르면 바로 밑에 네이버 뉴스 상자 (Worker /news, NAVER API HUB 뉴스 검색).
       Worker에 네이버 키가 들어가 있을 때만 켜짐(/news?ping=1). 꺼져 있으면 예전처럼 누르면 구글·N은 네이버 */
    var NEWS_URL = url ? url.replace(/\/?(\?.*)?$/, "") + "/news" : "";
    var newsOn = false;
    function nNewsUrl(q) { return "https://search.naver.com/search.naver?where=news&query=" + encodeURIComponent(q); }
    function newsMode() { return newsOn && !en && geo === "KR"; }
    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    /* 구글이 소문자로 보내는 영어 검색어를 "Ben Stiller", "Palace vs Hull"처럼 (보이는 글자만, 검색은 원래대로)
       2026-11-29 23시: 한국어 홈에도 적용 (사용자 요청). 한글 검색어는 그대로 */
    var SMALL = { vs: 1, "vs.": 1, of: 1, the: 1, and: 1, "in": 1, at: 1, a: 1, an: 1, to: 1, "for": 1, on: 1, or: 1, by: 1 };
    var UPPER = {};   // 줄임말은 전부 대문자로
    "nfl nba mlb nhl mls ncaa ufc wwe nascar usa us uk fc afc psg fbi cia nasa irs gop ai tv dc nyc sf pga lpga f1 mvp bts kbo kt sk lg ktx srt suv".split(" ").forEach(function (w) { UPPER[w] = 1; });
    /* 방송사·OTT는 원래 쓰는 대소문자 그대로 (2026-11-29 23시 사용자 요청: tvn → tvN).
       "tvn드라마"·"kbs2"처럼 뒤에 한글·숫자가 붙어도 앞부분만 바꿔요. 더하려면 소문자: "원래 글자" */
    var BRAND = {
        tvn: "tvN", mnet: "Mnet", jtbc: "JTBC", kbs: "KBS", mbc: "MBC", sbs: "SBS", ebs: "EBS", ytn: "YTN",
        mbn: "MBN", ocn: "OCN", ena: "ENA", "tv조선": "TV조선", "채널a": "채널A", tving: "TVING", wavve: "wavve",
        netflix: "Netflix", "disney+": "Disney+", jtbc2: "JTBC2", "kbs1": "KBS1", "kbs2": "KBS2", every1: "every1",
        cnn: "CNN", nbc: "NBC", cbs: "CBS", abc: "ABC", espn: "ESPN", hbo: "HBO", mtv: "MTV", bbc: "BBC", cnbc: "CNBC", nhk: "NHK", fox: "Fox", pbs: "PBS", hulu: "Hulu"
    };
    function brand(w) {
        if (BRAND[w]) return BRAND[w];
        for (var key in BRAND) {
            if (w.indexOf(key) === 0 && !/^[a-z]/.test(w.slice(key.length))) return BRAND[key] + w.slice(key.length);
        }
        return null;
    }
    function nice(q) {
        if (/[A-Z]/.test(q) || !/[a-z]/.test(q)) return q;   // 이미 대문자가 있거나 영어가 없으면 그대로
        var ws = q.split(" ");
        return ws.map(function (w, k) {
            var teamA = w === "a" && (k === ws.length - 1 || ws[k + 1] === "vs");   // "pakistan a vs sri lanka a" → A팀
            if (k > 0 && SMALL[w] && !teamA) return w;
            var b = brand(w);
            if (b) return b;
            if (UPPER[w]) return w.toUpperCase();
            return w.charAt(0).toUpperCase() + w.slice(1);
        }).join(" ");
    }
    /* 2026-12-06: 번역 — 일본 목록은 한글(ko), 영문 홈의 한국 목록은 영어(en). 없으면 원문 */
    /* 2026-12-28 17:41 (사용자): 미국 목록에 섞인 한자 검색어("微博" 등 — 미국에 사는 사람들이 중국어로 찾은 것) 빼기.
       한자·일본 글자·러시아·그리스·히브리·아랍·인도·태국 글자가 하나라도 있으면 뺌. 영어·스페인어(ñ, é)·한글은 그대로 */
    var NOT_LATIN = /[\u0370-\u03FF\u0400-\u052F\u0530-\u05FF\u0600-\u06FF\u0750-\u077F\u0900-\u0DFF\u0E00-\u0EFF\u1000-\u109F\u10A0-\u10FF\u1200-\u137F\u1780-\u17FF\u3005-\u3007\u3040-\u30FF\u3100-\u312F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF66-\uFF9F]/;
    function trOf(it) {
        if (geo === "US" && it.ko && NOT_LATIN.test(it.ko)) return "";   // 번역에 다른 나라 글자가 섞였으면("오зем픽") 영어 원문으로
        if ((geo === "JP" || (!en && geo === "US")) && it.ko) return it.ko;   /* 12-12: 한국어 홈 미국 검색어도 한글 번역 (Worker) */
        if (en && geo === "KR" && it.en) return it.en;
        return "";
    }
    function rowHtml(it, i, tag) {
        var tr = nice(trOf(it)), orig = nice(it.q);   // 번역에 남은 영어 소문자도 "SUV 미니밴"처럼 (12-06)
        /* 12-06 15:35: 일본 검색어는 마우스를 올려도 일본어로 안 바뀜 (한글만). 영문 홈의 한국 목록은 그대로 올리면 한글 원문 */
        var word = tr && geo === "JP" ? '<span class="tr-word">' + esc(tr) + "</span>"
            : tr
            ? '<span class="tr-word tr-has-orig"><span class="tr-tr">' + esc(tr) + '</span><span class="tr-orig" lang="' + (geo === "JP" ? "ja" : geo === "US" ? "en" : "ko") + '">' + esc(orig) + "</span></span>"
            : '<span class="tr-word">' + esc(orig) + "</span>";
        var tip = geo === "JP" ? "구글에서 검색: " + (tr || orig)
                : !en && geo === "US" ? "구글에서 검색: " + (tr || orig) + (tr ? " (영어 원문: " + orig + ")" : "")
                : tr ? ("Korean: " + orig + " (search Google in Korean)")
                     : newsMode() ? "누르면 관련 뉴스 (네이버): " + orig
                     : T("구글에서 검색: ", "Search Google: ") + orig;
        return "<" + tag + ' class="tr-item">' +
            '<a class="tr-q" href="' + (geo === "JP" || (!en && geo === "US") ? gUrlKo(tr || orig) : gUrl(orig))   /* 12-12: 미국도 한글 번역어로 한국어 구글 (번역 없으면 원문) */   /* 12-07 18:5x: 한국어 홈의 일본 검색어는 한글 번역어로, 미국 검색어는 원문으로 한국어 구글 (18:2x 일본 구글 방식은 번거로워서 되돌림) */ + '" target="_blank" rel="noopener noreferrer" title="' + esc(tip) + '"' + (newsMode() ? ' data-q="' + esc(it.q) + '" aria-expanded="false"' : "") + '>' +
            '<b class="tr-rank">' + (i + 1) + "</b>" + word + "</a>" +
            (en || geo !== "KR" || newsMode() ? "" : '<a class="tr-n" href="' + nUrl(nice(it.q)) + '" target="_blank" rel="noopener noreferrer" title="' + esc("네이버에서 검색: " + nice(it.q)) + '" aria-label="' + esc("네이버에서 검색: " + nice(it.q)) + '">N</a>') +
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
        (en ? '<span class="tr-geo" role="group" aria-label="Country"><button type="button" data-geo="US">US</button><button type="button" data-geo="KR">KR</button></span>'
            : '<span class="tr-geo tr-geo-ko" role="group" aria-label="나라"><button type="button" data-geo="KR">한국</button>' +
              '<button type="button" class="tr-away" data-geo="US"><span class="tr-away-win" aria-hidden="true"><span class="tr-away-list"><span>미국</span><span>일본</span><span>미국</span></span></span><span class="tr-sr">미국</span></button></span>') +
        '<a class="tr-src" href="https://trends.google.com/trending?geo=KR" target="_blank" rel="noopener noreferrer" title="Data source: Google Trends"><span class="tr-time"></span><span class="tr-by">Google<span class="tr-by2"> ' + T("트렌드", "Trends") + "</span></span></a>" +
        '<button type="button" class="tr-more" aria-expanded="false" aria-controls="trendPanel" aria-label="' + T("1~10위 펼치기", "Show top 10") + '">▾</button>' +
        '<div class="tr-panel" id="trendPanel" hidden>' +
            /* 2026-12-01 18:24: 폰에서 🔥(급상승)을 누르면 펼친 칸 맨 위에 안내 (PC에서는 안 보임, news.css .tr-head) */
            '<p class="tr-head"><span class="tr-head-t">🔥 ' + T("실시간 급상승 검색어", "Trending searches now") + '</span><span class="tr-head-geo"></span>' +
            '<a class="tr-head-by" href="https://trends.google.com/trending?geo=KR" target="_blank" rel="noopener noreferrer">Google Trends</a></p>' +
            '<p class="tr-title" aria-live="polite"></p>' +   /* 12-07 06:4x: 칸 가운데 위 "한국 실시간 검색 순위" */
            (en ? "" : '<button type="button" class="tr-swap" hidden></button>') +   /* 12-07: 미국 칸이면 JP, 일본 칸이면 US */
            '<ol class="tr-top"></ol>' +
            '<p class="tr-note"><span class="tr-note-t"></span>' +
            ' · <a class="tr-src2" href="https://trends.google.com/trending?geo=KR" target="_blank" rel="noopener noreferrer">Data source: Google Trends</a></p>' +
        "</div>";

    var list = bar.querySelector(".tr-list");
    var top = bar.querySelector(".tr-top");
    var panel = bar.querySelector(".tr-panel");
    var btnMore = bar.querySelector(".tr-more");
    var btnLabel = bar.querySelector(".tr-label");
    var elTime = bar.querySelector(".tr-time");
    var geoBox = bar.querySelector(".tr-geo");
    var swapBtn = bar.querySelector(".tr-swap");

    /* 영문 홈: 미국 ⇄ 한국 */
    function syncGeo() {
        bar.querySelector(".tr-src").href = srcUrl();
        bar.querySelector(".tr-src2").href = srcUrl();
        bar.querySelector(".tr-head-by").href = srcUrl();
        if (!geoBox) return;
        geoBox.querySelectorAll("button").forEach(function (b) {
            var g = b.getAttribute("data-geo");
            var on = g === geo;
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
            b.title = en ? (g === "US" ? "Trending in the US" : "Trending in Korea (back to US in 10 s)")
                         : (g === "US" ? "미국 검색어 보기 (10초 뒤 한국으로)" : g === "JP" ? "일본 검색어 보기 (한글 번역, 10초 뒤 한국으로)" : "한국 검색어");
        });
        if (!en) geoBox.classList.toggle("tr-us-now", geo !== HOME);
        if (swapBtn) {   /* 12-07: 펼친 칸 오른쪽 위 — 미국을 보면 JP, 일본을 보면 US */
            var other = geo === "US" ? "JP" : geo === "JP" ? "US" : "";
            swapBtn.hidden = !other;
            panel.classList.toggle("tr-has-swap", !!other);
            if (other) {
                swapBtn.setAttribute("data-geo", other);
                swapBtn.textContent = geoName(other);
                swapBtn.title = other === "JP" ? "일본 검색어 전체 보기" : "미국 검색어 전체 보기";
                swapBtn.setAttribute("aria-label", swapBtn.title);
            }
        }
    }
    /* 2026-12-06 한국어 홈: 오른쪽 단추 글자 1분마다 US → JP → US … (위로 굴러감). 해외를 보는 동안은 안 바뀜 */
    var awayBtn = geoBox ? geoBox.querySelector(en ? 'button[data-geo="KR"]' : ".tr-away") : null;
    var awayList = geoBox ? geoBox.querySelector(".tr-away-list") : null;
    function setAwayPos(anim) {
        if (!awayList) return;
        awayList.style.transition = anim && !reduce ? "transform 0.45s cubic-bezier(0.4, 0, 0.2, 1)" : "none";
        awayList.style.transform = "translateY(" + (-(awayIdx % 3) * 100 / 3) + "%)";
    }
    function rotateAway(force) {
        if (en || !awayBtn || (geo !== HOME && !force)) return;
        awayIdx = (awayIdx + 1) % 3;                // 0 US, 1 JP, 2 US(복제) → 0으로 순간 이동
        setAwayPos(true);
        if (awayIdx === 2) setTimeout(function () { awayIdx = 0; setAwayPos(false); }, reduce ? 0 : 480);
        var g = away();
        awayBtn.setAttribute("data-geo", g);
        awayBtn.querySelector(".tr-sr").textContent = geoName(g);
        syncGeo();
    }
    var rotTimer = en ? null : setInterval(rotateAway, ROTATE_MS);
    var pendingClose = null;   // 1~10위를 펼친 채 US/JP를 한 번 눌렀을 때 곧 닫힐 예정 (더블클릭이면 취소)
    /* 2026-12-06 15:2x: 오른쪽 단추를 더블클릭하면 US ↔ JP를 바로 바꾸고 그 나라 검색어를 보여 줌 (10초 뒤 한국으로).
       (첫 클릭에 잠깐 원래 나라가 보였다가 바로 바뀜) 바꾼 뒤 10초 주기는 처음부터 다시 */
    function swapAway() {
        clearTimeout(pendingClose);   // 펼친 1~10위는 닫지 않고 그대로 → 바뀐 나라 1~10위가 보임
        rotateAway(true);
        clearInterval(rotTimer); rotTimer = setInterval(rotateAway, ROTATE_MS);
        if (panel.hidden) paused = false;
        geo = away(); syncGeo();
        if (cache[geo] && Date.now() - cache[geo].at < REFRESH_MS) show(cache[geo]); else load(true);
    }
    /* 12-07 06:15: 오른쪽 단추 더블클릭으로 US ↔ JP 바꾸기는 삭제 (사용자 요청). 바꾸기는 펼친 칸 오른쪽 위 단추로 */
    /* 12-07: 펼친 미국·일본 칸 오른쪽 위 단추 → 다른 나라 1~10위 (펼친 채, 위 KR|US/JP 단추 글자도 같이 바뀜) */
    if (swapBtn) swapBtn.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        if (geo !== "US" && geo !== "JP") return;
        swapAway();
    });
    /* 다른 나라(한국어 홈 US, 영문 홈 KR)는 10초만 보여 주고 원래 나라로 */
    var backTimer = null;
    function scheduleBack() {
        if (!geoBox || geo === HOME) return;
        clearTimeout(backTimer);
        var b = awayBtn;
        /* 2026-12-01 18:27: ▾로 1~10위를 펼쳐 보는 동안은 10초 제한 없음 (닫으면 그때부터 다시 10초) */
        if (!panel.hidden) { b.classList.remove("tr-count"); return; }
        b.classList.remove("tr-count"); void b.offsetWidth; b.classList.add("tr-count");   // 줄어드는 막대 다시 시작
        backTimer = setTimeout(goHome, BACK_MS);
    }
    function goHome() {
        clearTimeout(backTimer);
        awayBtn.classList.remove("tr-count");
        if (geo === HOME) return;
        geo = HOME; syncGeo();
        if (cache[HOME]) show(cache[HOME]); else load(true);
    }
    /* 2026-12-07 06:4x: 나라 단추 누르기
       - 닫혀 있으면: 그 나라 1~10위를 펼침
       - 펼쳐 있고 다른 나라: 펼친 채 그 나라로
       - 펼쳐 있고 보고 있는 나라: "급상승"을 눌러 연 것이면 닫지 않고 그대로, 그 외(단추·▾로 연 것)는 닫힘 */
    var openBy = "";   // "hover" = "급상승"을 눌러 엶(폰은 굴러가는 검색어도) — KR을 한 번 눌러도 안 닫힘, "btn" = 나라 단추·▾로 엶
    if (geoBox) geoBox.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-geo]");
        if (!b) return;
        e.stopPropagation();
        var g = b.getAttribute("data-geo");
        clearTimeout(pendingClose);
        if (panel.hidden) { switchTo(g); setOpen(true); openBy = "btn"; return; }
        if (g === geo) {
            if (openBy === "hover") { openBy = "btn"; return; }   // "급상승"으로 연 상태에서 누르면 그대로 (한 번 더 누르면 닫힘)
            setOpen(false);
            return;
        }
        switchTo(g);
        openBy = "btn";
    });
    syncGeo();

    var items = [], idx = 0, timer = null, paused = false, shownGeo = null;
    var cache = {};   // 나라별로 마지막에 받은 목록 { data, at }
    function show(c) { render(c.data); }

    /* 2026-12-13: 한국 목록에 가끔 섞이는 다른 나라 말 검색어 빼기
       (구글 트렌드 한국 자료에 한국에 사는 외국인 검색이 섞여요. 예: 인도네시아어 "cuaca besok"(내일 날씨),
        "persija jakarta vs bali united"(인도네시아 축구). 밤처럼 검색량이 적을 때 잘 보여요)
       한글이 들어 있으면 그대로 두고, 한글 없이 아래에 걸리는 것만 뺌 (BTS·NCT 같은 영어 검색어는 남음) */
    var FOREIGN_SCRIPT = /[\u0E00-\u0E7F\u0400-\u04FF\u0600-\u06FF\u0900-\u097F]/;                 // 태국·러시아·아랍·힌디 글자
    var VIET = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;                        // 베트남어 글자
    var FOREIGN_WORDS = /(^|[^a-z])(cuaca|besok|hari ini|jadwal|timnas|berita|harga|emas|persija|persib|persebaya|arema|psis|bola|gempa|jakarta|siaran|langsung|hasil|sholat|libur|gaji|lowongan|ngayon|bukas|panahon|kết quả|thời tiết)([^a-z]|$)/i;
    function foreignInKR(q) {
        if (/[가-힣ㄱ-ㅎ]/.test(q)) return false;
        return FOREIGN_SCRIPT.test(q) || VIET.test(q) || FOREIGN_WORDS.test(q);
    }
    function render(data) {
        var dg = (data && data.geo) || geo;
        items = (data && data.items || []).filter(function (it) { return it && it.q && !(dg === "KR" && foreignInKR(it.q)) && !(dg === "US" && NOT_LATIN.test(it.q)); }).slice(0, 10);
        if (!items.length) { bar.hidden = true; return; }
        var h = "";
        items.forEach(function (it, i) { h += rowHtml(it, i, "li"); });
        h += rowHtml(items[0], 0, "li").replace('class="tr-item"', 'class="tr-item tr-clone" aria-hidden="true"');   // 끊김 없이 돌기용
        list.innerHTML = h;
        list.querySelectorAll(".tr-clone a").forEach(function (a) { a.tabIndex = -1; });
        var t = "";
        items.forEach(function (it, i) { t += rowHtml(it, i, "li"); });
        top.innerHTML = t;
        placeNews();
        elTime.textContent = timeLabel(data.updated) + " " + T("기준 · ", "· ");
        bar.querySelector(".tr-head-geo").textContent = T(timeLabel(data.updated) + " 기준", "Updated " + timeLabel(data.updated));   // 12-07: 나라는 가운데 제목에 있어서 시각만 (폰)
        bar.querySelector(".tr-note-t").innerHTML = noteText(items);
        var gName = geo === "US" ? T("미국", "US") : geo === "JP" ? T("일본", "Japan") : T("한국", "Korea");
        bar.querySelector(".tr-title").innerHTML = '<span class="tr-title-c" data-geo="' + geo + '">' + esc(gName) + "</span> " + T("실시간 검색 순위", "Trending Searches");
        idx = 0;
        shownGeo = geo;
        setPos(false);
        bar.hidden = false;
        start();
        scheduleBack();
    }

    function noteText(list) {
        var hasTr = list.some(function (it) { return !!trOf(it); });
        if (en) return geo === "KR" && hasTr ? "English is machine-translated · Hover to see the Korean original · Tap to search Google in Korean · Updates every 10 minutes"
                                             : "Tap a word to search it on Google · Updates every 10 minutes";
        if (geo === "JP") return (hasTr ? "한글은 자동 번역이에요 · 누르면 한글로 구글에서 검색해요" : "글자를 누르면 구글에서 검색해요") + " · 10분마다 바뀌어요";
        if (geo === "US") return (hasTr ? "한글은 자동 번역이에요 · 마우스를 올리면 영어 원문 · 누르면 한글로 구글에서 검색해요" : "글자를 누르면 구글에서 검색해요") + " · 10분마다 바뀌어요";
        if (newsMode()) return "검색어를 누르면 관련 뉴스가 보여요 · 10분마다 바뀌어요";
        return "글자를 누르면 구글, <b>N</b>을 누르면 네이버에서 검색해요 · 10분마다 바뀌어요";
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
    /* 2026-12-02: 펼친 채 마우스가 밖에 있거나(PC) 손가락이 떨어져 있으면 10초 뒤 닫힘 */
    var pointerIn = false;   // PC 마우스가 줄(펼친 칸 포함) 위에 있음 / 폰 손가락이 닿아 있음
    var autoClose = null, STILL_MS = 10000;
    function armClose() {
        clearTimeout(autoClose);
        if (panel.hidden || newsQ || awayNow) return;   // 12-20: 뉴스 상자를 보는 중·다른 탭에 가 있는 동안엔 저절로 안 닫힘
        if (pointerIn && !finePointer) return;          // 폰: 손가락이 닿아 있는 동안은 안 닫힘
        /* 2026-12-28 17:46: PC 마우스가 줄·목록 위에 있어도 10초(STILL_MS) 동안 안 움직이면 닫힘 (움직이면 다시 10초) */
        autoClose = setTimeout(function () { if (!panel.hidden) setOpen(false); }, pointerIn ? STILL_MS : CLOSE_MS);
    }
    function setOpen(open) {
        clearTimeout(openTimer);   // 마우스를 올려 곧 열리려던 것 취소 (닫은 직후 다시 열리지 않게)
        panel.hidden = !open;
        armClose();
        bar.classList.toggle("tr-open", open);
        btnMore.setAttribute("aria-expanded", open ? "true" : "false");
        btnLabel.setAttribute("aria-expanded", open ? "true" : "false");
        paused = open;
        if (!open && typeof setHot === "function") setHot(null);
        if (!open) closeNews();
        if (geo !== HOME) scheduleBack();   // 펼치면 멈추고, 닫으면 다시 10초
    }
    function toggle() { var o = panel.hidden; setOpen(o); if (o) openBy = "btn"; }
    btnMore.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
    /* 12-07 06:5x: "급상승"을 눌러 열어도(폰) 마우스를 올려 연 것과 같게 — 한국 목록, KR을 눌러도 안 닫힘 */
    btnLabel.addEventListener("click", function (e) {
        e.stopPropagation();
        if (!panel.hidden) { setOpen(false); return; }
        clearTimeout(openTimer);
        switchTo(HOME); setOpen(true); openBy = "hover";
    });
    document.addEventListener("click", function (e) { if (!panel.hidden && !bar.contains(e.target)) setOpen(false); });
    /* 2026-12-12 20:2x: PC — 펼친 1~10위에서 검색어(또는 N)를 눌러 검색 페이지가 새 탭으로 열리면 펼친 목록은 바로 닫힘 */
    if (finePointer) panel.addEventListener("click", function (e) {
        /* 12-20 08:4x: 뉴스 상자 안 기사·"네이버에서 더 보기"·"구글에서 보기"는 눌러도 목록을 닫지 않음 (새 탭에서 보고 돌아오면 그대로) */
        if (!e.target.closest || !e.target.closest("a.tr-q, a.tr-n")) return;
        if (e.target.closest("a.tr-q[data-q]")) return;   // 12-20: 뉴스 상자를 여는 검색어
        setTimeout(function () { if (!panel.hidden) setOpen(false); }, 0);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) { setOpen(false); btnMore.focus(); } });

    if (finePointer) {
        bar.addEventListener("mouseenter", function () {
            pointerIn = true; armClose();
            clearTimeout(closeTimer);
            paused = true;
        });
        ["mousemove", "mousedown", "wheel", "keydown"].forEach(function (t) {
            bar.addEventListener(t, function () { if (pointerIn && !panel.hidden) armClose(); }, { passive: true });
        });
        bar.addEventListener("mouseleave", function () {
            pointerIn = false; armClose();
            clearTimeout(openTimer);
            /* 2026-12-01 18:44: 마우스가 떠나도 펼친 1~10위는 그대로 (닫기: ▾·이름표 다시 누르기, 바깥 누르기, Esc) */
            if (panel.hidden) paused = false;
        });
        /* 2026-12-28 17:35 (사용자): "급상승"에 마우스를 올리면 저절로 펼쳐지던 것 없앰.
           PC에서 1~10위는 눌러야만 열림: "급상승"·나라 단추·▾ (굴러가는 검색어를 누르면 뉴스 상자와 함께).
           저절로 열린 목록을 검색어 위를 지날 때 0.7초 뒤 닫던 코드(12-20)도 같이 없앰 — 눌러서 연 목록이 지나가다 닫히지 않게 */
    } else {
        /* 2026-12-12 18:3x: 폰(손가락) — 굴러가는 검색어를 누르면 바로 검색 페이지로 가지 않고 1~10위를 펼침.
           펼친 뒤 목록의 검색어를 누르면 그때 검색 페이지로 */
        var rollT = bar.querySelector(".tr-roll");
        if (rollT) rollT.addEventListener("click", function (e) {
            if (!panel.hidden) return;
            e.preventDefault(); e.stopPropagation();
            setOpen(true); openBy = "hover";
        }, true);
    }
    function switchTo(g) {
        if (!g || g === geo) return;
        clearTimeout(pendingClose);
        closeNews();
        if (g === HOME) { goHome(); return; }
        geo = g; syncGeo();
        if (cache[geo] && Date.now() - cache[geo].at < REFRESH_MS) show(cache[geo]); else load(true);
    }
    /* 2026-12-01 18:44: 폰에서 1~10위 위를 손가락으로 누르거나 밀면 그 줄에 살구색 막대가 따라다님
       (PC는 마우스 :hover로 이미 따라다님). 손을 떼도 마지막 줄은 칠해 둠, 닫으면 지움 */
    var hotRow = null;
    function setHot(row) {
        if (row === hotRow) return;
        if (hotRow) hotRow.classList.remove("tr-hot");
        hotRow = row;
        if (row) row.classList.add("tr-hot");
    }
    function hotAt(e) {
        var t = e.touches && e.touches[0]; if (!t) return;
        var el = document.elementFromPoint(t.clientX, t.clientY);
        var row = el && el.closest ? el.closest(".tr-top .tr-item") : null;
        if (row) setHot(row);
    }
    panel.addEventListener("touchstart", hotAt, { passive: true });
    panel.addEventListener("touchmove", hotAt, { passive: true });
    /* 폰: 줄·펼친 칸에 손가락이 닿아 있는 동안은 안 닫힘, 떼면 그때부터 10초 */
    bar.addEventListener("touchstart", function (e) {
        pointerIn = true; clearTimeout(autoClose);
        /* 2026-12-28 17:46: 손가락이 닿은 줄이 새 목록이 와서 사라지면 "뗌"이 bar까지 안 올라와 계속 열려 있던 것 → 닿은 곳에서 직접 들음 */
        if (e.target && !e.target.__trOff) {
            e.target.__trOff = 1;
            e.target.addEventListener("touchend", touchOff, { passive: true });
            e.target.addEventListener("touchcancel", touchOff, { passive: true });
        }
    }, { passive: true });
    function touchOff() { pointerIn = false; armClose(); }
    bar.addEventListener("touchend", touchOff, { passive: true });
    bar.addEventListener("touchcancel", touchOff, { passive: true });

    // 키보드로 굴러가는 칸에 들어오면 멈추기
    /* 2026-12-01: 폰에서 KR·US 단추를 누르면 단추에 초점이 남아 굴러가기가 멈춰 있던 것 → 단추는 빼고 검색어에 들어올 때만 멈춤 */
    bar.addEventListener("focusin", function (e) { if (!e.target.closest(".tr-geo")) paused = true; });
    bar.addEventListener("focusout", function () { if (panel.hidden) paused = false; });
    document.addEventListener("visibilitychange", function () {
        if (document.hidden) { clearInterval(timer); return; }
        if (items.length) start();
        checkFresh();   // 돌아오면 바로 "오래됐나" 확인
    });

    /* ---------- 네이버 뉴스 상자 (2026-12-20) ----------
       - 펼친 1~10위에서 한국 검색어를 누르면: PC는 목록 아래, 폰은 누른 줄 바로 밑에 기사 5개
       - PC 굴러가는 줄의 검색어를 누르면 1~10위를 펼치고 그 검색어 뉴스
       - 같은 검색어를 다시 누르면 닫힘. 기사·단추를 누르면 새 탭
       - 네이버 약관: "네이버 뉴스 검색 결과" 표시, 순서 그대로, 상자 안에 다른 내용·광고 넣지 않음 */
    var newsQ = "", newsSeq = 0, newsCache = {};
    var NEWS_KEEP_MS = 10 * 60000;
    var phoneMq = window.matchMedia ? window.matchMedia("screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)") : null;
    var newsBox = document.createElement("div");
    newsBox.className = "tr-news";
    newsBox.setAttribute("aria-live", "polite");
    var newsLi = document.createElement("li");
    newsLi.className = "tr-news-li";
    var PRESS = {
        "yna.co.kr": "연합뉴스", "yonhapnewstv.co.kr": "연합뉴스TV", "chosun.com": "조선일보", "joongang.co.kr": "중앙일보", "donga.com": "동아일보",
        "hani.co.kr": "한겨레", "khan.co.kr": "경향신문", "hankookilbo.com": "한국일보", "kmib.co.kr": "국민일보", "seoul.co.kr": "서울신문",
        "segye.com": "세계일보", "munhwa.com": "문화일보", "mk.co.kr": "매일경제", "hankyung.com": "한국경제", "sedaily.com": "서울경제",
        "mt.co.kr": "머니투데이", "edaily.co.kr": "이데일리", "asiae.co.kr": "아시아경제", "fnnews.com": "파이낸셜뉴스", "heraldcorp.com": "헤럴드경제",
        "news1.kr": "뉴스1", "newsis.com": "뉴시스", "nocutnews.co.kr": "노컷뉴스", "ohmynews.com": "오마이뉴스", "pressian.com": "프레시안",
        "kbs.co.kr": "KBS", "imbc.com": "MBC", "sbs.co.kr": "SBS", "jtbc.co.kr": "JTBC", "ytn.co.kr": "YTN", "mbn.co.kr": "MBN",
        "ichannela.com": "채널A", "tvchosun.com": "TV조선", "etnews.com": "전자신문", "zdnet.co.kr": "지디넷코리아", "dt.co.kr": "디지털타임스",
        "inews24.com": "아이뉴스24", "bloter.net": "블로터", "sportschosun.com": "스포츠조선", "osen.co.kr": "OSEN", "xportsnews.com": "엑스포츠뉴스",
        "starnewskorea.com": "스타뉴스", "sportsseoul.com": "스포츠서울", "spotvnews.co.kr": "스포티비뉴스", "mydaily.co.kr": "마이데일리",
        "newsen.com": "뉴스엔", "tenasia.co.kr": "텐아시아", "isplus.com": "일간스포츠", "sports.khan.co.kr": "스포츠경향", "dispatch.co.kr": "디스패치"
    };
    function pressOf(host) {
        if (!host) return "";
        if (/(^|\.)naver\.com$/.test(host)) return "네이버 뉴스";
        for (var h = host; h.indexOf(".") > 0; h = h.slice(h.indexOf(".") + 1)) { if (PRESS[h]) return PRESS[h]; }
        return host;
    }
    function agoText(iso) {
        var t = Date.parse(iso); if (isNaN(t)) return "";
        var m = Math.floor((Date.now() - t) / 60000);
        if (m < 1) return "방금";
        if (m < 60) return m + "분 전";
        if (m < 1440) return Math.floor(m / 60) + "시간 전";
        var d = new Date(t);
        return Math.floor(m / 1440) < 7 ? Math.floor(m / 1440) + "일 전" : (d.getMonth() + 1) + "월 " + d.getDate() + "일";
    }
    function newsBtns(q) {
        return '<p class="tr-nw-btns"><a class="tr-nw-btn" href="' + nNewsUrl(q) + '" target="_blank" rel="noopener noreferrer">네이버에서 더 보기</a>' +
            '<a class="tr-nw-btn" href="' + gUrl(q) + '" target="_blank" rel="noopener noreferrer">구글에서 보기</a></p>';
    }
    function newsHead(q) {
        return '<p class="tr-nw-head"><span class="tr-nw-src">네이버 뉴스 검색 결과</span><span class="tr-nw-q">\'' + esc(q) + '\'</span>' +
            '<button type="button" class="tr-nw-x" aria-label="뉴스 닫기">✕</button></p>';
    }
    function drawNews(q, data, err) {
        var h = newsHead(q);
        if (err) h += '<p class="tr-nw-msg">지금은 기사를 불러오지 못했어요. 아래 단추로 볼 수 있어요.</p>';
        else if (!data.items || !data.items.length) h += '<p class="tr-nw-msg">관련 기사를 찾지 못했어요.</p>';
        else {
            h += '<ul class="tr-nw-list">';
            data.items.forEach(function (it) {
                var meta = [pressOf(it.host), agoText(it.date)].filter(Boolean).join(" · ");
                h += '<li><a class="tr-nw-a" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' +
                    '<span class="tr-nw-t">' + esc(it.title) + '</span>' + (meta ? '<span class="tr-nw-m">' + esc(meta) + "</span>" : "") + "</a></li>";
            });
            h += "</ul>";
        }
        newsBox.innerHTML = h + newsBtns(q);
    }
    function rowOf(q) {
        var rows = top.querySelectorAll("a.tr-q[data-q]");
        for (var i = 0; i < rows.length; i++) if (rows[i].getAttribute("data-q") === q) return rows[i];
        return null;
    }
    function placeNews() {
        if (!newsBox) return;
        top.querySelectorAll(".tr-sel").forEach(function (r) { r.classList.remove("tr-sel"); });
        top.querySelectorAll("a.tr-q[aria-expanded]").forEach(function (a) { a.setAttribute("aria-expanded", "false"); });
        if (!newsQ) return;
        var a = newsMode() ? rowOf(newsQ) : null;
        if (!a) { closeNews(); return; }
        var li = a.closest(".tr-item");
        li.classList.add("tr-sel");
        a.setAttribute("aria-expanded", "true");
        if (phoneMq && phoneMq.matches) {
            newsLi.appendChild(newsBox);
            li.parentNode.insertBefore(newsLi, li.nextSibling);
        } else {
            if (newsLi.parentNode) newsLi.parentNode.removeChild(newsLi);
            top.parentNode.insertBefore(newsBox, top.nextSibling);
        }
        panel.classList.add("tr-has-news");
    }
    /* 12-20 08:0x: 뉴스 상자가 열린 채 10초 동안 아무 움직임(마우스 움직임·누름·휠·터치·키)이 없으면 1~10위와 함께 닫힘 */
    var NEWS_IDLE_MS = 10000, newsIdle = null;
    function armNewsIdle(ms) {
        clearTimeout(newsIdle);
        if (!newsQ) return;
        newsIdle = setTimeout(function () { if (newsQ) setOpen(false); }, ms || NEWS_IDLE_MS);
    }
    /* 12-20 08:4x: 기사를 새 탭·새 창으로 보러 간 동안(이 페이지가 숨겨지거나 창에서 초점이 빠진 동안)은 저절로 닫히지 않음.
       돌아오면 적어도 5초(BACK_KEEP_MS)는 목록·뉴스 상자가 그대로, 그동안 움직이면 다시 10초 */
    var BACK_KEEP_MS = 5000, awayNow = false;
    function goneAway() {
        if (panel.hidden) return;
        awayNow = true; clearTimeout(newsIdle); clearTimeout(autoClose);
    }
    function cameBack() {
        if (!awayNow) return;
        awayNow = false;
        if (!finePointer) pointerIn = false;   // 폰: 다른 앱에 다녀오면 손가락은 떨어진 것
        if (panel.hidden) return;
        if (newsQ) armNewsIdle(BACK_KEEP_MS);
        else armClose();   // 5초 (마우스가 위에 있으면 10초)
    }
    document.addEventListener("visibilitychange", function () { if (document.hidden) goneAway(); else cameBack(); });
    /* 2026-12-28 17:46: 창에서 초점만 빠진 것(다른 프로그램 창 누름)은 뉴스 상자가 열려 있을 때만 "보러 간 것"으로 봄.
       페이지 안 유튜브 영상을 눌러도 초점이 빠지는데, 그건 간 것이 아님 */
    window.addEventListener("blur", function () {
        if (!newsQ) return;
        setTimeout(function () {
            var a = document.activeElement;
            if (newsQ && !document.hidden && !(a && a.tagName === "IFRAME")) goneAway();
        }, 0);
    });
    window.addEventListener("focus", cameBack);
    ["mousemove", "mousedown", "wheel", "touchstart", "keydown", "focusin"].forEach(function (t) {
        bar.addEventListener(t, function () { if (newsQ) armNewsIdle(); }, { passive: true });
    });
    function closeNews() {
        clearTimeout(newsIdle);
        if (!newsBox || (!newsQ && !newsBox.parentNode)) return;
        newsQ = ""; newsSeq++;
        if (newsBox.parentNode) newsBox.parentNode.removeChild(newsBox);
        if (newsLi.parentNode) newsLi.parentNode.removeChild(newsLi);
        panel.classList.remove("tr-has-news");
        top.querySelectorAll(".tr-sel").forEach(function (r) { r.classList.remove("tr-sel"); });
        top.querySelectorAll("a.tr-q[aria-expanded]").forEach(function (a) { a.setAttribute("aria-expanded", "false"); });
        armClose();
    }
    function openNews(q) {
        if (newsQ === q) { closeNews(); return; }
        newsQ = q;
        var my = ++newsSeq;
        var c = newsCache[q];
        if (c && Date.now() - c.at < NEWS_KEEP_MS) drawNews(q, c.data, false);
        else {
            newsBox.innerHTML = newsHead(q) + '<p class="tr-nw-msg">기사를 불러오는 중…</p>';
            fetch(NEWS_URL + "?q=" + encodeURIComponent(q))
                .then(function (r) { return r.json().then(function (d) { if (!r.ok || !d || d.kind !== "news") throw new Error(r.status); return d; }); })
                .then(function (d) { newsCache[q] = { data: d, at: Date.now() }; if (my === newsSeq) drawNews(q, d, false); })
                .catch(function () { if (my === newsSeq) drawNews(q, null, true); });
        }
        placeNews();
        clearTimeout(autoClose);
        armNewsIdle();
    }
    newsBox.addEventListener("click", function (e) {
        if (e.target.closest(".tr-nw-x")) { e.stopPropagation(); var q = newsQ; closeNews(); var a = rowOf(q); if (a) a.focus(); }
    });
    /* 검색어 누르기: 뉴스 상자 (폰의 굴러가는 줄은 위 코드가 먼저 1~10위를 펼침) */
    bar.addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest("a.tr-q[data-q]");
        if (!a || !newsMode()) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;   // 새 탭으로 열기는 예전처럼 구글
        e.preventDefault();
        var q = a.getAttribute("data-q");
        if (a.closest(".tr-roll")) {   // PC 굴러가는 줄
            e.stopPropagation();
            if (panel.hidden) { setOpen(true); openBy = "btn"; }
            newsQ = ""; openNews(q);
            return;
        }
        openNews(q);
    });
    if (phoneMq && phoneMq.addEventListener) phoneMq.addEventListener("change", function () { if (newsQ) placeNews(); });
    if (NEWS_URL && !en && !demo) {
        fetch(NEWS_URL + "?ping=1")
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d || d.kind !== "news-ping" || !d.news) return;
                newsOn = true;
                if (cache[geo] && geo === "KR") render(cache[geo].data);
            })
            .catch(function () { /* 예전처럼 */ });
    }
    if (window.__TRENDS_NEWS_DEMO) { newsOn = true; NEWS_URL = window.__TRENDS_NEWS_DEMO; }

    /* ---------- 받아 오기 ---------- */
    var RETRY_MS = 60000;    // 못 받았을 때 다시 시도 간격 (1분)
    var TIMEOUT_MS = 15000;  // 응답을 기다리는 최대 시간
    var lastOk = 0, lastTry = 0, loading = false, seq = 0, curCtrl = null;
    var dataAt = 0;                 // 지금 보이는 목록의 시각 (서버가 구글에서 받은 때)
    var DATA_GRACE = 20000;         // 목록 시각 + 10분 + 20초가 지나면 다시 받기
    var MIN_GAP_MS = 2 * 60000;     // 그래도 받은 지 2분은 지나야 (서버가 새로 못 받는 중이거나 PC 시계가 틀려도 너무 자주 묻지 않게)

    function load(force) {
        if (demo) { render(demo[geo] || demo); return; }
        if (loading && !force) return;
        if (curCtrl) { try { curCtrl.abort(); } catch (e) { /* 무시 */ } }
        var my = ++seq, reqGeo = geo;
        loading = true;
        lastTry = Date.now();
        var ctrl = curCtrl = window.AbortController ? new AbortController() : null;
        var tm = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
        fetch(url + (geo !== "KR" ? (url.indexOf("?") < 0 ? "?" : "&") + "geo=" + geo : ""), ctrl ? { cache: "no-store", signal: ctrl.signal } : { cache: "no-store" })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (data) {
                clearTimeout(tm);
                if (my !== seq) return;          // 더 새 요청이 있으면 버림
                loading = false; curCtrl = null;
                cache[reqGeo] = { data: data, at: Date.now() };
                if (reqGeo === HOME) {   // 잠깐 보는 다른 나라 목록은 "새로 받을 때" 계산에 안 넣음
                    lastOk = Date.now();
                    var t = data && data.updated ? Date.parse(data.updated) : NaN;
                    dataAt = isNaN(t) ? lastOk : t;
                }
                if (reqGeo !== geo) return;   // 그사이 나라가 바뀜 (보관만)
                render(data);
            })
            .catch(function () {
                clearTimeout(tm);
                if (my !== seq) return;
                loading = false; curCtrl = null;
                if (!items.length) { bar.hidden = true; return; }
                if (reqGeo !== HOME) { if (geo === reqGeo) goHome(); return; }   // 다른 나라 목록을 못 받으면 바로 원래 나라로
                if (shownGeo !== geo) {   // 나라를 바꿨는데 못 받음 → 예전 나라 목록 대신 안내
                    clearInterval(timer); idx = 0; setPos(false);
                    list.innerHTML = '<li class="tr-item"><span class="tr-word tr-fail">' + T("잠시 뒤에 다시 시도해 주세요", "Couldn't load. Try again soon.") + "</span></li>";
                    top.innerHTML = "";
                }
            });
    }
    /* 10분 타이머를 믿지 않고, 시계로 "오래됐나"를 봐요 (잠자기·뒤 탭에서도 돌아오면 바로 새로) */
    function checkFresh() {
        if (demo || document.hidden) return;
        if (geo !== HOME) return;   // 다른 나라 목록을 잠깐 보는 중
        var now = Date.now();
        if (now - lastTry < RETRY_MS) return;
        if (now - lastOk >= REFRESH_MS) { load(); return; }                                   // 받은 지 10분
        if (lastOk && now - dataAt >= REFRESH_MS + DATA_GRACE && now - lastOk >= MIN_GAP_MS) load();   // 목록 시각이 10분 넘음
    }
    load();
    setInterval(checkFresh, 60000);
    window.addEventListener("focus", checkFresh);
    window.addEventListener("online", function () { lastTry = 0; checkFresh(); });
    window.addEventListener("pageshow", function (e) { if (e.persisted) { lastTry = 0; checkFresh(); } });
})();
