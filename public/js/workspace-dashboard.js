/* ZeppLine · Bosh sahifa: tezkor amallar, Tadbirlar / Vazifalar / Eslatmalar vidjetlari
   va yon panelning yangi ulanishlari (QR Connect, Sozlamalar, Profil, Ctrl+K).
   Ma'lumot faqat o'qiladi: localStorage "zl_events", "zl_tasks", "zl_notes".
   Mavjud funksiyalar o'zgarmagan. */
(function () {
  "use strict";
  const WS = window.ZLWS;
  if (!WS) return;
  const { wt, evNorm, evOccurrences, taskNorm, STATUS_COLOR, PRIO_COLOR, fmtDT, htmlToText, MIN, HOUR, DAY } = WS;
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  /* ---------- Ikonkalar (mavjud uslubda, stroke) ---------- */
  const PATHS = {
    ev: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    task: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    note: '<path d="M5 3h10l4 4v14H5z"/><path d="M9 12h6M9 16h6"/>',
    chat: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function icon(name) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = PATHS[name] || "";
    return s;
  }

  /* ---------- Yordamchilar ---------- */
  const cdText = (at, end, now) => {
    if (at <= now && end >= now) return wt("evLive");
    const diff = at - now;
    const d = Math.floor(diff / DAY);
    const h = Math.floor((diff % DAY) / HOUR);
    const m = Math.floor((diff % HOUR) / MIN);
    const s = Math.floor((diff % MIN) / 1000);
    if (d > 0) return wt("cdDH", { d, h });
    if (h > 0) return wt("cdHM", { h, m });
    return wt("cdMS", { m, s });
  };
  function focusTaskInput() {
    const ph = t("zTaskPh");
    const inp = [...document.querySelectorAll("#pane input")].find((i) => i.placeholder === ph);
    if (inp) inp.focus();
  }

  /* ---------- Bosh sahifa qismlari ---------- */
  function heroEl() {
    const name = (($("mName") && $("mName").textContent) || "").trim().split(/\s+/)[0] || "";
    const hero = mk("header", "dash-hero");
    const back = mk("button", "btn icon pane-back", "‹");
    back.type = "button";
    back.setAttribute("aria-label", "Back");
    back.onclick = () => $("app").classList.remove("has-chat");
    const txt = mk("div", "dash-hero-txt");
    txt.append(mk("h2", null, name ? t("dGreet", { n: name }) : t("dHello")), mk("p", "dash-sub", t("dSub")));
    const date = mk("span", "ws-pill dash-date", new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }));
    hero.append(back, txt, date);
    return hero;
  }

  function actionsEl() {
    const row = mk("div", "dash-actions");
    const acts = [
      ["ev", "dActEv", () => { openView("events"); if (window.zlNewEvent) window.zlNewEvent(); }],
      ["task", "dActTask", () => { openView("tasks"); focusTaskInput(); }],
      ["note", "dActNote", () => { openView("notes"); if (window.zlNewNote) window.zlNewNote(); }],
      ["chat", "dActChat", () => openPick("direct")]
    ];
    for (const [ic, key, fn] of acts) {
      const b = mk("button", "dash-act");
      b.type = "button";
      const ib = mk("span", "dash-ico");
      ib.append(icon(ic));
      b.append(ib, mk("span", null, t(key)));
      b.onclick = fn;
      row.append(b);
    }
    return row;
  }

  function cardEl(ic, title, view) {
    const box = mk("section", "dash-card ws-glass");
    const head = mk("div", "dash-card-head");
    const h = mk("h3");
    h.append(icon(ic), mk("span", null, title));
    const more = mk("button", "dash-more", t("dViewAll"));
    more.type = "button";
    more.onclick = () => openView(view);
    head.append(h, more);
    const body = mk("div", "dash-list");
    box.append(head, body);
    return { box, body };
  }

  function fillEvents(body, now) {
    const evs = (load("zl_events") || []).map(evNorm);
    const occs = evs
      .flatMap((ev) => evOccurrences(ev, now, now + 60 * DAY))
      .filter((o) => o.end >= now)
      .sort((a, b) => a.at - b.at)
      .slice(0, 3);
    if (!occs.length) { body.append(mk("p", "dash-empty", wt("evNone"))); return; }
    for (const o of occs) {
      const row = mk("button", "dash-row");
      row.type = "button";
      const d = new Date(o.at);
      const tile = mk("span", "dash-date-tile");
      tile.append(mk("b", null, String(d.getDate())), mk("small", null, d.toLocaleString([], { month: "short" })));
      const info = mk("div", "dash-row-info");
      info.append(mk("strong", null, o.ev.title || "—"), mk("small", null, fmtDT(o.at)));
      row.append(tile, info, mk("span", "dash-chip", cdText(o.at, o.end, now)));
      row.onclick = () => openView("events");
      body.append(row);
    }
  }

  function fillTasks(body) {
    const all = (load("zl_tasks") || []).map(taskNorm);
    const done = all.filter((x) => x.done).length;
    if (all.length) {
      const pct = Math.round((done / all.length) * 100);
      const prog = mk("div", "dash-prog");
      const top = mk("div", "dash-prog-top");
      top.append(mk("span", null, wt("tkDone")), mk("span", null, wt("tkCount", { d: done, t: all.length })));
      const bar = mk("div", "ws-bar");
      const fill = mk("i");
      fill.style.width = pct + "%";
      bar.append(fill);
      prog.append(top, bar);
      body.append(prog);
    }
    const RANK = { high: 0, medium: 1, low: 2, none: 3 };
    const open = all
      .filter((x) => !x.done)
      .sort((a, b) => ((a.due ?? Infinity) - (b.due ?? Infinity)) || ((RANK[a.priority] ?? 3) - (RANK[b.priority] ?? 3)))
      .slice(0, 4);
    if (!open.length) {
      body.append(mk("p", "dash-empty", all.length ? t("dAllDone") : t("dNoTasks")));
      return;
    }
    for (const x of open) {
      const row = mk("button", "dash-row");
      row.type = "button";
      const dot = mk("span", "dash-dot");
      dot.style.background = STATUS_COLOR[x.status] || "#94a3b8";
      const info = mk("div", "dash-row-info");
      info.append(mk("strong", null, x.text || "—"), mk("small", null, x.due ? fmtDT(x.due) : wt("tkNoDue")));
      row.append(dot, info);
      if (x.priority && x.priority !== "none") {
        const chip = mk("span", "dash-chip", wt("prio_" + x.priority));
        chip.style.color = PRIO_COLOR[x.priority] || "";
        row.append(chip);
      }
      row.onclick = () => openView("tasks");
      body.append(row);
    }
  }

  function fillNotes(body) {
    const notes = (load("zl_notes") || []).map((n) => {
      const text = typeof n.html === "string" ? htmlToText(n.html) : String(n.text || "");
      const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
      return {
        title: n.title || lines[0] || wt("nTitle"),
        snippet: (n.title ? lines[0] : lines[1]) || "",
        at: n.updatedAt || n.at || 0,
        pinned: !!n.pinned
      };
    });
    notes.sort((a, b) => (b.pinned - a.pinned) || (b.at - a.at));
    const top = notes.slice(0, 3);
    if (!top.length) { body.append(mk("p", "dash-empty", wt("nEmpty"))); return; }
    for (const n of top) {
      const row = mk("button", "dash-row");
      row.type = "button";
      const info = mk("div", "dash-row-info");
      info.append(mk("strong", null, n.title), mk("small", null, n.snippet.slice(0, 90) || new Date(n.at).toLocaleDateString([], { month: "short", day: "numeric" })));
      row.append(info);
      if (n.pinned) row.append(mk("span", "dash-chip", "📌"));
      row.onclick = () => openView("notes");
      body.append(row);
    }
  }

  function renderDash() {
    const root = $("dash");
    if (!root) return;
    const now = Date.now();
    const ev = cardEl("ev", t("dUpcoming"), "events");
    const tk = cardEl("task", t("dTasksT"), "tasks");
    const nt = cardEl("note", t("dNotesT"), "notes");
    fillEvents(ev.body, now);
    fillTasks(tk.body);
    fillNotes(nt.body);
    const grid = mk("div", "dash-grid");
    grid.append(ev.box, tk.box, nt.box);
    root.replaceChildren(heroEl(), actionsEl(), grid);
  }

  /* ---------- Yon panel ulanishlari ---------- */
  function wire() {
    const qr = $("qrCard");
    if (qr) qr.onclick = () => openView("connect");

    [$("mAv"), $("meInfo")].forEach((n) => {
      if (!n) return;
      n.onclick = () => openProfile();
      n.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openProfile(); } };
    });

    const gear = $("meSettings");
    if (gear) gear.onclick = () => openPrefs();

    const kbd = $("kbdHint");
    if (kbd) kbd.textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

    /* Ctrl+K / ⌘K: global qidiruvga o'tish; Esc: qidiruvni tozalash */
    document.addEventListener("keydown", (e) => {
      const q = $("q");
      if (!q) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        if ($("app").hidden) return;
        e.preventDefault();
        q.focus();
        q.select();
        return;
      }
      if (e.key === "Escape" && document.activeElement === q && q.value) {
        q.value = "";
        q.dispatchEvent(new Event("input"));
      }
    });

    /* Boshqa qurilma / oynadagi o'zgarishlar bosh sahifada darhol ko'rinadi */
    window.addEventListener("storage", (e) => {
      if (["zl_events", "zl_tasks", "zl_notes"].includes(e.key)) renderDash();
    });
    /* Hisoblagichlar (qolgan vaqt) uchun bosh sahifa ochiq bo'lganda yangilanadi */
    setInterval(() => { const em = $("empty"); if (em && !em.hidden) renderDash(); }, 30000);

    window.zlRenderDash = renderDash;
    renderDash();
  }

  wire();
})();
