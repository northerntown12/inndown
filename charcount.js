window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* 글자 수 세기 (charcount.html / charcount-en.html, 2026-11-18)
   - 공백 포함·제외 글자 수, 단어·줄·문단 수, 바이트(UTF-8 / 한글 2바이트), 원고지 매수(대략)
   - 목표 글자 수(예: 자기소개서 500자)를 정하면 막대로 얼마나 찼는지 보여 줘요.
   - 글은 이 기기에만 기억("charcountText.v1"), 서버로 보내지 않아요. */
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const box = $("cc-text");
    if (!box) return;
    const EN = !!window.SITE_EN;
    const KEY = "charcountText.v1", KEY_GOAL = "charcountGoal.v1";
    const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter(EN ? "en" : "ko", { granularity: "grapheme" }) : null;

    /* 눈에 보이는 글자 하나(이모지·결합 문자 포함)를 1자로 */
    function chars(s) {
        if (!s) return 0;
        if (seg) { let k = 0; for (const _ of seg.segment(s)) k++; return k; }
        return Array.from(s).length;
    }
    function utf8(s) { return new TextEncoder().encode(s).length; }
    /* 예전 방식(EUC-KR·완성형): 한글·한자 등은 2바이트, 영문·숫자·공백은 1바이트, 줄바꿈은 2바이트로 세는 곳이 많아요 */
    function legacy(s) {
        let b = 0;
        for (const ch of s.replace(/\r\n/g, "\n")) {
            if (ch === "\n") b += 2;
            else b += ch.codePointAt(0) < 128 ? 1 : 2;
        }
        return b;
    }
    function n(x) { return Math.round(x).toLocaleString(EN ? "en-US" : "ko-KR"); }

    const goal = $("cc-goal"), goalMode = $("cc-goal-mode"), bar = $("cc-bar"), barTxt = $("cc-bar-txt");
    try {
        const t = localStorage.getItem(KEY); if (t) box.value = t;
        const g = JSON.parse(localStorage.getItem(KEY_GOAL) || "null");
        if (g) { goal.value = g.v || ""; goalMode.value = g.m || "with"; }
    } catch (e) {}

    let saveTimer = null;
    function update() {
        const s = box.value;
        const withSp = chars(s);
        const noSp = chars(s.replace(/\s+/g, ""));
        const words = (s.trim().match(/\S+/g) || []).length;
        const lines = s ? s.split(/\r\n|\r|\n/).length : 0;
        const paras = s.trim() ? s.trim().split(/\n\s*\n/).length : 0;
        $("cc-with").textContent = n(withSp);
        $("cc-no").textContent = n(noSp);
        $("cc-words").textContent = n(words);
        $("cc-lines").textContent = n(lines);
        $("cc-paras").textContent = n(paras);
        $("cc-utf8").textContent = n(utf8(s));
        $("cc-legacy").textContent = n(legacy(s));
        $("cc-paper").textContent = withSp ? (EN ? "about " : "약 ") + n(Math.ceil(withSp / 200)) + (EN ? "" : "매") : (EN ? "0" : "0매");

        const g = parseInt(String(goal.value).replace(/[^\d]/g, ""), 10) || 0;
        const cur = goalMode.value === "no" ? noSp : withSp;
        if (g > 0) {
            const pct = Math.min(100, cur / g * 100);
            bar.style.width = pct + "%";
            bar.parentNode.classList.toggle("is-over", cur > g);
            barTxt.textContent = cur > g
                ? T(`${n(cur)} / ${n(g)}자 · ${n(cur - g)}자 넘었어요`, `${n(cur)} / ${n(g)} · ${n(cur - g)} over`)
                : T(`${n(cur)} / ${n(g)}자 · ${n(g - cur)}자 남았어요`, `${n(cur)} / ${n(g)} · ${n(g - cur)} left`);
        } else {
            bar.style.width = "0%";
            bar.parentNode.classList.remove("is-over");
            barTxt.textContent = T("목표 글자 수를 넣으면 얼마나 찼는지 보여 드려요.", "Set a target to see how close you are.");
        }
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
            try {
                localStorage.setItem(KEY, s);
                localStorage.setItem(KEY_GOAL, JSON.stringify({ v: goal.value, m: goalMode.value }));
            } catch (e) {}
        }, 400);
    }

    box.addEventListener("input", update);
    goal.addEventListener("input", function () { const c = goal.value.replace(/\D/g, "").slice(0, 7); if (c !== goal.value) goal.value = c; update(); });   // 2026-12-30: 숫자만
    goalMode.addEventListener("change", update);
    document.querySelectorAll("[data-cc-goal]").forEach(function (b) {
        b.addEventListener("click", function () { goal.value = b.getAttribute("data-cc-goal"); update(); });
    });

    /* 버튼: 붙여넣기 · 복사 · 공백 정리 · 되돌리기 · 지우기 */
    const msg = $("cc-msg");
    let msgTimer = null;
    function say(t) { msg.textContent = t; clearTimeout(msgTimer); msgTimer = setTimeout(function () { msg.textContent = ""; }, 2200); }
    $("cc-copy").addEventListener("click", function () {
        if (!box.value) { say(T("먼저 글을 넣어 주세요", "Paste some text first")); box.focus(); return; }   // 2026-12-30: 빈 글인데 "복사했어요"가 나오던 것
        const done = function () { say(T("복사했어요 ✓", "Copied ✓")); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(box.value).then(done, function () { box.select(); try { document.execCommand("copy"); done(); } catch (e) {} });
        } else { box.select(); try { document.execCommand("copy"); done(); } catch (e) {} }
    });
    /* 2026-12-15 15:4x: [되돌리기] — 공백 정리 바로 전 글로 되돌려요. 공백 정리를 한 뒤에만 눌림 */
    let undoText = null;
    let undoBtn = $("cc-undo");
    if (!undoBtn) {      // html이 예전 것이어도 버튼이 생기게
        undoBtn = document.createElement("button");
        undoBtn.type = "button"; undoBtn.className = "tp-btn"; undoBtn.id = "cc-undo"; undoBtn.textContent = T("되돌리기", "Undo");
        $("cc-trim").parentNode.insertBefore(undoBtn, $("cc-trim").nextSibling);
    }
    undoBtn.disabled = true;
    undoBtn.title = T("공백 정리하기 전 글로 되돌려요", "Bring back the text from before tidying");
    (function () { const st = document.createElement("style"); st.textContent = "#cc-undo:disabled{opacity:.4;cursor:default}"; document.head.appendChild(st); })();
    undoBtn.addEventListener("click", function () {
        if (undoText === null) return;
        box.value = undoText; undoText = null; undoBtn.disabled = true;
        update(); box.focus();
        say(T("공백 정리 전으로 되돌렸어요 ✓", "Restored the text before tidying ✓"));
    });

    /* 2026-12-15 15:2x: 공백 정리 = 모든 줄바꿈·빈 줄을 없애 한 문단으로 이어 붙이고, 겹친 공백(전각·탭·nbsp 포함)은 한 칸, 보이지 않는 공백은 삭제
       (PDF·웹에서 복사해 줄이 끊긴 글을 정리하는 용도. 사용자 요청: "한문단처럼 붙여줘야 돼") */
    $("cc-trim").addEventListener("click", function () {
        const before = box.value;
        if (!before) { say(T("먼저 글을 넣어 주세요", "Paste some text first")); box.focus(); return; }
        const after = before
            .replace(/[\u200B\u2060\uFEFF\u00AD]/g, "")   /* 2026-12-30: 이모지를 잇는 글자(200D)는 남김 — 👨‍👩‍👧가 셋으로 쪼개지던 것 */
            .replace(/\s+/g, " ")
            .trim();
        if (after === before) { say(T("이미 한 문단이에요 (정리할 공백이 없어요)", "Already one tidy paragraph")); return; }
        undoText = before; undoBtn.disabled = false;
        box.value = after;
        update();
        say(T("한 문단으로 붙이고 겹친 공백을 정리했어요 ✓", "Joined into one paragraph, extra spaces removed ✓"));
    });
    /* 2026-12-15: 붙여넣기 — 클립보드 글을 커서 자리에 넣어요 (전체 선택돼 있거나 비어 있으면 바꿔 넣기).
       브라우저가 클립보드 읽기를 막으면 Ctrl+V 안내 */
    (function () {
        let pb = $("cc-paste");
        if (!pb) {      // html이 예전 것이어도 버튼이 생기게
            pb = document.createElement("button");
            pb.type = "button"; pb.className = "tp-btn"; pb.id = "cc-paste"; pb.textContent = T("붙여넣기", "Paste");
            $("cc-copy").parentNode.insertBefore(pb, $("cc-copy"));
        }
        function fallback() {
            box.focus();
            say(T("Ctrl+V(폰은 칸을 길게 눌러 붙여넣기)로 넣어 주세요", "Press Ctrl+V (or long-press on a phone) to paste"));
        }
        pb.addEventListener("click", function () {
            if (!(navigator.clipboard && navigator.clipboard.readText)) { fallback(); return; }
            const a = box.selectionStart, b = box.selectionEnd, v = box.value;
            navigator.clipboard.readText().then(function (t) {
                if (!t) { say(T("복사해 둔 글이 없어요", "Clipboard is empty")); return; }
                const whole = !v || (a === 0 && b === v.length);
                const s0 = whole ? 0 : a, s1 = whole ? v.length : b;
                box.value = v.slice(0, s0) + t + v.slice(s1);
                const at = s0 + t.length;
                box.focus();
                try { box.setSelectionRange(at, at); } catch (e) {}
                update();
                say(T("붙여 넣었어요 ✓", "Pasted ✓"));
            }, fallback);
        });
    })();
    $("cc-clear").addEventListener("click", function () {
        if (!box.value) return;
        box.value = ""; update(); box.focus(); say(T("지웠어요", "Cleared"));
    });
    update();
})();
