// Shared page templates (v11): the hub page, registers (toolbar, table, record drawer, add form),
// evidence upload, and the faculty-scope note. Every area page is built from these.
import { cycle } from "../inst.js";
import { openLineage } from "./lineage.js";
import * as UI from "../ui.js";
import { columns as colChart, inspectorPane, kv, queuePane, sectionBench, shareBar, workbench } from "../kit.js";
import { api, crumbs, dataTable, drawer, empty, field, fileInput, fmtDate, form, h, icon, num, pageHead, select, src, statusChip,
  tabNav, titleCell, toast, uploadEvidence } from "../ui.js";

// ------------------------------------------------ hub template
// Header (title, purpose, primary action), at most four figures, tabs, then the active tab.
export function hub(ctx, { area, title, purpose, tabs, current, figuresEl, body, actions, trail, flow }) {
  const tabItems = tabs.map((t) => ({ ...t, href: ctx.href(`${area}/${t.id}`) }));
  // 12.18: the page is named by where it sits in the console's map (heading, then page), so the heading, the menu
  // and the tabs always agree; a view's own trail is used only off the map.
  const w = ctx.where ? ctx.where(area, current) : null;
  const heading = w ? w.page.label : title;
  const trail2 = w && !w.heading.single ? [[w.heading.label], [w.page.label]] : trail;
  // 14.0 stage 3: a page that is not a workbench is shown as one, a tab per section, unless it asks to flow.
  if (body && !flow && !(body.classList?.contains("workbench") || body.querySelector?.(":scope > .workbench"))) body = sectionBench(body);
  const fit = body && (body.classList?.contains("workbench") || body.querySelector?.(":scope > .workbench"));
  return h("div", { class: fit ? "page fit bench" : "page" },
    crumbs(trail2),
    pageHead(heading, purpose, actions),
    (ctx.sectionBar && ctx.sectionBar(area, current, tabs)) || (tabItems.length > 1 ? tabNav(tabItems, current, `${title} sections`) : null),
    scopeNote(ctx),
    figuresEl || null,
    body);
}

export function scopeNote(ctx) {
  if (!ctx.scope) return null;
  return h("p", { class: "notice", role: "note" }, `Showing ${ctx.facultyName(ctx.scope)}. Records are filtered to this faculty. `,
    "Published figures exist only for the whole university, so they are shown greyed out and marked as institution-level. ",
    h("a", { href: `#/${ctx.path.join("/")}` }, "Show the whole university"));
}

// A figure that is institution-level while a faculty is selected is greyed and says so.
export function scopedMeta(ctx, ...meta) {
  return ctx.scope ? ["Institution-level only", ...meta] : meta;
}

export function tabOf(ctx, tabs, fallback) {
  // A section is named in the path (#/quality/crosswalk) or, from older links, in ?tab= (#/quality?tab=crosswalk).
  const t = ctx.path[1] || ctx.query.tab;
  return tabs.some((x) => x.id === t) ? t : fallback;
}

// ------------------------------------------------ offices and registers
const cache = new Map();
export async function office(ctx, code) {
  const key = `${code}|${ctx.scope || ""}`;
  const qs = new URLSearchParams({ ...(ctx.scope ? { scope: ctx.scope } : {}), ...(ctx.lens?.year ? { year: ctx.lens.year } : {}),
    ...(ctx.lens?.semester && ctx.lens.semester !== "year" ? { semester: ctx.lens.semester } : {}) });
  const data = await api(`/api/offices/${code}${qs.toString() ? `?${qs}` : ""}`);
  cache.set(key, data);
  return data;
}
export const regOf = (officeData, code) => officeData.registers.find((r) => r.code === code);

// Which fields each register shows as columns (the rest are in the record drawer). At most four,
// plus the title and the status, so a table never exceeds six columns.
const COLUMNS = {
  dispatch: ["reference", "addressee", "direction", "dated"],
  requests: ["request_type", "received_on", "respond_by"],
  breaches: ["detected_on", "records_affected", "system"],
  programmes: ["code", "level"],
  exams: ["session", "starts_on", "results_due", "candidates"],
  cie: ["programme", "completion_pct", "due_on"],
  degree_seals: ["programme", "batch", "degrees", "convocation_on"],
  recruitment: ["cadre", "posts"],
  publications: ["venue", "year", "indexing"],
  grants: ["agency", "amount_lakh", "sanction_ref"],
  patents: ["application_no", "filed_on"],
  incubation: ["sector", "admitted_on"],
  grievances: ["category", "received_on", "resolve_by"],
  policies: ["version", "approved_by", "review_on"],
  admissions: ["programme", "cycle", "seats", "admitted"],
  placements: ["organisation", "ctc_lakh", "offer_date"],
  events: ["event_type", "event_date", "venue"],
  campaigns: ["channel", "starts_on", "ends_on"],
  enquiries: ["programme", "channel", "received_on"],
};

// What each register holds and how a record gets into it: shown when the register is empty.
const HELP = {
  dispatch: "Outward and inward letters with their reference numbers. Council notices are added here automatically.",
  requests: "Requests from students, staff and applicants about their personal data, with the date a reply is due.",
  breaches: "Personal data breaches. The Board must receive a detailed report within 72 hours of the breach becoming known.",
  programmes: "Degree programmes approved by the Academic Council.",
  exams: "Examination sessions with their dates and number of candidates.",
  cie: "Continuous internal evaluation: how far marks entry has reached for each programme.",
  degree_seals: "Batches of degrees prepared, verified and sealed for convocation.",
  recruitment: "Requests to fill teaching posts, from requisition to appointment.",
  publications: "Journal and conference papers. Add each one with its DOI so it can be checked.",
  grants: "Research grants. Add each one from its sanction letter; the letter is stored as evidence.",
  patents: "Patent applications. Add each one with its application number.",
  incubation: "Ventures admitted to the incubator, and where they are now.",
  grievances: "Grievances from students, staff and parents, with the date they must be resolved by.",
  policies: "Statutes and policies, the body that approved them and when they are next reviewed.",
  admissions: "Admissions for each programme and cycle, against the sanctioned seats.",
  placements: "Placement offers. Add each one from its offer letter.",
  events: "Institutional events, from proposal to completion.",
  campaigns: "Outreach campaigns for admissions and visibility.",
  enquiries: "Admission enquiries and how far each one has progressed.",
};

// What an empty register is for in the return, and its first entry's noun (12.13).
const NOUN = { dispatch: "letter", requests: "data request", breaches: "data breach", programmes: "programme", exams: "examination session",
  cie: "internal evaluation", degree_seals: "degree batch", recruitment: "recruitment request", publications: "paper", grants: "grant",
  patents: "patent application", incubation: "venture", grievances: "grievance", policies: "statute or policy", admissions: "admission cycle",
  placements: "placement offer", events: "event", campaigns: "campaign", enquiries: "enquiry" };
const METRICS_FOR = { patents: ["3.4.3"], grants: ["3.2.1", "3.2.2"], publications: ["3.4.5", "3.4.6"], placements: ["5.2.2"], grievances: ["5.1.5"] };
let naacOnce = null;
const naacMetrics = () => (naacOnce ||= api("/api/accreditation/NAAC-HS").then((d) => Object.fromEntries(d.metrics.map((m) => [m.code, m]))).catch(() => ({})));

// An empty register: what belongs here, which metric it feeds and what the institution last submitted for it
// (read from the Cycle 1 return, never typed in), then the two ways to begin.
function richEmpty(ctx, regCode, reg, canAdd, onAdd) {
  const noun = NOUN[regCode] || "record";
  const article = /^[aeiou]/.test(noun) ? "an" : "a";
  const scoped = ctx.scope && !reg.central;
  const bench = h("div", { class: "stack" });
  const codes = METRICS_FOR[regCode];
  if (codes) naacMetrics().then((by) => {
    const lines = codes.map((c) => by[c]).filter(Boolean).map((m) => {
      const series = m.ssr_inputs ? Object.values(JSON.parse(m.ssr_inputs))[0] : null;
      const years = series && !series.single ? Object.entries(series).sort().map(([y, v]) => `${y}: ${v}`).join(", ") : "";
      return h("span", { class: "benchmark" }, `NAAC ${m.code}, ${cycle()} return: ${m.ssr_blank ? "filed blank" : m.ssr_value ?? m.cycle1_value ?? "not recorded"}`, years ? ` (${years})` : "");
    });
    bench.replaceChildren(...lines);
  });
  return h("div", { class: "empty rich" },
    h("strong", {}, scoped ? `No ${noun} for ${ctx.facultyName(ctx.scope)} is recorded yet.` : `No ${noun} is recorded yet.`),
    codes ? h("p", { class: "small muted" }, `Entries here feed NAAC ${codes.join(" and ")} and the returns built from them.`) : null,
    bench,
    canAdd ? h("div", { class: "actions" },
      h("button", { class: "btn primary", type: "button", onclick: onAdd }, icon("plus", 18), `Add ${article} ${noun}`),
      h("a", { class: "btn", href: ctx.href("records/import") }, "Import from a spreadsheet")) : null);
}

export function fieldValue(f, v, ctx) {
  if (v === undefined || v === null || v === "") return "";
  if (f.type === "date") return fmtDate(v);
  if (f.type === "number") return /(^|_)year$/.test(f.key) ? String(v) : f.key.endsWith("_lakh") ? `₹${num(v)} lakh` : f.key.endsWith("_pct") ? `${num(v)}%` : num(v);
  if (f.type.startsWith("select:")) return String(v).charAt(0).toUpperCase() + String(v).slice(1);
  return String(v);
}

function sourceFor(e) {
  if (e.source_kind === "demonstration") return src("demonstration", "Sample record for the demonstration. Not a record of any real institution.");
  if (e.source_kind === "official") return src("official", e.source_title);
  return null;
}

// A register (14.0, stage 3): a workbench. Left, the register's records for the year and semester in the ribbon
// (search, status, 15 to a page, J and K to step). Right, the overview until a record is picked: how many records each
// year holds, how they stand, what they add up to and which returns they feed; then the picked record, with the status
// changes its office may make. Several registers can share one workbench (a filter chooses between them).
const cap = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);
const ASIDE = { grants: "amount_lakh", placements: "ctc_lakh", publications: "indexing", patents: "filed_on", incubation: "admitted_on",
  events: "event_date", grievances: "resolve_by", requests: "respond_by", breaches: "detected_on", admissions: "admitted", dispatch: "dated",
  enquiries: "received_on", campaigns: "starts_on", exams: "starts_on", cie: "completion_pct", degree_seals: "convocation_on", policies: "review_on",
  recruitment: "posts", programmes: "level" };
const TONE = { grievances: (e) => e.status !== "resolved" && e.status !== "closed" && e.data.resolve_by && e.data.resolve_by < new Date().toISOString().slice(0, 10) ? "bad" : "",
  requests: (e) => e.status !== "closed" && e.data.respond_by && e.data.respond_by < new Date().toISOString().slice(0, 10) ? "bad" : "" };

// 14.1: a statutory reply clock on the row itself: days left until the date, or days past it, while the record is open.
const clock = (key, done) => (e) => {
  if (done.includes(e.status) || !e.data[key]) return null;
  const d = Math.round((new Date(e.data[key] + "T00:00:00") - new Date(new Date().toISOString().slice(0, 10) + "T00:00:00")) / 86400000);
  return h("span", { class: `chip ${d < 0 ? "bad" : d <= 3 ? "warn" : ""}` }, d < 0 ? `${-d} ${-d === 1 ? "day" : "days"} over` : d === 0 ? "Due today" : `${d} ${d === 1 ? "day" : "days"} left`);
};
const ASIDE_FN = { grievances: clock("resolve_by", ["resolved", "closed"]), requests: clock("respond_by", ["closed"]) };

export function registerSection(ctx, officeData, regCode, opts = {}) {
  return registerBench(ctx, [{ data: officeData, code: regCode }], opts);
}

export function registerBench(ctx, parts, { title, overview, sortKey, columns, tabs: moreTabs = [] } = {}) {
  const regs = parts.map((p) => ({ office: p.data.office.code, canAdd: p.data.can_write, reg: regOf(p.data, p.code), code: p.code }));
  const first = regs[0];
  const many = regs.length > 1;
  const all = regs.flatMap((r) => r.reg.entries.map((e) => ({ ...e, _r: r })));
  const keysOf = (r) => columns || COLUMNS[r.code] || r.reg.fields.slice(0, 3).map((f) => f.key);
  const fieldsOf = (r) => keysOf(r).map((k) => r.reg.fields.find((f) => f.key === k)).filter(Boolean);
  const statuses = [...new Set(regs.flatMap((r) => r.reg.statuses))];
  const head = title || (many ? regs.map((r) => r.reg.title).join(" and ") : first.reg.title);
  const L = ctx.lens || {};
  const termless = regs.every((r) => r.reg.termless);
  const years = {};
  regs.forEach((r) => Object.entries(r.reg.facets?.years || {}).forEach(([y, n]) => { if (y && y !== "null") years[y] = (years[y] || 0) + n; }));
  const add = (r) => (r.canAdd ? () => addRecord(ctx, r.office, r.reg) : null);
  const addBtns = regs.filter((r) => r.canAdd).map((r) => h("button", { class: "btn primary small", type: "button", onclick: add(r) }, icon("plus", 16),
    many ? `Add to ${r.reg.title.toLowerCase()}` : "Add record"));

  const elsewhere = () => {
    const other = Object.entries(years).filter(([y]) => y !== L.year).sort().reverse();
    return other.length && !termless ? h("div", { class: "stack" }, h("p", { class: "small muted" }, "Records in other years:"),
      h("div", { class: "row" }, other.slice(0, 6).map(([y, n]) => h("button", { class: "btn small", type: "button", onclick: () => ctx.setYear(y) }, `${y} (${n})`)))) : null;
  };
  const queue = queuePane({
    title: head, items: all, key: (e) => `${e._r.code}:${e.id}`, searchLabel: `Search ${head.toLowerCase()}`,
    note: termless ? "Kept regardless of the year chosen in the ribbon." : (L.year ? `${L.year}${L.semester && L.semester !== "year" ? `, ${L.semester} semester` : ""}${ctx.scope ? `, ${ctx.facultyName(ctx.scope)}` : ""}` : null),
    text: (e) => `${e.title} ${Object.values(e.data).join(" ")} ${e.status}`,
    filters: [
      ...(many ? [{ id: "reg", label: "Register", all: "Every register", options: regs.map((r) => [r.code, r.reg.title]), test: (e, v) => e._r.code === v }] : []),
      { id: "status", label: "Statuses", options: statuses.map((x) => [x, cap(x)]), test: (e, v) => e.status === v },
      ...(!ctx.scope && ctx.faculties.length ? [{ id: "fac", label: "Schools", options: ctx.faculties.map((f) => [f.code, f.name]), test: (e, v) => e.faculty === v }] : []),
    ],
    sort: [
      ...(sortKey ? [{ id: "key", label: "By date", by: (a, b) => String(b.data[sortKey] || "").localeCompare(String(a.data[sortKey] || "")) }] : []),
      { id: "recent", label: "Latest change first", by: (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) || b.id - a.id },
      { id: "title", label: "Title, A to Z", by: (a, b) => a.title.localeCompare(b.title) },
    ],
    row: (e) => {
      const fs = fieldsOf(e._r);
      const asideKey = ASIDE[e._r.code];
      const asideField = e._r.reg.fields.find((f) => f.key === asideKey);
      return {
        meta: [statusChip(e.status), many ? h("span", {}, e._r.reg.title) : null, e.faculty && !ctx.scope ? h("span", {}, ctx.facultyName(e.faculty)) : null,
          e.source_kind === "demonstration" ? h("span", { class: "chip warn" }, "Demo") : null].filter(Boolean),
        title: e.title,
        aside: ASIDE_FN[e._r.code]?.(e) || (asideField ? fieldValue(asideField, e.data[asideKey], ctx) : null),
        sub: fs.filter((f) => f.key !== asideKey).map((f) => fieldValue(f, e.data[f.key], ctx)).filter(Boolean).join(", "),
        tone: TONE[e._r.code]?.(e),
      };
    },
    onPick: (e) => bench.show(e ? recordPane(e) : overviewPane()),
    empty: h("div", { class: "wb-none" },
      h("p", {}, termless || !L.year ? `Nothing is recorded in ${head.toLowerCase()} yet.` : `Nothing in ${head.toLowerCase()} for ${L.year}${ctx.scope ? ` in ${ctx.facultyName(ctx.scope)}` : ""}.`),
      elsewhere()),
    action: addBtns.length === 1 ? addBtns[0] : null,
  });

  function overviewPane() {
    const byStatus = statuses.map((x, i) => ({ label: cap(x), value: all.filter((e) => e.status === x).length, tone: /declined|rejected|cancelled|lapsed/.test(x) ? "bad" : "" }));
    const ys = Object.keys(years).sort().slice(-7);
    const codes = [...new Set(regs.flatMap((r) => METRICS_FOR[r.code] || []))];
    const sums = summaryOf(regs, all);
    return inspectorPane({
      title: head, sub: regs.map((r) => HELP[r.code]).filter(Boolean).join(" "),
      actions: [...(addBtns.length > 1 ? addBtns : []), regs.some((r) => r.canAdd) ? h("a", { class: "btn small", href: ctx.href("records/import") }, "Import from a spreadsheet") : null].filter(Boolean),
      tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
        sums.length ? h("div", { class: "strip" }, sums.map((x) => h("div", { class: "strip-item" }, h("span", { class: "si-label" }, x.label), h("span", { class: "si-value" }, x.value),
          x.meta ? h("span", { class: "si-meta" }, x.meta) : null))) : null,
        !termless && ys.length ? h("div", { class: "wb-section" }, h("h3", {}, "Records by academic year"),
          colChart(ys.map((y) => ({ label: y, value: years[y] })), { highlight: L.year, label: `${head} by year` }),
          h("p", { class: "small muted" }, L.year ? `The highlighted year is the one chosen in the ribbon. Choose another there to list its records.` : "")) : null,
        all.length ? h("div", { class: "wb-section" }, h("h3", {}, L.year && !termless ? `How the ${all.length} records of ${L.year} stand` : `How the ${all.length} records stand`),
          shareBar(byStatus.filter((x) => x.value), { label: "Status" })) : richEmpty(ctx, first.code, first.reg, first.canAdd, add(first) || (() => {})),
        overview || null,
        codes.length ? h("div", { class: "wb-section" }, h("h3", {}, "Where these records count"),
          h("p", { class: "small" }, "Each record feeds ", codes.map((c, i) => [i ? ", " : "", h("a", { href: ctx.href("quality/naac", { open: `NAAC-HS:${c}` }) }, `NAAC ${c}`)]),
            " and the returns built from them. Nobody types the totals.")) : null) }, ...moreTabs],
    });
  }

  function recordPane(e) {
    const r = e._r;
    const moves = r.canAdd ? r.reg.statuses.filter((x) => x !== e.status) : [];
    const pane = inspectorPane({
      title: e.title, sub: `${r.reg.title}${e.faculty ? `, ${ctx.facultyName(e.faculty)}` : ", whole university"}`,
      back: () => { queue.clear(); },
      chips: [statusChip(e.status), sourceFor(e), e.academic_year ? h("span", { class: "chip" }, `${e.academic_year}${e.semester && e.semester !== "year" ? `, ${e.semester}` : ""}`) : null].filter(Boolean),
      actions: [
        ...moves.slice(0, 2).map((m) => h("button", { class: "btn small", type: "button", onclick: async () => {
          try {
            await api(`/api/register-entries/${e.id}`, { method: "PATCH", body: { status: m } });
            toast(`Marked as ${m}. The change is in the ledger with your name.`); ctx.reload();
          } catch (err) { toast(err.message, "bad"); }
        } }, `Mark as ${m}`)),
      ],
      tabs: [{ id: "d", label: "Details", render: () => h("div", { class: "stack-lg" },
        kv([...r.reg.fields.map((f) => [f.label, fieldValue(f, e.data[f.key], ctx) || null]),
          ["School", e.faculty ? ctx.facultyName(e.faculty) : "Whole university"],
          ["Academic year", e.academic_year ? `${e.academic_year}${e.semester && e.semester !== "year" ? `, ${e.semester} semester` : ""}` : null],
          ["Recorded by", e.created_by === "import" ? "Imported with the demonstration data" : e.created_by],
          ["Last changed", fmtDate(e.updated_at)]]),
        moves.length > 3 ? h("div", { class: "row" }, moves.slice(3).map((m) => h("button", { class: "btn small", type: "button", onclick: async () => {
          try { await api(`/api/register-entries/${e.id}`, { method: "PATCH", body: { status: m } }); toast(`Marked as ${m}.`); ctx.reload(); } catch (err) { toast(err.message, "bad"); }
        } }, `Mark as ${m}`))) : null,
        !r.canAdd ? h("p", { class: "small muted" }, "Your role can read this register but not change it.") : null) }],
    });
    return pane;
  }

  const bench = workbench(queue, overviewPane());
  const want = Number(ctx.query.open);
  if (want) { const e = all.find((x) => x.id === want); if (e) setTimeout(() => queue.pick(`${e._r.code}:${e.id}`), 0); }
  return bench.el;
}

// What a register adds up to, for its overview (only figures the records themselves give).
function summaryOf(regs, all) {
  const out = [];
  const sum = (k, list = all) => list.reduce((n, e) => n + (Number(e.data[k]) || 0), 0);
  const codes = regs.map((r) => r.code);
  if (codes.includes("grants")) {
    const live = all.filter((e) => ["sanctioned", "ongoing", "completed"].includes(e.status));
    out.push({ label: "Sanctioned", value: `₹${num(Math.round(sum("amount_lakh", live) * 100) / 100)} lakh`, meta: `${live.length} of ${all.length} grants` });
  }
  if (codes.includes("publications")) {
    const idx = all.filter((e) => ["Scopus", "Web of Science", "UGC-CARE"].includes(e.data.indexing));
    out.push({ label: "Indexed papers", value: String(idx.length), meta: `${all.filter((e) => e.data.doi).length} with a DOI` });
  }
  if (codes.includes("placements")) {
    const offers = all.filter((e) => e.status !== "declined" && Number(e.data.ctc_lakh) > 0).map((e) => Number(e.data.ctc_lakh)).sort((a, b) => a - b);
    out.push({ label: "Offers", value: String(offers.length), meta: offers.length >= 10 ? `Median ₹${num(offers[offers.length >> 1])} lakh` : "Median shown from 10 offers" });
  }
  if (codes.includes("admissions")) out.push({ label: "Admitted against seats", value: `${num(sum("admitted"))} of ${num(sum("seats"))}`,
    meta: sum("seats") ? `${Math.round((100 * sum("admitted")) / sum("seats"))}% of seats filled` : null });
  if (codes.includes("events")) out.push({ label: "Participants", value: num(sum("participants")), meta: `${all.length} events` });
  if (codes.includes("grievances")) {
    const today = new Date().toISOString().slice(0, 10);
    const open = all.filter((e) => !["resolved", "closed"].includes(e.status));
    out.push({ label: "Open grievances", value: String(open.length), meta: `${open.filter((e) => e.data.resolve_by && e.data.resolve_by < today).length} past their date` });
  }
  if (codes.includes("patents")) out.push({ label: "Granted", value: `${all.filter((e) => e.status === "granted").length} of ${all.length}`, meta: "Patents filed" });
  if (codes.includes("incubation")) out.push({ label: "In the incubator", value: String(all.filter((e) => e.status === "incubated").length), meta: `${all.filter((e) => e.status === "graduated").length} graduated` });
  return out;
}

export function addRecord(ctx, code, reg, preset = {}) {
  const inputs = reg.fields.map((f) => {
    let input;
    if (f.type.startsWith("select:")) input = select(f.key, [["", "Choose"], ...f.type.slice(7).split("|").map((x) => [x, x.charAt(0).toUpperCase() + x.slice(1)])], preset[f.key] || "");
    else input = h("input", { name: f.key, type: f.type === "number" ? "number" : f.type === "date" ? "date" : "text", min: f.type === "number" ? 0 : null, step: "any", value: preset[f.key] ?? null });
    return field(f.label, input);
  });
  const { close } = drawer(`Add to ${reg.title.toLowerCase()}`, form([
    field("Title", h("input", { name: "title", required: true, minlength: 2, maxlength: 200 }), "A short description someone else would recognise."),
    h("div", { class: "field-row" }, inputs),
    h("div", { class: "field-row" },
      field("Faculty", select("faculty", [["", "Whole university"], ...ctx.faculties.map((f) => [f.code, f.name])], ctx.scope || "")),
      field("Status", select("status", reg.statuses.map((x) => [x, x.charAt(0).toUpperCase() + x.slice(1)]), reg.statuses[0]))),
  ], "Save record", async (fd) => {
    const data = {};
    reg.fields.forEach((f) => { data[f.key] = fd.get(f.key); });
    await api(`/api/offices/${code}/registers/${reg.code}`, { method: "POST", body: { title: fd.get("title"), status: fd.get("status"), data, faculty: fd.get("faculty") || null } });
    close(); toast("Record saved and entered in the ledger."); ctx.reload();
  }), { subtitle: "The record is entered in the ledger with your name." });
}

// ------------------------------------------------ evidence upload in a drawer
export function evidenceDrawer(ctx, officeCode, { title = "Add evidence", label = "", onDone } = {}) {
  const { close } = drawer(title, form([
    field("What this file proves", h("input", { name: "label", required: true, maxlength: 200, value: label || null })),
    field("File", fileInput(), "PDF, image, Word, Excel, CSV or text, up to 10 MB. Its SHA-256 fingerprint is recorded in the ledger."),
  ], "Store evidence", async (fd) => {
    const file = fd.get("file");
    if (!file || !file.size) throw new Error("Choose a file that is not empty.");
    const r = await uploadEvidence(file, fd.get("label"), officeCode);
    close(); toast(`Stored. Fingerprint ${r.sha256.slice(0, 12)}…`);
    onDone ? onDone(r) : ctx.reload();
  }));
}

export function officeLabel(ctx, code) { return ctx.officeName(code); }

// ------------------------------------------------ published and computed figures
export async function metrics() {
  const r = await api("/api/metrics");
  return Object.fromEntries(r.metrics.map((m) => [m.code, m]));
}

// A summary figure from a recorded metric: value, label, year, source, and the scope caveat.
export function metricFigure(ctx, m, label, extraMeta = []) {
  if (!m) return null;
  const { fmt, metricSrc } = UI;
  return { value: fmt(m.latest.value, m.unit === "ratio" ? "ratio" : m.unit), label: label || m.name, dim: !!ctx.scope,
    meta: [...(ctx.scope ? ["Institution-level only"] : []), m.latest.period, metricSrc(m), ...extraMeta],
    onClick: m.code ? () => openLineage(m.code) : null };     // 12.14: every headline figure opens its lineage
}
