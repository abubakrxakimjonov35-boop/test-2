import { api, el } from "./api.js";

const SIDES = [["for", "Uchun"], ["against", "Qarshi"], ["other", "Boshqa variant"]];

export function pollBox(p) {
  const box = el("div", "poll");
  box.dataset.poll = p.id;
  const when = p.closed ? "ovoz berish yopildi" : "yopiladi " + new Date(p.closesAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  box.append(el("strong", "q", p.question), el("div", "meta", `${p.total} ovoz · ${when}`));
  const show = p.myVote !== null || p.closed;
  const opts = el("div", "opts");
  p.options.forEach((text, i) => {
    const b = el("button", "opt" + (p.myVote === i ? " on" : ""));
    b.type = "button";
    b.disabled = p.closed;
    b.append(el("span", null, text));
    if (show) b.append(el("span", "cnt", String(p.counts[i])));
    b.onclick = () => vote(p.id, i);
    opts.append(b);
  });
  box.append(opts);
  if (p.myVote !== null && !p.closed) box.append(el("div", "meta", "boshqa variantni bosib ovozingizni o‘zgartiring"));
  box.append(reasons(p));
  return box;
}

async function vote(id, i) {
  try { await api.post(`/api/polls/${id}/vote`, { i }); }
  catch (e) { alert(e.message); }
}

function reasons(p) {
  const wrap = el("div", "reasons"), tabs = el("div", "tabs"), list = el("div", "rl");
  let tab = "for";
  const paint = () => {
    list.replaceChildren();
    const items = p.reasons.filter((r) => r.side === tab);
    if (!items.length) list.append(el("small", "muted", "Hali sabab yo‘q"));
    for (const r of items.slice(-30)) {
      const line = el("div", "rr");
      line.append(el("small", "muted", "@" + r.from + (r.side === "other" ? "" : " · " + p.options[r.pos])), el("span", null, r.text));
      list.append(line);
    }
    tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  };
  for (const [k, label] of SIDES) {
    const b = el("button", "tab", label);
    b.type = "button";
    b.dataset.tab = k;
    b.onclick = () => { tab = k; paint(); };
    tabs.append(b);
  }
  paint();

  const form = el("div", "rform"), side = el("select", "in"), pick = el("select", "in"), txt = el("input", "in"), err = el("small", "err"), go = el("button", "btn", "Yuborish");
  go.type = "button";
  SIDES.forEach(([k, label]) => side.append(new Option(label, k)));
  p.options.forEach((o, i) => pick.append(new Option(o, i)));
  txt.placeholder = "Sababingiz (kamida 10 belgi)";
  txt.maxLength = 300;
  side.onchange = () => { pick.hidden = side.value === "other"; };
  go.onclick = async () => {
    err.textContent = "";
    try {
      await api.post(`/api/polls/${p.id}/reasons`, { side: side.value, i: Number(pick.value), text: txt.value.trim() });
      txt.value = "";
    } catch (e) { err.textContent = e.message; }
  };
  form.append(side, pick, txt, go, err);
  wrap.append(tabs, list, form);
  return wrap;
}
