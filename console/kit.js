// The workbench kit (14.0, stage 3). Every list-and-record screen is built from these parts, so they all behave
// alike: a queue on the left (search, filters, 15 to a page, J and K to step, Enter to open), and on the right an
// inspector that shows the overview until something is picked, then that record, with its own tabs and actions.
// On a laptop or desktop the page fits the window and only the two panes scroll; on a phone they stack.
import { h, icon } from "./ui.js";
import { t as tr } from "./i18n.js";

let active = null;                       // the workbench that answers J and K
document.addEventListener("keydown", (e) => {
  if (!active || !active.root.isConnected) return;
  const t = e.target;
  if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (document.querySelector(".drawer-root.open, dialog[open]")) return;
  if (e.key === "j" || e.key === "J") { e.preventDefault(); active.step(1); }
  else if (e.key === "k" || e.key === "K") { e.preventDefault(); active.step(-1); }
  else if (e.key === "Escape" && active.selected()) { e.preventDefault(); active.clear(); }
});

/** A queue of items with search, filters and pages.
 *  opts: { title, note, items, key(item), row(item) -> {meta, title, sub, aside, tone}, text(item) -> searchable text,
 *          filters: [{ id, label, options: [[value, label]], test(item, value) }], pageSize, onPick(item), empty: Node,
 *          action: Node, sort: [{ id, label, by(a, b) }] } */
export function queuePane(opts) {
  const size = opts.pageSize || 15;
  let items = opts.items || [], page = 0, q = "", sortId = opts.sort?.[0]?.id || null, picked = null;
  const state = Object.fromEntries((opts.filters || []).map((f) => [f.id, f.initial || ""]));
  const listEl = h("div", { class: "wb-list", role: "listbox", "aria-label": opts.title || "Records", tabindex: "-1" });
  const countEl = h("span", { class: "wb-count", "aria-live": "polite" });
  const pager = h("span", { class: "wb-pagenum" });
  const search = h("input", { type: "search", class: "wb-search", placeholder: opts.searchLabel || "Search", "aria-label": opts.searchLabel || "Search",
    oninput: () => { q = search.value.trim().toLowerCase(); page = 0; render(); } });
  const selects = (opts.filters || []).map((f) => {
    const el = h("select", { "aria-label": f.label, onchange: () => { state[f.id] = el.value; page = 0; render(); } },
      f.noAll ? null : h("option", { value: "" }, tr(f.all || `All ${f.label.toLowerCase()}`)), f.options.map(([v, l]) => h("option", { value: v, selected: v === state[f.id] }, l)));
    return el;
  });
  const sortSel = opts.sort && opts.sort.length > 1 ? h("select", { "aria-label": "Order", onchange: () => { sortId = sortSel.value; render(); } },
    opts.sort.map((s) => h("option", { value: s.id }, tr(s.label)))) : null;
  const tools = h("div", { class: "wb-tools" }, search, ...selects);
  const foot = h("div", { class: "wb-pager" }, sortSel ? h("label", { class: "wb-order" }, h("span", {}, tr("Order")), sortSel) : h("span", {}), pager);
  const rows = new Map();
  let visible = [];

  function filtered() {
    let list = items.filter((it) => (!q || (opts.text ? opts.text(it) : JSON.stringify(it)).toLowerCase().includes(q))
      && (opts.filters || []).every((f) => !state[f.id] || f.test(it, state[f.id])));
    const s = opts.sort?.find((x) => x.id === sortId);
    if (s) list = [...list].sort(s.by);
    return list;
  }
  let serverTotal = 0, loading = 0;
  async function renderServer() {
    const ticket = ++loading;
    listEl.setAttribute("aria-busy", "true");
    let r;
    try { r = await opts.fetch({ q, filters: { ...state }, page, size, sort: sortId }); }
    catch (err) { listEl.replaceChildren(h("div", { class: "wb-none" }, h("p", { class: "notice bad" }, err.message))); return; }
    if (ticket !== loading) return;
    listEl.removeAttribute("aria-busy");
    items = r.items; serverTotal = r.total;
    drawRows(items, serverTotal, Math.max(1, Math.ceil(serverTotal / size)));
  }
  function render() {
    if (opts.fetch) { clearTimeout(render.t); render.t = setTimeout(renderServer, q ? 250 : 0); return; }
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / size));
    page = Math.min(page, pages - 1);
    drawRows(list.slice(page * size, page * size + size), list.length, pages, list.length === items.length ? `${items.length}` : `${list.length} of ${items.length}`);
  }
  function drawRows(shown, total, pages, countText) {
    const list = { length: total };
    visible = shown;
    rows.clear();
    countEl.textContent = countText || `${total}`;
    listEl.replaceChildren(...(visible.length ? visible.map((it) => {
      const k = opts.key(it), r = opts.row(it);
      const el = h("button", { class: `wb-item${r.tone ? ` tone-${r.tone}` : ""}`, type: "button", role: "option", "aria-selected": String(picked === k),
        onclick: () => pick(it) },
        r.meta ? h("span", { class: "wb-meta" }, r.meta) : null,
        h("span", { class: "wb-line" }, h("strong", { class: "clamp-1" }, r.title), r.aside ? h("span", { class: "wb-aside" }, r.aside) : null),
        r.sub ? h("span", { class: "wb-sub clamp-1" }, r.sub) : null);
      rows.set(k, el);
      return el;
    }) : [(opts.fetch ? q || Object.values(state).some(Boolean) : items.length) ? h("div", { class: "wb-none" }, h("p", {}, "Nothing matches."),
      h("button", { class: "btn small", type: "button", onclick: reset }, "Clear the search and filters")) : (opts.empty || h("div", { class: "wb-none" }, h("p", {}, "Nothing recorded yet.")))]));
    pager.replaceChildren(pages > 1 ? h("span", { class: "wb-pages" },
      h("button", { class: "btn small", type: "button", disabled: page === 0, "aria-label": "Previous page", onclick: () => { page -= 1; render(); listEl.scrollTop = 0; } }, icon("chevron-left", 16)),
      h("span", {}, `${page * size + 1}–${Math.min(list.length, page * size + size)} of ${list.length}`),
      h("button", { class: "btn small", type: "button", disabled: page >= pages - 1, "aria-label": "Next page", onclick: () => { page += 1; render(); listEl.scrollTop = 0; } }, icon("chevron-right", 16)))
      : h("span", { class: "wb-pages muted" }, list.length ? `${list.length} shown` : ""));
  }
  function reset() { q = ""; search.value = ""; (opts.filters || []).forEach((f, i) => { state[f.id] = f.noAll ? f.initial : ""; selects[i].value = state[f.id]; }); page = 0; render(); }
  function pick(it, focus = false) {
    picked = it ? opts.key(it) : null;
    rows.forEach((el, k) => el.setAttribute("aria-selected", String(k === picked)));
    if (it && focus) rows.get(picked)?.focus();
    if (it && (focus || listEl.scrollHeight > listEl.clientHeight + 4)) {
      rows.get(picked)?.scrollIntoView({ block: "nearest" });
    }
    opts.onPick?.(it);
  }
  function step(d) {
    const list = opts.fetch ? visible : filtered();
    if (!list.length) return;
    let i = list.findIndex((it) => opts.key(it) === picked);
    i = i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + d));
    const want = opts.fetch ? page : Math.floor(i / size);
    if (want !== page) { page = want; render(); }
    pick(list[i], true);
  }
  render();
  const root = h("section", { class: "wb-queue", "aria-label": opts.title || "Records" },
    h("div", { class: "wb-head" }, h("div", { class: "wb-title" }, h("h2", {}, tr(opts.title || "Records")), countEl,
      opts.note ? h("span", { class: "wb-scope" }, opts.note) : null), opts.action || null),
    tools, listEl, foot);
  return { el: root, pick: (key) => { const it = items.find((x) => opts.key(x) === key); if (it) { const list = filtered(); const i = list.indexOf(it); if (i >= 0) { page = Math.floor(i / size); render(); } pick(it, false); } },
    step, clear: () => pick(null), selected: () => picked, refresh: (next) => { items = next; page = 0; render(); } };
}

export function skeletonBlock(lines = 4) {
  return h("div", { class: "sk-group", "aria-busy": "true", "aria-label": "Loading details" },
    h("div", { class: "sk-line sk-head" }),
    Array.from({ length: lines }, (_, i) => h("div", { class: `sk-line${i === lines - 1 ? " sk-short" : ""}` })));
}

/** The right-hand pane. tabs: [{ id, label, render: () => Node | Promise<Node> }]. */
export function inspectorPane({ title, sub, chips, tabs, actions, back, foot }) {
  const body = h("div", { class: "wb-body" });
  const tabRow = tabs && tabs.length > 1 ? h("div", { class: "wb-tabs", role: "tablist" }) : null;
  let current = tabs?.[0]?.id;
  async function show(id, focusTab = false) {
    current = id;
    tabRow?.querySelectorAll("button").forEach((b) => {
      const active = b.dataset.id === id;
      b.setAttribute("aria-selected", String(active));
      b.tabIndex = active ? 0 : -1;
      if (active && focusTab) b.focus();
    });
    const t = tabs.find((x) => x.id === id);
    body.replaceChildren(skeletonBlock(4));
    try { body.replaceChildren(await t.render()); } catch (err) { body.replaceChildren(h("p", { class: "notice bad" }, err.message)); }
  }
  if (tabRow) {
    tabRow.append(...tabs.map((t) => h("button", { type: "button", role: "tab", "data-id": t.id, "aria-selected": String(t.id === current), tabindex: t.id === current ? 0 : -1, onclick: () => show(t.id) }, tr(t.label))));
    tabRow.addEventListener("keydown", (e) => {
      const btns = [...tabRow.querySelectorAll('button[role="tab"]')];
      const idx = btns.indexOf(document.activeElement);
      if (idx < 0 || !btns.length) return;
      let next = -1;
      if (e.key === "ArrowRight") next = (idx + 1) % btns.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + btns.length) % btns.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = btns.length - 1;
      if (next >= 0) { e.preventDefault(); show(btns[next].dataset.id, true); }
    });
  }
  if (tabs?.length) show(current);
  return h("section", { class: "wb-inspector", "aria-live": "polite", "aria-label": typeof title === "string" ? title : "Details" },
    title || sub || back || (chips && chips.length) || (actions && actions.length) ? h("div", { class: "wb-ihead" },
      back ? h("button", { class: "btn small link wb-back", type: "button", onclick: back }, icon("chevron-left", 16), tr("Overview")) : null,
      h("div", { class: "wb-ititle" }, h("h2", {}, title), sub ? h("p", {}, sub) : null),
      chips && chips.length ? h("div", { class: "wb-chips" }, chips) : null,
      actions && actions.length ? h("div", { class: "wb-actions" }, actions) : null) : null,
    tabRow, body, foot || null);
}

/** Queue and inspector side by side. Returns { el, show(node) }; `show` replaces the inspector. */
export function workbench(queue, first) {
  const right = h("div", { class: "wb-right" }, first || null);
  const el = h("div", { class: "workbench" }, queue.el, right);
  active = { root: el, step: queue.step, clear: queue.clear, selected: queue.selected };
  return { el, show: (node) => right.replaceChildren(node) };
}

// ---------------------------------------------------------------- small charts (SVG, no colour as the only carrier)
/** A sparkline of values, with the last value labelled. */
export function spark(values, { width = 120, height = 28, label = "Trend" } = {}) {
  const v = values.map((x) => Number(x) || 0);
  if (v.length < 2) return h("span", { class: "muted small" }, "One year only");
  const max = Math.max(...v, 1), min = Math.min(...v, 0), span = max - min || 1;
  const pts = v.map((x, i) => `${(i * (width - 4)) / (v.length - 1) + 2},${height - 3 - ((x - min) * (height - 6)) / span}`).join(" ");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`); svg.setAttribute("width", width); svg.setAttribute("height", height);
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `${label}: ${v.join(", ")}`); svg.classList.add("spark");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  line.setAttribute("points", pts); line.setAttribute("fill", "none"); line.setAttribute("stroke-width", "2"); line.setAttribute("stroke-linejoin", "round");
  svg.append(line);
  const last = pts.split(" ").pop().split(",");
  const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  dot.setAttribute("cx", last[0]); dot.setAttribute("cy", last[1]); dot.setAttribute("r", "3");
  svg.append(dot);
  return svg;
}

/** Columns for a short series (years), each labelled under and valued above. */
export function columns(items, { format = (x) => String(x), label = "By year", highlight } = {}) {
  const max = Math.max(1, ...items.map((i) => Number(i.value) || 0));
  const show = (v) => (v === null || v === undefined || v === "" ? "Not recorded" : format(v));
  return h("div", { class: "mini-cols", role: "img", "aria-label": `${label}: ${items.map((i) => `${i.label} ${show(i.value)}`).join(", ")}` },
    items.map((i) => h("div", { class: `mc${highlight && highlight === i.label ? " here" : ""}${i.value === null || i.value === undefined ? " none" : ""}` },
      h("span", { class: "mc-v" }, i.value === null || i.value === undefined ? "–" : format(i.value)),
      h("span", { class: "mc-bar" }, h("span", { style: { height: `${Math.max(2, Math.round((100 * (Number(i.value) || 0)) / max))}%` } })),
      h("span", { class: "mc-l" }, i.label))));
}

/** A share bar split into labelled parts (status spread). */
export function shareBar(parts, { label = "Share" } = {}) {
  const total = parts.reduce((n, p) => n + p.value, 0) || 1;
  return h("div", { class: "share" },
    h("div", { class: "share-bar", role: "img", "aria-label": `${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(", ")}` },
      parts.filter((p) => p.value).map((p, i) => h("span", { class: `sb-${i % 6}${p.tone ? ` tone-${p.tone}` : ""}`, style: { width: `${(100 * p.value) / total}%` } }))),
    h("ul", { class: "share-key" }, parts.map((p, i) => h("li", {}, h("span", { class: `sw sb-${i % 6}${p.tone ? ` tone-${p.tone}` : ""}`, "aria-hidden": "true" }), `${p.label} `, h("b", {}, String(p.value))))));
}

/** A label: value list. */
export function kv(pairs) {
  return h("dl", { class: "kv" }, pairs.filter(Boolean).map(([k, v]) => [h("dt", {}, k), h("dd", {}, v ?? h("span", { class: "muted" }, "Not recorded"))]));
}

/** A compact row of figures for the top of a workbench page. */
export function strip(items) {
  return h("div", { class: "strip" }, items.filter(Boolean).map((i) => h(i.href ? "a" : "div", { class: `strip-item${i.tone ? ` ${i.tone}` : ""}`, href: i.href || null },
    h("span", { class: "si-label" }, i.label), h("span", { class: "si-value" }, i.value), i.meta ? h("span", { class: "si-meta" }, i.meta) : null)));
}

/** A heat cell for a matrix: value 0–100 (or null), with the number always printed. */
export function heat(value, { suffix = "", title } = {}) {
  const band = value == null ? "none" : value >= 90 ? "a" : value >= 75 ? "b" : value >= 50 ? "c" : "d";
  return h("span", { class: `heat heat-${band}`, title: title || null }, value == null ? "—" : `${Math.round(value)}${suffix}`);
}

/** A long page made of sections becomes one fitted pane with a tab per section (14.0, stage 3). Each section keeps
 *  its own content; its first heading names the tab. A lone section simply scrolls inside the pane. */
export function sectionBench(node, { title, sub, actions } = {}) {
  const kids = [...(node.classList?.contains("stack-lg") || node.classList?.contains("stack") ? node.children : [node])].filter((k) => k.nodeType === 1);
  const groups = [];
  let loose = [];
  const flush = () => { if (loose.length) { groups.push(loose); loose = []; } };
  kids.forEach((k) => {
    const named = k.matches("section, details, .panel") && k.querySelector("h2, h3, summary");
    if (named) { flush(); groups.push([k]); } else loose.push(k);
  });
  flush();
  // Loose nodes (an intro paragraph, a note) join the section that follows them, or the last one.
  const merged = [];
  groups.forEach((g, i) => {
    const isLoose = !(g[0].matches("section, details, .panel") && g[0].querySelector("h2, h3, summary"));
    if (isLoose && i + 1 < groups.length) groups[i + 1] = [...g, ...groups[i + 1]];
    else if (isLoose && merged.length) merged[merged.length - 1].push(...g);
    else merged.push(g);
  });
  const label = (g) => {
    const head = g.map((n) => n.querySelector?.("h2, h3, summary") || (n.matches?.("h2, h3") ? n : null)).find(Boolean);
    const t = (head?.textContent || "").replace(/\s+/g, " ").trim();
    return t.length > 42 ? `${t.slice(0, 40).replace(/[ ,:;]+\S*$/, "")}…` : t || "Details";
  };
  const tabs = merged.map((g, i) => ({ id: `s${i}`, label: label(g), render: () => h("div", { class: "stack-lg" }, g) }));
  const pane = inspectorPane({ title, sub, actions, tabs: tabs.length ? tabs : [{ id: "s0", label: "Details", render: () => node }] });
  pane.classList.add("sections");
  return h("div", { class: "workbench single" }, pane);
}
