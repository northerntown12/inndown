/* 2026-12-04: 홈 "할 일 · 메모"를 계산기·시계처럼 옮기기 (memo-float.js, memo.js·memo-cover.js 다음에 읽어요)
   - 맨 위 제목 "할 일 · 메모"를 잡고 끌면 홈 칸에서 떨어져 나와 따라오고, 놓은 자리에 머물러요.
     (탭·체크·입력칸·버튼은 그대로 쓰기만, 커버가 덮여 있어도 제목은 잡을 수 있어요)
   - PC: 브라우저 창 가장자리를 3분의 1쯤 넘게 끌면 따로 떠 있는 창으로 (크롬·엣지는 "항상 위" 창,
         시계·계산기가 이미 "항상 위" 창을 쓰고 있으면 보통 창). 옆 모니터로도 가져갈 수 있어요.
   - 제목 더블클릭: 홈 자리 → 따로 띄우기 / 떠 있으면 → 원래 자리. 빈 자리(점선)를 눌러도 돌아와요.
   - 따로 뜬 창을 닫으면 원래 자리로. 홈페이지를 닫으면 떠 있는 창도 닫아요.
   - 폰: 이 기능 없음 (계산기·시계처럼) — 끌기·더블탭·안내 글씨 모두 꺼요.
   - 안내 글씨(HINT_*)는 메모지 줄 칸 오른쪽 아래(입력칸 바로 위)에 희미하게. 할 일이 그 줄까지 차거나 메모 글이 있으면 숨어요.
   - 되돌리려면 index.html·index-en.html에서 이 파일 줄을 빼면 돼요. */
(function () {
    var T = window.T || function (ko) { return ko; };
    var widget = document.getElementById("memo-widget");
    var square = widget && widget.parentNode;
    var pad = widget && widget.querySelector(".memo-pad");
    var handle = pad && pad.querySelector("h2");
    if (!widget || !square || !pad || !handle) return;

    var MOBILE_QUERY = "screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)";
    function isMobile() { return window.matchMedia(MOBILE_QUERY).matches; }
    var CAN_PIP = "documentPictureInPicture" in window;
    var OUT_AT = 0.33;   // 창 밖으로 이만큼(3분의 1) 넘게 끌면 따로 띄우기 (시계·계산기와 같음)

    /* 안내 글씨 */
    var HINT_HOME = T("✥ 제목을 잡고 끌어서 옮기기", "✥ Drag the title to move me");
    var HINT_AWAY = T("✥ 제목 끌기 · 더블클릭: 제자리", "✥ Drag title · double-click: back");
    var HINT_WIN = T("제목 더블클릭: 제자리로", "Double-click title: back");
    var TIP_HOME = CAN_PIP ? T("제목을 잡고 끌어서 옮기기 · 창 밖으로 끌면 따로 떠요 · 더블클릭: 따로 띄우기", "Drag the title to move · drag outside the window to pop out · Double-click: pop out")
                           : T("제목을 잡고 끌어서 옮기기 · 더블클릭: 따로 띄우기", "Drag the title to move · Double-click: pop out");
    var TIP_AWAY = T("끌어서 옮기기 · 더블클릭: 원래 자리로", "Drag to move · Double-click: back to its place");
    var PH_TEXT = T("메모를 옮겨 두었어요.\n여기를 누르면 돌아와요", "The memo pad is elsewhere.\nClick here to bring it back");

    var CSS =
        ".mf-home { position: relative; }" +
        ".mf-home .mf-ph { display: none; position: absolute; inset: 0; box-sizing: border-box; border: 1px dashed #c9b25a; border-radius: 4px; padding: 10px;" +
        " align-items: center; justify-content: center; text-align: center; white-space: pre-line; font-size: 12px; line-height: 1.5; color: #8a7a3a; cursor: pointer; background: rgba(255,250,215,.85); }" +
        ".mf-home.mf-away .mf-ph { display: flex; }" +
        ".memo-pad > h2 { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }" +
        "html.mf-dragging, html.mf-dragging * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }" +
        ".memo-widget.mf-float { position: fixed !important; z-index: 2147482000; margin: 0; box-shadow: 0 12px 30px rgba(70,55,0,.45); }" +
        ".memo-widget.mf-float:not(.mf-moved) { right: 16px; bottom: 16px; }" +
        ".memo-pad .mf-hint { position: absolute; z-index: 1; right: calc(var(--u) * 3.4); top: 0; font-size: max(8.5px, calc(var(--u) * 3.3));" +
        " line-height: 1.2; font-weight: normal; color: rgba(58,48,0,.38); letter-spacing: .01em; white-space: nowrap; pointer-events: none; transition: opacity .2s; }" +
        ".memo-pad .mf-hint.mf-hide { opacity: 0; }" +
        /* 폰: 옮기기 기능 없음 → 안내 글씨 숨기고 제목도 보통으로 */
        "@media " + MOBILE_QUERY + " { .memo-pad .mf-hint { display: none; } .memo-pad > h2 { cursor: auto; touch-action: auto; user-select: auto; -webkit-user-select: auto; } }";
    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);

    square.classList.add("mf-home");
    var ph = document.createElement("div");
    ph.className = "mf-ph";
    ph.textContent = PH_TEXT;
    square.appendChild(ph);

    var hint = document.createElement("span");
    hint.className = "mf-hint";
    hint.setAttribute("aria-hidden", "true");
    pad.appendChild(hint);

    var win = null;   // 따로 떠 있는 창

    function hintUpdate() {
        var floating = widget.classList.contains("mf-float");
        hint.textContent = win ? HINT_WIN : floating ? HINT_AWAY : HINT_HOME;
        handle.title = win || floating ? TIP_AWAY : TIP_HOME;
        fitHint();
    }
    // 안내 글씨 자리: 줄 칸 오른쪽 아래 (할 일 탭 = 입력칸 바로 위, 메모 탭 = 메모 칸 아래쪽)
    // 할 일이 그 줄까지 차 있거나, 메모 탭에 글이 있으면 숨겨요
    var addRow = pad.querySelector(".memo-add"), noteText = pad.querySelector(".memo-text"), list = pad.querySelector(".memo-list");
    var panelTodo = pad.querySelector("#memo-panel-todo");
    function fitHint() {
        var pr = pad.getBoundingClientRect();
        if (!pr.width) return;
        var hh = hint.offsetHeight || 12, top, hide = false;
        var todoOn = panelTodo && !panelTodo.hidden;
        if (todoOn && addRow) {
            top = addRow.getBoundingClientRect().top - pr.top - hh - 3;
            var lis = list ? list.children : [];
            var last = lis.length ? lis[lis.length - 1].getBoundingClientRect() : null;
            if (last && last.bottom > pr.top + top + 1) hide = true;
        } else if (noteText) {
            top = noteText.getBoundingClientRect().bottom - pr.top - hh - 4;
            if (noteText.value) hide = true;
        } else hide = true;
        hint.style.top = Math.max(0, Math.round(top || 0)) + "px";
        hint.classList.toggle("mf-hide", hide);
    }
    pad.addEventListener("click", function () { setTimeout(fitHint, 0); });
    pad.addEventListener("input", function () { setTimeout(fitHint, 0); });
    pad.addEventListener("keyup", function () { setTimeout(fitHint, 0); });
    if (window.MutationObserver && list) new MutationObserver(function () { fitHint(); }).observe(list, { childList: true });

    function sendAway() { square.classList.add("mf-away"); }
    function clearFloat() {
        widget.classList.remove("mf-float", "mf-moved", "mf-inwin");
        ["left", "top", "right", "bottom", "width", "height"].forEach(function (k) { widget.style[k] = ""; });
    }

    // 원래 자리로
    function backHome() {
        var w = win;
        win = null;
        clearFloat();
        if (widget.parentNode !== square) square.insertBefore(widget, ph);
        showForeign();
        square.classList.remove("mf-away");
        if (w && !w.closed) { try { w.close(); } catch (e) {} }
        hintUpdate();
    }

    // 홈 칸에 있을 때의 크기
    var homeSize = { w: 266, h: 266 };
    function measureHome() {
        if (widget.parentNode !== square) return;
        var r = widget.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) homeSize = { w: Math.round(r.width), h: Math.round(r.height) };
    }

    // 홈페이지 위에 떠 있게 (창을 못 띄울 때)
    function floatInPage() {
        measureHome();
        var w = Math.min(homeSize.w, window.innerWidth - 32);
        widget.style.width = w + "px";
        widget.style.height = Math.round(homeSize.h * w / homeSize.w) + "px";
        document.body.appendChild(widget);
        widget.classList.add("mf-float");
        sendAway();
        hintUpdate();
    }

    /* ---------- 따로 떠 있는 창 ---------- */
    // 창 크기를 바꿔도 메모지는 정사각형 그대로, 가운데에 (글씨 크기가 메모지 폭을 따라가요)
    var WIN_CSS =
        "html,body{margin:0!important;padding:0!important;height:100%;overflow:hidden;background:#f3df7c!important}" +
        "body{display:flex;align-items:center;justify-content:center}" +
        "body>*:not(.memo-widget){display:none!important}" +
        ".memo-widget{position:relative!important;left:auto!important;top:auto!important;box-shadow:none!important;" +
        "width:min(100vw,100vh)!important;height:min(100vw,100vh)!important;flex:none}" +
        ".memo-pad > h2{cursor:default}" +
        ".memo-pad .mf-hint{display:block!important}";   // 작은 창은 폭이 좁아 '폰' 규칙에 걸리므로 다시 보이게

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

    /* 12-04 20:0x: 맞춤법 검사 같은 브라우저 확장 프로그램이 메모 입력칸 옆에 몰래 붙여 둔 요소가
       따로 뜬 창으로 같이 따라가면, 그 창에는 확장 프로그램의 모양(css)이 없어서
       "To see a suggestion, mouse over it…" 같은 글씨가 크게 드러나요 → 우리 것이 아닌 요소는 창에서 숨겨요 */
    var OURS = /^(memo-|mc-|mf-|uc-)/;
    function isForeign(el) {
        if (!el || el.nodeType !== 1) return false;
        var tag = el.tagName.toLowerCase();
        if (tag.indexOf("-") >= 0) return true;                 // 확장 프로그램이 쓰는 이름표(예: lt-mirror, grammarly-extension)
        if (/^(input|textarea|button|select|label|li|ul|span|a|svg|path|ellipse|circle|rect|g|use|h2|p|div|style|link|br|b|i|small|strong|em)$/.test(tag) === false) return true;
        var cls = (el.getAttribute("class") || "") + " " + (el.id || "");
        if (/gramm|languagetool|\blt-|msedit|spellcheck|lingva|prowritingaid|ginger/i.test(cls)) return true;
        if (el.hasAttribute("data-grammarly-part") || el.hasAttribute("data-gramm_editor")) return el.tagName !== "TEXTAREA" && el.tagName !== "INPUT" ? true : false;
        return false;
    }
    function hideForeign(root) {
        if (!root || !root.querySelectorAll) return;
        Array.prototype.forEach.call(root.querySelectorAll("*"), function (el) {
            if (isForeign(el)) { el.style.setProperty("display", "none", "important"); el.setAttribute("data-mf-hidden", "1"); }
        });
    }
    function showForeign() {   // 홈으로 돌아오면 다시 원래대로 (확장 프로그램이 제 모양으로 다시 처리)
        Array.prototype.forEach.call(widget.querySelectorAll("[data-mf-hidden]"), function (el) {
            el.style.removeProperty("display"); el.removeAttribute("data-mf-hidden");
        });
    }

    function setupWindow(w, isPip) {
        var doc = w.document;
        try { doc.documentElement.lang = document.documentElement.lang; } catch (e) {}
        copyStyles(doc);
        doc.title = T("할 일 · 메모", "To-do · Notes");
        var done = false;
        function closed() {
            if (done) return;
            done = true;
            if (win === w) { win = null; backHome(); }
        }
        w.addEventListener("pagehide", closed);
        w.addEventListener("beforeunload", closed);
        // 창 크기가 바뀌면 커버 자리·안내 글씨를 다시 맞춰요 (memo-cover.js는 홈 창의 resize를 들어요)
        w.addEventListener("resize", function () {
            try { window.dispatchEvent(new Event("resize")); } catch (e) {}
            fitHint();
        });
        if (!isPip) { var chk = setInterval(function () { if (w.closed) { clearInterval(chk); closed(); } }, 700); }
    }

    function openPopup(size, sx, sy) {
        var left = sx != null ? Math.round(sx - size.w / 2) : null, top = sy != null ? Math.round(sy - 30) : null;
        var feat = "popup=yes,width=" + size.w + ",height=" + size.h + (left != null ? ",left=" + left + ",top=" + top : "");
        var w = null;
        try { w = window.open("", "wezMemoWin", feat); } catch (e) { w = null; }
        if (!w) return null;
        try { w.document.head.innerHTML = ""; w.document.body.innerHTML = ""; } catch (e) { return null; }
        setupWindow(w, false);
        return w;
    }

    // 따로 떠 있는 창으로. 성공하면 true
    async function openFloating(sx, sy) {
        var size = { w: homeSize.w, h: homeSize.h };
        var w = null;
        // "항상 위" 창은 한 페이지에 하나만 → 시계·계산기가 쓰고 있으면 보통 창으로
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
        widget.classList.add("mf-inwin");
        w.document.body.appendChild(widget);
        hideForeign(w.document.body);
        try {   // 창에 있는 동안 새로 붙는 것도 숨겨요
            var mo = new MutationObserver(function () { if (win === w) hideForeign(w.document.body); });
            mo.observe(w.document.body, { childList: true, subtree: true });
        } catch (e) {}
        sendAway();
        hintUpdate();
        try { window.dispatchEvent(new Event("resize")); } catch (e) {}
        return true;
    }

    // 더블클릭: 홈 자리 → 따로 띄우기, 떠 있으면 → 원래 자리
    async function toggle() {
        if (win || widget.classList.contains("mf-float")) { backHome(); return; }
        if (isMobile()) return;
        measureHome();
        var ok = await openFloating();
        if (!ok) floatInPage();
    }

    /* ---------- 끌어서 옮기기 (PC 마우스) ---------- */
    var drag = null;
    handle.addEventListener("pointerdown", function (e) {
        if (isMobile()) return;   // 폰: 끌기 없음
        if (win || widget.ownerDocument !== document) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        measureHome();
        var r = widget.getBoundingClientRect();
        drag = {
            id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, leaving: false,
            dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height,
            noWin: e.pointerType !== "mouse"
        };
        drag.out0 = outXY(r.left, r.top);   // 처음부터 화면 밖에 걸쳐 있으면 그만큼은 빼고 셈
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}
    });
    function detach() {
        if (widget.classList.contains("mf-moved")) return;
        widget.style.width = drag.w + "px";
        widget.style.height = drag.h + "px";
        document.body.appendChild(widget);
        widget.classList.add("mf-float", "mf-moved");
        sendAway();
    }
    function outXY(x, y) {   // 메모가 창 밖으로 나간 비율 [가로, 세로]
        return [Math.max(0, -x, x + drag.w - window.innerWidth) / drag.w,
                Math.max(0, -y, y + drag.h - window.innerHeight) / drag.h];
    }
    function endDrag() {
        if (!drag) return;
        var d = drag;
        drag = null;
        try { handle.releasePointerCapture(d.id); } catch (err) {}
        document.documentElement.classList.remove("mf-dragging");
        if (d.moved && !win) clampIn();
    }
    function clampIn() {
        if (!widget.classList.contains("mf-moved")) return;
        var r = widget.getBoundingClientRect();
        widget.style.left = Math.max(0, Math.min(r.left, window.innerWidth - r.width)) + "px";
        widget.style.top = Math.max(0, Math.min(r.top, window.innerHeight - r.height)) + "px";
    }
    document.addEventListener("pointermove", function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
            if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
            drag.moved = true;
            detach();
            hintUpdate();
            document.documentElement.classList.add("mf-dragging");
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
        if (drag.noWin) {   // 창을 못 띄우는 경우는 화면 안에 머물게
            x = Math.max(0, Math.min(x, window.innerWidth - drag.w));
            y = Math.max(0, Math.min(y, window.innerHeight - drag.h));
        }
        widget.style.left = x + "px"; widget.style.top = y + "px";
        widget.style.right = "auto"; widget.style.bottom = "auto";
    });
    document.addEventListener("pointerup", endDrag);
    document.addEventListener("pointercancel", endDrag);
    window.addEventListener("resize", function () { if (!win) clampIn(); fitHint(); });
    window.addEventListener("pagehide", function () { if (win && !win.closed) { try { win.close(); } catch (e) {} } });

    handle.addEventListener("dblclick", function (e) {
        if (isMobile() && !win && !widget.classList.contains("mf-float")) return;   // 폰: 띄우기 없음
        e.preventDefault();
        toggle();
    });
    ph.addEventListener("click", backHome);

    /* 따로 뜬 창 안에서 "크게 ⤢"(메모장 페이지)를 누르면, 그 창(옆 모니터)에서 도구 창("toolsWin")으로 열어요.
       그래야 메모장 페이지의 "← 홈으로"를 눌렀을 때 새 홈이 또 열리지 않고 그 페이지만 닫혀요 (계산기와 같음) */
    pad.addEventListener("click", function (e) {
        if (!win) return;
        var a = e.target.closest && e.target.closest("a.memo-more");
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

    // 창을 줄여 폰 크기가 되면 떠 있던 메모는 제자리로 (따로 뜬 창은 그대로)
    var mq = window.matchMedia(MOBILE_QUERY);
    function onMq() { if (mq.matches && widget.classList.contains("mf-float")) backHome(); }
    if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);

    hintUpdate();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHint);
})();
