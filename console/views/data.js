// Data custody (14.0, stage 3): the Chief AI Officer's workspace as custodian of the university's data. Four pages:
// the hub (what to look at this morning), the catalogue and its quality by school, the rules that find what should not
// be there and the lineage of every figure and metric, and who may do what (access, AI drafts, connector runs).
// Everything here reads /api/caio/...; the scores are explained on the page, never only shown.
import { api, empty, fmtDate, form, field, h, icon, num, select, toast } from "../ui.js";
import { columns, heat, inspectorPane, kv, queuePane, shareBar, strip, workbench } from "../kit.js";
import { hub, tabOf } from "./shared.js";

const TABS = [
  { id: "hub", label: "Data hub" },
  { id: "catalogue", label: "Catalogue" }, { id: "quality", label: "Quality by school" },
  { id: "rules", label: "Anomaly rules" }, { id: "lineage", label: "Lineage" },
  { id: "access", label: "Access and DPDP" }, { id: "ai", label: "AI drafts" }, { id: "sync", label: "Connector runs" },
];
const PURPOSE = {
  hub: "The custodian's morning view: data health for the year in the ribbon, the rules that fired, and the weakest datasets.",
  catalogue: "Every dataset the university keeps: its steward, where it comes from, how often it is due, how complete it is.",
  quality: "Each dataset's quality by school for the year: completeness, evidence, freshness and contradictions, in one score.",
  rules: "Rules that find what should not be there. The minor-data rule must always be empty.",
  lineage: "Where any figure or NAAC metric comes from, and every return that reads it.",
  access: "Who may read, change and approve what, the live sessions, and personal data due for erasure.",
  ai: "Every AI or template draft an officer decided on, and what was redacted before anything left the campus.",
  sync: "Each load from a connected system or a spreadsheet: what came in, what was refused, which figures it changed.",
};
const SEV = { critical: ["bad", "Critical"], high: ["bad", "High"], medium: ["warn", "Medium"], low: ["", "Low"] };
const sevChip = (s) => h("span", { class: `chip ${SEV[s][0]}` }, SEV[s][1]);
const pct = (x) => (x === null || x === undefined ? "–" : `${Math.round(x)}%`);

export async function dataView(ctx) {
  const tab = tabOf(ctx, TABS, "hub");
  const page = { hub: hubPage, catalogue: cataloguePage, quality: qualityPage, rules: rulesPage, lineage: lineagePage, access: accessPage, ai: aiPage, sync: syncPage }[tab];
  const body = await page(ctx);
  return hub(ctx, { area: "data", title: "Data custody", current: tab, tabs: TABS, purpose: PURPOSE[tab], body });
}
const lensQ = (ctx) => new URLSearchParams({ ...(ctx.lens.year ? { year: ctx.lens.year } : {}), ...(ctx.scope ? { school: ctx.scope } : {}) }).toString();

// ------------------------------------------------ hub
async function hubPage(ctx) {
  const [d, q] = await Promise.all([api(`/api/caio/hub?${lensQ(ctx)}`), api(`/api/caio/quality?${lensQ(ctx)}`)]);
  const left = inspectorPane({ title: `Data health, ${d.year}`, sub: "Weighted by rows: a dataset that holds more counts for more.",
    tabs: [{ id: "o", label: "Today", render: () => h("div", { class: "stack-lg" },
      strip([
        { label: "Health score", value: d.score === null ? "–" : `${d.score}`, meta: "Out of 100", href: ctx.href("data/quality") },
        { label: "Rules that fired", value: String(d.anomalies), tone: d.anomalies ? "warn" : "", href: ctx.href("data/rules") },
        { label: "Minor-data leaks", value: String(d.leaks), meta: d.leaks ? "Stop the processing now" : "None, as it must be", tone: d.leaks ? "bad" : "" },
        { label: "Datasets", value: String(d.datasets), meta: `${d.personal} hold personal data${d.vacant ? `, ${d.vacant} without a steward` : ""}`, href: ctx.href("data/catalogue") },
      ]),
      h("div", { class: "wb-section" }, h("h3", {}, "By school"),
        h("div", { class: "heat-row" }, q.schools.map((s) => h("a", { class: "heat-tile", href: ctx.href("data/quality") }, h("span", { class: "ht-name" }, s.code === "all" ? "Whole university" : s.name), heat(s.score))))),
      h("div", { class: "wb-section" }, h("h3", {}, "Weakest datasets this year"),
        d.weakest.length ? h("ul", { class: "plain-list" }, d.weakest.map((w) => h("li", {}, h("strong", {}, w.title), `: ${w.score} of 100 across ${num(w.rows)} rows.`)))
          : h("p", { class: "muted" }, "Nothing is scored for this year yet.")),
      d.last_sync ? h("p", { class: "small muted" }, `Last connector run: ${d.last_sync.connector}, ${fmtDate(d.last_sync.run_at)}, ${d.last_sync.rows_applied} applied, ${d.last_sync.rows_rejected} refused.`) : null) }] });
  const right = inspectorPane({ title: "Rules that fired", sub: "Worst first. Each opens with its records.",
    tabs: [{ id: "r", label: "Open", render: () => d.top_rules.length ? h("ul", { class: "rule-list" }, d.top_rules.map((r) => h("li", {},
      h("a", { href: ctx.href("data/rules", { open: r.key }) }, sevChip(r.severity), h("strong", {}, r.title), h("span", { class: "rl-n" }, String(r.count))),
      h("p", { class: "small muted" }, r.explain)))) : empty("No rule fired.", "Every check is clean for this year and school.") }] });
  return h("div", { class: "workbench duo" }, left, right);
}

// ------------------------------------------------ catalogue
async function cataloguePage(ctx) {
  const c = await api("/api/caio/datasets");
  const me = ctx.user;
  const queue = queuePane({
    title: "Datasets", items: c.datasets, key: (d) => d.key, searchLabel: "Search datasets",
    text: (d) => `${d.title} ${d.domain} ${d.owner || ""} ${d.source_system}`,
    filters: [{ id: "dom", label: "Domains", all: "All areas", options: c.domains.map((x) => [x, x]), test: (d, v) => d.domain === v },
      { id: "p", label: "Personal data", all: "Any data", options: [["1", "Holds personal data"], ["0", "No personal data"]], test: (d, v) => String(d.personal_data) === v },
      { id: "a", label: "Anomalies", all: "Any state", options: [["y", "With anomalies"]], test: (d) => d.anomalies > 0 }],
    row: (d) => ({ meta: [h("span", {}, d.domain), d.personal_data ? h("span", { class: "chip warn" }, "Personal data") : null, d.vacant ? h("span", { class: "chip bad" }, "No steward") : null].filter(Boolean),
      title: d.title, aside: pct(d.completeness), sub: `${d.owner || "No steward"}, ${d.source_system}, ${d.cadence}, ${num(d.rows)} rows${d.anomalies ? `, ${d.anomalies} anomalies` : ""}`,
      tone: d.anomalies ? "warn" : "" }),
    onPick: (d) => bench.show(d ? pane(d) : overview()),
  });
  function pane(d) {
    const mayVerify = me.role === "caio" || me.post?.code === d.owner_post;
    return inspectorPane({ title: d.title, sub: `${d.domain}. Kept by ${d.owner || "no steward"}${d.steward ? ` (${d.steward})` : ""}.`, back: () => queue.clear(),
      chips: [d.personal_data ? h("span", { class: "chip warn" }, "Personal data") : h("span", { class: "chip" }, "No personal data"), h("span", { class: "chip" }, d.source_system)],
      actions: mayVerify ? [h("button", { class: "btn primary small", type: "button", onclick: async () => {
        try { await api(`/api/caio/datasets/${d.key}/verify`, { method: "POST", body: {} }); toast("Verified. Your name and the time are in the ledger."); ctx.reload(); } catch (err) { toast(err.message, "bad"); }
      } }, icon("check", 16), "Mark as verified")] : [],
      tabs: [{ id: "d", label: "Dataset", render: () => h("div", { class: "stack-lg" },
        strip([{ label: "Complete", value: pct(d.completeness), meta: "Every year" }, { label: "This year's score", value: d.score === null ? "–" : String(d.score) },
          { label: "Anomalies", value: String(d.anomalies), tone: d.anomalies ? "warn" : "" }, { label: "Rows", value: num(d.rows) }]),
        kv([["Steward", d.owner ? `${d.owner}${d.steward ? `, ${d.steward}` : ", vacant"}` : null], ["Comes from", d.source_system], ["Due", `Every ${d.cadence.replace("ly", "").replace("dai", "day")}`],
          ["Last changed", d.last_updated ? fmtDate(d.last_updated) : null], ["Last connector run", d.last_sync ? fmtDate(d.last_sync) : null],
          ["Last verified", d.last_verified_at ? `${fmtDate(d.last_verified_at)} by ${d.last_verified_by}` : null], ["Note", d.note]]),
        h("div", { class: "wb-section" }, h("h3", {}, "What a complete row has"), h("ul", { class: "plain-list" }, d.checks.map((x) => h("li", {}, x))),
          d.has_evidence ? h("p", { class: "small muted" }, "Evidence is also checked for this dataset.") : null)) }] });
  }
  function overview() {
    const byDomain = c.domains.map((x) => ({ label: x, value: c.datasets.filter((d) => d.domain === x).length }));
    return inspectorPane({ title: "The catalogue", sub: "Each dataset is defined on the console's own tables, with the checks a complete row passes. The steward verifies it; the ledger keeps the date.",
      tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
        strip([{ label: "Datasets", value: String(c.datasets.length) }, { label: "Hold personal data", value: String(c.personal) }, { label: "Without a steward", value: String(c.vacant), tone: c.vacant ? "bad" : "" }]),
        h("div", { class: "wb-section" }, h("h3", {}, "Datasets by domain"), shareBar(byDomain, { label: "Datasets by domain" }))) }] });
  }
  const bench = workbench(queue, overview());
  return bench.el;
}

// ------------------------------------------------ quality by school
async function qualityPage(ctx) {
  const q = await api(`/api/caio/quality?${lensQ(ctx)}`);
  const cell = (ds, sc) => q.cells.find((c) => c.dataset === ds && c.school === sc);
  const matrix = h("div", { class: "table-wrap" }, h("table", { class: "table compact matrix" },
    h("caption", { class: "sr-only" }, `Data quality by dataset and school, ${q.year}`),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Dataset"), q.schools.map((s) => h("th", { scope: "col", class: "num", title: s.name }, s.code === "all" ? "University" : s.code)))),
    h("tbody", {}, q.datasets.map((d) => h("tr", {}, h("th", { scope: "row" }, d.title, h("span", { class: "sub" }, `${d.domain}${d.year_bound ? "" : ", every year"}`)),
      q.schools.map((s) => { const c = cell(d.key, s.code); return h("td", { class: "num" }, c && c.score !== null ? heat(c.score, { title: `${c.rows} rows; complete ${pct(c.completeness)}${c.evidence !== null ? `; evidence ${pct(c.evidence)}` : ""}${c.freshness !== null ? `; fresh ${pct(c.freshness)}` : ""}` }) : h("span", { class: "muted" }, "–")); })))),
    h("tfoot", {}, h("tr", {}, h("th", { scope: "row" }, "School score"), q.schools.map((s) => h("td", { class: "num" }, heat(s.score)))))));
  const mayShoot = ctx.user.role === "caio";
  const pane = inspectorPane({ title: `Quality by school, ${q.year}`, sub: q.current ? "The current year: freshness counts." : "A closed year: judged on what it holds.",
    actions: mayShoot ? [h("button", { class: "btn small", type: "button", onclick: async () => {
      try { const r = await api(`/api/caio/quality/snapshot?year=${q.year}`, { method: "POST", body: {} }); toast(`Snapshot of ${r.cells} cells kept, ledger entry ${r.ledger_seq}.`); ctx.reload(); } catch (err) { toast(err.message, "bad"); }
    } }, icon("seal", 16), "Keep a snapshot")] : [],
    tabs: [
      { id: "m", label: "Matrix", render: () => h("div", { class: "stack-lg" }, matrix, h("p", { class: "small muted" }, "Hover a cell for its measures. A dash means the school holds no rows of that dataset this year.")) },
      { id: "h", label: "Snapshots", render: () => q.history.length ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Taken"), h("th", { scope: "col" }, "Year"), h("th", { scope: "col" }, "Dataset"), h("th", { scope: "col", class: "num" }, "Score"))),
        h("tbody", {}, q.history.slice(0, 40).map((r) => h("tr", {}, h("td", {}, fmtDate(r.taken_at)), h("td", {}, r.academic_year), h("th", { scope: "row" }, r.dataset_key), h("td", { class: "num" }, heat(r.score))))))
        : empty("No snapshot kept yet.", "A snapshot keeps this year's scores so the next one can be compared with it.") },
      { id: "r", label: "How the score is made", render: () => h("div", { class: "stack" }, h("p", {}, q.rule),
        h("ul", { class: "plain-list" }, h("li", {}, "90 and above: dark green band."), h("li", {}, "75 to 89: violet."), h("li", {}, "50 to 74: amber."), h("li", {}, "Below 50: red. The number is always printed; colour only repeats it."))) },
    ] });
  return h("div", { class: "workbench single" }, pane);
}

// ------------------------------------------------ anomaly rules
async function rulesPage(ctx) {
  const a = await api(`/api/caio/anomalies?${lensQ(ctx)}`);
  const queue = queuePane({
    title: "Rules", items: a.rules, key: (r) => r.key, note: `${a.year}${a.school !== "all" ? `, ${ctx.facultyName(a.school)}` : ""}`,
    text: (r) => `${r.title} ${r.explain}`,
    filters: [{ id: "f", label: "States", options: [["fired", "Fired"], ["clean", "Clean"]], test: (r, v) => (v === "fired") === r.count > 0 },
      { id: "s", label: "Severities", options: Object.entries(SEV).map(([k, v]) => [k, v[1]]), test: (r, v) => r.severity === v }],
    row: (r) => ({ meta: [sevChip(r.severity), r.count ? null : h("span", { class: "chip ok" }, "Clean")].filter(Boolean), title: r.title, aside: String(r.count),
      sub: r.explain, tone: r.count ? (r.severity === "critical" || r.severity === "high" ? "bad" : "warn") : "" }),
    onPick: (r) => bench.show(r ? pane(r) : overview()),
  });
  function pane(r) {
    const cols = r.items.length ? Object.keys(r.items[0]).filter((k) => !["student_id"].includes(k)) : [];
    return inspectorPane({ title: r.title, sub: r.explain, back: () => queue.clear(), chips: [sevChip(r.severity), h("span", { class: "chip" }, `${r.count} found`)],
      actions: r.route ? [h("a", { class: "btn small", href: r.route }, "Go to where it is fixed")] : [],
      tabs: [{ id: "i", label: "What it found", render: () => r.items.length ? h("div", { class: "stack" },
        h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, cols.map((k) => h("th", { scope: "col" }, k.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase()))))),
          h("tbody", {}, r.items.map((it) => h("tr", {}, cols.map((k) => h("td", { class: "wrap" }, String(it[k] ?? ""))))))),
        r.count > r.items.length ? h("p", { class: "small muted" }, `The first ${r.items.length} of ${r.count}.`) : null)
        : empty("Nothing found.", "The rule ran and found no record.") }] });
  }
  const overview = () => inspectorPane({ title: "Anomaly rules", sub: "Each rule runs on every visit, for the year and school in the ribbon.",
    tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
      strip([{ label: "Rules", value: String(a.rules.length) }, { label: "Fired", value: String(a.open), tone: a.open ? "warn" : "" },
        { label: "Minor-data leaks", value: String(a.leaks), meta: a.leaks ? "Act now" : "None, as it must be", tone: a.leaks ? "bad" : "" }]),
      h("p", { class: "small" }, "The minor-data rule looks for any processing of an under-18 student's record (a credit batch, examination eligibility, a grade, a transcript, a placement) without a parent's verified consent. The console's gates prevent it; the rule proves it, and catches a record written around them.")) }] });
  const bench = workbench(queue, overview());
  if (ctx.query.open) setTimeout(() => queue.pick(ctx.query.open), 0);
  return bench.el;
}

// ------------------------------------------------ lineage
async function lineagePage(ctx) {
  const [f, n] = await Promise.all([api("/api/caio/lineage"), api("/api/accreditation/NAAC-HS")]);
  const items = [...f.figures.map((x) => ({ k: `F:${x.code}`, kind: "figure", ...x })),
    ...n.metrics.map((m) => ({ k: `M:${m.code}`, kind: "metric", code: m.code, name: m.title, office: m.office }))];
  const queue = queuePane({
    title: "Figures and metrics", items, key: (x) => x.k, searchLabel: "Search a figure or a metric",
    text: (x) => `${x.code} ${x.name}`,
    filters: [{ id: "k", label: "Kinds", initial: "figure", options: [["figure", "Shared figures"], ["metric", "NAAC metrics"]], test: (x, v) => x.kind === v }],
    row: (x) => ({ meta: [h("span", { class: "chip" }, x.kind === "figure" ? "Figure" : "NAAC")], title: x.kind === "figure" ? x.name : `${x.code} ${x.name}`,
      aside: x.kind === "figure" && x.uses ? `${x.uses} uses` : null, sub: x.kind === "figure" ? `${x.code}${x.formula ? `, computed: ${x.formula}` : ""}` : ctx.officeName(x.office) }),
    onPick: async (x) => {
      if (!x) { bench.show(overview()); return; }
      bench.show(inspectorPane({ title: x.name, sub: "Tracing…" }));
      try { bench.show(x.kind === "figure" ? figurePane(await api(`/api/caio/lineage/${x.code}`)) : metricPane(await api(`/api/caio/lineage/metric/${x.code}`))); }
      catch (err) { bench.show(inspectorPane({ title: x.name, tabs: [{ id: "e", label: "Lineage", render: () => h("p", { class: "notice bad" }, err.message) }] })); }
    },
  });
  const flow = (cols) => h("div", { class: "lineage" }, cols.map((c) => h("div", { class: "ln-col" }, h("h3", {}, c.title),
    c.items.length ? c.items.map((i) => h(i.href ? "a" : "div", { class: `ln-node${i.tone ? ` ${i.tone}` : ""}`, href: i.href || null }, h("strong", {}, i.label), i.sub ? h("span", {}, i.sub) : null))
      : h("p", { class: "small muted" }, c.none))));
  function figurePane(l) {
    const srcs = {}; l.years.forEach((y) => { srcs[y.source] = (srcs[y.source] || 0) + 1; y.others.forEach((o) => { srcs[o.source] = (srcs[o.source] || 0) + 1; }); });
    return inspectorPane({ title: l.name, sub: `${l.code}${l.unit ? `, in ${l.unit}` : ""}. Kept by ${ctx.officeName(l.office)}.`, back: () => queue.clear(),
      chips: l.years.some((y) => y.mismatch) ? [h("span", { class: "chip bad" }, "Sources disagree")] : [],
      tabs: [
        { id: "f", label: "From source to return", render: () => h("div", { class: "stack-lg" }, flow([
          { title: "Sources", none: "None recorded", items: Object.entries(srcs).map(([s, n2]) => ({ label: s || "Unnamed", sub: `${n2} ${n2 === 1 ? "year" : "years"}` })) },
          { title: l.formula ? "Computed from" : "The figure", none: "", items: l.formula ? l.inputs.map((i) => ({ label: i, href: ctx.href("data/lineage", { open: `F:${i}` }) })) : [{ label: l.name, sub: `${l.years.length} years held` }] },
          { title: "Read by", none: "No return reads it", items: [...l.frameworks.map((fw) => ({ label: fw, sub: ((n) => `${n} ${n === 1 ? "field" : "fields"}`)(l.uses.filter((u) => u.framework === fw).length) })),
            ...l.naac.map((c) => ({ label: `NAAC ${c}` })), ...l.derived.map((d2) => ({ label: d2, sub: "Derived figure", href: ctx.href("data/lineage", { open: `F:${d2}` }) }))] },
        ]), l.years.length ? columns(l.years.slice(-7).map((y) => ({ label: y.year, value: y.value })), { label: `${l.name} by year`, format: (v) => num(v) }) : null) },
        { id: "y", label: "Year by year", render: () => h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Year"), h("th", { scope: "col", class: "num" }, "Value"), h("th", { scope: "col" }, "Source in use"), h("th", { scope: "col" }, "Other sources"))),
          h("tbody", {}, l.years.map((y) => h("tr", {}, h("th", { scope: "row" }, y.year), h("td", { class: "num" }, num(y.value)), h("td", {}, y.source || y.source_id, y.resolved ? h("span", { class: "sub" }, "Settled with a reason") : null),
            h("td", { class: y.mismatch ? "bad-text" : "" }, y.others.map((o) => `${o.source}: ${num(o.value)}`).join("; ") || "–"))))) },
        { id: "u", label: `Fields (${l.uses.length})`, render: () => l.uses.length ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Return"), h("th", { scope: "col" }, "Field"), h("th", { scope: "col" }, "Reference"))),
          h("tbody", {}, l.uses.map((u) => h("tr", {}, h("td", {}, u.framework), h("th", { scope: "row" }, u.field), h("td", {}, u.ref || ""))))) : empty("No return field reads this figure.") },
        { id: "c", label: "Changes", render: () => l.changes.length || l.sync_runs.length ? h("ul", { class: "plain-list" },
          l.changes.map((c) => h("li", {}, `${fmtDate(c.at)}: ${c.action.replace(".", " ")} by ${c.actor}${c.payload?.reason ? `, "${c.payload.reason}"` : ""}. Ledger ${c.seq}.`)),
          l.sync_runs.map((r) => h("li", {}, `${fmtDate(r.run_at)}: ${r.connector} run ${r.id} by ${r.actor}.`))) : empty("Not changed since it was loaded.") },
      ] });
  }
  function metricPane(l) {
    return inspectorPane({ title: `NAAC ${l.code}`, sub: l.title, back: () => queue.clear(), chips: [h("span", { class: "chip" }, l.kind === "qualitative" ? "Qualitative" : "Quantitative")],
      actions: [h("a", { class: "btn small", href: ctx.href("quality/naac", { open: l.id }) }, "Open the metric")],
      tabs: [
        { id: "i", label: "Inputs and origins", render: () => h("div", { class: "stack-lg" },
          kv([["Rule", l.rule_text || l.rule || "Not defined"], ["Value now", l.value === null || l.value === undefined ? "Not computable yet" : String(l.value)], ["Window", (l.window || []).join(", ")]]),
          l.inputs.length ? l.inputs.map((t) => h("div", { class: "wb-section" }, h("h3", {}, `${t.key} ${t.label}`),
            h("table", { class: "table compact" }, h("tbody", {}, t.cells.filter((c) => c.value !== null && c.value !== undefined || c.origin).map((c) => h("tr", {}, h("th", { scope: "row" }, c.year), h("td", { class: "num" }, c.value ?? c.option ?? "–"), h("td", {}, c.origin || "")))))))
            : h("p", { class: "muted" }, "This metric has no recorded inputs; it is answered as a narrative or an option.")) },
        { id: "c", label: `Credits (${l.credits.length})`, render: () => l.credits.length ? h("ul", { class: "plain-list" }, l.credits.map((c) => h("li", {}, h("strong", {}, `${c.year}, ${c.loop} loop: `), c.summary, ` Ledger ${c.ledger_seq}.`)))
          : empty("No closed loop has credited this metric.") },
        { id: "l", label: "Frameworks", render: () => l.links.length ? h("ul", { class: "plain-list" }, l.links.map((x) => h("li", {}, `${x.from_framework} ${x.from_ref} to ${x.to_framework} ${x.to_ref}${x.status ? ` (${x.status})` : ""}`)))
          : empty("No mapping to another framework is recorded.") },
      ] });
  }
  const overview = () => inspectorPane({ title: "Lineage", sub: "Pick a figure or a metric to follow it from where it is recorded to every return that reads it.",
    tabs: [{ id: "o", label: "Overview", render: () => strip([{ label: "Shared figures", value: String(f.figures.length) }, { label: "Read by returns", value: String(f.figures.filter((x) => x.uses).length) },
      { label: "NAAC metrics", value: String(n.metrics.length) }]) }] });
  const bench = workbench(queue, overview());
  if (ctx.query.open) setTimeout(() => queue.pick(ctx.query.open), 0);
  return bench.el;
}

// ------------------------------------------------ access and DPDP
async function accessPage(ctx) {
  const a = await api("/api/caio/access");
  const yes = (b) => (b ? h("span", { class: "chip ok" }, "Yes") : h("span", { class: "muted" }, "No"));
  const pane = inspectorPane({ title: "Access and DPDP", sub: a.rules.join(" "),
    tabs: [
      { id: "p", label: "Posts", render: () => h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Post"), h("th", { scope: "col", class: "num" }, "Tier"), h("th", { scope: "col" }, "Scope"),
        h("th", { scope: "col" }, "Holder"), h("th", { scope: "col" }, "Changes"), h("th", { scope: "col" }, "Student records"))),
        h("tbody", {}, a.posts.map((p) => h("tr", {}, h("th", { scope: "row" }, p.post), h("td", { class: "num" }, String(p.tier)), h("td", {}, p.scope),
          h("td", {}, p.vacant ? h("span", { class: "chip warn" }, "Vacant") : p.holder), h("td", { class: "wrap" }, p.writes.length ? p.writes.map((o) => ctx.officeName(o)).join(", ") : h("span", { class: "muted" }, "Reads only")), h("td", {}, yes(p.student_records)))))) },
      { id: "r", label: "Roles", render: () => h("div", { class: "table-wrap" }, h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Role"), h("th", { scope: "col" }, "Reads"), h("th", { scope: "col" }, "Approves"),
        h("th", { scope: "col" }, "Attests minutes"), h("th", { scope: "col" }, "Countersigns"), h("th", { scope: "col" }, "Student records"), h("th", { scope: "col" }, "Custody"))),
        h("tbody", {}, a.roles.map((r) => h("tr", {}, h("th", { scope: "row" }, r.label), h("td", {}, r.reads), h("td", {}, yes(r.approves)), h("td", {}, yes(r.attests_minutes)),
          h("td", {}, yes(r.countersigns)), h("td", {}, yes(r.student_records)), h("td", {}, yes(r.custody_console))))))) },
      { id: "s", label: "Sessions", render: () => h("div", { class: "stack-lg" },
        a.sessions.length ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Role"), h("th", { scope: "col", class: "num" }, "Signed in now"), h("th", { scope: "col", class: "num" }, "Of them, demonstration"))),
          h("tbody", {}, a.sessions.map((s) => h("tr", {}, h("th", { scope: "row" }, s.role), h("td", { class: "num" }, String(s.n)), h("td", { class: "num" }, String(s.demo || 0)))))) : empty("Nobody is signed in."),
        h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Role"), h("th", { scope: "col", class: "num" }, "Accounts"), h("th", { scope: "col", class: "num" }, "With two-step sign-in"))),
          h("tbody", {}, a.accounts.map((s) => h("tr", {}, h("th", { scope: "row" }, s.role), h("td", { class: "num" }, String(s.n)), h("td", { class: "num" }, String(s.two_step || 0))))))) },
      { id: "e", label: `Erasure due (${a.retention_due.count})`, render: () => a.retention_due.items.length ? h("ul", { class: "plain-list" }, a.retention_due.items.map((x) => h("li", {}, Object.values(x).filter((v) => typeof v !== "object").join(", "))))
        : empty("No personal data is past its retention period.") },
      { id: "a", label: "AI requests", render: () => a.ai_requests.length ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "When"), h("th", { scope: "col" }, "Officer"), h("th", { scope: "col" }, "What left, after redaction"))),
        h("tbody", {}, a.ai_requests.map((r) => h("tr", {}, h("td", {}, fmtDate(r.at)), h("th", { scope: "row" }, r.actor), h("td", { class: "wrap" }, r.detail)))))
        : empty("Nothing has been sent to an AI model.", "Drafts made from templates never leave the campus.") },
      { id: "x", label: `Refused two-key attempts (${a.four_eyes_refused.length})`, render: () => a.four_eyes_refused.length ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "When"), h("th", { scope: "col" }, "Officer"), h("th", { scope: "col" }, "What was refused"))),
        h("tbody", {}, a.four_eyes_refused.map((r) => h("tr", {}, h("td", {}, fmtDate(r.at)), h("th", { scope: "row" }, r.actor), h("td", { class: "wrap" }, r.detail)))))
        : empty("No attempt was refused.") },
    ] });
  return h("div", { class: "workbench single" }, pane);
}

// ------------------------------------------------ AI drafts
async function aiPage(ctx) {
  const a = await api("/api/caio/ai-audit");
  const OUT = { approved: ["ok", "Approved"], edited: ["seal", "Edited, then approved"], rejected: ["bad", "Rejected"] };
  const items = [...a.pending_items.map((p) => ({ k: `P:${p.id}`, pending: true, ...p })), ...a.decisions.map((d) => ({ k: `D:${d.id}`, ...d }))];
  const queue = queuePane({
    title: "Drafts", items, key: (x) => x.k, searchLabel: "Search kind or officer",
    text: (x) => `${x.kind} ${x.decided_by || x.created_by} ${x.target || ""}`,
    filters: [{ id: "o", label: "Outcomes", options: [["pending", "Waiting for review"], ...Object.entries(OUT).map(([k, v]) => [k, v[1]])], test: (x, v) => (v === "pending" ? x.pending : x.outcome === v) }],
    row: (x) => x.pending ? { meta: [h("span", { class: "chip warn" }, "Waiting")], title: x.kind.replace(/_/g, " "), aside: fmtDate(x.created_at), sub: `By ${x.created_by}, ${x.model}` }
      : { meta: [h("span", { class: `chip ${OUT[x.outcome][0]}` }, OUT[x.outcome][1]), x.sent_off_campus ? h("span", { class: "chip warn" }, "Left the campus") : h("span", { class: "chip" }, "Template")],
          title: x.kind.replace(/_/g, " "), aside: fmtDate(x.decided_at), sub: `${x.decided_by}${x.sent_off_campus ? `, ${x.pii_redacted} personal details redacted` : ""}` },
    onPick: (x) => bench.show(x ? inspectorPane({ title: x.kind.replace(/_/g, " "), sub: x.pending ? "Waiting for an officer's review." : `Decided by ${x.decided_by}.`, back: () => queue.clear(),
      tabs: [{ id: "d", label: "Record", render: () => kv(x.pending ? [["Draft", String(x.id)], ["For", x.target], ["Office", ctx.officeName(x.office)], ["Made with", x.model], ["Made by", x.created_by], ["On", fmtDate(x.created_at)]]
        : [["Draft", String(x.draft_id)], ["Made with", x.template_or_model], ["Left the campus", x.sent_off_campus ? "Yes" : "No"], ["Personal details redacted", String(x.pii_redacted)],
          ["Sources cited", String(x.sources_cited)], ["Input fingerprint", x.input_sha256 ? h("span", { class: "mono" }, `${x.input_sha256.slice(0, 16)}…`) : null],
          ["Review took", x.review_minutes === null ? null : `${x.review_minutes} minutes`], ["Ledger entry", x.ledger_seq ? String(x.ledger_seq) : null]]) }] }) : overview()),
  });
  const overview = () => inspectorPane({ title: "AI drafts", sub: a.status?.model ? `The copilot uses ${a.status.model} when an officer asks for it; otherwise templates, which never leave the campus.` : "Templates only: nothing leaves the campus.",
    tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
      strip([{ label: "Waiting for review", value: String(a.pending), tone: a.pending ? "warn" : "" }, ...a.tally.map((t) => ({ label: OUT[t.outcome][1], value: String(t.n), meta: t.sent ? `${t.sent} left the campus, ${t.redacted} details redacted` : "Templates only" }))]),
      h("p", { class: "small muted" }, "No draft is used until an officer approves it, and the approval is in the ledger. A rejected draft is kept here with the reason.")) }] });
  const bench = workbench(queue, overview());
  return bench.el;
}

// ------------------------------------------------ connector runs
// Connectors (14.0, stage 4): an extract is checked first (a dry run writes nothing and shows every row's fate), then
// loaded. Refused rows stay in the run's quarantine with their reason; a run can be rolled back with a reason.
const SAMPLE = {
  figures: "figure,year,value,note\nfull_time_teachers,2025-26,356,ERP roll of 30 June",
  inputs: "metric,input,year,school,value\n3.2.1,papers,2025-26,Dental Sciences,42",
};
async function syncPage(ctx) {
  const r = await api("/api/caio/sync-runs");
  const may = ["caio", "registrar", "iqac"].includes(ctx.user.role);
  const mayUndo = ["caio", "registrar"].includes(ctx.user.role);
  const changedTable = (x) => x.dataset === "inputs"
    ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, ["NAAC metric", "Input", "Year", "School", "Value"].map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, x.reconciled.map((c) => h("tr", {}, h("th", { scope: "row" }, c.metric), h("td", {}, c.input), h("td", {}, c.year), h("td", {}, c.school || "Institution"), h("td", { class: "num" }, c.option ? `Option ${c.option}` : num(c.value))))))
    : h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Figure"), h("th", { scope: "col" }, "Year"), h("th", { scope: "col", class: "num" }, "Value"), h("th", { scope: "col", class: "num" }, "Before"), h("th", { scope: "col" }, "Returns affected"))),
      h("tbody", {}, x.reconciled.map((c) => h("tr", {}, h("th", { scope: "row" }, h("a", { href: ctx.href("data/lineage", { open: `F:${c.figure}` }) }, c.figure)), h("td", {}, c.year), h("td", { class: "num" }, num(c.value)), h("td", { class: "num" }, c.before == null ? "–" : num(c.before)), h("td", {}, (c.affects || []).join(", ") || "–")))));
  const queue = queuePane({
    title: "Runs", items: r.items, key: (x) => x.id, searchLabel: "Search connector, file or officer",
    text: (x) => `${x.connector} ${x.actor} ${x.filename || ""} ${x.batch_sha256}`,
    filters: [{ id: "c", label: "Connectors", options: r.connectors.map((c) => [c, c]), test: (x, v) => x.connector === v },
      { id: "d", label: "Datasets", all: "Any dataset", options: [["figures", "Shared figures"], ["inputs", "NAAC school inputs"]], test: (x, v) => x.dataset === v }],
    row: (x) => ({ meta: [h("span", { class: "chip" }, x.connector), x.rolled_back_at ? h("span", { class: "chip" }, "Rolled back") : null,
      x.rows_rejected ? h("span", { class: "chip warn" }, `${x.rows_rejected} refused`) : null].filter(Boolean),
      title: x.filename ? `Run ${x.id}, ${x.filename}` : `Run ${x.id}`, aside: fmtDate(x.run_at),
      sub: `${x.rows_applied} of ${x.rows_in} applied${x.rows_unchanged ? `, ${x.rows_unchanged} unchanged` : ""}, by ${x.actor}` }),
    onPick: (x) => bench.show(x ? runPane(x) : overview()),
  });
  function runPane(x) {
    return inspectorPane({ title: `${x.connector} run ${x.id}`, sub: `${x.dataset === "inputs" ? "NAAC school inputs" : "Shared figures"} from ${x.filename || "a pasted extract"} (${(x.format || "csv").toUpperCase()}), ${fmtDate(x.run_at)}, by ${x.actor}.`,
      back: () => queue.clear(),
      chips: x.rolled_back_at ? [h("span", { class: "chip" }, `Rolled back by ${x.rolled_back_by}`)] : [],
      actions: mayUndo && !x.rolled_back_at && x.rows_applied ? [h("button", { class: "btn small", type: "button", onclick: () => rollback(x) }, "Roll back this run")] : [],
      tabs: [
        { id: "a", label: `Changed (${x.reconciled.length})`, render: () => x.reconciled.length ? changedTable(x) : empty("Nothing was applied.") },
        { id: "r", label: `Quarantine (${x.rejected.length})`, render: () => x.rejected.length ? h("ul", { class: "plain-list" }, x.rejected.map((c) => h("li", {}, `Row ${c.row}: ${c.reason}.`))) : empty("No row was refused.") },
        { id: "f", label: "Fingerprint", render: () => kv([["Batch SHA-256", h("span", { class: "mono wrap" }, x.batch_sha256)], ["Ledger entry", x.ledger_seq ? String(x.ledger_seq) : null],
          ["Rollback entry", x.rollback_ledger_seq ? String(x.rollback_ledger_seq) : null]]) }] });
  }
  function rollback(x) {
    const box = form([field("Reason", h("input", { name: "reason", required: true, maxlength: 300 }), "Every row is put back as it was before this run; the ledger records it.")],
      "Roll back the run", async (fd) => {
        const out = await api(`/api/caio/sync/${x.id}/rollback`, { method: "POST", body: { reason: fd.get("reason") } });
        toast(`${out.rolled_back} rows put back. Ledger entry ${out.ledger_seq}.`); ctx.reload();
      });
    bench.show(inspectorPane({ title: `Roll back run ${x.id}`, back: () => bench.show(runPane(x)), tabs: [{ id: "f", label: "Rollback", render: () => box }] }));
  }
  function preview(out) {
    const rows = out.plan.slice(0, 200);
    return h("div", { class: "stack" },
      h("p", { class: out.refused ? "notice warn" : "notice" }, `${out.rows} rows read from the ${out.format.toUpperCase()}: ${out.apply} would change, ${out.unchanged} already hold the same value, ${out.refused} would be refused.${out.already_loaded ? " This exact extract was loaded before; loading it again is refused." : ""}`),
      h("div", { class: "table-wrap" }, h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, ["Row", "Result", "What", "Detail"].map((c) => h("th", { scope: "col" }, c)))),
        h("tbody", {}, rows.map((p) => h("tr", {}, h("td", {}, String(p.row)),
          h("td", {}, h("span", { class: `chip ${p.status === "refused" ? "bad" : p.status === "apply" ? "seal" : ""}` }, p.status === "apply" ? "Would change" : p.status === "unchanged" ? "Unchanged" : "Refused")),
          h("td", {}, p.figure ? `${p.figure}, ${p.year}` : p.metric ? `NAAC ${p.metric}${p.input ? `, ${p.input}` : ""}${p.year ? `, ${p.year}` : ""}` : "–"),
          h("td", {}, p.reason || (p.school ? `${p.school}${p.school_as_written && p.school_as_written !== p.school ? ` (written ${p.school_as_written})` : ""}: ${p.option ? `Option ${p.option}` : num(p.value)}` : p.value != null ? `${p.before == null ? "new" : num(p.before)} to ${num(p.value)}` : ""))))))));
  }
  function overview() {
    if (!may) return inspectorPane({ title: "Connector runs", sub: "Each run loads an extract through the officer's own correction path.", tabs: [{ id: "n", label: "Overview", render: () => h("p", { class: "muted" }, "The Chief AI Officer, the Registrar or the IQAC loads an extract.") }] });
    const result = h("div", {});
    const ds = select("dataset", [["figures", "Shared figures (figure, year, value, note)"], ["inputs", "NAAC school inputs (metric, input, year, school, value or option)"]], "figures");
    const text = h("textarea", { name: "text", rows: 6, placeholder: SAMPLE.figures });
    ds.addEventListener("change", () => { text.placeholder = SAMPLE[ds.value]; });
    const file = h("input", { type: "file", name: "file", accept: ".xlsx,.csv,.json" });
    let checked = null;
    const send = async (fd, dry) => {
      const f = file.files[0];
      if (f) {
        const up = new FormData(); up.append("file", f); up.append("connector", fd.get("connector")); up.append("dataset", fd.get("dataset")); up.append("dry_run", dry ? "true" : "false");
        return api("/api/caio/sync/file", { method: "POST", form: up });
      }
      if (!(fd.get("text") || "").trim()) throw new Error("Choose a file or paste the extract.");
      return api("/api/caio/sync", { method: "POST", body: { connector: fd.get("connector"), dataset: fd.get("dataset"), text: fd.get("text"), filename: "pasted.csv", dry_run: dry } });
    };
    const loadBtn = h("button", { class: "btn", type: "button", disabled: true, onclick: async () => {
      try { const out = await send(checked, false); toast(`${out.applied} applied, ${out.unchanged} unchanged, ${out.rejected.length} refused. Ledger entry ${out.ledger_seq}.`); location.hash = ctx.href("data/sync", { open: out.id }); }
      catch (err) { toast(err.message, "bad"); }
    } }, "Load the checked extract");
    const f = form([
      h("div", { class: "grid-2" }, field("Connector", select("connector", r.connectors.map((c) => [c, c]), "Excel/CSV")), field("Dataset", ds)),
      field("File", file, "An Excel workbook (first sheet), a CSV, or a JSON array. Headings may differ; school names are read through the aliases in institution.toml."),
      field("Or paste the extract", text),
    ], "Check without loading", async (fd) => {
      const out = await send(fd, true);
      checked = fd; loadBtn.disabled = !out.apply || out.already_loaded;
      result.replaceChildren(preview(out));
    }, { extra: loadBtn });
    return inspectorPane({ title: "Load an extract", sub: "Check it first: nothing is written until you load it. The same extract cannot be loaded twice, and a run can be rolled back.",
      tabs: [{ id: "n", label: "Extract", render: () => h("div", { class: "stack-lg" }, f, result) }] });
  }
  const bench = workbench(queue, overview());
  if (Number(ctx.query.open)) setTimeout(() => queue.pick(Number(ctx.query.open)), 0);
  return bench.el;
}
