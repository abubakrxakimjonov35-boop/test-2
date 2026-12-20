/* ZeppLine · Eslatmalar: boy matn muharriri, papkalar, teglar, mahkamlash, chek-ro'yxatlar,
   biriktirmalar, ovozli yozuvlar va shablonlar. Ma'lumot: localStorage "zl_notes" (eski format mos);
   fayllar IndexedDB'da saqlanadi. */
(function () {
  "use strict";
  const WS = window.ZLWS;
  const { wt, h, icon, sanitize, textToHtml, htmlToText, esc } = WS;
  const FOLDERS_KEY = "zl_note_folders";
  const MAX_FILE = 15 * 1024 * 1024;
  const N = { sel: null, q: "", tag: null, folder: null, urls: [], rec: null };
  let saveTimer = null;
  let listEl = null, editorEl = null, navEl = null, saveStatus = null;

  const rawNotes = () => load("zl_notes") || [];
  function noteNorm(x) {
    const html = typeof x.html === "string" ? x.html : textToHtml(x.text);
    return {
      id: x.id, text: x.text || "", at: x.at || Date.now(), updatedAt: x.updatedAt || x.at || Date.now(),
      html, title: x.title || "", folder: x.folder || "", tags: Array.isArray(x.tags) ? x.tags : [],
      pinned: !!x.pinned, attachments: Array.isArray(x.attachments) ? x.attachments : [], voice: Array.isArray(x.voice) ? x.voice : []
    };
  }
  const allNotes = () => rawNotes().map(noteNorm);
  const folders = () => load(FOLDERS_KEY) || [];
  function patchNote(id, patch) {
    const list = rawNotes();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return null;
    list[i] = Object.assign({}, list[i], patch, { updatedAt: Date.now() });
    save("zl_notes", list);
    return list[i];
  }
  function titleOf(n) {
    if (n.title) return n.title;
    const first = htmlToText(n.html).split("\n").find((l) => l.trim());
    return first ? first.trim().slice(0, 60) : wt("nTitle");
  }
  function previewOf(n) {
    const lines = htmlToText(n.html).split("\n").map((l) => l.trim()).filter(Boolean);
    return (n.title ? lines : lines.slice(1)).join(" ").slice(0, 110);
  }
  function visibleNotes() {
    const q = N.q.trim().toLowerCase();
    return allNotes()
      .filter((n) => {
        if (N.folder === "__pinned__" && !n.pinned) return false;
        if (N.folder === "__none__" && n.folder) return false;
        if (N.folder && N.folder !== "__pinned__" && N.folder !== "__none__" && n.folder !== N.folder) return false;
        if (N.tag && !n.tags.includes(N.tag)) return false;
        if (q && !(titleOf(n) + " " + htmlToText(n.html)).toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt));
  }

  /* ---------- Shablonlar ---------- */
  const ck = (txt) => `<div class="ck"><input type="checkbox"><span>${esc(txt || "")}</span></div>`;
  const li = (txt) => `<li>${esc(txt || "")}</li>`;
  function templateHtml(kind) {
    const date = esc(WS.fmtD(Date.now()));
    if (kind === "meeting") return `<h2>${esc(wt("nTplMeeting"))}</h2><div>${esc(wt("nDate"))}: ${date}</div><h3>${esc(wt("tkAssignees"))}</h3><ul>${li("")}</ul><h3>${esc(wt("nDiscuss"))}</h3><div><br></div><h3>${esc(wt("nNext"))}</h3>${ck("")}`;
    if (kind === "todo") return `<h2>${esc(wt("nTplTodo"))}</h2>${ck("")}${ck("")}${ck("")}`;
    if (kind === "journal") return `<h2>${esc(wt("nTplJournal"))} · ${date}</h2><h3>${esc(wt("nWhat"))}</h3><div><br></div><h3>${esc(wt("nGrate"))}</h3><div><br></div><h3>${esc(wt("nTomorrow"))}</h3>${ck("")}`;
    if (kind === "brief") return `<h2>${esc(wt("nTplBrief"))}</h2><h3>${esc(wt("nGoal"))}</h3><div><br></div><h3>${esc(wt("nAudience"))}</h3><div><br></div><h3>${esc(wt("nDeadlines"))}</h3><div><br></div><h3>${esc(wt("nSuccess"))}</h3><ul>${li("")}</ul>`;
    return "<div><br></div>";
  }
  const TEMPLATES = [["blank", "nTplBlank"], ["meeting", "nTplMeeting"], ["todo", "nTplTodo"], ["journal", "nTplJournal"], ["brief", "nTplBrief"]];

  /* ---------- Yaratish, o'chirish ---------- */
  function createNote(kind) {
    const list = rawNotes();
    const base = { id: rnd(), text: "", at: Date.now(), updatedAt: Date.now(), html: templateHtml(kind || "blank"), title: "", folder: N.folder && !["__pinned__", "__none__"].includes(N.folder) ? N.folder : "", tags: [], pinned: false, attachments: [], voice: [] };
    if (kind && kind !== "blank") base.title = wt(TEMPLATES.find((x) => x[0] === kind)[1]);
    base.text = htmlToText(base.html);
    list.unshift(base);
    save("zl_notes", list);
    N.sel = base.id;
    renderNotes(base.id);
    setTimeout(() => editorEl && editorEl.querySelector(".ws-title") && editorEl.querySelector(".ws-title").focus(), 60);
  }
  async function deleteNote(id) {
    const n = allNotes().find((x) => x.id === id);
    if (!n) return;
    const blobIds = [...n.attachments.map((a) => a.blob), ...n.voice.map((v) => v.blob)];
    save("zl_notes", rawNotes().filter((x) => x.id !== id));
    for (const b of blobIds) { try { await WS.blobDel(b); } catch (e) { /* fayl allaqachon yo'q */ } }
    if (N.sel === id) N.sel = null;
    renderNotes();
  }

  /* ---------- Muharrir ---------- */
  function scheduleSave(id, docEl, titleEl) {
    if (saveStatus) saveStatus.textContent = "…";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const html = sanitize(docEl.innerHTML);
      patchNote(id, { html, text: htmlToText(html), title: titleEl.value.trim() });
      if (saveStatus) saveStatus.textContent = wt("nSaved") + " · " + WS.fmtHM(Date.now());
      paintList();
    }, 350);
  }
  function fmtCmd(cmd, val) {
    document.execCommand(cmd, false, val || null);
  }
  function toolbar(docEl, onAfter) {
    const btn = (ic, label, fn) => h("button", { type: "button", class: "ws-tb", title: label, "aria-label": label,
      onmousedown: (e) => e.preventDefault(), onclick: () => { fn(); onAfter(); } }, icon(ic, 16));
    return h("div", { class: "ws-tb-row" },
      btn("bold", wt("nBold"), () => fmtCmd("bold")),
      btn("italic", wt("nItalic"), () => fmtCmd("italic")),
      btn("under", wt("nUnder"), () => fmtCmd("underline")),
      h("span", { class: "ws-tb-sep" }),
      btn("h1", wt("nH"), () => fmtCmd("formatBlock", "H2")),
      btn("bullets", wt("nBullets"), () => fmtCmd("insertUnorderedList")),
      btn("numbers", wt("nNumbers"), () => fmtCmd("insertOrderedList")),
      btn("checklist", wt("nCheck"), () => { docEl.focus(); fmtCmd("insertHTML", ck("")); }),
      btn("quote", wt("nQuote"), () => fmtCmd("formatBlock", "BLOCKQUOTE")),
      btn("code", wt("nCode"), () => fmtCmd("formatBlock", "PRE")),
      h("span", { class: "ws-tb-sep" }),
      btn("eraser", wt("nClear"), () => { fmtCmd("removeFormat"); fmtCmd("formatBlock", "DIV"); }));
  }

  /* ---------- Biriktirmalar ---------- */
  function fmtSize(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1) + " MB"; }
  async function addAttachment(id, file) {
    if (file.size > MAX_FILE) { toast(wt("nTooBig")); return; }
    if (!hasConsent()) { toast(wt("nNoStore")); return; }
    const bid = rnd();
    await WS.blobPut(bid, file);
    const n = rawNotes().find((x) => x.id === id);
    if (!n) return;
    patchNote(id, { attachments: [...(n.attachments || []), { id: rnd(), name: file.name, type: file.type || "", size: file.size, blob: bid, at: Date.now() }] });
    renderNotes(id);
  }
  async function removeBlobRef(id, key, refId) {
    const n = rawNotes().find((x) => x.id === id);
    if (!n) return;
    const ref = (n[key] || []).find((x) => x.id === refId);
    patchNote(id, { [key]: (n[key] || []).filter((x) => x.id !== refId) });
    if (ref) { try { await WS.blobDel(ref.blob); } catch (e) { /* yo'q */ } }
    renderNotes(id);
  }
  function revokeUrls() { N.urls.forEach((u) => URL.revokeObjectURL(u)); N.urls = []; }
  async function attachmentList(n) {
    const wrap = h("div", { class: "ws-atts" });
    for (const a of n.attachments) {
      const blob = await WS.blobGet(a.blob).catch(() => null);
      const url = blob ? URL.createObjectURL(blob) : null;
      if (url) N.urls.push(url);
      const isImg = (a.type || "").startsWith("image/");
      wrap.append(h("div", { class: "ws-att" },
        isImg && url ? h("img", { src: url, alt: a.name, class: "ws-att-img" }) : h("span", { class: "ws-att-ico" }, icon("file", 18)),
        h("div", { class: "ws-att-meta" }, h("strong", { text: a.name }), h("small", { text: fmtSize(a.size) })),
        url ? h("a", { class: "btn ws-btn-sm", href: url, download: a.name, text: wt("nDownload") }) : h("small", { text: "—" }),
        h("button", { class: "x", type: "button", "aria-label": wt("nRemove"), onclick: () => removeBlobRef(n.id, "attachments", a.id) }, icon("x", 14))));
    }
    return wrap;
  }
  async function voiceList(n) {
    const wrap = h("div", { class: "ws-voices" });
    for (const v of n.voice) {
      const blob = await WS.blobGet(v.blob).catch(() => null);
      const url = blob ? URL.createObjectURL(blob) : null;
      if (url) N.urls.push(url);
      wrap.append(h("div", { class: "ws-voice" },
        h("span", { class: "ws-voice-ico" }, icon("mic", 16)),
        url ? h("audio", { controls: true, preload: "metadata", src: url }) : h("small", { text: "—" }),
        h("small", { class: "ws-muted", text: WS.fmtHM(v.at) }),
        h("button", { class: "x", type: "button", "aria-label": wt("nRemove"), onclick: () => removeBlobRef(n.id, "voice", v.id) }, icon("x", 14))));
    }
    return wrap;
  }
  function recordButton(n) {
    const recording = N.rec && N.rec.noteId === n.id;
    const btn = h("button", { class: "btn ws-btn-sm" + (recording ? " ws-rec-on" : ""), type: "button" },
      icon(recording ? "stop" : "mic", 15), h("span", { class: "ws-rec-t", text: recording ? wt("nStop") : wt("nRec") }));
    btn.addEventListener("click", () => (recording ? stopRec() : startRec(n.id)));
    if (recording) {
      const tick = setInterval(() => {
        if (!N.rec || N.rec.noteId !== n.id) { clearInterval(tick); return; }
        const s = Math.floor((Date.now() - N.rec.t0) / 1000);
        const tt = btn.querySelector(".ws-rec-t");
        if (tt) tt.textContent = wt("nStop") + " " + WS.pad(Math.floor(s / 60)) + ":" + WS.pad(s % 60);
      }, 500);
    }
    return btn;
  }
  async function startRec(noteId) {
    if (N.rec) return;
    if (!hasConsent()) { toast(wt("nNoStore")); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { toast(wt("nNoMic")); return; }
    const chunks = [];
    const mr = new MediaRecorder(stream);
    const rec = { noteId, mr, t0: Date.now(), chunks, stream };
    N.rec = rec;
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
      N.rec = null;
      if (blob.size) {
        const bid = rnd();
        await WS.blobPut(bid, blob);
        const n = rawNotes().find((x) => x.id === noteId);
        if (n) patchNote(noteId, { voice: [...(n.voice || []), { id: rnd(), blob: bid, at: Date.now(), type: blob.type }] });
        toast(wt("nSaveVoice"));
      }
      renderNotes(noteId);
    };
    mr.start();
    renderNotes(noteId);
  }
  function stopRec() { if (N.rec && N.rec.mr.state !== "inactive") N.rec.mr.stop(); }

  /* ---------- Teglar ---------- */
  function tagInput(n) {
    let tags = [...n.tags];
    const box = h("div", { class: "ws-chips" });
    const input = h("input", { class: "ws-chip-input", placeholder: wt("nTagPh"), maxlength: 24 });
    const persist = () => { patchNote(n.id, { tags }); paintNav(); };
    const paint = () => {
      box.replaceChildren(...tags.map((tg) => h("span", { class: "ws-chip ws-tag" }, h("span", { text: "#" + tg }),
        h("button", { type: "button", class: "ws-chip-x", "aria-label": wt("nRemove"), onclick: () => { tags = tags.filter((x) => x !== tg); paint(); persist(); } }, icon("x", 12)))), input);
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const v = input.value.trim().replace(/^#/, "").toLowerCase();
        if (v && !tags.includes(v)) { tags = [...tags, v]; input.value = ""; paint(); persist(); }
      } else if (e.key === "Backspace" && !input.value && tags.length) { tags = tags.slice(0, -1); paint(); persist(); }
    });
    paint();
    return box;
  }

  /* ---------- Chap ustun: papkalar va teglar ---------- */
  function paintNav() {
    if (!navEl) return;
    const notes = allNotes();
    const count = (fn) => notes.filter(fn).length;
    const item = (key, label, n, onDel) => h("div", { class: "ws-fold" + (N.folder === key ? " on" : "") },
      h("button", { type: "button", class: "ws-fold-b", onclick: () => { N.folder = key; N.tag = null; N.sel = null; renderNotes(); } },
        icon(key === "__pinned__" ? "pin" : "folder", 15), h("span", { text: label }), h("em", { text: String(n) })),
      onDel ? h("button", { class: "x ws-fold-x", type: "button", "aria-label": wt("delete"), onclick: onDel }, icon("x", 12)) : null);
    const folderItems = folders().map((f) => item(f, f, count((n) => n.folder === f), async () => {
      if (!(await WS.confirmDlg(wt("nDelAsk")))) return;
      save(FOLDERS_KEY, folders().filter((x) => x !== f));
      save("zl_notes", rawNotes().map((x) => (x.folder === f ? Object.assign({}, x, { folder: "" }) : x)));
      if (N.folder === f) N.folder = null;
      renderNotes();
    }));
    const tagCounts = {};
    notes.forEach((n) => n.tags.forEach((tg) => { tagCounts[tg] = (tagCounts[tg] || 0) + 1; }));
    const tagKeys = Object.keys(tagCounts).sort();
    const addIn = h("input", { class: "in ws-fold-add", maxlength: 40, placeholder: wt("nFolderPh"), "aria-label": wt("nNewFolder") });
    addIn.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const v = addIn.value.trim();
      if (!v) return;
      if (!folders().includes(v)) save(FOLDERS_KEY, [...folders(), v]);
      addIn.value = "";
      toast(wt("nNewFolder") + " ✓");
      renderNotes();
    });
    navEl.replaceChildren(
      h("div", { class: "ws-nav-sec" }, h("span", { class: "label", text: wt("nFolders") })),
      item(null, wt("nAll"), notes.length),
      item("__pinned__", wt("nPinned"), count((n) => n.pinned)),
      item("__none__", wt("nNoFolder"), count((n) => !n.folder)),
      ...folderItems,
      addIn,
      tagKeys.length ? h("div", { class: "ws-nav-sec" }, h("span", { class: "label", text: wt("nTags") })) : null,
      tagKeys.length ? h("div", { class: "ws-tagcloud" }, tagKeys.map((tg) => h("button", { type: "button", class: "ws-chip-f" + (N.tag === tg ? " on" : ""),
        onclick: () => { N.tag = N.tag === tg ? null : tg; renderNotes(); } }, "#" + tg, h("em", { text: " " + tagCounts[tg] })))) : null);
  }

  /* ---------- O'rta ustun: ro'yxat ---------- */
  function paintList() {
    if (!listEl) return;
    const vis = visibleNotes();
    if (!vis.some((n) => n.id === N.sel)) N.sel = vis.length ? vis[0].id : null;
    listEl.replaceChildren(...(vis.length ? vis.map((n) => h("button", {
      type: "button", class: "ws-note" + (N.sel === n.id ? " on" : ""), onclick: () => { N.sel = n.id; renderNotes(n.id); } },
      h("div", { class: "ws-note-h" },
        n.pinned ? h("span", { class: "ws-pin-ic" }, icon("pin", 13)) : null,
        h("strong", { text: titleOf(n) })),
      h("p", { class: "ws-note-p", text: previewOf(n) || "—" }),
      h("div", { class: "ws-note-f" },
        h("small", { text: WS.fmtDT(n.updatedAt) }),
        n.folder ? h("span", { class: "ws-badge", text: n.folder }) : null,
        n.tags.slice(0, 2).map((tg) => h("span", { class: "ws-badge tg", text: "#" + tg })),
        (n.attachments.length || n.voice.length) ? h("span", { class: "ws-badge", text: "📎 " + (n.attachments.length + n.voice.length) }) : null)
    )) : [h("p", { class: "ws-muted ws-center", text: N.q || N.tag || N.folder ? wt("nNoMatch") : wt("nEmpty") })]));
  }

  /* ---------- O'ng ustun: muharrir ---------- */
  async function paintEditor() {
    if (!editorEl) return;
    revokeUrls();
    const n = N.sel ? allNotes().find((x) => x.id === N.sel) : null;
    if (!n) { editorEl.replaceChildren(h("div", { class: "ws-editor-empty" }, icon("pen", 28), h("p", { class: "ws-muted", text: wt("nEmpty") }))); return; }
    const title = h("input", { class: "ws-title", maxlength: 120, placeholder: wt("nTitlePh"), value: n.title });
    const doc = h("div", { class: "ws-doc", contenteditable: "true", spellcheck: "true", "data-ph": wt("zNotePh") });
    doc.innerHTML = sanitize(n.html);
    saveStatus = h("small", { class: "ws-save", text: wt("nUpdated", { t: WS.fmtDT(n.updatedAt) }) });
    const onEdit = () => scheduleSave(n.id, doc, title);
    doc.addEventListener("input", onEdit);
    title.addEventListener("input", onEdit);
    doc.addEventListener("change", (e) => {
      if (e.target && e.target.matches && e.target.matches("input[type=checkbox]")) {
        if (e.target.checked) e.target.setAttribute("checked", ""); else e.target.removeAttribute("checked");
        onEdit();
      }
    });
    doc.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const row = (window.getSelection().anchorNode || {}).parentElement && window.getSelection().anchorNode.parentElement.closest(".ck");
        if (row) { e.preventDefault(); fmtCmd("insertHTML", ck("")); onEdit(); }
      }
    });
    const pinBtn = h("button", { class: "btn ws-btn-sm" + (n.pinned ? " on" : ""), type: "button", onclick: () => { patchNote(n.id, { pinned: !n.pinned }); renderNotes(n.id); } },
      icon("pin", 14), n.pinned ? wt("nUnpin") : wt("nPin"));
    const folderSel = h("select", { class: "in ws-folder-sel", "aria-label": wt("nFolderMove"), onchange: (e) => { patchNote(n.id, { folder: e.target.value }); renderNotes(n.id); } },
      h("option", { value: "", text: wt("nNoFolder") }), folders().map((f) => h("option", { value: f, selected: f === n.folder, text: f })));
    if (n.folder && !folders().includes(n.folder)) folderSel.append(h("option", { value: n.folder, selected: true, text: n.folder }));
    const tplSel = h("select", { class: "in ws-tpl-sel", "aria-label": wt("nTemplate"), onchange: (e) => { if (e.target.value) { const v = e.target.value; e.target.value = ""; patchNote(n.id, { html: templateHtml(v), text: htmlToText(templateHtml(v)), title: n.title || wt(TEMPLATES.find((x) => x[0] === v)[1]) }); renderNotes(n.id); } } },
      h("option", { value: "", text: wt("nTemplate") }), TEMPLATES.filter((x) => x[0] !== "blank").map(([v, k]) => h("option", { value: v, text: wt(k) })));
    const delBtn = h("button", { class: "btn btn-t ws-danger", type: "button", "aria-label": t("zDel"), onclick: async () => { if (await WS.confirmDlg(wt("nDelAsk"))) deleteNote(n.id); } }, icon("trash", 15), t("zDel"));
    const attIn = h("input", { type: "file", multiple: true, hidden: true, onchange: async (e) => { for (const f of e.target.files) await addAttachment(n.id, f); e.target.value = ""; } });
    const atts = await attachmentList(n);
    const voices = await voiceList(n);
    editorEl.replaceChildren(
      h("div", { class: "ws-ed-top" }, title, h("div", { class: "ws-ed-acts" }, pinBtn, delBtn)),
      h("div", { class: "ws-ed-meta" }, folderSel, tplSel, saveStatus),
      h("div", { class: "ws-tags-row" }, tagInput(n)),
      toolbar(doc, () => { doc.focus(); scheduleSave(n.id, doc, title); }),
      doc,
      h("div", { class: "ws-ed-section" },
        h("div", { class: "ws-ed-sh" }, h("span", { class: "label", text: wt("nAttachments") }),
          h("button", { class: "btn ws-btn-sm", type: "button", onclick: () => attIn.click() }, icon("clip", 15), wt("nAttach")), attIn),
        n.attachments.length ? atts : h("p", { class: "ws-muted", text: "—" })),
      h("div", { class: "ws-ed-section" },
        h("div", { class: "ws-ed-sh" }, h("span", { class: "label", text: wt("nVoices") }), recordButton(n)),
        n.voice.length ? voices : h("p", { class: "ws-muted", text: "—" })));
  }

  /* ---------- Asosiy ko'rinish ---------- */
  window.zlNewNote = () => createNote("blank");
  window.renderNotes = function renderNotes(sel) {
    if (sel) N.sel = sel;
    const p = $("pane");
    p.replaceChildren();
    const head = paneHead(t("zNavNotes"));
    const search = h("input", { class: "in ws-search", type: "search", placeholder: wt("nSearch"), value: N.q,
      oninput: (e) => { N.q = e.target.value; paintList(); } });
    head.append(h("button", { class: "btn btn-p", type: "button", onclick: () => createNote("blank") }, icon("plus", 16), t("zNewNote")));
    navEl = h("aside", { class: "ws-nav-col ws-glass" });
    listEl = h("div", { class: "ws-list-col ws-glass" });
    editorEl = h("section", { class: "ws-editor ws-glass" });
    const tplBar = h("div", { class: "ws-tpl-bar" }, search,
      h("select", { class: "in ws-tpl-new", "aria-label": wt("nTemplate"), onchange: (e) => { const v = e.target.value; e.target.value = ""; if (v) createNote(v); } },
        h("option", { value: "", text: wt("nTemplate") }), TEMPLATES.map(([v, k]) => h("option", { value: v, text: wt(k) }))));
    p.append(head, tplBar, h("div", { class: "ws-notes" }, navEl, listEl, editorEl));
    paintNav();
    paintList();
    paintEditor();
  };
})();
