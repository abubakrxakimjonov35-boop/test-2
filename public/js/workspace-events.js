/* ZeppLine · Tadbirlar: taqvim (oy/hafta/kun/ro'yxat), hisoblagich, takrorlar,
   ishtirokchilar, eslatmalar va tadbir suhbati. Ma'lumot: localStorage "zl_events". */
(function () {
  "use strict";
  const WS = window.ZLWS;
  const { wt, h, icon, pad, DAY, HOUR } = WS;
  const S = { view: "month", anchor: WS.startOfDay(Date.now()), sel: WS.startOfDay(Date.now()) };
  const REM = [
    { v: 0, k: "rem0" }, { v: 5, k: "rem5" }, { v: 15, k: "rem15" }, { v: 60, k: "rem60" }, { v: 1440, k: "rem1440" }
  ];
  const REPEATS = [["none", "rep0"], ["daily", "repDaily"], ["weekly", "repWeekly"], ["monthly", "repMonthly"], ["yearly", "repYearly"]];
  const CHAT_MAX = 300;

  /* ---------- Davr hisoblash ---------- */
  function startOfWeek(ts) {
    const d = new Date(WS.startOfDay(ts));
    const diff = (d.getDay() - WS.weekStart() + 7) % 7;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff).getTime();
  }
  function range() {
    if (S.view === "month") {
      const m = new Date(S.anchor);
      const from = startOfWeek(new Date(m.getFullYear(), m.getMonth(), 1).getTime());
      return { from, to: WS.shift(from, "daily", 42) };
    }
    if (S.view === "week") { const from = startOfWeek(S.anchor); return { from, to: WS.shift(from, "daily", 7) }; }
    if (S.view === "day") { const from = WS.startOfDay(S.anchor); return { from, to: WS.shift(from, "daily", 1) }; }
    const from = WS.startOfDay(Date.now());
    return { from, to: WS.shift(from, "daily", 60) };
  }
  const loadEvents = () => (load("zl_events") || []).map(WS.evNorm);
  function occsIn(evs, from, to) {
    return evs.flatMap((ev) => WS.evOccurrences(ev, from, to)).sort((a, b) => a.at - b.at);
  }
  function groupByDay(list) {
    const g = {};
    list.forEach((o) => { (g[WS.dayKey(o.at)] = g[WS.dayKey(o.at)] || []).push(o); });
    return g;
  }

  /* ---------- Kichik elementlar ---------- */
  function avatars(names) {
    const list = (names || []).slice(0, 4);
    if (!list.length) return null;
    return h("div", { class: "ws-avs" },
      list.map((n) => h("span", { class: "ws-av", title: n, style: { background: colorOf(n) }, text: String(n).replace("@", "").charAt(0).toUpperCase() })),
      (names || []).length > 4 ? h("span", { class: "ws-av more", text: "+" + (names.length - 4) }) : null);
  }
  function evItem(o) {
    const time = WS.fmtHM(o.at) + (o.end ? " – " + WS.fmtHM(o.end) : "");
    return h("button", { type: "button", class: "ws-item", style: { "--c": o.ev.color }, onclick: () => openDetail(o) },
      h("span", { class: "ws-item-bar" }),
      h("span", { class: "ws-item-main" },
        h("span", { class: "ws-item-t", text: time }),
        h("span", { class: "ws-item-n", text: o.ev.title }),
        o.ev.location ? h("span", { class: "ws-loc", text: o.ev.location }) : null),
      o.ev.repeat && o.ev.repeat !== "none" ? h("span", { class: "ws-rep", title: wt("evRepeat") }, icon("clock", 13)) : null);
  }
  function countdownNode(at) {
    const future = at > Date.now();
    return h("span", { class: "ws-cd", "data-cd": at, text: future ? WS.cdText(at - Date.now()) : wt("evPast") });
  }

  /* ---------- Qahramon: keyingi tadbir ---------- */
  function heroCard(evs) {
    const next = WS.nextEventOccurrence(Date.now());
    const card = h("section", { class: "ws-hero ws-glass" });
    if (!next) {
      card.append(h("div", { class: "ws-hero-empty" }, icon("clock", 26), h("p", { text: wt("evNone") })));
      return card;
    }
    const live = next.at <= Date.now() && next.end > Date.now();
    card.append(
      h("div", { class: "ws-hero-top" },
        h("span", { class: "ws-kicker", text: live ? wt("evLive") : wt("evNext") }),
        h("span", { class: "ws-pill", text: WS.fmtDT(next.at) })),
      h("h3", { class: "ws-hero-title", text: next.ev.title }),
      h("div", { class: "ws-cd-big", "data-cd": next.at, text: WS.cdText(next.at - Date.now()) }),
      h("div", { class: "ws-hero-foot" },
        avatars(next.ev.participants) || h("span", { class: "ws-muted", text: wt("evParticipants") }),
        h("button", { class: "btn ws-btn-sm", type: "button", onclick: () => openDetail(next) }, wt("evChat"), icon("send", 14))));
    return card;
  }

  /* ---------- Boshqaruv paneli ---------- */
  function toolbar() {
    const views = [["month", "evMonth"], ["week", "evWeek"], ["day", "evDay"], ["agenda", "evAgenda"]];
    const seg = h("div", { class: "ws-seg", role: "tablist" }, views.map(([v, k]) => h("button", {
      type: "button", role: "tab", "aria-selected": S.view === v ? "true" : "false",
      onclick: () => { S.view = v; if (v !== "agenda") S.anchor = S.sel; renderEvents(); }, text: wt(k)
    })));
    const bar = h("div", { class: "ws-toolbar" }, seg);
    if (S.view === "agenda") return bar;
    const { from, to } = range();
    let label;
    if (S.view === "month") label = WS.fmtMonth(S.anchor);
    else if (S.view === "week") label = WS.fmtD(from) + " – " + WS.fmtD(to - DAY);
    else label = WS.fmt(S.anchor, { weekday: "long", day: "numeric", month: "long" });
    const step = (dir) => {
      if (S.view === "month") { const d = new Date(S.anchor); S.anchor = new Date(d.getFullYear(), d.getMonth() + dir, 1).getTime(); }
      else if (S.view === "week") S.anchor = WS.shift(S.anchor, "daily", 7 * dir);
      else S.anchor = WS.shift(S.anchor, "daily", dir);
      renderEvents();
    };
    bar.append(h("div", { class: "ws-nav" },
      h("button", { class: "btn icon", type: "button", "aria-label": "‹", onclick: () => step(-1) }, icon("chevL", 18)),
      h("strong", { class: "ws-period", text: label }),
      h("button", { class: "btn icon", type: "button", "aria-label": "›", onclick: () => step(1) }, icon("chevR", 18)),
      h("button", { class: "btn ws-btn-sm", type: "button", onclick: () => { S.anchor = S.sel = WS.startOfDay(Date.now()); renderEvents(); }, text: wt("today") })));
    return bar;
  }

  /* ---------- Ko'rinishlar ---------- */
  function monthGrid(byDay) {
    const { from } = range();
    const m = new Date(S.anchor).getMonth();
    const todayKey = WS.dayKey(Date.now()), selKey = WS.dayKey(S.sel);
    const wrap = h("div", { class: "ws-month" });
    for (let i = 0; i < 7; i++) wrap.append(h("div", { class: "ws-wd", text: WS.fmt(WS.shift(from, "daily", i), { weekday: "short" }) }));
    for (let i = 0; i < 42; i++) {
      const day = WS.shift(from, "daily", i), k = WS.dayKey(day), list = byDay[k] || [];
      const cls = "ws-day" + (new Date(day).getMonth() !== m ? " out" : "") + (k === todayKey ? " today" : "") + (k === selKey ? " sel" : "");
      wrap.append(h("button", { type: "button", class: cls, onclick: () => { S.sel = WS.startOfDay(day); renderEvents(); } },
        h("span", { class: "ws-dnum", text: String(new Date(day).getDate()) }),
        h("span", { class: "ws-evs" }, list.slice(0, 3).map((o) => h("span", { class: "ws-ev", style: { "--c": o.ev.color } },
          h("i", { class: "ws-dot" }), h("span", { class: "ws-ev-txt", text: o.ev.title })))),
        list.length > 3 ? h("span", { class: "ws-more", text: wt("nMore", { n: list.length - 3 }) }) : null));
    }
    return wrap;
  }
  function weekView(byDay) {
    const { from } = range();
    const todayKey = WS.dayKey(Date.now());
    const wrap = h("div", { class: "ws-week" });
    for (let i = 0; i < 7; i++) {
      const day = WS.shift(from, "daily", i), k = WS.dayKey(day), list = byDay[k] || [];
      wrap.append(h("div", { class: "ws-wcol" + (k === todayKey ? " today" : "") },
        h("div", { class: "ws-wh" }, h("span", { text: WS.fmt(day, { weekday: "short" }) }), h("strong", { text: String(new Date(day).getDate()) })),
        list.length ? list.map(evItem) : h("p", { class: "ws-muted ws-empty-day", text: "·" })));
    }
    return wrap;
  }
  function dayView(byDay) {
    const list = byDay[WS.dayKey(S.anchor)] || [];
    const wrap = h("div", { class: "ws-hours" });
    for (let hr = 0; hr < 24; hr++) {
      const items = list.filter((o) => new Date(o.at).getHours() === hr);
      wrap.append(h("div", { class: "ws-hr" + (items.length ? " has" : "") },
        h("span", { class: "ws-hl", text: pad(hr) + ":00" }),
        h("div", { class: "ws-hc" }, items.map(evItem))));
    }
    return wrap;
  }
  function agendaView(byDay) {
    const keys = Object.keys(byDay).sort();
    if (!keys.length) return h("p", { class: "ws-muted ws-center", text: wt("evAgendaEmpty") });
    const wrap = h("div", { class: "ws-agenda" });
    keys.forEach((k) => {
      const first = byDay[k][0].at;
      wrap.append(h("section", { class: "ws-ag-day" },
        h("h4", { text: WS.fmt(first, { weekday: "long", day: "numeric", month: "long" }) }),
        byDay[k].map((o) => h("div", { class: "ws-ag-row" },
          evItem(o), countdownNode(o.at)))));
    });
    return wrap;
  }
  function selPanel(evs) {
    const list = occsIn(evs, S.sel, WS.shift(S.sel, "daily", 1));
    return h("section", { class: "ws-sel ws-glass" },
      h("div", { class: "ws-sel-h" },
        h("h3", { text: WS.fmt(S.sel, { weekday: "long", day: "numeric", month: "long" }) }),
        h("button", { class: "btn ws-btn-sm btn-p", type: "button", onclick: () => openEditor(null, WS.shift(S.sel, "daily", 0) + 9 * HOUR) }, icon("plus", 14), wt("evAdd"))),
      list.length ? h("div", { class: "ws-sel-list" }, list.map(evItem)) : h("p", { class: "ws-muted", text: wt("evDayEmpty") }));
  }
  function notifyRow() {
    if (!("Notification" in window)) return null;
    if (Notification.permission === "granted") return h("p", { class: "ws-muted ws-notify ok", text: wt("evNotifyOn") });
    if (Notification.permission === "denied") return h("p", { class: "ws-muted ws-notify", text: wt("evNotifyNo") });
    return h("div", { class: "ws-notify" }, h("button", { class: "btn ws-btn-sm", type: "button", onclick: () => {
      Notification.requestPermission().finally(() => renderEvents());
    } }, icon("bell", 14), wt("evNotifyBtn")));
  }

  /* ---------- Asosiy ko'rinish ---------- */
  window.zlNewEvent = () => openEditor(null);
  window.renderEvents = function renderEvents() {
    const p = $("pane");
    p.replaceChildren();
    const evs = loadEvents();
    const head = paneHead(t("zNavEvents"));
    head.append(h("button", { class: "btn btn-p ws-add", type: "button", onclick: () => openEditor(null) }, icon("plus", 16), wt("evAdd")));
    const { from, to } = range();
    const byDay = groupByDay(occsIn(evs, from, to));
    const body = S.view === "month" ? h("div", { class: "ws-glass ws-cal" }, monthGrid(byDay))
      : S.view === "week" ? h("div", { class: "ws-glass ws-cal" }, weekView(byDay))
      : S.view === "day" ? h("div", { class: "ws-glass ws-cal" }, dayView(byDay))
      : agendaView(byDay);
    [head, heroCard(evs), toolbar(), body,
      (S.view === "month" || S.view === "week") ? selPanel(evs) : null, notifyRow()]
      .forEach((node) => { if (node) p.append(node); });
  };

  /* ---------- Tadbir suhbati (qurilmada saqlanadi) ---------- */
  function chatStore() { return load("zl_ev_chat") || {}; }
  function chatMsgs(evId) { return chatStore()[evId] || []; }
  function chatPaint(box, evId) {
    const msgs = chatMsgs(evId);
    box.replaceChildren(...(msgs.length ? msgs.map((m) => {
      const mine = me && m.from === me.username;
      return h("div", { class: "ws-msg" + (mine ? " me" : "") },
        h("small", { text: (mine ? (me.name || me.username) : (m.name || m.from)) + " · " + WS.fmtHM(m.at) }),
        h("span", { class: "ws-bubble", text: m.text }));
    }) : [h("p", { class: "ws-muted", text: wt("evChatNone") })]));
    box.scrollTop = box.scrollHeight;
  }
  function chatSend(evId, text, box) {
    const all = chatStore();
    const list = (all[evId] || []).concat([{ id: rnd(), from: me && me.username, name: me && (me.name || me.username), text, at: Date.now() }]).slice(-CHAT_MAX);
    all[evId] = list;
    save("zl_ev_chat", all);
    chatPaint(box, evId);
  }

  /* ---------- Tafsilotlar oynasi ---------- */
  function openDetail(occ) {
    const ev = occ.ev;
    const kids = [];
    const when = WS.fmt(occ.at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) +
      (occ.end ? " – " + WS.fmtHM(occ.end) : "");
    kids.push(h("div", { class: "ws-detail-band", style: { "--c": ev.color } }));
    kids.push(h("div", { class: "ws-info" },
      h("div", null, h("span", { class: "ws-k", text: wt("evStart") }), h("strong", { text: when })),
      h("div", null, h("span", { class: "ws-k", text: wt("evStartsIn") }), countdownNode(occ.at)),
      ev.location ? h("div", null, h("span", { class: "ws-k", text: wt("evLocation") }), h("strong", { text: ev.location })) : null,
      h("div", null, h("span", { class: "ws-k", text: wt("evRepeat") }), h("strong", { text: wt(REPEATS.find((r) => r[0] === ev.repeat)?.[1] || "rep0") })),
      ev.reminders.length ? h("div", null, h("span", { class: "ws-k", text: wt("evRemind") }),
        h("strong", { text: ev.reminders.map((r) => wt(REM.find((x) => x.v === r)?.k || "rem0")).join(", ") })) : null,
      ev.notes ? h("p", { class: "ws-notes", text: ev.notes }) : null));
    if (ev.repeat !== "none") kids.push(h("p", { class: "ws-hint", text: wt("evRecurNote") }));
    if (ev.participants.length) kids.push(h("div", { class: "ws-people" }, avatars(ev.participants),
      h("span", { class: "ws-muted", text: ev.participants.join(", ") })));
    const feed = h("div", { class: "ws-feed" });
    const input = h("input", { class: "in ws-feed-in", placeholder: wt("evChatPh"), maxlength: 500 });
    const send = () => { const v = input.value.trim(); if (!v) return; chatSend(ev.id, v, feed); input.value = ""; };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } });
    kids.push(h("section", { class: "ws-chat" }, h("h4", { text: wt("evChat") }), feed,
      h("div", { class: "ws-feed-form" }, input, h("button", { class: "btn btn-p ws-btn-sm", type: "button", onclick: send }, icon("send", 15), wt("evSend")))));
    const r = WS.dialog(ev.title, h("div", { class: "ws-detail" }, kids), (close) => [
      h("button", { class: "btn btn-t", type: "button", onclick: () => confirmDelete(ev, close), text: wt("evDelete") }),
      h("button", { class: "btn btn-p", type: "button", onclick: () => { close(); openEditor(ev); }, text: wt("evEdit") })
    ], "ws-wide");
    chatPaint(feed, ev.id);
    return r;
  }

  async function confirmDelete(ev, closeFn) {
    const ok = await WS.confirmDlg(wt("evDeleteAsk"));
    if (!ok) return;
    save("zl_events", (load("zl_events") || []).filter((x) => x.id !== ev.id));
    const all = chatStore(); delete all[ev.id]; save("zl_ev_chat", all);
    if (closeFn) closeFn();
    if (window.zlView === "events") renderEvents();
    toast(wt("delete") + " ✓");
  }

  /* ---------- Tahrirlash oynasi ---------- */
  function openEditor(ev, presetAt) {
    const isEdit = !!ev;
    const base = ev ? WS.evNorm(ev) : WS.evNorm({
      id: null, title: "", at: presetAt || (() => { const d = new Date(); d.setMinutes(0, 0, 0); return d.getTime() + HOUR; })(),
      end: null, location: "", color: ACCENTS[1], repeat: "none", reminders: [15], participants: [], notes: ""
    });
    const title = h("input", { class: "in", maxlength: 120, value: base.title, placeholder: t("zEvPh") });
    const start = h("input", { class: "in", type: "datetime-local", value: WS.toLocalInput(base.at) });
    const end = h("input", { class: "in", type: "datetime-local", value: WS.toLocalInput(base.end) });
    const place = h("input", { class: "in", maxlength: 120, value: base.location });
    const repeat = h("select", { class: "in" }, REPEATS.map(([v, k]) => h("option", { value: v, selected: v === base.repeat, text: wt(k) })));
    let rems = [...base.reminders];
    const remRow = h("div", { class: "ws-toggles" }, REM.map((r) => {
      const cb = h("input", { type: "checkbox", checked: rems.includes(r.v) });
      cb.addEventListener("change", () => { rems = cb.checked ? [...rems, r.v] : rems.filter((x) => x !== r.v); });
      return h("label", { class: "ws-toggle" }, cb, h("span", { text: wt(r.k) }));
    }));
    let parts = [...base.participants];
    const partInput = WS.chipInput(parts, wt("evPartPh"), (v) => { parts = v; });
    let color = base.color;
    const swatches = h("div", { class: "ws-swatches" }, ACCENTS.map((c) => h("button", {
      type: "button", class: "ws-sw", "aria-pressed": color === c ? "true" : "false", style: { background: c, "--c": c },
      "aria-label": c, onclick: (e) => { color = c; e.currentTarget.parentNode.querySelectorAll(".ws-sw").forEach((b) => b.setAttribute("aria-pressed", b.getAttribute("aria-label") === c ? "true" : "false")); }
    })));
    const notes = h("textarea", { class: "in", rows: 3, maxlength: 1000, placeholder: wt("evNotes") }, base.notes);
    const err = h("p", { class: "err", role: "alert" });
    const field = (label, control) => h("label", { class: "f" }, h("span", { text: label }), control);

    const body = h("form", { class: "ws-form", novalidate: true, onsubmit: (e) => e.preventDefault() },
      field(t("zEvPh"), title),
      h("div", { class: "ws-row2" }, field(wt("evStart"), start), field(wt("evEnd"), end)),
      h("div", { class: "ws-row2" }, field(wt("evLocation"), place), field(wt("evRepeat"), repeat)),
      h("div", { class: "f" }, h("span", { text: wt("evRemind") }), remRow),
      h("div", { class: "f" }, h("span", { text: wt("evParticipants") }), partInput.node),
      h("div", { class: "f" }, h("span", { text: wt("evColor") }), swatches),
      field(wt("evNotes"), notes),
      err);

    const save_ = (close) => {
      const tt = title.value.trim();
      const at = WS.fromLocalInput(start.value);
      const en = WS.fromLocalInput(end.value);
      if (!tt) { err.textContent = wt("evTitleReq"); title.focus(); return; }
      if (!at) { err.textContent = wt("evDateReq"); start.focus(); return; }
      if (en !== null && en <= at) { err.textContent = wt("evEndBad"); end.focus(); return; }
      const obj = {
        id: isEdit ? ev.id : rnd(), title: tt, at, end: en, location: place.value.trim(), color,
        repeat: repeat.value, reminders: [...rems].sort((a, b) => a - b), participants: partInput.get(), notes: notes.value.trim()
      };
      const list = load("zl_events") || [];
      const idx = isEdit ? list.findIndex((x) => x.id === ev.id) : -1;
      if (idx >= 0) list[idx] = obj; else list.push(obj);
      save("zl_events", list);
      S.sel = WS.startOfDay(at); S.anchor = S.sel;
      close();
      if (window.zlView === "events") renderEvents();
      toast(wt("evSave") + " ✓");
    };
    WS.dialog(isEdit ? wt("evEdit") : wt("evAdd"), body, (close) => {
      const list = [];
      if (isEdit) list.push(h("button", { class: "btn btn-t ws-danger", type: "button", onclick: () => confirmDelete(ev, close), text: wt("delete") }));
      list.push(h("button", { class: "btn btn-t", type: "button", onclick: close, text: wt("cancel") }));
      list.push(h("button", { class: "btn btn-p", type: "button", onclick: () => save_(close), text: wt("evSave") }));
      return list;
    }, "ws-wide");
  }
})();
