// Router and shells. Hash routes: #/ (candidate), #/results/:sid, #/admin/<page>/<param>
import { S, renderForm, renderResults } from "./pages/candidate.js"; import { pages, NAV, loginPage } from "./pages/admin.js"; import { remote, local } from "./store.js"; import { esc } from "./util.js";
const app = document.getElementById("app");
const go = (h) => (location.hash = h);
document.addEventListener("click", (e) => { const t = e.target.closest("[data-go]"); if (t) go("#/admin/" + t.dataset.go); const m = e.target.closest("#menu"); if (m) document.querySelector("aside")?.classList.toggle("open"); });
async function candidateShell() {
  const cfg = await remote.config(); app.innerHTML = `<a class="skip" href="#main">Skip to content</a><div class="top"><div class="logo" style="padding:0">ScreenFit <small>Dual-purpose screening</small></div><span class="sp"></span><a class="btn o s" href="#/admin/overview">Staff sign in</a></div><main id="main" class="narrow"></main>`; return document.getElementById("main"); }
async function adminShell(page, key, param) {
  const cfg = await remote.config(); if (cfg.remote && !remote.token()) { app.innerHTML = '<main id="main"></main>'; return loginPage(document.getElementById("main")), null; }
  const title = NAV.flatMap((g) => g[1]).find(([k]) => k === key)?.[1] || "Overview";
  app.innerHTML = `<a class="skip" href="#main">Skip to content</a><div class="shell"><aside aria-label="Navigation"><div class="logo">ScreenFit<small>Dual-purpose screening</small></div>${NAV.map(([g, items]) => `<h6>${g}</h6>${items.map(([k, l]) => `<a class="nv ${k === key ? "on" : ""}" href="#/admin/${k}${param && (k === "report" || k.startsWith("panel") || k === "eye") && !k.includes("/") ? "" : ""}">${esc(l)}</a>`).join("")}`).join("")}<h6>CANDIDATE</h6><a class="nv" href="#/">Open the interview</a></aside><div class="wrap"><div class="top"><button class="hb" id="menu" aria-label="Menu">☰</button><h1>${esc(title)}</h1><span class="sp"></span><input id="srch" type="text" placeholder="Search candidates…" aria-label="Search candidates"><span class="chip ${cfg.remote ? "g" : "a"}">${cfg.remote ? "Connected store" : "Local mode · this browser only"}</span><span class="av" aria-hidden="true">SF</span></div><main id="main"></main></div></div>`;
  const s = document.getElementById("srch"); s.onkeydown = (e) => { if (e.key === "Enter") { window.__flt = { level: "", risk: "", status: "", q: s.value }; go("#/admin/candidates"); } }; return document.getElementById("main"); }
async function route() {
  const h = location.hash.replace(/^#/, "") || "/", parts = h.split("?")[0].split("/").filter(Boolean);
  try {
    if (parts[0] === "admin") { const name = parts[1] || "overview", rest = parts.slice(2).join("/"), key = name === "panel" ? `panel/${parts[2] || "a"}` : name, m = await adminShell(name, key, rest); if (!m) return; const fn = pages[name] || pages.overview; await fn(m, name === "panel" ? parts.slice(2).join("/") : parts[2]); window.scrollTo(0, 0); return; }
    if (parts[0] === "results" && parts[1]) { const m = await candidateShell(); await renderResults(m, parts[1], parts[2] || "ov"); window.scrollTo(0, 0); return; }
    if (S.stage === "run" || S.stage === "wrap") return;      // never replace an interview in progress
    const m = await candidateShell(); S.stage = "form"; await renderForm(m);
  } catch (e) { console.error(e); app.innerHTML = `<main class="narrow"><div class="errb">Something went wrong: ${esc(e.message || e)}. <a href="#/">Back to the start</a></div></main>`; }
}
window.addEventListener("hashchange", route); route();
