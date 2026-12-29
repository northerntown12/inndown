window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* =====================================================================
   tool-reset.js — 생활 도구 "처음부터 다시 계산" 버튼 (2026-12-12)
   결과를 확인한 뒤 누르면 입력칸을 처음 상태로 되돌리고, 맨 위 입력칸으로 올라가요.
   - 만 나이·D-day: 칸(①~④)마다 하나씩
   - 퇴직금·시급·연봉 실수령액: 결과 칸 아래 (원래 있던 "모두 지우기/처음으로"와 같은 일)
   - 글자 수·대출 이자: 결과 칸 아래 (HTML에 적힌 처음 값으로 = 12-12 22:5x부터 빈칸)
   - 퍼센트: 결과 칸 아래 (원래 "처음으로" 단추는 숨김)
   - 단위 환산: 환산 칸 아래 (2026-12-14). 두 숫자 칸을 비우고 위 칸에 커서, 고른 단위는 그대로
   각 도구 페이지에서 도구 js 다음에 <script src="tool-reset.js"></script> 한 줄. 되돌리려면 그 줄만 빼기
   ===================================================================== */
(function () {
    "use strict";
    var main = document.querySelector(".tp-main");
    if (!main) return;
    var $ = function (id) { return document.getElementById(id); };

    var st = document.createElement("style");
    st.textContent =
        ".tp-reset-row{display:flex;justify-content:center;margin-top:16px}" +
        ".tp-btn.tp-reset{font-weight:700;padding-left:18px;padding-right:18px}";
    document.head.appendChild(st);

    function fire(el) {
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    /* 칸 안의 입력을 HTML에 적힌 처음 값으로 (저장해 둔 값이 아니라) */
    function resetFields(scope) {
        scope.querySelectorAll("input, select, textarea").forEach(function (el) {
            if (el.type === "button" || el.type === "submit" || el.type === "hidden") return;
            if (el.type === "checkbox" || el.type === "radio") el.checked = el.defaultChecked;
            else if (el.tagName === "SELECT") {
                var d = 0;
                for (var i = 0; i < el.options.length; i++) if (el.options[i].defaultSelected) { d = i; break; }
                el.selectedIndex = d;
            } else el.value = el.defaultValue;
            fire(el);
        });
    }
    function firstInput(scope) {
        var list = scope.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not(.de-native), textarea, select");   // .de-native = date-easy.js가 숨긴 날짜 칸
        for (var i = 0; i < list.length; i++) if (list[i].offsetParent !== null) return list[i];   // 숨겨진 칸(퍼센트 "구하는 것" 등)은 건너뜀
        return null;
    }
    function addButton(card, focusScope, doReset, focusEl) {
        var row = document.createElement("div");
        row.className = "tp-reset-row";
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tp-btn tp-reset";
        b.textContent = "↺ " + T("처음부터 다시 계산", "Start over");
        b.title = T("입력한 값을 지우고 처음 상태로 돌아가요", "Clear the inputs and start a new calculation");
        b.addEventListener("click", function () {
            doReset();
            var top = focusScope.getBoundingClientRect().top;
            if (top < 0 || top > window.innerHeight * 0.6) focusScope.scrollIntoView({ behavior: "smooth", block: "start" });
            var f = focusEl || firstInput(focusScope);
            if (f) setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }, 350);
        });
        row.appendChild(b);
        card.appendChild(row);
    }
    function sectionOf(id) { var el = $(id); return el ? el.closest("section") : null; }

    /* 단위 환산 (2026-12-14): 두 숫자 칸 비우기 → 위 칸에 커서. 고른 단위는 그대로 */
    if ($("uc-a") && $("uc-b") && $("unit-widget")) {
        var uw = $("unit-widget"), ua = $("uc-a");
        var note = uw.querySelector(".tp-note");
        addButton(uw, uw, function () {
            ua.value = ""; fire(ua);
            $("uc-b").value = "";
        }, ua);
        if (note) uw.appendChild(note);          // 안내 글은 단추 아래로
        return;
    }

    /* 만 나이 · D-day: 칸마다 */
    if ($("age-birth")) {
        ["age-out", "dd-out", "an-out", "df-out"].forEach(function (id) {
            var sec = sectionOf(id);
            if (!sec) return;
            addButton(sec, sec, function () {
                resetFields(sec);
                if (id === "age-out") {
                    try { localStorage.removeItem("ageBirth.v1"); } catch (e) {}
                    var t = $("age-base-today"); if (t) t.click();     // 기준일은 오늘로
                }
                if (id === "df-out" && window.__ageToday) window.__ageToday();   // 2026-12-30: 날짜 계산도 처음 화면처럼 오늘 날짜로
            });
        });
        return;
    }

    /* 나머지: [결과 id, 원래 있는 처음으로 단추 id(없으면 null)] */
    /* [결과 id, 원래 있던 처음으로 단추 id, 그 뒤 비울 금액 칸 id]
       12-12 21:5x: 시급·연봉은 원래 단추가 최저시급·4천만 원 같은 예시 값으로 돌려놔서 "다시 계산"을 눌러도
       화면이 그대로처럼 보였음 → 금액 칸을 비워서 처음 화면(빈칸 + "넣어 주세요")으로.
       원래 단추(모두 지우기/처음으로)는 같은 일을 하는 단추가 두 개라 숨김 */
    var TOOLS = [
        ["pc-out", "pc-reset", null],       // 퍼센트 (12-12 22:5x 추가, 원래 단추가 이제 빈칸으로)
        ["sv-out", "sv-reset", null],       // 퇴직금 (원래 단추가 이미 다 비움)
        ["wg-out", "wg-reset", "wg-wage"],  // 시급·주휴수당
        ["sl-out", "sl-reset", "sl-pay"],   // 연봉 실수령액
        ["ln-out", null, null],             // 대출 이자
        ["cc-with", null, null]             // 글자 수
    ];
    for (var i = 0; i < TOOLS.length; i++) {
        var card = sectionOf(TOOLS[i][0]);
        if (!card) continue;
        var grid = card.closest(".tp-grid") || main;
        var oldBtn = TOOLS[i][1] ? $(TOOLS[i][1]) : null;
        var clearEl = TOOLS[i][2] ? $(TOOLS[i][2]) : null;
        if (oldBtn) {
            var row = oldBtn.closest(".sv-btns");
            if (row && row.querySelectorAll("button").length === 1) row.hidden = true; else oldBtn.hidden = true;
        }
        addButton(card, grid, (function (oldBtn, grid, clearEl) {
            return function () {
                if (oldBtn) oldBtn.click(); else resetFields(grid);
                if (clearEl) { clearEl.value = ""; fire(clearEl); }
            };
        })(oldBtn, grid, clearEl), clearEl);
        break;
    }
})();
