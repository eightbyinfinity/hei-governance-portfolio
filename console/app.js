// Statutory Executive Console (12.18): one session store, a guarded router with an error boundary, a frame with
// one menu of ten headings that open on click, a top bar that holds the lens every screen reads through (academic
// year, semester and school), and a ledger indicator that shows the result of a check that actually ran.
import { api, clear, closeDrawer, crumbs, fmtTime, h, icon, openDialog, tabNav, toast } from "./ui.js";
import { signinView } from "./views/signin.js";
import { accountView } from "./views/account.js";
import { systemView } from "./views/system.js";
import { myWorkView } from "./views/mywork.js";
import { councilsView } from "./views/councils.js";
import { academicsView } from "./views/academics.js";
import { dataView } from "./views/data.js";
import { studentsView } from "./views/students.js";
import { qualityView } from "./views/quality.js";
import { researchView } from "./views/research.js";
import { outreachView } from "./views/outreach.js";
import { complianceView } from "./views/compliance.js";
import { recordsView } from "./views/records.js";
import { portfolioView, renderGuide, startExecutiveTour } from "./views/portfolio.js";
import { askDialog } from "./views/copilot.js";
import { openDispatch } from "./views/dispatch.js";
import { teamView, openNotifications } from "./views/team.js";
import { briefView } from "./views/brief.js";
import { homeView } from "./views/home.js";
import { assignView } from "./views/dispatch.js";
import { intakeView } from "./views/intake.js";

import {
  applyContrast, applyDensity, applyMotion, applyTheme,
  currentContrast, currentDensity, currentMotion, currentTheme,
  setContrast, setDensity, setMotion, setTheme,
  storedContrast, storedDensity, storedMotion, storedTheme,
} from "./theme.js";
import { watchEdges } from "./edge.js";
import { locate, visibleMenu } from "./nav.js";
import { setInstitution } from "./inst.js";
import { LANGS, currentLang, setLang, t } from "./i18n.js";

applyTheme(storedTheme());
applyContrast(storedContrast());
applyDensity(storedDensity());
applyMotion(storedMotion());

const RAIL_KEY = "bu-nav-collapsed";
let railCollapsed = (() => { try { return localStorage.getItem(RAIL_KEY) === "1"; } catch { return false; } })();
function applyRailCollapsed(next = railCollapsed) {
  railCollapsed = Boolean(next);
  document.body.classList.toggle("rail-collapsed", railCollapsed);
  try { localStorage.setItem(RAIL_KEY, railCollapsed ? "1" : "0"); } catch { /* private storage */ }
  if (menuRefs?.railBtn) {
    const label = t(railCollapsed ? "Expand sidebar" : "Collapse sidebar");
    menuRefs.railBtn.setAttribute("aria-pressed", String(railCollapsed));
    menuRefs.railBtn.setAttribute("aria-label", label);
    menuRefs.railBtn.setAttribute("data-tip", label);
    menuRefs.railBtn.title = label;
    if (menuRefs.railLabel) menuRefs.railLabel.textContent = label;
  }
}

const root = document.getElementById("app");

// The areas of the console. The menu groups them in the order governance runs (12.14): the executive's own desk,
// statutory governance, academic and research work, then the registers and the system that keep the record.
const SENIOR = (u) => ["caio", "chair", "registrar", "iqac", "auditor"].includes(u.role) || (u.post && u.post.tier <= 3);
const AREAS = [
  { code: "", label: "Home", icon: "home", view: homeView, always: true },
  { code: "inbox", label: "Inbox", icon: "inbox", view: myWorkView, always: true },
  { code: "assign", label: "Assign a task", icon: "plus", view: assignView, show: (u) => canAssignUser(u) },
  { code: "intake", label: "Data & checkpoints", icon: "up", view: intakeView, show: (u) => canAssignUser(u) },
  { code: "brief", label: "Leadership brief", icon: "chart", view: briefView, show: SENIOR },
  { code: "team", label: "Team and tasks", icon: "team", view: teamView, always: true },
  { code: "councils", label: "Councils", icon: "councils", view: councilsView },
  { code: "compliance", label: "Compliance", icon: "compliance", view: complianceView },
  { code: "academics", label: "Academics", icon: "academics", view: academicsView },
  { code: "students", label: "Students", icon: "students", view: studentsView },
  { code: "research", label: "Research", icon: "research", view: researchView },
  { code: "quality", label: "Accreditation", icon: "quality", view: qualityView },
  { code: "records", label: "Records", icon: "records", view: recordsView },
  { code: "outreach", label: "Events and outreach", icon: "outreach", view: outreachView },
  { code: "system", label: "System", icon: "ledger", view: systemView },
  { code: "data", label: "Data custody", icon: "shield", view: dataView, show: (u) => ["caio", "registrar", "chair", "auditor", "iqac"].includes(u.role) },
  { code: "portfolio", label: "Walkthrough", icon: "play", view: portfolioView, always: true, hidden: true },
];
const allowed = (a) => a.always || (a.show ? a.show(session.user) : session.user.areas.includes(a.code));
function canAssignUser(u) { return !!u && !u.must_change && u.role !== "auditor" && (u.role === "caio" || (u.post && u.post.tier < 6)); }

// ------------------------------------------------ session store
const session = { user: null, profile: null, offices: [], work: null, terms: null, lens: { year: null, semester: null },
  ledger: { state: null, at: null, detail: "" } };

// The lens (12.18): the academic year and semester are kept for this browser; the school travels in the address
// (?scope=), so a link to a faculty's page opens on that faculty.
const LENS_KEY = "bu-lens";
function loadLens() {
  const t = session.terms;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(LENS_KEY) || "{}"); } catch { saved = {}; }
  session.lens = { year: t.years.includes(saved.year) ? saved.year : t.current.year,
    semester: ["odd", "even", "year"].includes(saved.semester) ? saved.semester : t.current.semester };
}
function saveLens() { try { localStorage.setItem(LENS_KEY, JSON.stringify(session.lens)); } catch { /* private window: the lens lasts this visit */ } }

function parseHash() {
  const raw = (location.hash || "#/").slice(1);
  const [pathPart, queryPart = ""] = raw.split("?");
  const path = pathPart.split("/").filter(Boolean).map(decodeURIComponent);
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  return { path, query };
}

function makeHref(scope) {
  return (path, extra = {}) => {
    const q = new URLSearchParams();
    if (scope) q.set("scope", scope);
    for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
    const qs = q.toString();
    return `#/${path}${qs ? `?${qs}` : ""}`;
  };
}

async function boot() {
  window.addEventListener("hashchange", () => route());
  window.addEventListener("bu:signed-out", () => { if (session.user) { session.user = null; toast("Your session has ended. Sign in again to continue."); route(); } });
  window.addEventListener("bu:must-change", () => { location.hash = "#/account"; });
  window.addEventListener("bu:lang", () => { shellEl = null; menuRefs = null; lastKey = ""; route({ keepScroll: true }); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuEl?.classList.contains("open")) { setMobileMenu(false); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && session.user && !session.user.must_change) { e.preventDefault(); openPalette(); }
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyA" && canDispatch()) { e.preventDefault(); location.hash = "#/assign"; }
  });
  try { session.profile = await api("/api/public/profile"); }
  catch (err) { clear(root).append(h("div", { class: "page", style: { padding: "48px 24px" } }, h("div", { class: "notice bad", role: "alert" }, err.message))); return; }
  document.title = `${session.profile.institution.name}, ${session.profile.institution.product}`;
  setInstitution(session.profile.institution);
  await loadSession();
  route();
}

async function loadSession() {
  try { session.user = (await api("/api/auth/session")).user; } catch { session.user = null; }
  if (session.user && !session.user.must_change) {
    try { session.offices = await api("/api/offices"); } catch { session.offices = []; }
    session.terms = await loadTerms();
    loadLens();
  }
}

// The term list drives the ribbon; a failed first request is retried twice so the year list is never left empty.
async function loadTerms() {
  for (let i = 0; i < 3; i += 1) {
    try { const t = await api("/api/terms"); if (t?.years?.length) return t; } catch (err) { console.warn("Academic years could not be loaded", err?.message || err); }
    await new Promise((r) => setTimeout(r, 300 * (i + 1)));
  }
  return { years: [], current: { year: null, semester: "year" }, semesters: [], schools: [] };
}

export async function signedIn() {
  await loadSession();
  shellEl = null; menuRefs = null;
  location.hash = session.user?.must_change || session.user?.two_step?.due ? "#/account" : "#/";
  route();
  if (session.user && !session.user.must_change) checkLedger();
}

export async function signOut() {
  closeDrawer();
  document.body.classList.remove("rail-collapsed");
  try { await api("/api/auth/logout", { method: "POST" }); } catch { /* already signed out */ }
  session.user = null; session.work = null; session.ledger = { state: null, at: null, detail: "" };
  shellEl = null; menuRefs = null;
  location.hash = "#/";
  route();
  toast("Signed out.");
}

// ------------------------------------------------ router with guard, smooth swap and error boundary
let shellEl = null, mainEl, menuEl, menuBackdropEl, menuBtnEl, scopeEl, ledgerEl, bellEl, ribbonEl, stateEl, lastKey = "", lastArea = "";
const routeScroll = new Map();
const histStack = [];

function setMobileMenu(open) {
  if (!menuEl) return;
  const next = Boolean(open);
  menuEl.classList.toggle("open", next);
  menuBackdropEl?.classList.toggle("open", next);
  menuBtnEl?.setAttribute("aria-expanded", String(next));
  document.body.classList.toggle("menu-drawer-open", next);
}

// What kind of year the ribbon is showing: one with published figures, one where only the registers speak, or one
// that has not started. Nothing is carried over from another year.
function renderYearState() {
  if (!stateEl || !session.terms) return;
  const y = session.lens.year, t0 = session.terms;
  const [label, kind] = t0.last_published && y <= t0.last_published ? [t("Published figures"), "ok"]
    : y <= t0.current.year ? [t("Live registers"), "seal"] : [t("Not started"), "warn"];
  stateEl.className = `year-state chip ${kind}`;
  stateEl.textContent = label;
}

export async function route({ keepScroll = false } = {}) {
  if (!session.profile) return;   // a hash change during start-up: boot() routes once the profile has loaded
  closeDrawer();
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  const { path, query } = parseHash();
  if (!session.user) {
    document.body.classList.remove("rail-collapsed");
    shellEl = null; clear(root).append(signinView({ profile: session.profile, onSignedIn: signedIn })); return;
  }
  if ((session.user.must_change || session.user.two_step?.due) && path[0] !== "account") { location.hash = "#/account"; return; }

  const area = path[0] === "account" ? { code: "account", label: "Your account", view: accountView, always: true }
    : AREAS.find((a) => a.code === (path[0] || ""));
  if (!area || !allowed(area)) { location.hash = "#/"; return; }

  const scope = session.user.must_change ? null : (query.scope || "").toUpperCase() || null;
  if (scope && !facultyCodes().includes(scope)) { location.hash = makeHref(null)(path.join("/")); return; }
  // 14.0-d: if the year list could not be loaded at sign-in (a slow or interrupted request), try again on the next
  // page and rebuild the ribbon, rather than leaving the year empty for the rest of the visit.
  if (!session.user.must_change && !session.terms?.years?.length) {
    session.terms = await loadTerms();
    if (session.terms.years.length) { loadLens(); shellEl = null; }
  }
  if (!shellEl) renderShell();
  updateShell(area.code, scope);

  const curHash = location.hash || "#/";
  const yBefore = window.scrollY;
  if (lastKey) routeScroll.set(lastKey, yBefore);
  let goingBack = false;
  if (!histStack.length) histStack.push(curHash);
  else if (histStack[histStack.length - 1] !== curHash) {
    if (histStack.length >= 2 && histStack[histStack.length - 2] === curHash) { histStack.pop(); goingBack = true; }
    else { histStack.push(curHash); if (histStack.length > 60) histStack.shift(); }
  }

  const key = `${path.join("/")}|${scope}`;
  const sameView = key === lastKey;
  const sameArea = lastArea === area.code && !sameView;
  lastKey = key;
  lastArea = area.code;
  const ctx = {
    user: session.user, profile: session.profile, offices: session.offices, scope, path, query,
    href: makeHref(scope), faculties: session.profile.institution.faculties || [],
    facultyName: (code) => (session.profile.institution.faculties || []).find((f) => f.code === code)?.name || code,
    officeName: (code) => session.offices.find((o) => o.code === code)?.name || code,
    reload: () => route({ keepScroll: true }),
    refreshWork: () => refreshWork(),
    checkLedger: () => checkLedger(),
    sectionBar: (areaName, current, viewTabs) => sectionBar(areaName, current, viewTabs, scope),
    where: (areaName, current) => locate(areaName, current, session.user),
    terms: session.terms,
    lens: { ...session.lens, school: scope || "all" },
    setYear: (y) => { session.lens.year = y; saveLens(); const el = document.getElementById("lens-year"); if (el) el.value = y; renderYearState(); lastKey = ""; route({ keepScroll: true }); },
    lensQuery: () => new URLSearchParams({ ...(session.lens.year ? { year: session.lens.year } : {}), semester: session.lens.semester || "year", ...(scope ? { school: scope } : {}) }).toString(),
    ledger: session.ledger,
  };
  const tabElBefore = mainEl.querySelector('.section-bar [aria-current="page"], .tabs [aria-selected="true"]');
  const tabRectBefore = sameArea && tabElBefore ? tabElBefore.getBoundingClientRect() : null;
  mainEl.setAttribute("aria-busy", "true");
  document.body.classList.add("is-navigating");
  try {
    const page = await area.view(ctx);
    if (keepScroll || sameView || sameArea || goingBack) page.classList.add("settled");
    const crumbsEl = page.querySelector(".crumbs");
    if (crumbsEl && (histStack.length > 1 || crumbsEl.querySelectorAll("a").length > 0)) {
      const parentA = [...crumbsEl.querySelectorAll("a")].pop();
      const backBtn = h("button", {
        type: "button",
        class: "btn small link crumb-back",
        onclick: () => {
          if (histStack.length > 1) history.back();
          else if (parentA) location.hash = parentA.getAttribute("href");
        },
      }, icon("chevron", 14), "Back");
      crumbsEl.prepend(backBtn);
    }
    mainEl.replaceChildren(page);
    if (tabRectBefore && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const tabElAfter = mainEl.querySelector('.section-bar [aria-current="page"], .tabs [aria-selected="true"]');
      if (tabElAfter) {
        const afterRect = tabElAfter.getBoundingClientRect();
        const dx = tabRectBefore.left - afterRect.left;
        if (Math.abs(dx) > 2 && Math.abs(dx) < 900) {
          tabElAfter.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 190, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        }
      }
    }
    renderGuide();
  } catch (err) {
    if (err.status === 401) return;
    const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
    console.error(`[console error ${ref}]`, err);
    clear(mainEl).append(h("div", { class: "page settled" },
      h("div", { class: "panel error-panel stack", role: "alert" },
        h("h1", { tabindex: "-1", class: "page-title" }, t("This page could not be loaded")),
        h("p", {}, err.status === 403 ? err.message : err.status ? `The server said: ${err.message}` : "Something went wrong while building this page. The rest of the console still works."),
        h("p", { class: "small muted" }, `Error reference ${ref}. Quote it if you report this.`),
        h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: () => route() }, t("Try again")), h("a", { class: "btn", href: "#/" }, t("Go to Home"))))));
  } finally {
    mainEl.removeAttribute("aria-busy");
    document.body.classList.remove("is-navigating");
  }
  const activeMenu = menuEl?.querySelector("[aria-current='page']");
  if (activeMenu && menuEl && menuEl.scrollHeight > menuEl.clientHeight + 4) {
    const mr = menuEl.getBoundingClientRect();
    const ar = activeMenu.getBoundingClientRect();
    if (ar.top < mr.top + 10 || ar.bottom > mr.bottom - 10) {
      const target = menuEl.scrollTop + (ar.top - mr.top) - Math.max(24, (mr.height - ar.height) / 2);
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      menuEl.scrollTo({ top: Math.max(0, target), behavior: reduced ? "auto" : "smooth" });
    }
  }
  if (keepScroll || sameView) window.scrollTo(0, yBefore);
  else if (goingBack && routeScroll.has(key)) window.scrollTo(0, routeScroll.get(key));
  else if (sameArea) window.scrollTo(0, Math.min(yBefore, 96));
  else { window.scrollTo(0, 0); mainEl.querySelector(".page-title")?.focus({ preventScroll: true }); }
  refreshWork();
}

// The console's mark: an open register under a ruled cover, drawn in white on the brand square.
function markSvg() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "#FFFFFF", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round" })) svg.setAttribute(k, v);
  for (const d of ["M4 15l8-3 8 3V7l-8-3-8 3z", "M12 4v8", "M9 19l3 2 3-2"]) { const p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.append(p); }
  return svg;
}

function facultyCodes() { return (session.profile.institution.faculties || []).map((f) => f.code); }

// ------------------------------------------------ frame
function renderShell() {
  const inst = session.profile.institution;
  const u = session.user;
  menuEl = h("nav", { class: "menu", id: "menu", "aria-label": "Main" });
  const themeBtn = h("button", { class: "bar-btn theme-switch", type: "button", onclick: () => setTheme(currentTheme() === "light" ? "dark" : "light") });
  const showTheme = () => {
    const light = currentTheme() === "light";
    themeBtn.replaceChildren(icon(light ? "moon" : "sun", 18));
    themeBtn.setAttribute("aria-label", t(light ? "Switch to the dark theme" : "Switch to the light theme"));
  };
  themeBtn.addEventListener("themechange", showTheme);
  showTheme();
  mainEl = h("main", { id: "main", tabindex: "-1" });
  menuBtnEl = h("button", { class: "bar-btn menu-toggle", type: "button", "aria-controls": "menu", "aria-expanded": "false", "aria-label": t("Menu"),
    onclick: () => setMobileMenu(!menuEl.classList.contains("open")) }, icon("menu"));
  menuBackdropEl = h("div", { class: "menu-backdrop", "aria-hidden": "true", onclick: () => setMobileMenu(false) });
  // The lens: academic year, semester and school, read by every screen.
  scopeEl = h("select", { id: "lens-school", "aria-label": t("School"), onchange: () => {
    const { path, query } = parseHash();
    location.hash = makeHref(scopeEl.value || null)(path.join("/"), Object.fromEntries(Object.entries(query).filter(([k]) => k !== "scope" && k !== "open")));
  } }, h("option", { value: "" }, t("Whole university")), (inst.faculties || []).map((f) => h("option", { value: f.code }, f.name)));
  const yearEl = h("select", { id: "lens-year", "aria-label": t("Academic year"), onchange: () => { session.lens.year = yearEl.value; saveLens(); renderYearState(); lastKey = ""; route({ keepScroll: true }); } },
    (session.terms?.years || []).map((y) => h("option", { value: y, selected: y === session.lens.year }, y)));
  const semEl = h("select", { id: "lens-semester", "aria-label": t("Semester"), onchange: () => { session.lens.semester = semEl.value; saveLens(); lastKey = ""; route({ keepScroll: true }); } },
    [["odd", t("Odd, July to December")], ["even", t("Even, January to June")], ["year", t("Whole year")]].map(([v, l]) => h("option", { value: v, selected: v === session.lens.semester }, l)));
  // 14.0: the context ribbon, above every workspace: year, semester, school, what kind of year it is, and Reset.
  const lensPart = (label, el) => h("label", { class: "lens-part" }, h("span", { class: "lens-label" }, label), el);
  stateEl = h("span", { class: "year-state", role: "status" });
  const resetBtn = h("button", { class: "btn small link", type: "button", onclick: () => {
    session.lens = { year: session.terms.current.year, semester: session.terms.current.semester }; saveLens();
    yearEl.value = session.lens.year; semEl.value = session.lens.semester;
    const { path, query } = parseHash();
    lastKey = "";
    location.hash = makeHref(null)(path.join("/"), Object.fromEntries(Object.entries(query).filter(([k]) => k !== "scope" && k !== "open")));
    route({ keepScroll: true });
  } }, t("Reset"));
  ribbonEl = h("div", { class: "ribbon", role: "group", "aria-label": t("What you are looking at") },
    h("div", { class: "lens" }, lensPart(t("Academic year"), yearEl), h("span", { class: "lens-sep", "aria-hidden": "true" }), lensPart(t("Semester"), semEl),
      h("span", { class: "lens-sep", "aria-hidden": "true" }), lensPart(t("School"), scopeEl)),
    stateEl, resetBtn);
  renderYearState();
  const langSel = h("select", { class: "bar-select lang-switch", "aria-label": t("Language"), title: t("Language"), onchange: () => setLang(langSel.value) },
    LANGS.map((l) => h("option", { value: l.code, selected: l.code === currentLang(), lang: l.code }, l.short)));
  ledgerEl = h("button", { class: "bar-btn ledger-state", type: "button", onclick: () => checkLedger(true) });
  bellEl = h("button", { class: "bar-btn bell", type: "button", onclick: () => openNotifications({ onRead: () => refreshBell() }) });
  renderBell(u.post?.unread || 0);
  const topTabs = u.must_change ? null : h("nav", { class: "topbar-nav", "aria-label": t("Primary workspaces") }, [
    { area: "", route: "", icon: "home", label: t("Desk") },
    { area: "inbox", route: "inbox", icon: "inbox", label: t("Tasks") },
    { area: "quality", route: "quality/overview", icon: "quality", label: t("Readiness") },
    { area: "intake", route: "intake", icon: "up", label: t("Intake") },
  ].filter((x) => !x.area || areaOk(x.area)).map((x) => h("a", {
    class: "top-tab",
    href: makeHref(null)(x.route),
    "data-top-area": x.area || "home",
    title: x.label,
  }, icon(x.icon, 16), h("span", { class: "top-tab-label" }, x.label))));

  const header = h("header", { class: "topbar" },
    menuBtnEl,
    h("a", { class: "brand", href: "#/", "aria-label": `${inst.name}, ${t("Home")}` },
      h("span", { class: "brand-mark", "aria-hidden": "true" }, markSvg()),
      h("span", { class: "brand-text" }, h("span", { class: "brand-name" }, inst.name), " ", h("span", { class: "brand-product" }, inst.product))),
    u.demo ? h("span", { class: "demo-pill", title: t("Demonstration mode: sample records, signed in by role, on this computer only."), tabindex: "0" }, t("Demonstration")) : null,
    topTabs,
    h("span", { class: "bar-spacer" }),
    u.must_change ? null : h("button", { class: "bar-btn icon-ghost", type: "button", onclick: openPalette, "aria-keyshortcuts": "Control+K", "aria-label": `${t("Search")} (Ctrl+K)`, title: `${t("Search")} (Ctrl+K)` },
      icon("search", 17), h("span", { class: "sr-only" }, t("Search"))),
    u.must_change ? null : h("button", { class: "bar-btn icon-ghost ask-btn", type: "button", onclick: () => askDialog({}), "aria-label": t("Ask"), title: t("Ask") },
      icon("spark", 17), h("span", { class: "sr-only" }, t("Ask"))),
    !canDispatch() ? null : h("a", { class: "bar-btn accent", href: "#/assign", "aria-keyshortcuts": "Alt+A",
      title: `${t("Assign a task")} (Alt+A)` }, icon("plus", 16), h("span", { class: "search-label" }, t("Assign"))),
    u.must_change ? null : ledgerEl,
    u.must_change || !u.post ? null : bellEl,
    langSel,
    u.must_change ? null : h("button", { class: "bar-btn icon-ghost display-a11y-btn", type: "button",
      "aria-label": t("Display and accessibility"), title: t("Display and accessibility"), onclick: openDisplaySettings },
      h("span", { class: "aa-glyph", "aria-hidden": "true" }, "Aa")),
    u.must_change ? null : h("button", { class: "bar-btn icon-ghost help-btn", type: "button", "aria-label": t("Help"), title: t("Help"), onclick: openHelp }, icon("help", 17)),
    themeBtn,
    h("a", { class: "bar-btn account-pill", href: "#/account", title: t("Your account") }, icon("user", 16), h("span", { class: "user-label" }, u.post ? u.post.short : u.display_name.split(",")[0])));
  shellEl = h("div", {},
    h("a", { class: "skip", href: "#main", onclick: (e) => { e.preventDefault(); mainEl.focus(); } }, t("Skip to content")),
    header,
    h("div", { class: "shell" }, u.must_change ? h("div", {}) : [menuBackdropEl, menuEl],
      h("div", { class: "workspace" }, u.must_change ? null : ribbonEl, mainEl)));
  menuRefs = null;
  clear(root).append(shellEl);
  applyRailCollapsed(railCollapsed);
  renderLedger();
  if (!u.must_change && session.ledger.state === null) checkLedger();
}

// Persistent stateful sidebar (13.4): built once per session/language, updated in-place so transitions,
// accordions, chevron motion and hover/focus states work smoothly with zero DOM thrashing.
const areaOk = (code) => { const a = AREAS.find((x) => x.code === code); return !!a && allowed(a); };
const modOk = (r) => {
  const m = session.profile?.modules;
  if (!m) return true;
  if (r === "quality/nabh" && m.nabh === false) return false;
  if (r === "quality/nba" && m.nba === false) return false;
  if (r === "quality/nirf" && m.nirf === false) return false;
  if (r === "quality/aishe" && m.aishe === false) return false;
  if (r === "students/abc" && m.abc_apaar === false) return false;
  return true;
};
const expandedGroups = new Set();
let openFor = "", menuRefs = null;

function buildMenuTree(u, menu, scope) {
  const entries = menu.map((m) => {
    if (m.single) {
      const p = m.pages[0];
      const countEl = h("span", { class: "count", hidden: true });
      const a = h("a", {
        class: "m-top",
        href: makeHref(scope)(p.routes[0].route),
        "data-tip": t(p.label),
        title: t(p.label),
        onclick: () => setMobileMenu(false),
      }, icon(m.icon), h("span", { class: "label" }, t(p.label)), countEl);
      const li = h("li", { "data-code": m.code }, a);
      return { single: true, m, p, li, a, countEl };
    }

    const firstRoute = m.pages[0]?.routes?.[0]?.route || "";
    const countEl = h("span", { class: "count", hidden: true });
    const navLink = h("a", {
      class: "m-head",
      href: makeHref(scope)(firstRoute),
      "data-tip": t(m.label),
      title: t(m.label),
      onclick: () => {
        expandedGroups.clear();
        expandedGroups.add(m.code);
        setMobileMenu(false);
      },
    }, icon(m.icon), h("span", { class: "label" }, t(m.label)), countEl);

    const togBtn = h("button", {
      class: "m-toggle",
      type: "button",
      "aria-expanded": "false",
      "aria-controls": `m-${m.code}`,
      "aria-label": `${t(m.label)} submenu`,
      onclick: (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (expandedGroups.has(m.code)) expandedGroups.delete(m.code);
        else expandedGroups.add(m.code);
        syncMenuStates();
      },
    }, h("span", { class: "m-chev", "aria-hidden": "true" }, icon("chevron", 16)));

    const headRow = h("div", { class: "m-head-row" }, navLink, togBtn);
    const subPages = m.pages.map((p) => {
      const pCount = h("span", { class: "count", hidden: true });
      const a = h("a", {
        class: "m-page",
        href: makeHref(scope)(p.routes[0].route),
        onclick: () => setMobileMenu(false),
      }, h("span", { class: "label" }, t(p.label)), pCount);
      return { p, a, countEl: pCount };
    });
    const subShell = h("div", { class: "m-sub-shell", id: `m-${m.code}` },
      h("div", { class: "m-sub-inner" },
        h("ul", { class: "m-sub" }, subPages.map((sp) => h("li", {}, sp.a)))));
    const li = h("li", { "data-code": m.code }, headRow, subShell);
    return { single: false, m, li, headRow, navLink, countEl, togBtn, subShell, subPages };
  });

  const railLabel = h("span", { class: "rail-label" }, t(railCollapsed ? "Expand sidebar" : "Collapse sidebar"));
  const railBtn = h("button", {
    class: "menu-rail-btn",
    type: "button",
    "aria-pressed": String(railCollapsed),
    "aria-label": t(railCollapsed ? "Expand sidebar" : "Collapse sidebar"),
    "data-tip": t(railCollapsed ? "Expand sidebar" : "Collapse sidebar"),
    title: t(railCollapsed ? "Expand sidebar" : "Collapse sidebar"),
    onclick: () => applyRailCollapsed(!railCollapsed),
  }, icon("panel-left", 16), railLabel);
  const railRow = h("div", { class: "menu-rail-row" }, railBtn);
  const footAlert = h("a", {
    class: "menu-foot-alert",
    href: makeHref(scope)("inbox", { bucket: "overdue" }),
    hidden: true,
    onclick: () => setMobileMenu(false),
  });
  const foot = h("div", { class: "menu-foot" },
    footAlert,
    h("strong", {}, u.post ? u.post.title : u.role_label),
    h("span", {}, u.role === "caio" ? t("Custodian of the university's data. May assign work to any post.") : u.role_label));
  clear(menuEl).append(railRow, h("ul", { class: "m-list" }, entries.map((e) => e.li)), foot);
  return { userKey: `${u.login}|${menu.length}`, entries, footAlert, railBtn, railLabel };
}

let lastMenuState = { here: null, counts: {}, scope: null };
function syncMenuStates() {
  if (!menuRefs) return;
  const { here, counts, scope } = lastMenuState;
  const urgent = counts[""] || 0;
  if (menuRefs.footAlert) {
    menuRefs.footAlert.hidden = !urgent;
    if (urgent) {
      menuRefs.footAlert.href = makeHref(scope)("inbox", { bucket: "overdue" });
      menuRefs.footAlert.replaceChildren(
        h("span", { class: "mfa-dot", "aria-hidden": "true" }),
        h("span", { class: "mfa-txt" }, `${t("Inbox")}: ${urgent}`),
      );
    }
  }
  const pageCount = (p) => p.routes.reduce((n, r) => n + (r.route === "inbox" ? counts[""] || 0 : 0), 0);
  for (const ent of menuRefs.entries) {
    if (ent.single) {
      const current = !!here && here.heading.code === ent.m.code && here.page.label === ent.p.label;
      const n = pageCount(ent.p);
      ent.a.classList.toggle("here", current);
      if (current) ent.a.setAttribute("aria-current", "page");
      else ent.a.removeAttribute("aria-current");
      ent.a.href = makeHref(scope)(ent.p.routes[0].route);
      ent.countEl.hidden = !n;
      if (n) {
        ent.countEl.textContent = String(n);
        ent.countEl.setAttribute("aria-label", `${n} waiting for you`);
      }
      continue;
    }
    const open = expandedGroups.has(ent.m.code);
    const holdsHere = here?.heading.code === ent.m.code;
    const total = ent.m.pages.reduce((n, p) => n + pageCount(p), 0);
    const firstRoute = ent.m.pages[0]?.routes?.[0]?.route || "";
    ent.li.classList.toggle("open", open);
    ent.headRow.classList.toggle("holds", holdsHere);
    ent.navLink.classList.toggle("holds", holdsHere);
    ent.navLink.href = makeHref(scope)(firstRoute);
    ent.togBtn.classList.toggle("open", open);
    ent.togBtn.setAttribute("aria-expanded", String(open));
    ent.subShell.inert = !open;
    ent.subShell.setAttribute("aria-hidden", String(!open));
    ent.countEl.hidden = !(!open && total);
    if (!open && total) ent.countEl.textContent = String(total);
    for (const sp of ent.subPages) {
      const current = !!here && here.heading.code === ent.m.code && here.page.label === sp.p.label;
      const pn = pageCount(sp.p);
      sp.a.classList.toggle("here", current);
      if (current) sp.a.setAttribute("aria-current", "page");
      else sp.a.removeAttribute("aria-current");
      sp.a.href = makeHref(scope)(sp.p.routes[0].route);
      sp.countEl.hidden = !pn;
      if (pn) {
        sp.countEl.textContent = String(pn);
        sp.countEl.setAttribute("aria-label", `${pn} waiting for you`);
      }
    }
  }
}

function updateShell(areaCode, scope) {
  if (scopeEl) scopeEl.value = scope || "";
  document.querySelectorAll(".topbar-nav .top-tab").forEach((a) => {
    const target = a.dataset.topArea || "home";
    const activeTop = (areaCode === "" || areaCode === "home") ? target === "home" : areaCode === target;
    if (activeTop) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
    const routeMap = { home: "", inbox: "inbox", quality: "quality/overview", intake: "intake" };
    if (routeMap[target] !== undefined) a.href = makeHref(scope)(routeMap[target]);
  });
  const counts = menuCounts();
  const { path } = parseHash();
  const u = session.user;
  const here = areaCode === "account" ? null : locate(areaCode, path[1], u);
  const menu = visibleMenu(u, areaOk, modOk);
  const pageKey = here ? `${here.heading.code}|${here.page.label}` : "";
  if (pageKey !== openFor) {
    openFor = pageKey;
    if (here) { expandedGroups.clear(); expandedGroups.add(here.heading.code); }
  }
  const userKey = `${u.login}|${menu.length}`;
  if (!menuRefs || menuRefs.userKey !== userKey) menuRefs = buildMenuTree(u, menu, scope);
  lastMenuState = { here, counts, scope };
  syncMenuStates();
}

// The tabs (12.18): when a page gathers several sections, they show inside it as one row of tabs, and nothing else.
// Views call it through ctx.sectionBar; a view's own tab counts (for example "3 to review") are carried across.
function sectionBar(area, current, viewTabs = [], scope) {
  const u = session.user;
  const here = locate(area, current, u);
  if (!here) return null;
  const routes = here.page.routes.filter((r) => (!r.only || r.only(u)) && areaOk(r.route.split("/")[0] || ""));
  if (routes.length < 2) return h("span", { hidden: true });
  const counts = Object.fromEntries(viewTabs.map((x) => [`${area}/${x.id}`, x.n]));
  return tabNav(routes.map((r) => ({ id: r.route, label: t(r.label), href: makeHref(scope)(r.route), n: counts[r.route] ?? null })),
    here.route.route, `${t(here.page.label)}: ${t("sections")}`);
}

function canDispatch() { return canAssignUser(session.user); }

function renderBell(n) {
  if (!bellEl) return;
  bellEl.setAttribute("aria-label", n ? `${n} unread notifications` : "Notifications");
  bellEl.title = n ? `${n} unread notifications` : "Notifications";
  clear(bellEl).append(...[icon("bell", 18), n ? h("span", { class: "badge-count", "aria-hidden": "true" }, n > 99 ? "99+" : String(n)) : null].filter(Boolean));
}

async function refreshBell() {
  if (!session.user?.post) return;
  try { const r = await api("/api/notifications"); renderBell(r.unread); } catch { /* keep the last count */ }
}

// Counts only what waits for this officer, from My work.
function menuCounts() {
  const out = {};
  for (const i of session.work?.items || []) {
    const area = i.route.replace(/^#\//, "").split(/[/?]/)[0] || "";
    out[area] = (out[area] || 0) + 1;
  }
  out[""] = (session.work?.items || []).length;
  return out;
}

async function refreshWork() {
  if (!session.user || session.user.must_change) return;
  try {
    session.work = await api("/api/mywork");
    refreshBell();
    const { path, query } = parseHash();
    if (menuEl) updateShell(AREAS.find((a) => a.code === (path[0] || ""))?.code ?? path[0], (query.scope || "").toUpperCase() || null);
  } catch { /* the menu keeps its last counts */ }
}

// ------------------------------------------------ ledger indicator: the result of a real check
async function checkLedger(announce = false) {
  if (!session.user || session.user.must_change) return;
  session.ledger.state = "checking"; renderLedger();
  try {
    const r = await api("/api/ledger/verify");
    session.ledger = { state: r.ok, at: new Date().toISOString(), detail: r.ok ? `${r.entries} entries, every signature valid` : `Fails at entry ${r.broken_at}: ${r.reason}` };
    if (announce) toast(r.ok ? `Ledger verified: ${r.entries} entries, every signature valid.` : `Ledger check failed at entry ${r.broken_at}.`, r.ok ? "" : "bad");
  } catch (err) {
    session.ledger = { state: null, at: null, detail: err.message };
  }
  renderLedger();
}

function renderLedger() {
  if (!ledgerEl) return;
  const l = session.ledger;
  ledgerEl.className = `bar-btn ledger-state ${l.state === true ? "ok" : l.state === false ? "bad" : ""}`;
  const time = l.at ? new Date(l.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
  const text = l.state === "checking" ? t("Checking ledger…") : l.state === true ? `${t("Ledger verified")} ${time}` : l.state === false ? t("Ledger mismatch") : t("Ledger not checked");
  ledgerEl.title = l.state === true || l.state === false ? `${l.detail}. Checked ${fmtTime(l.at)}. Select to check again.` : "Select to verify every ledger signature now.";
  // One ring goes out from the dot when a check has just finished, not continuously.
  const fresh = l.state === true && l.at && Date.now() - new Date(l.at).getTime() < 3000;
  clear(ledgerEl).append(h("span", { class: `dot${fresh ? " ping" : ""}`, "aria-hidden": "true" }), h("span", { class: "ledger-label" }, text), h("span", { class: "sr-only" }, ledgerEl.title));
}

// ------------------------------------------------ help: the tours and the keys live here, not on the daily screens
function openDisplaySettings() {
  if (document.querySelector("dialog[open]")) return;
  const host = h("div", { class: "stack display-a11y-grid" });
  const seg = (label, current, options, onPick) => h("div", { class: "da-row" },
    h("span", { class: "da-label" }, label),
    h("div", { class: "da-seg", role: "group", "aria-label": label },
      options.map(([val, txt]) => h("button", {
        type: "button",
        class: `da-opt${current === val ? " is-on" : ""}`,
        "aria-pressed": String(current === val),
        onclick: () => { onPick(val); render(); },
      }, txt))));
  const render = () => {
    clear(host).append(
      seg("Surface palette", currentTheme(), [["light", "Register Paper"], ["dark", "Obsidian Dark"]], (v) => setTheme(v)),
      seg("Contrast standard", currentContrast(), [["normal", "Standard AA"], ["hc", "High Contrast AAA"]], (v) => setContrast(v)),
      seg("Reading density", currentDensity(), [["briefing", "Executive Briefing"], ["audit", "Statutory Audit"]], (v) => setDensity(v)),
      seg("Motion preference", currentMotion(), [["full", "Standard Motion"], ["reduced", "Reduced Motion"]], (v) => setMotion(v)),
      h("p", { class: "small muted" }, "Settings save locally in this browser. High Contrast AAA enforces 7:1+ ink ratios and heavy hairlines; Statutory Audit tightens tables without dropping any font below 13 px."),
    );
  };
  render();
  openDialog("Display and accessibility", host);
}

function openHelp() {
  if (document.querySelector("dialog[open]")) return;
  const u = session.user;
  const dlg = openDialog(t("Help"), h("div", { class: "stack" },
    h("div", { class: "stack", style: { gap: "8px" } },
      h("button", { class: "btn", type: "button", onclick: () => { dlg.close(); startExecutiveTour(); } }, "Start the executive tour"),
      u.demo || ["caio", "registrar"].includes(u.role) ? h("a", { class: "btn", href: "#/portfolio", onclick: () => dlg.close() }, "Open the ten-minute walkthrough") : null),
    h("h3", {}, "Keys"),
    h("dl", { class: "kv" },
      h("dt", {}, "Ctrl K"), h("dd", {}, "Search records, resolutions, directives and councils"),
      h("dt", {}, "Alt A"), h("dd", {}, "Assign a task"),
      h("dt", {}, "J and K"), h("dd", {}, "Step through the Inbox; Enter opens the item"),
      h("dt", {}, "Arrow Left / Right"), h("dd", {}, "Move focus smoothly across tab strips (Home / End jumps to ends)"),
      h("dt", {}, "Esc"), h("dd", {}, "Close a drawer or dialog")),
    h("h3", {}, "Accessibility & GIGW 3.0 compliance"),
    h("p", { class: "small muted" }, "Designed against WCAG 2.2 AA and GIGW 3.0 guidelines: offline bundled EN / HI (Devanagari) / GU (Gujarati) fonts, >= 13 px typography, 44 px minimum target safety, optional High Contrast AAA (7:1+), and Reduced Motion kill-switch under Display (Aa).")));
}

// ------------------------------------------------ search
function openPalette() {
  if (document.querySelector("dialog[open]")) return;
  const input = h("input", { type: "search", placeholder: "Search records, resolutions, directives and councils", "aria-label": "Search the console",
    role: "combobox", "aria-expanded": "true", "aria-controls": "palette-results", autocomplete: "off" });
  const list = h("ul", { class: "palette-results", id: "palette-results", role: "listbox" });
  let items = [], active = -1, timer;
  const render = () => {
    clear(list);
    if (!items.length) { list.append(h("li", { class: "small muted", style: { padding: "8px 12px" } }, input.value.trim().length < 2 ? "Type at least two letters." : "Nothing matches. Try another word.")); return; }
    items.forEach((it, i) => list.append(h("li", { role: "presentation" },
      h("a", { href: it.route, role: "option", "aria-selected": String(i === active), onclick: () => dlg.close() },
        h("span", {}, it.title), h("span", { class: "small muted" }, [it.kind, it.detail].filter(Boolean).join(": "))))));
  };
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try { items = await api(`/api/search?q=${encodeURIComponent(input.value)}`); } catch { items = []; }
      active = items.length ? 0 : -1; render();
    }, 150);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { active = Math.min(items.length - 1, active + 1); render(); e.preventDefault(); }
    if (e.key === "ArrowUp") { active = Math.max(0, active - 1); render(); e.preventDefault(); }
    if (e.key === "Enter" && items[active]) { location.hash = items[active].route; dlg.close(); }
  });
  const dlg = openDialog("Search", h("div", { class: "stack" }, input, list));
  render();
}

export { crumbs };
boot();
watchEdges(document.body);


// Installable on phones and tablets; works only over HTTPS or on this computer (a browser rule).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => { /* the console works without it */ }));
}

// Live refresh: when another officer changes something, an open page updates itself within half a minute,
// unless the officer is in the middle of something (a drawer or dialog open, or typing in a field).
let lastChange = null;
async function noteVersion() {
  if (!session.user) return;
  try { const r = await fetch("/api/changes", { headers: { "X-BU": "1" } }); if (r.ok) lastChange = (await r.json()).v; } catch { /* next time */ }
}
window.addEventListener("hashchange", () => setTimeout(noteVersion, 0));
window.addEventListener("load", () => setTimeout(noteVersion, 1500));
setInterval(async () => {
  if (document.hidden || !session.user || session.user.must_change) return;
  try {
    const res = await fetch("/api/changes", { headers: { "X-BU": "1" } });
    if (!res.ok) return;
    const { v } = await res.json();
    if (lastChange !== null && v !== lastChange) {
      const busy = document.querySelector(".drawer, dialog[open]") || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
      if (busy) return;                                    // try again at the next tick; the change is still new
      route({ keepScroll: true });
    }
    lastChange = v;
  } catch { /* offline for a moment: try again next time */ }
}, 30000);
