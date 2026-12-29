window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* 환율 계산기 (fx.html / fx-en.html, 2026-11-25 · 2026-12-08 26개 통화, 오른쪽 표 = 오늘의 환율 한눈에)
   - 환율: ExchangeRate-API 무료 공개 주소 (홈 환율 칸 fx.js와 같은 곳, 출처 표기 필요)
     https://open.er-api.com/v6/latest/USD  — 하루 한 번 갱신
   - 홈과 같은 저장 칸(localStorage "fxRates.v1")을 함께 써서, 이미 받은 값이 있으면 다시 받지 않아요
   - 1 외화 = rates.KRW ÷ rates.외화 원
   - 외화칸·원화칸 어느 쪽에 넣어도 반대쪽이 계산돼요
   - 마지막으로 고른 통화는 이 기기에 기억("fxCalc.v1"). 주소에 ?c=JPY 처럼 붙이면 그 통화로 시작 */
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    if (!$("fx-amt")) return;

    const EN = !!window.SITE_EN;
    const API_URL = "https://open.er-api.com/v6/latest/USD";
    const STORAGE_KEY = "fxRates.v1";
    const MY_KEY = EN ? "fxCalcEn.v1" : "fxCalc.v1";   /* 2026-12-15: 영문은 기준(USD)이 달라서 따로 기억 */
    const MIN_GAP_MS = 60 * 60 * 1000;

    /* 통화 목록 (2026-12-08: 13개 → 26개, 지역별로 묶음. 자주 쓰는 금액 표는 뺌)
       c 코드, ko/en 이름, u 표시 단위(엔·동·루피아·투그릭 100, 낍 1000), d 고를 때 처음 넣는 금액 */
    const GROUPS = [
        { ko: "미주 · 오세아니아", en: "Americas · Oceania", list: [
            { c: "USD", ko: "미국 달러", en: "US dollar", u: 1, d: 100 },
            { c: "CAD", ko: "캐나다 달러", en: "Canadian dollar", u: 1, d: 100 },
            { c: "MXN", ko: "멕시코 페소", en: "Mexican peso", u: 1, d: 1000 },
            { c: "AUD", ko: "호주 달러", en: "Australian dollar", u: 1, d: 100 },
            { c: "NZD", ko: "뉴질랜드 달러", en: "New Zealand dollar", u: 1, d: 100 }
        ] },
        { ko: "아시아", en: "Asia", list: [
            { c: "JPY", ko: "일본 엔", en: "Japanese yen", u: 100, d: 10000 },
            { c: "CNY", ko: "중국 위안", en: "Chinese yuan", u: 1, d: 100 },
            { c: "VND", ko: "베트남 동", en: "Vietnamese dong", u: 100, d: 100000 },
            { c: "THB", ko: "태국 바트", en: "Thai baht", u: 1, d: 1000 },
            { c: "TWD", ko: "대만 달러", en: "Taiwan dollar", u: 1, d: 1000 },
            { c: "HKD", ko: "홍콩 달러", en: "Hong Kong dollar", u: 1, d: 100 },
            { c: "MOP", ko: "마카오 파타카", en: "Macanese pataca", u: 1, d: 100 },
            { c: "SGD", ko: "싱가포르 달러", en: "Singapore dollar", u: 1, d: 100 },
            { c: "PHP", ko: "필리핀 페소", en: "Philippine peso", u: 1, d: 1000 },
            { c: "MYR", ko: "말레이시아 링깃", en: "Malaysian ringgit", u: 1, d: 100 },
            { c: "IDR", ko: "인도네시아 루피아", en: "Indonesian rupiah", u: 100, d: 100000 },
            { c: "LAK", ko: "라오스 낍", en: "Lao kip", u: 1000, d: 100000 },
            { c: "MNT", ko: "몽골 투그릭", en: "Mongolian tugrik", u: 100, d: 10000 },
            { c: "INR", ko: "인도 루피", en: "Indian rupee", u: 1, d: 1000 }
        ] },
        { ko: "유럽 · 중동", en: "Europe · Middle East", list: [
            { c: "EUR", ko: "유로", en: "Euro", u: 1, d: 100 },
            { c: "GBP", ko: "영국 파운드", en: "British pound", u: 1, d: 100 },
            { c: "CHF", ko: "스위스 프랑", en: "Swiss franc", u: 1, d: 100 },
            { c: "CZK", ko: "체코 코루나", en: "Czech koruna", u: 1, d: 1000 },
            { c: "SEK", ko: "스웨덴 크로나", en: "Swedish krona", u: 1, d: 1000 },
            { c: "TRY", ko: "튀르키예 리라", en: "Turkish lira", u: 1, d: 1000 },
            { c: "AED", ko: "아랍에미리트 디르함", en: "UAE dirham", u: 1, d: 100 }
        ] }
    ];
    /* 2026-12-15: 기준 화폐(위 칸) — 한글 사이트 원화(KRW), 영문 사이트 미국 달러(USD).
       영문은 목록에서 USD를 빼고 아시아 맨 앞에 KRW(1,000원 단위)를 넣어요. 처음 고른 통화: 한글 USD, 영문 KRW */
    const BASE = EN ? "USD" : "KRW";
    if (EN) {
        GROUPS[0].list = GROUPS[0].list.filter(o => o.c !== "USD");
        GROUPS[1].list.unshift({ c: "KRW", ko: "한국 원", en: "South Korean won", u: 1000, d: 100000 });
    }
    const CUR = [].concat(...GROUPS.map(g => g.list));
    const DEF_CUR = CUR.find(o => o.c === (EN ? "KRW" : "USD")) || CUR[0];
    const BASE_ONE = EN ? 1 : 10000;                       // 안내 줄·표: 영문 "1 USD =", 한글 "1만 원이면"
    const BASE_ONE_TXT = EN ? "1 USD" : "1만 원";
    let failed = false;   // 2026-12-30: 환율을 못 받았으면 금액을 쳐도 "불러오는 중"으로 바뀌지 않게
    let rates = null, cur = DEF_CUR, last = "won", rev = true;   /* 2026-12-15: rev = 위 칸이 원화(기본). 가운데 ⇅로 위아래 화폐 자리 바꿈 */
    const amt = $("fx-amt"), won = $("fx-won"), chips = $("fx-chips"), info = $("fx-info"),
          all = $("fx-all"), dateEl = $("fx-date"), codeEl = $("fx-code");

    function name(o) { return EN ? o.en : o.ko; }
    function perOne(o) { return rates && rates[BASE] > 0 && rates[o.c] > 0 ? rates[BASE] / rates[o.c] : 0; }   // 1 외화 = ? 기준 화폐
    function fmt(x, d) { return Number(x).toLocaleString(EN ? "en-US" : "ko-KR", { minimumFractionDigits: 0, maximumFractionDigits: d }); }
    function fmtWon(x) { return EN ? (x >= 1 ? fmt(x, 2) : Number(x).toLocaleString("en-US", { maximumSignificantDigits: 3 })) :   /* 영문 달러: 1 미만은 유효숫자 3자리 (0.0118 USD) */ (x >= 100 ? fmt(Math.round(x), 0) : fmt(x, 2)); }   // 기준 화폐 금액 (원화 / 영문은 달러)
    function fmtCur(x) { return fmt(x, x >= 1 ? 2 : 4); }
    function wonTxt(x) { return EN ? fmtWon(x) + " USD" : fmtWon(x) + "원"; }
    function parseNum(el) { const v = parseFloat(String(el.value || "").replace(/,/g, "")); return isFinite(v) ? v : NaN; }
    function bindNum(el) {
        el.addEventListener("input", function () {
            let raw = el.value.replace(/[^\d.]/g, "");
            const i = raw.indexOf(".");
            if (i >= 0) raw = raw.slice(0, i + 1) + raw.slice(i + 1).replace(/\./g, "");
            const parts = raw.split(".");
            parts[0] = parts[0].replace(/^0+(?=\d)/, "").slice(0, 13);
            const pos = el.selectionStart, before = el.value.length;
            el.value = (parts[0] ? Number(parts[0]).toLocaleString("en-US") : (raw.startsWith(".") ? "0" : "")) + (parts.length > 1 ? "." + parts[1].slice(0, 4) : "");
            try { const p = Math.max(0, pos + el.value.length - before); el.setSelectionRange(p, p); } catch (e) {}
        });
    }
    bindNum(amt); bindNum(won);

    /* 기억한 통화 / 주소의 ?c= */
    try {
        const m = /[?&]c=([A-Za-z]{3})/.exec(location.search);
        const s = JSON.parse(localStorage.getItem(MY_KEY) || "null");
        const want = (m && m[1].toUpperCase()) || (s && s.c);
        const f = CUR.find(o => o.c === want);
        if (f) cur = f;
        if (s && s.ok2 && !m) {          // 2026-12-15 새 저장 방식만 불러옴 (예전 저장은 무시 → 위 원화로 시작)
            rev = s.r !== false; amt.value = s.v || ""; won.value = s.w || ""; last = s.l === "amt" ? "amt" : "won";
        }
    } catch (e) {}
    amt.placeholder = "0"; won.placeholder = "0";      // 빈칸일 때 흐린 0
    function save() { try { localStorage.setItem(MY_KEY, JSON.stringify({ ok2: 1, c: cur.c, v: amt.value, w: won.value, r: rev, l: last })); } catch (e) {} }
    /* 위아래 화폐 자리: rev면 원화 칸이 위, 외화 칸이 아래 */
    const amtRow = amt.closest("label"), wonRow = won.closest("label"), midRow = document.querySelector(".fx-conv .uc-link");
    function setOrder() {
        if (!amtRow || !wonRow || !midRow) return;
        midRow.parentNode.insertBefore(rev ? wonRow : amtRow, midRow);
        midRow.parentNode.insertBefore(rev ? amtRow : wonRow, midRow.nextSibling);
    }
    setOrder();
    /* 2026-12-15: 761~980px(태블릿)에서는 두 칸이면 오른쪽 표 상자가 좁아 표가 밖으로 나가서 → 계산기 아래로 한 칸 (한·영 모두) */
    (function () {
        const st = document.createElement("style");
        st.textContent = "@media (max-width:980px){.theme-fx .tp-tool{grid-template-columns:minmax(0,1fr)}}";
        document.head.appendChild(st);
    })();
    /* 2026-12-15: 영문 표는 셋째 칸("100 JPY = 0.644 USD")이 길어서 PC·폰 모두 통화 이름을 코드 아래 둘째 줄로, 셋째 칸 줄바꿈 허용 (상자 밖으로 잘리지 않게) */
    if (EN) {
        const st = document.createElement("style");
        st.textContent = ".fx-all-box .uc-table td:first-child b{min-width:0}.fx-all-box .uc-table td:first-child span{display:block;font-size:.74rem;line-height:1.2}.fx-all-box .uc-table td:first-child{width:auto}.fx-all-box .uc-table td:last-child{white-space:normal;min-width:7.5em}";
        document.head.appendChild(st);
    }
    if (EN && wonRow) { const bu = wonRow.querySelector(".uc-unit"); if (bu) bu.textContent = "USD"; won.setAttribute("aria-label", "Amount in US dollars"); }

    function pick(o) {
        cur = o;
        if (rev) { if (!isNaN(parseNum(won))) last = "won"; }      // 위가 원화면 원화 금액 그대로 새 통화로
        else { amt.value = o.d.toLocaleString("en-US"); last = "amt"; }
        paintAll();
    }
    function paintChips() {
        chips.innerHTML = "";
        GROUPS.forEach(g => {
            const h = document.createElement("span");
            h.className = "fx-grp"; h.textContent = EN ? g.en : g.ko;
            chips.appendChild(h);
            g.list.forEach(o => {
                const b = document.createElement("button");
                b.type = "button"; b.className = o === cur ? "on" : "";
                b.innerHTML = `<b>${o.c}</b> ${name(o)}`;
                b.setAttribute("aria-pressed", o === cur ? "true" : "false");
                b.addEventListener("click", function () { pick(o); });
                chips.appendChild(b);
            });
        });
    }
    const FAIL_TXT = T("환율을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.", "Couldn't load exchange rates. Please try again later.");
    function compute() {
        const p = perOne(cur);
        codeEl.textContent = cur.c;
        if (!p) { info.textContent = failed ? FAIL_TXT : T("환율을 불러오는 중이에요…", "Loading exchange rates…"); return; }
        if (last === "amt") {
            const v = parseNum(amt);
            won.value = isNaN(v) ? "" : fmtWon(v * p);
        } else {
            const v = parseNum(won);
            amt.value = isNaN(v) ? "" : fmtCur(v / p);
        }
        const unitTxt = `${fmt(cur.u, 0)} ${cur.c}`;
        const ia = `${unitTxt} = <b>${EN ? wonTxt(p * cur.u) : fmt(p * cur.u, 2) + "원"}</b>`, ib = `${BASE_ONE_TXT} = <b>${fmtCur(BASE_ONE / p)} ${cur.c}</b>`;
        info.innerHTML = rev ? ib + " · " + ia : ia + " · " + ib;
        save();
    }
    /* 오른쪽 표: 26개 통화 한눈에 (지역별). 줄을 누르면 그 통화로 바뀜 */
    function paintTables() {
        all.innerHTML = "";
        const head = document.createElement("thead");
        head.innerHTML = EN ? `<tr><th scope="col">Currency</th><th scope="col">1 USD buys</th><th scope="col">Worth in USD</th></tr>`
                            : `<tr><th scope="col">통화</th><th scope="col">원화</th><th scope="col">1만 원이면</th></tr>`;
        all.appendChild(head);
        GROUPS.forEach(g => {
            const tb = document.createElement("tbody");
            tb.innerHTML = `<tr class="fx-gh"><th colspan="3" scope="colgroup">${EN ? g.en : g.ko}</th></tr>`;
            g.list.forEach(o => {
                const q = perOne(o), tr = document.createElement("tr");
                tr.className = "fx-pick" + (o === cur ? " on" : "");
                tr.tabIndex = 0;
                tr.setAttribute("role", "button");
                tr.setAttribute("aria-pressed", o === cur ? "true" : "false");
                tr.title = T(name(o) + " 계산하기", "Convert " + name(o));
                const per = q ? BASE_ONE / q : 0, perTxt = q ? fmt(per, per >= 1000 ? 0 : per >= 1 ? 2 : 4) + " " + o.c : "--", inBase = q ? wonTxt(q * o.u) : "--";
                /* 2026-12-15 16:3x 영문 표: 첫 칸은 통화 이름만(앞의 "1 CAD" 숫자를 빼서 "1 CAD = 1.44 CAD"처럼 읽히지 않게),
                   셋째 칸에 단위를 붙여 "1 CAD = 0.69 USD", "100 JPY = 0.67 USD" */
                tr.innerHTML = EN ? `<td><b>${o.c}</b> <span>${name(o)}</span></td><td>${perTxt}</td><td>${q ? fmt(o.u, 0) + " " + o.c + " = " + inBase : "--"}</td>`
                                  : `<td><b>${fmt(o.u, 0)} ${o.c}</b> <span>${name(o)}</span></td><td>${inBase}</td><td>${perTxt}</td>`;
                tr.addEventListener("click", function () {
                    pick(o);
                    if (window.innerWidth <= 760) amt.scrollIntoView({ behavior: "smooth", block: "center" });
                });
                tr.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tr.click(); } });
                tb.appendChild(tr);
            });
            all.appendChild(tb);
        });
    }
    function paintAll() { paintChips(); compute(); paintTables(); }

    amt.addEventListener("input", function () { last = "amt"; compute(); });
    won.addEventListener("input", function () { last = "won"; compute(); });
    /* 2026-12-12: 바꿔 넣기 = 방금 친 숫자를 그대로 반대쪽 칸으로 옮겨서 반대 방향으로 계산
       (예: 100 USD → 132,549원 상태에서 누르면 100원 → 0.08 USD). 예전엔 두 칸 숫자를 서로 바꿔서 132,549 USD가 됐음 */
    function doSwap() {
        if (last === "amt") { const v = parseNum(amt); won.value = isNaN(v) ? "" : fmtWon(v); last = "won"; }
        else { const v = parseNum(won); amt.value = isNaN(v) ? "" : v.toLocaleString("en-US", { maximumFractionDigits: 4 }); last = "amt"; }
        compute();
        (last === "amt" ? amt : won).focus();
    }
    $("fx-swap").addEventListener("click", doSwap);
    /* 2026-12-15: 두 입력칸 사이 ⇅ 화살표를 눌러도 [금액 바꿔 넣기]와 똑같이 바뀌어요 (모양은 여기서 바로 넣음 — css 캐시 대비) */
    (function () {
        const mid = document.querySelector(".fx-conv .uc-link");
        const svg = mid && mid.querySelector("svg");
        if (!svg) return;
        const st = document.createElement("style");
        st.textContent = ".fx-conv .uc-link{height:30px}" +
            ".fx-conv .fx-mid{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border-radius:50%;border:1px solid currentColor;background:rgba(255,255,255,.06);color:inherit;cursor:pointer;flex:none;transition:background .15s,transform .25s}" +
            ".fx-conv .fx-mid:hover{background:rgba(255,255,255,.2)}" +
            ".fx-conv .fx-mid:active{transform:rotate(180deg)}" +
            ".fx-conv .fx-mid:focus-visible{outline:2px solid currentColor;outline-offset:2px}" +
            ".fx-conv .fx-mid svg{width:16px;height:16px}" +
            /* 2026-12-18: 원화·외화 입력칸 30% 작게 (높이 58→41, 글씨 1.6→1.12rem, 단위 칸 128→90px), 좌우 여백 18px. 폰은 54→38·여백 10px, 글씨는 아이폰 자동 확대 막으려고 16px(1rem) 아래로 안 내림 */
            ".fx-conv .uc-in{height:41px;border-radius:8px;margin-left:18px;margin-right:18px}.fx-conv .uc-in input{font-size:1.12rem;padding:0 11px}.fx-conv .uc-unit{min-width:90px;padding:0 10px;font-size:.8rem}" +
            "@media (max-width:760px){.fx-conv .uc-in{height:38px;margin-left:10px;margin-right:10px}.fx-conv .uc-in input{font-size:1rem}.fx-conv .uc-unit{min-width:76px;font-size:.76rem;padding:0 8px}}";
        document.head.appendChild(st);
        const b = document.createElement("button");
        b.type = "button"; b.className = "fx-mid";
        b.title = T("위아래 화폐 바꾸기", "Swap currencies");
        b.setAttribute("aria-label", b.title);
        mid.removeAttribute("aria-hidden");
        mid.replaceChild(b, svg);
        b.appendChild(svg);
        b.addEventListener("click", flipCur);
    })();
    /* 가운데 ⇅ = 위아래 화폐 자리 바꾸기. 위 칸 숫자는 그대로 두고 새 위 화폐로 계산
       (예: 위 10,000원 · 아래 6.8 USD → 위 10,000 USD · 아래 14,700,000원) */
    function flipCur() {
        const v = parseNum(rev ? won : amt);
        rev = !rev;
        setOrder();
        if (rev) { won.value = isNaN(v) ? "" : fmtWon(v); last = "won"; }
        else { amt.value = isNaN(v) ? "" : v.toLocaleString("en-US", { maximumFractionDigits: 4 }); last = "amt"; }
        compute();
        (rev ? won : amt).focus();
    }
    /* ↺ 처음부터 다시 계산: 위 원화 · 아래 USD, 두 칸 빈칸, 위 칸에 커서 */
    (function () {
        if (!document.getElementById("tp-reset-style")) {
            const st = document.createElement("style"); st.id = "tp-reset-style";
            st.textContent = ".tp-reset-row{display:flex;justify-content:center;margin-top:14px}.tp-btn.tp-reset{font-weight:700;padding-left:18px;padding-right:18px}";
            document.head.appendChild(st);
        }
        const row = document.createElement("div"); row.className = "tp-reset-row";
        const r = document.createElement("button"); r.type = "button"; r.className = "tp-btn tp-reset"; r.id = "fx-reset";
        r.textContent = "↺ " + T("처음부터 다시 계산", "Start over");
        r.title = T("입력한 금액을 지우고 처음 상태(위 원화 · 아래 달러)로 돌아가요", "Clear the amounts and go back to USD on top, KRW below");
        row.appendChild(r);
        const anchor = $("fx-swap").closest(".fx-row");
        anchor.parentNode.insertBefore(row, anchor.nextSibling);
        r.addEventListener("click", function () {
            rev = true; cur = DEF_CUR; amt.value = ""; won.value = ""; last = "won";
            setOrder(); paintAll();
            won.focus();
        });
    })();

    /* ---------- 환율 받기 (홈 fx.js와 같은 저장 칸) ---------- */
    function readCache() { try { const c = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); return c && c.data && c.data.rates ? c : null; } catch (e) { return null; } }
    function writeCache(data) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ fetchedAt: Date.now(), nextAt: (data.time_next_update_unix || 0) * 1000, data: data })); } catch (e) {} }
    function use(data) {
        rates = data.rates;
        const t = new Date((data.time_last_update_unix || 0) * 1000);
        if (data.time_last_update_unix && !isNaN(t.getTime())) {
            dateEl.textContent = EN ? `Rates as of ${t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} (updated once a day)`
                                    : `${t.getFullYear()}년 ${t.getMonth() + 1}월 ${t.getDate()}일 기준 (하루 한 번 갱신)`;
            const ad = $("fx-all-date");   // 오른쪽 표 제목 옆 업데이트 날짜 (2026-12-08)
            if (ad) {
                ad.style.whiteSpace = "nowrap";
                ad.textContent = EN ? ` · Updated ${t.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                                    : ` · ${t.getMonth() + 1}월 ${t.getDate()}일 업데이트`;
            }
        }
        paintAll();
    }
    const cache = readCache();
    if (cache) use(cache.data); else paintAll();
    const now = Date.now();
    if (!cache || (now >= cache.nextAt && now - cache.fetchedAt >= MIN_GAP_MS)) {
        fetch(API_URL).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
            .then(d => { if (!d || d.result !== "success" || !d.rates) throw new Error("bad"); writeCache(d); use(d); })
            .catch(() => { if (!rates) { failed = true; info.textContent = FAIL_TXT; dateEl.textContent = ""; } });
    }
})();
