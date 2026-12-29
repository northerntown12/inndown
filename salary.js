window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* 연봉 실수령액 계산기 (salary.html / salary-en.html, 2026-12-10)
   - 월급 = 연봉 ÷ 12 (퇴직금 포함 연봉이면 ÷ 13)
   - 4대 보험 (근로자 몫): 해마다 다른 요율은 아래 RATES. 국민연금 기준소득월액 41만~659만(2026.7~2027.6)
     2026: 국민연금 4.75%, 건강 3.595%, 장기요양 = 건강보험료 × 0.9448/7.19 (=13.14%), 고용 0.9%
     2027: 국민연금 5%, 건강 3.595%, 장기요양 = 건강보험료 × 0.9994/7.19 (=13.90%), 고용 1.0%
     → 각각 10원 아래 버림. 비과세(식대 등)는 빼고 계산
   - 소득세: 근로소득 간이세액표(소득세법 시행령 별표2, 2026.2.27 개정, 2026.3.1 시행)
     표의 행 일부(아래 TAX)를 넣고 그 사이는 곧게 이어서 계산 → 실제 표와 몇십 원 정도 다를 수 있음
     8~20세 자녀 공제: 1명 20,830원, 2명 45,830원, 3명부터 1명마다 33,330원 더
     1,000만 원 넘는 월급은 표 아래 산식대로
   - 지방소득세 = 소득세 × 10%
   ★ 매년 고칠 곳: RATES에 새해 한 줄 (한국 시각 1월 1일 0시부터 저절로 바뀜, 새해 줄이 없으면 마지막 해 것. 미리 보기: salary.html?y=2027), PENSION_MIN/MAX (7월), TAX·CHILD (간이세액표가 바뀔 때)
   계산은 모두 브라우저 안에서만 해요. 입력값은 이 기기에 기억("salaryForm.v1"). */
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    if (!$("sl-pay")) return;

    const EN = !!window.SITE_EN;
    const KEY = "salaryForm.v1";
    /* 2026-12-30: 연도별 요율 (근로자 몫). 2027 출처: 국민연금공단 연도별 보험료율 표(기여금 5.00%), 복지부 9.8 건정심(7.19% 동결),
       복지부 12.22 장기요양보험료율 0.9994% 확정, 12.29 국무회의 고용보험 실업급여 2.0%(노사 각 1.0%) */
    const RATES = {
        2026: { pension: 0.0475, health: 0.03595, care: 0.009448 / 0.0719, job: 0.009 },
        2027: { pension: 0.05,   health: 0.03595, care: 0.009994 / 0.0719, job: 0.01 }
    };
    const YEAR = (function () {
        const ys = Object.keys(RATES).map(Number).sort(), q = +((location.search.match(/[?&]y=(\d{4})/) || [])[1] || 0);
        const y = RATES[q] ? q : new Date(Date.now() + 9 * 3600000).getUTCFullYear();   // 한국 시각의 해
        return Math.min(Math.max(y, ys[0]), ys[ys.length - 1]);
    })();
    const RATE = RATES[YEAR];
    const pc = (x, d) => (x * 100).toFixed(d == null ? 3 : d).replace(/\.?0+$/, "") + "%";   // 0.0475 → 4.75%
    const PC = { pension: pc(RATE.pension), health: pc(RATE.health), care: (RATE.care * 100).toFixed(2) + "%", job: RATE.job === 0.01 ? "1.0%" : pc(RATE.job) };
    const PENSION_MIN = 410000, PENSION_MAX = 6590000;                                         /* 2026.7.1~2027.6.30 */
    const CHILD = [0, 20830, 45830];   /* 3명부터 45,830 + (자녀 수 - 2) × 33,330 */
    const CHILD_MORE = 33330;

    /* 간이세액표 일부: [월급여(천원) 이상, 가족 1명 … 11명] ("-"는 0). 행 너비: 1,500 미만 5천원, 3,000 미만 10천원, 그 위 20천원 */
    const TAX = [
        [1000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [1200, 2990, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [1400, 6800, 2300, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [1600, 10980, 6480, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [1800, 15110, 10610, 2630, 0, 0, 0, 0, 0, 0, 0, 0],
        [2000, 19520, 14750, 6600, 3220, 0, 0, 0, 0, 0, 0, 0],
        [2200, 25950, 18950, 10570, 7190, 3820, 0, 0, 0, 0, 0, 0],
        [2400, 32380, 25380, 14530, 11160, 7780, 4410, 1030, 0, 0, 0, 0],
        [2600, 39690, 32020, 18650, 15270, 11900, 8520, 5150, 1770, 0, 0, 0],
        [2800, 56800, 39300, 25180, 19930, 16130, 12760, 9380, 6010, 2630, 0, 0],
        [3000, 74350, 56850, 31940, 26690, 21440, 17100, 13730, 10350, 6980, 3600, 0],
        [3200, 91460, 73960, 38540, 33290, 28040, 22790, 17970, 14590, 11220, 7840, 4470],
        [3400, 114990, 91080, 54640, 41510, 34500, 29250, 24000, 18750, 15370, 12000, 8620],
        [3500, 127220, 102220, 62460, 49340, 37630, 32380, 27130, 21880, 17390, 14010, 10640],
        [3600, 139440, 114440, 70280, 57160, 44030, 35510, 30260, 25010, 19760, 16020, 12650],
        [3800, 169260, 141400, 87680, 74560, 61430, 48310, 37220, 31970, 26720, 21470, 17120],
        [4000, 195960, 167950, 109590, 91670, 78550, 65420, 52300, 39170, 33570, 28320, 23070],
        [4200, 222660, 194500, 134040, 115290, 96540, 82540, 69410, 56290, 43160, 35160, 29910],
        [4400, 249360, 221050, 158490, 139740, 120990, 102240, 86530, 73400, 60280, 47150, 36760],
        [4500, 262840, 234460, 170850, 152100, 133350, 114600, 95850, 82050, 68930, 55800, 42680],
        [4600, 279370, 250910, 186250, 167500, 148750, 130000, 111250, 92500, 77960, 64830, 51710],
        [4800, 307420, 278810, 212050, 193300, 174550, 155800, 137050, 118300, 99550, 82890, 69770],
        [5000, 335470, 306710, 237850, 219100, 200350, 181600, 162850, 144100, 125350, 106600, 87850],
        [5200, 363520, 334610, 263650, 244900, 226150, 207400, 188650, 169900, 151150, 132400, 113650],
        [5400, 391570, 362510, 289450, 270700, 251950, 233200, 214450, 195700, 176950, 158200, 139450],
        [5600, 419620, 390410, 315250, 296500, 277750, 259000, 240250, 221500, 202750, 184000, 165250],
        [5800, 447670, 418310, 341050, 322300, 303550, 284800, 266050, 247300, 228550, 209800, 191050],
        [6000, 505900, 466060, 395720, 376970, 358220, 339470, 320720, 301970, 283220, 264470, 245720],
        [6200, 551260, 503810, 422120, 403370, 384620, 365870, 347120, 328370, 309620, 290870, 272120],
        [6400, 596620, 548930, 448520, 429770, 411020, 392270, 373520, 354770, 336020, 317270, 298520],
        [6600, 641980, 594050, 474920, 456170, 437420, 418670, 399920, 381170, 362420, 343670, 324920],
        [6800, 687340, 639170, 515110, 485110, 463820, 445070, 426320, 407570, 388820, 370070, 351320],
        [7000, 732700, 684290, 557350, 527350, 497350, 471470, 452720, 433970, 415220, 396470, 377720],
        [7200, 778060, 729410, 599590, 569590, 539590, 509590, 479590, 460370, 441620, 422870, 404120],
        [7400, 823420, 774530, 641830, 611830, 581830, 551830, 521830, 491830, 468020, 449270, 430520],
        [7600, 868780, 819650, 684070, 654070, 624070, 594070, 564070, 534070, 504070, 475670, 456920],
        [7800, 914140, 864770, 726310, 696310, 666310, 636310, 606310, 576310, 546310, 516310, 486310],
        [8000, 959500, 909890, 768550, 738550, 708550, 678550, 648550, 618550, 588550, 558550, 528550],
        [8200, 1004860, 955010, 810790, 780790, 750790, 720790, 690790, 660790, 630790, 600790, 570790],
        [8400, 1050780, 1000680, 853580, 823580, 793580, 763580, 733580, 703580, 673580, 643580, 613580],
        [8600, 1097580, 1047240, 897260, 867260, 837260, 807260, 777260, 747260, 717260, 687260, 657260],
        [8800, 1144380, 1093800, 940940, 910940, 880940, 850940, 820940, 790940, 760940, 730940, 700940],
        [9000, 1191180, 1140360, 984620, 954620, 924620, 894620, 864620, 834620, 804620, 774620, 744620],
        [9200, 1237980, 1186920, 1028300, 998300, 968300, 938300, 908300, 878300, 848300, 818300, 788300],
        [9400, 1306070, 1233480, 1071980, 1041980, 1011980, 981980, 951980, 921980, 891980, 861980, 831980],
        [9600, 1374320, 1299160, 1115660, 1085660, 1055660, 1025660, 995660, 965660, 935660, 905660, 875660],
        [9800, 1442570, 1367060, 1159340, 1129340, 1099340, 1069340, 1039340, 1009340, 979340, 949340, 919340],
        [9980, 1503990, 1428170, 1198650, 1168650, 1138650, 1108650, 1078650, 1048650, 1018650, 988650, 958650]
    ];
    const TAX_10M = [1507400, 1431570, 1200840, 1170840, 1140840, 1110840, 1080840, 1050840, 1020840, 990840, 960840];   /* 10,000천원 */

    const floor10 = x => Math.floor((x + 1e-6) / 10) * 10;   // 2026-12-30: 3,000,000 × 0.9%가 26,999.999…로 계산돼 26,990원이 되던 것
    function mid(k) { return (k + (k < 1500 ? 2.5 : k < 3000 ? 5 : 10)) * 1000; }   /* 그 행의 가운데 월급 */

    /* 간이세액표 소득세 (자녀 공제 전, 100%) */
    function tableTax(m, fam) {
        const c = Math.min(Math.max(fam, 1), 11);
        if (m > 10000000) {
            const b = TAX_10M[c - 1], x = m - 10000000;
            if (m <= 14000000) return b + x * 0.98 * 0.35 + 25000;
            if (m <= 28000000) return b + 1397000 + (m - 14000000) * 0.98 * 0.38;
            if (m <= 30000000) return b + 6610600 + (m - 28000000) * 0.98 * 0.40;
            if (m <= 45000000) return b + 7394600 + (m - 30000000) * 0.40;
            if (m <= 87000000) return b + 13394600 + (m - 45000000) * 0.42;
            return b + 31034600 + (m - 87000000) * 0.45;
        }
        const pts = TAX.map(r => [mid(r[0]), r[c]]).concat([[10000000, TAX_10M[c - 1]]]);
        if (m <= pts[0][0]) return 0;
        for (let i = 1; i < pts.length; i++) {
            if (m <= pts[i][0]) {
                const a = pts[i - 1], b = pts[i];
                return a[1] + (b[1] - a[1]) * (m - a[0]) / (b[0] - a[0]);
            }
        }
        return TAX_10M[c - 1];
    }
    function childOff(k) { return k <= 0 ? 0 : k === 1 ? CHILD[1] : k === 2 ? CHILD[2] : CHILD[2] + (k - 2) * CHILD_MORE; }

    /* 한 달 계산 (밖에서 시험할 수 있게 window.__salary 로도) */
    function monthly(o) {
        const gross = o.annual / (o.sevIncl ? 13 : 12);
        const taxable = Math.max(0, gross - Math.min(o.nontax, gross));
        const pBase = Math.min(Math.max(Math.floor(taxable / 1000) * 1000, PENSION_MIN), PENSION_MAX);
        const pension = taxable > 0 ? floor10(pBase * RATE.pension) : 0;
        const health = floor10(taxable * RATE.health);
        const care = floor10(health * RATE.care);
        const job = floor10(taxable * RATE.job);
        let tax = Math.max(0, tableTax(taxable, o.fam) - childOff(Math.min(o.kids, Math.max(o.fam - 1, 0))));
        tax = floor10(floor10(tax) * (o.ratio || 100) / 100);
        const local = floor10(tax * 0.1);
        const ins = pension + health + care + job;
        const take = gross - ins - tax - local;
        return { gross, taxable, pension, health, care, job, tax, local, ins, ded: ins + tax + local, take };
    }
    window.__salary = monthly;

    function won(x) { return Math.round(x).toLocaleString(EN ? "en-US" : "ko-KR") + (EN ? " KRW" : "원"); }
    function man(x) {   /* 한국어: 3,456만 원 / 영어: 34.6M KRW */
        if (EN) return (x / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M KRW";
        const m = Math.round(x / 10000);
        return m >= 10000 ? (Math.floor(m / 10000) + "억 " + (m % 10000 ? (m % 10000).toLocaleString("ko-KR") + "만" : "") + " 원").replace("  ", " ") : m.toLocaleString("ko-KR") + "만 원";
    }
    function money(el) { const v = String(el.value || "").replace(/[^\d]/g, ""); return v ? Number(v) : 0; }
    function bindMoney(el, max) {
        el.addEventListener("input", function () {
            const raw = el.value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "").slice(0, max || 11);
            const pos = el.selectionStart, before = el.value.length;
            el.value = raw ? Number(raw).toLocaleString("en-US") : "";
            try { const p = Math.max(0, pos + el.value.length - before); el.setSelectionRange(p, p); } catch (e) {}
        });
    }

    const F = { pay: $("sl-pay"), unit: $("sl-unit"), sev: $("sl-sev"), nontax: $("sl-nontax"), fam: $("sl-fam"), kids: $("sl-kids"), ratio: $("sl-ratio") };
    const out = $("sl-out");
    bindMoney(F.pay, 11); bindMoney(F.nontax, 8);

    /* 가족 수·자녀 수 고르기 */
    /* 12-12 22:5x: 고르는 칸도 모두 "선택"으로 시작 (값을 미리 넣어 두지 않음). 2026-12-30: "선택"은 안내 글이라 다시 고를 수 없게 (disabled hidden) */
    const CHOOSE = `<option value="" disabled hidden>${T("선택", "Choose")}</option>`;
    [F.unit, F.sev, F.ratio].forEach(s => { s.insertAdjacentHTML("afterbegin", CHOOSE); });
    F.fam.innerHTML = CHOOSE + Array.from({ length: 11 }, (_, i) => `<option value="${i + 1}">${EN ? (i === 0 ? "1 (just me)" : (i + 1) + " people") : (i === 0 ? "1명 (본인만)" : (i + 1) + "명")}</option>`).join("");
    F.kids.innerHTML = CHOOSE + Array.from({ length: 7 }, (_, i) => `<option value="${i}">${EN ? (i === 0 ? "None" : i + (i === 1 ? " child" : " children")) : (i === 0 ? "없음" : i + "명")}</option>`).join("");

    /* 빠른 버튼 */
    const pre = $("sl-presets");
    [30, 40, 50, 60, 80, 100].forEach(v => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = EN ? v + "M" : (v === 100 ? "1억" : (v * 100).toLocaleString("ko-KR") + "만");
        b.addEventListener("click", function () { F.unit.value = "year"; prevUnit = "year"; F.pay.value = (v * 1000000).toLocaleString("en-US"); calc(); });
        pre.appendChild(b);
    });

    /* 2026-12-12 22:5x: 열 때마다 빈칸으로 시작 (지난번 값·예시 값을 채우지 않음). 예전에 기억해 둔 값도 지움 */
    const DEF = { pay: "", unit: "", sev: "", nontax: "", fam: "", kids: "", ratio: "" };
    try { localStorage.removeItem(KEY); } catch (e) {}
    Object.keys(DEF).forEach(k => { F[k].value = DEF[k]; });
    function save() {}

    function syncUnit() {
        const y = F.unit.value === "year", mo = F.unit.value === "month";
        $("sl-pay-label").textContent = y ? T("연봉 (세전, 원)", "Annual salary (before tax, KRW)") : mo ? T("월급 (세전, 원)", "Monthly salary (before tax, KRW)") : T("연봉 또는 월급 (세전, 원)", "Salary (before tax, KRW)");
        F.pay.placeholder = mo ? T("예: 3,000,000", "e.g. 3,000,000") : T("예: 40,000,000", "e.g. 40,000,000");
        $("sl-sev-wrap").hidden = mo;
    }

    function calc() {
        save(); syncUnit();
        const pay = money(F.pay), fam = Number(F.fam.value) || 1;
        let kids = Number(F.kids.value) || 0;
        if (!pay) { out.innerHTML = `<p class="tp-empty">${T("연봉이나 월급을 넣어 주세요.", "Enter your annual or monthly salary.")}</p>`; return; }
        const need = [];
        if (!F.unit.value) need.push(T("연봉/월급", "annual/monthly"));
        if (F.unit.value !== "month" && !F.sev.value) need.push(T("퇴직금", "severance"));
        if (!F.fam.value) need.push(T("부양가족 수", "family members"));
        if (!F.kids.value) need.push(T("자녀 수", "children"));
        if (!F.ratio.value) need.push(T("원천징수 비율", "withholding rate"));
        if (need.length) { out.innerHTML = `<p class="tp-empty">${T("아직 고르지 않은 칸이 있어요: ", "Please choose: ")}<b>${need.join(", ")}</b></p>`; return; }
        const isYear = F.unit.value === "year";
        const annual = isYear ? pay : pay * 12;
        const sevIncl = isYear && F.sev.value === "incl";
        if (pay < (isYear ? 1000000 : 100000)) { out.innerHTML = `<p class="tp-empty">${T("금액이 너무 작아요. 연봉인지 월급인지 확인해 주세요.", "That amount looks too small. Check whether it is annual or monthly.")}</p>`; return; }
        const kidNote = kids > fam - 1;
        if (kidNote) kids = Math.max(fam - 1, 0);
        const r = monthly({ annual, sevIncl, nontax: money(F.nontax), fam, kids, ratio: Number(F.ratio.value) || 100 });

        const yearTake = r.take * 12;
        const pct = x => r.gross > 0 ? (x / r.gross * 100) : 0;
        const head = `<div class="sv-big sl-big"><small>${T("한 달 실수령액 (예상)", "Monthly take-home (estimate)")}</small><b>${won(r.take)}</b>` +
            `<span class="ln-arrow">${T("1년이면 약", "About")} ${man(yearTake)}${EN ? " a year" : ""} · ${T("세전 월급의", "")} ${pct(r.take).toFixed(1)}%${EN ? " of gross" : ""}</span></div>`;

        /* 어디로 가는지 막대 */
        const segs = [
            ["take", T("실수령", "Take-home"), r.take],
            ["pen", T("국민연금", "Pension"), r.pension],
            ["hea", T("건강·요양", "Health + care"), r.health + r.care],
            ["job", T("고용보험", "Employment"), r.job],
            ["tax", T("세금", "Taxes"), r.tax + r.local]
        ];
        const bar = `<div class="sl-bar" role="img" aria-label="${T("월급이 나뉘는 비율", "How the monthly pay is split")}">` +
            segs.map(s => `<span class="sl-seg sl-${s[0]}" style="width:${Math.max(pct(s[2]), 0).toFixed(2)}%"></span>`).join("") + `</div>` +
            `<ul class="sl-legend">${segs.map(s => `<li><i class="sl-${s[0]}"></i>${s[1]} <b>${pct(s[2]).toFixed(1)}%</b></li>`).join("")}</ul>`;

        let notes = "";
        if (sevIncl) notes += `<p class="sv-why">${T("퇴직금 포함 연봉이라 <b>13으로 나눠</b> 월급을 계산했어요. 나머지 1/13은 퇴직할 때 퇴직금으로 받아요.", "Because severance is included, the salary is <b>divided by 13</b>. The remaining 1/13 is paid as severance when you leave.")}</p>`;
        if (kidNote) notes += `<p class="sv-why">${T("자녀 수는 부양가족 수(본인 빼고)보다 많을 수 없어서 줄여서 계산했어요.", "The number of children can't exceed your dependants (excluding you), so it was reduced.")}</p>`;
        if (r.taxable > 10000000) notes += `<p class="sv-why">${T("월급이 1,000만 원을 넘어서 간이세액표 아래 산식으로 소득세를 계산했어요. 건강보험료 상한은 넣지 않았어요.", "Monthly pay is over 10 million KRW, so income tax uses the formula under the tax table. The health insurance ceiling is not applied.")}</p>`;

        const rows = [
            [T("세전 월급", "Gross monthly"), `${won(r.gross)}<small>${isYear ? `${T("연봉", "Annual")} ${man(annual)} ÷ ${sevIncl ? 13 : 12}` : T("넣은 월급", "as entered")}${r.gross !== r.taxable ? ` · ${T("세금 붙는 돈", "taxable")} ${won(r.taxable)}` : ""}</small>`],
            [T("국민연금", "National pension"), `− ${won(r.pension)}<small>${PC.pension}${r.taxable > PENSION_MAX ? T(` (월 ${PENSION_MAX.toLocaleString("ko-KR")}원까지만)`, ` (capped at ${PENSION_MAX.toLocaleString("en-US")} KRW)`) : ""}</small>`],
            [T("건강보험", "Health insurance"), `− ${won(r.health)}<small>${PC.health}</small>`],
            [T("장기요양보험", "Long-term care"), `− ${won(r.care)}<small>${T(`건강보험료의 ${PC.care}`, `${PC.care} of health insurance`)}</small>`],
            [T("고용보험", "Employment insurance"), `− ${won(r.job)}<small>${PC.job}</small>`],
            [T("소득세", "Income tax"), `− ${won(r.tax)}<small>${T("간이세액표", "withholding table")} · ${T("가족", "family")} ${fam}${T("명", "")}${kids ? ` · ${T("자녀", "children")} ${kids}${T("명", "")}` : ""}${F.ratio.value !== "100" ? ` · ${F.ratio.value}%` : ""}</small>`],
            [T("지방소득세", "Local income tax"), `− ${won(r.local)}<small>${T("소득세의 10%", "10% of income tax")}</small>`],
            [T("공제 합계", "Total deductions"), `− ${won(r.ded)}<small>${T("4대 보험", "Social insurance")} ${won(r.ins)} + ${T("세금", "taxes")} ${won(r.tax + r.local)}</small>`]
        ];

        out.innerHTML = head + bar + notes +
            `<dl class="sv-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join("")}</dl>` +
            `<p class="tp-small">${T(`${YEAR}년 요율과 근로소득 간이세액표로 계산한 예상 금액이에요. 회사마다 보험료 계산 기준월, 수당, 연말정산 결과에 따라 실제 급여명세서와 조금 다를 수 있어요.`, `An estimate using ${YEAR} rates and the Korean income tax withholding table. Your actual payslip can differ slightly depending on your company's insurance base, allowances and year-end tax settlement.`)}</p>`;
    }

    Object.keys(F).forEach(k => F[k].addEventListener(F[k].tagName === "SELECT" ? "change" : "input", calc));
    let prevUnit = "", conv = null;   // conv = 바꾸기 전 금액 (2026-12-30: 연봉→월급→연봉으로 되돌리면 40,000,000이 39,999,996이 되던 것)
    F.unit.addEventListener("change", function () {
        /* 연봉 ↔ 월급 바꾸면 금액도 바꿔 줌 (처음 고를 때는 그대로) */
        const was = prevUnit; prevUnit = F.unit.value;
        if (!was || !F.unit.value) return;
        const v = money(F.pay); if (!v) return;
        const back = conv && conv.unit === F.unit.value && conv.shown === v;
        const next = back ? conv.val : Math.round(F.unit.value === "year" ? v * 12 : v / 12);
        conv = back ? null : { unit: was, val: v, shown: next };
        F.pay.value = next.toLocaleString("en-US"); calc();
    });
    $("sl-reset").addEventListener("click", function () {
        Object.keys(DEF).forEach(k => { F[k].value = DEF[k]; });
        prevUnit = "";
        calc();
    });
    calc();

    /* 2026-12-30: 아래 설명 글·표와 제목의 연도·요율도 지금 해에 맞춤 (html에는 2026년 것이 적혀 있음) */
    (function () {
        document.querySelectorAll("[data-sl]").forEach(el => { const k = el.dataset.sl; if (k === "year") el.textContent = YEAR; else if (PC[k]) el.textContent = PC[k]; });
        document.querySelectorAll("[data-sl-salary]").forEach(tr => {   // 연봉별 표: 1명, 자녀 없음, 식대 20만, 100%
            const r = monthly({ annual: +tr.dataset.slSalary, sevIncl: false, nontax: 200000, fam: 1, kids: 0, ratio: 100 });
            const c = tr.querySelectorAll("td.num"), f = x => Math.round(x).toLocaleString("en-US");
            c[0].textContent = f(r.gross); c[1].textContent = f(r.ded); c[2].innerHTML = "<b>" + f(r.take) + "</b>";
        });
        if (YEAR === 2026) return;
        const NOTE = {
            pension: T("2026년 9.5%→2027년 10%로 올라 반씩 부담. 월 41만~659만 원 사이에서만 계산 (2026년 7월~2027년 6월)", "Rose from 9.5% to 10% in 2027, split with the employer. Counted only between 410,000 and 6,590,000 KRW a month (Jul 2026 – Jun 2027)"),
            health: T("2027년 7.19%의 절반 (2026년과 같아요)", "Half of the 7.19% rate for 2027 (same as 2026)"),
            care: T("건강보험료에 붙어서 나가요 (2026년 13.14%에서 올랐어요)", "Charged together with health insurance (up from 13.14% in 2026)"),
            job: T("2026년 0.9%에서 올랐어요", "Up from 0.9% in 2026")
        };
        document.querySelectorAll("[data-sl-note]").forEach(el => { el.textContent = NOTE[el.dataset.slNote]; });
        document.title = document.title.replace("2026", YEAR);
        document.querySelectorAll('meta[name="description"], meta[property="og:title"], meta[property="og:description"]').forEach(m => { m.content = m.content.replace("2026", YEAR); });
    })();
})();
