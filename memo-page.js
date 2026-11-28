/* 온라인 메모장 · 할 일 (memo.html / memo-en.html) — 2026-11-28
   - 홈 "할 일 · 메모" 칸과 같은 저장 공간(homepageMemo.v1)을 같이 써요 → 홈에서 쓴 것이 여기 보이고, 여기서 고치면 홈에도 보여요
   - 여기서만: 메모 여러 장(memoPages.v1), 찾기, .txt 저장, 인쇄, 📌 항상 위에 띄우기(크롬·엣지)
   - 모두 이 기기 브라우저에만 저장 (서버로 보내지 않음)
   - 홈 메모 커버(비밀번호 3자리, homepageMemo.cover.v1)가 씌워져 있으면 이 페이지도 잠겨요 */
(function () {
    "use strict";
    var EN = (document.documentElement.lang || "").indexOf("en") === 0;
    function T(ko, en) { return EN ? en : ko; }
    var root = document.getElementById("mpApp");
    if (!root) return;

    /* ---------- 설정 (홈 memo.js와 같은 값) ---------- */
    var MEMO_KEY = "homepageMemo.v1", PAGES_KEY = "memoPages.v1", COVER_KEY = "homepageMemo.cover.v1", BACKUP_KEY = "memoBackup.v1";
    var MAX_TODOS = 100, MAX_TODO_LEN = 60;
    var MAX_MAIN = 3000;          // 홈 메모 (홈 칸과 같은 한도)
    var MAX_NOTE = 20000;         // 여기서 만든 메모 한 장
    var MAX_NOTES = 50;
    var MAX_FAIL = 5, LOCK_MS = 30000;

    /* ---------- 상태 ---------- */
    var home = { todos: [], memo: "", tab: "todo" };       // 홈과 같이 쓰는 것
    var pages = { notes: [], cur: "main", hideDone: false };  // 이 페이지에서만
    var cover = { salt: "", hash: "", covered: false, fails: 0, lockUntil: 0 };
    var query = "";

    function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
    function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

    function cleanTodo(t, i) {
        if (!t || typeof t.text !== "string") return null;
        var text = t.text.replace(/\s+/g, " ").trim().slice(0, MAX_TODO_LEN);
        if (!text) return null;
        return { id: typeof t.id === "string" && t.id ? t.id : newId() + (i || ""), text: text, done: t.done === true };
    }
    function cleanTodos(arr) {
        var out = [];
        (Array.isArray(arr) ? arr : []).forEach(function (t, i) { if (out.length < MAX_TODOS) { var c = cleanTodo(t, i); if (c) out.push(c); } });
        return out;
    }
    function cleanNotes(arr) {
        var out = [];
        (Array.isArray(arr) ? arr : []).forEach(function (n) {
            if (out.length >= MAX_NOTES || !n || typeof n.text !== "string") return;
            out.push({ id: typeof n.id === "string" && n.id ? n.id : newId(), title: String(n.title || "").slice(0, 40), text: n.text.slice(0, MAX_NOTE), t: +n.t || Date.now() });
        });
        return out;
    }
    function loadHome() {
        var d = readJSON(MEMO_KEY);
        home.todos = d ? cleanTodos(d.todos) : [];
        home.memo = d && typeof d.memo === "string" ? d.memo.slice(0, MAX_MAIN) : "";
        home.tab = d && d.tab === "note" ? "note" : "todo";
    }
    function loadPages() {
        var d = readJSON(PAGES_KEY) || {};
        pages.notes = cleanNotes(d.notes);
        pages.cur = typeof d.cur === "string" ? d.cur : "main";
        pages.hideDone = d.hideDone === true;
        if (pages.cur !== "main" && !findNote(pages.cur)) pages.cur = "main";
    }
    function loadCover() {
        var s = readJSON(COVER_KEY);
        cover = { salt: "", hash: "", covered: false, fails: 0, lockUntil: 0 };
        if (s && typeof s === "object") {
            cover.salt = String(s.salt || ""); cover.hash = String(s.hash || "");
            cover.covered = s.covered === true && !!cover.hash;
            cover.fails = +s.fails || 0; cover.lockUntil = +s.lockUntil || 0;
        }
    }
    function findNote(id) { for (var i = 0; i < pages.notes.length; i++) if (pages.notes[i].id === id) return pages.notes[i]; return null; }

    /* ---------- 백업 알림 (홈과 같은 기록) ---------- */
    function contentSig() { return JSON.stringify([home.todos.map(function (t) { return [t.text, t.done]; }), home.memo]); }
    function hasContent() { return home.todos.length > 0 || home.memo.trim() !== "" || pages.notes.some(function (n) { return n.text.trim(); }); }
    function trackBackup() {
        var b = readJSON(BACKUP_KEY) || { at: 0, sig: "", since: 0 };
        var sig = contentSig();
        if (!hasContent() || sig === b.sig) { if (b.since) { b.since = 0; writeJSON(BACKUP_KEY, b); } }
        else if (!b.since) { b.since = Date.now(); writeJSON(BACKUP_KEY, b); }
    }

    /* ---------- 저장 ---------- */
    var warned = false, saveTimer = null, savedAt = 0;
    function saveHome() {
        var d = readJSON(MEMO_KEY) || {};
        d.todos = home.todos; d.memo = home.memo; d.tab = d.tab === "note" ? "note" : "todo";
        if (!writeJSON(MEMO_KEY, d) && !warned) { warned = true; toast(T("저장 공간을 쓸 수 없어요. 창을 닫으면 사라져요.", "Storage is unavailable. Notes will be lost when you close the window.")); }
        trackBackup(); savedAt = Date.now(); paintSaved();
    }
    function savePages() { writeJSON(PAGES_KEY, pages); savedAt = Date.now(); paintSaved(); }
    function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveHome(); savePages(); trackBackup(); }, 300); }
    function flush() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; saveHome(); savePages(); } }

    /* ---------- 요소 ---------- */
    function $(id) { return document.getElementById(id); }
    function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    var lockBox = $("mpLock"), body = $("mpBody");
    var listEl = $("mpList"), inEl = $("mpIn"), addBtn = $("mpAdd"), leftEl = $("mpLeft");
    var hideBtn = $("mpHideDone"), clearBtn = $("mpClearDone");
    var notesEl = $("mpNotes"), newBtn = $("mpNew"), findEl = $("mpFind");
    var titleEl = $("mpTitle"), textEl = $("mpText"), countEl = $("mpCount"), savedEl = $("mpSaved"), hintEl = $("mpHint");
    var txtBtn = $("mpTxt"), printBtn = $("mpPrint"), delBtn = $("mpDel");
    var pipBtn = $("mpPip"), expBtn = $("mpExport"), impBtn = $("mpImport"), fileEl = $("mpFile"), coverBtn = $("mpCover");
    var toastEl = $("mpToast");

    var toastTimer = null;
    function toast(msg, ms) {
        toastEl.textContent = msg; toastEl.classList.add("show");
        clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, ms || 2400);
    }
    function paintSaved() {
        if (!savedAt) { savedEl.textContent = ""; return; }
        var d = new Date(savedAt);
        savedEl.textContent = T("저장됨 ", "Saved ") + (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();
    }

    /* ---------- 할 일 ---------- */
    function renderTodos() {
        listEl.textContent = "";
        var shown = 0;
        home.todos.forEach(function (t, i) {
            if (pages.hideDone && t.done) return;
            shown++;
            var li = mk("li", "mp-item" + (t.done ? " done" : ""));
            li.dataset.id = t.id;
            var lab = mk("label", "mp-check");
            var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = t.done;
            cb.setAttribute("aria-label", T("다 했어요: ", "Done: ") + t.text);
            lab.appendChild(cb); lab.appendChild(mk("span", "mp-box"));
            var tx = mk("span", "mp-txt", t.text);
            tx.title = T("두 번 누르면 고칠 수 있어요", "Double-click to edit");
            var tools = mk("span", "mp-itools");
            var up = mk("button", "mp-ib", "↑"); up.type = "button"; up.dataset.act = "up"; up.title = T("위로", "Move up"); up.disabled = i === 0;
            var dn = mk("button", "mp-ib", "↓"); dn.type = "button"; dn.dataset.act = "down"; dn.title = T("아래로", "Move down"); dn.disabled = i === home.todos.length - 1;
            var ed = mk("button", "mp-ib", "✎"); ed.type = "button"; ed.dataset.act = "edit"; ed.title = T("고치기", "Edit");
            var x = mk("button", "mp-ib mp-x", "×"); x.type = "button"; x.dataset.act = "del"; x.title = T("지우기", "Delete");
            tools.appendChild(up); tools.appendChild(dn); tools.appendChild(ed); tools.appendChild(x);
            li.appendChild(lab); li.appendChild(tx); li.appendChild(tools);
            listEl.appendChild(li);
        });
        if (!shown) listEl.appendChild(mk("li", "mp-empty", home.todos.length ? T("다 한 일은 숨겨 두었어요", "Completed items are hidden") : T("할 일을 적고 Enter를 누르세요", "Type a to-do and press Enter")));
        var left = home.todos.filter(function (t) { return !t.done; }).length, done = home.todos.length - left;
        leftEl.textContent = home.todos.length ? T("남은 일 " + left + " · 다 한 일 " + done, left + " left · " + done + " done") : "";
        hideBtn.textContent = pages.hideDone ? T("다 한 일 보이기", "Show done") : T("다 한 일 숨기기", "Hide done");
        hideBtn.setAttribute("aria-pressed", pages.hideDone ? "true" : "false");
        clearBtn.disabled = !done;
        renderPip();
    }
    function idx(id) { for (var i = 0; i < home.todos.length; i++) if (home.todos[i].id === id) return i; return -1; }
    function addTodo(text) {
        text = String(text || "").replace(/\s+/g, " ").trim().slice(0, MAX_TODO_LEN);
        if (!text) return false;
        if (home.todos.length >= MAX_TODOS) { toast(T("할 일은 " + MAX_TODOS + "개까지예요", "Up to " + MAX_TODOS + " to-dos")); return false; }
        home.todos.unshift({ id: newId(), text: text, done: false });   // 홈처럼 맨 위에
        renderTodos(); saveHome(); return true;
    }
    function startEdit(li) {
        var i = idx(li.dataset.id); if (i < 0) return;
        var tx = li.querySelector(".mp-txt");
        var inp = document.createElement("input");
        inp.className = "mp-edit"; inp.maxLength = MAX_TODO_LEN; inp.value = home.todos[i].text;
        tx.replaceWith(inp); inp.focus(); inp.select();
        var done = false;
        function finish(ok) {
            if (done) return; done = true;
            var j = idx(li.dataset.id);
            if (ok && j >= 0) { var v = inp.value.replace(/\s+/g, " ").trim(); if (v) home.todos[j].text = v.slice(0, MAX_TODO_LEN); saveHome(); }
            renderTodos();
        }
        inp.addEventListener("keydown", function (e) { if (e.isComposing) return; if (e.key === "Enter") finish(true); else if (e.key === "Escape") finish(false); });
        inp.addEventListener("blur", function () { finish(true); });
    }
    function todoClick(e, listRoot) {
        var li = e.target.closest(".mp-item"); if (!li) return;
        var b = e.target.closest("button[data-act]"); if (!b) return;
        var i = idx(li.dataset.id); if (i < 0) return;
        var a = b.dataset.act;
        if (a === "del") home.todos.splice(i, 1);
        else if (a === "up" && i > 0) home.todos.splice(i - 1, 0, home.todos.splice(i, 1)[0]);
        else if (a === "down" && i < home.todos.length - 1) home.todos.splice(i + 1, 0, home.todos.splice(i, 1)[0]);
        else if (a === "edit") { if (listRoot === listEl) startEdit(li); return; }
        renderTodos(); saveHome();
    }
    function todoChange(e) {
        if (e.target.type !== "checkbox") return;
        var li = e.target.closest(".mp-item"); var i = li ? idx(li.dataset.id) : -1; if (i < 0) return;
        home.todos[i].done = e.target.checked; renderTodos(); saveHome();
    }
    listEl.addEventListener("click", function (e) { todoClick(e, listEl); });
    listEl.addEventListener("change", todoChange);
    listEl.addEventListener("dblclick", function (e) { var li = e.target.closest(".mp-item"); if (li && e.target.closest(".mp-txt")) startEdit(li); });
    function onAddKey(e) { if (e.isComposing || e.keyCode === 229) return; if (e.key === "Enter") { e.preventDefault(); if (addTodo(this.value)) this.value = ""; } }
    inEl.addEventListener("keydown", onAddKey);
    addBtn.addEventListener("click", function () { if (addTodo(inEl.value)) inEl.value = ""; inEl.focus(); });
    hideBtn.addEventListener("click", function () { pages.hideDone = !pages.hideDone; savePages(); renderTodos(); });
    clearBtn.addEventListener("click", function () {
        var n = home.todos.filter(function (t) { return t.done; }).length; if (!n) return;
        if (!window.confirm(T("다 한 일 " + n + "개를 지울까요?", "Delete " + n + " completed item(s)?"))) return;
        home.todos = home.todos.filter(function (t) { return !t.done; }); renderTodos(); saveHome();
    });

    /* ---------- 메모 여러 장 ---------- */
    function curText() { return pages.cur === "main" ? home.memo : (findNote(pages.cur) || { text: "" }).text; }
    function noteTitle(n) {
        if (n === "main") return T("홈 메모", "Home note");
        if (n.title.trim()) return n.title.trim();
        var first = n.text.split("\n").map(function (s) { return s.trim(); }).filter(Boolean)[0];
        return first ? first.slice(0, 24) : T("새 메모", "New note");
    }
    function renderNotes() {
        notesEl.textContent = "";
        var q = query.trim().toLowerCase();
        var all = [{ id: "main", text: home.memo, title: "" }].concat(pages.notes);
        var shown = 0;
        all.forEach(function (n) {
            var name = noteTitle(n.id === "main" ? "main" : n);
            if (q && (name + "\n" + n.text).toLowerCase().indexOf(q) < 0) return;
            shown++;
            var b = mk("button", "mp-note" + (n.id === pages.cur ? " on" : "") + (n.id === "main" ? " main" : ""));
            b.type = "button"; b.dataset.id = n.id;
            b.appendChild(mk("b", null, (n.id === "main" ? "🏠 " : "") + name));
            var prev = n.text.replace(/\s+/g, " ").trim();
            b.appendChild(mk("small", null, prev ? prev.slice(0, 40) : T("(비어 있음)", "(empty)")));
            notesEl.appendChild(b);
        });
        if (!shown) notesEl.appendChild(mk("p", "mp-empty", T("찾는 글이 있는 메모가 없어요", "No notes match")));
    }
    function renderEditor() {
        var main = pages.cur === "main", n = main ? null : findNote(pages.cur);
        titleEl.value = main ? T("홈 메모", "Home note") : n.title;
        titleEl.readOnly = main;
        titleEl.placeholder = T("제목 (비우면 첫 줄)", "Title (first line if empty)");
        if (textEl.value !== curText()) textEl.value = curText();
        textEl.maxLength = main ? MAX_MAIN : MAX_NOTE;
        hintEl.textContent = main ? T("홈 화면 \"할 일 · 메모\"의 메모와 같은 메모예요.", "This is the same note as on the home page.") : "";
        delBtn.textContent = main ? T("비우기", "Clear") : T("이 메모 지우기", "Delete note");
        paintCount();
    }
    function paintCount() {
        var max = pages.cur === "main" ? MAX_MAIN : MAX_NOTE, len = textEl.value.length;
        countEl.textContent = len.toLocaleString() + " / " + max.toLocaleString() + T("자", "");
        countEl.classList.toggle("near", len > max * 0.9);
    }
    function setText(v) {
        if (pages.cur === "main") home.memo = v.slice(0, MAX_MAIN);
        else { var n = findNote(pages.cur); if (!n) return; n.text = v.slice(0, MAX_NOTE); n.t = Date.now(); }
    }
    notesEl.addEventListener("click", function (e) {
        var b = e.target.closest(".mp-note"); if (!b) return;
        flush(); pages.cur = b.dataset.id; savePages(); renderNotes(); renderEditor(); renderPip();
        if (window.matchMedia("(max-width: 760px)").matches) textEl.focus();
    });
    newBtn.addEventListener("click", function () {
        if (pages.notes.length >= MAX_NOTES) { toast(T("메모는 " + (MAX_NOTES + 1) + "장까지예요", "Up to " + (MAX_NOTES + 1) + " notes")); return; }
        flush();
        var n = { id: newId(), title: "", text: "", t: Date.now() };
        pages.notes.unshift(n); pages.cur = n.id; query = ""; findEl.value = "";
        savePages(); renderNotes(); renderEditor(); renderPip(); titleEl.focus();
    });
    findEl.addEventListener("input", function () { query = findEl.value; renderNotes(); });
    titleEl.addEventListener("input", function () {
        var n = findNote(pages.cur); if (!n) return;
        n.title = titleEl.value.slice(0, 40); n.t = Date.now(); renderNotes(); saveSoon();
    });
    textEl.addEventListener("input", function () { setText(textEl.value); paintCount(); renderNotes(); saveSoon(); syncPipText(); });
    delBtn.addEventListener("click", function () {
        if (pages.cur === "main") {
            if (!home.memo || !window.confirm(T("홈 메모 내용을 모두 지울까요? (홈 화면 메모도 같이 비워져요)", "Clear the home note? (The note on the home page is cleared too)"))) return;
            home.memo = ""; saveHome();
        } else {
            var n = findNote(pages.cur);
            if (n.text.trim() && !window.confirm(T("\"" + noteTitle(n) + "\" 메모를 지울까요?", "Delete \"" + noteTitle(n) + "\"?"))) return;
            pages.notes = pages.notes.filter(function (x) { return x.id !== n.id; }); pages.cur = "main"; savePages(); trackBackup();
        }
        renderNotes(); renderEditor(); renderPip();
    });

    /* ---------- .txt 저장 · 인쇄 ---------- */
    function ymd() { var d = new Date(); return d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2); }
    function download(name, text, type) {
        try {
            var url = URL.createObjectURL(new Blob([text], { type: type }));
            var a = document.createElement("a"); a.href = url; a.download = name;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            return true;
        } catch (e) { toast(T("저장하지 못했어요", "Couldn't save the file")); return false; }
    }
    function todoText() {
        return T("할 일", "To-do") + "\n" + home.todos.map(function (t) { return (t.done ? "[v] " : "[ ] ") + t.text; }).join("\n");
    }
    txtBtn.addEventListener("click", function () {
        var name = noteTitle(pages.cur === "main" ? "main" : findNote(pages.cur)).replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 30) || "memo";
        if (download(name + "-" + ymd() + ".txt", "﻿" + textEl.value.replace(/\n/g, "\r\n"), "text/plain;charset=utf-8")) toast(T("텍스트 파일로 저장했어요", "Saved as a text file"));
    });
    $("mpTodoTxt").addEventListener("click", function () {
        if (!home.todos.length) { toast(T("할 일이 없어요", "No to-dos yet")); return; }
        if (download((EN ? "todo-" : "할일-") + ymd() + ".txt", "﻿" + todoText().replace(/\n/g, "\r\n"), "text/plain;charset=utf-8")) toast(T("텍스트 파일로 저장했어요", "Saved as a text file"));
    });
    function printOut(title, text) {
        var box = $("mpPrintArea");
        box.textContent = "";
        box.appendChild(mk("h1", null, title));
        box.appendChild(mk("pre", null, text));
        window.print();
    }
    printBtn.addEventListener("click", function () { printOut(titleEl.value || noteTitle(pages.cur === "main" ? "main" : findNote(pages.cur)), textEl.value); });
    $("mpTodoPrint").addEventListener("click", function () { printOut(T("할 일", "To-do"), home.todos.map(function (t) { return (t.done ? "☑ " : "☐ ") + t.text; }).join("\n")); });

    /* ---------- 내보내기 · 가져오기 (홈과 같은 파일 + 여러 장 메모) ---------- */
    expBtn.addEventListener("click", function () {
        flush();
        var now = new Date();
        var payload = {
            app: "homepage-memo", version: 2, exportedAt: now.toISOString(),
            todos: home.todos.map(function (t) { return { text: t.text, done: t.done }; }),
            memo: home.memo,
            notes: pages.notes.map(function (n) { return { title: n.title, text: n.text }; })
        };
        if (download("memo-backup-" + ymd() + ".json", JSON.stringify(payload, null, 2), "application/json")) {
            writeJSON(BACKUP_KEY, { at: now.getTime(), sig: contentSig(), since: 0 });
            toast(T("파일로 저장했어요 (할 일 + 메모 " + (pages.notes.length + 1) + "장)", "Saved to a file (to-dos + " + (pages.notes.length + 1) + " notes)"));
        }
    });
    impBtn.addEventListener("click", function () { fileEl.click(); });
    fileEl.addEventListener("change", function () {
        var f = fileEl.files && fileEl.files[0]; fileEl.value = "";
        if (!f) return;
        if (f.size > 2000000) { toast(T("파일이 너무 커요 (2MB 이하)", "The file is too big (2 MB max)")); return; }
        var r = new FileReader();
        r.onload = function () {
            var d; try { d = JSON.parse(String(r.result)); } catch (e) { d = null; }
            if (!d || typeof d !== "object" || (!Array.isArray(d.todos) && typeof d.memo !== "string")) { toast(T("불러올 수 없는 파일이에요. 지금 내용은 그대로예요.", "This file can't be imported. Your notes are unchanged.")); return; }
            var todos = cleanTodos(d.todos).map(function (t) { t.id = newId() + Math.random().toString(36).slice(2, 4); return t; });
            var memo = typeof d.memo === "string" ? d.memo.slice(0, MAX_MAIN) : "";
            var notes = cleanNotes(d.notes).map(function (n) { n.id = newId() + Math.random().toString(36).slice(2, 4); return n; });
            var has = hasContent(), replace = false;
            if (has && !window.confirm(T("가져온 내용을 지금 내용에 합칠까요?\n[확인] 합치기   [취소] 다음 단계", "Merge the imported items with your current ones?\n[OK] Merge   [Cancel] Next step"))) {
                if (!window.confirm(T("지금 내용을 모두 지우고, 가져온 내용으로 바꿀까요?\n[확인] 덮어쓰기   [취소] 가져오기 중단", "Replace everything with the imported items?\n[OK] Replace   [Cancel] Stop importing"))) { toast(T("가져오기를 취소했어요", "Import canceled")); return; }
                replace = true;
            }
            if (replace || !has) { home.todos = todos; home.memo = memo; pages.notes = notes; pages.cur = "main"; }
            else {
                var seen = {}; home.todos.forEach(function (t) { seen[t.text + "|" + t.done] = 1; });
                home.todos = todos.filter(function (t) { return !seen[t.text + "|" + t.done]; }).concat(home.todos).slice(0, MAX_TODOS);
                if (memo && home.memo.indexOf(memo) < 0) home.memo = (home.memo ? home.memo + "\n\n" + memo : memo).slice(0, MAX_MAIN);
                var have = {}; pages.notes.forEach(function (n) { have[n.title + "\n" + n.text] = 1; });
                pages.notes = pages.notes.concat(notes.filter(function (n) { return !have[n.title + "\n" + n.text]; })).slice(0, MAX_NOTES);
            }
            saveHome(); savePages(); renderAll();
            toast(T("가져왔어요 (할 일 " + home.todos.length + "개, 메모 " + (pages.notes.length + 1) + "장)", "Imported (" + home.todos.length + " to-dos, " + (pages.notes.length + 1) + " notes)"));
        };
        r.onerror = function () { toast(T("파일을 읽지 못했어요", "Couldn't read the file")); };
        r.readAsText(f);
    });

    /* ---------- 커버 (비밀번호 3자리, 홈과 같은 방식) ---------- */
    function sha(text) {
        if (window.crypto && crypto.subtle && window.TextEncoder) {
            return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
                return Array.prototype.map.call(new Uint8Array(buf), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");
            });
        }
        var h = 5381;
        for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
        return Promise.resolve("d" + (h >>> 0).toString(16));
    }
    function hashPin(pin, salt) { return sha("memo-cover|" + salt + "|" + pin); }
    function saveCover() { writeJSON(COVER_KEY, cover); }

    var pinEl = $("mpPin"), pinMsg = $("mpPinMsg"), lockTitle = $("mpLockTitle"), lockSub = $("mpLockSub"), forgotBtn = $("mpForgot"), lockCancel = $("mpLockCancel");
    var lockMode = "open", firstPin = "", lockTimer = null;
    function showLock(mode) {
        lockMode = mode; firstPin = "";
        lockBox.hidden = false; body.hidden = true;
        closePip();
        pinEl.value = ""; pinMsg.textContent = ""; pinMsg.className = "mp-pin-msg";
        forgotBtn.hidden = mode !== "open";
        lockCancel.hidden = mode === "open";
        paintLock();
        updateWait();
        setTimeout(function () { try { pinEl.focus(); } catch (e) {} }, 30);
    }
    function paintLock() {
        if (lockMode === "open") {
            lockTitle.textContent = T("커버가 씌워져 있어요", "The cover is closed");
            lockSub.textContent = T("비밀번호 3자리를 넣으면 열려요 (홈 메모와 같은 비밀번호)", "Enter your 3-digit password (the same as on the home note)");
        } else {
            lockTitle.textContent = T("커버 비밀번호 정하기", "Set a cover password");
            lockSub.textContent = firstPin ? T("확인을 위해 한 번 더 입력해 주세요", "Enter it once more to confirm") : T("커버를 열 때 쓸 숫자 3자리를 정해 주세요", "Choose 3 digits to open the cover");
        }
    }
    function hideLock() { lockBox.hidden = true; body.hidden = false; clearInterval(lockTimer); }
    function updateWait() {
        clearInterval(lockTimer);
        function tick() {
            var left = Math.ceil((cover.lockUntil - Date.now()) / 1000);
            if (lockMode === "open" && left > 0) {
                pinEl.disabled = true; pinMsg.className = "mp-pin-msg bad";
                pinMsg.textContent = T(left + "초 뒤에 다시 입력할 수 있어요", "Try again in " + left + "s");
            } else {
                clearInterval(lockTimer);
                if (pinEl.disabled) { pinEl.disabled = false; pinMsg.textContent = ""; try { pinEl.focus(); } catch (e) {} }
            }
        }
        tick();
        if (cover.lockUntil > Date.now()) lockTimer = setInterval(tick, 500);
    }
    function shake() { var c = lockBox.querySelector(".mp-lock-card"); c.classList.remove("mp-shake"); void c.offsetWidth; c.classList.add("mp-shake"); }
    pinEl.addEventListener("input", function () {
        pinEl.value = pinEl.value.replace(/\D/g, "").slice(0, 3);
        if (pinEl.value.length < 3) return;
        var pin = pinEl.value; pinEl.value = "";
        if (lockMode === "open") {
            hashPin(pin, cover.salt).then(function (h) {
                loadCover();
                if (h === cover.hash) {
                    cover.covered = false; cover.fails = 0; cover.lockUntil = 0; saveCover();
                    hideLock(); renderAll(); toast(T("커버를 열었어요", "Cover opened"));
                } else {
                    cover.fails++;
                    if (cover.fails >= MAX_FAIL) { cover.fails = 0; cover.lockUntil = Date.now() + LOCK_MS; }
                    saveCover(); shake();
                    if (cover.lockUntil > Date.now()) updateWait();
                    else { pinMsg.className = "mp-pin-msg bad"; pinMsg.textContent = T("비밀번호가 달라요 (", "Wrong password (") + cover.fails + "/" + MAX_FAIL + ")"; }
                }
            });
            return;
        }
        if (!firstPin) { firstPin = pin; pinMsg.textContent = ""; paintLock(); return; }
        if (pin !== firstPin) {
            firstPin = ""; paintLock(); shake();
            pinMsg.className = "mp-pin-msg bad"; pinMsg.textContent = T("두 번 입력한 숫자가 달라요. 처음부터 다시 입력해 주세요", "The two entries don't match. Please start again");
            return;
        }
        var salt = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        hashPin(pin, salt).then(function (h) {
            cover.salt = salt; cover.hash = h; cover.fails = 0; cover.lockUntil = 0; cover.covered = true; saveCover();
            showLock("open"); toast(T("비밀번호를 정하고 커버를 씌웠어요", "Password set and cover closed"));
        });
    });
    lockCancel.addEventListener("click", function () { hideLock(); });
    forgotBtn.addEventListener("click", function () {
        if (!window.confirm(T("비밀번호를 초기화하면 할 일과 메모(여러 장 모두)가 지워져요. (다른 사람이 열어 보지 못하게 하려는 거예요)\n지우고 초기화할까요?",
                              "Resetting the password erases all your to-dos and notes (so no one else can open them).\nErase and reset?"))) return;
        try { localStorage.removeItem(MEMO_KEY); localStorage.removeItem(COVER_KEY); localStorage.removeItem(PAGES_KEY); } catch (e) {}
        location.reload();
    });
    coverBtn.addEventListener("click", function () {
        flush(); loadCover();
        if (!cover.hash) { showLock("setup"); return; }
        cover.covered = true; saveCover(); showLock("open");
    });

    /* ---------- 📌 항상 위에 띄우기 (Document Picture-in-Picture) ---------- */
    var pip = null, pipList = null, pipText = null, pipTab = "todo";
    var CAN_PIP = "documentPictureInPicture" in window && !(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);   // 폰·태블릿은 안 돼요
    if (!CAN_PIP) pipBtn.hidden = true;
    var PIP_CSS = [
        "*{box-sizing:border-box}body{margin:0;font-family:'Noto Sans KR','Segoe UI',sans-serif;background:#fff6c4;color:#222;display:flex;flex-direction:column;height:100vh}",
        ".pt{display:flex;gap:4px;padding:6px}.pt button{flex:1;height:28px;border:0;border-radius:8px;font:inherit;font-size:13px;font-weight:700;color:#fff;cursor:pointer;opacity:.55}",
        ".pt .a{background:#0b2a6b}.pt .b{background:#8a1f6b}.pt button.on{opacity:1}",
        ".pa{display:flex;gap:4px;padding:0 6px 6px}.pa input{flex:1;min-width:0;height:30px;border:1px solid #e2cf73;border-radius:8px;padding:0 8px;font:inherit;font-size:13px;background:#fffdf0}",
        ".pa button{height:30px;padding:0 10px;border:0;border-radius:8px;background:#f0b43c;font:inherit;font-weight:700;font-size:13px;cursor:pointer}",
        "ul{list-style:none;margin:0;padding:0 8px;overflow:auto;flex:1;background:repeating-linear-gradient(180deg,transparent 0,transparent 29px,#9cc0e6 29px,#9cc0e6 30px);background-attachment:local}",
        "li{display:flex;align-items:center;gap:8px;height:30px;font-size:14px}li input{width:16px;height:16px;accent-color:#0b2a6b;flex:none}li span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        "li.done span{text-decoration:line-through;color:#8a7d4a}li .mp-ib{display:none}",
        "textarea{flex:1;margin:0 6px 6px;border:1px solid #e2cf73;border-radius:8px;padding:6px 8px;font:inherit;font-size:14px;line-height:1.6;background:#fffdf0;resize:none;outline:none}",
        ".pn{padding:0 8px 4px;font-size:12px;color:#7a6a20;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"
    ].join("");
    function closePip() { if (pip) { try { pip.close(); } catch (e) {} } pip = null; }
    function buildPip() {
        var d = pip.document;
        d.title = T("메모장", "Notes");
        var st = d.createElement("style"); st.textContent = PIP_CSS; d.head.appendChild(st);
        d.body.textContent = "";
        var tabs = d.createElement("div"); tabs.className = "pt";
        var ta = d.createElement("button"); ta.className = "a"; ta.textContent = T("할 일", "To-do");
        var tb = d.createElement("button"); tb.className = "b"; tb.textContent = T("메모", "Note");
        tabs.appendChild(ta); tabs.appendChild(tb); d.body.appendChild(tabs);
        var wrap = d.createElement("div"); wrap.style.cssText = "flex:1;display:flex;flex-direction:column;min-height:0";
        d.body.appendChild(wrap);
        function show() {
            ta.classList.toggle("on", pipTab === "todo"); tb.classList.toggle("on", pipTab === "note");
            wrap.textContent = ""; pipList = null; pipText = null;
            if (pipTab === "todo") {
                var add = d.createElement("div"); add.className = "pa";
                var inp = d.createElement("input"); inp.maxLength = MAX_TODO_LEN; inp.placeholder = T("할 일 입력", "Add a to-do");
                var btn = d.createElement("button"); btn.textContent = T("추가", "Add");
                inp.addEventListener("keydown", onAddKey);
                btn.addEventListener("click", function () { if (addTodo(inp.value)) inp.value = ""; inp.focus(); });
                add.appendChild(inp); add.appendChild(btn); wrap.appendChild(add);
                pipList = d.createElement("ul"); wrap.appendChild(pipList);
                pipList.addEventListener("change", todoChange);
                renderPip();
            } else {
                var nm = d.createElement("div"); nm.className = "pn"; wrap.appendChild(nm);
                pipText = d.createElement("textarea"); wrap.appendChild(pipText);
                pipText.addEventListener("input", function () { textEl.value = pipText.value; setText(pipText.value); paintCount(); renderNotes(); saveSoon(); });
                syncPipText();
            }
        }
        ta.addEventListener("click", function () { pipTab = "todo"; show(); });
        tb.addEventListener("click", function () { pipTab = "note"; show(); });
        show();
    }
    function renderPip() {
        if (!pip || !pipList) return;
        pipList.textContent = "";
        home.todos.forEach(function (t) {
            var li = pip.document.createElement("li"); li.className = "mp-item" + (t.done ? " done" : ""); li.dataset.id = t.id;
            var cb = pip.document.createElement("input"); cb.type = "checkbox"; cb.checked = t.done;
            var sp = pip.document.createElement("span"); sp.textContent = t.text;
            li.appendChild(cb); li.appendChild(sp); pipList.appendChild(li);
        });
        if (pipText) syncPipText();
    }
    function syncPipText() {
        if (!pip || !pipText) return;
        var nm = pip.document.querySelector(".pn");
        if (nm) nm.textContent = "📝 " + noteTitle(pages.cur === "main" ? "main" : findNote(pages.cur));
        if (pip.document.activeElement !== pipText && pipText.value !== textEl.value) pipText.value = textEl.value;
        pipText.maxLength = textEl.maxLength;
    }
    pipBtn.addEventListener("click", function () {
        if (pip) { closePip(); return; }
        documentPictureInPicture.requestWindow({ width: 300, height: 380 }).then(function (w) {
            pip = w;
            w.addEventListener("pagehide", function () { pip = null; pipList = null; pipText = null; pipBtn.classList.remove("on"); });
            pipBtn.classList.add("on");
            buildPip();
        }).catch(function () { toast(T("작은 창을 열지 못했어요", "Couldn't open the mini window")); });
    });

    /* ---------- 다른 창(홈)에서 바뀌면 바로 반영 ---------- */
    window.addEventListener("storage", function (e) {
        if (e.key === MEMO_KEY || e.key === null) {
            loadHome();
            renderTodos();
            if (pages.cur === "main" && document.activeElement !== textEl && textEl.value !== home.memo) textEl.value = home.memo;
            renderNotes(); paintCount(); syncPipText();
        }
        if (e.key === PAGES_KEY) { var cur = pages.cur; loadPages(); if (findNote(cur)) pages.cur = cur; renderNotes(); renderEditor(); }
        if (e.key === COVER_KEY || e.key === null) {
            loadCover();
            if (cover.covered && lockBox.hidden) showLock("open");
            else if (!cover.covered && !lockBox.hidden && lockMode === "open") { hideLock(); renderAll(); }
        }
    });
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });

    /* ---------- 시작 ---------- */
    function renderAll() { renderTodos(); renderNotes(); renderEditor(); }
    loadHome(); loadPages(); loadCover();
    renderAll();
    root.classList.add("ready");
    if (cover.covered) showLock("open");
    /* 홈 "크게 ⤢"에서 메모 탭을 보고 있었으면 메모 칸으로 (#note) */
    if (location.hash === "#note" && pages.cur !== "main") { pages.cur = "main"; renderNotes(); renderEditor(); }
    if (location.hash === "#note" && !cover.covered) setTimeout(function () { try { textEl.focus(); } catch (e) {} }, 50);

    window.__memoPage = { home: home, pages: pages };   // 시험용
})();
