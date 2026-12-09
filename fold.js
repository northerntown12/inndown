/* 폰에서 계산기·메모 접기 (2026-12-09, 시안 A "미니 창")
   - 폰(clock.js와 같은 MOBILE_QUERY)에서만: 계산기·할 일 메모 칸이 처음엔 얇은 바로 접혀 있어요
   - 바 오른쪽 [열기 ▾] → 원래 크기로 펼침, 펼친 뒤 10초(IDLE_MS) 동안 손대지 않으면 다시 바로
   - 계산기 바: 계산기 화면의 숫자 그대로 / 메모 바: 남은 할 일 수 (커버가 씌워져 있으면 "커버 씌워짐")
   - 메모에 글을 쓰는 중(입력칸·메모칸에 커서)에는 접히지 않아요
   - PC 화면은 그대로. 이 파일을 빼면 예전처럼 늘 펼쳐져 있어요 */
(function () {
    "use strict";
    var T = window.T || function (ko) { return ko; };
    var MOBILE_QUERY = "screen and (max-width: 768px), screen and (hover: none) and (pointer: coarse) and (max-width: 1000px)";
    var IDLE_MS = 10000;
    var BAR_H = { calc: 60, memo: 72 };
    var mq = window.matchMedia(MOBILE_QUERY);

    var calcSq = document.getElementById("calculator");
    var calc = calcSq && calcSq.querySelector(".calculator");
    var memo = document.getElementById("memo-widget");
    var memoSq = memo && memo.closest(".square");
    if (!calcSq || !calc || !memo || !memoSq) return;

    var CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var CALC_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="3" fill="#fff"/><rect x="7.5" y="5.5" width="9" height="4" rx="1" fill="#ffc861"/><g fill="#4a4fa0"><circle cx="9" cy="13" r="1.2"/><circle cx="12" cy="13" r="1.2"/><circle cx="15" cy="13" r="1.2"/><circle cx="9" cy="17" r="1.2"/><circle cx="12" cy="17" r="1.2"/><circle cx="15" cy="17" r="1.2"/></g></svg>';

    var css =
        ".fd-bar,.fd-fold{display:none}" +   /* PC에서는 안 보임 */
        "@media " + MOBILE_QUERY + " {" +
        ".fd-sq{position:relative;transition:height .38s cubic-bezier(.3,.8,.3,1)}" +
        /* 폰 칸 격자: 줄 높이를 같게 맞추던 1fr을 풀어야 접힌 바 아래 빈칸이 안 생겨요 */
        "html body .center-panel .windows-logo-layout{grid-template-rows:none}" +
        ".fd-sq.fd-anim{overflow:hidden}" +
        "html body .fd-sq.fd-closed{min-height:0!important;overflow:hidden}" +
        ".fd-sq.fd-closed>*:not(.fd-bar){visibility:hidden!important}" +
        ".fd-sq>.fd-bar{display:none}" +
        ".fd-sq.fd-closed>.fd-bar{display:flex;position:absolute;left:0;right:0;top:0;bottom:0;z-index:5;align-items:center;gap:10px;padding:0 10px 0 12px;border-radius:12px;box-sizing:border-box;font-family:inherit}" +
        ".fd-bar .fd-open{flex:none;display:flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border:0;border-radius:999px;font:inherit;font-weight:800;font-size:15px;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
        ".fd-bar .fd-open svg{width:14px;height:14px}" +
        ".fd-bar .fd-lb{font-weight:800;font-size:16px;white-space:nowrap}" +
        /* 계산기 바: 보라 유리 + 금색 숫자 */
        ".fd-calc{background:linear-gradient(160deg,#4a4fa0,#7b62b0 60%,#a07ab8);border:3px solid #5a4aa8;color:#fff;box-shadow:0 4px 14px rgba(20,10,60,.35)}" +
        ".fd-calc .fd-ic{flex:none;width:34px;height:34px;border-radius:8px;display:grid;place-items:center;background:rgba(255,255,255,.16);box-shadow:0 2px 0 rgba(20,10,40,.5)}" +
        ".fd-calc .fd-ic svg{width:20px;height:20px}" +
        ".fd-calc .fd-num{margin-left:auto;min-width:0;max-width:46%;height:36px;padding:0 10px;border-radius:8px;background:linear-gradient(160deg,#3c3576,#4a3e86);color:#ffc861;font-weight:800;font-size:19px;display:flex;align-items:center;justify-content:flex-end;overflow:hidden;white-space:nowrap}" +
        ".fd-calc .fd-open{background:#ffc861;color:#36347a;box-shadow:0 3px 0 rgba(20,10,40,.45)}" +
        /* 메모 바: 노란 공책 + 스프링 */
        ".fd-memo{background:#fcee9e;border:2px solid #c9a632;padding-left:32px!important;color:#2c2418}" +
        ".fd-memo:before{content:'';position:absolute;left:8px;top:9px;bottom:9px;width:12px;background:repeating-linear-gradient(180deg,transparent 0 5px,#8a8f9e 5px 7px,transparent 7px 12px)}" +
        ".fd-memo .fd-cnt{font-size:13px;font-weight:700;color:#fff;background:#8a1f6a;border-radius:999px;padding:2px 9px;white-space:nowrap}" +
        ".fd-memo .fd-cnt.fd-lock{background:#132a63}" +
        ".fd-memo .fd-open{margin-left:auto;background:#132a63;color:#fff;box-shadow:0 3px 0 rgba(0,0,0,.35)}" +
        /* 펼쳤을 때 아래 [접기] */
        /* [접기]는 칸 바로 다음 형제로 (칸 안은 높이가 고정돼 있어서) */
        ".fd-fold.fd-show{display:block;justify-self:center;margin:-8px auto -4px;padding:6px 18px;border-radius:999px;border:1px solid #c3c1f0;background:#fff;color:#36347a;font:inherit;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 2px 6px rgba(54,52,122,.15)}" +
        "}" +
        "@media (prefers-reduced-motion: reduce){.fd-sq{transition:none}}";
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

    function makeBar(kind) {
        var b = document.createElement("div");
        b.className = "fd-bar fd-" + kind;
        if (kind === "calc") {
            b.innerHTML = '<span class="fd-ic">' + CALC_IC + '</span><span class="fd-lb">' + T("계산기", "Calculator") + '</span><span class="fd-num">0</span>' +
                '<button type="button" class="fd-open" aria-label="' + T("계산기 열기", "Open calculator") + '">' + T("열기", "Open") + CHEV + '</button>';
        } else {
            b.innerHTML = '<span class="fd-lb">' + T("할 일 · 메모", "To-do · Memo") + '</span><span class="fd-cnt"></span>' +
                '<button type="button" class="fd-open" aria-label="' + T("메모 열기", "Open memo") + '">' + T("열기", "Open") + CHEV + '</button>';
        }
        return b;
    }
    function makeFold() {
        var f = document.createElement("button");
        f.type = "button"; f.className = "fd-fold";
        f.textContent = T("▴ 접기", "▴ Fold");
        return f;
    }

    function setup(sq, kind) {
        var bar = makeBar(kind), fold = makeFold(), timer = 0;
        sq.classList.add("fd-sq");
        sq.appendChild(bar); sq.insertAdjacentElement("afterend", fold);
        function paint() {
            if (kind === "calc") {
                var cur = calc.querySelector(".current-operand");
                bar.querySelector(".fd-num").textContent = (cur && cur.textContent.trim()) || "0";
            } else {
                var c = bar.querySelector(".fd-cnt"), covered = !!memo.querySelector(".memo-cover.on");
                var left = memo.querySelectorAll("#memo-list .memo-item:not(.done)").length;
                c.classList.toggle("fd-lock", covered);
                c.textContent = covered ? T("🔒 커버 씌워짐", "🔒 Cover on") : (left ? T("할 일 " + left + "개", left + " to do") : T("할 일 없음", "Nothing to do"));
            }
        }
        function busy() {   // 글 쓰는 중이면 접지 않음
            var a = document.activeElement;
            return a && sq.contains(a) && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
        }
        function close() {
            clearTimeout(timer);
            if (sq.classList.contains("fd-closed")) return;
            paint();
            var h = sq.offsetHeight;
            sq.style.height = h + "px"; sq.classList.add("fd-anim");
            void sq.offsetHeight;
            sq.classList.add("fd-closed");
            sq.style.height = BAR_H[kind] + "px";
            fold.classList.remove("fd-show");
        }
        function open() {
            if (!sq.classList.contains("fd-closed")) return arm();
            sq.classList.remove("fd-closed");
            fold.classList.add("fd-show");
            sq.style.height = "";
            var target = sq.offsetHeight;
            sq.style.height = BAR_H[kind] + "px";
            void sq.offsetHeight;
            sq.style.height = target + "px";
            setTimeout(function () { if (!sq.classList.contains("fd-closed")) { sq.style.height = ""; sq.classList.remove("fd-anim"); } }, 420);
            arm();
        }
        function arm() {
            clearTimeout(timer);
            timer = setTimeout(function () { if (busy()) return arm(); close(); }, IDLE_MS);
        }
        function on() {   // 폰이 되면 접힌 바로 시작
            sq.classList.add("fd-on");
            sq.classList.add("fd-closed"); sq.classList.add("fd-anim");
            sq.style.height = BAR_H[kind] + "px";
            paint();
        }
        function off() {  // PC면 원래대로
            clearTimeout(timer);
            sq.classList.remove("fd-on", "fd-closed", "fd-anim");
            fold.classList.remove("fd-show");
            sq.style.height = "";
        }
        bar.querySelector(".fd-open").addEventListener("click", function (e) { e.stopPropagation(); open(); });
        bar.addEventListener("click", function () { open(); });   // 바 어디를 눌러도 열림
        fold.addEventListener("click", function () { close(); });
        ["pointerdown", "keydown", "input", "change"].forEach(function (ev) {
            sq.addEventListener(ev, function (e) {
                if (!mq.matches || sq.classList.contains("fd-closed") || bar.contains(e.target)) return;
                arm();
            }, true);
        });
        /* 계산 결과·할 일 수가 바뀌면 바에도 */
        new MutationObserver(paint).observe(kind === "calc" ? calc : memo, { subtree: true, childList: true, characterData: true, attributes: kind === "memo", attributeFilter: kind === "memo" ? ["class"] : undefined });
        return { on: on, off: off };
    }

    var parts = [setup(calcSq, "calc"), setup(memoSq, "memo")];
    function apply() { parts.forEach(function (p) { if (mq.matches) p.on(); else p.off(); }); }
    apply();
    if (mq.addEventListener) mq.addEventListener("change", apply); else if (mq.addListener) mq.addListener(apply);
    window.__fold = { parts: parts, IDLE_MS: IDLE_MS };
})();
