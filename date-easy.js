window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* =====================================================================
   date-easy.js — 날짜 칸을 "숫자만 치면 되는" 칸으로 (2026-12-12)
   - 생년월일처럼 먼 날짜도 달력을 넘길 필요 없이 19900505 처럼 숫자 8개만 치면 돼요
     (치는 동안 1990.05.05 로 점이 저절로 들어가요. 1990-5-5, 1990.5.5, 1990/5/5 도 돼요)
   - 오른쪽 📅 단추를 누르면 원래 달력도 열려요
   - 원래 <input type="date">는 그대로 두고(숨김) 값만 맞춰 주므로, 도구 js는 고칠 필요가 없어요
   도구 js보다 먼저 <script src="date-easy.js"></script>. 되돌리려면 그 줄만 빼기
   ===================================================================== */
(function () {
    "use strict";
    var main = document.querySelector(".tp-main");
    if (!main) return;
    var EN = !!window.SITE_EN, SEP = EN ? "-" : ".";

    var st = document.createElement("style");
    st.textContent =
        ".de-wrap{position:relative;display:flex;align-items:stretch;min-width:0;flex:1 1 auto}" +
        ".de-wrap .de-text{flex:1 1 auto;min-width:0;width:100%;font-variant-numeric:tabular-nums;letter-spacing:.02em}" +
        ".de-wrap .de-cal{flex:none;margin-left:6px;width:42px;border-radius:10px;border:1px solid rgba(0,0,0,.15);background:rgba(255,255,255,.85);" +
        "font-size:18px;line-height:1;cursor:pointer;padding:0}" +
        ".de-wrap .de-cal:hover{background:#fff}" +
        ".de-wrap .de-native{position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0;margin:0}" +
        ".de-wrap.de-bad .de-text{outline:2px solid #e5484d;outline-offset:-2px}" +
        ".de-msg{display:block;margin-top:3px;font-size:.78rem;color:#e5484d;min-height:0}" +
        ".de-msg:empty{display:none}" +
        ".tp-field:has(> .de-wrap){flex:1 1 210px}";   /* 날짜 칸은 "예: 19900505"가 다 보이게 조금 넓게 */
    document.head.appendChild(st);

    var desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function isoToText(v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? m[1] + SEP + m[2] + SEP + m[3] : ""; }
    /* 친 글 → "YYYY-MM-DD" (안 되면 null) */
    function parse(t) {
        t = String(t || "").trim();
        var m = /^(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/.exec(t) || /^(\d{4})(\d{2})(\d{2})$/.exec(t);
        if (!m) return null;
        var y = +m[1], mo = +m[2], d = +m[3];
        if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
        var dt = new Date(y, mo - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;   // 2월 30일 같은 날 막기
        return y + "-" + pad(mo) + "-" + pad(d);
    }
    /* 숫자만 칠 때 점 넣기: 1990 → 1990 / 19900 → 1990.0 / 199005 → 1990.05 / 1990051 → 1990.05.1
       1990.5.5 처럼 직접 점을 찍으며 치면 손대지 않아요 */
    function autoDots(raw) {
        if (/[^\d.\-\/ ]/.test(raw)) return raw;                     // 다른 글자 → 그대로 (아래에서 안내)
        var seg = raw.split(/[.\-\/ ]/);
        for (var i = 0; i < seg.length - 1; i++) {                      // 마지막 조각 말고는 4자리·2자리여야 "자동으로 넣은 점"
            if (seg[i].length !== (i === 0 ? 4 : 2)) return raw;
        }
        var dg = raw.replace(/\D/g, "").slice(0, 8);
        if (dg.length <= 4) return dg;
        if (dg.length <= 6) return dg.slice(0, 4) + SEP + dg.slice(4);
        return dg.slice(0, 4) + SEP + dg.slice(4, 6) + SEP + dg.slice(6);
    }

    main.querySelectorAll('input[type="date"]').forEach(function (nat) {
        var wrap = document.createElement("span");
        wrap.className = "de-wrap";
        var txt = document.createElement("input");
        txt.type = "text";
        txt.className = "de-text";
        txt.inputMode = "numeric";
        txt.autocomplete = "off";
        var ex = /birth/i.test(nat.id) ? "19900505" : /start/i.test(nat.id) ? "20200302" : new Date().getFullYear() + "1225";   // 생년월일 1990 · 입사일·시작한 날 2020 · 나머지 올해
        txt.placeholder = EN ? "e.g. " + ex : "예: " + ex;
        txt.setAttribute("aria-label", (nat.getAttribute("aria-label") || (nat.closest("label") && nat.closest("label").querySelector("span") ? nat.closest("label").querySelector("span").textContent : "")) + T(" (숫자 8개, 예: " + ex + ")", " (8 digits, e.g. " + ex + ")"));
        var cal = document.createElement("button");
        cal.type = "button";
        cal.className = "de-cal";
        cal.textContent = "📅";
        cal.title = T("달력에서 고르기", "Pick from a calendar");
        cal.setAttribute("aria-label", cal.title);
        var msg = document.createElement("span");
        msg.className = "de-msg";
        msg.setAttribute("aria-live", "polite");

        nat.parentNode.insertBefore(wrap, nat);
        wrap.appendChild(txt);
        wrap.appendChild(cal);
        wrap.appendChild(nat);
        nat.classList.add("de-native");
        nat.tabIndex = -1;
        nat.setAttribute("aria-hidden", "true");
        if (wrap.nextSibling) wrap.parentNode.insertBefore(msg, wrap.nextSibling); else wrap.parentNode.appendChild(msg);

        var selfSet = false;   // 글칸에서 친 값으로 맞추는 중이면 글칸을 다시 쓰지 않음 (치는 중에 글자가 바뀌지 않게)
        function show() { if (selfSet) return; txt.value = isoToText(desc.get.call(nat)); wrap.classList.remove("de-bad"); msg.textContent = ""; }
        function setNat(v) {
            selfSet = true;
            try {
                desc.set.call(nat, v);
                nat.dispatchEvent(new Event("input", { bubbles: true }));
                nat.dispatchEvent(new Event("change", { bubbles: true }));
            } finally { selfSet = false; }
        }
        /* 도구 js가 nat.value = ... 로 바꿔도(오늘 단추·처음으로 등) 글칸이 따라가게 */
        Object.defineProperty(nat, "value", {
            configurable: true,
            get: function () { return desc.get.call(nat); },
            set: function (v) { desc.set.call(nat, v); show(); }
        });
        nat.addEventListener("input", show);
        nat.addEventListener("change", show);
        show();

        function inRange(iso) {
            if (nat.min && iso < nat.min) return false;
            if (nat.max && iso > nat.max) return false;
            return true;
        }
        function commit(final) {
            var raw = txt.value.trim();
            if (!raw) {
                if (desc.get.call(nat) !== "") setNat("");
                wrap.classList.remove("de-bad"); msg.textContent = ""; return;
            }
            /* 치는 중에는 숫자 8개(19900505)가 다 찼을 때만 바로 계산. 1990.5.5처럼 점을 찍어 친 건 칸을 벗어나거나 Enter 때 */
            var digitsOnly = raw.replace(/[.\-\/ ]/g, "");
            if (!final && !(/^\d{8}$/.test(digitsOnly) && autoDots(raw) === raw)) {
                wrap.classList.remove("de-bad"); msg.textContent = "";
                return;
            }
            var iso = parse(raw);
            if (iso && inRange(iso)) {
                wrap.classList.remove("de-bad"); msg.textContent = "";
                if (desc.get.call(nat) !== iso) setNat(iso);
                if (final) txt.value = isoToText(iso);
            } else {
                if (desc.get.call(nat) !== "") setNat("");   // 틀린 날짜면 예전 결과가 남지 않게 비움
                wrap.classList.add("de-bad");
                msg.textContent = iso ? T("이 칸에 넣을 수 없는 날짜예요.", "That date is out of range.")
                                      : T("날짜를 확인해 주세요. 예: 19900505 또는 1990.5.5", "Please check the date, e.g. 19900505 or 1990-5-5");
            }
        }
        txt.addEventListener("input", function () {
            var before = txt.value, pos = txt.selectionStart, fixed = autoDots(before);
            if (fixed !== before) {
                txt.value = fixed;
                try { var p = Math.max(0, pos + fixed.length - before.length); txt.setSelectionRange(p, p); } catch (e) {}
            }
            commit(false);
        });
        txt.addEventListener("blur", function () { commit(true); });
        /* 눌렀을 때 바로 새로 칠 수 있게 전체 선택 (마우스를 뗄 때 선택이 풀리지 않게 한 번 막음) */
        var keepSel = false;
        txt.addEventListener("focus", function () { if (txt.value) { txt.select(); keepSel = true; } });
        txt.addEventListener("mouseup", function (e) { if (keepSel) { e.preventDefault(); keepSel = false; } });
        txt.addEventListener("keydown", function () { keepSel = false; });
        txt.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); commit(true); } });

        cal.addEventListener("click", function () {
            try {
                if (nat.showPicker) { nat.showPicker(); return; }
            } catch (e) {}
            /* showPicker가 없는 브라우저: 잠깐 보이게 해서 누르기 */
            nat.style.pointerEvents = "auto"; nat.focus(); nat.click();
            setTimeout(function () { nat.style.pointerEvents = ""; }, 500);
        });
    });
})();
