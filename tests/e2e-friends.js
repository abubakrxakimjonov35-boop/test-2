const vm = require("vm"), fs = require("fs"), { webcrypto } = require("crypto");
const BASE = process.env.BASE || "http://127.0.0.1:3200";
const ROOT = process.env.ROOT || require("path").join(__dirname, "..", "public", "js") + "/";
const win = { crypto: webcrypto };
const ctx = vm.createContext({
  window: win, crypto: webcrypto, TextEncoder, console, setTimeout, clearTimeout, setInterval, clearInterval,
  fetch: (u, o) => fetch(BASE + u, o), Map, Set, Promise, JSON, Math, Object, Array, String, Number, Date, Error,
});
vm.runInContext(fs.readFileSync(ROOT + "claude-local.js", "utf8"), ctx);
vm.runInContext(fs.readFileSync(ROOT + "friends.js", "utf8"), ctx);
const C = win.ZLFriendsCore;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(label, fn, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return; await sleep(25); }
  throw new Error("TIMEOUT: " + label);
}
let pass = 0;
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); pass++; console.log("  ok - " + m); };

(async () => {
  const DB = await win.claude.use("db");
  await DB.doc("users/alice").set({ username: "alice", name: "Alice", email: "Alice@X.uz", salt: "s", hash: "h" });
  await DB.doc("users/bob").set({ username: "bob", name: "Bob", email: "bob@x.uz", salt: "s", hash: "h" });
  const meA = { username: "alice", email: "alice@x.uz", blocked: [] };
  const meB = { username: "bob", email: "bob@x.uz", blocked: [] };
  const meC = { username: "carol", email: "carol@x.uz", blocked: [] };
  let vA = null, vB = null, vC = null;
  const sA = C.createStore(DB, () => meA, () => []); sA.start((v) => (vA = v));
  const sB = C.createStore(DB, () => meB, () => []); sB.start((v) => (vB = v));
  await until("A,B ready", () => vA && vB);

  console.log("1) Email bilan kontakt -> ikkalasi bir-birini ko'radi");
  ok(vA.recs.length === 0 && vB.recs.length === 0, "boshida tavsiya yo'q (signal yo'q)");
  ok((await sA.actions.addContact("bob@x.uz")) === "ok", "alice bob emailini saqladi");
  await until("A sees bob", () => vA.recs.some((r) => r.username === "bob" && r.why.some((w) => w.k === "contact")));
  ok(true, "alice -> bob tavsiyada (kontaktingizda)");
  await until("B sees alice", () => vB.recs.some((r) => r.username === "alice" && r.why.some((w) => w.k === "saved")));
  ok(true, "bob -> alice tavsiyada (sizni kontaktiga qo'shgan)");
  ok((await sA.actions.addContact("bob@x.uz")) === "dup", "takroriy kontakt rad etildi");
  ok((await sA.actions.addContact("alice@x.uz")) === "self", "o'z emailini qo'shib bo'lmaydi");
  ok((await sA.actions.addContact("nobody")) === "notfound", "mavjud bo'lmagan username");

  console.log("2) Do'st hali ro'yxatdan o'tmagan -> keyin ro'yxatdan o'tadi");
  ok((await sA.actions.addContact("carol@x.uz")) === "ok", "alice carol emailini saqladi (carol hali yo'q)");
  ok(!vA.recs.some((r) => r.username === "carol"), "carol hali akkaunt yo'q -> tavsiya yo'q");
  await DB.doc("users/carol").set({ username: "carol", name: "Carol", email: "carol@x.uz", salt: "s", hash: "h" });
  const sC = C.createStore(DB, () => meC, () => []); sC.start((v) => (vC = v));
  await until("A sees carol", () => vA.recs.some((r) => r.username === "carol" && r.why.some((w) => w.k === "contact")));
  ok(true, "carol ro'yxatdan o'tgach alice'ga darhol tavsiya qilindi");
  await until("C sees alice", () => vC.recs.some((r) => r.username === "alice" && r.why.some((w) => w.k === "saved")));
  ok(true, "carol ham alice'ni ko'radi");

  console.log("3) Do'stlik so'rovi -> bildirishnoma -> qabul");
  ok((await sA.actions.sendRequest("bob")) === "sent", "alice bobga so'rov yubordi");
  await until("B incoming", () => vB.incoming.some((r) => r.from === "alice"));
  ok(vB.notifs.some((n) => n.kind === "freq" && n.from === "alice"), "bob bildirishnomasida so'rov bor");
  ok(vA.outgoing.includes("bob"), "alice'da 'yuborilgan' ro'yxatida bob");
  ok(!vA.recs.some((r) => r.username === "bob"), "so'rov yuborilgan odam tavsiyadan chiqdi");
  await sB.actions.accept("alice");
  await until("friends A", () => vA.friends.some((f) => f.username === "bob"));
  await until("friends B", () => vB.friends.some((f) => f.username === "alice"));
  ok(true, "ikkalasi do'st bo'ldi (ikki tomonda ham)");
  ok(vB.incoming.length === 0 && !vB.notifs.some((n) => n.kind === "freq"), "bob'da so'rov va bildirishnoma o'chdi");
  await until("acc notif", () => vA.unreadAcc.some((n) => n.from === "bob"));
  ok(true, "alice'ga 'so'rovingizni qabul qildi' bildirishnomasi keldi");
  await sA.actions.markRead(vA.unreadAcc.map((n) => n.id));
  await until("read", () => vA.unreadAcc.length === 0);
  ok(true, "bildirishnoma o'qildi (badge tushdi)");
  ok(!vA.recs.some((r) => r.username === "bob"), "do'st tavsiyada qayta chiqmaydi");

  console.log("4) Umumiy do'st orqali tavsiya");
  ok((await sB.actions.sendRequest("carol")) === "sent", "bob carolga so'rov yubordi");
  await until("C incoming", () => vC.incoming.some((r) => r.from === "bob"));
  await sC.actions.accept("bob");
  await until("A sees carol mutual", () => {
    const r = vA.recs.find((x) => x.username === "carol");
    return r && r.why.some((w) => w.k === "mutual" && w.n === 1);
  });
  const rc = vA.recs.find((x) => x.username === "carol");
  ok(rc.score === 60, "carol: kontakt(50) + 1 umumiy do'st(10) = 60 ball, olindi " + rc.score);

  console.log("5) So'rovni rad etish va bekor qilish");
  ok((await sC.actions.sendRequest("alice")) === "sent", "carol alicega so'rov yubordi");
  await until("A incoming carol", () => vA.incoming.some((r) => r.from === "carol"));
  await sA.actions.decline("carol");
  await until("A incoming gone", () => !vA.incoming.some((r) => r.from === "carol"));
  await until("C outgoing gone", () => !vC.outgoing.includes("alice") && !vC.notifs.some((n) => n.kind === "freq" && n.from === "carol"));
  ok(true, "rad etilgach: carol'ning 'yuborilgan'i va bildirishnomasi o'chdi");
  ok((await sB.actions.sendRequest("alice")) === "friends", "allaqachon do'st bo'lsa qayta so'rov yo'q");

  console.log("6) O'zaro so'rov -> avtomatik do'stlik");
  ok((await sC.actions.sendRequest("alice")) === "sent", "carol alicega yana so'rov yubordi");
  await until("A incoming again", () => vA.incoming.some((r) => r.from === "carol"));
  ok((await sA.actions.sendRequest("carol")) === "accepted", "alice unga so'rov yuborsa, avtomatik qabul bo'ladi");
  await until("carol friend", () => vA.friends.some((f) => f.username === "carol"));

  console.log("7) Do'stlikdan chiqarish va kontaktni o'chirish");
  await sA.actions.unfriend("carol");
  await until("unfriended", () => !vA.friends.some((f) => f.username === "carol") && !vC.friends.some((f) => f.username === "alice"));
  ok(true, "do'stlik ikki tomonda ham o'chdi");
  const hBob = await C.emailHash("bob@x.uz");
  await sA.actions.removeContact(hBob);
  await until("contact removed", () => !vA.contactUsers.some((u) => u.username === "bob"));
  ok(true, "kontakt o'chirildi");

  sA.stop(); sB.stop(); sC.stop();
  console.log(`\nHAMMASI O'TDI: ${pass} ta tekshiruv`);
  process.exit(0);
})().catch((e) => { console.error("\n" + e.message); process.exit(1); });
