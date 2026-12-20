import { api, el } from "./api.js";
import { pollBox } from "./poll.js";
import { authScreen } from "./auth.js";

const S = { me: null, chats: [], chat: null, list: null, main: null, msgs: null, es: null };
const app = document.getElementById("app");
const time = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

async function boot() {
  try { S.me = await api.get("/api/me"); }
  catch { return authScreen(app, boot); }
  const wrap = el("div", "wrap"), side = el("aside", "side"), head = el("div", "head");
  const out = el("button", "link", "Chiqish");
  out.onclick = async () => { await api.post("/api/logout"); location.reload(); };
  head.append(el("strong", null, "ZeppLine"), el("span", "muted", "@" + S.me.username), out);
  const search = el("input", "in"), found = el("div", "found");
  search.placeholder = "Foydalanuvchi qidirish…";
  search.oninput = async () => {
    found.replaceChildren();
    if (!search.value.trim()) return;
    const r = await api.get("/api/users?q=" + encodeURIComponent(search.value.trim()));
    for (const u of r.users) {
      const b = el("button", "item", "@" + u.username + " · " + u.name);
      b.onclick = async () => {
        const c = await api.post("/api/chats", { username: u.username });
        search.value = ""; found.replaceChildren();
        await loadChats(); openChat(c.id);
      };
      found.append(b);
    }
  };
  S.list = el("div", "list");
  S.main = el("main", "main");
  S.main.append(el("p", "muted", "Suhbat tanlang yoki foydalanuvchi qidiring."));
  side.append(head, search, found, S.list);
  wrap.append(side, S.main);
  app.replaceChildren(wrap);
  await loadChats();
  connect();
}

async function loadChats() {
  S.chats = (await api.get("/api/chats")).chats;
  S.list.replaceChildren(...S.chats.map((c) => {
    const b = el("button", "item" + (S.chat === c.id ? " on" : ""));
    b.append(el("strong", null, "@" + c.username), el("small", "muted", c.last || ""));
    b.onclick = () => openChat(c.id);
    return b;
  }));
}

async function openChat(id) {
  S.chat = id;
  const c = S.chats.find((x) => x.id === id);
  const d = await api.get(`/api/chats/${id}/messages`);
  S.msgs = el("div", "msgs");
  d.messages.forEach((m) => S.msgs.append(msgRow(m)));
  const f = composer(id);
  S.main.replaceChildren(el("div", "head", "@" + (c ? c.username : "")), S.msgs, f);
  S.msgs.scrollTop = S.msgs.scrollHeight;
  loadChats();
}

function msgRow(m) {
  const row = el("div", "row" + (m.mine ? " mine" : ""));
  row.append(el("small", "muted", (m.mine ? "Siz" : "@" + m.from) + " · " + time(m.at)));
  row.append(m.poll ? pollBox(m.poll) : el("div", "bubble", m.text));
  return row;
}

function composer(chatId) {
  const f = el("form", "composer"), input = el("input", "in"), pollBtn = el("button", "btn", "So‘rov"), send = el("button", "btn primary", "Yuborish");
  input.placeholder = "Xabar yozing…";
  input.maxLength = 2000;
  pollBtn.type = "button"; send.type = "submit";
  pollBtn.onclick = () => pollForm(chatId, f);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    try { await api.post(`/api/chats/${chatId}/messages`, { text }); }
    catch (x) { alert(x.message); }
  };
  f.append(pollBtn, input, send);
  return f;
}

function pollForm(chatId, anchor) {
  const dlg = el("form", "pollform"), q = el("input", "in"), days = el("select", "in"), err = el("small", "err"), go = el("button", "btn primary", "Joylash"), cancel = el("button", "btn", "Bekor");
  const opts = [0, 1, 2, 3].map((i) => { const o = el("input", "in"); o.placeholder = `Variant ${i + 1}`; o.maxLength = 80; return o; });
  q.placeholder = "Savol"; q.maxLength = 200;
  [1, 3, 7].forEach((n) => days.append(new Option(`${n} kun`, n)));
  days.value = "3";
  go.type = "submit"; cancel.type = "button";
  cancel.onclick = () => dlg.remove();
  dlg.append(q, ...opts, days, err, go, cancel);
  dlg.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = "";
    try {
      await api.post(`/api/chats/${chatId}/messages`, { poll: { question: q.value.trim(), options: opts.map((o) => o.value.trim()).filter(Boolean), days: Number(days.value) } });
      dlg.remove();
    } catch (x) { err.textContent = x.message; }
  };
  anchor.before(dlg);
  q.focus();
}

function connect() {
  S.es?.close();
  S.es = new EventSource("/api/events");
  S.es.addEventListener("msg", (e) => {
    const { chatId, message } = JSON.parse(e.data);
    loadChats();
    if (S.chat === chatId && S.msgs) { S.msgs.append(msgRow(message)); S.msgs.scrollTop = S.msgs.scrollHeight; }
  });
  S.es.addEventListener("poll", (e) => {
    const { chatId, poll } = JSON.parse(e.data);
    const old = document.querySelector(`[data-poll="${poll.id}"]`);
    if (S.chat === chatId && old) old.replaceWith(pollBox(poll));
  });
}

boot();
