window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* 시급·주휴수당 계산기 (wage.html / wage-en.html, 2026-11-25)
   - 주휴수당: 1주 소정근로시간 15시간 이상 + 그 주 정해진 날 개근 → 1일분 임금
     주휴시간 = (1주 소정근로시간 ÷ 40) × 8시간, 40시간 넘으면 8시간
   - 주급 = 시급 × 1주 근로시간 + 주휴수당
   - 월 예상 = 주급 × (365 ÷ 7 ÷ 12 ≈ 4.345주)
   - 연장근로(주 40시간 넘는 부분) 가산수당은 계산에 넣지 않고 안내만
   ★ 매년 고칠 곳: 아래 MIN_WAGE (최저시급) — 새해 최저임금이 정해지면 한 줄 추가
   계산은 모두 브라우저 안에서만 해요. 입력값은 이 기기에 기억("wageForm.v1"). */
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    if (!$("wg-wage")) return;

    /* 최저시급 (원). 2026년 10,320원, 2027년 10,700원(2026-08-05 고시) */
    const MIN_WAGE = { 2026: 10320, 2027: 10700 };
    const EN = !!window.SITE_EN;
    const KEY = "wageForm.v1";
    const WEEKS_PER_MONTH = 365 / 7 / 12;               // 약 4.345주

    const nowYear = new Date().getFullYear();
    const years = Object.keys(MIN_WAGE).map(Number).sort();
    const curYear = MIN_WAGE[nowYear] ? nowYear : (nowYear > years[years.length - 1] ? years[years.length - 1] : years[0]);

    function won(x) { return Math.round(x).toLocaleString(EN ? "en-US" : "ko-KR") + (EN ? " KRW" : "원"); }
    function n(x, d) { return Number(x).toLocaleString(EN ? "en-US" : "ko-KR", { maximumFractionDigits: d == null ? 2 : d }); }
    function money(el) { const v = String(el.value || "").replace(/[^\d]/g, ""); return v ? Number(v) : 0; }
    function dec(el) { const v = parseFloat(String(el.value || "").replace(/[^\d.]/g, "")); return isFinite(v) ? v : 0; }
    function bindMoney(el) {
        el.addEventListener("input", function () {
            const raw = el.value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);
            const pos = el.selectionStart, before = el.value.length;
            el.value = raw ? Number(raw).toLocaleString("en-US") : "";
            try { const p = Math.max(0, pos + el.value.length - before); el.setSelectionRange(p, p); } catch (e) {}
        });
    }

    const F = { wage: $("wg-wage"), hours: $("wg-hours"), days: $("wg-days"), full: $("wg-full"), year: $("wg-year") };
    const out = $("wg-out");
    bindMoney(F.wage);
    /* 2026-12-30: 하루 근무시간은 숫자와 점 하나만 (글자가 그대로 남던 것) */
    F.hours.addEventListener("input", function () {
        let c = F.hours.value.replace(/[^\d.]/g, ""); const i = c.indexOf(".");
        if (i >= 0) c = c.slice(0, i + 1) + c.slice(i + 1).replace(/\./g, "");
        if (c !== F.hours.value) F.hours.value = c;
    });

    /* 연도 고르기 (최저시급 비교용) */
    F.year.innerHTML = `<option value="" disabled hidden>${T("선택", "Choose")}</option><option value="none">${T("비교 안 함", "Don't compare")}</option>` +   /* 2026-12-30: "선택"은 안내 글이라 다시 고를 수 없게 (disabled hidden), 비교를 끄는 항목은 따로 */
         years.map(y => `<option value="${y}">${EN ? y + " minimum" : y + "년 최저시급"} · ${won(MIN_WAGE[y])}</option>`).join("");
    F.year.value = "";   // 12-12 22:5x: 처음엔 선택
    /* 빠른 버튼: 최저시급 넣기 */
    const pre = $("wg-presets");
    years.forEach(y => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = (EN ? y + " minimum " : y + " 최저 ") + Number(MIN_WAGE[y]).toLocaleString("en-US");
        b.addEventListener("click", function () { F.wage.value = MIN_WAGE[y].toLocaleString("en-US"); F.year.value = String(y); calc(); });
        pre.appendChild(b);
    });

    /* 2026-12-12 22:5x: 열 때마다 빈칸으로 시작 (지난번 값·예시 값을 채우지 않음). 예전에 기억해 둔 값도 지움 */
    try { localStorage.removeItem(KEY); } catch (e) {}
    F.wage.value = ""; F.hours.value = ""; F.days.value = ""; F.full.checked = false;
    function save() {}

    /* 12-12 24:0x: 최저시급 비교 상자 (시안 A) */
    (function () {
        const st = document.createElement("style");
        st.textContent =
            ".wgc{margin:14px 0;padding:14px 16px;border:1.5px solid #ef9f27;border-radius:12px;background:#fffaf0;color:#3a2a12}" +
            ".wgc.wgc-off{border-style:dashed;background:#fffdf7}" +
            ".wgc-h{margin:0 0 3px;font-size:1rem;font-weight:800;color:#8a4b0c}" +
            ".wgc-s{margin:0 0 10px;font-size:0.78rem;color:#7a6a52;line-height:1.5}" +
            ".wgc-t{width:100%;border-collapse:collapse;font-size:0.86rem;font-variant-numeric:tabular-nums}" +
            ".wgc-t th{font-weight:600;font-size:0.74rem;color:#7a6a52;text-align:right;padding:0 0 5px;white-space:nowrap}" +
            ".wgc-t td{padding:7px 0;border-top:1px solid #f0e0c4;text-align:right;white-space:nowrap}" +
            ".wgc-t th:first-child,.wgc-t td:first-child{text-align:left;font-weight:700;color:#6b4a1c;padding-right:6px}" +
            ".wgc-t td+td,.wgc-t th+th{padding-left:8px}" +
            ".wgc-up{color:#1b7a3d;font-weight:800}.wgc-down{color:#c0352b;font-weight:800}" +
            ".wgc-v{margin:10px 0 0;font-size:0.86rem}" +
            "@media (max-width:420px){.wgc{padding:12px 10px}.wgc-t{font-size:0.78rem}.wgc-t td+td,.wgc-t th+th{padding-left:5px}}";
        document.head.appendChild(st);
    })();

    function calc() {
        save();
        const wage = money(F.wage), h = dec(F.hours), d = Math.round(dec(F.days));
        const minW = MIN_WAGE[F.year.value] || 0;   // 선택 안 했으면 비교 안 함
        if (!wage || !h || !d) { out.innerHTML = `<p class="tp-empty">${T("시급, 하루 근무시간, 일주일 근무일수를 넣어 주세요.", "Enter your hourly wage, hours per day and days per week.")}</p>`; return; }
        if (h > 24 || d > 7) { out.innerHTML = `<p class="tp-empty">${T("하루는 24시간, 일주일은 7일까지 넣을 수 있어요.", "Use up to 24 hours a day and 7 days a week.")}</p>`; return; }

        const weekH = h * d;
        const enough = weekH >= 15;
        const eligible = enough && F.full.checked;
        const holH = eligible ? Math.min(weekH, 40) / 40 * 8 : 0;      // 주휴시간
        const basePay = wage * weekH;
        const holPay = wage * holH;
        const week = basePay + holPay;
        const month = week * WEEKS_PER_MONTH;
        const perHour = week / weekH;                                   // 주휴 포함 실제 시급

        let head = `<div class="sv-big"><small>${T("이번 주 받을 돈 (세전)", "This week's pay (before tax)")}</small><b>${won(week)}</b>` +
            `<span class="ln-arrow">${T("한 달 예상", "Monthly estimate")} ${won(month)}</span></div>`;
        let notes = "";
        if (!enough) notes += `<p class="sv-why">${T(`일주일 근무시간이 <b>${n(weekH)}시간</b>이라 주휴수당이 없어요. 주 15시간 이상이어야 받을 수 있어요.`,
                                                    `You work <b>${n(weekH)} hours</b> a week, so there is no weekly holiday pay. You need at least 15 hours a week.`)}</p>`;
        else if (!F.full.checked) notes += `<p class="sv-why">${T("정해진 날 중 하루라도 빠지면 그 주의 주휴수당은 없어요. (지각·조퇴는 결근이 아니에요)",
                                                                   "If you miss a scheduled day, there is no holiday pay for that week. (Being late or leaving early is not an absence.)")}</p>`;
        if (wage < minW) notes += `<p class="sv-why">${T(`시급이 ${F.year.value}년 최저시급(<b>${won(minW)}</b>)보다 낮아요. 수습 3개월(1년 이상 계약, 단순 노무 제외) 같은 예외가 아니라면 최저시급 이상을 받아야 해요.`,
                                                         `This is below the ${F.year.value} minimum wage (<b>${won(minW)}</b>). Unless an exception applies (such as the first 3 months of probation on a 1-year+ contract, excluding simple labor), you must be paid at least the minimum.`)}</p>`;
        if (weekH > 40) notes += `<p class="sv-why">${T(`주 40시간을 넘는 <b>${n(weekH - 40)}시간</b>은 연장근로예요. 직원 5명 이상 사업장이면 그 시간은 시급의 1.5배를 받아요 (이 계산에는 넣지 않았어요).`,
                                                       `The <b>${n(weekH - 40)} hours</b> over 40 are overtime. At workplaces with 5 or more employees they are paid at 1.5× (not included here).`)}</p>`;

        const rows = [
            [T("일주일 근무", "Hours per week"), `${n(weekH)}${T("시간", " h")}<small>${n(h)}${T("시간", " h")} × ${d}${T("일", d === 1 ? " day" : " days")}</small>`],
            [T("일한 돈", "Pay for hours worked"), `${won(basePay)}<small>${won(wage)} × ${n(weekH)}${T("시간", " h")}</small>`],
            [T("주휴수당", "Weekly holiday pay"), eligible ? `${won(holPay)}<small>${won(wage)} × ${n(holH)}${T("시간", " h")} (${n(Math.min(weekH, 40))} ÷ 40 × 8)</small>` : `${won(0)}<small>${enough ? T("개근하지 않음", "not full attendance") : T("주 15시간 미만", "under 15 h/week")}</small>`],
            [T("주휴 포함 시급", "Hourly incl. holiday pay"), `${won(perHour)}`],
            [T("한 달 예상", "Monthly estimate"), `${won(month)}<small>${T("주급", "weekly pay")} × 4.345${T("주", " weeks")} (365 ÷ 7 ÷ 12)</small>`]
        ];
        /* 12-12 24:0x: 최저시급 비교 = 시안 A (따로 묶은 상자 + 표: 내 돈 / 최저시급이면 / 차이) */
        let cmpBox;
        if (minW) {
            const minWeek = minW * (weekH + holH), minMonth = minWeek * WEEKS_PER_MONTH;
            const tw = x => EN ? Math.round(x).toLocaleString("en-US") : won(x);   // 영문은 표가 좁아서 숫자만 (머리에 KRW)
            const diff = g => g > 0 ? `<td class="wgc-up">+${tw(g)}</td>` : g < 0 ? `<td class="wgc-down">−${tw(-g)}</td>` : `<td class="wgc-up">${T("같음", "Same")}</td>`;
            const line = (lb, mine, base) => `<tr><td>${lb}</td><td>${tw(mine)}</td><td>${tw(base)}</td>${diff(Math.round(mine) - Math.round(base))}</tr>`;
            const gap = wage - minW, pctGap = Math.abs(gap) / minW * 100;
            const cond = eligible ? T("같은 근무시간 · 주휴수당 포함으로 비교했어요", "Same hours · including weekly holiday pay")
                                  : T(`같은 근무시간 · 주휴수당 없이 비교했어요 (${enough ? "개근 체크 안 함" : "주 15시간 미만"})`, `Same hours · without holiday pay (${enough ? "full attendance not ticked" : "under 15 h/week"})`);
            const verdict = gap > 0 ? `<p class="wgc-v wgc-up">✅ ${T(`최저시급보다 ${n(pctGap, 1)}% 많이 받아요`, `${n(pctGap, 1)}% above the minimum wage`)}</p>`
                          : gap === 0 ? `<p class="wgc-v wgc-up">✅ ${T("최저시급과 같아요", "Exactly the minimum wage")}</p>`
                          : `<p class="wgc-v wgc-down">⚠️ ${T(`최저시급보다 ${n(pctGap, 1)}% 적게 받아요`, `${n(pctGap, 1)}% below the minimum wage`)}</p>`;
            cmpBox = `<div class="wgc"><p class="wgc-h">⚖️ ${T(`${F.year.value}년 최저시급(${won(minW)})과 비교`, `vs. the ${F.year.value} minimum wage (${won(minW)})`)}</p>` +
                `<p class="wgc-s">${cond}</p>` +
                `<table class="wgc-t"><thead><tr><th></th><th>${T("내 급여", "You (KRW)")}</th><th>${T("최저시급", "At minimum")}</th><th>${T("차이", "Diff.")}</th></tr></thead><tbody>` +
                line(T("시급", "Hourly"), wage, minW) + line(T("주급", "Weekly"), week, minWeek) + line(T("월급", "Monthly"), month, minMonth) +
                `</tbody></table>` + verdict +
                (Math.abs(weekH - 40) < 1e-9 && eligible ? `<p class="wgc-s" style="margin:6px 0 0">${T(`주 40시간이면 흔히 쓰는 월 209시간 기준 최저 월급은 ${won(minW * 209)}이에요.`, `On the usual 209-hour monthly basis, the minimum is ${won(minW * 209)}.`)}</p>` : "") +
                `</div>`;
        } else if (F.year.value === "none") {
            cmpBox = "";
        } else {
            cmpBox = `<div class="wgc wgc-off"><p class="wgc-h">⚖️ ${T("최저시급과 비교", "Compare with the minimum wage")}</p><p class="wgc-s" style="margin:0">${T("\"최저시급 비교 기준\"에서 연도를 고르면 시급·주급·월급을 최저시급과 비교해 줘요.", "Pick a year in \"Compare with\" to compare your hourly, weekly and monthly pay with the minimum wage.")}</p></div>`;
        }
        if (Math.abs(weekH - 40) < 1e-9 && eligible) rows.push([T("월급 기준", "Monthly (209 h)"), `${won(wage * 209)}<small>${T("주 40시간 월 209시간으로 계산하는 방식", "the usual 209-hour monthly basis for 40 h/week")}</small>`]);

        out.innerHTML = head + notes + cmpBox +
            `<dl class="sv-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join("")}</dl>` +
            `<p class="tp-small">${T("세금·4대 보험을 떼기 전 금액이에요. 야간(밤 10시~아침 6시)·휴일 가산수당은 넣지 않았어요.",
                                      "Before tax and social insurance. Night (10 pm–6 am) and holiday premiums are not included.")}</p>`;
    }

    Object.keys(F).forEach(k => F[k].addEventListener(F[k].type === "checkbox" || F[k].tagName === "SELECT" ? "change" : "input", calc));
    $("wg-reset").addEventListener("click", function () {
        F.wage.value = ""; F.hours.value = ""; F.days.value = ""; F.full.checked = false; F.year.value = "";   // 12-12 22:5x: 체크도 처음엔 해제
        calc();
    });
    calc();
})();
