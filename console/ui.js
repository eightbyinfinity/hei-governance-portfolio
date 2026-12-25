// Shared UI (v11). Elements are built with the DOM API only, so data is never parsed as HTML.
import { t } from "./i18n.js";

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  // Every form control has an id, so autofill and the browser's form checks can tell controls apart (12.15).
  if ((tag === "input" || tag === "select" || tag === "textarea") && !el.id && !el.name) el.id = `ctl-${++controlSeq}`;
  return el;
}
let controlSeq = 0;

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  append(el, children);
  return el;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

// ------------------------------------------------ API
export class ApiError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}

export async function api(path, { method = "GET", body, form } = {}) {
  const opts = { method, credentials: "same-origin", headers: { "X-BU": "1" } };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(path, opts); }
  catch { throw new ApiError(0, "The console's server cannot be reached. Check that it is still running on this computer, then try again."); }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) {
    const message = data?.detail
      ? (Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join("; ") : data.detail)
      : `The server could not complete this (error ${res.status}).`;
    if (res.status === 401 && !path.startsWith("/api/auth/login")) window.dispatchEvent(new CustomEvent("bu:signed-out"));
    if (res.status === 403 && /new password/i.test(message)) window.dispatchEvent(new CustomEvent("bu:must-change"));
    if (res.status === 403 && /two-step sign-in before/i.test(message)) window.dispatchEvent(new CustomEvent("bu:must-change"));
    throw new ApiError(res.status, message, data);
  }
  return data;
}

// ------------------------------------------------ feedback: one toast at a time, top centre
let toastTimer;
// A message at the top of the screen. With an action (for example Undo), it stays ten seconds so there is time to use it.
export function toast(message, kind = "", action = null) {
  document.querySelector(".toast")?.remove();
  clearTimeout(toastTimer);
  const t = h("div", { class: `toast ${kind}`, role: kind === "bad" ? "alert" : "status" },
    h("span", {}, message),
    action ? h("button", { type: "button", onclick: () => { t.remove(); action.run(); } }, action.label) : null,
    h("button", { type: "button", onclick: () => t.remove() }, "Dismiss"));
  document.body.append(t);
  toastTimer = setTimeout(() => t.remove(), action ? 10000 : kind === "bad" ? 8000 : 4000);
}

// ------------------------------------------------ side drawer (records and forms)
export function drawer(title, content, { subtitle, onClose, wide, focusClose } = {}) {
  closeDrawer();
  const opener = document.activeElement;
  const scrim = h("div", { class: "scrim", onclick: () => close() });
  const closeBtn = h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => close() }, icon("close"));
  const panel = h("section", { class: `drawer${wide ? " wide" : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": "drawer-title" },
    h("div", { class: "drawer-head" },
      h("div", {}, h("h2", { id: "drawer-title" }, title), subtitle ? h("p", { class: "small muted" }, subtitle) : null),
      closeBtn),
    h("div", { class: "drawer-body" }, content));
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "Tab") {      // keep focus inside the drawer
      const f = [...panel.querySelectorAll("a[href], button:not([disabled]), input, select, textarea, [tabindex='0']")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  function close() {
    document.removeEventListener("keydown", onKey);
    scrim.remove(); panel.remove();
    openDrawer = null;
    onClose?.();
    if (opener && document.contains(opener)) opener.focus();
  }
  document.addEventListener("keydown", onKey);
  document.body.append(scrim, panel);
  openDrawer = close;
  // A record opens at its top (focus on Close); a form opens on its first field.
  ((focusClose ? null : panel.querySelector(".drawer-body input, .drawer-body select, .drawer-body textarea")) || closeBtn).focus({ preventScroll: true });
  return { close, panel };
}
let openDrawer = null;
export function closeDrawer() { openDrawer?.(); }

export function openDialog(title, content, { onClose } = {}) {
  const dlg = h("dialog", { "aria-labelledby": "dlg-title" },
    h("div", { class: "dialog-body" },
      h("div", { class: "panel-head" }, h("h2", { id: "dlg-title" }, title),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => dlg.close() }, icon("close"))),
      content));
  dlg.addEventListener("close", () => { dlg.remove(); onClose?.(); });
  document.body.append(dlg);
  dlg.showModal();
  dlg.querySelector("input, select, textarea")?.focus();
  return dlg;
}

// A form whose submit handler shows the server's error inline and disables the button while working.
export function form(fields, submitLabel, onSubmit, { extra } = {}) {
  const error = h("p", { class: "error-text", role: "alert", hidden: true });
  const button = h("button", { class: "btn primary", type: "submit" }, submitLabel);
  const f = h("form", { class: "form", novalidate: true }, fields, error, h("div", { class: "actions" }, button, extra || null));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    button.disabled = true;
    try { await onSubmit(new FormData(f), f); }
    catch (err) { error.textContent = err.message; error.hidden = false; }
    finally { button.disabled = false; }
  });
  return f;
}

let fieldSeq = 0;
export function field(label, input, hint) {
  const ctl = input.classList?.contains("file-in") ? input.querySelector("input") : input;
  const id = ctl.id || `f${++fieldSeq}`;
  ctl.id = id;
  const hintEl = hint ? h("span", { class: "hint", id: `${id}-hint` }, hint) : null;
  if (hintEl) ctl.setAttribute("aria-describedby", hintEl.id);
  return h("div", { class: "field" }, h("label", { for: id }, label), input, hintEl);
}

export function select(name, options, value, attrs = {}) {
  return h("select", { name, ...attrs }, options.map((o) => {
    const [v, label] = Array.isArray(o) ? o : [o, o];
    return h("option", { value: v, selected: String(v) === String(value ?? "") }, label);
  }));
}

// ------------------------------------------------ formatting
const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
export const num = (v) => (v === null || v === undefined || v === "" ? "" : INR.format(v));
export function fmt(value, unit) {
  if (value === null || value === undefined) return "";
  if (unit === "INR lakh") return `₹${INR.format(value)} lakh`;
  if (unit === "ratio") return `${INR.format(value)} : 1`;
  return INR.format(value);
}
export function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
export function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${fmtDate(iso)}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}
export function daysUntil(iso) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso.slice(0, 10) + "T00:00:00") - today) / 86400000);
}
export function dueChip(iso, done) {
  if (done) return h("span", { class: "chip ok" }, "Done");
  if (!iso) return null;
  const d = daysUntil(iso);
  if (d < 0) return h("span", { class: "chip bad" }, d === -1 ? "1 day overdue" : `${-d} days overdue`);
  if (d === 0) return h("span", { class: "chip warn" }, "Due today");
  if (d <= 7) return h("span", { class: "chip warn" }, d === 1 ? "Due tomorrow" : `Due in ${d} days`);
  return h("span", { class: "chip" }, `Due ${fmtDate(iso)}`);
}
const OK_WORDS = /^(approved|closed|accepted|held|granted|completed|resolved|results declared|sealed and attested|dispatched|acknowledged|filled|proof verified|moderated|admitted|incubated|graduated|gazetted|passed|reported to regulator|reported|marks submitted|verified)$/;
const WARN_WORDS = /^(submitted|under inquiry|in review|under review|minuted|held for minutes|running|offered|contained|applied|selection held|advertised|draft)$/;
const BAD_WORDS = /^(rejected|returned|cancelled|declined|detected|withdrawn|overdue|not carried)$/;
export function statusChip(status) {
  const kind = OK_WORDS.test(status) ? "ok" : WARN_WORDS.test(status) ? "warn" : BAD_WORDS.test(status) ? "bad" : "";
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "";
  return h("span", { class: `chip ${kind}` }, label);
}

// Source tag: every figure and record says where it came from. Hover or focus shows the detail.
const SOURCE_LABEL = { official: "Published", computed: "Computed", entered: "Entered", demonstration: "Demo", framework: "Framework reference" };
export function src(kind, detail, url) {
  const label = SOURCE_LABEL[kind] || kind;
  const cls = `src${kind === "demonstration" ? " demo" : ""}`;
  if (url) return h("a", { class: cls, href: url, target: "_blank", rel: "noopener noreferrer", title: detail || label }, label);
  return h("span", { class: cls, tabindex: "0", title: detail || label }, label);
}
export function metricSrc(m) {
  if (m.formula) return src("computed", `Computed by the console: ${m.formula.replace("/", " ÷ ")}`);
  const s0 = m.source;
  if (!s0) return null;
  return src(s0.kind, `${s0.publisher}, ${s0.title}${m.latest?.section ? `, ${m.latest.section}` : ""}`, s0.url);
}

// ------------------------------------------------ page building blocks
export function pageHead(title, purpose, ...actions) {
  const a = actions.flat().filter(Boolean);
  return h("div", { class: "page-head" },
    h("div", {}, h("h1", { tabindex: "-1", class: "page-title" }, t(title)), purpose ? h("p", {}, t(purpose)) : null),
    a.length ? h("div", { class: "actions" }, a) : null);
}

export function crumbs(items) {
  if (!items || items.length < 2) return null;
  const out = [];
  items.forEach(([label, href], i) => {
    if (i) out.push(h("span", { "aria-hidden": "true" }, "›"));
    out.push(i === items.length - 1 ? h("span", { "aria-current": "page" }, label) : !href ? h("span", {}, label) : h("a", { href }, label));
  });
  return h("nav", { class: "crumbs", "aria-label": "Breadcrumb" }, out);
}

// Tabs are links, so every tab has an address, works with the back button and opens in a new tab.
// Section tabs. A thin indicator slides from the previous tab to the new one when the officer switches tab; with
// reduce motion it simply appears under the new tab.
let lastInk = null;
export function tabNav(items, current, label) {
  const ink = h("span", { class: "tab-ink", "aria-hidden": "true" });
  const nav = h("nav", { class: "tabs has-ink", "aria-label": label },
    items.map((x) => h("a", { href: x.href, "aria-current": x.id === current ? "page" : null },
      t(x.label), x.n !== undefined && x.n !== null ? h("span", { class: "n" }, String(x.n)) : null)), ink);
  const links = [...nav.querySelectorAll("a")];
  nav.addEventListener("keydown", (e) => {
    const idx = links.indexOf(document.activeElement);
    if (idx < 0 || !links.length) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % links.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + links.length) % links.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = links.length - 1;
    if (next >= 0) { e.preventDefault(); links[next].focus(); }
  });
  const key = items.map((x) => x.id).join("|");
  const place = (tries = 0) => {
    if (!nav.isConnected) { if (tries < 30) requestAnimationFrame(() => place(tries + 1)); return; }
    const a = nav.querySelector('a[aria-current="page"]');
    if (!a) { ink.style.opacity = "0"; return; }
    const to = { x: a.offsetLeft, w: a.offsetWidth };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still && lastInk && lastInk.key === key && (lastInk.x !== to.x || lastInk.w !== to.w)) {
      ink.style.transition = "none";
      ink.style.transform = `translate3d(${lastInk.x}px, 0, 0)`; ink.style.width = `${lastInk.w}px`;
      void ink.offsetWidth;
      ink.style.transition = "";
    }
    ink.style.transform = `translate3d(${to.x}px, 0, 0)`; ink.style.width = `${to.w}px`;
    lastInk = { key, ...to };
  };
  place();
  return nav;
}

// A SHA-256 fingerprint (or any hash) that copies its full value when clicked, or with Enter or Space.
export function hashText(full, shown, tag = "code") {
  const display = shown || full;
  const el = h(tag, { class: "hash copyable", tabindex: "0", role: "button", "data-full": full,
    title: "Copy the full fingerprint", "aria-label": `Fingerprint ${full}. Copy it` }, display);
  let copyTimer = null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(full);
      clearTimeout(copyTimer);
      el.classList.add("copied");
      el.textContent = "Copied";
      copyTimer = setTimeout(() => { el.classList.remove("copied"); el.textContent = display; }, 1400);
      toast("Copied");
    } catch { toast("This browser did not allow copying. Select the text instead.", "bad"); }
  };
  el.addEventListener("click", copy);
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copy(); } });
  return el;
}

/** Archival SHA provenance chip: displays concise label + truncated hex and copies full digest on click. */
export function provenanceChip(sha, label = "SHA") {
  if (!sha) return null;
  const full = String(sha);
  const short = full.length > 12 ? `${full.slice(0, 6)}…${full.slice(-4)}` : full;
  const btn = h("button", { class: "prov-chip", type: "button", title: `Copy ${label} digest: ${full}`,
    "aria-label": `Copy ${label} digest ${full}` },
    icon("shield", 14), h("span", { class: "prov-lbl" }, `${label}:`), h("code", { class: "hash" }, short));
  let timer = null;
  btn.addEventListener("click", async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(full);
      clearTimeout(timer);
      btn.classList.add("copied");
      btn.querySelector("code").textContent = "Copied";
      timer = setTimeout(() => { btn.classList.remove("copied"); btn.querySelector("code").textContent = short; }, 1400);
      toast(`${label} digest copied`);
    } catch { toast("Copy failed. Select digest manually.", "bad"); }
  });
  return btn;
}

/** Constructive One Nation, One Data cross-portal parity banner (green verified seal vs flagged variance). */
export function zeroVarianceBanner({ status, figure_mismatches = 0, metric_mismatches = 0, record_mismatches = 0 }) {
  const ok = status === "RECONCILED_OK";
  return h("div", { class: `zero-variance-seal ${ok ? "is-ok" : "is-warn"}`, role: "status" },
    h("span", { class: "zv-dot", "aria-hidden": "true" }),
    h("strong", {}, ok ? "Cross-portal parity verified (RECONCILED_OK)" : `Cross-portal variance flagged (${figure_mismatches} figure${figure_mismatches === 1 ? "" : "s"})`),
    h("span", { class: "zv-meta" }, ok
      ? `0 figure drift across AISHE, NAAC, and NIRF snapshots${metric_mismatches || record_mismatches ? ` · ${metric_mismatches + record_mismatches} narrative/DVV review note(s)` : ""}`
      : `${figure_mismatches} figure contradiction(s) across returns must be reconciled before statutory export lock.`));
}

export function progressRing(pct, { size = 38, kind = "", label } = {}) {
  const v = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const r = 15, c = +(2 * Math.PI * r).toFixed(2), off = +(c * (1 - v / 100)).toFixed(2);
  const svg = s("svg", {
    viewBox: "0 0 38 38", width: size, height: size, class: `kpi-ring${kind ? ` ${kind}` : ""}`,
    role: "img", "aria-label": label || `${v}%`,
  },
    s("circle", { class: "kr-track", cx: 19, cy: 19, r, fill: "none", "stroke-width": 3.5 }),
    s("circle", { class: "kr-fill", cx: 19, cy: 19, r, fill: "none", "stroke-width": 3.5, "stroke-linecap": "round",
      "stroke-dasharray": c, "stroke-dashoffset": off, transform: "rotate(-90 19 19)" }));
  return h("span", { class: "kpi-ring-wrap", title: label || `${v}%` }, svg, h("span", { class: "kpi-ring-txt" }, `${v}%`));
}

export function kpiSpark(values, { width = 88, height = 22, kind = "", label = "Trend" } = {}) {
  const pts = (values || []).map((x) => (typeof x === "object" && x !== null ? Number(x.value) : Number(x))).filter((v) => !Number.isNaN(v));
  if (pts.length < 2) return null;
  const min = Math.min(...pts), max = Math.max(...pts), span = max - min || 1;
  const coords = pts.map((v, i) => [
    +(2 + (i * (width - 6)) / (pts.length - 1)).toFixed(1),
    +(height - 3 - ((v - min) * (height - 6)) / span).toFixed(1),
  ]);
  const svg = s("svg", {
    viewBox: `0 0 ${width} ${height}`, width, height, class: `kpi-spark${kind ? ` ${kind}` : ""}`,
    role: "img", "aria-label": `${label}: ${pts.join(", ")}`,
  },
    s("polyline", { fill: "none", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", points: coords.map((p) => p.join(",")).join(" ") }),
    s("circle", { cx: coords[coords.length - 1][0], cy: coords[coords.length - 1][1], r: 2.4 }));
  return svg;
}

// One band of up to four figures. Each has a value, a label, and a line saying scope and source.
export function figures(items) {
  const list = items.filter(Boolean).slice(0, 4);
  const band = h("div", { class: "figures", role: "list" }, list.map((f) => {
    const metaText = (f.meta || []).filter(Boolean).map((x) => (typeof x === "string" ? x : x.textContent || "")).join(". ");
    const tag = f.onClick ? "button" : f.href ? "a" : "div";
    const rawVal = f.value === null || f.value === undefined || f.value === "" ? "None" : String(f.value);
    const fracMatch = /^([0-9,.]+)(\s+(?:of|\/)\s+[0-9,.]+.*)$/i.exec(rawVal);
    const valEl = h("span", { class: "figure-value" },
      fracMatch ? [fracMatch[1], h("span", { class: "figure-frac-denom" }, fracMatch[2])] : rawVal,
      f.unit ? h("span", { class: "unit" }, f.unit) : null);
    const sparkEl = f.spark?.length ? kpiSpark(f.spark, { kind: f.kind || "", label: f.label }) : null;
    const rightEl = f.ring ? progressRing(f.ring.pct, { kind: f.ring.kind || f.kind || "", label: f.ring.label }) : sparkEl;
    return h(tag, { class: `figure${f.dim ? " dim" : ""}${f.kind ? ` ${f.kind}` : ""}${rightEl ? " has-ring" : ""}`, role: "listitem", title: metaText || null,
      type: f.onClick ? "button" : null, href: f.href || null, onclick: f.onClick || null,
      "aria-label": f.onClick ? `${f.label}: ${f.value}. Show how it is worked out` : null },
      h("div", { class: "figure-top" },
        h("span", { class: "figure-label" }, f.label),
        f.delta ? h("span", { class: `chip figure-delta ${f.deltaKind || ""}` }, f.delta) : null),
      rightEl ? h("div", { class: "figure-main" }, valEl, rightEl) : valEl,
      f.meta?.length ? h("span", { class: "figure-meta", title: metaText }, f.meta.filter(Boolean).map((x, i, all) => h("span", {}, x, i < all.length - 1 ? h("span", { "aria-hidden": "true" }, ". ") : null))) : null);
  }));
  band.style.setProperty("--cols", String(Math.max(1, list.length)));
  return band;
}

export function empty(title, text, action) {
  return h("div", { class: "empty" }, h("strong", {}, title), text ? h("p", {}, text) : null, action || null);
}

export function meter(pct, kind = "", opts = {}) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  const th = opts?.threshold !== undefined && opts?.threshold !== null ? Math.max(0, Math.min(100, Number(opts.threshold))) : null;
  return h("div", { class: `meter ${kind}${th !== null ? " has-threshold" : ""}`, role: "img",
    "aria-label": th !== null ? `${Math.round(v)}% (minimum threshold ${th}%)` : `${Math.round(v)}%` },
    h("span", { class: "meter-fill", style: { width: `${v}%` } }),
    th !== null ? h("i", { class: "meter-tick", style: { left: `${th}%` }, "aria-hidden": "true", title: `Minimum threshold: ${th}%` }) : null);
}

export function verdict(state, title, detail) {
  return h("div", { class: `verdict ${state === true ? "" : state === false ? "bad" : "idle"}`, role: "status" },
    icon(state === true ? "check" : state === false ? "alert" : "clock", 20), h("div", {}, h("strong", {}, title), detail ? h("span", {}, detail) : null));
}

// ------------------------------------------------ data table
// columns: [{ key, label, render(row), num, title, sort(row) }]. One title column wraps to two lines;
// every other column stays on one line. Rows open in the drawer when onOpen is given.
export function dataTable({ columns, rows, onOpen, caption, pageSize = 15, initialSort, freezeFirst = false }) {
  let sortKey = initialSort?.key ?? null, sortDir = initialSort?.dir ?? 1, page = 0;
  const tbody = h("tbody", {});
  const thead = h("thead", {});
  const pager = h("div", { class: "pager" });
  const wrap = h("div", {}, h("div", { class: "table-wrap" }, h("table", { class: freezeFirst ? "freeze-first" : null }, caption ? h("caption", { class: "sr-only" }, caption) : null, thead, tbody)), pager);
  function renderHead() {
    clear(thead).append(h("tr", {}, columns.map((c) => {
      const sorted = sortKey === c.key;
      const aria = sorted ? (sortDir === 1 ? "ascending" : "descending") : null;
      const btn = c.sort ? h("button", { class: "sort", type: "button", onclick: () => { sortDir = sorted ? -sortDir : 1; sortKey = c.key; page = 0; render(); } },
        c.label, sorted ? (sortDir === 1 ? "↑" : "↓") : "") : c.label;
      return h("th", { scope: "col", class: c.num ? "num" : null, "aria-sort": aria }, btn);
    })));
  }
  function render() {
    renderHead();
    let list = [...rows];
    const col = columns.find((c) => c.key === sortKey);
    if (col?.sort) list.sort((a, b) => { const x = col.sort(a), y = col.sort(b); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    page = Math.min(page, pages - 1);
    const shown = list.slice(page * pageSize, (page + 1) * pageSize);
    clear(tbody).append(...shown.map((r) => {
      const tr = h("tr", onOpen ? { class: "clickable", tabindex: "0", onclick: () => onOpen(r),
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(r); } } } : {},
        columns.map((c) => h("td", { class: [c.title ? "col-title" : "", c.num ? "num" : "", c.wrap ? "wrap" : ""].join(" ").trim() || null },
          c.render ? c.render(r) : (r[c.key] ?? ""))));
      return tr;
    }));
    clear(pager);
    pager.hidden = pages <= 1;
    if (pages > 1) pager.append(h("span", {}, `${page * pageSize + 1} to ${Math.min(list.length, (page + 1) * pageSize)} of ${list.length}`),
      h("span", { class: "actions" },
        h("button", { class: "btn small", type: "button", disabled: page === 0, onclick: () => { page--; render(); } }, "Previous"),
        h("button", { class: "btn small", type: "button", disabled: page >= pages - 1, onclick: () => { page++; render(); } }, "Next")));
  }
  render();
  return wrap;
}

// Title cell: the title (two lines at most) and a quiet second line.
export function titleCell(title, sub, tag) {
  return [h("span", { class: "clamp", title }, title, tag ? [" ", tag] : null), sub ? h("span", { class: "sub" }, sub) : null];
}

// ------------------------------------------------ charts
// Line chart for one or two series sharing periods. The y axis always starts at zero.
export function lineChart(series, { height = 220, label, width = 640 }) {
  const W = width, H = height, L = 52, R = 24, T = 20, B = 32;
  const periods = [...new Set(series.flatMap((x) => x.points.map((p) => p.period)))].sort();
  const all = series.flatMap((x) => x.points.map((p) => p.value));
  const step = niceStep(Math.max(...all) * 1.1);
  const max = Math.ceil((Math.max(...all) * 1.1) / step) * step;
  const X = (i) => L + (periods.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (periods.length - 1));
  const Y = (v) => T + (H - T - B) * (1 - v / (max || 1));
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": label });
  for (let v = 0; v <= max + 1e-9; v += step) {
    svg.append(s("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: "currentColor", "stroke-opacity": v === 0 ? 0.45 : 0.1 }));
    svg.append(s("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end", "font-size": 13, fill: "currentColor", "fill-opacity": 0.75 }, INR.format(v)));
  }
  periods.forEach((p, i) => svg.append(s("text", { x: X(i), y: H - 10, "text-anchor": "middle", "font-size": 13, fill: "currentColor", "fill-opacity": 0.7 }, p)));
  series.forEach((ser, k) => {
    const g = s("g", { class: k ? "series-b" : "series-a" });
    const pts = ser.points.map((p) => [X(periods.indexOf(p.period)), Y(p.value), p]);
    g.append(s("path", { d: smoothPath(pts.map(([x, y]) => [x, y])), fill: "none", stroke: "currentColor", "stroke-width": 2.25, "stroke-linecap": "round" }));
    pts.forEach(([x, y, p]) => g.append(s("circle", { cx: x, cy: y, r: 3.5, fill: "currentColor" }, s("title", {}, `${ser.name}, ${p.period}: ${INR.format(p.value)}`))));
    const [lx, ly, lp] = pts[pts.length - 1];
    g.append(s("text", { x: lx, y: ly - 10, "text-anchor": "end", "font-size": 13, "font-weight": 600, fill: "currentColor" }, `${series.length > 1 ? ser.name + " " : ""}${INR.format(lp.value)}`));
    svg.append(g);
  });
  return svg;
}

function niceStep(max) {
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw) || mag;
}

// A chart with its title, unit, source and a table alternative.
export function chartBlock({ title, unit, series, source, width = 480, height = 220, caption = true }) {
  const chart = lineChart(series, { label: `${title}, by year`, width, height });
  const periods = [...new Set(series.flatMap((x) => x.points.map((p) => p.period)))].sort();
  const table = h("div", { class: "table-wrap", hidden: true }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, "Year"), series.map((x) => h("th", { class: "num" }, x.name)))),
    h("tbody", {}, periods.map((p) => h("tr", {}, h("td", {}, p), series.map((x) => h("td", { class: "num" }, num(x.points.find((q) => q.period === p)?.value))))))));
  const toggle = h("button", { class: "btn link small", type: "button", "aria-expanded": "false", onclick: () => {
    table.hidden = !table.hidden; chart.style.display = table.hidden ? "" : "none";
    toggle.textContent = table.hidden ? "Show as table" : "Show as chart"; toggle.setAttribute("aria-expanded", String(!table.hidden));
  } }, "Show as table");
  // Inside a panel that already names it, the caption is for screen readers only.
  return h("figure", { class: "stack" }, h("figcaption", { class: caption === false ? "sr-only" : "" }, h("h2", {}, title), unit ? h("p", { class: "small muted" }, unit) : null), chart, table,
    h("div", { class: "chart-foot" }, h("span", {}, "Source: ", source || "recorded figures"), toggle));
}

// Horizontal bars for a few labelled values against a maximum.
export function bars(items, { max, format = num } = {}) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return h("div", { class: "bars" }, items.map((i) => h("div", { class: "bar-row" },
    h("span", {}, i.label), meter((100 * i.value) / top, i.kind || ""), h("span", { class: "num" }, format(i.value)))));
}

export async function uploadEvidence(file, label, office) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("label", label);
  fd.append("office", office);
  return api("/api/evidence", { method: "POST", form: fd });
}

export function fileInput(name = "file") {
  const note = h("p", { class: "small muted fingerprint", "aria-live": "polite" }, "Its SHA-256 fingerprint appears here once a file is chosen.");
  const input = h("input", { type: "file", name, accept: ".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.csv,.txt", required: true, onchange: async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    if (!crypto.subtle) { note.textContent = `${f.name}, ${Math.max(1, Math.round(f.size / 1024))} KB. The server computes its fingerprint on upload.`; return; }
    note.textContent = `Computing the fingerprint of ${f.name}\u2026`;
    try {
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()));
      const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
      note.replaceChildren(`${f.name}, ${Math.max(1, Math.round(f.size / 1024))} KB. SHA-256 `, hashText(hex),
        ". The ledger will record the same fingerprint.");
    } catch { note.textContent = `${f.name}. The server computes its fingerprint on upload.`; }
  } });
  return h("div", { class: "file-in stack" }, input, note);
}

// ------------------------------------------------ icons (24-unit grid, 1.75 stroke)
const ICON_PATHS = {
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  sun: "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6",
  play: "M7 4.5v15l12-7.5z",
  home: "M3 10.5L12 3l9 7.5M5.5 9v11h13V9M10 20v-6h4v6",
  councils: "M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6z",
  academics: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21a2 2 0 0 1 2-2h13M8 7h7",
  students: "M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v5",
  quality: "M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10M8.5 13.5L7 21l5-2.5 5 2.5-1.5-7.5",
  research: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9",
  outreach: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
  compliance: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-4.5",
  records: "M4 4h16v4H4zM5 8v12h14V8M10 12h4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.6-4.6",
  menu: "M4 6h16M4 12h16M4 18h16",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
  check: "M20 6L9 17l-5-5",
  alert: "M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  seal: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12M8.2 13.9L7 22l5-3 5 3-1.2-8.1",
  download: "M12 3v12M7 10l5 5 5-5M5 21h14",
  print: "M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z",
  ledger: "M10 13a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.7l-1.4 1.4M14 11a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.4",
  file: "M6 3h9l4 4v14H6zM14 3v5h5",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 20a1.9 1.9 0 0 0 3.4 0",
  team: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  up: "M12 19V5M6 11l6-6 6 6",
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  chevron: "M9 6l6 6-6 6",
  "chevron-left": "M15 6l-6 6 6 6",
  "chevron-right": "M9 6l6 6-6 6",
  inbox: "M4 13l2.5-8h11l2.5 8M4 13v6h16v-6M4 13h4.5l1.5 3h4l1.5-3H20",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17h.01",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
  "panel-left": "M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM9 3v18",
  arrow: "M5 12h14M13 6l6 6-6 6",
};

export function icon(name, size = 20, label) {
  return s("svg", {
    viewBox: "0 0 24 24", width: size, height: size, class: "icon",
    fill: "none", stroke: "currentColor", "stroke-width": 1.65, "stroke-linecap": "round", "stroke-linejoin": "round",
    focusable: "false", ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }),
  }, s("path", { d: ICON_PATHS[name] || ICON_PATHS.file }));
}

// ------------------------------------------------ SHA-256 in the browser
// Uses Web Crypto where the page is a secure context (localhost or HTTPS); otherwise a
// self-contained implementation, so verification also works on a plain-HTTP campus network.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

function sha256Fallback(bytes) {
  const H0 = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes); padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 2 ** 32)); dv.setUint32(padded.length - 4, bitLen >>> 0);
  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = H0;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H0[0] += a; H0[1] += b; H0[2] += c; H0[3] += d; H0[4] += e; H0[5] += f; H0[6] += g; H0[7] += hh;
  }
  return [...H0].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

export async function sha256Hex(data) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return sha256Fallback(bytes);
}
export const sha256Sync = (str) => sha256Fallback(new TextEncoder().encode(str));

const hexToBytes = (hex) => new Uint8Array(hex.match(/../g).map((b) => parseInt(b, 16)));
export async function merkleRootFromProof(leaf, path) {
  let hcur = leaf;
  for (const step of path) {
    const pair = step.side === "left" ? step.hash + hcur : hcur + step.hash;
    hcur = await sha256Hex(hexToBytes(pair));
  }
  return hcur;
}

// Smooth trend line (monotone cubic Bézier): passes through every point and never overshoots.
export function smoothPath(points) {
  if (points.length < 2) return "";
  const n = points.length, dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = points[i + 1][0] - points[i][0]; m[i] = (points[i + 1][1] - points[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1];
    d += ` C${x0 + dx[i] / 3},${y0 + (t[i] * dx[i]) / 3} ${x1 - dx[i] / 3},${y1 - (t[i + 1] * dx[i]) / 3} ${x1},${y1}`;
  }
  return d;
}

// ------------------------------------------------ the cockpit (12.13)
// A cockpit panel: a fixed head and a body that scrolls inside the panel.
export function cockpitPanel(id, title, sub, action, body) {
  return h("section", { class: "panel flush cockpit-panel", "aria-labelledby": `${id}-title` },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", { id: `${id}-title` }, title), sub ? h("p", {}, sub) : null), action),
    h("div", { class: "cockpit-body", tabindex: "0", role: "region", "aria-labelledby": `${id}-title` }, body));
}

// The cockpit takes the rest of the screen below the summary strip, measured once it is on the page and again when
// the window changes size; on small screens it is an ordinary column.
let fitHandler = null;
export function fitCockpit(el) {
  const fit = () => {
    if (!el.isConnected) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    el.style.setProperty("--cockpit-h", `${Math.max(380, window.innerHeight - top - 16)}px`);
  };
  const wait = (n = 0) => { if (el.isConnected) fit(); else if (n < 30) requestAnimationFrame(() => wait(n + 1)); };
  wait();
  if (fitHandler) window.removeEventListener("resize", fitHandler);
  fitHandler = fit;
  window.addEventListener("resize", fit);
}


// ------------------------------------------------ evidence files (14.0): one way to show a document everywhere
// A file on this server's disk shows its name as a link plus Open (the browser's own viewer, in a new tab) and
// Download. A file the index knows but the disk does not shows why: the evidence folder is not set on this server
// ("Path only"), or it is set but this file is not in it ("Not on disk"). A size is shown only when it is known.
export function fileSize(n) {
  return !n ? "" : n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} B`;
}
// 14.1: read a document without leaving the console. PDFs, images and text show inside a wide pane beside the work;
// Word and Excel files have no browser preview, so the pane offers Open and Download instead.
const PREVIEW = { pdf: "frame", txt: "frame", csv: "sheet", xlsx: "sheet", xlsm: "sheet", png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image" };
function _tablePreviewUrl(openUrl) {
  let m = openUrl.match(/^\/api\/evidence\/(\d+)\/download/);
  if (m) return `/api/evidence/${m[1]}/preview-table`;
  m = openUrl.match(/^\/api\/corpus\/(\d+)\//);
  if (m) return `/api/corpus/${m[1]}/preview-table`;
  return null;
}

export function previewFile(name, openUrl, dlUrl) {
  const ext = String(name).split(".").pop().toLowerCase();
  const isGeneratedPdf = /\/(proof|minutes|report)(\?|$)/.test(openUrl);
  const kind = isGeneratedPdf ? "frame" : PREVIEW[ext];
  let body;
  if (kind === "frame") {
    body = h("iframe", { class: "preview-frame", src: openUrl, title: `Preview of ${name}` });
  } else if (kind === "image") {
    body = h("img", { class: "preview-image", src: openUrl, alt: name });
  } else if (kind === "sheet") {
    const tUrl = _tablePreviewUrl(openUrl);
    const host = h("div", { class: "stack" }, h("p", { class: "muted" }, "Loading table preview…"));
    if (tUrl) {
      api(tUrl).then((res) => {
        const sheets = res?.sheets || [];
        if (!sheets.length) {
          host.replaceChildren(h("p", { class: "notice" }, "No tabular rows could be read. Download to open in spreadsheet software."));
          return;
        }
        let activeIdx = 0;
        const tabBar = sheets.length > 1
          ? h("div", { class: "pill-tabs" })
          : h("p", { class: "small muted" }, `Sheet: ${sheets[0].name || "Sheet1"} (${sheets[0].total_rows ?? sheets[0].rows?.length ?? 0} rows)`);
        const tblBox = h("div", { class: "table-wrap sheet-preview-wrap" });
        const drawSheet = () => {
          const sh = sheets[activeIdx];
          if (sheets.length > 1) {
            tabBar.replaceChildren(...sheets.map((s2, i) => h("button", {
              type: "button",
              class: `pill-tab${i === activeIdx ? " active" : ""}`,
              onclick: () => { activeIdx = i; drawSheet(); },
            }, s2.name)));
          }
          const rows = sh.rows || [];
          const headRow = rows[0] || [];
          const bodyRows = rows.slice(1);
          tblBox.replaceChildren(
            ...[
              rows.length ? h("table", { class: "table compact" },
                h("thead", {}, h("tr", {}, headRow.map((cell) => h("th", { scope: "col" }, cell)))),
                h("tbody", {}, bodyRows.map((rw) => h("tr", {}, headRow.map((_, ci) => h("td", {}, rw[ci] ?? ""))))))
                : empty("Empty sheet"),
              sh.truncated ? h("p", { class: "small muted" }, `Showing the first 120 of ${sh.total_rows} rows. Download for the complete workbook.`) : null,
            ].filter(Boolean)
          );
        };
        drawSheet();
        host.replaceChildren(...[tabBar, tblBox].filter(Boolean));
      }).catch(() => {
        host.replaceChildren(h("p", { class: "notice" }, "Spreadsheet preview is unavailable offline/on this file. Download below."));
      });
    } else {
      host.replaceChildren(h("p", { class: "notice" }, "Download this spreadsheet to open it in its application."));
    }
    body = host;
  } else {
    body = h("p", { class: "notice" }, "This kind of file has no preview in the browser. Open it in its own application, or download it.");
  }
  drawer(name, h("div", { class: "stack" }, body, h("div", { class: "actions" },
    h("a", { class: "btn small", href: openUrl, target: "_blank", rel: "noopener" }, "Open in a new tab"),
    h("a", { class: "btn small", href: dlUrl, download: "" }, icon("download", 16), "Download"))), { subtitle: "Preview", wide: true });
}

export function fileItem(f, { corpus = { configured: false, available: false }, vault = false, meta = [] } = {}) {
  const name = f.name || f.filename || f.path;
  const on = vault ? f.available !== false : Boolean(f.available);
  // 14.3: every link opens the actual document; missing corpus OR missing vault files are flagged cleanly.
  const openUrl = vault ? `/api/evidence/${f.id}/download?inline=1` : `/api/corpus/${f.id}/file`;
  const dlUrl = vault ? `/api/evidence/${f.id}/download` : `/api/corpus/${f.id}/file?download=1`;
  const sub = [...meta, fileSize(f.size)].filter(Boolean).join(", ");
  if (!on) {
    return h("li", { class: "file-item indexed" }, icon("file", 18),
      h("span", { class: "fi-text" }, h("span", { class: "fi-name" }, name), sub ? h("span", { class: "sub" }, sub) : null),
      vault
        ? h("span", { class: "fi-actions" }, h("span", { class: "chip warn" }, "Missing from the vault"),
            h("a", { class: "btn small", href: "#/system/backups" }, "Open backups"))
        : h("span", { class: "fi-actions" }, h("span", { class: "chip warn" }, corpus.configured ? "Not in the evidence folder" : "Path only"),
            h("a", { class: "btn small", href: "#/system/setup" }, corpus.configured ? "Check the folder" : "Set the evidence folder")));
  }
  return h("li", { class: `file-item${on ? "" : " indexed"}` },
    icon("file", 18),
    h("span", { class: "fi-text" },
      h("a", { href: openUrl, class: "fi-name", onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); previewFile(name, openUrl, dlUrl); } }, name),
      sub ? h("span", { class: "sub" }, sub) : null),
    h("span", { class: "fi-actions" },
      h("button", { class: "btn small", type: "button", "aria-label": `Preview ${name}`, onclick: () => previewFile(name, openUrl, dlUrl) }, "Preview"),
      h("a", { class: "btn small", href: openUrl, target: "_blank", rel: "noopener", "aria-label": `Open ${name}` }, "Open"),
      h("a", { class: "btn small", href: dlUrl, download: "", "aria-label": `Download ${name}` }, icon("download", 16), "Download")));
}
