/* ZeppLine · Do'stlar, tavsiyalar va bildirishnomalar.
   Ma'lumotlar mavjud hujjat omborida (DB) saqlanadi:
     contacts/<username>  {h: [sha256(email), ...]}   — saqlangan kontaktlar (email xeshi)
     friendreqs/<from>~<to> {from, to, at}            — do'stlik so'rovlari
     friendships/<a>~<b>   {members: [a, b], at}      — do'stlar
     notifs/<id>           {to, from, kind, at, read} — bildirishnomalar
   Mavjud kodga tegmaydi: "Odamlar" oynasini almashtiradi va sarlavhaga qo'ng'iroq tugmasini qo'shadi. */
(function () {
  "use strict";

  /* ================= 1. Mantiq (UI'siz; testlar uchun eksport qilinadi) ================= */
  const SEP = "~";
  const norm = (s) => String(s || "").trim().toLowerCase();
  const pairKey = (a, b) => [a, b].sort().join(SEP);
  const reqKey = (from, to) => from + SEP + to;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function emailHash(email) {
    const s = norm(email);
    if (!s) return "";
    const c = (typeof window !== "undefined" && window.crypto) || globalThis.crypto;
    if (!c || !c.subtle) throw new Error("subtle");
    const buf = await c.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* Ko'rinish hisobi. Tavsiya ballari:
     - sizning kontaktingizda (email/username saqlagansiz)  +50
     - sizni kontaktiga qo'shgan                              +50
     - har bir umumiy do'st                                    +10
     - har bir umumiy guruh                                    +4 */
  function computeView(i) {
    const me = i.me, hashes = i.hashes || {}, contacts = i.contacts || {};
    const myHash = hashes[me] || "";
    const blocked = new Set(i.blocked || []);
    const byName = {};
    (i.users || []).forEach((u) => { byName[u.username] = u; });

    const friendOf = new Map();
    const link = (a, b) => { if (!friendOf.has(a)) friendOf.set(a, new Set()); friendOf.get(a).add(b); };
    (i.friendships || []).forEach((f) => {
      const m = f.members || [];
      if (m.length === 2) { link(m[0], m[1]); link(m[1], m[0]); }
    });
    const friends = friendOf.get(me) || new Set();

    const incoming = [], outgoing = new Set();
    (i.reqs || []).forEach((r) => {
      if (r.to === me) incoming.push(r);
      else if (r.from === me) outgoing.add(r.to);
    });
    const incomingSet = new Set(incoming.map((r) => r.from));

    const mine = new Set(contacts[me] || []);
    const groups = (i.groups || []).filter((g) => (g.members || []).includes(me));

    const recs = [];
    (i.users || []).forEach((u) => {
      const n = u.username;
      if (!n || n === me || friends.has(n) || incomingSet.has(n) || outgoing.has(n) || blocked.has(n)) return;
      const why = [];
      let score = 0;
      if (hashes[n] && mine.has(hashes[n])) { score += 50; why.push({ k: "contact" }); }
      if (myHash && (contacts[n] || []).includes(myHash)) { score += 50; why.push({ k: "saved" }); }
      const mutual = [...(friendOf.get(n) || [])].filter((x) => friends.has(x)).length;
      if (mutual) { score += 10 * mutual; why.push({ k: "mutual", n: mutual }); }
      const shared = groups.filter((g) => (g.members || []).includes(n));
      if (shared.length) { score += 4 * shared.length; why.push({ k: "group", g: shared[0].name || "" }); }
      if (score) recs.push({ username: n, name: u.name || n, photo: u.photo || "", score, why });
    });
    recs.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username));

    const contactUsers = [], matched = new Set();
    (i.users || []).forEach((u) => {
      const h = hashes[u.username];
      if (u.username !== me && h && mine.has(h)) { contactUsers.push({ ...u, h }); matched.add(h); }
    });

    return {
      me,
      byName,
      users: i.users || [],
      recs,
      incoming,
      outgoing: [...outgoing],
      friends: [...friends].map((n) => byName[n] || { username: n, name: n }),
      contactUsers,
      matchedHashes: [...matched],
      unmatched: [...mine].filter((h) => !matched.has(h)).length,
    };
  }

  /* Hujjat ombori bilan ishlaydigan qatlam. getMe / getGroups — joriy foydalanuvchi va guruhlarni qaytaradi. */
  function createStore(DB, getMe, getGroups) {
    const S = { users: [], contacts: {}, friendships: [], reqs: [], notifs: [] };
    const hashCache = new Map();
    let cb = null, subs = [], timer = 0, seq = 0;

    const hashOf = (email) => {
      const k = norm(email);
      if (!k) return Promise.resolve("");
      if (!hashCache.has(k)) hashCache.set(k, emailHash(k).catch(() => ""));
      return hashCache.get(k);
    };

    async function compute() {
      const my = ++seq;
      const me = getMe();
      if (!me || !cb) return;
      const hashes = {};
      for (const u of S.users) hashes[u.username] = await hashOf(u.email);
      if (my !== seq || !cb) return;
      const v = computeView({
        me: me.username, users: S.users, hashes, contacts: S.contacts,
        friendships: S.friendships, reqs: S.reqs, blocked: me.blocked || [], groups: getGroups() || [],
      });
      v.notifs = S.notifs;
      v.unreadAcc = S.notifs.filter((n) => n.kind === "acc" && !n.read);
      cb(v);
    }
    const schedule = () => { clearTimeout(timer); timer = setTimeout(compute, 30); };
    const self = () => getMe().username;
    const logErr = (e) => console.warn("ZeppLine do'stlar:", e && e.message);

    function start(onView) {
      cb = onView;
      if (subs.length) return;
      const me = getMe();
      subs.push(DB.collection("users").onSnapshot((sn) => {
        S.users = sn.docs.filter((d) => d.exists).map((d) => {
          const x = d.data();
          return { username: x.username || d.id, name: x.name || "", email: x.email || "", photo: x.photo || "" };
        });
        schedule();
      }, logErr));
      subs.push(DB.collection("contacts").onSnapshot((sn) => {
        const m = {};
        sn.docs.forEach((d) => { if (d.exists) m[d.id] = Array.isArray(d.data().h) ? d.data().h : []; });
        S.contacts = m; schedule();
      }, logErr));
      subs.push(DB.collection("friendships").onSnapshot((sn) => {
        S.friendships = sn.docs.filter((d) => d.exists).map((d) => d.data()); schedule();
      }, logErr));
      subs.push(DB.collection("friendreqs").onSnapshot((sn) => {
        S.reqs = sn.docs.filter((d) => d.exists).map((d) => d.data()); schedule();
      }, logErr));
      subs.push(DB.collection("notifs").where("to", "==", me.username).onSnapshot((sn) => {
        S.notifs = sn.docs.filter((d) => d.exists).map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 100);
        schedule();
      }, logErr));
    }

    function stop() {
      subs.forEach((u) => { try { u(); } catch (e) { /* yopilgan */ } });
      subs = []; cb = null; clearTimeout(timer); seq++;
    }

    async function clearFreq(from, to) {
      const rows = await DB.collection("notifs").where("to", "==", to).where("from", "==", from).get();
      for (const d of rows.docs) if (d.exists && d.data().kind === "freq") await DB.doc("notifs/" + d.id).delete();
    }

    const actions = {
      async sendRequest(to) {
        const me = self();
        if (S.friendships.some((f) => (f.members || []).includes(to) && (f.members || []).includes(me))) return "friends";
        if (S.reqs.some((r) => r.from === to && r.to === me)) { await actions.accept(to); return "accepted"; }
        if (S.reqs.some((r) => r.from === me && r.to === to)) return "sent";
        await DB.doc("friendreqs/" + reqKey(me, to)).set({ from: me, to, at: Date.now() });
        await DB.collection("notifs").add({ to, from: me, kind: "freq", at: Date.now(), read: false });
        return "sent";
      },
      async accept(from) {
        const me = self();
        await DB.doc("friendships/" + pairKey(me, from)).set({ members: [me, from].sort(), at: Date.now() });
        await DB.doc("friendreqs/" + reqKey(from, me)).delete();
        await clearFreq(from, me);
        await DB.collection("notifs").add({ to: from, from: me, kind: "acc", at: Date.now(), read: false });
      },
      async decline(from) {
        const me = self();
        await DB.doc("friendreqs/" + reqKey(from, me)).delete();
        await clearFreq(from, me);
      },
      async cancel(to) {
        const me = self();
        await DB.doc("friendreqs/" + reqKey(me, to)).delete();
        await clearFreq(me, to);
      },
      async unfriend(u) { await DB.doc("friendships/" + pairKey(self(), u)).delete(); },
      async markRead(ids) {
        for (const id of ids) { try { await DB.doc("notifs/" + id).update({ read: true }); } catch (e) { /* o'chirilgan */ } }
      },
      /* Qaytaradi: "ok" | "notfound" | "bad" | "self" | "dup" */
      async addContact(v) {
        const raw = norm(v).replace(/^@/, "");
        if (!raw) return "bad";
        let email = raw;
        if (!raw.includes("@")) {
          const u = S.users.find((x) => x.username === raw);
          if (!u) return "notfound";
          email = norm(u.email);
        }
        if (!EMAIL_RE.test(email)) return "bad";
        const me = getMe();
        if (norm(me.email) === email) return "self";
        const h = await emailHash(email);
        const cur = S.contacts[me.username] || [];
        if (cur.includes(h)) return "dup";
        await DB.doc("contacts/" + me.username).set({ h: [...cur, h] });
        return "ok";
      },
      async removeContact(h) {
        const me = self();
        await DB.doc("contacts/" + me).set({ h: (S.contacts[me] || []).filter((x) => x !== h) });
      },
      async keepOnly(hashes) { await DB.doc("contacts/" + self()).set({ h: hashes }); },
    };

    return { start, stop, refresh: schedule, actions, state: S };
  }

  if (typeof window !== "undefined") {
    window.ZLFriendsCore = { createStore, computeView, emailHash, pairKey, reqKey };
  }
  if (typeof document === "undefined") return;   /* Node'da (test) UI yo'q */

  /* ================= 2. Matnlar (uz / en / ru) ================= */
  const TX = {
    uz: {
      bell: "Bildirishnomalar", notifT: "Bildirishnomalar", notifEmpty: "Hozircha bildirishnoma yo‘q",
      freqText: "{n} sizga do‘stlik so‘rovi yubordi", accText: "{n} so‘rovingizni qabul qildi",
      accept: "Qabul qilish", decline: "Rad etish", cancel: "Bekor qilish", add: "Do‘st qo‘shish",
      sent: "So‘rov yuborildi", msg: "Xabar", remove: "O‘chirish",
      secReq: "Do‘stlik so‘rovlari", secOut: "Yuborilgan so‘rovlar", secFr: "Do‘stlarim", secRec: "Sizni tanishi mumkin", secCon: "Kontaktlar", secAll: "Barcha foydalanuvchilar",
      frEmpty: "Hali do‘st yo‘q",
      recEmpty: "Hozircha tavsiya yo‘q. “Kontaktlar” bo‘limiga do‘stingizning emailini yoki username’ini qo‘shing.",
      conPh: "Email yoki @username", conAdd: "Qo‘shish", conSaved: "Kontakt saqlandi. U ro‘yxatdan o‘tsa, sizga tavsiya qilinadi.",
      conEmpty: "Hali kontakt yo‘q", conUnmatched: "Ro‘yxatdan o‘tmagan kontaktlar: {n}", conClear: "Ro‘yxatdan o‘tmaganlarni o‘chirish",
      rMutual: "{n} ta umumiy do‘st", rContact: "Kontaktingizda bor", rSaved: "Sizni kontaktiga qo‘shgan", rGroup: "Umumiy guruh: {g}",
      searchPh: "Odamni qidirish", allEmpty: "Hech kim topilmadi",
      eNotFound: "Bunday username topilmadi", eBad: "Email yoki username noto‘g‘ri", eSelf: "Bu sizning emailingiz",
      eDup: "Bu kontakt allaqachon saqlangan", eAlready: "Siz allaqachon do‘stsiz",
      ok: "So‘rov yuborildi", okAcc: "Do‘st qo‘shildi", okCancel: "So‘rov bekor qilindi", okRemove: "O‘chirildi",
      askRemove: "Bu odam do‘stlaringizdan olib tashlansinmi?",
      newReq: "{n} sizga do‘stlik so‘rovi yubordi", newAcc: "{n} so‘rovingizni qabul qildi",
      err: "Xatolik yuz berdi. Qayta urinib ko‘ring.", loading: "Yuklanmoqda…", noDb: "Ulanish yo‘q. Sahifani yangilang.", navPeople: "Odamlar",
    },
    en: {
      bell: "Notifications", notifT: "Notifications", notifEmpty: "No notifications yet",
      freqText: "{n} sent you a friend request", accText: "{n} accepted your request",
      accept: "Accept", decline: "Decline", cancel: "Cancel", add: "Add friend",
      sent: "Request sent", msg: "Message", remove: "Remove",
      secReq: "Friend requests", secOut: "Sent requests", secFr: "My friends", secRec: "People you may know", secCon: "Contacts", secAll: "All users",
      frEmpty: "No friends yet",
      recEmpty: "No suggestions yet. Add a friend’s email or username under “Contacts”.",
      conPh: "Email or @username", conAdd: "Add", conSaved: "Contact saved. They will be suggested to you once they sign up.",
      conEmpty: "No contacts yet", conUnmatched: "Contacts not on ZeppLine yet: {n}", conClear: "Remove contacts not on ZeppLine",
      rMutual: "{n} mutual friend(s)", rContact: "In your contacts", rSaved: "Saved you as a contact", rGroup: "Shared group: {g}",
      searchPh: "Search people", allEmpty: "Nobody found",
      eNotFound: "No such username", eBad: "Invalid email or username", eSelf: "That is your own email",
      eDup: "That contact is already saved", eAlready: "You are already friends",
      ok: "Request sent", okAcc: "Friend added", okCancel: "Request cancelled", okRemove: "Removed",
      askRemove: "Remove this person from your friends?",
      newReq: "{n} sent you a friend request", newAcc: "{n} accepted your request",
      err: "Something went wrong. Try again.", loading: "Loading…", noDb: "Not connected. Refresh the page.", navPeople: "People",
    },
    ru: {
      bell: "Уведомления", notifT: "Уведомления", notifEmpty: "Уведомлений пока нет",
      freqText: "{n} отправил(а) вам запрос в друзья", accText: "{n} принял(а) ваш запрос",
      accept: "Принять", decline: "Отклонить", cancel: "Отменить", add: "Добавить в друзья",
      sent: "Запрос отправлен", msg: "Написать", remove: "Удалить",
      secReq: "Запросы в друзья", secOut: "Отправленные запросы", secFr: "Мои друзья", secRec: "Вы можете знать", secCon: "Контакты", secAll: "Все пользователи",
      frEmpty: "Друзей пока нет",
      recEmpty: "Пока нет рекомендаций. Добавьте email или username друга в разделе «Контакты».",
      conPh: "Email или @username", conAdd: "Добавить", conSaved: "Контакт сохранён. Когда он зарегистрируется, его покажем вам.",
      conEmpty: "Контактов пока нет", conUnmatched: "Контакты, которых ещё нет в ZeppLine: {n}", conClear: "Удалить контакты без аккаунта",
      rMutual: "Общих друзей: {n}", rContact: "В ваших контактах", rSaved: "Сохранил(а) вас в контакты", rGroup: "Общая группа: {g}",
      searchPh: "Поиск людей", allEmpty: "Никто не найден",
      eNotFound: "Такой username не найден", eBad: "Неверный email или username", eSelf: "Это ваш собственный email",
      eDup: "Этот контакт уже сохранён", eAlready: "Вы уже друзья",
      ok: "Запрос отправлен", okAcc: "Друг добавлен", okCancel: "Запрос отменён", okRemove: "Удалено",
      askRemove: "Удалить этого человека из друзей?",
      newReq: "{n} отправил(а) вам запрос в друзья", newAcc: "{n} принял(а) ваш запрос",
      err: "Что-то пошло не так. Попробуйте ещё раз.", loading: "Загрузка…", noDb: "Нет подключения. Обновите страницу.", navPeople: "Люди",
    },
  };
  const curLang = () => { try { return prefs.lang; } catch (e) { return "uz"; } };
  const tx = (k, v) => {
    const L = TX[curLang()] || TX.uz;
    let s = L[k] !== undefined ? L[k] : TX.uz[k] || k;
    if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]);
    return s;
  };

  /* ================= 3. Yordamchilar ================= */
  const $ = (id) => document.getElementById(id);
  const E = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const PAL = ["#0891b2", "#7c5cff", "#14b8a6", "#f97316", "#ec4899", "#ef4444", "#eab308", "#0ea5e9"];
  const colorFor = (s) => PAL[[...String(s)].reduce((n, c) => n + c.charCodeAt(0), 0) % PAL.length];
  const say = (m) => { try { if (typeof toast === "function") toast(m); } catch (e) { /* toast yo'q */ } };
  const callG = (fn, ...a) => { try { if (typeof window[fn] === "function") return window[fn](...a); } catch (e) { console.error(e); } };
  const note = (body) => {
    try { if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("ZeppLine", { body }); } catch (e) { /* ruxsat yo'q */ }
  };
  function avatarOf(u) {
    const a = E("span", "av sm", ((u.name || u.username || "?")[0] || "?").toUpperCase());
    a.style.background = colorFor(u.username);
    if (u.photo) { a.style.backgroundImage = "url(/_blob/" + u.photo + ")"; a.style.backgroundSize = "cover"; a.textContent = ""; }
    return a;
  }
  function btn(label, cls, fn) {
    const b = E("button", "btn" + (cls ? " " + cls : ""), label);
    b.type = "button";
    b.onclick = (e) => { e.stopPropagation(); fn(); };
    return b;
  }
  function act(p, okMsg) {
    return Promise.resolve(p)
      .then((r) => { if (okMsg) say(okMsg); return r; })
      .catch((e) => { console.error(e); say(tx("err")); });
  }
  function rowOf(u, sub, buttons) {
    const r = E("div", "prow2"), info = E("div"), acts = E("div", "zf-acts");
    info.append(E("strong", null, u.name || u.username), E("small", null, "@" + u.username));
    if (sub) info.append(E("small", null, sub));
    acts.append(...buttons);
    r.append(avatarOf(u), info, acts);
    return r;
  }
  const reasonText = (w) => (w.k === "contact" ? tx("rContact") : w.k === "saved" ? tx("rSaved")
    : w.k === "mutual" ? tx("rMutual", { n: w.n }) : tx("rGroup", { g: w.g }));

  /* ================= 4. Holat va bog'lanish ================= */
  let store = null, storeUser = null, view = null, panel = null, peopleRoot = null;
  let known = null, knownAcc = null;
  const curMe = () => { try { return me || null; } catch (e) { return null; } };
  const curGroups = () => {
    try { return chats.filter((c) => c.type === "group").map((c) => ({ name: c.name || "", members: c.members || [] })); }
    catch (e) { return []; }
  };
  const userOf = (name) => (view && view.byName[name]) || { username: name, name };

  function ensureStore() {
    const m = curMe();
    let dbOk = false;
    try { dbOk = !!DB; } catch (e) { dbOk = false; }
    if (!m || !dbOk) {
      if (store) { store.stop(); store = null; storeUser = null; view = null; known = null; knownAcc = null; closePanel(); }
      return;
    }
    if (store && storeUser === m.username) return;
    if (store) store.stop();
    known = null; knownAcc = null;
    store = window.ZLFriendsCore.createStore(DB, curMe, curGroups);
    storeUser = m.username;
    store.start(onView);
  }

  function onView(v) {
    view = v;
    paintBadge();
    notifyNew(v);
    if (panel) paintPanel();
    if (peopleRoot && peopleRoot.root.isConnected) paintPeople();
  }

  function notifyNew(v) {
    const inc = new Set(v.incoming.map((r) => r.from));
    const acc = new Set(v.unreadAcc.map((n) => n.id));
    if (known === null) { known = inc; knownAcc = acc; return; }
    for (const u of inc) if (!known.has(u)) { const m = tx("newReq", { n: "@" + u }); say(m); note(m); }
    for (const n of v.unreadAcc) if (!knownAcc.has(n.id)) { const m = tx("newAcc", { n: "@" + n.from }); say(m); note(m); }
    known = inc; knownAcc = acc;
  }

  /* ================= 5. Qo'ng'iroq tugmasi va panel ================= */
  function buildBell() {
    const rail = $("railBtn");
    if (!rail || $("zfBell")) return;
    const bell = E("button", "btn icon zf-bell");
    bell.id = "zfBell"; bell.type = "button"; bell.title = tx("bell");
    bell.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
    const badge = E("span", "zf-badge"); badge.id = "zfBadge"; badge.hidden = true;
    bell.append(badge);
    bell.onclick = (e) => { e.stopPropagation(); if (panel) closePanel(); else openPanel(bell); };
    rail.parentNode.insertBefore(bell, rail);
  }
  function paintBadge() {
    const b = $("zfBadge"), bell = $("zfBell");
    if (!b || !view) return;
    const n = view.incoming.length + view.unreadAcc.length;
    b.textContent = n > 99 ? "99+" : String(n);
    b.hidden = !n;
    if (bell) bell.setAttribute("aria-label", tx("bell") + (n ? " (" + n + ")" : ""));
  }
  function place(anchor) {
    const r = anchor.getBoundingClientRect(), w = Math.min(340, innerWidth - 16);
    panel.style.width = w + "px";
    panel.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + "px";
    panel.style.top = Math.min(innerHeight - 120, r.bottom + 8) + "px";
  }
  function openPanel(anchor) {
    panel = E("div", "zf-panel");
    panel.id = "zfPanel";
    document.body.append(panel);
    place(anchor);
    paintPanel();
    if (view && view.unreadAcc.length && store) store.actions.markRead(view.unreadAcc.map((n) => n.id));
    setTimeout(() => document.addEventListener("pointerdown", outside), 0);
  }
  function closePanel() {
    if (panel) panel.remove();
    panel = null;
    document.removeEventListener("pointerdown", outside);
  }
  function outside(e) {
    const bell = $("zfBell");
    if (panel && !panel.contains(e.target) && !(bell && bell.contains(e.target))) closePanel();
  }
  function paintPanel() {
    if (!panel) return;
    panel.replaceChildren();
    const close = E("button", "x", "×");
    close.type = "button"; close.setAttribute("aria-label", "×"); close.onclick = closePanel;
    const head = E("div", "zf-panel-h");
    head.append(E("span", null, tx("notifT")), close);
    panel.append(head);
    if (!view) { panel.append(E("p", "zf-note", tx("loading"))); return; }
    const items = view.incoming.map((r) => {
      const u = userOf(r.from), it = E("div", "zf-item"), info = E("div"), acts = E("div", "zf-acts");
      info.append(E("strong", null, u.name || u.username), E("small", null, tx("freqText", { n: "@" + r.from })));
      acts.append(
        btn(tx("accept"), "btn-p", () => act(store.actions.accept(r.from), tx("okAcc"))),
        btn(tx("decline"), "", () => act(store.actions.decline(r.from)))
      );
      info.append(acts); it.append(avatarOf(u), info);
      return it;
    });
    view.notifs.filter((n) => n.kind === "acc").slice(0, 30).forEach((n) => {
      const u = userOf(n.from), it = E("div", "zf-item"), info = E("div"), acts = E("div", "zf-acts");
      info.append(E("strong", null, u.name || u.username), E("small", null, tx("accText", { n: "@" + n.from })));
      acts.append(btn(tx("msg"), "", () => { closePanel(); callG("startDirect", n.from); }));
      info.append(acts); it.append(avatarOf(u), info);
      items.push(it);
    });
    if (!items.length) panel.append(E("p", "zf-note", tx("notifEmpty")));
    else panel.append(...items);
  }

  /* ================= 6. "Odamlar" oynasi ================= */
  function relBtns(name) {
    const isFriend = view.friends.some((f) => f.username === name);
    const inc = view.incoming.some((r) => r.from === name);
    const outg = view.outgoing.includes(name);
    if (isFriend) return [
      btn(tx("msg"), "btn-p", () => callG("startDirect", name)),
      btn(tx("remove"), "", () => { if (confirm(tx("askRemove"))) act(store.actions.unfriend(name), tx("okRemove")); }),
    ];
    if (inc) return [
      btn(tx("accept"), "btn-p", () => act(store.actions.accept(name), tx("okAcc"))),
      btn(tx("decline"), "", () => act(store.actions.decline(name))),
    ];
    if (outg) return [btn(tx("cancel"), "", () => act(store.actions.cancel(name), tx("okCancel")))];
    return [
      btn(tx("add"), "btn-p", () => sendTo(name)),
      btn(tx("msg"), "", () => callG("startDirect", name)),
    ];
  }
  function sendTo(name) {
    act(store.actions.sendRequest(name)).then((r) => {
      if (r === "friends") say(tx("eAlready"));
      else if (r === "accepted") say(tx("okAcc"));
      else if (r === "sent") say(tx("ok"));
    });
  }
  function buildContactForm() {
    const wrap = E("div", "zf-add"), inp = E("input", "in");
    inp.placeholder = tx("conPh"); inp.maxLength = 120;
    const codeMsg = { notfound: "eNotFound", bad: "eBad", self: "eSelf", dup: "eDup" };
    function submit() {
      if (!inp.value.trim() || !store) return;
      act(store.actions.addContact(inp.value)).then((code) => {
        if (code === "ok") { inp.value = ""; say(tx("conSaved")); }
        else if (code && codeMsg[code]) say(tx(codeMsg[code]));
      });
    }
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } };
    wrap.append(inp, btn(tx("conAdd"), "btn-p", submit));
    return wrap;
  }
  function renderPeopleZF() {
    const p = $("pane");
    if (!p) return;
    p.replaceChildren();
    const head = typeof paneHead === "function" ? paneHead(tx("navPeople")) : E("div", "pane-head", tx("navPeople"));
    const R = {
      root: p,
      req: E("div", "zf-sec"), fr: E("div", "zf-sec"), rec: E("div", "zf-sec"),
      con: E("div", "zf-sec"), all: E("div", "pane-list"),
      form: buildContactForm(), q: E("input", "in"),
    };
    R.q.placeholder = tx("searchPh");
    R.q.oninput = () => paintAll(R);
    p.append(head, R.req, E("h3", "zf-h", tx("secFr")), R.fr, E("h3", "zf-h", tx("secRec")), R.rec,
      E("h3", "zf-h", tx("secCon")), R.form, R.con, E("h3", "zf-h", tx("secAll")), R.q, R.all);
    peopleRoot = R;
    paintPeople();
  }
  function paintPeople() {
    const R = peopleRoot;
    if (!R) return;
    [R.req, R.fr, R.rec, R.con, R.all].forEach((x) => x.replaceChildren());
    if (!store) { R.all.append(E("p", "hint", tx("noDb"))); return; }
    if (!view) { R.all.append(E("p", "hint", tx("loading"))); return; }

    if (view.incoming.length || view.outgoing.length) {
      R.req.append(E("h3", "zf-h", tx("secReq")));
    }
    if (view.incoming.length) {
      view.incoming.forEach((r) => R.req.append(rowOf(userOf(r.from), tx("freqText", { n: "@" + r.from }), relBtns(r.from))));
    }
    if (view.outgoing.length) {
      R.req.append(E("h3", "zf-h", tx("secOut")));
      view.outgoing.forEach((n) => R.req.append(rowOf(userOf(n), tx("sent"), relBtns(n))));
    }

    if (!view.friends.length) R.fr.append(E("p", "zf-note", tx("frEmpty")));
    view.friends.forEach((u) => R.fr.append(rowOf(u, null, relBtns(u.username))));

    if (!view.recs.length) R.rec.append(E("p", "zf-note", tx("recEmpty")));
    view.recs.forEach((r) => R.rec.append(rowOf(r, r.why.map(reasonText).join(" · "), relBtns(r.username))));

    if (!view.contactUsers.length && !view.unmatched) R.con.append(E("p", "zf-note", tx("conEmpty")));
    view.contactUsers.forEach((u) => R.con.append(rowOf(u, null, [
      btn(tx("remove"), "", () => act(store.actions.removeContact(u.h), tx("okRemove"))),
    ])));
    if (view.unmatched) {
      R.con.append(E("p", "zf-note", tx("conUnmatched", { n: view.unmatched })));
      const acts = E("div", "zf-acts");
      acts.append(btn(tx("conClear"), "", () => act(store.actions.keepOnly(view.matchedHashes), tx("okRemove"))));
      R.con.append(acts);
    }
    paintAll(R);
  }
  function paintAll(R) {
    if (!view || !store) return;
    const q = norm(R.q.value).replace(/^@/, "");
    R.all.replaceChildren();
    const list = view.users.filter((u) => u.username && u.username !== view.me &&
      (!q || u.username.includes(q) || norm(u.name).includes(q)));
    if (!list.length) R.all.append(E("p", "hint", tx("allEmpty")));
    list.forEach((u) => R.all.append(rowOf(u, null, relBtns(u.username))));
  }

  /* ================= 7. Ishga tushirish ================= */
  function injectCss() {
    if ($("zfCss")) return;
    const s = E("style"); s.id = "zfCss";
    s.textContent = `
.zf-bell{position:relative}
.zf-badge{position:absolute;top:2px;right:2px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ef4444;color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;pointer-events:none}
.zf-badge[hidden]{display:none}
.zf-panel{position:fixed;z-index:65;max-height:min(460px,70vh);overflow-y:auto;padding:12px;border-radius:18px;background:var(--surface);border:1px solid var(--line);box-shadow:var(--shadow);display:grid;gap:8px;align-content:start}
.zf-panel-h{display:flex;align-items:center;justify-content:space-between;font-size:16px;font-weight:800}
.zf-h{margin:14px 0 6px;font-size:13px;font-weight:800;letter-spacing:.04em;color:var(--muted);text-transform:uppercase}
.zf-sec{display:grid;gap:6px}
.zf-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;flex:none}
.zf-acts .btn{min-height:36px;padding:0 12px;font-size:14px}
.prow2>.zf-acts{flex:none}
.zf-add{display:flex;gap:6px}
.zf-add .in{flex:1;min-width:0}
.zf-note{color:var(--muted);font-size:13px;line-height:1.4;margin:4px 0}
.zf-item{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:var(--surface-2);border:1px solid var(--line)}
.zf-item>div{flex:1;min-width:0;display:grid;gap:4px}
.zf-item small{color:var(--muted);font-size:12px}
.zf-item strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;
    document.head.append(s);
  }
  function init() {
    injectCss();
    buildBell();
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
    const langSel = $("lang");
    if (langSel) langSel.addEventListener("change", () => setTimeout(() => {
      const b = $("zfBell"); if (b) b.title = tx("bell");
      paintBadge();
      if (panel) paintPanel();
      if (window.zlView === "people") renderPeopleZF();
    }, 0));
    window.renderPeople = renderPeopleZF;
    setInterval(ensureStore, 700);
    setInterval(() => { if (store) store.refresh(); }, 5000);   /* guruhlar o'zgarganda tavsiyalarni yangilash */
  }
  init();
})();
