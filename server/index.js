"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { db, migrate } = require("./db");
const docstore = require("./docstore");

const PUB = path.join(__dirname, "..", "public");
const PORT = Number(process.env.PORT) || 3000;
const DAY = 864e5;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };
const clients = new Map();
const hits = new Map();

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg) => new HttpError(400, msg);
const now = () => Date.now();
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const q = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
function tx(fn) { db.exec("BEGIN"); try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } }

function send(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 100000) { req.destroy(); reject(new HttpError(413, "Too large")); } });
    req.on("end", () => { if (!s) return resolve({}); try { resolve(JSON.parse(s)); } catch { reject(bad("Bad JSON")); } });
    req.on("error", reject);
  });
}
function limited(req, key, max) {
  const k = key + req.socket.remoteAddress, t = now();
  const a = (hits.get(k) || []).filter((x) => t - x < 60000);
  a.push(t); hits.set(k, a);
  return a.length > max;
}
function cookieOf(req, name) {
  for (const part of (req.headers.cookie || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
function me(req) {
  const t = cookieOf(req, "zl_sid");
  return t ? one("SELECT u.id, u.username, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?", sha(t), now()) : null;
}
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  run("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", sha(token), userId, now(), now() + 30 * DAY);
  res.setHeader("Set-Cookie", `zl_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}`);
}
function hashPass(pw, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString("hex") };
}
function checkPass(pw, salt, hash) {
  const h = crypto.scryptSync(pw, salt, 64), w = Buffer.from(hash, "hex");
  return w.length === h.length && crypto.timingSafeEqual(h, w);
}
function isMember(chatId, uid) { return !!one("SELECT 1 x FROM chat_members WHERE chat_id = ? AND user_id = ?", chatId, uid); }
function mustMember(chatId, uid) { if (!isMember(chatId, uid)) throw new HttpError(404, "Not found"); }
function members(chatId) { return q("SELECT user_id FROM chat_members WHERE chat_id = ?", chatId).map((r) => r.user_id); }
function push(ids, event, data) {
  const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const id of ids) for (const res of clients.get(id) || []) res.write(line);
}

function parsePoll(p) {
  if (!p || typeof p !== "object") throw bad("Poll is required");
  const question = String(p.question || "").trim();
  if (!question || question.length > 200) throw bad("Write a question (up to 200 characters)");
  const opts = (Array.isArray(p.options) ? p.options : []).map((o) => String(o || "").trim()).filter(Boolean);
  if (opts.length < 2 || opts.length > 4) throw bad("A choice needs 2 to 4 options");
  if (opts.some((o) => o.length > 80)) throw bad("Each option is at most 80 characters");
  if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) throw bad("Each option needs its own text");
  const days = Number(p.days ?? 3);
  if (![1, 3, 7].includes(days)) throw bad("Choose a deadline of 1, 3 or 7 days");
  return { question, opts, days };
}
function postMessage(chatId, user, b) {
  const poll = b.poll ? parsePoll(b.poll) : null;
  const text = poll ? "" : String(b.text || "").trim();
  if (!poll && (!text || text.length > 2000)) throw bad("Write a message (up to 2000 characters)");
  const at = now(), pollId = poll ? crypto.randomUUID() : null;
  return Number(tx(() => {
    const m = run("INSERT INTO messages (chat_id, user_id, text, poll_id, created_at) VALUES (?, ?, ?, ?, ?)", chatId, user.id, text, pollId, at);
    if (poll) {
      run("INSERT INTO polls (id, message_id, question, closes_at) VALUES (?, ?, ?, ?)", pollId, m.lastInsertRowid, poll.question, at + poll.days * DAY);
      poll.opts.forEach((o, i) => run("INSERT INTO poll_options (poll_id, pos, text) VALUES (?, ?, ?)", pollId, i, o));
    }
    return m.lastInsertRowid;
  }));
}
function pollState(pollId, viewerId) {
  const p = one("SELECT * FROM polls WHERE id = ?", pollId);
  const opts = q("SELECT text FROM poll_options WHERE poll_id = ? ORDER BY pos", pollId).map((o) => o.text);
  const counts = opts.map(() => 0);
  for (const r of q("SELECT pos, COUNT(*) AS n FROM poll_votes WHERE poll_id = ? GROUP BY pos", pollId)) counts[r.pos] = r.n;
  const mine = viewerId ? one("SELECT pos FROM poll_votes WHERE poll_id = ? AND user_id = ?", pollId, viewerId) : null;
  const reasons = q("SELECT r.side, r.pos, r.text, r.created_at AS at, u.username AS who FROM poll_reasons r JOIN users u ON u.id = r.user_id WHERE r.poll_id = ? ORDER BY r.created_at DESC LIMIT 100", pollId).reverse();
  return {
    id: p.id, question: p.question, closesAt: p.closes_at, closed: p.closes_at <= now(), options: opts, counts,
    total: counts.reduce((s, n) => s + n, 0), myVote: mine ? mine.pos : null,
    reasons: reasons.map((r) => ({ side: r.side, pos: r.pos, text: r.text, at: r.at, from: r.who })),
  };
}
function messageJson(r, viewerId) {
  return { id: r.id, chatId: r.chat_id, from: r.username, mine: r.user_id === viewerId, text: r.text, at: r.created_at, poll: r.poll_id ? pollState(r.poll_id, viewerId) : null };
}
function broadcastMessage(chatId, id) {
  const row = one("SELECT m.*, u.username FROM messages m JOIN users u ON u.id = m.user_id WHERE m.id = ?", id);
  for (const uid of members(chatId)) push([uid], "msg", { chatId, message: messageJson(row, uid) });
}
function broadcastPoll(chatId, pollId) {
  for (const uid of members(chatId)) push([uid], "poll", { chatId, poll: pollState(pollId, uid) });
}
function pollRow(pollId) {
  const p = one("SELECT p.id, p.closes_at, m.chat_id FROM polls p JOIN messages m ON m.id = p.message_id WHERE p.id = ?", pollId);
  if (!p) throw new HttpError(404, "Not found");
  return p;
}
function vote(poll, u, i) {
  if (poll.closes_at <= now()) throw bad("Voting has closed");
  if (!Number.isInteger(i) || !one("SELECT 1 x FROM poll_options WHERE poll_id = ? AND pos = ?", poll.id, i)) throw bad("Unknown option");
  run("INSERT INTO poll_votes (poll_id, user_id, pos, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (poll_id, user_id) DO UPDATE SET pos = excluded.pos, created_at = excluded.created_at", poll.id, u.id, i, now());
  broadcastPoll(poll.chat_id, poll.id);
}
function addReason(poll, u, b) {
  const side = b.side;
  if (!["for", "against", "other"].includes(side)) throw bad("Choose a side");
  const pos = side === "other" ? -1 : Number(b.i);
  if (side !== "other" && (!Number.isInteger(pos) || !one("SELECT 1 x FROM poll_options WHERE poll_id = ? AND pos = ?", poll.id, pos))) throw bad("Choose the option you mean");
  const text = String(b.text || "").trim();
  if (text.length < 10 || text.length > 300) throw bad("Give your reason in 10 to 300 characters");
  run("INSERT INTO poll_reasons (poll_id, user_id, side, pos, text, created_at) VALUES (?, ?, ?, ?, ?, ?)", poll.id, u.id, side, pos, text, now());
  broadcastPoll(poll.chat_id, poll.id);
}

function events(req, res) {
  const user = me(req);
  if (!user) return send(res, 401, { error: "Log in first" });
  res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.write("retry: 3000\n\n");
  if (!clients.has(user.id)) clients.set(user.id, new Set());
  clients.get(user.id).add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), 25000);
  req.on("close", () => {
    clearInterval(ping);
    const s = clients.get(user.id);
    s.delete(res);
    if (!s.size) clients.delete(user.id);
  });
}

async function api(req, res, url) {
  const m = req.method, p = url.pathname;
  if (m === "POST" && !String(req.headers["content-type"] || "").startsWith("application/json")) throw new HttpError(415, "Send JSON");
  const b = m === "POST" ? await readBody(req) : {};
  const user = me(req);
  const need = () => { if (!user) throw new HttpError(401, "Log in first"); return user; };

  if (m === "POST" && p === "/api/register") {
    if (limited(req, "auth", 20)) throw new HttpError(429, "Too many attempts. Wait a minute.");
    const username = String(b.username || "").trim().toLowerCase(), name = String(b.name || "").trim();
    if (!/^[a-z][a-z0-9_]{2,19}$/.test(username)) throw bad("Username: 3–20 letters, digits or _, starting with a letter");
    if (!name || name.length > 40) throw bad("Write your name (up to 40 characters)");
    if (String(b.password || "").length < 8) throw bad("Password needs at least 8 characters");
    if (one("SELECT 1 x FROM users WHERE username = ?", username)) throw bad("That username is taken");
    const h = hashPass(String(b.password));
    const id = Number(run("INSERT INTO users (username, name, pass_salt, pass_hash, created_at) VALUES (?, ?, ?, ?, ?)", username, name, h.salt, h.hash, now()).lastInsertRowid);
    startSession(res, id);
    return { id, username, name };
  }
  if (m === "POST" && p === "/api/login") {
    if (limited(req, "auth", 20)) throw new HttpError(429, "Too many attempts. Wait a minute.");
    const u = one("SELECT * FROM users WHERE username = ?", String(b.username || "").trim().toLowerCase());
    if (!u || !checkPass(String(b.password || ""), u.pass_salt, u.pass_hash)) throw new HttpError(401, "Wrong username or password");
    startSession(res, u.id);
    return { id: u.id, username: u.username, name: u.name };
  }
  if (m === "POST" && p === "/api/logout") {
    const t = cookieOf(req, "zl_sid");
    if (t) run("DELETE FROM sessions WHERE token_hash = ?", sha(t));
    res.setHeader("Set-Cookie", "zl_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
    return { ok: true };
  }
  if (m === "GET" && p === "/api/me") return need();
  if (m === "GET" && p === "/api/users") {
    const u = need(), term = (url.searchParams.get("q") || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (!term) return { users: [] };
    return { users: q("SELECT username, name FROM users WHERE username LIKE ? AND id <> ? ORDER BY username LIMIT 10", term + "%", u.id) };
  }
  if (m === "GET" && p === "/api/chats") {
    const u = need();
    return { chats: q(`SELECT c.id, o.username, o.name,
        (SELECT CASE WHEN m.poll_id IS NULL THEN m.text ELSE '📊 ' || (SELECT question FROM polls WHERE id = m.poll_id) END FROM messages m WHERE m.chat_id = c.id ORDER BY m.id DESC LIMIT 1) AS last,
        (SELECT MAX(created_at) FROM messages m WHERE m.chat_id = c.id) AS lastAt
      FROM chat_members me
      JOIN chats c ON c.id = me.chat_id
      JOIN chat_members other ON other.chat_id = c.id AND other.user_id <> me.user_id
      JOIN users o ON o.id = other.user_id
      WHERE me.user_id = ? ORDER BY COALESCE(lastAt, 0) DESC`, u.id) };
  }
  if (m === "POST" && p === "/api/chats") {
    const u = need();
    const t = one("SELECT id FROM users WHERE username = ?", String(b.username || "").trim().toLowerCase());
    if (!t) throw new HttpError(404, "No user with that name");
    if (t.id === u.id) throw bad("You can't chat with yourself");
    const ex = one("SELECT a.chat_id AS id FROM chat_members a JOIN chat_members b ON b.chat_id = a.chat_id WHERE a.user_id = ? AND b.user_id = ?", u.id, t.id);
    if (ex) return { id: ex.id };
    return { id: Number(tx(() => {
      const c = run("INSERT INTO chats (created_at) VALUES (?)", now()).lastInsertRowid;
      run("INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)", c, u.id);
      run("INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)", c, t.id);
      return c;
    })) };
  }
  const cm = p.match(/^\/api\/chats\/(\d+)\/messages$/);
  if (cm) {
    const u = need(), chatId = Number(cm[1]);
    mustMember(chatId, u.id);
    if (m === "GET") {
      const rows = q("SELECT m.*, u.username FROM messages m JOIN users u ON u.id = m.user_id WHERE m.chat_id = ? ORDER BY m.id DESC LIMIT 100", chatId).reverse();
      return { messages: rows.map((r) => messageJson(r, u.id)) };
    }
    if (m === "POST") {
      const id = postMessage(chatId, u, b);
      broadcastMessage(chatId, id);
      return { id };
    }
  }
  const pm = p.match(/^\/api\/polls\/([0-9a-f-]{36})\/(vote|reasons)$/);
  if (pm && m === "POST") {
    const u = need(), poll = pollRow(pm[1]);
    mustMember(poll.chat_id, u.id);
    if (pm[2] === "vote") vote(poll, u, Number(b.i));
    else addReason(poll, u, b);
    return { ok: true };
  }
  throw new HttpError(404, "Not found");
}

function staticFile(res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, { error: "Bad path" }); }
  if (rel === "/") rel = "/index.html";
  const file = path.normalize(path.join(PUB, rel));
  if (!file.startsWith(PUB + path.sep)) return send(res, 404, { error: "Not found" });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: "Not found" });
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'",
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (await docstore.handle(req, res, url)) return;
    if (!url.pathname.startsWith("/api/")) return staticFile(res, url.pathname);
    if (req.method === "GET" && url.pathname === "/api/events") return events(req, res);
    return send(res, 200, await api(req, res, url));
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error(e);
    return send(res, 500, { error: "Something went wrong" });
  }
});

migrate();
const HOST = process.env.HOST || "127.0.0.1";
server.listen(PORT, HOST, () => console.log(`ZeppLine: http://localhost:${PORT}`));
