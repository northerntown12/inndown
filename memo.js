window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* 2026-11-30: 할 일 고치기(✎ · 두 번 누르기), 맨 아래 안내 문구 크게 (모양은 맨 아래 addEditStyle) */

(function () {
    "use strict";

    var root = document.getElementById("memo-widget");
    if (!root) return;

    /* ---------- 설정 ---------- */
    var STORAGE_KEY = "homepageMemo.v1";
    var MAX_TODOS = 100;       // 할 일 최대 개수
    var MAX_TODO_LEN = 60;     // 할 일 한 줄 최대 글자 수
    var MAX_MEMO_LEN = 3000;   // 메모 최대 글자 수
    var MAX_IMPORT_BYTES = 1000000;
    /* 백업 알림 (2026-11-15): 내용이 바뀐 뒤 이 날짜 수만큼 내보내기(백업)를 안 했으면 내보내기 버튼에 빨간 점 */
    var BACKUP_KEY = "memoBackup.v1";
    var BACKUP_REMIND_DAYS = 30;
    /* 아이폰·아이패드(모든 브라우저)와 맥 사파리는 오래 안 들어오면 저장한 내용을 지울 수 있어서(사파리 "7일" 규칙) 3일로.
       홈 화면에 추가해서 연 경우는 그 규칙에서 빠지니까 30일 그대로 */
    var SAFARI_REMIND_DAYS = 3;
    var isAppleWebKit = (function () {
        try {
            var ua = navigator.userAgent || "";
            var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
            var macSafari = /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|OPR\/|Firefox/.test(ua);
            var homeScreen = navigator.standalone === true ||
                (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
            return (ios || macSafari) && !homeScreen;
        } catch (e) { return false; }
    })();
    var remindDays = isAppleWebKit ? SAFARI_REMIND_DAYS : BACKUP_REMIND_DAYS;

    /* ---------- 요소 ---------- */
    var pad = root.querySelector(".memo-pad");
    var tabTodo = document.getElementById("memo-tab-todo");
    var tabNote = document.getElementById("memo-tab-note");
    var panelTodo = document.getElementById("memo-panel-todo");
    var panelNote = document.getElementById("memo-panel-note");
    var listEl = document.getElementById("memo-list");
    var inputEl = document.getElementById("memo-input");
    var addBtn = document.getElementById("memo-add-btn");
    var textEl = document.getElementById("memo-text");
    var exportBtn = document.getElementById("memo-export");
    var importBtn = document.getElementById("memo-import");
    var fileEl = document.getElementById("memo-file");
    var toastEl = document.getElementById("memo-toast");

    /* ---------- 상태 ---------- */
    var state = { todos: [], memo: "", tab: "todo" };
    var storageWarned = false;
    var saveTimer = null;
    var toastTimer = null;

    /* ---------- 도우미 ---------- */
    function newId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    function cleanTodos(arr) {
        var out = [];
        if (!Array.isArray(arr)) return out;
        for (var i = 0; i < arr.length && out.length < MAX_TODOS; i++) {
            var t = arr[i];
            if (!t || typeof t.text !== "string") continue;
            var text = t.text.replace(/\s+/g, " ").trim().slice(0, MAX_TODO_LEN);
            if (!text) continue;
            out.push({ id: newId() + i, text: text, done: t.done === true });
        }
        return out;
    }

    function cleanMemo(s) {
        return typeof s === "string" ? s.slice(0, MAX_MEMO_LEN) : "";
    }

    function toast(msg, ms, kind) {
        toastEl.textContent = msg;
        toastEl.classList.toggle("is-backup", kind === "backup");   // 백업 알림만 회색 바탕 + 파란 글씨
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, ms || 2600);
    }

    /* ---------- 백업 알림 ----------
       backup = { at: 마지막 내보내기 시각, sig: 그때 내용, since: 그 뒤 내용이 처음 바뀐 시각 } */
    var backup = { at: 0, sig: "", since: 0 };
    try {
        var b = JSON.parse(localStorage.getItem(BACKUP_KEY) || "null");
        if (b && typeof b === "object") backup = { at: +b.at || 0, sig: String(b.sig || ""), since: +b.since || 0 };
    } catch (e) {}

    function contentSig() {
        return JSON.stringify([state.todos.map(function (t) { return [t.text, t.done]; }), state.memo]);
    }
    function hasContent() { return state.todos.length > 0 || state.memo.trim() !== ""; }
    function storeBackup() { try { localStorage.setItem(BACKUP_KEY, JSON.stringify(backup)); } catch (e) {} }

    function paintBackup() {
        var need = hasContent() && backup.since > 0 && Date.now() - backup.since > remindDays * 86400000;
        exportBtn.classList.toggle("need-backup", need);
        exportBtn.title = !need ? T("내보내기 (파일로 저장)", "Export (save to a file)")
            : isAppleWebKit ? T("사파리는 오래 안 들어오면 메모가 지워질 수 있어요. 눌러서 백업해 두세요",
                                "Safari may delete your notes if you don't visit for a while. Tap to back them up")
            : T("백업한 지 오래됐어요. 눌러서 파일로 저장해 두세요", "It's been a while since your last backup. Click to save a file");
    }

    /* 내용이 바뀌었는지 보고 "언제부터 백업 안 했는지"를 기록 */
    function trackBackup() {
        var sig = contentSig();
        if (!hasContent() || sig === backup.sig) {
            if (backup.since) { backup.since = 0; storeBackup(); }
        } else if (!backup.since) {
            backup.since = Date.now(); storeBackup();
        }
        paintBackup();
    }

    /* ---------- 저장 / 불러오기 ---------- */
    function save() {
        clearTimeout(saveTimer);
        trackBackup();
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {
            if (!storageWarned) {
                storageWarned = true;
                toast(T("저장 공간을 쓸 수 없어요. 창을 닫으면 사라져요.", "Storage is unavailable. Notes will be lost when you close the window."));
            }
        }
    }

    function saveSoon() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 300);
    }

    function load() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            var d = JSON.parse(raw);
            if (!d || typeof d !== "object") return;
            state.todos = cleanTodos(d.todos);
            // 저장된 id와 완료 상태를 그대로 쓰기 위해 id 복원
            if (Array.isArray(d.todos)) {
                var k = 0;
                for (var i = 0; i < d.todos.length && k < state.todos.length; i++) {
                    var t = d.todos[i];
                    if (t && typeof t.text === "string" && t.text.replace(/\s+/g, " ").trim() && typeof t.id === "string") {
                        state.todos[k].id = t.id;
                        k++;
                    }
                }
            }
            state.memo = cleanMemo(d.memo);
            state.tab = d.tab === "note" ? "note" : "todo";
        } catch (e) { /* 저장된 값이 깨졌으면 빈 상태로 시작 */ }
    }

    /* ---------- 그리기 ---------- */
    function render() {
        var scrollTop = listEl.scrollTop;
        listEl.textContent = "";

        state.todos.forEach(function (todo) {
            var li = document.createElement("li");
            li.className = "memo-item" + (todo.done ? " done" : "");
            li.setAttribute("data-id", todo.id);

            var label = document.createElement("label");
            label.className = "memo-check";
            var cb = document.createElement("input");
            cb.type = "checkbox";
            cb.checked = todo.done;
            cb.setAttribute("aria-label", todo.text + T(" 완료", " done"));
            var box = document.createElement("span");
            box.className = "memo-box";
            box.setAttribute("aria-hidden", "true");
            label.appendChild(cb);
            label.appendChild(box);

            var txt = document.createElement("span");
            txt.className = "memo-txt";
            txt.textContent = todo.text;
            txt.title = todo.text;

            txt.title = todo.text + T("  (두 번 누르면 고칠 수 있어요)", "  (double-click to edit)");

            /* 2026-11-30: 고치기 버튼 ✎ (✕ 왼쪽) */
            var ed = document.createElement("button");
            ed.type = "button";
            ed.className = "memo-edit";
            ed.setAttribute("aria-label", todo.text + T(" 고치기", " edit"));
            ed.title = T("고치기", "Edit");
            ed.textContent = "\u270E";

            var del = document.createElement("button");
            del.type = "button";
            del.className = "memo-del";
            del.setAttribute("aria-label", todo.text + T(" 삭제", " delete"));
            del.textContent = "\u2715";

            li.appendChild(label);
            li.appendChild(txt);
            li.appendChild(ed);
            li.appendChild(del);
            listEl.appendChild(li);
        });

        listEl.scrollTop = scrollTop;

        var left = state.todos.filter(function (t) { return !t.done; }).length;
        tabTodo.textContent = left > 0 ? T("할 일 ", "To-do ") + left : T("할 일", "To-do");
    }

    function setTab(name, focus) {
        state.tab = name === "note" ? "note" : "todo";
        var isTodo = state.tab === "todo";

        tabTodo.setAttribute("aria-selected", isTodo ? "true" : "false");
        tabNote.setAttribute("aria-selected", isTodo ? "false" : "true");
        panelTodo.hidden = !isTodo;
        panelNote.hidden = isTodo;

        if (focus) (isTodo ? inputEl : textEl).focus();
    }

    /* ---------- 할 일 ---------- */
    function addTodo() {
        var text = inputEl.value.replace(/\s+/g, " ").trim().slice(0, MAX_TODO_LEN);
        if (!text) { inputEl.value = ""; inputEl.focus(); return; }

        if (state.todos.length >= MAX_TODOS) {
            toast(T("할 일은 최대 " + MAX_TODOS + "개까지 적을 수 있어요.", "You can add up to " + MAX_TODOS + " to-dos."));
            return;
        }

        state.todos.unshift({ id: newId(), text: text, done: false });
        inputEl.value = "";
        listEl.scrollTop = 0;
        render();
        listEl.scrollTop = 0;
        save();
        inputEl.focus();
    }

    function findIndex(id) {
        for (var i = 0; i < state.todos.length; i++) {
            if (state.todos[i].id === id) return i;
        }
        return -1;
    }

    listEl.addEventListener("change", function (e) {
        if (!e.target || e.target.type !== "checkbox") return;
        var li = e.target.closest(".memo-item");
        if (!li) return;
        var i = findIndex(li.getAttribute("data-id"));
        if (i < 0) return;
        state.todos[i].done = e.target.checked;
        render();
        save();
    });

    /* ---------- 2026-11-30: 할 일 고치기 (✎ 버튼 또는 글자 두 번 누르기 · Enter 저장 · Esc 취소 · 다른 곳 누르면 저장) ---------- */
    function startEdit(li) {
        var i = findIndex(li.getAttribute("data-id"));
        var txt = li.querySelector(".memo-txt");
        if (i < 0 || !txt) return;
        var inp = document.createElement("input");
        inp.type = "text";
        inp.className = "memo-edit-input";
        inp.maxLength = MAX_TODO_LEN;
        inp.value = state.todos[i].text;
        inp.setAttribute("aria-label", T("할 일 고치기", "Edit to-do"));
        inp.setAttribute("enterkeyhint", "done");
        txt.replaceWith(inp);
        li.classList.add("editing");
        inp.focus();
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (err) {}
        var finished = false;
        function finish(ok) {
            if (finished) return;
            finished = true;
            var j = findIndex(li.getAttribute("data-id"));
            if (ok && j >= 0) {
                var v = inp.value.replace(/\s+/g, " ").trim().slice(0, MAX_TODO_LEN);
                if (!v) toast(T("비워 둘 수는 없어요. 지우려면 ✕를 눌러 주세요", "It can't be empty. Use ✕ to delete"));
                else if (v !== state.todos[j].text) { state.todos[j].text = v; render(); save(); return; }
            }
            render();
        }
        inp.addEventListener("keydown", function (e) {
            if (e.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") { e.preventDefault(); finish(true); }
            else if (e.key === "Escape") { e.preventDefault(); finish(false); }
        });
        inp.addEventListener("blur", function () { finish(true); });
    }

    listEl.addEventListener("dblclick", function (e) {
        var t = e.target.closest ? e.target.closest(".memo-txt") : null;
        if (t) startEdit(t.closest(".memo-item"));
    });

    listEl.addEventListener("click", function (e) {
        var edb = e.target.closest ? e.target.closest(".memo-edit") : null;
        if (edb) { var eli = edb.closest(".memo-item"); if (eli && !eli.classList.contains("editing")) startEdit(eli); return; }
        var del = e.target.closest ? e.target.closest(".memo-del") : null;
        if (!del) return;
        var li = del.closest(".memo-item");
        if (!li) return;
        var i = findIndex(li.getAttribute("data-id"));
        if (i < 0) return;
        state.todos.splice(i, 1);
        render();
        save();
    });

    addBtn.addEventListener("click", addTodo);
    inputEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            addTodo();
        }
    });

    /* ---------- 메모 ---------- */
    textEl.addEventListener("input", function () {
        state.memo = cleanMemo(textEl.value);
        saveSoon();
    });
    textEl.addEventListener("blur", save);

    /* ---------- 탭 ---------- */
    tabTodo.addEventListener("click", function () { setTab("todo", true); save(); });
    tabNote.addEventListener("click", function () { setTab("note", true); save(); });

    [tabTodo, tabNote].forEach(function (tab) {
        tab.addEventListener("keydown", function (e) {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                var next = tab === tabTodo ? tabNote : tabTodo;
                next.focus();
                next.click();
            }
        });
    });

    /* ---------- 내보내기 ---------- */
    function pad2(n) { return (n < 10 ? "0" : "") + n; }

    exportBtn.addEventListener("click", function () {
        var now = new Date();
        var payload = {
            app: "homepage-memo",
            version: 1,
            exportedAt: now.toISOString(),
            todos: state.todos.map(function (t) { return { text: t.text, done: t.done }; }),
            memo: state.memo
        };

        try {
            var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = "memo-backup-" + now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + ".json";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            toast(T("파일로 저장했어요.", "Saved to a file."));
            backup = { at: now.getTime(), sig: contentSig(), since: 0 };
            storeBackup();
            paintBackup();
        } catch (e) {
            toast(T("내보내기에 실패했어요.", "Export failed."));
        }
    });

    /* ---------- 가져오기 ---------- */
    importBtn.addEventListener("click", function () { fileEl.click(); });

    fileEl.addEventListener("change", function () {
        var file = fileEl.files && fileEl.files[0];
        fileEl.value = "";
        if (!file) return;

        if (file.size > MAX_IMPORT_BYTES) {
            toast(T("파일이 너무 커요. (1MB 이하)", "The file is too big (1 MB max)."));
            return;
        }

        var reader = new FileReader();
        reader.onerror = function () { toast(T("파일을 읽지 못했어요.", "Couldn't read the file.")); };
        reader.onload = function () {
            var data;
            try { data = JSON.parse(String(reader.result)); } catch (e) { data = null; }

            if (!data || typeof data !== "object" || (!Array.isArray(data.todos) && typeof data.memo !== "string")) {
                toast(T("불러올 수 없는 파일이에요. 기존 내용은 그대로예요.", "This file can't be imported. Your current notes are unchanged."));
                return;
            }

            applyImport(cleanTodos(data.todos), cleanMemo(data.memo));
        };
        reader.readAsText(file);
    });

    function applyImport(todos, memo) {
        var hasCurrent = state.todos.length > 0 || state.memo.trim() !== "";
        var overwrite = false;

        if (hasCurrent) {
            if (!window.confirm(T("가져온 내용을 지금 내용에 합칠까요?\n[확인] 합치기   [취소] 다음 단계", "Merge the imported items with your current ones?\n[OK] Merge   [Cancel] Next step"))) {
                if (!window.confirm(T("지금 내용을 모두 지우고, 가져온 내용으로 바꿀까요?\n[확인] 덮어쓰기   [취소] 가져오기 중단", "Replace everything with the imported items?\n[OK] Replace   [Cancel] Stop importing"))) {
                    toast(T("가져오기를 취소했어요.", "Import canceled."));
                    return;
                }
                overwrite = true;
            }
        }

        if (overwrite || !hasCurrent) {
            state.todos = todos;
            state.memo = memo;
        } else {
            // 합치기: 이미 있는 항목(같은 글, 같은 완료 상태)은 건너뛰어요.
            var seen = {};
            state.todos.forEach(function (t) { seen[t.text + "|" + t.done] = true; });
            var added = todos.filter(function (t) { return !seen[t.text + "|" + t.done]; });
            state.todos = added.concat(state.todos).slice(0, MAX_TODOS);

            if (memo && state.memo.indexOf(memo) === -1) {
                state.memo = cleanMemo(state.memo ? state.memo + "\n\n" + memo : memo);
            }
        }

        textEl.value = state.memo;
        render();
        save();
        toast(T("가져왔어요. (할 일 " + state.todos.length + "개)", "Imported (" + state.todos.length + " to-dos)."));
    }

    /* ---------- 왼쪽 스프링 코일 그리기 ---------- */
    function drawCoil() {
        var NS = "http://www.w3.org/2000/svg";
        var loops = 21, pitch = 14.3, a = 5, b = 9, cx = 11, y0 = 12, steps = 20;
        var d = "";
        var holes = "";
        var i, t, x, y;

        for (i = 0; i <= loops * steps; i++) {
            t = 2 * Math.PI * i / steps;
            x = cx + b * Math.cos(t);
            y = y0 + pitch * t / (2 * Math.PI) + a * Math.sin(t);
            d += (i === 0 ? "M" : "L") + x.toFixed(1) + "," + y.toFixed(1);
        }

        var svg = document.createElementNS(NS, "svg");
        svg.setAttribute("class", "memo-coil");
        svg.setAttribute("viewBox", "0 0 30 320");
        svg.setAttribute("preserveAspectRatio", "none");   // 메모지 높이에 맞춰 끝까지 이어져요
        svg.setAttribute("aria-hidden", "true");

        for (i = 0; i <= loops; i++) {
            var hole = document.createElementNS(NS, "ellipse");
            hole.setAttribute("cx", String(cx + 7.8));
            hole.setAttribute("cy", (y0 + pitch * i).toFixed(1));
            hole.setAttribute("rx", "2.3");
            hole.setAttribute("ry", "3");
            hole.setAttribute("fill", "#4a3d10");
            svg.appendChild(hole);
        }

        var dark = document.createElementNS(NS, "path");
        dark.setAttribute("d", d);
        dark.setAttribute("fill", "none");
        dark.setAttribute("stroke", "#6f757d");
        dark.setAttribute("stroke-width", "2.6");
        dark.setAttribute("stroke-linejoin", "round");
        dark.setAttribute("stroke-linecap", "round");
        svg.appendChild(dark);

        var light = document.createElementNS(NS, "path");
        light.setAttribute("d", d);
        light.setAttribute("fill", "none");
        light.setAttribute("stroke", "#e6e9ed");
        light.setAttribute("stroke-width", "0.9");
        light.setAttribute("stroke-linejoin", "round");
        light.setAttribute("stroke-linecap", "round");
        light.setAttribute("transform", "translate(-0.5,-0.5)");
        svg.appendChild(light);

        pad.insertBefore(svg, pad.firstChild);
    }

    /* ---------- 2026-11-28: 왼쪽 위 "크게 ⤢" → 메모장 페이지 (memo.html, 홈 메모와 내용이 이어져요) ---------- */
    function addMoreLink() {
        var st = document.createElement("style");
        st.textContent =
            ".memo-pad h2 { padding-left: calc(var(--u) * 20); }" +
            ".memo-pad .memo-more, .memo-pad .memo-more:hover { position: absolute; z-index: 4; top: calc(var(--u) * 2.5); left: calc(var(--u) * 11.5);" +
            " display: inline-flex; align-items: center; height: calc(var(--u) * 7.6); padding: 0 calc(var(--u) * 2.2); box-sizing: border-box;" +
            " border: 1px solid #c9a84a; border-radius: 999px; background: #0f2147; color: #f3d27a; font-size: max(9px, calc(var(--u) * 3.6));" +
            " font-weight: 700; line-height: 1; letter-spacing: 0; text-decoration: none; white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); }" +
            ".memo-pad .memo-more:hover, .memo-pad .memo-more:focus-visible { background: #f3d27a; color: #0f2147; outline: none; }";
        document.head.appendChild(st);
        var a = document.createElement("a");
        a.className = "uc-more memo-more";
        a.href = T("memo.html", "memo-en.html");
        a.target = "_blank";
        a.rel = "noopener";
        a.title = T("메모장 크게 보기 (메모 여러 장·찾기·인쇄)", "Open the full notepad (multiple notes, search, print)");
        a.textContent = T("크게 ⤢", "Big ⤢");
        function before() {   // 열기 전에 마지막 글자까지 저장 + 메모 탭을 보고 있었으면 메모장도 홈 메모로
            save();
            a.href = T("memo.html", "memo-en.html") + (state.tab === "note" ? "#note" : "");
        }
        a.addEventListener("mousedown", before);
        a.addEventListener("touchstart", before, { passive: true });
        a.addEventListener("keydown", function (e) { if (e.key === "Enter") before(); });
        pad.appendChild(a);
    }

    /* 메모장 페이지(다른 창)에서 바꾸면 여기도 바로 바뀌어요. 예전 내용으로 덮어쓰지 않게 다시 읽어요 */
    window.addEventListener("storage", function (e) {
        if (e.key !== STORAGE_KEY && e.key !== null) return;
        if (listEl.querySelector(".editing")) return;   // 고치는 중이면 덮어쓰지 않음 (끝나면 저장)
        clearTimeout(saveTimer);
        var tab = state.tab;
        state.todos = []; state.memo = "";
        load();
        state.tab = tab;
        if (document.activeElement !== textEl || textEl.value !== state.memo) textEl.value = state.memo;
        render();
        trackBackup();
    });

    /* ---------- 2026-11-30: 고치기 버튼·칸 + 맨 아래 안내 문구 모양 ---------- */
    function addEditStyle() {
        var st = document.createElement("style");
        st.textContent =
            ".memo-pad .memo-edit, .memo-pad .memo-edit:hover { flex: none; width: calc(var(--u) * 6.4); height: calc(var(--u) * 6.4); padding: 0; border: 0;" +
            " border-radius: 50%; background: transparent; color: var(--ink); font-size: max(10px, calc(var(--u) * 4.8)); line-height: 1; cursor: pointer; }" +
            ".memo-pad .memo-edit:hover { background: rgba(0, 0, 0, 0.12); }" +
            ".memo-item .memo-txt { cursor: text; }" +
            ".memo-item.editing .memo-edit { visibility: hidden; }" +
            ".memo-pad .memo-edit-input { flex: 1 1 auto; min-width: 0; height: calc(var(--row) - var(--u) * 1.4); padding: 0 calc(var(--u) * 1.6);" +
            " border: 1px solid #c9b04a; border-radius: calc(var(--u) * 1.4); background: #fffdf0; color: #222; font: inherit;" +
            " font-size: max(11px, calc(var(--u) * 5.4)); box-sizing: border-box; }" +
            /* 맨 아래 안내 문구 (16:10 사용자 요청): 한 줄 그대로, 글씨체(Gaegu) 그대로, 한 줄 안에서 최대한 크게.
               실제 사이트에서 재 보니 6.2u가 칸 안에 들어가는 가장 큰 크기 (예전 5.1u). 오른쪽 여백 2u를 쓰고 글자 사이를 살짝 좁힘 */
            ".memo-pad .memo-note { height: calc(var(--u) * 6.4); line-height: calc(var(--u) * 6.4); font-size: max(11px, calc(var(--u) * 6.2));" +
            " letter-spacing: -0.03em; margin-right: calc(var(--u) * -2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }";
        document.head.appendChild(st);
    }

    /* ---------- 시작 ---------- */
    addEditStyle();
    drawCoil();
    addMoreLink();
    load();
    textEl.value = state.memo;
    render();
    setTab(state.tab, false);
    trackBackup();
    /* 빨간 점이 있으면 들어올 때 한 번 짧게 알려 줘요 (폰은 마우스를 올려 안내를 볼 수 없어서). 창 하나에 한 번만 */
    if (exportBtn.classList.contains("need-backup")) {
        var told = false;
        try { told = sessionStorage.getItem("memoBackupTold") === "1"; sessionStorage.setItem("memoBackupTold", "1"); } catch (e) {}
        if (!told) setTimeout(function () {
            toast(isAppleWebKit ? T("사파리는 오래 안 들어오면 메모가 지워질 수 있어요. ↑ 버튼으로 백업해 두세요", "Safari may delete notes after a while. Back up with the ↑ button")
                                : T("백업한 지 오래됐어요. ↑ 버튼으로 파일에 저장해 두세요", "Time to back up. Save a file with the ↑ button"), 5000, "backup");
        }, 1200);
    }

    // 창을 닫거나 다른 탭으로 가기 전에 마지막으로 저장
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden") save();
    });
})();
