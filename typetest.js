/* =====================================================================
   typetest.js — 16가지 성격 유형 테스트 (2026-12-11)
   - 문항 20개(축마다 5개), A/B 고르기. 축마다 3개 이상 고른 쪽 글자.
   - 문항·별명·설명은 이 사이트에서 새로 쓴 것 (MBTI®·Myers-Briggs®와 관계없음)
   - 결과는 이 기기 브라우저에만 저장: typeTest.v1 = { type, score, at }
   ===================================================================== */
(function () {
    "use strict";

    /* 문항: a = A를 고르면 붙는 글자 (B는 같은 축의 반대 글자) */
    var AXES = [["E", "I"], ["S", "N"], ["T", "F"], ["J", "P"]];
    var QS = [
        /* E / I */
        { ax: 0, a: "E", q: "한 주를 마친 금요일 저녁, 더 끌리는 건?", A: "친구들과 만나 수다로 푼다", B: "집에서 혼자 조용히 쉰다" },
        { ax: 0, a: "I", q: "처음 가 본 모임에서 나는?", A: "구석에서 아는 사람부터 찾는다", B: "먼저 말을 걸고 금방 어울린다" },
        { ax: 0, a: "E", q: "고민이 생기면?", A: "누군가에게 털어놓으며 정리한다", B: "혼자 곰곰이 생각하며 정리한다" },
        { ax: 0, a: "I", q: "전화와 문자 중에 편한 건?", A: "문자, 생각하고 답할 수 있어서", B: "전화, 바로 이야기할 수 있어서" },
        { ax: 0, a: "E", q: "여행 중 낯선 사람과 이야기할 기회가 오면?", A: "반갑게 먼저 말을 건다", B: "대화는 좋지만 먼저 나서진 않는다" },
        /* S / N */
        { ax: 1, a: "S", q: "여행 계획을 세울 때 먼저 보는 것은?", A: "맛집 위치, 이동 시간, 가격", B: "그곳의 분위기와 하고 싶은 일" },
        { ax: 1, a: "N", q: "새 가전제품을 샀을 때 나는?", A: "일단 이것저것 눌러 보며 감을 잡는다", B: "설명서를 보고 차근차근 따라 한다" },
        { ax: 1, a: "S", q: "친구가 영화 이야기를 해 달라고 하면?", A: "줄거리를 순서대로 들려준다", B: "영화가 말하려던 것과 느낌을 말한다" },
        { ax: 1, a: "N", q: "둘 중 더 재미있는 대화는?", A: "\"만약 ~라면?\" 같은 상상 이야기", B: "요즘 있었던 일, 실제 경험 이야기" },
        { ax: 1, a: "S", q: "일을 배울 때 더 편한 방식은?", A: "예시와 순서를 하나씩 보며 따라 하기", B: "전체 원리를 먼저 듣고 나서 해 보기" },
        /* T / F */
        { ax: 2, a: "T", q: "친구가 고민을 털어놓으면?", A: "문제를 풀 방법부터 같이 찾는다", B: "먼저 마음을 들어 주고 공감한다" },
        { ax: 2, a: "F", q: "팀에서 의견이 갈릴 때 내가 더 신경 쓰는 것은?", A: "다들 기분 상하지 않게 하는 것", B: "가장 맞는 답을 고르는 것" },
        { ax: 2, a: "T", q: "식당을 고를 때 마지막에 정하는 기준은?", A: "평점과 가격이 가장 나은 곳", B: "함께 가는 사람이 좋아할 곳" },
        { ax: 2, a: "F", q: "칭찬을 들을 때 더 기분 좋은 말은?", A: "\"네 덕분에 힘이 났어\"", B: "\"정말 잘했다, 실력이 좋네\"" },
        { ax: 2, a: "T", q: "친구가 준비한 발표에 아쉬운 점이 보이면?", A: "고칠 점을 솔직하게 짚어 준다", B: "잘한 점을 먼저 말하고 살짝 덧붙인다" },
        /* J / P */
        { ax: 3, a: "J", q: "여행 짐은?", A: "며칠 전에 목록을 만들어 챙긴다", B: "떠나기 전날 생각나는 대로 넣는다" },
        { ax: 3, a: "P", q: "주말 계획이 갑자기 바뀌면?", A: "오히려 새로운 일이 생겨 재미있다", B: "계획이 틀어져서 조금 불편하다" },
        { ax: 3, a: "J", q: "해야 할 일이 있을 때 나는?", A: "미리 끝내 놓고 마음 편히 쉰다", B: "마감이 가까워야 집중이 잘 된다" },
        { ax: 3, a: "P", q: "내 책상이나 방은?", A: "그때그때 쓰기 편한 대로 놓여 있다", B: "물건마다 자리가 정해져 있다" },
        { ax: 3, a: "J", q: "식당에서 메뉴를 고를 때 나는?", A: "미리 정해 둔 것이나 늘 먹던 것을 고른다", B: "그날 끌리는 걸 보고 고른다" }
    ];
    /* 2026-12-26: 영어판(typetest-en.html, <html lang="en">). 순서와 점수 매기는 법은 한국어와 같고 글만 다름 */
    var EN = document.documentElement.lang === "en";
    function L(ko, en) { return EN ? en : ko; }
    if (EN) [
        ["On Friday night after a long week, what sounds better?", "Meeting friends and talking it all out", "A quiet night at home by myself"],
        ["At a get-together where you're new, you usually...", "Look for someone you already know", "Start chatting and blend right in"],
        ["When something is bothering you, you...", "Sort it out by talking to someone", "Sort it out by thinking it over alone"],
        ["Call or text?", "Text, so I can think before I answer", "Call, so we can talk right away"],
        ["On a trip, you get a chance to talk with a stranger. You...", "Happily start the conversation", "Enjoy it, but wait for them to start"],
        ["When you plan a trip, what do you look at first?", "Where to eat, travel times and prices", "The feel of the place and what I want to do there"],
        ["You just bought a new gadget. You...", "Press things and figure it out as I go", "Read the manual and follow the steps"],
        ["A friend asks you about a movie. You...", "Tell the story in order", "Talk about what it meant and how it felt"],
        ["Which conversation is more fun?", "\"What if...\" ideas and daydreams", "Real stories about what happened lately"],
        ["What's the easier way to learn something new?", "Follow examples one step at a time", "Get the big idea first, then try it"],
        ["A friend tells you about a problem. You...", "Start looking for a way to fix it together", "Listen first and share the feeling"],
        ["Your team disagrees. What matters more to you?", "That nobody ends up hurt", "That we pick the best answer"],
        ["What finally decides which restaurant you choose?", "The best mix of ratings and price", "What the people I'm with will enjoy"],
        ["Which compliment feels better?", "\"You really lifted me up.\"", "\"Great work. You're really good at this.\""],
        ["You notice a weak spot in a friend's presentation. You...", "Tell them honestly what to fix", "Start with what was good, then add a gentle tip"],
        ["How do you pack for a trip?", "I make a list a few days ahead", "I toss things in the night before"],
        ["Your weekend plans suddenly change. You...", "Like it. Something new might happen", "Feel a little uneasy that the plan is off"],
        ["When there's something you have to do, you...", "Finish early, then relax", "Focus best when the deadline is close"],
        ["Your desk or room is...", "Laid out however is handy at the moment", "Neat, with a place for everything"],
        ["When you order at a restaurant, you...", "Go with your usual or what you decided earlier", "Pick whatever looks good that day"]
    ].forEach(function (t, k) { QS[k].q = t[0]; QS[k].A = t[1]; QS[k].B = t[2]; });
    /* 화면에 보이는 순서: 축을 섞어서 0,5,10,15,1,6,11,16,… */
    var ORDER = [];
    for (var i = 0; i < 5; i++) for (var a = 0; a < 4; a++) ORDER.push(a * 5 + i);

    var TYPES = {
        ISTJ: ["믿음직한 기록자", "한 번 맡은 일은 끝까지 해내고, 약속과 순서를 소중히 여겨요. 말보다 행동으로 보여 주는 편이에요.", "가계부 쓰기, 일정표대로 움직이는 여행"],
        ISFJ: ["조용한 버팀목", "주변 사람의 작은 변화도 잘 알아채고 말없이 챙겨 줘요. 익숙한 것에서 편안함을 느껴요.", "요리, 가족과 단골 여행지 다시 가기"],
        INFJ: ["깊이 보는 상담가", "겉으로 드러나지 않는 마음을 잘 읽고, 의미 있는 일에 끌려요. 조용하지만 자기 생각이 뚜렷해요.", "일기 쓰기, 독서 모임"],
        INTJ: ["멀리 보는 계획가", "멀리 내다보고 계획을 세우며, 혼자 깊이 파고드는 걸 좋아해요. 효율 없는 일은 참기 힘들어요.", "전략 게임, 혼자 떠나는 계획 여행"],
        ISTP: ["차분한 해결사", "어떻게 작동하는지 직접 만져 보며 알아내요. 위기 때 침착하고 말수가 적은 편이에요.", "조립·수리, 드라이브"],
        ISFP: ["감각 있는 산책가", "지금 이 순간의 색깔, 소리, 분위기를 잘 느껴요. 남에게 강요하지 않고 자기 속도대로 가요.", "사진 찍기, 발길 닿는 대로 걷는 여행"],
        INFP: ["마음을 쓰는 이야기꾼", "자기만의 가치와 상상의 세계가 풍부해요. 다른 사람의 아픔에 깊이 공감해요.", "글쓰기, 음악 들으며 산책"],
        INTP: ["끝까지 묻는 탐구자", "\"왜?\"를 끝까지 파고드는 걸 좋아하고, 생각 속에서 오래 놀 수 있어요. 꼭 맞는 말을 찾는 편이에요.", "퍼즐, 박물관·과학관"],
        ESTP: ["바로 움직이는 행동파", "생각보다 먼저 해 보고, 분위기를 살리는 데 강해요. 지루한 걸 가장 참기 힘들어요.", "스포츠, 즉흥 당일치기 여행"],
        ESFP: ["분위기 메이커", "어디서나 사람들을 웃게 만들고, 지금을 즐기는 데 진심이에요. 새로운 경험을 두려워하지 않아요.", "노래방, 축제·공연"],
        ENFP: ["아이디어 불꽃", "아이디어가 넘치고 사람에 대한 호기심이 커요. 시작은 빠르고 관심도 여기저기로 퍼져요.", "새로운 취미 도전, 여러 도시 돌아보기"],
        ENTP: ["아이디어 발명가", "토론과 내기를 즐기고, 남들이 안 해 본 방법을 떠올려요. 반복되는 일에는 금방 싫증을 느껴요.", "보드게임, 토론 모임"],
        ESTJ: ["든든한 운영자", "일의 순서를 정하고 사람들을 이끄는 데 강해요. 분명한 규칙과 결과를 중요하게 여겨요.", "모임 총무, 단체 여행 계획"],
        ESFJ: ["다정한 챙김이", "모두가 편한지 살피고 모임을 따뜻하게 만들어요. 고맙다는 말에 힘이 나요.", "집들이·파티 준비, 가족 여행"],
        ENFJ: ["힘을 주는 안내자", "사람들의 가능성을 알아보고 응원하는 걸 좋아해요. 말에 힘이 있어 사람들이 잘 따라와요.", "봉사활동, 강의·모임 이끌기"],
        ENTJ: ["앞장서는 추진가", "목표를 정하면 길을 만들어 밀고 나가요. 결정이 빠르고 큰 일을 맡을수록 힘이 나요.", "자기계발, 출장 겸 여행"]
    };
    if (EN) TYPES = {
        ISTJ: ["The Steady Record-Keeper", "You finish what you start and take promises and order seriously. You'd rather show it than say it.", "Budgeting, trips that run on schedule"],
        ISFJ: ["The Quiet Backbone", "You notice small changes in the people around you and quietly take care of them. Familiar things make you feel at ease.", "Cooking, going back to a favorite family spot"],
        INFJ: ["The Deep Listener", "You sense what people don't say out loud, and you're drawn to things that mean something. You're quiet, but you know what you think.", "Journaling, book clubs"],
        INTJ: ["The Long-Range Planner", "You look far ahead, make a plan and enjoy digging deep on your own. Wasted effort drives you up the wall.", "Strategy games, well-planned solo trips"],
        ISTP: ["The Calm Fixer", "You learn how things work by getting your hands on them. You stay cool in a crisis and don't use many words.", "Building and repairing things, long drives"],
        ISFP: ["The Gentle Wanderer", "You soak up the colors, sounds and mood of the moment. You don't push others, and you go at your own pace.", "Photography, walks with no set route"],
        INFP: ["The Heartfelt Storyteller", "You have strong values and a rich inner world. You feel other people's pain deeply.", "Writing, walking with music on"],
        INTP: ["The Curious Questioner", "You love chasing \"why?\" all the way down and can stay happily lost in thought. You like finding exactly the right word.", "Puzzles, science museums"],
        ESTP: ["The Quick Mover", "You try it first and think about it later, and you know how to liven things up. Boredom is the worst.", "Sports, last-minute day trips"],
        ESFP: ["The Life of the Room", "You make people laugh wherever you go and truly enjoy the here and now. New experiences don't scare you.", "Karaoke, festivals and live shows"],
        ENFP: ["The Idea Spark", "You're full of ideas and curious about people. You start fast, and your interests spread in every direction.", "Trying new hobbies, city-hopping"],
        ENTP: ["The What-If Tinkerer", "You enjoy a good debate or a friendly bet and think of ways nobody has tried. Routine gets old quickly.", "Board games, discussion groups"],
        ESTJ: ["The Solid Organizer", "You're good at setting the order of things and leading people. Clear rules and real results matter to you.", "Running the group, planning trips for everyone"],
        ESFJ: ["The Warm Welcomer", "You check that everyone is comfortable and make any gathering feel warm. A simple thank-you gives you energy.", "Hosting parties, family vacations"],
        ENFJ: ["The Cheering Guide", "You see what people could become and love cheering them on. When you speak, people tend to follow.", "Volunteering, teaching or leading a group"],
        ENTJ: ["The Go-Getter", "Once you set a goal, you make a path and push ahead. You decide fast, and big jobs give you energy.", "Self-improvement, turning a work trip into a getaway"]
    };
    var GRID = ["ISTJ", "ISFJ", "INFJ", "INTJ", "ISTP", "ISFP", "INFP", "INTP", "ESTP", "ESFP", "ENFP", "ENTP", "ESTJ", "ESFJ", "ENFJ", "ENTJ"];
    var KEY = "typeTest.v1";

    function $(id) { return document.getElementById(id); }
    function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
    function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 무시 */ } }

    var elStart = $("ttStart"), elQ = $("ttQuestion"), elR = $("ttResult");
    var answers = [];   // ORDER 순서대로 "A" | "B"
    var fromStart = false;   // 시작 화면 "다시 보기"로 연 결과면 닫기 → 시작 화면 (2026-12-12)

    /* ---------- 귀여운 버튼음 (2026-12-13, Web Audio로 직접 만든 소리 · 파일 없음) ----------
       A = 올라가는 "뽁", B = 조금 낮은 "뽁", 이전 = 내려가는 소리, 시작 = 짧은 두 음, 결과 = 반짝 세 음, 그 밖 단추 = 톡
       오른쪽 위 🔊 단추로 끄고 켬 (typeTestMuted.v1) */
    var MUTE_KEY = "typeTestMuted.v1", muted = false, ac = null;
    try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (e) {}
    function actx() {
        if (muted) return null;
        try {
            ac = ac || new (window.AudioContext || window.webkitAudioContext)();
            if (ac.state === "suspended") ac.resume();
        } catch (e) { return null; }
        return ac;
    }
    function blip(f0, f1, t0, dur, vol, type) {   // f0 → f1 로 미끄러지는 짧은 소리
        var c = actx(); if (!c) return;
        var t = c.currentTime + (t0 || 0), o = c.createOscillator(), g = c.createGain();
        o.type = type || "sine";
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(c.destination);
        o.start(t); o.stop(t + dur + 0.02);
    }
    function key(f) {   // calc.js click("clr")와 같은 소리
        var c = actx(); if (!c) return;
        var t = c.currentTime + 0.005, o = c.createOscillator(), g = c.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.2);
    }
    var SND = {
        /* 12-13 00:5x: 1~20번 A·B 고르기 = 계산기(calc.js) 키 소리처럼 짧은 "톡" (사인파, 0.07초)
           12-13 01:0x: A·B 소리를 다르게 — A = 계산기 AC·DEL 높이(620Hz), B = 계산기 숫자 키 높이(880Hz) */
        a: function () { key(620); },
        b: function () { key(880); },
        back: function () { blip(900, 450, 0, 0.12, 0.09); },
        start: function () { blip(660, 990, 0, 0.09, 0.1); blip(990, 1320, 0.09, 0.12, 0.1); },
        done: function () { [784, 988, 1175, 1568].forEach(function (f, i) { blip(f, f * 1.01, i * 0.09, i === 3 ? 0.35 : 0.14, 0.09, "triangle"); }); },
        tick: function () { blip(1100, 1300, 0, 0.06, 0.07, "triangle"); }
    };

    function show(which) {
        elStart.hidden = which !== "start"; elQ.hidden = which !== "q"; elR.hidden = which !== "r";
        var top = document.querySelector(".tt-main");
        if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    /* 시작 화면: 지난 결과 */
    function showStart() {
        var last = load();
        var el = $("ttLast");
        if (last && TYPES[last.type]) {
            var d = new Date(last.at);
            el.innerHTML = "";
            el.appendChild(document.createTextNode(L("지난 결과: ", "Last result: ")));
            var b = document.createElement("b"); b.textContent = last.type + " " + TYPES[last.type][0]; el.appendChild(b);
            el.appendChild(document.createTextNode(L(" (" + (d.getMonth() + 1) + "월 " + d.getDate() + "일) · ", " (" + (d.getMonth() + 1) + "/" + d.getDate() + ") · ")));
            var l = document.createElement("button"); l.type = "button"; l.className = "tt-link"; l.textContent = L("다시 보기", "See it again");
            l.addEventListener("click", function () { fromStart = true; renderResult(last.type, last.score); });
            el.appendChild(l);
            el.hidden = false;
        } else el.hidden = true;
        show("start");
    }

    /* 질문 화면 */
    function renderQ() {
        var n = answers.length;
        if (n >= ORDER.length) return finish();
        var q = QS[ORDER[n]];
        $("ttNum").textContent = (n + 1) + " / " + ORDER.length;
        var left = Math.max(1, Math.ceil((ORDER.length - n) * 8 / 60));
        $("ttLeft").textContent = L("약 " + left + "분 남음", "About " + left + " min left");
        $("ttBar").style.width = (n / ORDER.length * 100) + "%";
        $("ttQ").textContent = q.q;
        $("ttA").textContent = q.A;
        $("ttB").textContent = q.B;
        $("ttPrev").disabled = n === 0;
        show("q");
        var card = $("ttCard");
        card.classList.remove("tt-in"); void card.offsetWidth; card.classList.add("tt-in");
    }
    function pick(ab) {
        if (elQ.hidden) return;
        (ab === "A" ? SND.a : SND.b)();
        answers.push(ab);
        renderQ();
    }
    function prev() {
        if (!answers.length) return;
        SND.back();
        answers.pop();
        renderQ();
    }

    function finish() {
        var score = [[0, 0], [0, 0], [0, 0], [0, 0]];   // [왼쪽 글자 수, 오른쪽 글자 수]
        answers.forEach(function (ab, i) {
            var q = QS[ORDER[i]];
            var letter = ab === "A" ? q.a : (AXES[q.ax][0] === q.a ? AXES[q.ax][1] : AXES[q.ax][0]);
            score[q.ax][AXES[q.ax][0] === letter ? 0 : 1]++;
        });
        var type = score.map(function (s, i) { return s[0] > s[1] ? AXES[i][0] : AXES[i][1]; }).join("");
        save({ type: type, score: score, at: Date.now() });
        setTimeout(SND.done, 140);
        fromStart = false;
        renderResult(type, score);
    }

    /* 결과 화면 */
    function renderResult(type, score) {
        var t = TYPES[type];
        $("ttType").textContent = type;
        $("ttNick").textContent = t[0];
        $("ttDesc").textContent = t[1];
        $("ttFit").textContent = L("어울리는 것: ", "Good fit: ") + t[2];
        var g = $("ttGrid"); g.innerHTML = "";
        GRID.forEach(function (k) {
            var s = document.createElement("span");
            s.textContent = k;
            if (k === type) s.className = "on";
            g.appendChild(s);
        });
        var bars = $("ttBars"); bars.innerHTML = "";
        score.forEach(function (s, i) {
            var win = s[0] > s[1] ? 0 : 1;
            var row = document.createElement("div"); row.className = "tt-barrow";
            var l = document.createElement("span"); l.className = "tt-bl"; l.textContent = AXES[i][win] + " " + s[win];
            var tr = document.createElement("div"); tr.className = "tt-track";
            var fill = document.createElement("i"); fill.style.width = (s[win] / 5 * 100) + "%"; tr.appendChild(fill);
            var r = document.createElement("span"); r.className = "tt-br"; r.textContent = AXES[i][1 - win] + " " + s[1 - win];   /* 12-12: 오른쪽도 "I 2"처럼 알파벳 숫자 */
            row.appendChild(l); row.appendChild(tr); row.appendChild(r);
            bars.appendChild(row);
        });
        cur = { type: type, score: score };
        $("ttCopyMsg").textContent = "";
        $("ttShareMsg").textContent = "";
        show("r");
    }

    /* 친구에게 보내기 (2026-12-12)
       - 폰(손가락 화면 + 공유 기능): 공유 창을 열어 카카오톡 등을 고름
       - PC 등: 글을 복사 → 카톡 대화창에 붙여 넣기
       - 주소는 맨 끝 줄에 따로 → 카톡이 미리보기 카드(og:image)를 만들어 줌
       - 결과 보내기 주소에는 ?r=유형 → 받은 친구 화면 위쪽에 "친구가 보낸 결과" 표시 */
    var URL_TT = L("https://wowezbox.com/typetest.html", "https://wowezbox.com/typetest-en.html");
    var cur = null;   // 지금 결과 화면에 보이는 { type, score }
    function copyText(text, msg) {
        function ok() {
            msg.textContent = EN ? "Copied! Now paste it into a chat." : /KAKAOTALK/i.test(navigator.userAgent)
                ? "복사했어요! 이 화면을 닫고 카톡 대화창에 붙여 넣어 주세요."   // 카톡 안 브라우저는 공유 창이 없음
                : "복사했어요! 카톡 대화창에 붙여 넣어 주세요.";
        }
        function fallback() {   // 클립보드 API가 막힌 경우
            var ta = document.createElement("textarea");
            ta.value = text; ta.setAttribute("readonly", "");
            ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
            document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
            var done = false;
            try { done = document.execCommand("copy"); } catch (e) { done = false; }
            document.body.removeChild(ta);
            if (done) ok(); else msg.textContent = L("복사가 안 돼요. 아래 글을 길게 눌러 복사해 주세요.", "Couldn't copy. Please select the text below and copy it.") + "\n" + text;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
        else fallback();
    }
    function canShare() {
        try { return !!navigator.share && window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; }
    }
    function send(body, url, msg) {
        var text = body + "\n" + url;
        msg.textContent = "";
        if (canShare()) {
            navigator.share({ text: text }).then(function () {
                msg.textContent = "";
            }, function (err) {
                if (err && err.name === "AbortError") return;   // 사용자가 공유 창을 닫음
                copyText(text, msg);
            });
        } else copyText(text, msg);
    }
    function shareStart() {
        if (EN) return send("🧭 16 Personality Types Test\n✅ 20 quick A/B questions\n🔍 See which of the 16 types is closest to you\n⏱️ About 3 minutes\n👇 Try it", URL_TT + "?ref=friend", $("ttShareMsg"));
        send("🧭 16가지 성격 유형 테스트\n" +
            "✅ 질문 20개에 A/B로만 답하면\n" +
            "🔍 16개 성격 유형 중 본인과 가장 가까운 유형을 알려 주는 테스트\n" +
            "⏱️ 3분 소요\n" +
            "💌 결과 보내기 가능\n" +
            "👇 지금 해 보기", URL_TT + "?ref=friend", $("ttShareMsg"));
    }
    function sendResult() {
        if (!cur || !TYPES[cur.type]) return;
        var t = TYPES[cur.type], s = cur.score;
        var axes = s.map(function (v, i) { var w = v[0] > v[1] ? 0 : 1; return AXES[i][w] + " " + v[w] + " : " + v[1 - w] + " " + AXES[i][1 - w]; }).join(" · ");   // 화면 막대처럼 많은 쪽 먼저
        if (EN) return send("🧭 [My 16 Personality Types result]\n✨ I'm " + cur.type + ", " + t[0] + "\n💬 " + t[1] + "\n🎯 Good fit: " + t[2] + "\n📊 " + axes + "\n\n🙌 Take it and send me yours! (20 questions, 3 min)\n👇 See my result and try it", URL_TT + "?r=" + cur.type, $("ttCopyMsg"));
        var body = "🧭 [16가지 성격 유형 테스트 결과]\n" +
            "✨ 나의 유형: " + cur.type + " " + t[0] + "\n" +
            "💬 " + t[1] + "\n" +
            "🎯 어울리는 것: " + t[2] + "\n" +
            "📊 " + axes + "\n\n" +
            "🙌 너도 해 보고 결과 보내 줘! (질문 20개, 3분)\n" +
            "👇 내 결과 보기 · 나도 해 보기";
        send(body, URL_TT + "?r=" + cur.type, $("ttCopyMsg"));
    }

    /* 시작 화면 타일: 열 때마다 16유형 중 하나를 골라 보여 줌 (친구 결과 주소면 그 유형) */
    function setTiles(type) {
        var box = $("ttTiles"); if (!box) return;
        var sp = box.getElementsByTagName("span");
        for (var i = 0; i < 4 && i < sp.length; i++) sp[i].textContent = type.charAt(i);
    }
    function friendType() {
        var m = /[?&]r=([A-Za-z]{4})/.exec(location.search);
        var k = m ? m[1].toUpperCase() : "";
        return TYPES[k] ? k : "";
    }

    /* 친구가 보낸 결과 주소(?r=ENFJ)로 들어온 경우: 그 유형과 설명을 카드로 */
    function showFriend(k) {
        var el = $("ttFriend");
        if (!k || !el) return;
        var t = TYPES[k];
        el.innerHTML = "";
        function add(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; el.appendChild(e); return e; }
        add("small", "tf-label", L("💌 친구가 보낸 결과", "💌 Your friend's result"));
        var h = add("p", "tf-type", k + " ");
        var nk = document.createElement("span"); nk.textContent = t[0]; h.appendChild(nk);
        add("p", "tf-desc", t[1]);
        add("p", "tf-fit", L("🎯 어울리는 것: ", "🎯 Good fit: ") + t[2]);
        add("p", "tf-cta", L("나는 어떤 유형일까? 아래에서 바로 해 보세요 👇", "What's your type? Find out below 👇"));
        el.hidden = false;
    }
    /* 닫기 (2026-12-12)
       - 우리 홈에서 새 창으로 연 경우(opener 있음 / 창 이름 typetesthtmlGame): 창 닫기, 안 닫히면 홈
       - 카톡 링크·검색 등으로 바로 들어온 경우: 우리 홈 첫 화면으로 이동 (카톡 안 브라우저가 통째로 닫히지 않게) */
    function closeWin() {
        var popup = false;
        try { popup = (!!window.opener && !window.opener.closed) || /^typetest(en)?htmlGame$/.test(window.name); } catch (e) { popup = /^typetest(en)?htmlGame$/.test(window.name); }
        if (!popup) { location.href = L("index.html", "index-en.html"); return; }
        window.close();
        setTimeout(function () { if (!window.closed) location.href = L("index.html", "index-en.html"); }, 250);
    }

    $("ttGo").addEventListener("click", function () { answers = []; renderQ(); });
    $("ttShare").addEventListener("click", shareStart);
    $("ttSClose").addEventListener("click", closeWin);
    $("ttAbtn").addEventListener("click", function () { this.blur(); pick("A"); });
    $("ttBbtn").addEventListener("click", function () { this.blur(); pick("B"); });
    $("ttPrev").addEventListener("click", prev);
    $("ttAgain").addEventListener("click", function () { answers = []; renderQ(); });
    $("ttCopy").addEventListener("click", sendResult);
    $("ttClose").addEventListener("click", function () { if (fromStart) { fromStart = false; showStart(); } else closeWin(); });
    $("ttQClose").addEventListener("click", function () { answers = []; fromStart = false; closeWin(); });   // 2026-12-12 18:1x: 테스트 중 닫기 → 홈 첫 화면(홈에서 연 창이면 창 닫기)
    $("ttHome").addEventListener("click", closeWin);
    document.addEventListener("keydown", function (e) {
        if (e.altKey || e.ctrlKey || e.metaKey || elQ.hidden) return;
        var k = e.key.toLowerCase();
        if (k === "a" || k === "1") { e.preventDefault(); pick("A"); }
        else if (k === "b" || k === "2") { e.preventDefault(); pick("B"); }
        else if (k === "backspace" || k === "arrowleft") { e.preventDefault(); prev(); }
    });

    /* 버튼음: A·B·이전은 pick()/prev()에서, 나머지 단추는 여기서 */
    document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("button, .tt-brand");
        if (!b || b.disabled || b.id === "ttAbtn" || b.id === "ttBbtn" || b.id === "ttPrev" || b.id === "ttSnd") return;
        if (/^(ttShare|ttCopy|ttSClose|ttClose|ttQClose)$/.test(b.id)) return;   // 12-13 01:0x: 친구에게 테스트 보내기·결과 보내기·닫기 단추는 소리 없음
        (b.id === "ttGo" || b.id === "ttAgain" ? SND.start : SND.tick)();
    }, true);
    var sb = document.createElement("button");
    sb.type = "button"; sb.id = "ttSnd"; sb.className = "tt-snd";
    function paintSnd() { sb.textContent = muted ? "🔇" : "🔊"; sb.title = muted ? L("버튼음 켜기", "Turn sounds on") : L("버튼음 끄기", "Turn sounds off"); sb.setAttribute("aria-label", sb.title); }
    sb.addEventListener("click", function () {
        muted = !muted;
        try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) {}
        paintSnd();
        if (!muted) SND.tick();
    });
    paintSnd();
    var leftEl = $("ttLeft");   // 질문 화면 진행 줄 오른쪽 ("약 3분 남음" 옆) — 위 머리띠에 넣으면 폰에서 제목이 두 줄이 돼서
    if (leftEl) leftEl.parentNode.appendChild(sb);

    /* 아래 설명 글의 16가지 유형 표 */
    var tb = $("ttTable");
    if (tb) GRID.forEach(function (k) {
        var tr = document.createElement("tr");
        [k, TYPES[k][0], TYPES[k][1]].forEach(function (v, i) {
            var td = document.createElement(i === 0 ? "th" : "td"); td.textContent = v; tr.appendChild(td);
        });
        tb.appendChild(tr);
    });

    var fk = friendType();
    showFriend(fk);
    setTiles(fk || GRID[Math.floor(Math.random() * GRID.length)]);
    showStart();
    window.__tt = { QS: QS, ORDER: ORDER, TYPES: TYPES };
})();
