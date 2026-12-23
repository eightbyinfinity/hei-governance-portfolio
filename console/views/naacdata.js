// Phase A: what a NAAC metric is made of. Its definition and where it came from, how it is calculated with every
// input shown (and entered here), the documents NAAC asks for, the school-wise rows behind it, and the NEP 2020
// parameters linked to it. Every number names its source; links between frameworks wait for an IQAC approval.
import { cycle } from "../inst.js";
import { hashText, api, dataTable, drawer, empty, field, fmtDate, form, h, icon, num, openDialog, select, titleCell, toast } from "../ui.js";

// A short reason, asked in a dialog; resolves to the text, or null if the officer closes it.
function askReason(title, label) {
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog(title, form([field(label, h("textarea", { name: "reason", rows: 3, minlength: 5, maxlength: 300, required: true }))], "Confirm", async (fd) => {
      const v = String(fd.get("reason") || "").trim();
      if (v.length < 5) throw new Error("Write at least a few words.");
      done = true; resolve(v); dlg.close();
    }), { onClose: () => { if (!done) resolve(null); } });
  });
}

const TITLE = {
  get sourced() { return ["Sourced from corpus", "ok", `Read from a NAAC document in the institution's ${cycle()} corpus`]; },
  attested: ["Supplied, fits the evidence", "warn", "The wording was supplied by the institution; the metric folder supports it, but no NAAC document confirms the exact words"],
  unverified: ["Supplied, not checked", "warn", "The wording was supplied by the institution; the corpus holds nothing to check it against"],
  rejected: ["Pending: supplied wording rejected", "bad", "A corpus document or the manual's structure contradicts the supplied wording; the definition is still to be sourced"],
  missing: ["Pending", "bad", "Only the metric's evidence folder is known"],
};
// QnM is counted, QlM is described; the badge differs in shape as well as in word.
export function typeBadge(kind) {
  return kind === "Q" ? h("span", { class: "badge qnm", title: "Quantitative metric: a number a validator can recount" }, "QnM")
    : h("span", { class: "badge qlm", title: "Qualitative metric: a description with evidence" }, "QlM");
}

const LINK = { proposed: ["Proposed", "warn"], approved: ["Approved", "ok"], rejected: ["Rejected", "bad"] };

export function titleChip(status) {
  const [label, kind, tip] = TITLE[status] || TITLE.missing;
  return h("span", { class: `chip ${kind}`, title: tip }, label);
}

function fmtValue(v, unit) {
  if (v === null || v === undefined) return "Not yet";
  if (unit === "option") return `Option ${v}`;
  const n = typeof v === "number" ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : String(v);
  return unit === "%" ? `${n}%` : unit === "INR lakh" ? `₹${n} lakh` : unit === "days" ? `${n} days` : unit === "years" ? `${n} years` : n;
}

const NOUN = { course_code: "courses", project: "projects", title: "papers" };

// ------------------------------------------------ the whole Phase A block of a metric drawer
export function metricMakeup(ctx, d, reload) {
  const m = d.metric;
  const out = [];
  out.push(definitionBlock(m));
  if (d.spec && d.spec.rule !== "rows") out.push(calculationBlock(ctx, d, reload));
  if (d.spec && d.spec.documents.length) out.push(h("div", { class: "stack" }, h("h3", {}, "Documents NAAC asked for"),
    h("ol", { class: "checklist" }, d.spec.documents.map((x) => h("li", {}, x))),
    h("p", { class: "small muted" }, `From the NAAC DVV report for this metric in ${cycle()}. Attach each to the directive or the inputs above.`)));
  if (d.references?.length) out.push(referencesBlock(d.references));
  if (d.rows) out.push(rowsBlock(ctx, d, reload));
  out.push(linksBlock(ctx, d.links, reload, "naac"));
  return h("div", { class: "stack-lg" }, out);
}

// Facts and small tables read from the institution's own documents (Phase C real-data pack), each with its file.
function referencesBlock(refs) {
  return h("div", { class: "stack" }, h("h3", {}, "From the institution's documents"),
    refs.map((r) => h("div", { class: "stack" },
      h("div", { class: "row between" }, h("strong", { style: { fontWeight: 500 } }, r.title), r.status ? h("span", { class: "chip warn" }, r.status) : null),
      r.kind === "facts" ? h("ul", { class: "checklist" }, r.content.map((x) => h("li", {}, x)))
        : dataTable({ caption: r.title, rows: r.content.rows.map((row, i) => ({ i, row })), pageSize: 15,
          columns: r.content.columns.map((c, j) => ({ key: `c${j}`, label: c, title: j === 0, num: j > 0 && typeof r.content.rows[0]?.[j] === "number",
            render: (x) => String(x.row[j] ?? "") })) }),
      h("p", { class: "small muted" }, `Read from ${r.source}.`))));
}

function definitionBlock(m) {
  const r = m.title_review;
  return h("div", { class: "stack" },
    m.title_status !== "sourced" || m.weight ? h("div", { class: "row" }, m.title_status !== "sourced" ? titleChip(m.title_status) : null, m.weight ? h("span", { class: "chip" }, `Weight ${m.weight}`) : null) : null,
    m.title_source ? h("p", { class: "small muted" }, `Source: ${m.title_source}`) : null,
    r && r.supplied ? h("div", { class: "note" },
      h("p", { class: "small" }, h("strong", {}, "Wording supplied on 23 November: "), r.supplied),
      h("p", { class: "small" }, h("strong", {}, "Checked against the corpus: "), r.supplied_verdict)) : null);
}

// ------------------------------------------------ calculation, with inputs entered by school or for the institution
function calculationBlock(ctx, d, reload) {
  const host = h("div", { class: "stack" });
  const schools = [["", "Whole institution"], ...d.schools.map((s) => [s.code, s.name])];
  const pick = select("school", schools, "", { "aria-label": "Calculate for", style: { width: "auto", maxWidth: "260px" } });
  const draw = (c) => {
    const s = d.spec;
    const opt = s.rule === "options";
    host.replaceChildren(h("div", { class: "stack" },
      h("div", { class: "row between" }, h("h3", {}, "How it is calculated"), pick),
      h("div", { class: "audit" },
        h("div", { class: "audit-steps" },
          h("div", { class: "audit-step" }, h("span", { class: "k" }, "Rule"), h("span", { class: "v" }, c.rule_text || "Not defined")),
          h("div", { class: "audit-step" }, h("span", { class: "k" }, c.school ? `Computed for ${c.school}` : "Computed now"),
            h("span", { class: "v calc-value" }, fmtValue(c.value, c.unit))),
          c.compare ? h("div", { class: "audit-step" }, h("span", { class: "k" }, c.compare.basis === "ssr" ? `Submitted in the ${cycle()} SSR` : `Submitted in ${cycle()}`), h("span", { class: "v" }, c.compare.submitted)) : null,
          c.compare ? h("div", { class: `audit-step ${c.compare.agrees ? "agree" : "diff"}` }, h("span", { class: "k" }, "Difference"),
            h("span", { class: "v" }, c.compare.agrees ? "Agrees" : `${c.compare.difference > 0 ? "+" : ""}${num(c.compare.difference)}`)) : null),
        h("p", { class: "formula" }, c.explain),
        c.compare && !c.compare.agrees ? h("p", { class: "callout warn" }, icon("alert", 18), c.compare.note) : null,
        s.note ? h("p", { class: "small" }, s.note) : null),
      opt ? optionEntry(ctx, d, c, reload) : inputTable(ctx, d, c, reload),
      h("p", { class: "small muted" }, `Basis: ${s.basis}. Inputs a console figure can fill (the Extended Profile values) are filled from it until an officer enters a value.`)));
  };
  pick.addEventListener("change", async () => draw(await api(`/api/naac/${d.metric.code}/calculation?school=${pick.value}`)));
  draw(d.calculation);
  return host;
}

function inputTable(ctx, d, c, reload) {
  const school = c.school || "";
  const years = c.years;
  const rows = c.table.map((t) => h("tr", {},
    h("th", { scope: "row" }, h("span", { class: "mono small" }, t.key), h("span", { class: "sub" }, t.label),
      h("span", { class: "sub muted" }, `Named by the ${t.named_by}`)),
    ...(t.per_year ? years : [years[years.length - 1]]).map((y, i) => {
      const cell = t.cells[t.per_year ? i : 0] || {};
      const shown = cell.value === null || cell.value === undefined ? "" : String(cell.value);
      if (!d.can_enter) return h("td", { class: "num", title: cell.from || "" }, shown || h("span", { class: "muted" }, "None"));
      const inp = h("input", { type: "number", step: "any", min: "0", value: shown, "aria-label": `${t.key} ${y}`, class: "cell-input",
        title: cell.from || "Not entered" });
      inp.addEventListener("change", async () => {
        try {
          const r = await api(`/api/naac/${d.metric.code}/inputs`, { method: "PUT", body: { input: t.key, year: y, school, value: inp.value === "" ? null : Number(inp.value) } });
          toast(`Saved ${t.key} for ${y}. ${r.calculation.value !== null ? `The metric now reads ${fmtValue(r.calculation.value, r.calculation.unit)}.` : "Still waiting for other inputs."}`);
          reload();
        } catch (e) { toast(e.message, "bad"); }
      });
      return h("td", { class: "num" }, inp, cell.from && cell.from !== "Entered" ? h("span", { class: "sub muted" }, cell.from.startsWith("Figure") ? "from a figure" : cell.from) : null);
    })));
  const head = h("tr", {}, h("th", {}, "Input"), ...years.map((y) => h("th", { class: "num" }, y)));
  const anyPerYear = c.table.some((t) => t.per_year);
  return h("div", { class: "table-wrap" }, h("table", { class: "inputs" },
    h("caption", { class: "sr-only" }, "Inputs of the calculation"),
    h("thead", {}, anyPerYear ? head : h("tr", {}, h("th", {}, "Input"), h("th", { class: "num" }, years[years.length - 1]))),
    h("tbody", {}, rows)));
}

function optionEntry(ctx, d, c, reload) {
  const y = c.years[c.years.length - 1];
  const cur = c.table[0]?.cells[0]?.option || "";
  if (!d.can_enter) return h("p", {}, cur ? `Option ${cur} recorded for ${y}.` : "No option recorded yet.");
  return form([field(`Option that applies for ${y}`, select("option", [["", "Choose the option"],
    ["A", "Option A: all four (or all listed) items in place"], ["B", "Option B: any three of the items in place"], ["C", "Option C: any two of the items in place"],
    ["D", "Option D: any one of the items in place"], ["E", "Option E: none of the items in place"]], cur),
    "Choose the option the year's evidence supports. Option A scores highest; attach the evidence for each item counted.")], "Save the option", async (fd) => {
    await api(`/api/naac/${d.metric.code}/inputs`, { method: "PUT", body: { year: y, school: c.school || "", option: fd.get("option") } });
    toast("Saved. The ledger records the option."); reload();
  });
}

// ------------------------------------------------ school-wise rows
function rowsBlock(ctx, d, reload) {
  const r = d.rows;
  const code = d.metric.code;
  const summary = r.rows ? dataTable({ caption: "Rows by school", rows: r.schools, columns: [
    { key: "school", label: "School", title: true, render: (s) => titleCell(s.name, s.school) },
    { key: "rows", label: "Rows", num: true },
    { key: "distinct", label: "Distinct courses", num: true },
    { key: "share", label: "Share", num: true, render: (s) => `${s.share}%` },
    { key: "credits", label: "Credits", num: true, render: (s) => num(s.credits) },
    { key: "flagged", label: "Flagged", num: true, render: (s) => s.flagged ? h("span", { class: "chip warn" }, String(s.flagged)) : "0" },
    { key: "years", label: "Years as written", render: (s) => Object.entries(s.years).map(([y, n]) => `${y}: ${n}`).join(", ") },
  ] }) : empty("No rows yet.", "Import the school-wise compilation workbook; it is checked before anything is stored.");
  return h("div", { class: "stack" },
    h("div", { class: "row between" }, h("h3", {}, r.template.title),
      h("div", { class: "row" },
        r.rows ? h("button", { class: "btn small", type: "button", onclick: () => rowsBrowser(ctx, d) }, "Open the rows") : null,
        r.rows ? h("a", { class: "btn small", href: `/api/naac/${code}/rows.csv`, download: `NAAC-${code}-rows.csv` }, icon("download", 18), "CSV") : null,
        d.can_enter ? h("button", { class: "btn small primary", type: "button", onclick: () => importRows(ctx, d, reload) }, "Import a workbook") : null)),
    r.rows ? h("div", { class: "counter-row" },
      h("span", { class: "counter" }, h("b", {}, num(r.rows)), h("span", {}, "rows")),
      h("span", { class: "counter" }, h("b", {}, num(r.distinct)), h("span", {}, `distinct ${NOUN[r.template.distinct] || "entries"}, university-wide`)),
      r.template.distinct === "course_code" ? h("span", { class: "counter" }, h("b", {}, num(r.distinct_per_school_sum)), h("span", {}, "counted school by school")) : null,
      r.amount ? h("span", { class: "counter", title: Object.entries(r.amount.by_year).map(([y, v]) => `${y}: ${v}`).join(", ") },
        h("b", {}, fmtValue(r.amount.total, r.amount.unit)), h("span", {}, "in rows without a problem")) : null,
      r.flagged ? h("button", { class: "chip warn", type: "button", style: { cursor: "pointer" }, onclick: () => rowsBrowser(ctx, d, { flagged: 1 }) },
        icon("alert", 14), `${r.flagged} rows flagged: open them`) : h("span", { class: "chip ok" }, "No row flagged")) : null,
    r.rows ? schoolGrid(d, r) : null,
    r.rows ? h("details", {}, h("summary", {}, "The same, as a table"), summary) : summary,
    r.batches.length ? h("details", {}, h("summary", {}, `Imported files (${r.batches.length})`),
      h("ul", { class: "files" }, r.batches.map((b) => h("li", {},
        h("strong", {}, b.filename), h("span", { class: "sub" }, `${b.rows} rows, ${b.flagged} flagged. ${b.imported_by}, ${fmtDate(b.imported_at.slice(0, 10))}. `,
          hashText(b.sha256, b.sha256.slice(0, 16) + "…")),
        b.withdrawn_at ? h("span", { class: "chip" }, `Withdrawn by ${b.withdrawn_by}`)
          : d.can_enter ? h("button", { class: "btn small", type: "button", onclick: () => withdraw(b, reload) }, "Withdraw") : null)))) : null,
    h("p", { class: "small muted" }, `Columns: ${r.template.columns.map((c) => c.label).join(", ")}. ${r.template.source}.`));
}

function schoolGrid(d, r) {
  const aliases = Object.fromEntries(d.schools.map((s) => [s.code, s.aliases || []]));
  const max = Math.max(...r.schools.map((s) => s.rows), 1);
  return h("div", { class: "school-grid", role: "list", "aria-label": "Contribution by school" }, r.schools.map((s) => h("div", { class: `school-cell${s.flagged ? " flagged" : ""}`, role: "listitem" },
    h("span", { class: "code" }, s.school === "" ? "ALL" : aliases[s.school]?.length ? `${s.school} (${aliases[s.school].join(", ")})` : s.school),
    h("span", { class: "small" }, s.name),
    h("span", { class: "n" }, num(s.distinct), h("span", { class: "small muted" }, ` of ${num(s.rows)} rows`)),
    h("div", { class: "bar", "aria-hidden": "true" }, h("span", { style: { width: `${(100 * s.rows) / max}%` } })),
    h("span", { class: "small muted" }, `${s.share}% of rows${s.amount ? `, ${fmtValue(s.amount, r.amount?.unit)}` : ""}${s.flagged ? `, ${s.flagged} flagged` : ""}`))));
}

async function withdraw(b, reload) {
  const reason = await askReason(`Withdraw ${b.filename}`, "Why withdraw it? Its rows stop counting; the file record and the ledger entry stay.");
  if (!reason) return;
  api(`/api/metric-batches/${b.id}/withdraw`, { method: "POST", body: { reason } }).then(() => { toast("Withdrawn."); reload(); }).catch((e) => toast(e.message, "bad"));
}

function importRows(ctx, d, reload) {
  const code = d.metric.code;
  const input = h("input", { type: "file", name: "file", accept: ".xlsx,.csv", required: true });
  const preview = h("div", { class: "stack" });
  let file = null;
  const send = (commit) => { const fd = new FormData(); fd.append("file", file); return api(`/api/naac/${code}/rows/import${commit ? "?commit=1" : ""}`, { method: "POST", form: fd }); };
  input.addEventListener("change", async () => {
    file = input.files[0];
    if (!file) return;
    preview.replaceChildren(h("p", { class: "muted" }, "Checking the file…"));
    try {
      const p = await send(false);
      preview.replaceChildren(h("div", { class: "stack" },
        h("p", {}, `Sheet "${p.sheet}", headings on row ${p.header_row}. ${p.rows} rows; ${p.flagged} have a problem and will be stored flagged.`),
        h("dl", { class: "kv" }, Object.entries(p.mapped).map(([k, v]) => [h("dt", {}, k.replace(/_/g, " ")), h("dd", {}, v.join(" or "))])),
        p.unmapped.length ? h("p", { class: "small muted" }, `Not in this file: ${p.unmapped.join(", ")}.`) : null,
        h("p", { class: "small" }, "Rows by school: ", Object.entries(p.by_school).map(([k, v]) => `${k} ${v}`).join(", ")),
        p.issues.length ? dataTable({ caption: "Rows with a problem", rows: p.issues, pageSize: 10, columns: [
          { key: "line", label: "Row", num: true }, { key: "issues", label: "Problem", title: true, render: (x) => x.issues.join("; ") }] }) : null,
        h("p", { class: "small muted" }, "SHA-256 ", hashText(p.sha256)),
        h("button", { class: "btn primary", type: "button", onclick: async (e) => {
          e.target.disabled = true;
          try { const r = await send(true); toast(`${r.rows} rows stored as batch ${r.batch}.`); close(); reload(); }
          catch (err) { toast(err.message, "bad"); e.target.disabled = false; }
        } }, `Store the ${p.rows} rows`)));
    } catch (err) { preview.replaceChildren(h("p", { class: "error-text" }, err.message)); }
  });
  const { close } = drawer(`Import rows for NAAC ${code}`, h("div", { class: "stack-lg" },
    h("p", {}, "The console finds the sheet and the heading row, maps each heading to the template, and checks every row. Nothing is stored until you confirm. The original file is not changed."),
    field("Excel or CSV file", input), preview), { subtitle: d.rows.template.title });
}

async function rowsBrowser(ctx, d, start = {}) {
  const code = d.metric.code;
  let school = "", flagged = start.flagged || 0, q = "", page = 1;
  const host = h("div", { class: "stack" });
  const selS = select("school", [["", "All schools"], ...d.schools.map((s) => [s.code, s.name])], "", { "aria-label": "School", onchange: () => { school = selS.value; page = 1; load(); } });
  const selF = select("flagged", [["0", "All rows"], ["1", "Flagged only"]], String(flagged), { "aria-label": "Rows", onchange: () => { flagged = Number(selF.value); page = 1; load(); } });
  const search = h("input", { type: "search", placeholder: "Search code or title", "aria-label": "Search rows", onchange: () => { q = search.value.trim(); page = 1; load(); } });
  const cols = d.rows.template.columns.filter((c) => !["school", "introduced", "document"].includes(c.key));
  async function load() {
    const r = await api(`/api/naac/${code}/rows?school=${school}&flagged=${flagged}&q=${encodeURIComponent(q)}&page=${page}&per=50`);
    host.replaceChildren(h("div", { class: "stack" },
      h("p", { class: "small" }, `${r.total} rows`),
      r.rows.length ? dataTable({ caption: "Rows", rows: r.rows, columns: [
        { key: "school", label: "School", render: (x) => titleCell(x.school || "?", x.data.school_as_written) },
        ...cols.map((c) => ({ key: c.key, label: c.label, title: c.key === "course_title", render: (x) => String(x.data[c.key] ?? "") })),
        { key: "issues", label: "Problem", render: (x) => x.issues.length ? h("span", { class: "chip warn", title: x.issues.join("; ") }, x.issues[0]) : "" },
      ] }) : empty("No row matches.", "Clear the filters."),
      h("div", { class: "row" },
        page > 1 ? h("button", { class: "btn small", type: "button", onclick: () => { page--; load(); } }, "Previous") : null,
        page * 50 < r.total ? h("button", { class: "btn small", type: "button", onclick: () => { page++; load(); } }, "Next") : null)));
  }
  drawer(`NAAC ${code}: rows`, h("div", { class: "stack-lg" }, h("div", { class: "toolbar" }, selS, selF, search), host), { subtitle: d.rows.template.title });
  load();
}

// ------------------------------------------------ links between NEP parameters and NAAC metrics
export function linksBlock(ctx, links, reload, side) {
  const u = ctx.user;
  const canDecide = u.can_approve && u.writable_offices.includes("QUALITY");
  return h("div", { class: "stack" },
    h("h3", {}, side === "naac" ? "Linked NEP 2020 parameters" : "Linked NAAC metrics"),
    links.length ? h("ul", { class: "files" }, links.map((l) => {
      const [label, kind] = LINK[l.status];
      const ref = side === "naac" ? `NEP ${l.from_ref}` : `NAAC ${l.to_ref}`;
      const title = side === "naac" ? l.from_title : l.to_title;
      return h("li", {},
        h("div", { class: "row between" },
          h("a", { href: side === "naac" ? ctx.href("academics/nep", { open: l.from_ref }) : ctx.href("quality/naac", { open: `NAAC-HS:${l.to_ref}` }) }, h("strong", {}, ref)),
          h("span", { class: `chip ${kind}` }, label)),
        h("span", { class: "sub" }, title || ""),
        h("span", { class: "sub muted" }, `Basis: ${l.basis}`),
        l.decided_by ? h("span", { class: "sub muted" }, `${label} by ${l.decided_by}${l.decision_note ? `: ${l.decision_note}` : ""}`) : null,
        canDecide && l.status === "proposed" ? h("div", { class: "row" },
          h("button", { class: "btn small", type: "button", onclick: () => decide(l, "approved", reload) }, "Approve the link"),
          h("button", { class: "btn small", type: "button", onclick: () => decide(l, "rejected", reload) }, "Reject")) : null);
    })) : h("p", { class: "muted small" }, "No link yet."),
    h("p", { class: "small muted" }, "A link says the two ask about the same thing, so one set of records answers both. It counts once an IQAC approver accepts it."));
}

async function decide(l, decision, reload) {
  const note = decision === "rejected" ? await askReason(`Reject the link NEP ${l.from_ref} to NAAC ${l.to_ref}`, "Why does the link not hold?") : null;
  if (decision === "rejected" && !note) return;
  api(`/api/framework-links/${l.id}/decide`, { method: "POST", body: { decision, note } })
    .then(() => { toast(decision === "approved" ? "Link approved." : "Link rejected."); reload(); }).catch((e) => toast(e.message, "bad"));
}

// ------------------------------------------------ the Links tab: every proposal in one place
export async function linksTab(ctx) {
  const o = await api("/api/framework-links");
  const cov = await api("/api/naac/coverage");
  let fs = "proposed";
  const host = h("div", {});
  const selS = select("status", [["proposed", "Proposed"], ["approved", "Approved"], ["rejected", "Rejected"], ["", "All"]], fs, { "aria-label": "Status", onchange: () => { fs = selS.value; draw(); } });
  const u = ctx.user;
  const canDecide = u.can_approve && u.writable_offices.includes("QUALITY");
  function draw() {
    const rows = o.links.filter((l) => !fs || l.status === fs);
    host.replaceChildren(rows.length ? dataTable({ caption: "NEP 2020 to NAAC links", rows, pageSize: 40, columns: [
      { key: "from_ref", label: "NEP", render: (l) => h("strong", {}, l.from_ref) },
      { key: "from_title", label: "NEP parameter", title: true, render: (l) => titleCell(l.from_title || "", l.area || "") },
      { key: "to_ref", label: "NAAC", render: (l) => h("a", { href: ctx.href("quality/naac", { open: `NAAC-HS:${l.to_ref}` }) }, l.to_ref) },
      { key: "to_title", label: "NAAC metric", title: true, render: (l) => titleCell(l.to_title || "", l.basis) },
      { key: "status", label: "Status", render: (l) => h("span", { class: `chip ${LINK[l.status][1]}` }, LINK[l.status][0]) },
      { key: "act", label: "", render: (l) => canDecide && l.status === "proposed" ? h("div", { class: "row", style: { flexWrap: "nowrap", whiteSpace: "nowrap" } },
          h("button", { class: "btn small", type: "button", onclick: () => decide(l, "approved", () => ctx.reload()) }, "Approve"),
          h("button", { class: "btn small", type: "button", onclick: () => decide(l, "rejected", () => ctx.reload()) }, "Reject")) : "" },
    ] }) : empty("Nothing with this status.", "Choose another status."));
  }
  draw();
  const d = cov.definitions;
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "What the NAAC engine holds"),
        h("p", {}, "Counted from the database, not typed in."))),
      h("dl", { class: "kv" },
        h("dt", {}, "Metrics"), h("dd", {}, String(cov.metrics)),
        h("dt", {}, "Definitions"), h("dd", {}, `${d.sourced || 0} sourced, ${(d.attested || 0) + (d.unverified || 0)} supplied and not confirmed, ${(d.rejected || 0) + (d.missing || 0)} still to source`),
        h("dt", {}, "Numeric metrics with a calculation"), h("dd", {}, `${cov.numeric_with_rule} of ${cov.numeric}; ${cov.rules_from_dvv} take their inputs from NAAC's DVV reports`),
        h("dt", {}, "Document lists"), h("dd", {}, `${cov.with_documents} metrics`),
        h("dt", {}, "School-wise row templates"), h("dd", {}, String(cov.row_templates)),
        h("dt", {}, "NEP parameters linked"), h("dd", {}, `${o.parameters_linked} of ${o.parameters}, to ${o.metrics_linked} NAAC metrics: ${o.counts.proposed} proposed, ${o.counts.approved} approved, ${o.counts.rejected} rejected`))),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "NEP 2020 and NAAC links"),
        h("p", {}, "Each link carries the reason it was proposed. An IQAC approver accepts or rejects it; the ledger keeps the decision.")), selS),
      host));
}
