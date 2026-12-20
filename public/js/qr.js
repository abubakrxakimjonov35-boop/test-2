/* ZeppLine: QR kod generatori. Tashqi paketsiz. Bayt rejimi, versiya 1-3, tuzatish darajasi M, maska 0.
   Brauzerda window.ZLQR, Node.js da module.exports orqali ishlaydi. */
(function (root) {
  "use strict";

  // Galois maydoni GF(256), birlamchi ko'phad 0x11d
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1; if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  // Reed-Solomon tuzatish kodlari
  function genPoly(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const ng = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) {
        ng[j] ^= g[j];
        ng[j + 1] ^= mul(g[j], EXP[i]);
      }
      g = ng;
    }
    return g;
  }
  function rsEncode(data, n) {
    const g = genPoly(n), r = new Array(n).fill(0);
    for (const d of data) {
      const f = d ^ r[0];
      r.shift(); r.push(0);
      for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f);
    }
    return r;
  }

  // Versiyalar (M darajasi, bitta blok): o'lcham, ma'lumot va tuzatish so'zlari, tekislash markazi, qo'shimcha bitlar
  const VERS = [
    null,
    { size: 21, data: 16, ecc: 10, align: null, rem: 0 },
    { size: 25, data: 28, ecc: 16, align: 18, rem: 7 },
    { size: 29, data: 44, ecc: 26, align: 22, rem: 7 },
  ];
  const FORMAT_M0 = 0x5412; // M darajasi, maska 0 uchun format bitlari (BCH bilan)

  function dataCodewords(bytes, v) {
    const cap = VERS[v].data, total = cap * 8, bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0b0100, 4);                 // bayt rejimi
    put(bytes.length, 8);           // uzunlik
    for (const b of bytes) put(b, 8);
    if (bits.length > total) throw new Error("QR: matn juda uzun");
    for (let i = 0; i < 4 && bits.length < total; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      out.push(b);
    }
    for (let pad = 0xec; out.length < cap; pad = pad === 0xec ? 0x11 : 0xec) out.push(pad);
    return out;
  }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text)));
    let v = 0;
    for (let k = 1; k <= 3; k++) {
      if (bytes.length <= Math.floor((VERS[k].data * 8 - 12) / 8)) { v = k; break; }
    }
    if (!v) throw new Error("QR: matn juda uzun");
    const info = VERS[v], size = info.size;
    const data = dataCodewords(bytes, v);
    const code = data.concat(rsEncode(data, info.ecc));

    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { mod[y][x] = !!dark; fn[y][x] = true; };

    // Vaqt tekisligi (keyin ustidan finder chiziladi)
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    // Finder naqshlari va ajratgichlar
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, dist !== 2 && dist !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    // Tekislash naqshi
    if (info.align) {
      const c = info.align;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
    // Format bitlari
    const fb = i => (FORMAT_M0 >> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, fb(i));
    set(8, 7, fb(6)); set(8, 8, fb(7)); set(7, 8, fb(8));
    for (let i = 9; i <= 14; i++) set(14 - i, 8, fb(i));
    for (let i = 0; i <= 7; i++) set(size - 1 - i, 8, fb(i));
    for (let i = 8; i <= 14; i++) set(8, size - 15 + i, fb(i));
    set(8, size - 8, true); // qora modul

    // Ma'lumot bitlari: o'ngdan chapga, zigzag bilan
    const bits = [];
    for (const b of code) for (let k = 7; k >= 0; k--) bits.push((b >> k) & 1);
    for (let i = 0; i < info.rem; i++) bits.push(0);
    let idx = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!fn[y][x] && idx < bits.length) { mod[y][x] = bits[idx] === 1; idx++; }
        }
      }
    }
    // Maska 0: (x + y) juft bo'lgan ma'lumot modullarini teskari qilish
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!fn[y][x] && (x + y) % 2 === 0) mod[y][x] = !mod[y][x];
    }
    return { version: v, size, modules: mod };
  }

  // Brauzer uchun SVG belgi (matn tugunlari va raqamlar, innerHTML yo'q)
  function svg(text, opts) {
    const o = opts || {}, q = o.quiet === undefined ? 4 : o.quiet;
    const m = encode(text), n = m.size + q * 2, NS = "http://www.w3.org/2000/svg";
    let d = "";
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
      if (m.modules[y][x]) d += "M" + (x + q) + " " + (y + q) + "h1v1h-1z";
    }
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 " + n + " " + n);
    s.setAttribute("shape-rendering", "crispEdges");
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", o.label || "QR code");
    if (o.size) { s.setAttribute("width", String(o.size)); s.setAttribute("height", String(o.size)); }
    const bg = document.createElementNS(NS, "rect");
    bg.setAttribute("width", String(n)); bg.setAttribute("height", String(n)); bg.setAttribute("fill", o.light || "#ffffff");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", o.dark || "#000000");
    s.append(bg, p);
    return s;
  }

  const api = { encode, svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ZLQR = api;
})(typeof window !== "undefined" ? window : null);
