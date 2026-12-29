window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* =====================================================================
   dday-alarm.js — D-day 캘린더 알림 (2026-12-12)
   D-day 칸(②)에 날짜를 넣으면 "캘린더에 알림 넣기" 상자가 나와요.
   - 언제 알림 받을지(당일·1일 전·3일 전·7일 전·30일 전) + 몇 시에 받을지 고르면
   - [📅 폰·PC 캘린더에 넣기] → .ics 파일 (아이폰·삼성 캘린더·아웃룩·맥 캘린더가 알림까지 같이 저장)
   - [구글 캘린더에 넣기] → 구글 캘린더 일정 만들기 화면 (알림은 구글 캘린더 기본 알림 설정을 따름)
   서버 없이 동작. 홈피를 안 열어도 폰·PC 캘린더가 알림을 울려요.
   처음엔 아무것도 골라져 있지 않음 (사용자 규칙: 미리 값 넣지 않기)
   age.html·age-en.html에서 age.js 다음에 <script src="dday-alarm.js"></script>. 되돌리려면 그 줄만 빼기
   ===================================================================== */
(function () {
    "use strict";
    var $ = function (id) { return document.getElementById(id); };
    var dateEl = $("dd-date"), nameEl = $("dd-name"), out = $("dd-out");
    if (!dateEl || !out) return;
    var EN = !!window.SITE_EN;

    /* 언제: 며칠 전 */
    var WHEN = [
        [0, T("당일", "On the day")],
        [1, T("1일 전", "1 day before")],
        [3, T("3일 전", "3 days before")],
        [7, T("7일 전", "1 week before")],
        [30, T("30일 전", "30 days before")]
    ];
    var HOURS = [7, 8, 9, 10, 12, 15, 18, 20, 21];
    function hourText(h) {
        if (EN) return (h % 12 || 12) + (h < 12 ? " AM" : " PM");
        return (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + "시";
    }

    var st = document.createElement("style");
    st.textContent =
        ".dda{margin:14px 0 0;padding:14px 14px 12px;border-radius:12px;background:#fff8ec;border:1px solid #f0d9b0;color:#3a2a12}" +
        ".dda[hidden]{display:none}" +
        ".dda h3{margin:0 0 4px;font-size:0.98rem;font-weight:800;color:#8a4b0c;display:flex;align-items:center;gap:6px}" +
        ".dda p.dda-sub{margin:0 0 10px;font-size:0.8rem;color:#7a6a52;line-height:1.5}" +
        ".dda-lb{display:block;margin:8px 0 6px;font-size:0.8rem;font-weight:700;color:#6b4a1c}" +
        ".dda-when{display:flex;flex-wrap:wrap;gap:6px}" +
        ".dda-when label{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border:1px solid #e6cfa5;border-radius:999px;background:#fff;font-size:0.84rem;cursor:pointer;user-select:none}" +
        ".dda-when label.on{background:#f5891f;border-color:#f5891f;color:#fff;font-weight:700}" +
        ".dda-when label.off{opacity:.45;cursor:not-allowed}" +
        ".dda-when input{width:15px;height:15px;margin:0;accent-color:#c2560c}" +
        ".dda select{width:100%;max-width:260px;height:40px;padding:0 10px;border:1px solid #e6cfa5;border-radius:10px;background:#fff;color:#3a2a12;font-size:0.92rem}" +
        ".dda-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}" +
        ".dda-btns button{flex:1 1 180px;min-height:44px;border-radius:10px;font-size:0.9rem;font-weight:800;cursor:pointer;border:1px solid #d97706}" +
        ".dda-ics{background:linear-gradient(110deg,#c2560c,#f5891f 60%,#ffb347);color:#fff;border-color:#c2560c}" +
        ".dda-g{background:#fff;color:#8a4b0c}" +
        ".dda-btns button:disabled{opacity:.45;cursor:not-allowed}" +
        ".dda-msg{margin:10px 0 0;font-size:0.8rem;line-height:1.55;color:#7a6a52}" +
        ".dda-msg.warn{color:#b4400c;font-weight:700}" +
        ".dda-msg.ok{color:#1b6b3a;font-weight:700}" +
        ".dda details{margin-top:8px;font-size:0.78rem;color:#7a6a52}" +
        ".dda summary{cursor:pointer;font-weight:700;color:#8a4b0c}" +
        ".dda details ul{margin:6px 0 0;padding-left:18px;line-height:1.6}";
    document.head.appendChild(st);

    var box = document.createElement("div");
    box.className = "dda";
    box.hidden = true;
    box.innerHTML =
        '<h3>🔔 ' + T("캘린더에 알림 넣기", "Get a reminder in your calendar") + '</h3>' +
        '<p class="dda-sub">' + T("폰이나 PC 캘린더에 이 D-day를 넣어 두면, 홈피를 열지 않아도 고른 날에 알림이 와요.",
                                  "Add this D-day to your phone or computer calendar and it will remind you, even without opening this page.") + '</p>' +
        '<span class="dda-lb">' + T("① 언제 알림 받을까요? (여러 개 고를 수 있어요)", "① When? (pick one or more)") + '</span>' +
        '<div class="dda-when">' + WHEN.map(function (w) {
            return '<label data-k="' + w[0] + '"><input type="checkbox" value="' + w[0] + '"> <span>' + w[1] + '</span></label>';
        }).join("") + '</div>' +
        '<span class="dda-lb">' + T("② 몇 시에 받을까요?", "② What time?") + '</span>' +
        '<select class="dda-hour" aria-label="' + T("알림 시각", "Reminder time") + '"><option value="" disabled hidden selected>' + T("선택", "Choose") + '</option>' +
        HOURS.map(function (h) { return '<option value="' + h + '">' + hourText(h) + '</option>'; }).join("") + '</select>' +
        '<div class="dda-btns">' +
        '<button type="button" class="dda-ics">📅 ' + T("폰·PC 캘린더에 넣기", "Add to phone / PC calendar") + '</button>' +
        '<button type="button" class="dda-g">' + T("구글 캘린더에 넣기", "Add to Google Calendar") + '</button>' +
        '</div>' +
        '<p class="dda-msg" aria-live="polite"></p>' +
        '<details><summary>' + T("어떻게 넣어지나요?", "How does it work?") + '</summary><ul>' +
        T('<li><b>아이폰</b>: "폰·PC 캘린더에 넣기" → "모두 추가"를 누르면 알림까지 저장돼요.</li>' +
          '<li><b>갤럭시</b>: 받은 파일을 열고 "캘린더"(삼성 캘린더)를 고르면 저장돼요.</li>' +
          '<li><b>PC</b>: 받은 .ics 파일을 열면 아웃룩·윈도우 일정·맥 캘린더에 들어가요.</li>' +
          '<li><b>구글 캘린더</b>: "구글 캘린더에 넣기"로 일정을 저장하면, 구글 캘린더에 정해 둔 기본 알림 시간에 울려요. (구글은 여기서 고른 알림 시간을 그대로 받지 않아요)</li>',
          '<li><b>iPhone</b>: tap "Add to phone / PC calendar", then "Add All". The reminders are saved too.</li>' +
          '<li><b>Android (Samsung)</b>: open the downloaded file and choose Calendar.</li>' +
          '<li><b>Computer</b>: open the .ics file in Outlook, Windows Calendar or Apple Calendar.</li>' +
          '<li><b>Google Calendar</b>: the event is saved and uses your Google Calendar default reminder (Google does not take the times picked here).</li>') +
        '</ul></details>';
    var anchor = $("dd-save") ? $("dd-save").closest(".tp-fields") : null;
    out.parentNode.insertBefore(box, anchor || out.nextSibling);

    var whenBox = box.querySelector(".dda-when"), hourSel = box.querySelector(".dda-hour"), msg = box.querySelector(".dda-msg");
    var btnIcs = box.querySelector(".dda-ics"), btnG = box.querySelector(".dda-g");

    function parse(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
        if (!m) return null;
        var d = new Date(+m[1], +m[2] - 1, +m[3]);
        return d.getMonth() === +m[2] - 1 ? d : null;
    }
    function pad(x) { return String(x).padStart(2, "0"); }
    function ymd(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
    function addDays(d, k) { var x = new Date(d); x.setDate(x.getDate() + k); return x; }
    function title() {
        var nm = (nameEl && nameEl.value.trim()) || "";
        return nm ? nm + " D-Day" : "D-Day";
    }
    function fmt(d) { return EN ? d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " + d.getDate() + "일"; }
    function setMsg(t, cls) { msg.textContent = t; msg.className = "dda-msg" + (cls ? " " + cls : ""); }

    /* 지금 날짜·시각으로 이미 지난 알림은 고를 수 없게 */
    function refresh() {
        var d = parse(dateEl.value);
        var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (!d || d < today) { box.hidden = true; return; }
        box.hidden = false;
        var h = hourSel.value === "" ? null : +hourSel.value;
        whenBox.querySelectorAll("label").forEach(function (lb) {
            var k = +lb.dataset.k, inp = lb.querySelector("input");
            var day = addDays(d, -k);
            var at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h == null ? 23 : h, h == null ? 59 : 0);
            var past = at <= now;
            inp.disabled = past;
            if (past) inp.checked = false;
            lb.classList.toggle("off", past);
            lb.classList.toggle("on", inp.checked);
            lb.title = past ? T("이미 지난 시간이에요", "Already passed") : "";
        });
        var picked = chosen();
        btnIcs.disabled = btnG.disabled = false;
        if (!picked.length && hourSel.value === "") setMsg(T("알림 받을 때와 시각을 골라 주세요.", "Choose when and what time."));
        else if (!picked.length) setMsg(T("① 언제 알림 받을지 하나 이상 골라 주세요.", "① Pick at least one reminder."));
        else if (hourSel.value === "") setMsg(T("② 몇 시에 받을지 골라 주세요.", "② Choose a time."));
        else setMsg(T("준비됐어요. 위 단추로 캘린더에 넣어 주세요.", "Ready. Use a button above to add it."));
    }
    function chosen() {
        return Array.prototype.filter.call(whenBox.querySelectorAll("input"), function (i) { return i.checked && !i.disabled; })
            .map(function (i) { return +i.value; });
    }
    function ready() {
        var d = parse(dateEl.value), ks = chosen();
        if (!d) { setMsg(T("먼저 날짜를 넣어 주세요.", "Enter a date first."), "warn"); return null; }
        if (!ks.length) { setMsg(T("① 언제 알림 받을지 하나 이상 골라 주세요.", "① Pick at least one reminder."), "warn"); return null; }
        if (hourSel.value === "") { setMsg(T("② 몇 시에 받을지 골라 주세요.", "② Choose a time."), "warn"); hourSel.focus(); return null; }
        return { d: d, ks: ks, h: +hourSel.value };
    }

    /* ---------- .ics 만들기 (하루 종일 일정 + 알림 여러 개) ---------- */
    function icsText(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
    function fold(line) {                     // 한 줄 75바이트 넘으면 접기 (한글은 3바이트)
        var outp = [], cur = "", bytes = 0;
        for (var i = 0; i < line.length; i++) {
            var ch = line[i], b = new TextEncoder().encode(ch).length;
            if (bytes + b > (outp.length ? 74 : 75)) { outp.push(cur); cur = ""; bytes = 0; }
            cur += ch; bytes += b;
        }
        outp.push(cur);
        return outp.join("\r\n ");
    }
    function trigger(k, h) {                  // 하루 종일 일정 시작(그날 0시) 기준
        var min = h * 60 - k * 24 * 60;
        var neg = min < 0; min = Math.abs(min);
        var dd = Math.floor(min / 1440), hh = Math.floor((min % 1440) / 60), mm = min % 60;
        var t = (hh || (!dd && !mm) ? hh + "H" : "") + (mm ? mm + "M" : "");
        return (neg ? "-" : "") + "P" + (dd ? dd + "D" : "") + (t ? "T" + t : "");
    }
    function buildIcs(o) {
        var now = new Date();
        var stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + "T" + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + "Z";
        var nm = title(), raw = (nameEl && nameEl.value.trim()) || "";
        var lines = [
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//wowezbox.com//D-day//" + (EN ? "EN" : "KO"),
            "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            "UID:dday-" + ymd(o.d) + "-" + now.getTime() + "@wowezbox.com",
            "DTSTAMP:" + stamp,
            "DTSTART;VALUE=DATE:" + ymd(o.d),
            "DTEND;VALUE=DATE:" + ymd(addDays(o.d, 1)),
            "SUMMARY:" + icsText("🎯 " + nm),
            "DESCRIPTION:" + icsText(T("wowezbox.com D-day 계산기에서 만든 일정이에요.\nhttps://wowezbox.com/age.html",
                                       "Made with the wowezbox.com D-day calculator.\nhttps://wowezbox.com/age-en.html")),
            "TRANSP:TRANSPARENT"
        ];
        o.ks.slice().sort(function (a, b) { return b - a; }).forEach(function (k) {
            var desc = k === 0 ? (raw ? T("오늘이 바로 " + raw + " 날이에요! (D-Day)", "Today is the day: " + raw + "! (D-Day)") : T("오늘이 D-Day예요!", "Today is your D-Day!"))
                               : T((raw || "D-Day") + "까지 " + k + "일 남았어요 (D-" + k + ")", k + (k === 1 ? " day" : " days") + " until " + (raw || "your D-Day") + " (D-" + k + ")");
            lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(desc), "TRIGGER:" + trigger(k, o.h), "END:VALARM");
        });
        lines.push("END:VEVENT", "END:VCALENDAR");
        return lines.map(fold).join("\r\n") + "\r\n";
    }
    function fileName(o) {
        var nm = ((nameEl && nameEl.value.trim()) || "D-day").replace(/[^\w가-힣ㄱ-ㅎㅏ-ㅣ .-]/g, "").trim() || "D-day";
        return nm + " " + ymd(o.d) + ".ics";
    }

    btnIcs.addEventListener("click", function () {
        var o = ready(); if (!o) return;
        var txt = buildIcs(o);
        var ua = navigator.userAgent || "";
        var iOS = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
        if (iOS) {
            /* 아이폰: 파일을 바로 열면 "캘린더에 추가" 화면이 나와요 */
            location.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(txt);
        } else {
            var blob = new Blob([txt], { type: "text/calendar;charset=utf-8" });
            var url = URL.createObjectURL(blob), a = document.createElement("a");
            a.href = url; a.download = fileName(o);
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        }
        setMsg(iOS ? T('"모두 추가"를 누르면 캘린더에 알림까지 저장돼요.', 'Tap "Add All" to save it with the reminders.')
                   : T("파일을 받았어요. 받은 파일을 열면 캘린더에 들어가요 (갤럭시는 \"캘린더\" 선택).", "Downloaded. Open the file to add it to your calendar."), "ok");
    });

    btnG.addEventListener("click", function () {
        var o = ready(); if (!o) return;
        var det = T("wowezbox.com D-day 계산기에서 만든 일정이에요.\nhttps://wowezbox.com/age.html", "Made with the wowezbox.com D-day calculator.\nhttps://wowezbox.com/age-en.html");
        var url = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
            "&text=" + encodeURIComponent("🎯 " + title()) +
            "&dates=" + ymd(o.d) + "/" + ymd(addDays(o.d, 1)) +
            "&details=" + encodeURIComponent(det);
        window.open(url, "_blank", "noopener");
        setMsg(T("구글 캘린더에서 \"저장\"을 누르면 돼요. 알림은 구글 캘린더 기본 알림 시간에 울려요.", 'Press "Save" in Google Calendar. It uses your default Google reminder.'), "ok");
    });

    whenBox.addEventListener("change", refresh);
    hourSel.addEventListener("change", refresh);
    dateEl.addEventListener("input", refresh);
    dateEl.addEventListener("change", refresh);
    if (nameEl) nameEl.addEventListener("input", refresh);
    /* 빠른 선택·저장 목록·처음부터 다시 계산은 결과 칸을 다시 그리니 그때마다 다시 확인 */
    new MutationObserver(refresh).observe(out, { childList: true, subtree: true, characterData: true });
    setInterval(function () { if (!box.hidden) refresh(); }, 60000);   // 열어 둔 채 시간이 지나면
    refresh();
})();
