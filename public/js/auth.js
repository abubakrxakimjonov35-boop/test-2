import { api, el } from "./api.js";

export function authScreen(root, done) {
  let mode = "login";
  const box = el("form", "auth"), tabs = el("div", "tabs");
  const lb = el("button", "tab on", "Kirish"), sb = el("button", "tab", "Ro‘yxatdan o‘tish");
  const user = el("input", "in"), name = el("input", "in"), pass = el("input", "in"), err = el("small", "err"), go = el("button", "btn primary");
  user.placeholder = "Foydalanuvchi nomi (a–z, 0–9, _)";
  name.placeholder = "Ismingiz";
  pass.type = "password"; pass.placeholder = "Parol (kamida 8 belgi)";
  go.type = "submit"; lb.type = "button"; sb.type = "button";
  const setMode = (m) => {
    mode = m;
    lb.classList.toggle("on", m === "login");
    sb.classList.toggle("on", m === "signup");
    name.hidden = m === "login";
    go.textContent = m === "login" ? "Kirish" : "Yaratish";
    err.textContent = "";
  };
  lb.onclick = () => setMode("login");
  sb.onclick = () => setMode("signup");
  box.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = "";
    try {
      await api.post(mode === "login" ? "/api/login" : "/api/register", {
        username: user.value.trim().toLowerCase(), name: name.value.trim(), password: pass.value,
      });
      done();
    } catch (x) { err.textContent = x.message; }
  };
  tabs.append(lb, sb);
  box.append(el("h1", null, "ZeppLine"), tabs, user, name, pass, err, go);
  root.replaceChildren(box);
  setMode("login");
}
