/* 오늘의 상식 퀴즈 (O/X) — 2026-12-14
   - 홈: 단위 환산이 있던 자리 #quiz-widget (연한 노란색). 퀴즈 페이지: quiz.html / quiz-en.html (#quizPage)
   - 한국 시간 날짜로 하루 한 문제. 그날은 모두 같은 문제 (서버 없음). 첫 문제 = 2026-12-14, 100개를 다 쓰면 처음부터
   - 하루 한 번만 풀기. 홈에서 풀든 퀴즈 페이지에서 풀든 같은 기록
   - 기억(기기에만): quizState.v1 = { date, pick, ok, streak, lastOk, best, hist: { "2026-12-14": 1(맞힘) | 0(틀림) } }
   - 문제는 quiz-data.js (window.QUIZ_DATA), 영문 홈·영문 페이지는 각 문제의 en
   - 문제는 매일 한국 시간 자정(00:00)에 바뀌어요. 페이지를 열어 둔 채 자정이 지나도 1초 안에 새 문제로 바뀌어요
   - 연속 정답 5·10·15·20·25·30일(그 뒤로 5일마다) 칭찬: PRAISE */
(function () {
    "use strict";
    var DATA = window.QUIZ_DATA || [];
    if (!DATA.length) return;
    var EN = (document.documentElement.getAttribute("lang") || "").toLowerCase().indexOf("en") === 0;
    function T(ko, en) { return EN ? en : ko; }

    var START = Date.UTC(2026, 11, 14);       // 첫 문제 날짜 (이날 = 0번 문제)
    var KEY = "quizState.v1";
    var PAGE = EN ? "quiz-en.html" : "quiz.html";
    var ICON = { "과학": "🔬", "동물": "🐾", "우리말": "✏️", "몸 건강": "💪", "생활": "🏠", "역사": "📜", "세계": "🌏",
                 "Science": "🔬", "Animals": "🐾", "Korea": "🇰🇷", "Health": "💪", "Life": "🏠", "History": "📜", "World": "🌏" };
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    /* ---------- 날짜 (한국 시간) ---------- */
    function kstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }   // getUTC…로 읽으면 한국 시각
    function dayNo(d) { return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - START) / 86400000); }
    function dayDate(n) { return new Date(START + n * 86400000); }
    function dateKey(d) { return d.toISOString().slice(0, 10); }
    function dateText(d, withDay) {
        var DOW = EN ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["일", "월", "화", "수", "목", "금", "토"];
        var s = EN ? MON[d.getUTCMonth()] + " " + d.getUTCDate() : (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일";
        if (withDay) s += EN ? " (" + DOW[d.getUTCDay()] + ")" : " (" + DOW[d.getUTCDay()] + ")";
        return s;
    }
    function itemFor(n) {
        var raw = DATA[((n % DATA.length) + DATA.length) % DATA.length];
        return EN && raw.en ? raw.en : raw;
    }
    function load() { try { var s = JSON.parse(localStorage.getItem(KEY)); return s && typeof s === "object" ? s : {}; } catch (e) { return {}; } }
    function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

    /* 오늘 문제에 답하기 (홈·페이지 같이 씀). 이미 풀었으면 false */
    function answer(pickO) {
        var now = kstNow(), today = dateKey(now), item = itemFor(dayNo(now));
        var s = load();
        if (s.date === today) return false;
        var ok = pickO === item.a;
        var yest = dateKey(new Date(now.getTime() - 86400000));
        s.streak = ok ? (s.lastOk === yest ? (s.streak || 0) + 1 : 1) : 0;
        if (ok) s.lastOk = today;
        s.best = Math.max(s.best || 0, s.streak);
        s.date = today; s.pick = pickO; s.ok = ok;
        s.hist = s.hist || {};
        s.hist[today] = ok ? 1 : 0;
        var keys = Object.keys(s.hist).sort();                       // 기록은 최근 400일까지만
        while (keys.length > 400) delete s.hist[keys.shift()];
        save(s);
        return true;
    }
    /* 연속 기록: 어제도 오늘도 안 맞혔으면 0으로 보여요 */
    function streakNow(s) {
        var now = kstNow(), today = dateKey(now), yest = dateKey(new Date(now.getTime() - 86400000));
        return (s.lastOk === today || s.lastOk === yest) ? (s.streak || 0) : 0;
    }
    function leftText() {
        var now = kstNow(), left = 86400 - (now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds());
        return [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map(function (v) { return (v < 10 ? "0" : "") + v; }).join(":");
    }
    /* 2026-12-14: 연속 정답 칭찬 — 5·10·15·20·25·30일마다, 오래 맞힐수록 더 크게. 30일 뒤로는 5일마다 "전설" 칭찬 */
    var PRAISE = {
        5:  { ko: ["🎉 5일 연속 정답!", "잘하고 있어요! 상식이 차곡차곡 쌓이고 있어요 👏"],
              en: ["🎉 5 in a row!", "Nice work! Your knowledge is stacking up 👏"] },
        10: { ko: ["🌟 10일 연속 정답! 정말 대단해요!", "열흘 동안 한 번도 안 틀렸어요. 상식 실력이 남달라요 💪✨"],
              en: ["🌟 10 in a row! That's impressive!", "Ten days without a miss. You really know your stuff 💪✨"] },
        15: { ko: ["🔥 15일 연속! 놀라운 실력이에요!", "보름 내내 정답이라니! 주변에 자랑해도 돼요 😎🔥"],
              en: ["🔥 15 in a row! Amazing!", "Half a month of perfect answers! Go ahead and brag 😎🔥"] },
        20: { ko: ["🏅 20일 연속 정답! 상식 고수 인정!", "이 정도면 걸어 다니는 백과사전이에요. 존경스러워요 📚🏅✨"],
              en: ["🏅 20 in a row! Certified trivia pro!", "You're a walking encyclopedia. Seriously impressive 📚🏅✨"] },
        25: { ko: ["🏆 25일 연속! 믿기지 않는 기록이에요!", "꾸준함도 실력도 최고예요. 진심으로 큰 박수를 보내요 👏👏👏🏆"],
              en: ["🏆 25 in a row! Unbelievable!", "Consistency and brains, you've got both. A huge round of applause 👏👏👏🏆"] },
        30: { ko: ["👑 30일 연속 정답! 당신은 상식왕!", "한 달 내내 단 한 번도 틀리지 않았어요. 정말 전설적인 기록이에요! 🎊🎉🥇👑"],
              en: ["👑 30 in a row! You're the Trivia Champion!", "A whole month without a single miss. A truly legendary record! 🎊🎉🥇👑"] }
    };
    function praiseFor(s, today) {
        if (s.date !== today || !s.ok) return null;
        var n = s.streak || 0;
        if (n < 5 || n % 5) return null;
        if (PRAISE[n]) return PRAISE[n][EN ? "en" : "ko"];
        return EN ? ["🚀 " + n + " in a row! The legend continues!", "Every day you set a new record. The champion is unstoppable 👑🔥✨🎆"]
                  : ["🚀 " + n + "일 연속! 전설은 계속돼요!", "상식왕의 기록이 매일 새로 쓰이고 있어요. 아무도 못 말려요 👑🔥✨🎆"];
    }

    var listeners = [];
    function refreshAll(pop) { listeners.forEach(function (f) { f(pop); }); }
    // 다른 탭(홈 ↔ 퀴즈 페이지)에서 풀면 여기도 바로 바뀌어요
    window.addEventListener("storage", function (e) { if (e.key === KEY) refreshAll(); });
    // 날짜가 바뀌면 새 문제
    var lastDay = dateKey(kstNow());
    setInterval(function () {
        var d = dateKey(kstNow());
        if (d !== lastDay) { lastDay = d; refreshAll(); }
        document.querySelectorAll(".qz-left").forEach(function (el) { el.textContent = leftText(); });
    }, 1000);

    /* =====================================================================
       홈 칸
       ===================================================================== */
    var box = document.getElementById("quiz-widget");
    if (box) {
        var css = [
            ".ad-grid .quiz-widget { grid-column: 2; grid-row: 1 / span 2; height: auto; display: flex; flex-direction: column; gap: 4px; padding: 7px 9px 6px; overflow: hidden; box-sizing: border-box;",
            "  background: radial-gradient(110% 60% at 100% 0%, rgba(255,255,255,.7), transparent 60%), linear-gradient(160deg, #fffbe8 0%, #fff3c2 50%, #ffe68f 100%);",
            "  border: 2px solid #8cc63f; box-shadow: inset 0 0 0 1px rgba(255,255,255,.6); color: #4a3a12;   /* 2026-12-14 테두리 연두 (예전 1px #e8cf73) */ font-size: .8rem; text-align: left; }",
            ".qz-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }",
            ".qz-title { margin: 0; font-size: .9rem; font-weight: 700; letter-spacing: .02em; color: #5a4300; white-space: nowrap; }",
            /* 크게 보기 (홈의 도구 창 스크립트가 a.uc-more를 도구 창으로 열어요) */
            ".quiz-widget a.qz-more { flex: none; margin: 0; font-size: .62rem; font-weight: 700; color: #6a4d00; border: 1px solid #cfae4a; background: rgba(255,255,255,.55); border-radius: 999px; padding: 1px 7px; text-decoration: none; line-height: 1.5; }",
            ".quiz-widget a.qz-more:hover, .quiz-widget a.qz-more:focus-visible { background: #6a4d00; color: #fff8dc; border-color: #6a4d00; }",
            ".qz-meta { display: flex; justify-content: space-between; gap: 6px; font-size: .66rem; color: #8a7440; white-space: nowrap; }",
            ".qz-streak { color: #e0671c; font-weight: 700; }",
            ".qz-q { flex: 1 1 auto; display: flex; align-items: center; font-size: .86rem; font-weight: 700; line-height: 1.35; color: #3b2e0c; min-height: 0; word-break: keep-all; overflow: hidden; }",
            ".qz-btns { display: flex; gap: 8px; }",
            ".qz-btn { flex: 1; height: 34px; border-radius: 9px; border: 0; cursor: pointer; font: 900 1.25rem/1 'Arial Rounded MT Bold', Arial, sans-serif; color: #fff; box-shadow: 0 2px 0 rgba(0,0,0,.25); transition: transform .08s, filter .15s; }",
            ".qz-btn:hover { filter: brightness(1.08); } .qz-btn:active { transform: translateY(1px); box-shadow: none; }",
            ".qz-o { background: linear-gradient(#4a90e2, #2f6fc0); } .qz-x { background: linear-gradient(#ef6461, #cf3f3c); }",
            /* 푼 뒤 */
            ".qz-done.qz-asking .qz-q { flex: 1 1 auto; font-size: .82rem; font-weight: 700; color: #3b2e0c; display: flex; -webkit-line-clamp: none; }",
            ".qz-done .qz-q { flex: none; font-size: .74rem; font-weight: 600; color: #5c4b1e; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }",
            ".qz-res { flex: 1 1 auto; border-radius: 8px; padding: 3px 7px; background: #fffffb; border: 1px solid #ecd98f; color: #3b2e0c; min-height: 0; overflow: hidden; }",
            ".qz-res b { display: block; font-size: .82rem; margin-bottom: 1px; }",
            ".qz-res.ok b { color: #1f6fc0; } .qz-res.ng b { color: #c63b38; }",
            ".qz-res span { font-size: .72rem; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: keep-all; }",
            ".qz-next { font-size: .64rem; color: #8a7440; text-align: center; white-space: nowrap; }",
            /* 연속 정답 칭찬 (푼 그 순간 칸 위에 떠요. 누르거나 7초 뒤 사라짐) */
            ".ad-grid .quiz-widget { position: relative; }",
            ".qz-cheer { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 8px 10px; text-align: center; cursor: pointer;",
            "  background: radial-gradient(circle at 50% 40%, #fffdf0 0%, #fff1b0 60%, #ffd75e 100%); border-radius: inherit; animation: qzCheer .5s cubic-bezier(.2,1.4,.4,1); }",
            ".qz-cheer b { font-size: .86rem; line-height: 1.3; color: #a0430a; word-break: keep-all; }",
            ".qz-cheer span { font-size: .7rem; line-height: 1.35; color: #5a4300; word-break: keep-all; }",
            ".qz-cheer small { font-size: .6rem; color: #a08a52; }",
            ".qz-cheer.lv3 b, .qz-cheer.lv4 b { font-size: .92rem; } .qz-cheer.lv5 b, .qz-cheer.lv6 b { font-size: .98rem; color: #b8320a; }",
            ".qz-cheer.lv6 { background: radial-gradient(circle at 50% 40%, #fffbe0 0%, #ffe27a 55%, #f5b52a 100%); }",
            ".qz-cheer.out { animation: qzOut .35s forwards; }",
            "@keyframes qzCheer { 0% { transform: scale(.6); opacity: 0; } 100% { transform: none; opacity: 1; } } @keyframes qzOut { to { opacity: 0; transform: scale(.96); } }",
            ".qz-streak.hot { animation: qzHot 1.2s ease-in-out infinite alternate; } @keyframes qzHot { to { transform: scale(1.12); } }",
            "@media (max-width: 768px), (hover: none) and (max-width: 1000px) { .qz-cheer b { font-size: 1.15rem !important; } .qz-cheer span { font-size: .95rem; } .qz-cheer small { font-size: .75rem; } }",
            /* 2026-12-14: 푼 뒤 \"오늘 퀴즈 완료\" 화면 + 보너스 문제 */
            ".qz-fin { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; text-align: center; min-height: 0; }",
            ".qz-fin b { font-size: .92rem; color: #5a4300; } .qz-fin span { font-size: .72rem; color: #6b5a2c; line-height: 1.35; word-break: keep-all; }",
            ".qz-fin .qz-next { margin-top: 2px; }",
            ".qz-acts { display: flex; gap: 6px; }",
            ".qz-act { flex: 1; height: 26px; border-radius: 8px; border: 1px solid #cfae4a; background: rgba(255,255,255,.75); color: #5a4300; font: 700 .7rem/1 inherit; cursor: pointer; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 3px; white-space: nowrap; }",
            ".qz-act:hover { background: #fff; border-color: #8cc63f; }",
            ".qz-act.main { background: linear-gradient(#9fd356, #7cb63a); border-color: #6aa82c; color: #fff; text-shadow: 0 1px 1px rgba(0,0,0,.2); }",
            ".qz-act.main:hover { filter: brightness(1.06); }",
            ".qz-bonus-tag { color: #4f8a1c; font-weight: 700; }",
            ".qz-bres { flex: 1 1 auto; }",
            ".qz-bdone .qz-meta { display: none; } .qz-bdone .qz-q { -webkit-line-clamp: 1 !important; }",   /* PC 칸(160px)에 맞게 */
            "@media (max-width: 768px), (hover: none) and (max-width: 1000px) { .qz-bdone .qz-meta { display: flex; } .qz-bdone .qz-q { -webkit-line-clamp: 2 !important; } }",
            "@media (max-width: 768px), (hover: none) and (max-width: 1000px) { .qz-fin b { font-size: 1.15rem; } .qz-fin span { font-size: .92rem; } .qz-act { height: 40px; font-size: .92rem; border-radius: 10px; } .qz-fin { gap: 5px; padding: 6px 0; } }",
            ".qz-pop { animation: qzPop .35s ease-out; } @keyframes qzPop { 0% { transform: scale(.92); opacity: 0; } 100% { transform: none; opacity: 1; } }",
            /* 영문 홈: 영어 문장이 길어서 글씨 조금 작게 */
            "html[lang^='en'] .qz-q { font-size: .78rem; } html[lang^='en'] .qz-done .qz-q { font-size: .7rem; } html[lang^='en'] .qz-res span { font-size: .68rem; }",
            /* 폰: 단위 환산이 있던 자리(바로가기 다음) */
            "@media (max-width: 768px), (hover: none) and (max-width: 1000px) {",
            "  .ad-sidebar .ad-grid > .quiz-widget { display: flex !important; grid-column: 1; grid-row: auto; order: 2; border-radius: 8px; gap: 8px; padding: 12px 14px 12px; font-size: .95rem; }",
            "  .qz-title { font-size: 1.08rem; } .quiz-widget a.qz-more { font-size: .78rem; padding: 2px 10px; } .qz-meta { font-size: .8rem; }",
            "  .qz-q, html[lang^='en'] .qz-q { font-size: 1.05rem; min-height: 3em; } .qz-btn { height: 48px; font-size: 1.6rem; border-radius: 12px; }",
            "  .qz-done .qz-q, html[lang^='en'] .qz-done .qz-q { font-size: .92rem; min-height: 0; } .qz-res { padding: 9px 11px; } .qz-res b { font-size: 1rem; }",
            "  .qz-res span, html[lang^='en'] .qz-res span { font-size: .9rem; -webkit-line-clamp: 3; } .qz-next { font-size: .8rem; }",
            "}"
        ].join("\n");
        var st = document.createElement("style");
        st.id = "quiz-css";
        st.textContent = css;
        document.head.appendChild(st);

        /* 화면: 안 풀었으면 문제 → 답하면 결과(12초) → "오늘 퀴즈 완료" 화면(다시 와도 이 화면)
           완료 화면에서 [🎲 보너스 문제]: 아무 날의 문제를 하나 더 (기록·연속 정답에는 안 들어가요) */
        var view = "", finTimer = null, bonusTimer = null, bonusN = -1, bonusPick = null;
        function randomBonus() {
            var today = dayNo(kstNow()), k;
            do { k = Math.floor(Math.random() * DATA.length); } while (DATA.length > 1 && (k === ((today % DATA.length) + DATA.length) % DATA.length || k === bonusN));
            return k;
        }
        var renderBonus = function () {
            var item = itemFor(bonusN);
            var html =
                '<div class="qz-head"><h3 class="qz-title">🎲 ' + T("보너스 문제", "Bonus Quiz") + '</h3>' +
                '<a class="uc-more qz-more" href="' + PAGE + '" target="_blank" rel="noopener">' + T("크게 보기 ›", "More ›") + "</a></div>" +
                '<div class="qz-meta"><span>' + (ICON[item.c] || "💡") + " " + esc(item.c) + '</span><span class="qz-bonus-tag">' + T("기록엔 안 들어가요", "Just for fun") + "</span></div>" +
                '<div class="qz-q">' + esc(item.q) + "</div>";
            if (bonusPick === null) {
                html += '<div class="qz-btns"><button type="button" class="qz-btn qz-o" data-b="1">O</button><button type="button" class="qz-btn qz-x" data-b="0">X</button></div>';
            } else {
                var ok = bonusPick === item.a;
                html += '<div class="qz-res qz-bres ' + (ok ? "ok" : "ng") + ' qz-pop" role="status"><b>' + (ok ? T("⭕ 정답!", "⭕ Correct!") : T("❌ 정답은 ", "❌ It's ") + (item.a ? "O" : "X")) + "</b><span>" + esc(item.s) + "</span></div>" +
                        '<div class="qz-acts"><button type="button" class="qz-act main" data-go="bonus">🎲 ' + T("한 문제 더", "Another") + '</button><button type="button" class="qz-act" data-go="fin">' + T("그만할래요", "Done") + "</button></div>";
            }
            box.innerHTML = html;
            box.classList.add("qz-done");
            box.classList.toggle("qz-asking", bonusPick === null);
            box.classList.toggle("qz-bdone", bonusPick !== null);
            /* 2026-12-15: 보너스 결과도 12초 뒤 (오늘 문제와 같게). 2026-12-14: 보너스 결과도 10초 뒤 완료 화면으로 (그 사이 [한 문제 더]·[그만할래요]를 누르면 바로) */
            clearTimeout(bonusTimer);
            if (bonusPick !== null) {
                var shownN = bonusN;
                bonusTimer = setTimeout(function () { if (view === "bonus" && bonusN === shownN && bonusPick !== null) { view = "fin"; renderBox(); } }, 12000);
            }
        };
        var renderBox = function (pop) {
            var now = kstNow(), n = dayNo(now), today = dateKey(now), item = itemFor(n);
            /* 2026-12-15: "1일 연속"은 말이 안 돼서 연속 표시는 2일부터 */
            var s = load(), done = s.date === today, streak = streakNow(s), praise = praiseFor(s, today);
            if (!done) view = "";
            if (done && pop) { view = "result"; clearTimeout(finTimer); finTimer = setTimeout(function () { if (view === "result") { view = "fin"; renderBox(); } }, 12000); }
            else if (done && view !== "result" && view !== "bonus") view = "fin";
            if (view === "bonus") { renderBonus(); return; }
            box.classList.remove("qz-asking", "qz-bdone");
            if (view === "fin") {
                box.innerHTML =
                    '<div class="qz-head"><h3 class="qz-title">💡 ' + T("오늘의 퀴즈", "Daily Quiz") + '</h3>' +
                    '<a class="uc-more qz-more" href="' + PAGE + '" target="_blank" rel="noopener">' + T("크게 보기 ›", "More ›") + "</a></div>" +
                    '<div class="qz-fin">' +
                    (s.ok ? "<b>🎉 " + T("오늘의 퀴즈 완료!", "Today's quiz done!") + "</b><span>" + (streak >= 2 ? "🔥 " + T(streak + "일 연속 정답 중이에요. 내일도 만나요!", streak + "-day streak! See you tomorrow!") : T("내일도 만나요!", "See you tomorrow!")) + "</span>"
                          : "<b>💪 " + T("오늘의 퀴즈 완료!", "Today's quiz done!") + "</b><span>" + T("내일 새 문제로 다시 도전해요!", "A new question comes tomorrow. Try again!") + "</span>") +
                    '<div class="qz-next">' + T("다음 문제까지 ", "Next quiz in ") + '<b class="qz-left">' + leftText() + "</b></div></div>" +
                    '<div class="qz-acts"><button type="button" class="qz-act main" data-go="bonus">🎲 ' + T("보너스 문제", "Bonus quiz") + '</button>' +
                    '<a class="qz-act uc-more" href="' + PAGE + '" target="_blank" rel="noopener">📖 ' + T("오늘 해설", "Answer") + "</a></div>";
                box.classList.add("qz-done");
                return;
            }
            var html =
                '<div class="qz-head"><h3 class="qz-title">💡 ' + T("오늘의 퀴즈", "Daily Quiz") + '</h3>' +
                '<a class="uc-more qz-more" href="' + PAGE + '" target="_blank" rel="noopener" title="' + T("지난 문제·자세한 설명 보기", "Past questions and full answers") + '">' + T("크게 보기 ›", "More ›") + "</a></div>" +
                '<div class="qz-meta"><span>' + dateText(now) + " · " + (ICON[item.c] || "💡") + " " + esc(item.c) + '</span><span class="qz-streak' + (praise ? " hot" : "") + '">' + (streak >= 2 ? "🔥 " + T(streak + "일 연속", streak + "-day streak") : "") + "</span></div>" +
                '<div class="qz-q">' + esc(item.q) + "</div>";
            if (!done) {
                html += '<div class="qz-btns"><button type="button" class="qz-btn qz-o" data-a="1" aria-label="' + T("O, 맞다", "O, true") + '">O</button>' +
                        '<button type="button" class="qz-btn qz-x" data-a="0" aria-label="' + T("X, 아니다", "X, false") + '">X</button></div>';
            } else {
                html += '<div class="qz-res ' + (s.ok ? "ok" : "ng") + (pop ? " qz-pop" : "") + '" role="status"><b>' +
                        (s.ok ? T("⭕ 정답이에요!", "⭕ Correct!") : T("❌ 아쉬워요! 정답은 ", "❌ Not quite! It's ") + (item.a ? "O" : "X")) +
                        "</b><span>" + esc(item.s) + "</span></div>" +
                        '<div class="qz-next">' + T("다음 문제까지 ", "Next quiz in ") + '<b class="qz-left">' + leftText() + "</b></div>";
            }
            if (praise && pop) {
                var lv = Math.min(6, (s.streak || 0) / 5);
                html += '<div class="qz-cheer lv' + lv + '" role="alert"><b>' + esc(praise[0]) + "</b><span>" + esc(praise[1]) + "</span><small>" + T("눌러서 닫기", "Tap to close") + "</small></div>";
            }
            box.innerHTML = html;
            box.classList.toggle("qz-done", done);
            var ch = box.querySelector(".qz-cheer");
            if (ch) {
                var shut = function () { if (!ch.parentNode) return; ch.classList.add("out"); setTimeout(function () { if (ch.parentNode) ch.parentNode.removeChild(ch); }, 350); };
                ch.addEventListener("click", function (e) { e.stopPropagation(); shut(); });
                setTimeout(shut, 7000);
            }
        };
        box.addEventListener("click", function (e) {
            var go = e.target.closest && e.target.closest("button[data-go]");
            if (go) {
                if (go.getAttribute("data-go") === "bonus") { view = "bonus"; bonusN = randomBonus(); bonusPick = null; renderBonus(); }
                else { view = "fin"; renderBox(); }
                return;
            }
            var bb = e.target.closest && e.target.closest(".qz-btn[data-b]");
            if (bb) { bonusPick = bb.getAttribute("data-b") === "1"; renderBonus(); return; }
            var b = e.target.closest && e.target.closest(".qz-btn");
            if (!b) return;
            if (answer(b.getAttribute("data-a") === "1")) refreshAll(true);
        });
        listeners.push(renderBox);
        renderBox();
    }

    /* =====================================================================
       퀴즈 페이지 (quiz.html) — 오늘 문제 크게 + 기록 + 지난 문제 모음
       ===================================================================== */
    var page = document.getElementById("quizPage");
    if (page) {
        var todayEl = document.getElementById("qpToday");
        var recEl = document.getElementById("qpRecord");
        var listEl = document.getElementById("qpList");
        var chipsEl = document.getElementById("qpChips");
        var filter = "";

        var renderToday = function (pop) {
            var now = kstNow(), n = dayNo(now), today = dateKey(now), item = itemFor(n);
            var s = load(), done = s.date === today, praise = praiseFor(s, today);
            var html =
                '<p class="qp-meta"><span>' + dateText(now, true) + '</span><span class="qp-cat">' + (ICON[item.c] || "💡") + " " + esc(item.c) + "</span>" +
                '<span class="qp-no">' + T("문제 ", "Quiz #") + (n + 1) + "</span></p>" +
                '<h2 class="qp-q">' + esc(item.q) + "</h2>";
            if (!done) {
                html += '<div class="qp-btns"><button type="button" class="qp-btn qp-o" data-a="1">O<small>' + T("맞다", "True") + '</small></button>' +
                        '<button type="button" class="qp-btn qp-x" data-a="0">X<small>' + T("아니다", "False") + "</small></button></div>" +
                        '<p class="qp-tip">' + T("하루에 한 번만 풀 수 있어요. 신중하게 골라 보세요!", "You get one try a day. Choose carefully!") + "</p>";
            } else {
                if (praise) html += '<div class="qp-cheer lv' + Math.min(6, (s.streak || 0) / 5) + (pop ? " qz-pop" : "") + '" role="alert"><b>' + esc(praise[0]) + "</b><span>" + esc(praise[1]) + "</span></div>";
                html += '<div class="qp-res ' + (s.ok ? "ok" : "ng") + (pop ? " qz-pop" : "") + '" role="status">' +
                        '<p class="qp-verdict">' + (s.ok ? T("⭕ 정답이에요!", "⭕ Correct!") + " " : "") +   /* 2026-12-14: 틀렸을 때 "❌ 아쉬워요!"는 안 보여요 (사용자 요청) */
                        '<span class="qp-ans"' + (s.ok ? "" : ' style="margin-left:0"') + '>' + T("정답 ", "Answer: ") + "<b>" + (item.a ? "O" : "X") + "</b>" +
                        (typeof s.pick === "boolean" ? " · " + T("내 답 ", "You picked ") + (s.pick ? "O" : "X") : "") + "</span></p>" +
                        '<p class="qp-exp">' + esc(item.e) + "</p></div>" +
                        '<p class="qp-next">' + T("다음 문제까지 ", "Next quiz in ") + '<b class="qz-left">' + leftText() + "</b></p>";
            }
            todayEl.innerHTML = html;
        };
        var renderRecord = function () {
            var s = load(), h = s.hist || {}, keys = Object.keys(h), right = 0;
            keys.forEach(function (k) { if (h[k]) right++; });
            recEl.innerHTML =
                /* 2026-12-15: "1 연속"은 말이 안 돼서 2일 미만이면 "–" */
                '<div><b>🔥 ' + (streakNow(s) >= 2 ? streakNow(s) : "–") + "</b><span>" + T("연속 정답", "Streak") + "</span></div>" +
                '<div><b>🏆 ' + (s.best || 0) + "</b><span>" + T("최고 기록", "Best") + "</span></div>" +
                '<div><b>✅ ' + right + " / " + keys.length + "</b><span>" + T("맞힌 문제", "Correct") + "</span></div>";
        };
        var renderList = function () {
            var n = dayNo(kstNow()), s = load(), h = s.hist || {};
            var rows = [], cats = {};
            for (var i = n - 1; i >= 0; i--) {
                var item = itemFor(i), d = dayDate(i), k = dateKey(d);
                cats[item.c] = 1;
                if (filter && item.c !== filter) continue;
                var mine = h.hasOwnProperty(k) ? (h[k] ? '<span class="qp-mine ok">' + T("맞힘", "Got it") + "</span>" : '<span class="qp-mine ng">' + T("틀림", "Missed") + "</span>") : "";
                rows.push('<li class="qp-item"><details><summary><span class="qp-d">' + dateText(d) + '</span><span class="qp-c">' + (ICON[item.c] || "") + " " + esc(item.c) + "</span>" + mine +
                    '<span class="qp-iq">' + esc(item.q) + "</span></summary>" +
                    '<p class="qp-ia"><b class="' + (item.a ? "o" : "x") + '">' + (item.a ? "O" : "X") + "</b> " + esc(item.e) + "</p></details></li>");
            }
            var all = Object.keys(cats);
            chipsEl.innerHTML = all.length > 1 ? ['<button type="button" class="qp-chip' + (filter ? "" : " on") + '" data-c="">' + T("전체", "All") + "</button>"].concat(all.map(function (c) {
                return '<button type="button" class="qp-chip' + (filter === c ? " on" : "") + '" data-c="' + esc(c) + '">' + (ICON[c] || "") + " " + esc(c) + "</button>";
            })).join("") : "";
            listEl.innerHTML = rows.length ? rows.join("") :
                '<li class="qp-empty">' + T("지난 문제가 아직 없어요. 내일부터 하루에 하나씩 여기에 쌓여요. 누르면 정답과 설명을 볼 수 있어요.",
                                          "No past questions yet. Starting tomorrow, each day's quiz will be added here, with the answer and explanation.") + "</li>";
        };
        todayEl.addEventListener("click", function (e) {
            var b = e.target.closest && e.target.closest(".qp-btn");
            if (!b) return;
            if (answer(b.getAttribute("data-a") === "1")) refreshAll(true);
        });
        chipsEl.addEventListener("click", function (e) {
            var b = e.target.closest && e.target.closest(".qp-chip");
            if (!b) return;
            filter = b.getAttribute("data-c") || "";
            renderList();
        });
        listeners.push(renderToday, renderRecord, renderList);
        renderToday(); renderRecord(); renderList();
    }

    window.__quiz = { refresh: refreshAll, key: KEY, dayNo: function () { return dayNo(kstNow()); } };   // 시험용
})();
