/* =====================================================================
   tip.js — 영문 홈 팁 계산기 (2026-12-05, 예전 "Korean Address" 칸 자리)
   - 금액 → 팁 % → 나눌 인원 → Tip / Total / Each, ↺ 초기화(금액 비우고 1명)
   - $ (미국: 15·18·20·22%) / £ (영국: 10·12.5·15·20%) 바꾸기
   - 만화풍 노랑→연두 바탕 + 물방울 무늬 + $·£ 낙서 (그림 파일 없이 CSS·SVG)
   - 마지막 선택(통화·%·인원)은 기기에 기억 tipCalc.v1 (금액은 기억 안 함)
   - 한국어 홈은 그대로 우편번호. 되돌리려면 index-en.html에서 tip.js → postal.js 로
   ===================================================================== */
(function () {
    "use strict";
    if (!window.SITE_EN) return;
    var box = document.getElementById("postal-widget");
    if (!box) return;

    var KEY = "tipCalc.v1";
    var CUR = {
        usd: { sym: "$", loc: "en-US", tips: [15, 18, 20, 22], def: 18 },
        gbp: { sym: "£", loc: "en-GB", tips: [10, 12.5, 15, 20], def: 12.5 }
    };
    var st = { cur: "usd", pct: 18, ppl: 1 };
    try {
        var sv = JSON.parse(localStorage.getItem(KEY));
        if (sv && CUR[sv.cur]) { st.cur = sv.cur; st.pct = +sv.pct || CUR[sv.cur].def; st.ppl = Math.min(20, Math.max(1, +sv.ppl || 1)); }
    } catch (e) {}
    function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

    /* ---------- 배경 낙서 ($ £ 동전 반짝이) ---------- */
    var doodle = "data:image/svg+xml," + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="210" height="170" viewBox="0 0 210 170">' +
        '<g font-family="Arial Black,Arial,sans-serif" font-weight="900" stroke="#1f2a44" stroke-width="1.1" stroke-linejoin="round" fill-opacity=".38" stroke-opacity=".3">' +
        '<text x="8" y="34" font-size="28" fill="#1f9a55" transform="rotate(-14 20 24)">$</text>' +
        '<text x="168" y="48" font-size="26" fill="#ff6b6b" transform="rotate(12 178 38)">\u00A3</text>' +
        '<text x="96" y="150" font-size="24" fill="#1f9a55" transform="rotate(10 104 140)">$</text>' +
        '</g>' +
        '<g stroke="#1f2a44" stroke-width="1.2" stroke-opacity=".3" fill-opacity=".45">' +
        '<circle cx="104" cy="22" r="8" fill="#ffa400"/><circle cx="24" cy="130" r="7" fill="#ffa400"/><circle cx="190" cy="132" r="6" fill="#ffa400"/>' +
        '</g>' +
        '<path d="M150 92l2.4 5 5 2.4-5 2.4-2.4 5-2.4-5-5-2.4 5-2.4z" fill="#fff" fill-opacity=".8"/>' +
        '<path d="M50 70l1.8 3.6 3.6 1.8-3.6 1.8-1.8 3.6-1.8-3.6-3.6-1.8 3.6-1.8z" fill="#fff" fill-opacity=".8"/>' +
        '</svg>');

    var css = [
        ".ad-grid .postal-widget.tip-widget{position:relative;padding:7px 8px 7px;color:#1f2a44;border:2.5px solid #1f2a44;border-radius:10px;",
        "box-shadow:3px 3px 0 #1f2a44;overflow:hidden;font:600 11px/1.2 'Segoe UI',Arial,sans-serif;",
        "background:url(\"" + doodle + "\") 0 0/210px 170px,radial-gradient(rgba(255,255,255,.55) 1.1px,transparent 1.6px) 0 0/8px 8px,linear-gradient(135deg,#ffe95c 0%,#f3ef5a 38%,#c9ec5b 70%,#a8e05a 100%)}",
        ".tip-widget .tp-head{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:5px}",
        ".tip-widget .tp-title{margin:0;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;font:400 17px/1 'Chewy','Comic Sans MS','Segoe UI',sans-serif;letter-spacing:.02em;color:#1f2a44;",
        "text-shadow:1.5px 1.5px 0 #fff,-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff}",
        ".tip-widget .tp-title svg{width:17px;height:17px;flex:none}",
        ".tip-widget .tp-cur{display:inline-flex;border:2px solid #1f2a44;border-radius:999px;overflow:hidden;background:#fff;flex:none}",
        ".tip-widget .tp-cur button{border:0;background:transparent;padding:1px 7px;font:800 11px/1.3 Arial,sans-serif;color:#1f2a44;cursor:pointer}",
        ".tip-widget .tp-cur button.on{background:#1f2a44;color:#ffe45c}",
        ".tip-widget .tp-bill{display:flex;align-items:center;background:#fff;border:2px solid #1f2a44;border-radius:8px;padding:0 7px;height:27px;margin-bottom:5px;box-shadow:inset 0 -2px 0 rgba(0,0,0,.06)}",
        ".tip-widget .tp-bill span{font:800 15px/1 Arial,sans-serif;color:#2e9e5b;margin-right:4px}",
        ".tip-widget .tp-bill input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:700 15px/1 'Segoe UI',Arial,sans-serif;color:#1f2a44;padding:0}",
        ".tip-widget .tp-bill input::placeholder{color:#b9b2a0;font-weight:600}",
        ".tip-widget .tp-bill:focus-within{box-shadow:0 0 0 2px #ff7a7a}",
        /* 초기화 버튼 (12-05 19:3x): 금액 칸 안 오른쪽 끝 */
        ".tip-widget .tp-clr{flex:none;width:19px;height:19px;margin-left:3px;border:2px solid #1f2a44;border-radius:50%;background:#ffe95c;color:#1f2a44;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center;transition:transform .2s}",
        ".tip-widget .tp-clr:hover{background:#ff7a7a;color:#fff;transform:rotate(-90deg)}",
        ".tip-widget .tp-clr svg{width:11px;height:11px;display:block}",
        ".tip-widget .tp-pcts{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:5px}",
        ".tip-widget .tp-pcts button{border:2px solid #1f2a44;border-radius:7px;background:#fff;padding:3px 0;font:800 11px/1.1 Arial,sans-serif;color:#1f2a44;cursor:pointer;",
        "box-shadow:0 2px 0 #1f2a44;transition:transform .08s,box-shadow .08s}",
        ".tip-widget .tp-pcts button:hover{background:#fff6d6}",
        ".tip-widget .tp-pcts button.on{background:#ff7a7a;color:#fff;transform:translateY(2px);box-shadow:0 0 0 #1f2a44}",
        ".tip-widget .tp-row{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:5px;padding:2px 6px 2px 5px;background:rgba(255,255,255,.72);border-radius:999px}",
        ".tip-widget .tp-ppl{display:inline-flex;align-items:center;gap:3px}",
        ".tip-widget .tp-ppl b{font-weight:700;margin-right:1px}",
        ".tip-widget .tp-ppl button{width:19px;height:19px;border:2px solid #1f2a44;border-radius:50%;background:#fff;font:900 12px/1 Arial,sans-serif;color:#1f2a44;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center}",
        ".tip-widget .tp-ppl button:hover{background:#7be0a6}",
        ".tip-widget .tp-ppl output{min-width:16px;text-align:center;font:800 13px/1 Arial,sans-serif}",
        ".tip-widget .tp-tipamt{font-weight:700;white-space:nowrap}",
        ".tip-widget .tp-tipamt em{font-style:normal;color:#c23b3b}",
        ".tip-widget .tp-res{display:flex;align-items:baseline;justify-content:space-between;gap:4px;background:#fffbe0;border:2px solid #1f2a44;border-radius:8px;padding:4px 7px}",
        ".tip-widget .tp-res .tp-tot{white-space:nowrap}",
        ".tip-widget .tp-res .tp-each{white-space:nowrap;font:800 15px/1 Arial,sans-serif;color:#1f2a44}",
        ".tip-widget .tp-res .tp-each small{font:700 10px/1 'Segoe UI',Arial,sans-serif;margin-right:3px;color:#2e8a50}",
        ".tip-widget .tp-res.solo .tp-tot{display:none}",
        /* 좁을 때(1280 정도, 폭 180px 이하) 조금 작게 */
        ".tip-widget.tp-narrow{font-size:10px}.tip-widget.tp-narrow .tp-title{font-size:14px}.tip-widget.tp-narrow .tp-title svg{display:none}.tip-widget.tp-narrow .tp-cur button{padding:1px 6px}",
        ".tip-widget.tp-narrow .tp-pcts button{font-size:10px}.tip-widget.tp-narrow .tp-res .tp-each{font-size:13px}",
        /* 폰: 크게 */
        "@media screen and (max-width:768px),screen and (hover:none) and (pointer:coarse) and (max-width:1000px){",
        "html body .ad-grid .postal-widget.tip-widget{padding:12px 14px;font-size:14px;border-radius:12px}",
        ".tip-widget .tp-title{font-size:23px}.tip-widget .tp-title svg{width:22px;height:22px}",
        ".tip-widget .tp-cur button{font-size:14px;padding:3px 12px}",
        ".tip-widget .tp-bill{height:42px;margin-bottom:9px}.tip-widget .tp-bill span,.tip-widget .tp-bill input{font-size:18px}",
        ".tip-widget .tp-clr{width:30px;height:30px}.tip-widget .tp-clr svg{width:16px;height:16px}",
        ".tip-widget .tp-pcts{gap:7px;margin-bottom:9px}.tip-widget .tp-pcts button{font-size:15px;padding:8px 0}",
        ".tip-widget .tp-row{margin-bottom:9px}.tip-widget .tp-ppl button{width:30px;height:30px;font-size:17px}.tip-widget .tp-ppl output{font-size:17px;min-width:24px}",
        ".tip-widget .tp-res{padding:8px 12px}.tip-widget .tp-res .tp-each{font-size:21px}.tip-widget .tp-res .tp-each small{font-size:13px}}"
    ].join("");
    var styleEl = document.createElement("style");
    styleEl.id = "tip-css";
    styleEl.textContent = css;
    document.head.appendChild(styleEl);

    var ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="#ffb627" stroke="#1f2a44" stroke-width="1.8"/>' +
        '<circle cx="10" cy="10" r="5.2" fill="none" stroke="#1f2a44" stroke-width="1.1"/>' +
        '<path d="M7.6 12.3h4.8M8.4 7.7h3.6M10 6.4v1.3" stroke="#1f2a44" stroke-width="1.4" stroke-linecap="round"/></svg>';

    /* ---------- 화면 ---------- */
    box.innerHTML = "";
    box.classList.add("tip-widget");
    box.setAttribute("aria-label", "Tip calculator");
    box.innerHTML =
        '<div class="tp-head"><h3 class="tp-title">Tip Calculator' + ICON + '</h3>' +
        '<div class="tp-cur" role="group" aria-label="Currency"><button type="button" data-c="usd" title="US dollars">$</button><button type="button" data-c="gbp" title="British pounds">£</button></div></div>' +
        '<div class="tp-bill"><span class="tp-sym">$</span><input type="text" inputmode="decimal" autocomplete="off" placeholder="Bill amount" aria-label="Bill amount">' +
        '<button type="button" class="tp-clr" title="Reset" aria-label="Reset to zero"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M2.6 2.2v3.2h3.2"/></svg></button></div>' +
        '<div class="tp-pcts" role="group" aria-label="Tip percentage"></div>' +
        '<div class="tp-row"><span class="tp-ppl"><b>Split</b><button type="button" class="tp-minus" aria-label="Fewer people">−</button>' +
        '<output aria-live="polite">1</output><button type="button" class="tp-plus" aria-label="More people">+</button></span>' +
        '<span class="tp-tipamt">Tip <em>$0.00</em></span></div>' +
        '<div class="tp-res" aria-live="polite"><span class="tp-tot">Total $0.00</span><span class="tp-each"><small>Each</small>$0.00</span></div>';

    var q = function (s) { return box.querySelector(s); };
    var inp = q(".tp-bill input"), symEl = q(".tp-sym"), pcts = q(".tp-pcts"), pplOut = q(".tp-ppl output");
    var tipEm = q(".tp-tipamt em"), totEl = q(".tp-tot"), eachEl = q(".tp-each"), resEl = q(".tp-res");

    function money(n) {
        var c = CUR[st.cur];
        return c.sym + n.toLocaleString(c.loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function bill() {
        var v = parseFloat(String(inp.value).replace(/[^0-9.]/g, ""));
        return isFinite(v) && v > 0 ? v : 0;
    }
    function drawPcts() {
        var c = CUR[st.cur];
        if (c.tips.indexOf(st.pct) < 0) st.pct = c.def;
        pcts.innerHTML = c.tips.map(function (p) {
            return '<button type="button" data-p="' + p + '"' + (p === st.pct ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + p + '%</button>';
        }).join("");
    }
    function calc() {
        var b = bill(), tip = b * st.pct / 100, tot = b + tip, each = tot / st.ppl;
        tipEm.textContent = money(tip);
        totEl.textContent = "Total " + money(tot);
        eachEl.innerHTML = "<small>" + (st.ppl > 1 ? "Each" : "Pay") + "</small>" + money(st.ppl > 1 ? each : tot);
        resEl.classList.toggle("solo", st.ppl === 1);
        pplOut.textContent = st.ppl;
    }
    function setCur(c) {
        st.cur = c;
        symEl.textContent = CUR[c].sym;
        box.querySelectorAll(".tp-cur button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-c") === c); });
        drawPcts(); calc(); save();
    }

    q(".tp-cur").addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (b) setCur(b.getAttribute("data-c"));
    });
    pcts.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        st.pct = +b.getAttribute("data-p"); drawPcts(); calc(); save();
    });
    q(".tp-clr").addEventListener("click", function () {   // 초기화: 금액 비우기 + 인원 1명 (통화·%는 그대로)
        inp.value = ""; st.ppl = 1; calc(); save();
        try { inp.focus(); } catch (e) {}
    });
    q(".tp-minus").addEventListener("click", function () { if (st.ppl > 1) { st.ppl--; calc(); save(); } });
    q(".tp-plus").addEventListener("click", function () { if (st.ppl < 20) { st.ppl++; calc(); save(); } });
    inp.addEventListener("input", function () {
        var v = inp.value.replace(/[^0-9.]/g, "");
        var i = v.indexOf(".");
        if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, "").slice(0, 2);   // 소수점 둘째 자리까지
        if (v.length > 9) v = v.slice(0, 9);
        if (v !== inp.value) inp.value = v;
        calc();
    });

    function fit() { box.classList.toggle("tp-narrow", box.clientWidth > 0 && box.clientWidth < 190); }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
    fit();
    setCur(st.cur);
})();
