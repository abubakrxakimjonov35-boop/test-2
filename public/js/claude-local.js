/* ZeppLine: sahifa `claude.use('db')` va `claude.use('assets')` ni chaqiradi.
   claude.ai ichida buni claude.ai o'zi beradi; mahalliy serverda (localhost:3000)
   esa shu fayl ularni o'rnini bosadi va hamma narsani serverdagi SQLite ga yozadi. */
(function () {
  "use strict";
  if (window.claude && typeof window.claude.use === "function") return;

  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const fail = (code, message) => { const e = new Error(message || code); e.code = code; return e; };
  const parentOf = (p) => p.slice(0, p.lastIndexOf("/"));
  const lastOf = (p) => p.slice(p.lastIndexOf("/") + 1);

  async function call(body) {
    let r;
    try {
      r = await fetch("/api/db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw fail("unavailable", "Server bilan aloqa yo‘q");
    }
    let j = null;
    try { j = await r.json(); } catch { /* bo'sh javob */ }
    if (!r.ok) throw fail((j && j.code) || (r.status >= 500 ? "unavailable" : "bad_request"), (j && j.error) || "HTTP " + r.status);
    return j;
  }

  /* ---------- snapshotlar ---------- */
  function docSnap(id, data) {
    const exists = data != null;
    return { id, exists, data: () => (exists ? clone(data) : undefined) };
  }
  function querySnap(rows) {
    const docs = rows.map((r) => docSnap(r.id, r.data));
    return {
      docs,
      empty: docs.length === 0,
      size: docs.length,
      metadata: { fromCache: false, hasPendingWrites: false },
      forEach: (fn) => docs.forEach(fn),
    };
  }

  /* ---------- tinglovchilar (onSnapshot) ---------- */
  const listeners = new Set();
  const queued = new Set();
  let flushTimer = null;

  const hit = (L, coll, id) => (L.target.kind === "doc" ? L.target.path === coll + "/" + id : L.target.coll === coll);
  function changed(coll, id) { for (const L of listeners) if (hit(L, coll, id)) refresh(L); }
  function queue(coll, id) {
    queued.add(coll + "\u0000" + id);
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      const items = [...queued];
      queued.clear();
      for (const k of items) { const [c, i] = k.split("\u0000"); changed(c, i); }
    }, 30);
  }

  async function refresh(L) {
    if (L.dead) return;
    if (L.busy) { L.again = true; return; }
    L.busy = true;
    try {
      let snap, sig;
      if (L.target.kind === "doc") {
        const r = await call({ op: "get", path: L.target.path });
        sig = JSON.stringify(r.data == null ? null : r.data);
        snap = docSnap(lastOf(L.target.path), r.data);
      } else {
        const r = await call({ op: "query", coll: L.target.coll, ...L.target.spec });
        sig = JSON.stringify(r.docs);
        snap = querySnap(r.docs);
      }
      L.failed = false;
      if (!L.dead && sig !== L.last) { L.last = sig; L.cb(snap); }
    } catch (e) {
      if (!L.dead && !L.failed && L.errCb) { L.failed = true; try { L.errCb(e); } catch { /* sahifa xatosi */ } }
    } finally {
      L.busy = false;
      if (L.again && !L.dead) { L.again = false; refresh(L); }
    }
  }

  function listen(target, cb, errCb) {
    const L = { target, cb, errCb, last: null, dead: false, busy: false, again: false, failed: false };
    listeners.add(L);
    refresh(L);
    return () => { L.dead = true; listeners.delete(L); };
  }

  let es = null;
  function openStream() {
    if (es || typeof EventSource === "undefined") return;
    es = new EventSource("/api/db/stream");
    es.onmessage = (ev) => { try { const m = JSON.parse(ev.data); queue(m.c, m.i); } catch { /* noto'g'ri xabar */ } };
    es.onopen = () => { for (const L of listeners) refresh(L); };
  }
  // Oqim uzilgan bo'lsa, vaqti-vaqti bilan o'zimiz so'raymiz.
  setInterval(() => {
    if (!listeners.size || (es && es.readyState === 1)) return;
    for (const L of listeners) refresh(L);
  }, 5000);

  /* ---------- hujjat va so'rovlar ---------- */
  function docRef(path) {
    const write = async (body) => { await call(body); changed(parentOf(path), lastOf(path)); };
    return {
      id: lastOf(path),
      path,
      get: async () => docSnap(lastOf(path), (await call({ op: "get", path })).data),
      set: (data, opts) => write({ op: "set", path, data, merge: !!(opts && opts.merge) }),
      update: (data) => write({ op: "update", path, data }),
      delete: () => write({ op: "delete", path }),
      onSnapshot: (cb, errCb) => listen({ kind: "doc", path }, cb, errCb),
      collection: (name) => query(path + "/" + name, { where: [], orderBy: null, desc: false, limit: null }),
    };
  }

  function query(coll, spec) {
    return {
      where: (f, op, v) => query(coll, { ...spec, where: [...spec.where, [f, op, v]] }),
      orderBy: (f, dir) => query(coll, { ...spec, orderBy: f, desc: dir === "desc" }),
      limit: (n) => query(coll, { ...spec, limit: n }),
      get: async () => querySnap((await call({ op: "query", coll, ...spec })).docs),
      onSnapshot: (cb, errCb) => listen({ kind: "query", coll, spec }, cb, errCb),
      add: async (data) => {
        const r = await call({ op: "add", coll, data });
        changed(coll, r.id);
        return docRef(coll + "/" + r.id);
      },
      doc: (id) => docRef(coll + "/" + id),
    };
  }

  const DB = {
    doc: docRef,
    collection: (p) => query(p, { where: [], orderBy: null, desc: false, limit: null }),
  };

  /* ---------- fayllar ---------- */
  const ASSETS = {
    async upload(file, opts) {
      const type = String((opts && opts.type) || (file && file.type) || "").split(";")[0].trim().toLowerCase();
      let r;
      try {
        r = await fetch("/api/assets", {
          method: "POST",
          headers: { "Content-Type": type || "application/octet-stream" },
          body: file,
        });
      } catch {
        throw fail("unavailable", "Server bilan aloqa yo‘q");
      }
      let j = null;
      try { j = await r.json(); } catch { /* bo'sh javob */ }
      if (!r.ok) throw fail((j && j.code) || "unavailable", (j && j.error) || "HTTP " + r.status);
      return { id: j.id, contentType: j.contentType, size: j.size, url: "/_blob/" + j.id };
    },
  };

  let ready = null;
  window.claude = {
    use(name) {
      if (name === "db") {
        if (!ready) {
          ready = call({ op: "ping" })
            .then(() => { openStream(); return DB; })
            .catch((e) => { ready = null; throw e; });
        }
        return ready;
      }
      if (name === "assets") return Promise.resolve(ASSETS);
      return Promise.reject(fail("unavailable", "Unknown capability: " + name));
    },
  };
})();
