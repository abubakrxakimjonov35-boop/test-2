"use strict";
// ZeppLine: umumiy hujjat ombori (Firestore'ga o'xshash), real vaqt oqimi (SSE) va fayllar.
// Sahifa (public/index.html) public/js/claude-local.js orqali shu yerga ulanadi.
// Hammasi SQLite faylida (data/zeppline.db), yuklangan fayllar data/assets/ papkasida.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { db } = require("./db");

const ASSET_DIR = process.env.ZL_ASSETS || path.join(__dirname, "..", "data", "assets");
fs.mkdirSync(ASSET_DIR, { recursive: true });

const MAX_JSON = 1024 * 1024;
const MAX_ASSET = 25 * 1024 * 1024;
const MAX_STREAMS = 200;
const MAX_ROWS = 5000;
const ASSET_TYPES = new Set([
  "image/png", "image/jpeg", "image/gif", "image/webp",
  "video/mp4", "video/webm", "application/pdf",
  "audio/mpeg", "audio/ogg", "audio/wav", "audio/mp4", "audio/webm",
  "text/csv", "text/markdown", "application/json", "text/plain",
]);
const OPS = new Set(["==", "!=", "<", "<=", ">", ">=", "array-contains", "in"]);
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const HOST = process.env.HOST || "127.0.0.1";
const LOOPBACK_ONLY = ["127.0.0.1", "localhost", "::1"].includes(HOST);
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

class Fail extends Error {
  constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; }
}
const bad = (msg) => new Fail(400, "bad_request", msg || "Bad request");

function reply(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(obj));
}

// Boshqa saytlar (CSRF) va DNS rebinding orqali kelgan so'rovlarni rad etadi.
function guard(req) {
  if (LOOPBACK_ONLY && !LOOPBACK_HOST.test(req.headers.host || "")) throw new Fail(403, "not_granted", "Forbidden host");
  const o = req.headers.origin;
  if (!o) return;
  let h;
  try { h = new URL(o).host; } catch { h = ""; }
  if (h !== req.headers.host) throw new Fail(403, "not_granted", "Forbidden origin");
}

// ---------- yo'llar ----------
function segs(p) {
  if (typeof p !== "string" || !p || p.length > 1000) throw bad("Bad path");
  const s = p.split("/");
  if (s.some((x) => !x || x === "." || x === ".." || x.length > 300)) throw bad("Bad path");
  return s;
}
function docPath(p) {
  const s = segs(p);
  if (s.length % 2) throw bad("Not a document path");
  return { coll: s.slice(0, -1).join("/"), id: s[s.length - 1] };
}
function collPath(p) {
  const s = segs(p);
  if (s.length % 2 === 0) throw bad("Not a collection path");
  return s.join("/");
}

// ---------- ma'lumotlar ----------
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const needData = (v) => { if (!isObj(v)) throw bad("data must be an object"); return v; };
const same = (a, b) => a === b || (a && b && typeof a === "object" && typeof b === "object" && JSON.stringify(a) === JSON.stringify(b));
const field = (o, f) => f.split(".").reduce((a, k) => (a !== null && typeof a === "object" ? a[k] : undefined), o);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function merge(a, b) {
  const out = isObj(a) ? { ...a } : {};
  for (const [k, v] of Object.entries(b)) {
    if (BAD_KEYS.has(k)) continue;
    out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
  }
  return out;
}

function match(a, op, b) {
  if (op === "array-contains") return Array.isArray(a) && a.some((x) => same(x, b));
  if (op === "in") return Array.isArray(b) && b.some((x) => same(a, x));
  if (op === "==") return same(a, b);
  if (op === "!=") return a !== undefined && !same(a, b);
  if (a === undefined || a === null || typeof a !== typeof b) return false;
  if (!["number", "string", "boolean"].includes(typeof a)) return false;
  if (op === "<") return a < b;
  if (op === "<=") return a <= b;
  if (op === ">") return a > b;
  return a >= b;
}

function getDoc(coll, id) {
  const r = db.prepare("SELECT data FROM docs WHERE coll = ? AND id = ?").get(coll, id);
  return r ? JSON.parse(r.data) : null;
}
function putDoc(coll, id, data) {
  db.prepare(
    "INSERT INTO docs (coll, id, data, updated_at) VALUES (?, ?, ?, ?) " +
    "ON CONFLICT(coll, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"
  ).run(coll, id, JSON.stringify(data), Date.now());
  emit(coll, id);
}
function delDoc(coll, id) {
  const r = db.prepare("DELETE FROM docs WHERE coll = ? AND id = ?").run(coll, id);
  if (r.changes) emit(coll, id);
}

function runQuery(q) {
  const coll = collPath(q.coll);
  const where = Array.isArray(q.where) ? q.where : [];
  if (where.length > 10) throw bad("Too many filters");
  for (const w of where) {
    if (!Array.isArray(w) || w.length !== 3 || typeof w[0] !== "string" || !OPS.has(w[1])) throw bad("Bad filter");
  }
  if (q.orderBy != null && typeof q.orderBy !== "string") throw bad("Bad orderBy");
  let rows = db.prepare("SELECT id, data FROM docs WHERE coll = ?").all(coll).map((r) => ({ id: r.id, data: JSON.parse(r.data) }));
  for (const [f, op, v] of where) rows = rows.filter((r) => match(field(r.data, f), op, v));
  if (q.orderBy != null) {
    const dir = q.desc ? -1 : 1;
    rows = rows.filter((r) => field(r.data, q.orderBy) !== undefined);
    rows.sort((x, y) => dir * cmp(field(x.data, q.orderBy), field(y.data, q.orderBy)) || cmp(x.id, y.id));
  } else {
    rows.sort((x, y) => cmp(x.id, y.id));
  }
  const lim = Number.isInteger(q.limit) && q.limit > 0 ? Math.min(q.limit, MAX_ROWS) : MAX_ROWS;
  return rows.slice(0, lim);
}

// ---------- real vaqt oqimi (SSE): o'zgarish haqida xabar beradi ----------
const streams = new Set();
function emit(coll, id) {
  if (!streams.size) return;
  const msg = `data: ${JSON.stringify({ c: coll, i: id })}\n\n`;
  for (const r of streams) { try { r.write(msg); } catch { /* yopilgan ulanish */ } }
}
function openStream(req, res) {
  if (streams.size >= MAX_STREAMS) throw new Fail(503, "unavailable", "Too many streams");
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 1500\n\n");
  streams.add(res);
  const ka = setInterval(() => { try { res.write(": ka\n\n"); } catch { /* yopilgan */ } }, 25000);
  req.on("close", () => { clearInterval(ka); streams.delete(res); });
}

// ---------- JSON so'rovlar ----------
function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0, over = false;
    req.on("data", (c) => {
      if (over) return;
      n += c.length;
      if (n > MAX_JSON) { over = true; reject(new Fail(413, "too_large", "Too large")); req.resume(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (over) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(bad("Bad JSON")); }
    });
    req.on("error", () => reject(bad("Aborted")));
  });
}

async function dbOp(req, res) {
  const b = await readJson(req);
  if (!isObj(b)) throw bad("Bad body");
  switch (b.op) {
    case "ping":
      return reply(res, 200, { ok: true });
    case "get": {
      const { coll, id } = docPath(b.path);
      return reply(res, 200, { data: getDoc(coll, id) });
    }
    case "query":
      return reply(res, 200, { docs: runQuery(b) });
    case "set": {
      const { coll, id } = docPath(b.path);
      let data = needData(b.data);
      data = b.merge ? merge(getDoc(coll, id), data) : merge({}, data);
      putDoc(coll, id, data);
      return reply(res, 200, { ok: true });
    }
    case "update": {
      const { coll, id } = docPath(b.path);
      const patch = needData(b.data);
      const cur = getDoc(coll, id);
      if (!cur) throw new Fail(404, "not_found", "Document not found");
      const next = { ...cur };
      for (const [k, v] of Object.entries(patch)) if (!BAD_KEYS.has(k)) next[k] = v;
      putDoc(coll, id, next);
      return reply(res, 200, { ok: true });
    }
    case "add": {
      const coll = collPath(b.coll);
      const id = crypto.randomBytes(10).toString("hex");
      putDoc(coll, id, merge({}, needData(b.data)));
      return reply(res, 200, { id });
    }
    case "delete": {
      const { coll, id } = docPath(b.path);
      delDoc(coll, id);
      return reply(res, 200, { ok: true });
    }
    default:
      throw bad("Unknown op");
  }
}

// ---------- fayllar ----------
function uploadAsset(req, res) {
  return new Promise((resolve) => {
    const type = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const early = (status, code, msg) => { req.resume(); reply(res, status, { error: msg, code }); resolve(); };
    if (!ASSET_TYPES.has(type)) return early(415, "unsupported_type", "Unsupported type");
    if (Number(req.headers["content-length"]) > MAX_ASSET) return early(413, "too_large", "Too large");

    const id = crypto.randomBytes(16).toString("hex");
    const tmp = path.join(ASSET_DIR, id + ".part");
    const out = fs.createWriteStream(tmp);
    let n = 0, done = false;
    const stop = (status, code, msg) => {
      if (done) return;
      done = true;
      req.unpipe(out); out.destroy(); fs.unlink(tmp, () => {}); req.resume();
      reply(res, status, { error: msg, code });
      resolve();
    };
    req.on("data", (c) => { n += c.length; if (n > MAX_ASSET) stop(413, "too_large", "Too large"); });
    req.on("error", () => stop(400, "bad_request", "Aborted"));
    req.on("aborted", () => stop(400, "bad_request", "Aborted"));
    out.on("error", () => stop(500, "quota_or_state", "Disk error"));
    out.on("finish", () => {
      if (done) return;
      if (!n) return stop(400, "bad_request", "Empty file");
      done = true;
      fs.rename(tmp, path.join(ASSET_DIR, id), (e) => {
        if (e) { fs.unlink(tmp, () => {}); reply(res, 500, { error: "Disk error", code: "quota_or_state" }); return resolve(); }
        db.prepare("INSERT INTO assets (id, type, size, created_at) VALUES (?, ?, ?, ?)").run(id, type, n, Date.now());
        reply(res, 200, { id, contentType: type, size: n });
        resolve();
      });
    });
    req.pipe(out);
  });
}

function serveAsset(req, res, id) {
  if (!/^[0-9a-f]{32}$/.test(id)) throw new Fail(404, "not_found", "Not found");
  const row = db.prepare("SELECT type, size FROM assets WHERE id = ?").get(id);
  if (!row) throw new Fail(404, "not_found", "Not found");
  const file = path.join(ASSET_DIR, id);
  let size;
  try { size = fs.statSync(file).size; } catch { throw new Fail(404, "not_found", "Not found"); }
  let start = 0, end = size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (m && (m[1] || m[2])) {
    if (m[1] === "") start = Math.max(0, size - Number(m[2]));
    else { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); }
    if (start > end || start >= size) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` });
      return res.end();
    }
    status = 206;
  }
  const headers = {
    "Content-Type": row.type,
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  res.writeHead(status, headers);
  if (req.method === "HEAD" || size === 0) return res.end();
  fs.createReadStream(file, { start, end }).on("error", () => res.destroy()).pipe(res);
}

// true qaytarsa, so'rov shu yerda hal qilingan.
async function handle(req, res, url) {
  const p = url.pathname;
  try {
    if (p.startsWith("/_blob/")) {
      if (req.method !== "GET" && req.method !== "HEAD") throw new Fail(405, "bad_request", "Method not allowed");
      serveAsset(req, res, p.slice("/_blob/".length));
      return true;
    }
    if (p === "/api/db/stream" && req.method === "GET") { guard(req); openStream(req, res); return true; }
    if (p === "/api/db" && req.method === "POST") { guard(req); await dbOp(req, res); return true; }
    if (p === "/api/assets" && req.method === "POST") { guard(req); await uploadAsset(req, res); return true; }
    return false;
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    if (!res.headersSent) {
      if (e instanceof Fail) reply(res, e.status, { error: e.message, code: e.code });
      else reply(res, 500, { error: "Something went wrong", code: "unavailable" });
    } else res.end();
    return true;
  }
}

module.exports = { handle };
