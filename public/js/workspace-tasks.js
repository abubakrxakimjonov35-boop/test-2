/* ZeppLine · Vazifalar: Kanban doska (sudrab-tashlash), ro'yxat, subtasklar, ustuvorlik,
   muddatlar, mas'ullar va progress. Ma'lumot: localStorage "zl_tasks" (eski format mos). */
(function () {
  "use strict";
  const WS = window.ZLWS;
  const { wt, h, icon, taskNorm, taskProgress, PRIO_COLOR, STATUS_COLOR, STATUS_ORDER, DAY } = WS;
  const PREF_KEY = "zl_ws_prefs";
  const readPrefs = () => load(PREF_KEY) || {};
  const writePrefs = (p) => save(PREF_KEY, Object.assign(readPrefs(), p));
  const T = { q: "", view: readPrefs().tasksView || "board", f: Object.assign({ mine: false, high: false, week: false }, readPrefs().tf || {}) };
  const PRIOS = ["high", "medium", "low", "none"];
  let drag = null;
  let suppressClick = false;

  const rawTasks = () => load("zl_tasks") || [];
  const allNorm = () => rawTasks().map(taskNorm);

  function matches(tk) {
    const now = Date.now();
    if (T.q) {
      const q = T.q.toLowerCase();
      if (!tk.text.toLowerCase().includes(q) && !tk.assignees.some((a) => String(a).toLowerCase().includes(q))) return false;
    }
    if (T.f.mine && !tk.assignees.some(WS.isMine)) return false;
    if (T.f.high && tk.priority !== "high") return false;
    if (T.f.week && !(tk.due && tk.due <= now + 7 * DAY && !tk.done)) return false;
    return true;
  }

  /* ---------- Mutatsiyalar ---------- */
  function patchTask(id, patch) {
    const list = rawTasks();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const next = Object.assign({}, list[i], patch);
    if ("status" in patch) next.done = patch.status === "done";
    list[i] = next;
    save("zl_tasks", list);
  }
  function moveTo(id, status, beforeId) {
    const list = rawTasks();
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const [item] = list.splice(idx, 1);
    item.status = status; item.done = status === "done";
    if (beforeId) {
      const bi = list.findIndex((x) => x.id === beforeId);
      list.splice(bi >= 0 ? bi : list.length, 0, item);
    } else {
      let last = -1;
      list.forEach((x, i) => { if (taskNorm(x).status === status) last = i; });
      list.splice(last >= 0 ? last + 1 : list.length, 0, item);
    }
    save("zl_tasks", list);
  }
  function toggleDone(id, checked) {
    const cur = taskNorm(rawTasks().find((x) => x.id === id) || {});
    const status = checked ? "done" : (cur.status === "done" ? "todo" : cur.status);
    patchTask(id, { status });
  }
  function removeTask(id) { save("zl_tasks", rawTasks().filter((x) => x.id !== id)); }

  /* ---------- Statistika ---------- */
  function statsRow(all) {
    const now = Date.now();
    const total = all.length, done = all.filter((t) => t.done).length;
    const overdue = all.filter((t) => t.due && t.due < now && !t.done).length;
    const doing = all.filter((t) => t.status === "doing").length;
    const rate = total ? Math.round((done / total) * 100) : 0;
    const card = (label, value, extra, color) => h("div", { class: "ws-stat ws-glass" },
      h("span", { class: "ws-stat-l", text: label }),
      h("strong", { class: "ws-stat-v", style: color ? { color } : null, text: value }),
      extra);
    return h("div", { class: "ws-stats" },
      card(wt("tkTotal"), String(total)),
      card(wt("tkDone"), rate + "%", h("div", { class: "ws-bar ws-bar-lg" }, h("i", { style: { width: rate + "%" } })), "#10b981"),
      card(wt("tkOverdue"), String(overdue), null, overdue ? "#f43f5e" : null),
      card(wt("tkDoing"), String(doing), null, STATUS_COLOR.doing));
  }

  /* ---------- Kartochka ---------- */
  function dueChip(tk) {
    if (!tk.due) return null;
    const overdue = tk.due < Date.now() && !tk.done;
    return h("span", { class: "ws-due" + (overdue ? " late" : ""), text: (overdue ? wt("tkOverdueTag") + " · " : "") + WS.fmtDT(tk.due) });
  }
  function avatarsOf(names) {
    if (!names.length) return null;
    return h("div", { class: "ws-avs" }, names.slice(0, 3).map((n) => h("span", { class: "ws-av sm", title: n, style: { background: colorOf(n) }, text: String(n).replace("@", "").charAt(0).toUpperCase() })),
      names.length > 3 ? h("span", { class: "ws-av sm more", text: "+" + (names.length - 3) }) : null);
  }
  function progressBar(tk) {
    const p = taskProgress(tk);
    return h("div", { class: "ws-progress" }, h("div", { class: "ws-bar" }, h("i", { style: { width: p + "%", background: PRIO_COLOR[tk.priority] === PRIO_COLOR.none ? STATUS_COLOR[tk.status] : PRIO_COLOR[tk.priority] } })),
      h("small", { text: p + "%" }));
  }
  function card(tk) {
    const subDone = tk.subtasks.filter((s) => s.done).length;
    const el = h("article", { class: "ws-card" + (tk.done ? " is-done" : ""), "data-id": tk.id, style: { "--p": PRIO_COLOR[tk.priority] } },
      h("div", { class: "ws-card-top" },
        h("button", { class: "ws-grip", type: "button", "aria-label": wt("tkDrop"), title: wt("tkDrop"), onpointerdown: (e) => startDrag(e, tk, el) }, icon("grip", 16)),
        tk.priority !== "none" ? h("span", { class: "ws-prio", style: { color: PRIO_COLOR[tk.priority] } }, icon("flag", 13), wt("prio_" + tk.priority)) : null),
      h("button", { class: "ws-card-title", type: "button", onclick: () => { if (!suppressClick) openDetail(tk); }, text: tk.text }),
      tk.subtasks.length ? h("span", { class: "ws-sub-count", text: "☑ " + wt("tkCount", { d: subDone, t: tk.subtasks.length }) }) : null,
      progressBar(tk),
      h("div", { class: "ws-card-foot" }, dueChip(tk), avatarsOf(tk.assignees)));
    return el;
  }

  /* ---------- Kanban doska ---------- */
  function board(all) {
    const visible = all.filter(matches);
    const cols = STATUS_ORDER.map((st) => {
      const items = visible.filter((t) => t.status === st);
      const body = h("div", { class: "ws-col-body" }, items.length ? items.map(card) : h("p", { class: "ws-empty-col", text: wt("tkEmptyCol") }));
      return h("section", { class: "ws-col", "data-status": st, style: { "--c": STATUS_COLOR[st] } },
        h("header", { class: "ws-col-h" },
          h("i", { class: "ws-col-dot" }), h("strong", { text: wt("st_" + st) }),
          h("span", { class: "ws-count", text: String(items.length) })),
        body);
    });
    return h("div", { class: "ws-board" }, cols);
  }

  /* ---------- Sudrab-tashlash (pointer hodisalari: sichqoncha va sensor) ---------- */
  function startDrag(e, tk, cardEl) {
    if (e.button !== undefined && e.button !== 0) return;
    const r = cardEl.getBoundingClientRect();
    const ghost = cardEl.cloneNode(true);
    ghost.classList.add("ws-ghost");
    ghost.style.width = r.width + "px";
    ghost.style.transform = `translate(${r.left}px, ${r.top}px)`;
    document.body.append(ghost);
    const slot = h("div", { class: "ws-slot", text: wt("tkDrop") });
    drag = { id: tk.id, el: cardEl, ghost, slot, offX: e.clientX - r.left, offY: e.clientY - r.top, sx: e.clientX, sy: e.clientY, moved: false, target: null };
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", onDragEnd);
    window.addEventListener("pointercancel", onDragEnd);
  }
  function onDragMove(e) {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      drag.el.classList.add("dragging");
      document.body.classList.add("ws-dragging");
    }
    e.preventDefault();
    drag.ghost.style.transform = `translate(${e.clientX - drag.offX}px, ${e.clientY - drag.offY}px)`;
    drag.ghost.style.display = "none";
    const under = document.elementFromPoint(e.clientX, e.clientY);
    drag.ghost.style.display = "";
    const col = under && under.closest(".ws-col");
    document.querySelectorAll(".ws-col.over").forEach((c) => { if (c !== col) c.classList.remove("over"); });
    if (!col) { drag.slot.remove(); drag.target = null; return; }
    col.classList.add("over");
    const body = col.querySelector(".ws-col-body");
    const cards = [...body.querySelectorAll(".ws-card:not(.dragging)")];
    let idx = cards.length;
    for (let i = 0; i < cards.length; i++) {
      const rr = cards[i].getBoundingClientRect();
      if (e.clientY < rr.top + rr.height / 2) { idx = i; break; }
    }
    drag.target = { status: col.dataset.status, before: cards[idx] ? cards[idx].dataset.id : null };
    const ref = cards[idx] || null;
    if (drag.slot.parentNode !== body || drag.slot.nextSibling !== ref) body.insertBefore(drag.slot, ref);
  }
  function onDragEnd() {
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", onDragEnd);
    window.removeEventListener("pointercancel", onDragEnd);
    const d = drag;
    drag = null;
    if (!d) return;
    document.body.classList.remove("ws-dragging");
    d.ghost.remove();
    d.slot.remove();
    d.el.classList.remove("dragging");
    document.querySelectorAll(".ws-col.over").forEach((c) => c.classList.remove("over"));
    if (!d.moved) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 250);
    if (d.target) moveTo(d.id, d.target.status, d.target.before);
    renderTasks();
  }

  /* ---------- Ro'yxat ko'rinishi ---------- */
  function listView(all) {
    const visible = all.filter(matches);
    if (!visible.length) return h("p", { class: "ws-muted ws-center", text: all.length ? wt("tkNoResults") : t("zEmpty") });
    return h("div", { class: "ws-list" }, visible.map((tk) => h("div", { class: "ws-row" + (tk.done ? " is-done" : ""), style: { "--p": PRIO_COLOR[tk.priority] } },
      h("input", { type: "checkbox", checked: tk.done, "aria-label": tk.text, onchange: (e) => { toggleDone(tk.id, e.target.checked); renderTasks(); } }),
      h("button", { class: "ws-row-title", type: "button", onclick: () => openDetail(tk) },
        h("strong", { text: tk.text }),
        h("span", { class: "ws-row-meta" }, tk.priority !== "none" ? h("span", { class: "ws-prio", style: { color: PRIO_COLOR[tk.priority] } }, wt("prio_" + tk.priority)) : null,
          dueChip(tk), tk.subtasks.length ? h("span", { text: "☑ " + wt("tkCount", { d: tk.subtasks.filter((s) => s.done).length, t: tk.subtasks.length }) }) : null)),
      h("div", { class: "ws-row-r" }, progressBar(tk), avatarsOf(tk.assignees)),
      h("select", { class: "in ws-status-sel", "aria-label": wt("tkStatus"), onchange: (e) => { patchTask(tk.id, { status: e.target.value }); renderTasks(); } },
        STATUS_ORDER.map((st) => h("option", { value: st, selected: st === tk.status, text: wt("st_" + st) }))),
      h("button", { class: "x", type: "button", "aria-label": wt("delete"), onclick: async () => { if (await WS.confirmDlg(wt("tkDeleteAsk"))) { removeTask(tk.id); renderTasks(); } } }, icon("trash", 16)))));
  }

  /* ---------- Tahrirlash oynasi ---------- */
  function openDetail(tk0) {
    const cur = rawTasks().find((x) => x.id === tk0.id);
    if (!cur) return;
    const d = taskNorm(cur);
    const draft = { text: d.text, status: d.status, priority: d.priority, due: d.due, assignees: [...d.assignees], subtasks: d.subtasks.map((s) => Object.assign({}, s)) };
    const text = h("input", { class: "in", maxlength: 200, value: draft.text });
    const status = h("select", { class: "in" }, STATUS_ORDER.map((st) => h("option", { value: st, selected: st === draft.status, text: wt("st_" + st) })));
    const prio = h("select", { class: "in" }, PRIOS.map((p) => h("option", { value: p, selected: p === draft.priority, text: wt("prio_" + p) })));
    const due = h("input", { class: "in", type: "datetime-local", value: WS.toLocalInput(draft.due) });
    const clearDue = h("button", { class: "btn ws-btn-sm btn-t", type: "button", text: wt("tkNoDue"), onclick: () => { due.value = ""; } });
    const assign = WS.chipInput(draft.assignees, wt("tkAssignPh"), (v) => { draft.assignees = v; });
    const subList = h("div", { class: "ws-subs" });
    const paintSubs = () => {
      subList.replaceChildren(...draft.subtasks.map((s, i) => h("div", { class: "ws-sub" + (s.done ? " is-done" : "") },
        h("input", { type: "checkbox", checked: s.done, onchange: (e) => { draft.subtasks[i] = Object.assign({}, s, { done: e.target.checked }); paintSubs(); paintProgress(); } }),
        h("span", { text: s.text }),
        h("button", { class: "x", type: "button", "aria-label": wt("delete"), onclick: () => { draft.subtasks.splice(i, 1); paintSubs(); paintProgress(); } }, icon("x", 14)))));
    };
    const subIn = h("input", { class: "in", maxlength: 160, placeholder: wt("tkSubPh") });
    subIn.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const v = subIn.value.trim();
      if (!v) return;
      draft.subtasks.push({ id: rnd(), text: v, done: false });
      subIn.value = "";
      paintSubs(); paintProgress();
    });
    const progWrap = h("div", { class: "ws-prog-wrap" });
    const paintProgress = () => {
      const p = draft.subtasks.length
        ? Math.round((draft.subtasks.filter((s) => s.done).length / draft.subtasks.length) * 100)
        : ({ todo: 0, doing: 40, review: 80, done: 100 }[draft.status] || 0);
      progWrap.replaceChildren(h("div", { class: "ws-bar ws-bar-lg" }, h("i", { style: { width: p + "%" } })), h("small", { text: wt("tkProgress") + ": " + p + "%" }));
    };
    status.addEventListener("change", () => { draft.status = status.value; paintProgress(); });
    paintSubs(); paintProgress();
    const field = (label, control) => h("label", { class: "f" }, h("span", { text: label }), control);
    const body = h("form", { class: "ws-form", novalidate: true, onsubmit: (e) => e.preventDefault() },
      field(wt("tkEdit"), text),
      h("div", { class: "ws-row2" }, field(wt("tkStatus"), status), field(wt("tkPriority"), prio)),
      h("div", { class: "ws-row2" }, field(wt("tkDue"), due), h("div", { class: "f" }, h("span", { text: " " }), clearDue)),
      h("div", { class: "f" }, h("span", { text: wt("tkAssignees") }), assign.node),
      h("div", { class: "f" }, h("span", { text: wt("tkSubtasks") }), subList, subIn),
      progWrap);
    const err = h("p", { class: "err", role: "alert" });
    body.append(err);
    WS.dialog(wt("tkEdit"), body, (close) => [
      h("button", { class: "btn btn-t ws-danger", type: "button", text: wt("delete"), onclick: async () => {
        if (await WS.confirmDlg(wt("tkDeleteAsk"))) { removeTask(d.id); close(); renderTasks(); }
      } }),
      h("button", { class: "btn btn-t", type: "button", text: wt("tkCancel"), onclick: close }),
      h("button", { class: "btn btn-p", type: "button", text: wt("tkSave"), onclick: () => {
        const tt = text.value.trim();
        if (!tt) { err.textContent = wt("evTitleReq"); text.focus(); return; }
        patchTask(d.id, {
          text: tt, status: status.value, priority: prio.value, due: WS.fromLocalInput(due.value),
          assignees: assign.get(), subtasks: draft.subtasks
        });
        close(); renderTasks();
      } })
    ], "ws-wide");
  }

  /* ---------- Asosiy ko'rinish ---------- */
  let bodyEl = null;
  function paintBody(all) {
    if (!bodyEl) return;
    bodyEl.replaceChildren(
      T.view === "board" ? board(all) : listView(all));
  }
  window.renderTasks = function renderTasks() {
    const p = $("pane");
    p.replaceChildren();
    const all = allNorm();
    const head = paneHead(t("zNavTasks"));
    const quick = h("form", { class: "ws-quick", onsubmit: (e) => {
      e.preventDefault();
      const v = qIn.value.trim();
      if (!v) return;
      const list = rawTasks();
      list.unshift({ id: rnd(), text: v.slice(0, 200), status: "todo", done: false, priority: qPr.value, due: null, assignees: [], subtasks: [] });
      save("zl_tasks", list);
      renderTasks();
    } });
    const qIn = h("input", { class: "in", maxlength: 200, placeholder: t("zTaskPh") });
    const qPr = h("select", { class: "in ws-q-prio", "aria-label": wt("tkPriority") }, PRIOS.map((x) => h("option", { value: x, text: wt("prio_" + x) })));
    quick.append(qIn, qPr, h("button", { class: "btn btn-p", type: "submit", "aria-label": wt("tkAdd") }, icon("plus", 16)));
    const search = h("input", { class: "in ws-search", type: "search", placeholder: wt("tkSearch"), value: T.q,
      oninput: (e) => { T.q = e.target.value; paintBody(allNorm()); } });
    const views = h("div", { class: "ws-seg" }, [["board", "tkBoard", "board"], ["list", "tkList", "list"]].map(([v, k, ic]) => h("button", {
      type: "button", role: "tab", "aria-selected": T.view === v ? "true" : "false",
      onclick: () => { T.view = v; writePrefs({ tasksView: v }); renderTasks(); } }, icon(ic, 15), wt(k))));
    const chip = (key, label) => h("button", { type: "button", class: "ws-chip-f" + (T.f[key] ? " on" : ""), "aria-pressed": T.f[key] ? "true" : "false",
      onclick: () => { T.f[key] = !T.f[key]; writePrefs({ tf: T.f }); renderTasks(); } }, label);
    const filters = h("div", { class: "ws-filters" }, chip("mine", wt("tkMine")), chip("high", wt("tkHigh")), chip("week", wt("tkWeek")));
    bodyEl = h("div", { class: "ws-task-body" });
    p.append(head, quick, statsRow(all), h("div", { class: "ws-toolbar" }, h("label", { class: "ws-search-wrap" }, icon("search", 16), search), views), filters, bodyEl);
    paintBody(all);
  };
})();
