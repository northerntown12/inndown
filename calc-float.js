/* 2026-12-04: 홈 계산기를 시계처럼 옮기기 (calc-float.js, script.js 다음에 읽어요)
   - 표시창(숫자 나오는 곳)을 잡고 끌면 홈 칸에서 떨어져 나와 따라오고, 놓은 자리에 머물러요. (버튼은 그대로 누르기만)
   - PC: 브라우저 창 가장자리를 3분의 1쯤 넘게 끌면 따로 떠 있는 창으로 (크롬·엣지는 "항상 위" 창,
         시계가 이미 "항상 위" 창을 쓰고 있으면 보통 창). 옆 모니터로도 가져갈 수 있어요.
   - 표시창 더블클릭: 홈 자리 → 따로 띄우기 / 떠 있으면 → 원래 자리. 빈 자리(점선)를 눌러도 돌아와요.
   - 따로 뜬 창을 닫으면 원래 자리로. 홈페이지를 닫으면 떠 있는 창도 닫아요.
   - 폰: 이 기능 없음(12-04 19:0x 사용자 요청) — 끌기·더블탭·안내 글씨 모두 꺼요. 원래 계산기 그대로.
   - 표시창 왼쪽 아래에 희미한 안내 글씨(HINT_*). 숫자가 길어져 겹치면 잠깐 숨어요.
   - 되돌리려면 index.html·index-en.html에서 이 파일 줄을 빼면 돼요. */
(function () {
    var T = window.T || function (ko) { return ko; };
    var square = document.getElementById("calculator");
    var calc = square && square.querySelector(".calculator");
    var disp = calc && calc.querySelector(".display");
    if (!calc || !disp) return;

    var MOBILE_QUERY = "screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)";
    function isMobile() { return window.matchMedia(MOBILE_QUERY).matches; }
    var CAN_PIP = "documentPictureInPicture" in window;
    var OUT_AT = 0.33;   // 창 밖으로 이만큼(3분의 1) 넘게 끌면 따로 띄우기 (시계와 같음)

    /* 안내 글씨 */
    var HINT_HOME = T("✥ 잡고 끌어서 옮기기", "✥ Drag me anywhere");
    var HINT_AWAY = T("✥ 끌어서 옮기기 · 더블클릭: 제자리", "✥ Drag · double-click: back");
    var HINT_WIN = T("더블클릭: 제자리로", "Double-click: back");
    var TIP_HOME = CAN_PIP ? T("여기를 잡고 끌어서 옮기기 · 창 밖으로 끌면 따로 떠요 · 더블클릭: 따로 띄우기", "Drag here to move · drag outside the window to pop out · Double-click: pop out")
                           : T("여기를 잡고 끌어서 옮기기 · 더블클릭: 따로 띄우기", "Drag here to move · Double-click: pop out");
    var TIP_AWAY = T("끌어서 옮기기 · 더블클릭: 원래 자리로", "Drag to move · Double-click: back to its place");
    var PH_TEXT = T("계산기를 옮겨 두었어요.\n여기를 누르면 돌아와요", "The calculator is elsewhere.\nClick here to bring it back");

    var CSS =
        "#calculator { position: relative; }" +
        "#calculator .cf-ph { display: none; position: absolute; inset: 0; box-sizing: border-box; border: 1px dashed #9aa3b8; border-radius: 8px; padding: 10px;" +
        " align-items: center; justify-content: center; text-align: center; white-space: pre-line; font-size: 12px; line-height: 1.5; color: #7b8196; cursor: pointer; background: rgba(255,255,255,.5); }" +
        "#calculator.cf-away .cf-ph { display: flex; }" +
        ".calculator .display { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }" +
        ".calculator .display a { cursor: pointer; }" +
        "html.cf-dragging, html.cf-dragging * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }" +
        ".calculator.cf-float { position: fixed !important; z-index: 2147482000; margin: 0; box-shadow: 0 12px 30px rgba(20,10,60,.5); }" +
        ".calculator.cf-float:not(.cf-moved) { right: 16px; bottom: 16px; }" +
        ".calculator .cf-hint { position: absolute; left: 8px; bottom: 3px; z-index: 1; font-size: 9.5px; line-height: 1.1; font-weight: normal;" +
        " color: rgba(255,255,255,.38); letter-spacing: .02em; white-space: nowrap; pointer-events: none; transition: opacity .2s; }" +
        ".calculator .cf-hint.cf-hide { opacity: 0; }" +
        /* 폰: 옮기기 기능 없음 → 안내 글씨 숨기고 표시창도 보통으로 */
        "@media " + MOBILE_QUERY + " { .calculator .cf-hint { display: none; } .calculator .display { cursor: auto; touch-action: auto; user-select: auto; -webkit-user-select: auto; } }";
    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);

    var ph = document.createElement("div");
    ph.className = "cf-ph";
    ph.textContent = PH_TEXT;
    square.appendChild(ph);

    var hint = document.createElement("span");
    hint.className = "cf-hint";
    hint.setAttribute("aria-hidden", "true");
    disp.appendChild(hint);

    var win = null;   // 따로 떠 있는 창

    function hintUpdate() {
        var floating = calc.classList.contains("cf-float");
        hint.textContent = win ? HINT_WIN : floating ? HINT_AWAY : HINT_HOME;
        disp.title = win || floating ? TIP_AWAY : TIP_HOME;
        fitHint();
    }
    // 숫자가 길어져 안내 글씨와 겹치면 안내 글씨를 잠깐 숨겨요
    var cur = disp.querySelector(".current-operand"), prev = disp.querySelector(".previous-operand");
    function fitHint() {
        hint.classList.remove("cf-hide");
        var h = hint.getBoundingClientRect();
        [cur, prev].forEach(function (el) {
            if (!el || !el.textContent) return;
            var r = el.getBoundingClientRect();
            var right = r.right, left = right - textWidth(el);
            if (left < h.right + 6 && r.bottom > h.top && r.top < h.bottom) hint.classList.add("cf-hide");
        });
    }
    function textWidth(el) {   // 오른쪽 정렬이라 글자 실제 폭만 재요
        var range = el.ownerDocument.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().width;
    }
    calc.addEventListener("click", function () { setTimeout(fitHint, 0); });

    function sendAway() { square.classList.add("cf-away"); }
    function clearFloat() {
        calc.classList.remove("cf-float", "cf-moved", "cf-inwin");
        ["left", "top", "right", "bottom", "width", "height"].forEach(function (k) { calc.style[k] = ""; });
    }

    // 원래 자리로
    function backHome() {
        var w = win;
        win = null;
        clearFloat();
        if (calc.parentNode !== square) square.insertBefore(calc, ph);
        square.classList.remove("cf-away");
        if (w && !w.closed) { try { w.close(); } catch (e) {} }
        hintUpdate();
    }

    // 홈 칸에 있을 때의 크기
    var homeSize = { w: 266, h: 266 };
    function measureHome() {
        if (calc.parentNode !== square) return;
        var r = calc.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) homeSize = { w: Math.round(r.width), h: Math.round(r.height) };
    }

    // 홈페이지 위에 떠 있게 (창을 못 띄울 때·폰)
    function floatInPage() {
        measureHome();
        var w = Math.min(homeSize.w, window.innerWidth - 32);
        calc.style.width = w + "px";
        calc.style.height = Math.round(homeSize.h * w / homeSize.w) + "px";
        document.body.appendChild(calc);
        calc.classList.add("cf-float");
        sendAway();
        hintUpdate();
    }

    /* ---------- 따로 떠 있는 창 ---------- */
    var WIN_CSS =
        "html,body{margin:0!important;padding:0!important;height:100%;overflow:hidden;background:#2b2f5c!important}" +
        "body{display:flex}" +
        ".calculator{position:relative!important;flex:1;width:auto!important;height:100vh!important;left:auto!important;top:auto!important;box-shadow:none!important;box-sizing:border-box}" +
        ".calculator .display{cursor:default}" +
        ".calculator .cf-hint{display:block!important}";   // 작은 창은 폭이 좁아 '폰' 규칙에 걸리므로 다시 보이게

    function copyStyles(doc) {
        Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) {
            var n = doc.createElement("link");
            n.rel = "stylesheet";
            n.href = l.href;   // 절대 주소로
            doc.head.appendChild(n);
        });
        Array.prototype.forEach.call(document.querySelectorAll("style"), function (s) {
            var n = doc.createElement("style");
            n.textContent = s.textContent;
            doc.head.appendChild(n);
        });
        var n2 = doc.createElement("style");
        n2.textContent = WIN_CSS;
        doc.head.appendChild(n2);
    }

    function setupWindow(w, isPip) {
        var doc = w.document;
        try { doc.documentElement.lang = document.documentElement.lang; } catch (e) {}
        copyStyles(doc);
        doc.title = T("계산기", "Calculator");
        var done = false;
        function closed() {
            if (done) return;
            done = true;
            if (win === w) { win = null; backHome(); }
        }
        w.addEventListener("pagehide", closed);
        w.addEventListener("beforeunload", closed);
        if (!isPip) { var chk = setInterval(function () { if (w.closed) { clearInterval(chk); closed(); } }, 700); }
    }

    function openPopup(size, sx, sy) {
        var left = sx != null ? Math.round(sx - size.w / 2) : null, top = sy != null ? Math.round(sy - 30) : null;
        var feat = "popup=yes,width=" + size.w + ",height=" + size.h + (left != null ? ",left=" + left + ",top=" + top : "");
        var w = null;
        try { w = window.open("", "wezCalcWin", feat); } catch (e) { w = null; }
        if (!w) return null;
        try { w.document.head.innerHTML = ""; w.document.body.innerHTML = ""; } catch (e) { return null; }
        setupWindow(w, false);
        return w;
    }

    // 따로 떠 있는 창으로. 성공하면 true
    async function openFloating(sx, sy) {
        var size = { w: homeSize.w, h: homeSize.h };
        var w = null;
        // "항상 위" 창은 한 페이지에 하나만 → 시계가 쓰고 있으면 보통 창으로
        if (CAN_PIP && !window.documentPictureInPicture.window) {
            try {
                w = await window.documentPictureInPicture.requestWindow({ width: size.w, height: size.h });
                setupWindow(w, true);
            } catch (e) { w = null; }
        }
        if (!w) w = openPopup(size, sx, sy);
        if (!w) return false;
        clearFloat();
        win = w;
        calc.classList.add("cf-inwin");
        w.document.body.appendChild(calc);
        sendAway();
        hintUpdate();
        return true;
    }

    // 더블클릭: 홈 자리 → 따로 띄우기, 떠 있으면 → 원래 자리
    async function toggle() {
        if (win || calc.classList.contains("cf-float")) { backHome(); return; }
        if (isMobile()) { floatInPage(); return; }
        measureHome();
        var ok = await openFloating();
        if (!ok) floatInPage();
    }

    /* ---------- 끌어서 옮기기 (PC 마우스 + 폰 손가락) ---------- */
    var drag = null;
    disp.addEventListener("pointerdown", function (e) {
        if (isMobile()) return;   // 폰: 끌기 없음
        if (win || calc.ownerDocument !== document) return;
        if (e.target.closest && e.target.closest("a, button")) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        measureHome();
        var r = calc.getBoundingClientRect();
        drag = {
            id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, leaving: false,
            dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height,
            noWin: isMobile() || e.pointerType !== "mouse"
        };
        drag.out0 = outXY(r.left, r.top);   // 처음부터 화면 아래로 걸쳐 있으면(스크롤 안 한 상태) 그만큼은 빼고 셈
        try { disp.setPointerCapture(e.pointerId); } catch (err) {}
    });
    function detach() {
        if (calc.classList.contains("cf-moved")) return;
        calc.style.width = drag.w + "px";
        calc.style.height = drag.h + "px";
        document.body.appendChild(calc);
        calc.classList.add("cf-float", "cf-moved");
        sendAway();
    }
    function outXY(x, y) {   // 계산기가 창 밖으로 나간 비율 [가로, 세로]
        return [Math.max(0, -x, x + drag.w - window.innerWidth) / drag.w,
                Math.max(0, -y, y + drag.h - window.innerHeight) / drag.h];
    }
    function endDrag() {
        if (!drag) return;
        var d = drag;
        drag = null;
        try { disp.releasePointerCapture(d.id); } catch (err) {}
        document.documentElement.classList.remove("cf-dragging");
        if (d.moved && !win) clampIn();
    }
    function clampIn() {
        if (!calc.classList.contains("cf-moved")) return;
        var r = calc.getBoundingClientRect();
        calc.style.left = Math.max(0, Math.min(r.left, window.innerWidth - r.width)) + "px";
        calc.style.top = Math.max(0, Math.min(r.top, window.innerHeight - r.height)) + "px";
    }
    document.addEventListener("pointermove", function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
            if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
            drag.moved = true;
            detach();
            hintUpdate();
            document.documentElement.classList.add("cf-dragging");
        }
        e.preventDefault();
        if (drag.leaving) return;
        var x = e.clientX - drag.dx, y = e.clientY - drag.dy;
        var o = outXY(x, y);
        var out = Math.max(o[0] - drag.out0[0], o[1] - drag.out0[1]);
        if (!drag.noWin && out >= OUT_AT) {
            drag.leaving = true;
            var d = drag;
            openFloating(e.screenX, e.screenY).then(function (ok) {
                if (ok) { if (drag === d) endDrag(); }
                else if (drag === d) { d.leaving = false; d.noWin = true; }
            });
            return;
        }
        if (drag.noWin) {   // 창을 못 띄우는 경우(폰 등)는 화면 안에 머물게
            x = Math.max(0, Math.min(x, window.innerWidth - drag.w));
            y = Math.max(0, Math.min(y, window.innerHeight - drag.h));
        }
        calc.style.left = x + "px"; calc.style.top = y + "px";
        calc.style.right = "auto"; calc.style.bottom = "auto";
    });
    document.addEventListener("pointerup", endDrag);
    document.addEventListener("pointercancel", endDrag);
    window.addEventListener("resize", function () { if (!win) clampIn(); fitHint(); });
    window.addEventListener("pagehide", function () { if (win && !win.closed) { try { win.close(); } catch (e) {} } });

    disp.addEventListener("dblclick", function (e) {
        if (isMobile() && !win && !calc.classList.contains("cf-float")) return;   // 폰: 띄우기 없음
        if (e.target.closest && e.target.closest("a, button")) return;
        e.preventDefault();
        toggle();
    });
    ph.addEventListener("click", backHome);

    /* 12-04 19:1x: 따로 뜬 창 안에서 "크게 ⤢"를 누르면, 그 창(옆 모니터)에서 도구 창("toolsWin")으로 열어요.
       그래야 계산기 크게 보기 페이지의 "← 홈으로"를 눌렀을 때 새 홈이 또 열리지 않고 그 페이지만 닫혀요 (lang.js의 toolsWin 처리).
       (홈 화면 안에 있을 때는 index.html 맨 아래 스크립트가 같은 방식으로 열어요) */
    calc.addEventListener("click", function (e) {
        if (!win) return;
        var a = e.target.closest && e.target.closest("a.calc-more");
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        var url = a.href, s = win.screen || screen;
        var w = Math.min(1000, s.availWidth - 40), h = Math.min(900, s.availHeight - 60);
        var x = Math.round((s.availLeft || 0) + Math.max(0, (s.availWidth - w) / 2));
        var y = Math.round((s.availTop || 0) + Math.max(0, (s.availHeight - h) / 2));
        var t = null;
        try { t = win.open(url, "toolsWin", "width=" + w + ",height=" + h + ",left=" + x + ",top=" + y + ",resizable=yes,scrollbars=yes"); } catch (err) { t = null; }
        if (!t) { try { t = window.open(url, "toolsWin", "width=" + w + ",height=" + h + ",resizable=yes,scrollbars=yes"); } catch (err) { t = null; } }   // 그 창에서 못 열면 홈에서
        if (t) { try { t.focus(); } catch (err) {} }
        else { try { win.open(url, "_blank"); } catch (err) {} }
    });

    // 창을 줄여 폰 크기가 되면 떠 있던 계산기는 제자리로 (따로 뜬 창은 그대로)
    var mq = window.matchMedia(MOBILE_QUERY);
    function onMq() { if (mq.matches && calc.classList.contains("cf-float")) backHome(); }
    if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);

    hintUpdate();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHint);
})();
