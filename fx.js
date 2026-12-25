window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* ===== 환율 위젯 (오른쪽 광고칸 왼쪽 3칸) =====
   - 데이터: ExchangeRate-API 무료 공개 주소 (API 키 필요 없음, 출처 표기 필요)
     https://open.er-api.com/v6/latest/USD
   - 이 무료 주소는 하루 한 번 갱신
   - 서버에 부담을 주지 않도록, 받은 값을 이 브라우저(localStorage)에 저장해 두고
     다음 갱신 시각이 지났을 때만 다시 받아요.
   - 원화(KRW) 환산:  1 외화 = rates.KRW ÷ rates.외화  원  (엔은 100엔 기준)
   - 2026-11-29 영문 홈(window.SITE_EN)만: 제목 옆 [₩ KRW ⇄] 단추로 달러 기준 보기 (1 USD = rates.외화, USD 줄은 KRW로 바뀜).
     기본은 달러(2026-12-26부터), 고른 것 기억 fxBase.v1. 한국어 홈은 예전 그대로 */
(function () {
    "use strict";

    var widget = document.getElementById("fx-widget");
    if (!widget) return;

    var API_URL = "https://open.er-api.com/v6/latest/USD";
    var STORAGE_KEY = "fxRates.v1";
    var MIN_GAP_MS = 60 * 60 * 1000;        // 아무리 늦게 갱신돼도 최소 1시간 간격
    var CHECK_EVERY_MS = 30 * 60 * 1000;    // 30분마다 '갱신할 때가 됐나' 확인

    // 표시할 통화: 코드 → 몇 단위 기준으로 보여줄지
    var UNITS = { USD: 1, JPY: 100, EUR: 1, CNY: 1, GBP: 1, VND: 100, THB: 1, AUD: 1, CAD: 1, MXN: 1 };   // 2026-11-15 베트남 동(100동)·태국 바트·호주 달러 추가 (대만 달러는 같은 날 호주 달러로 바꿈)

    var dateEl = document.getElementById("fx-date");

    /* 2026-11-25: 제목 옆 "크게 보기 ›" → 환율 계산기 페이지 (단위 환산 칸과 같은 방식, 홈 스크립트가 새 창으로 열어요) */
    var fxTitle = widget.querySelector(".fx-title");
    if (fxTitle && !widget.querySelector(".fx-more")) {
        var more = document.createElement("a");
        more.className = "uc-more fx-more";
        more.href = window.SITE_EN ? "fx-en.html" : "fx.html";
        more.textContent = T("크게 보기 ›", "Open ›");
        more.title = T("환율 계산기에서 크게 보기", "Open the exchange rate calculator");
        more.target = "_blank"; more.rel = "noopener";
        widget.classList.add("has-more");
        fxTitle.appendChild(more);
    }
    var rows = widget.querySelectorAll("li[data-code]");

    /* ---------- 영문 홈만: 원화 ⇄ 달러 기준 ---------- */
    var EN = !!window.SITE_EN;
    var base = "KRW";
    var baseBtn = null, usdRow = null, usdRowHtml = "";
    var KR_FLAG = '<svg class="fx-flag" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><path d="M10 10a5 5 0 0 1 10 0a2.5 2.5 0 0 1-5 0a2.5 2.5 0 0 0-5 0z" fill="#cd2e3a"/><path d="M10 10a5 5 0 0 0 10 0a2.5 2.5 0 0 0-5 0a2.5 2.5 0 0 1-5 0z" fill="#0047a0"/><g stroke="#000" stroke-width="0.9"><path d="M4 4.2l2.6-1.7M4.6 5.1l2.6-1.7M5.2 6l2.6-1.7"/><path d="M22.8 14l2.6 1.7M23.4 13.1l2.6 1.7M24 12.2l2.6 1.7"/><path d="M22.8 6l2.6-1.7M23.4 6.9l2.6-1.7M24 7.8l2.6-1.7"/><path d="M4 15.8l2.6 1.7M4.6 14.9l2.6 1.7M5.2 14l2.6 1.7"/></g></svg>';
    if (EN && fxTitle) {
        base = "USD";   // 2026-12-26: 영문 홈은 처음부터 달러 기준 (원화 기준을 고른 적이 있으면 그대로)
        try { if (localStorage.getItem("fxBase.v1") === "KRW") base = "KRW"; } catch (e) { /* 무시 */ }
        for (var ri = 0; ri < rows.length; ri++) if (rows[ri].getAttribute("data-code") === "USD") usdRow = rows[ri];
        if (usdRow) usdRowHtml = usdRow.innerHTML;
        var small = fxTitle.querySelector("small");
        baseBtn = document.createElement("button");
        baseBtn.type = "button";
        baseBtn.className = "fx-base";
        baseBtn.title = "Switch between KRW and USD base";
        if (small) fxTitle.replaceChild(baseBtn, small);
        else fxTitle.insertBefore(baseBtn, fxTitle.querySelector(".fx-more"));
        baseBtn.addEventListener("click", function () {
            base = base === "KRW" ? "USD" : "KRW";
            try { localStorage.setItem("fxBase.v1", base); } catch (e) { /* 무시 */ }
            var c = readCache();
            if (c) render(c.data); else syncBase();
        });
    }
    function syncBase() {
        if (!baseBtn) return;
        baseBtn.textContent = base === "KRW" ? "₩ KRW ⇄" : "$ USD ⇄";
        baseBtn.setAttribute("aria-label", base === "KRW" ? "Showing won per unit. Switch to US dollar base" : "Showing units per US dollar. Switch to won base");
        if (usdRow) {
            if (base === "USD") {
                usdRow.setAttribute("data-show", "KRW");
                usdRow.innerHTML = KR_FLAG + '<span class="fx-name">KRW</span><b class="fx-val">--</b>';
            } else if (usdRow.getAttribute("data-show")) {
                usdRow.removeAttribute("data-show");
                usdRow.innerHTML = usdRowHtml;
            }
        }
        for (var i = 0; i < rows.length; i++) {
            var nm = rows[i].querySelector(".fx-name"), code = rows[i].getAttribute("data-code");
            if (!nm || rows[i].getAttribute("data-show")) continue;
            nm.textContent = base === "USD" ? code : code + ((UNITS[code] || 1) > 1 ? " " + UNITS[code] : "");
        }
        widget.classList.toggle("fx-usd", base === "USD");
    }
    syncBase();

    function readCache() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            var c = JSON.parse(raw);
            if (!c || !c.data || !c.data.rates) return null;
            return c;
        } catch (e) { return null; }
    }

    function writeCache(data) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                fetchedAt: Date.now(),
                nextAt: (data.time_next_update_unix || 0) * 1000,
                data: data
            }));
        } catch (e) { /* 저장 공간을 못 써도 화면 표시에는 문제 없어요 */ }
    }

    function fmt(n) {
        return n.toLocaleString("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function render(data) {
        var r = data.rates;
        var krw = r.KRW;
        if (!(krw > 0)) return false;
        syncBase();

        if (base === "USD") {   // 영문 홈 달러 기준: 1 USD = 몇 (USD 줄은 KRW)
            for (var u = 0; u < rows.length; u++) {
                var code2 = rows[u].getAttribute("data-show") || rows[u].getAttribute("data-code");
                var v2 = rows[u].querySelector(".fx-val");
                var rt = r[code2];
                if (v2) v2.textContent = rt > 0 ? rt.toLocaleString("en-US", { minimumFractionDigits: rt >= 10000 ? 0 : 2, maximumFractionDigits: rt >= 10000 ? 0 : 2 }) : "--";
            }
            writeDate(data);
            return true;
        }

        for (var i = 0; i < rows.length; i++) {
            var code = rows[i].getAttribute("data-code");
            var valEl = rows[i].querySelector(".fx-val");
            var rate = r[code];
            if (!valEl) continue;
            if (rate > 0) {
                valEl.textContent = fmt(krw / rate * (UNITS[code] || 1));
            } else {
                valEl.textContent = "--";
            }
        }

        writeDate(data);
        return true;
    }

    function writeDate(data) {
        var t = new Date((data.time_last_update_unix || 0) * 1000);
        if (!isNaN(t.getTime()) && data.time_last_update_unix) {
            dateEl.textContent = (t.getMonth() + 1) + "/" + t.getDate() + T(" 기준 (1일 1회 자동갱신)", " · updated daily");
        } else {
            dateEl.textContent = T("1일 1회 자동갱신", "Updated once a day");
        }
        if (base === "USD") dateEl.textContent = "Per 1 USD · " + dateEl.textContent;
    }

    function fetchRates(cache) {
        return fetch(API_URL)
            .then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            })
            .then(function (data) {
                if (!data || data.result !== "success" || !data.rates) throw new Error("bad data");
                if (render(data)) writeCache(data);
            })
            .catch(function () {
                // 실패하면 저장해 둔 값을 계속 보여줘요. 저장된 값도 없으면 안내 문구만.
                if (!cache) dateEl.textContent = T("환율을 불러오지 못했어요", "Couldn't load exchange rates");
            });
    }

    function update() {
        var cache = readCache();
        var now = Date.now();

        if (cache) {
            render(cache.data);
            var dueByApi = now >= cache.nextAt;
            var enoughGap = now - cache.fetchedAt >= MIN_GAP_MS;
            if (!(dueByApi && enoughGap)) return;   // 아직 갱신할 때가 아니에요
        }
        fetchRates(cache);
    }

    update();
    setInterval(update, CHECK_EVERY_MS);
})();
