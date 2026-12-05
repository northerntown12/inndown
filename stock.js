window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */

(function () {
    "use strict";

    var widget = document.getElementById("stock-widget");
    if (!widget) return;

    /* ---------- 설정 ---------- */
    // ★ Cloudflare Worker를 만든 뒤 나온 주소로 바꿔 주세요.
    var WORKER_URL = "https://stockproxy.sumerboy.workers.dev/";

    var REFRESH_MS = 60 * 1000;
    var TIMEOUT_MS = 10 * 1000;
    var STORAGE_KEY = "stockQuotes.v1";

    var GROUPS = [
        { title: T("주요 지수", "Major indices"), items: [
            { sym: "^KS11",  name: T("코스피", "KOSPI"),     kind: "idx", url: "https://finance.naver.com/sise/sise_index.naver?code=KOSPI" },
            { sym: "^KQ11",  name: T("코스닥", "KOSDAQ"),     kind: "idx", url: "https://finance.naver.com/sise/sise_index.naver?code=KOSDAQ" },
            { sym: "^DJI",   name: T("다우존스", "Dow Jones"),   kind: "idx", url: "https://finance.naver.com/world/sise.naver?symbol=DJI@DJI" },
            { sym: "^IXIC",  name: T("나스닥", "Nasdaq"),     kind: "idx", url: "https://finance.naver.com/world/sise.naver?symbol=NAS@IXIC" },
            { sym: "^GSPC",  name: "S&P 500",    kind: "idx", url: "https://finance.naver.com/world/sise.naver?symbol=SPI@SPX" },
            { sym: "^N225",  name: T("닛케이225", "Nikkei 225"),  kind: "idx", url: "https://finance.naver.com/world/sise.naver?symbol=NII@NI225" }
        ]},
        { title: T("인기 종목", "Popular stocks"), items: [
            { sym: "005930.KS", name: T("삼성전자", "Samsung Elec."),   kind: "krw", url: "https://finance.naver.com/item/main.naver?code=005930" },
            { sym: "000660.KS", name: T("SK하이닉스", "SK hynix"), kind: "krw", url: "https://finance.naver.com/item/main.naver?code=000660" },
            { sym: "035420.KS", name: "NAVER",      kind: "krw", url: "https://finance.naver.com/item/main.naver?code=035420" },
            { sym: "NVDA",      name: T("엔비디아", "NVIDIA"),   kind: "usd", url: "https://m.stock.naver.com/worldstock/stock/NVDA.O/total" },
            { sym: "TSLA",      name: T("테슬라", "Tesla"),     kind: "usd", url: "https://m.stock.naver.com/worldstock/stock/TSLA.O/total" },
            { sym: "AAPL",      name: T("애플", "Apple"),       kind: "usd", url: "https://m.stock.naver.com/worldstock/stock/AAPL.O/total" }
        ]}
    ];

    /* 영문 홈(index-en.html): 미국·영국·프랑스·독일·일본 (2026-12-05)
       종목 기호는 Yahoo Finance 기호 그대로 (Worker는 아무 기호나 최대 20개 받음).
       ⚠ 애드센스 신청 때는 한·영 모두 시세 칸을 링크 칸으로 바꿀 예정 */
    var YF = "https://finance.yahoo.com/quote/";
    var GROUPS_EN = [
        { title: "Major indices", items: [
            { sym: "^GSPC",  name: "S&P 500",    kind: "idx", flag: "US" },
            { sym: "^IXIC",  name: "Nasdaq",     kind: "idx", flag: "US" },
            { sym: "^FTSE",  name: "FTSE 100",   kind: "idx", flag: "UK" },
            { sym: "^FCHI",  name: "CAC 40",     kind: "idx", flag: "FR" },
            { sym: "^GDAXI", name: "DAX",        kind: "idx", flag: "DE" },
            { sym: "^N225",  name: "Nikkei 225", kind: "idx", flag: "JP" }
        ]},
        { title: "Popular stocks", items: [
            { sym: "NVDA",    name: "NVIDIA",      kind: "usd", flag: "US" },
            { sym: "AAPL",    name: "Apple",       kind: "usd", flag: "US" },
            { sym: "AZN.L",   name: "AstraZeneca", kind: "gbp", flag: "UK" },   // 런던 시세는 펜스(GBp) → 100으로 나눠 £
            { sym: "MC.PA",   name: "LVMH",        kind: "eur", flag: "FR" },
            { sym: "SAP.DE",  name: "SAP",         kind: "eur", flag: "DE" },
            { sym: "7203.T",  name: "Toyota",      kind: "jpy", flag: "JP" }
        ]}
    ];
    if (window.SITE_EN) {
        GROUPS = GROUPS_EN;
        GROUPS.forEach(function (g) { g.items.forEach(function (it) { it.url = YF + encodeURIComponent(it.sym); }); });
        STORAGE_KEY = "stockQuotesEn.v1";   // 한국 홈과 저장값 따로
        /* 영미식 색: 오름 초록 ▲ / 내림 빨강 ▼ (한국 홈은 빨강 오름 / 파랑 내림 그대로) */
        widget.classList.add("stk-west");
        var wst = document.createElement("style");
        wst.textContent = ".stock-widget.stk-west .stk-chg.up{color:#6fe39a}.stock-widget.stk-west .stk-chg.down{color:#ff8a8a}";
        document.head.appendChild(wst);
    }

    /* ---------- 화면 만들기 ---------- */
    var cells = {};   // 심볼 → { price, chg }
    var allSymbols = [];

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    var title = el("h3", "stk-title", T("오늘의 주식시장", "Today's Stock Market"));
    widget.appendChild(title);
    /* 거래일 (2026-11-15): 한국·미국 거래일이 같으면 한 번, 다르면 각각 */
    var dateEl = el("div", "stk-date", "");
    widget.appendChild(dateEl);

    GROUPS.forEach(function (g) {
        widget.appendChild(el("div", "stk-group", g.title));
        var ul = el("ul", "stk-list");
        g.items.forEach(function (it) {
            allSymbols.push(it.sym);
            var li = el("li");
            var name = el("a", "stk-name", it.name);
            name.href = it.url;
            name.target = "_blank";
            name.rel = "noopener noreferrer";
            name.title = T("네이버 증권에서 보기", "View on Yahoo Finance");
            var price = el("b", "stk-price", "--");
            var chg = el("span", "stk-chg", "--");
            li.appendChild(name);
            li.appendChild(price);
            li.appendChild(chg);
            ul.appendChild(li);
            cells[it.sym] = { price: price, chg: chg, item: it };
        });
        widget.appendChild(ul);
    });

    var foot = el("div", "stk-foot");
    var statusEl = el("span", "", T("불러오는 중...", "Loading..."));
    foot.appendChild(statusEl);
    foot.appendChild(el("span", "", T("시세는 지연될 수 있어요 · Yahoo Finance", "Quotes may be delayed · Yahoo Finance")));
    widget.appendChild(foot);

    /* ---------- 표시 ---------- */
    function fmtNum(n, digits) {
        return n.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }

    function fmtPrice(item, p) {
        if (item.kind === "krw") return fmtNum(p, 0) + T("원", " KRW");
        if (item.kind === "usd") return "$" + fmtNum(p, 2);
        if (item.kind === "gbp") return "\u00A3" + fmtNum(p / 100, 2);   // GBp(펜스) → £
        if (item.kind === "eur") return "\u20AC" + fmtNum(p, 2);
        if (item.kind === "jpy") return "\u00A5" + fmtNum(p, 0);
        return fmtNum(p, 2);
    }

    function paint(quotes) {
        paintDate(quotes);
        allSymbols.forEach(function (sym) {
            var c = cells[sym];
            var q = quotes && quotes[sym];
            c.chg.className = "stk-chg";
            if (!q || typeof q.p !== "number") {
                c.price.textContent = "--";
                c.chg.textContent = "--";
                return;
            }
            c.price.textContent = fmtPrice(c.item, q.p);

            if (typeof q.c === "number" && q.c > 0) {
                var pct = (q.p - q.c) / q.c * 100;
                var abs = Math.abs(pct);
                if (abs < 0.005) {
                    c.chg.textContent = "- 0.00%";
                } else if (pct > 0) {
                    c.chg.textContent = "\u25B2 " + fmtNum(abs, 2) + "%";
                    c.chg.className = "stk-chg up";
                } else {
                    c.chg.textContent = "\u25BC " + fmtNum(abs, 2) + "%";
                    c.chg.className = "stk-chg down";
                }
            } else {
                c.chg.textContent = "--";
            }
        });
    }

    function pad2(n) { return (n < 10 ? "0" : "") + n; }

    /* 시세 시각(ms)을 그 나라 시간 기준 날짜로: {key:"2026-11-14", text:"11/14(금)"} */
    var KO_DAYS = ["일", "월", "화", "수", "목", "금", "토"];
    var EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var EN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function marketDay(ms, tz) {
        if (!ms) return null;
        try {
            var parts = {};
            new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" })
                .formatToParts(new Date(ms)).forEach(function (p) { parts[p.type] = p.value; });
            var y = +parts.year, m = +parts.month, d = +parts.day;
            var wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
            return {
                key: y + "-" + pad2(m) + "-" + pad2(d),
                text: window.SITE_EN ? EN_DAYS[wd] + ", " + EN_MON[m - 1] + " " + d : m + "/" + d + "(" + KO_DAYS[wd] + ")"
            };
        } catch (e) { return null; }
    }
    function firstTime(quotes, list) {
        for (var i = 0; i < list.length; i++) {
            var q = quotes && quotes[list[i]];
            if (q && q.t) return q.t;
        }
        return 0;
    }
    function paintDateEn(quotes) {
        var mk = [
            ["US", marketDay(firstTime(quotes, ["^GSPC", "^IXIC", "NVDA"]), "America/New_York")],
            ["Europe", marketDay(firstTime(quotes, ["^FTSE", "^GDAXI", "^FCHI"]), "Europe/London")],
            ["Japan", marketDay(firstTime(quotes, ["^N225", "7203.T"]), "Asia/Tokyo")]
        ].filter(function (x) { return x[1]; });
        if (!mk.length) { dateEl.textContent = ""; return; }
        var same = mk.every(function (x) { return x[1].key === mk[0][1].key; });
        if (same) { dateEl.textContent = "Trading day " + mk[0][1].text; return; }
        dateEl.textContent = mk.map(function (x) { return x[0] + " " + x[1].text.replace(/^[A-Za-z]+, /, ""); }).join(" · ");
    }
    function paintDate(quotes) {
        if (window.SITE_EN) { paintDateEn(quotes); return; }
        var kr = marketDay(firstTime(quotes, ["^KS11", "^KQ11", "005930.KS"]), "Asia/Seoul");
        var us = marketDay(firstTime(quotes, ["^GSPC", "^DJI", "^IXIC", "NVDA"]), "America/New_York");
        if (!kr && !us) { dateEl.textContent = ""; return; }
        if (kr && us && kr.key === us.key) {
            dateEl.textContent = T("거래일 ", "Trading day ") + kr.text;
        } else {
            var parts = [];
            if (kr) parts.push(T("한국 ", "KR ") + kr.text);
            if (us) parts.push(T("미국 ", "US ") + us.text);
            dateEl.textContent = T("거래일 · ", "Trading day · ") + parts.join(" · ");
        }
    }

    function setStatus(ts, failed) {
        var d = new Date(ts);
        var t = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
        statusEl.textContent = failed ? t + T(" 기준 (새로 받지 못했어요)", " (couldn't refresh)") : T(t + " 갱신", "Updated " + t);
    }

    /* ---------- 저장값 ---------- */
    function readCache() {
        try {
            var c = JSON.parse(localStorage.getItem(STORAGE_KEY));
            return c && c.data ? c : null;
        } catch (e) { return null; }
    }

    function writeCache(fetchedAt, data) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ fetchedAt: fetchedAt, data: data })); } catch (e) { /* 무시 */ }
    }

    /* ---------- 받아오기 ---------- */
    var lastTry = 0;
    var busy = false;

    function refresh() {
        if (busy) return;

        if (WORKER_URL.indexOf("YOUR-WORKER") >= 0) {
            statusEl.textContent = T("중계 서버 주소(stock.js의 WORKER_URL)를 설정해 주세요", "Please set the relay server address (WORKER_URL in stock.js)");
            return;
        }

        busy = true;
        lastTry = Date.now();

        var ctrl = typeof AbortController === "function" ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
        var url = WORKER_URL + "?symbols=" + encodeURIComponent(allSymbols.join(","));

        fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
            .then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            })
            .then(function (json) {
                if (!json || !json.ok || !json.data) throw new Error("bad data");
                paint(json.data);
                writeCache(json.fetchedAt || Date.now(), json.data);
                setStatus(json.fetchedAt || Date.now(), false);
            })
            .catch(function () {
                var c = readCache();
                if (c) {
                    paint(c.data);
                    setStatus(c.fetchedAt, true);
                } else {
                    statusEl.textContent = T("시세를 불러오지 못했어요", "Couldn't load quotes");
                }
            })
            .then(function () {
                if (timer) clearTimeout(timer);
                busy = false;
            });
    }

    /* ---------- 시작 ---------- */
    var cached = readCache();
    if (cached) {
        paint(cached.data);
        setStatus(cached.fetchedAt, false);
    }

    refresh();

    setInterval(function () {
        if (!document.hidden) refresh();
    }, REFRESH_MS);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden && Date.now() - lastTry >= REFRESH_MS) refresh();
    });
})();
