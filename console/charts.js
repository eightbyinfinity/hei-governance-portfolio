// Charts for decisions (12.14). Built from HTML elements, not a scaled drawing, so their text is always the page's
// own 13px or larger and they reflow with the panel. Three forms, each chosen for one job:
// - stacked bars: how a load splits by state across people or units (overdue, open, awaiting, closed);
// - ranked bars: one measure across a few named things (grade point by NAAC criterion);
// - paired columns: two counts over time (action-taken reports opened and closed by month).
// Colour carries the record's state and nothing else; every chart has a legend or direct labels, each mark names
// itself on hover and to screen readers, and every chart has a table view. Marks are separated by a 2px gap.
import { h } from "./ui.js";

export const STATE = {
  open: { label: "Open, on time", color: "var(--chart-open)" },
  awaiting: { label: "Being verified", color: "var(--chart-await)" },
  overdue: { label: "Overdue", color: "var(--chart-overdue)" },
  closed: { label: "Closed in 30 days", color: "var(--chart-closed)" },
};
// Generalized two-tier Soft Spectrum scientific palette (tokens.css).
// Fill tier pairs strictly with #0F172A deep ink (10.5–14.3:1 AAA); stroke/ink tier hits 5.36–6.93:1 AA on white.
export const SPECTRUM = [
  { key: "g1", label: "Group 1", fill: "var(--sp-1-fill)", ink: "var(--sp-1-ink)" },
  { key: "g2", label: "Group 2", fill: "var(--sp-2-fill)", ink: "var(--sp-2-ink)" },
  { key: "g3", label: "Group 3", fill: "var(--sp-3-fill)", ink: "var(--sp-3-ink)" },
  { key: "g4", label: "Group 4", fill: "var(--sp-4-fill)", ink: "var(--sp-4-ink)" },
  { key: "g5", label: "Group 5", fill: "var(--sp-5-fill)", ink: "var(--sp-5-ink)" },
];
// Diverging heatmap colour helper: calm blue (-2) → neutral #F8FAFC (0) → magenta (+2).
export function heatColor(z, limit = 2) {
  const t = Math.max(-1, Math.min(1, Number(z || 0) / limit));
  if (Math.abs(t) < 0.04) return "var(--sp-heat-mid)";
  const pct = Math.round(Math.abs(t) * 78);
  return t < 0
    ? `color-mix(in srgb, var(--sp-heat-neg) ${pct}%, var(--sp-heat-mid))`
    : `color-mix(in srgb, var(--sp-heat-pos) ${pct}%, var(--sp-heat-mid))`;
}
// Colours are CSS variables, so the dark theme draws its own brighter steps (tokens.css).
export const SEAL = "var(--chart-seal)";
export const BELOW = "var(--chart-below)";
const two = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function legend(items) {
  return h("div", { class: "viz-legend", "aria-hidden": "true" }, items.map(([label, color]) => h("span", {}, h("i", { style: { background: color } }), label)));
}

function tableView(title, columns, rows) {
  return h("div", { class: "table-wrap", hidden: true }, h("table", {},
    h("caption", { class: "sr-only" }, title),
    h("thead", {}, h("tr", {}, columns.map((c) => h("th", { class: c.num ? "num" : null, scope: "col" }, c.label)))),
    h("tbody", {}, rows.map((r) => h("tr", {}, columns.map((c) => h("td", { class: c.num ? "num" : null }, String(c.get(r)))))))));
}

function frame(title, top, plot, table, note) {
  const toggle = h("button", { class: "btn link small", type: "button", "aria-expanded": "false", onclick: () => {
    table.hidden = !table.hidden; plot.hidden = !table.hidden;
    toggle.textContent = table.hidden ? "Show as table" : "Show as chart"; toggle.setAttribute("aria-expanded", String(!table.hidden));
  } }, "Show as table");
  return h("figure", { class: "viz" }, h("figcaption", { class: "sr-only" }, title), top, plot, table, h("div", { class: "chart-foot" }, h("span", {}, note || ""), toggle));
}

// Horizontal stacked bars: one row per person or unit, segments by state, the total at the end of the bar.
export function stackedBars({ title, rows, keys = ["overdue", "open", "awaiting", "closed"], label = (r) => r.label, onPick, note }) {
  const max = Math.max(1, ...rows.map((r) => keys.reduce((a, k) => a + (r[k] || 0), 0)));
  const plot = h("div", { class: "hbars", role: "list", "aria-label": title }, rows.map((r) => {
    const total = keys.reduce((a, k) => a + (r[k] || 0), 0);
    const name = label(r);
    const segs = keys.filter((k) => r[k]).map((k) => h("span", { class: "seg", style: { flexGrow: String(r[k]), background: STATE[k].color },
      title: `${name}: ${STATE[k].label.toLowerCase()} ${r[k]}` }, (r[k] / max) * 100 > 6 ? String(r[k]) : ""));
    const desc = `${name}: ${total} in all; ${keys.filter((k) => r[k]).map((k) => `${STATE[k].label.toLowerCase()} ${r[k]}`).join(", ") || "none"}`;
    const row = h(onPick ? "button" : "div", { class: `hbar${onPick ? " pickable" : ""}`, role: "listitem", type: onPick ? "button" : null, "aria-label": desc, title: desc,
      onclick: onPick ? () => onPick(r) : null },
      h("span", { class: "hbar-label" }, name),
      h("span", { class: "hbar-track" }, h("span", { class: "hbar-fill", style: { width: `calc((100% - 48px) * ${total / max})` } }, segs), h("span", { class: "hbar-total" }, String(total))));
    return row;
  }));
  return frame(title, legend(keys.map((k) => [STATE[k].label, STATE[k].color])), plot,
    tableView(title, [{ label: "Who", get: label }, ...keys.map((k) => ({ label: STATE[k].label, num: true, get: (r) => r[k] || 0 })), { label: "All", num: true, get: (r) => keys.reduce((a, k) => a + (r[k] || 0), 0) }], rows), note);
}

// Ranked horizontal bars of one measure, the value written at the end of each bar, an optional reference line.
export function rankedBars({ title, rows, max = 100, unit = "%", format = two, color = SEAL, note, threshold, thresholdLabel }) {
  const plot = h("div", { class: "hbars ranked", role: "list", "aria-label": title }, rows.map((r) => {
    const v = r.value || 0;
    const desc = `${r.title || r.label}: ${format(v)}${unit}`;
    return h("div", { class: "hbar", role: "listitem", title: desc, "aria-label": desc },
      h("span", { class: "hbar-label" }, r.label),
      h("span", { class: "hbar-track trough" },
        h("span", { class: "hbar-fill", style: { width: `calc((100% - 48px) * ${Math.min(v, max) / max})` } }, h("span", { class: "seg", style: { flexGrow: "1", background: r.color || color } })),
        threshold !== undefined ? h("span", { class: "hbar-ref", style: { left: `calc((100% - 48px) * ${threshold / max})` }, "aria-hidden": "true" }) : null,
        h("span", { class: "hbar-total" }, `${format(v)}${unit}`)));
  }));
  const top = threshold !== undefined && thresholdLabel ? h("div", { class: "viz-legend", "aria-hidden": "true" }, h("span", {}, h("i", { class: "ref" }), thresholdLabel)) : null;
  return frame(title, top, plot, tableView(title, [{ label: "Item", get: (r) => r.title || r.label }, { label: "Value", num: true, get: (r) => `${format(r.value || 0)}${unit}` }], rows), note);
}

// Paired columns over time: two counts per period (for example opened and closed), side by side.
export function pairedColumns({ title, periods, a, b, note }) {
  const max = Math.max(1, ...a.values, ...b.values);
  const plot = h("div", { class: "cols-chart", role: "list", "aria-label": title }, periods.map((p, i) => {
    const desc = `${p}: ${a.label.toLowerCase()} ${a.values[i] || 0}, ${b.label.toLowerCase()} ${b.values[i] || 0}`;
    return h("div", { class: "col-slot", role: "listitem", title: desc, "aria-label": desc },
      h("div", { class: "col-pair" },
        [a, b].map((ser) => {
          const v = ser.values[i] || 0;
          return h("span", { class: "col-bar", style: { height: `${(v / max) * 100}%`, background: ser.color } }, v ? h("span", { class: "col-val" }, String(v)) : null);
        })),
      h("span", { class: "col-label" }, p));
  }));
  return frame(title, legend([[a.label, a.color], [b.label, b.color]]), plot,
    tableView(title, [{ label: "Month", get: (r) => r.p }, { label: a.label, num: true, get: (r) => r.a }, { label: b.label, num: true, get: (r) => r.b }],
      periods.map((p, i) => ({ p, a: a.values[i] || 0, b: b.values[i] || 0 }))), note);
}
