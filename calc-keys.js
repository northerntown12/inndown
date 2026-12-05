/* =====================================================================
   calc-keys.js — 홈 계산기를 키보드로 (2026-12-05)
   - 숫자: 위쪽 숫자 줄 0~9, 오른쪽 숫자 키패드 0~9 (NumLock이 꺼져 있어도 됨)
   - 연산: + - * /  (키패드 + - * / 포함, x 도 곱하기)
   - =  : Enter, 키패드 Enter, =
   - DEL: Backspace     AC: Esc, Delete
   - 소수점: .  (키패드 . 포함, 쉼표 , 도 소수점)
   - 메모·날씨 검색·우편번호 같은 입력칸에 글을 쓰는 중이면 계산기는 반응하지 않음
   - 화면의 버튼을 대신 눌러 주는 방식이라 키소리·계산은 마우스로 누를 때와 똑같음
   - 계산기를 옮겨 둔 상태·따로 띄운 창(calc-float.js)에서도 됨
   되돌리려면 index.html·index-en.html의 calc-keys.js 한 줄만 빼기.
   ===================================================================== */
(function () {
    "use strict";

    var calc = document.querySelector(".calculator");
    if (!calc) return;

    /* 키 → 버튼 글자 */
    var BY_CODE = {
        Numpad0: "0", Numpad1: "1", Numpad2: "2", Numpad3: "3", Numpad4: "4",
        Numpad5: "5", Numpad6: "6", Numpad7: "7", Numpad8: "8", Numpad9: "9",
        NumpadDecimal: ".", NumpadAdd: "+", NumpadSubtract: "-",
        NumpadMultiply: "×", NumpadDivide: "÷", NumpadEnter: "="
    };
    var BY_KEY = {
        "+": "+", "-": "-", "*": "×", "x": "×", "X": "×", "/": "÷",
        "=": "=", "Enter": "=", ".": ".", ",": ".",
        "Backspace": "DEL", "Escape": "AC", "Delete": "AC", "Clear": "AC"
    };

    function findButton(label) {
        var list = calc.querySelectorAll("button");
        for (var i = 0; i < list.length; i++) {
            if (list[i].textContent.trim() === label) return list[i];
        }
        return null;
    }

    /* 글을 쓰는 중인지 (입력칸·글칸·편집 가능한 곳) */
    function typing(doc) {
        var a = doc.activeElement;
        if (!a) return false;
        if (a.isContentEditable) return true;
        var tag = a.tagName;
        if (tag === "TEXTAREA" || tag === "SELECT") return true;
        if (tag === "INPUT") {
            var t = (a.type || "text").toLowerCase();
            return ["button", "checkbox", "radio", "range", "submit", "reset", "color", "file", "image"].indexOf(t) < 0;
        }
        return false;
    }

    /* 눌린 버튼을 잠깐 눌린 모양으로 */
    var PRESS_CSS = ".calculator button.ck-press{filter:brightness(1.18);transform:scale(.94);transition:none}";

    function addCss(doc) {
        if (doc.getElementById("calc-keys-css")) return;
        var s = doc.createElement("style");
        s.id = "calc-keys-css";
        s.textContent = PRESS_CSS;
        (doc.head || doc.documentElement).appendChild(s);
    }

    function onKey(e) {
        var doc = (e.target && e.target.ownerDocument) || document;
        if (calc.ownerDocument !== doc) return;            // 계산기가 다른 창에 가 있으면 그 창에서만
        if (e.ctrlKey || e.metaKey || e.altKey) return;    // Ctrl+C 같은 단축키는 그대로
        if (e.isComposing || e.keyCode === 229) return;    // 한글 입력 중
        if (typing(doc)) return;

        var label = BY_CODE[e.code];
        if (!label) label = /^[0-9]$/.test(e.key) ? e.key : BY_KEY[e.key];
        if (!label) return;

        // Enter는 다른 버튼·링크에 포커스가 있으면 그 버튼의 일로 둠 (계산기 버튼이면 우리가 처리)
        if (label === "=" && e.key === "Enter" && e.code !== "NumpadEnter") {
            var a = doc.activeElement;
            if (a && a !== doc.body && (a.tagName === "A" || a.tagName === "BUTTON") && !calc.contains(a)) return;
        }
        // Esc는 열린 창(라디오 목록 등)을 닫는 데도 쓰니, 계산기에는 AC만 하고 막지는 않음
        var btn = findButton(label);
        if (!btn) return;
        if (label !== "AC") e.preventDefault();             // Backspace로 뒤로 가기, 키패드 / 로 빠른 찾기 등 막기
        btn.click();
        btn.classList.add("ck-press");
        clearTimeout(btn._ckT);
        btn._ckT = setTimeout(function () { btn.classList.remove("ck-press"); }, 110);
    }

    /* 계산기가 들어 있는 창마다 한 번씩 연결 (홈 + 따로 띄운 창) */
    var hooked = [];
    function hook() {
        var doc = calc.ownerDocument, win = doc && doc.defaultView;
        if (!win || hooked.indexOf(win) >= 0) return;
        hooked.push(win);
        addCss(doc);
        win.addEventListener("keydown", onKey, true);
        win.addEventListener("pagehide", function () {
            var i = hooked.indexOf(win);
            if (i >= 0) hooked.splice(i, 1);
        });
    }
    hook();
    setInterval(hook, 700);
})();
