// 12.8 screens: the SSR, AISHE, mandatory disclosures, the statutory year plan, applications, degrees,
// placements and alumni. Each reads one API and keeps to the console's building blocks.
import { cycle } from "../inst.js";
import { api, dataTable, drawer, empty, field, fileItem, fmtDate, form, h, icon, meter, num, select, titleCell, toast } from "../ui.js";
import { columns, inspectorPane, kv, queuePane, strip, workbench } from "../kit.js";

const chip = (kind, text) => h("span", { class: `chip ${kind}` }, text);
const can = (ctx, office) => ctx.user.writable_offices.includes(office);
const STATUS = { sourced: ["ok", "Sourced"], no_evidence: ["warn", "No evidence"], partial: ["warn", "Partly filled"], missing: ["bad", "Missing"] };
const statusChip = (s) => chip(...(STATUS[s] || ["", s]));
const thisYear = () => { const t = new Date(); const y = t.getMonth() >= 6 ? t.getFullYear() : t.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; };

// ------------------------------------------------ Accreditation > SSR
export async function ssrTab(ctx) {
  const start = ctx.query.start || "";
  const d = await api(`/api/ssr${start ? `?start=${start}` : ""}`);
  const items = [
    ...d.profile.map((p) => ({ k: `P:${p.ref}`, group: "P", type: "profile", code: p.ref, title: p.label, status: p.status, p })),
    ...d.criteria.flatMap((c) => c.metrics.map((m) => ({ k: `M:${m.code}`, group: String(c.criterion), type: m.kind === "QlM" ? "text" : "metric", code: m.code, title: m.title, status: m.status, m, c }))),
    ...d.executive.map((e) => ({ k: `E:${e.key}`, group: "E", type: "exec", code: "Summary", title: e.label, status: e.text ? "sourced" : "missing", e })),
  ];
  const reopen = (k) => { const want = ctx.href("quality/ssr", { start: d.start, open: k }); if (location.hash !== want) location.hash = want; else ctx.reload(); };
  const pick = select("start", d.windows.map((w) => [w.start, w.label]), d.start, { "aria-label": "Assessment period", onchange: () => { location.hash = ctx.href("quality/ssr", { start: pick.value }); } });
  const queue = queuePane({
    title: `SSR ${d.years[0]} to ${d.years.at(-1)}`, items, key: (x) => x.k, searchLabel: "Search metric number or words",
    note: `${d.done} of ${d.items} items sourced`,
    text: (x) => `${x.code} ${x.title}`,
    filters: [
      { id: "g", label: "Parts", all: "Every part", options: [["P", "Extended Profile"], ...d.criteria.map((c) => [String(c.criterion), `Criterion ${c.criterion}: ${c.name}`]), ["E", "Executive summary"]], test: (x, v) => x.group === v },
      { id: "s", label: "Statuses", options: [["sourced", "Sourced"], ["no_evidence", "Without evidence"], ["partial", "Partly filled"], ["missing", "Missing"]], test: (x, v) => x.status === v },
      { id: "k", label: "Kinds", options: [["metric", "Quantitative (QnM)"], ["text", "Qualitative (QlM)"]], test: (x, v) => x.type === v },
    ],
    row: (x) => ({
      meta: [statusChip(x.status), x.type === "metric" ? h("span", { class: "chip" }, "QnM") : x.type === "text" ? h("span", { class: "chip" }, "QlM") : h("span", {}, x.group === "P" ? "Extended Profile" : "Executive summary")],
      title: `${x.type === "exec" ? "" : `${x.code} `}${x.title}`,
      aside: x.type === "metric" ? `${x.m.filled} of 5 years` : x.type === "profile" ? `${d.years.filter((y) => x.p.years?.[y]?.value != null).length} of 5` : null,
      sub: x.type === "profile" ? "" : x.type === "metric" ? (x.m.cycle1_value ? `${cycle()}: ${x.m.cycle1_value}` : x.m.ki_name || "") : x.type === "text" ? (x.m.text ? x.m.text.slice(0, 90) : "Not written") : x.type === "exec" ? (x.e.text ? x.e.text.slice(0, 90) : "Not written") : "",
      tone: x.status === "missing" ? "bad" : x.status === "partial" || x.status === "no_evidence" ? "warn" : "",
    }),
    onPick: (x) => bench.show(x ? itemPane(x) : overview()),
  });
  const yearCols = (vals) => columns(d.years.map((y) => { const v = vals?.[y]?.value; return { label: y, value: v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v) }; }), { label: "By year", format: (v) => num(v) });
  function overview() {
    return inspectorPane({ title: `Self Study Report, ${d.years[0]} to ${d.years.at(-1)}`, sub: d.note,
      actions: [pick, h("a", { class: "btn small", href: `/api/ssr.csv?start=${d.start}`, download: `ssr-${d.start}.csv` }, icon("download", 16), "Export to Excel")],
      tabs: [{ id: "o", label: "Completeness", render: () => h("div", { class: "stack-lg" },
        strip([{ label: "Sourced", value: `${d.complete_pct}%`, meta: `${d.done} of ${d.items} items` },
          { label: "Missing", value: String(d.criteria.reduce((n, c) => n + c.counts.missing, 0)), tone: "bad" },
          { label: "Without evidence", value: String(d.criteria.reduce((n, c) => n + c.counts.no_evidence, 0)), tone: "warn" }]),
        h("div", { class: "table-wrap" }, h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "SSR completeness by criterion"),
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Criterion"), h("th", { scope: "col", class: "num" }, "Sourced"), h("th", { scope: "col", class: "num" }, "No evidence"),
            h("th", { scope: "col", class: "num" }, "Partly"), h("th", { scope: "col", class: "num" }, "Missing"), h("th", { scope: "col" }, "Progress"))),
          h("tbody", {}, d.criteria.map((c) => h("tr", {}, h("th", { scope: "row" }, `${c.criterion}. ${c.name}`),
            h("td", { class: "num" }, String(c.counts.sourced)), h("td", { class: "num" }, String(c.counts.no_evidence)), h("td", { class: "num" }, String(c.counts.partial)),
            h("td", { class: "num" }, c.counts.missing ? h("span", { class: "chip bad" }, String(c.counts.missing)) : "0"),
            h("td", {}, h("div", { class: "meter-cell" }, meter((100 * c.counts.sourced) / Math.max(1, c.metrics.length)))))))))) }] });
  }
  function narrative(key, label, text) {
    return d.can_write ? form([field("Narrative", h("textarea", { name: "text", rows: 14, maxlength: 20000, required: true }, text || ""),
      "Write for the peer team: what is done, with numbers and the evidence that shows it. The ledger keeps a fingerprint of each version.")],
    "Save the narrative", async (fd) => {
      await api(`/api/ssr/${d.start}/text/${key}`, { method: "PUT", body: { text: fd.get("text") } });
      toast("Saved."); reopen(`${key.includes(".") ? "M" : "E"}:${key}`);
    }) : h("div", { class: "stack" }, text ? h("p", { class: "prose" }, text) : h("p", { class: "muted" }, "Not written yet."));
  }
  function evidenceList(m) {
    return m.evidence?.length ? h("ul", { class: "file-list" }, m.evidence.map((f) => fileItem(f, { corpus: d.corpus, meta: [f.kind, f.year] })),
      m.evidence_count > m.evidence.length ? h("li", { class: "muted small" }, `${m.evidence_count - m.evidence.length} more under Metrics by criterion`) : null)
      : h("p", { class: "muted" }, "No evidence file is linked to this metric.");
  }
  function itemPane(x) {
    if (x.type === "exec") return inspectorPane({ title: x.e.label, sub: "Executive summary", back: () => queue.clear(), chips: [statusChip(x.status)],
      tabs: [{ id: "t", label: "Narrative", render: () => narrative(x.e.key, x.e.label, x.e.text) }] });
    if (x.type === "profile") return inspectorPane({ title: x.p.label, sub: x.p.ref, back: () => queue.clear(), chips: [statusChip(x.status)],
      tabs: [{ id: "y", label: "Five years", render: () => h("div", { class: "stack-lg" }, yearCols(x.p.years),
        kv(d.years.map((y) => [y, x.p.years?.[y]?.value == null ? null : h("span", {}, num(x.p.years[y].value), x.p.years[y].source ? h("span", { class: "sub" }, x.p.years[y].source) : null)])),
        h("p", { class: "small muted" }, "Extended Profile values are shared figures; change them where they are kept.")) }] });
    const m = x.m;
    if (x.type === "text") return inspectorPane({ title: `NAAC ${m.code}`, sub: m.title, back: () => queue.clear(), chips: [statusChip(m.status), h("span", { class: "chip" }, "Qualitative (QlM)")],
      tabs: [{ id: "t", label: "Narrative", render: () => narrative(m.code, `${m.code} ${m.title}`, m.text) },
        { id: "e", label: `Evidence (${m.evidence_count || 0})`, render: () => evidenceList(m) }] });
    return inspectorPane({ title: `NAAC ${m.code}`, sub: m.title, back: () => queue.clear(), chips: [statusChip(m.status), h("span", { class: "chip" }, "Quantitative (QnM)")],
      actions: [h("a", { class: "btn small", href: ctx.href("quality/naac", { open: `NAAC-HS:${m.code}` }) }, "Open in Metrics")],
      tabs: [{ id: "y", label: "Five years", render: () => h("div", { class: "stack-lg" }, yearCols(m.years),
          kv(d.years.map((y) => [y, m.years?.[y]?.value == null ? null : h("span", {}, String(m.years[y].value), m.years[y].source ? h("span", { class: "sub" }, m.years[y].source) : null)])),
          m.cycle1_value ? h("p", { class: "small" }, `${cycle()} value: ${m.cycle1_value}.`) : null,
          h("p", { class: "small muted" }, "Yearly values come from the figure book; change them under Metrics by criterion.")) },
        { id: "e", label: `Evidence (${m.evidence_count || 0})`, render: () => evidenceList(m) }] });
  }
  const bench = workbench(queue, overview());
  if (ctx.query.open) setTimeout(() => queue.pick(ctx.query.open), 0);
  return bench.el;
}

// ------------------------------------------------ Accreditation > AISHE (14.0: one block at a time)
export async function aisheTab(ctx) {
  const year = ctx.query.year || ctx.lens.year || thisYear();
  const a = await api(`/api/aishe?year=${year}`);
  const ST = { filled: ["ok", "Filled from the console"], missing: ["bad", "No data yet"], "not held": ["warn", "Not held in the console"] };
  const queue = queuePane({
    title: `AISHE ${a.year}`, items: a.blocks, key: (b) => b.code, note: `${a.filled} of ${a.total} blocks filled from the console`,
    text: (b) => `${b.code} ${b.title}`,
    filters: [{ id: "s", label: "Statuses", options: Object.entries(ST).map(([k, v]) => [k, v[1]]), test: (b, v) => b.status === v }],
    row: (b) => ({ meta: [chip(...ST[b.status])], title: `Block ${b.code}: ${b.title}`, sub: b.gap || (b.rows ? `${b.rows.length} rows` : b.items ? `${Object.keys(b.items).length} items` : ""),
      tone: b.status === "missing" ? "bad" : b.status === "not held" ? "warn" : "" }),
    onPick: (b) => bench.show(b ? inspectorPane({ title: `Block ${b.code}`, sub: b.title, back: () => queue.clear(), chips: [chip(...ST[b.status])],
      tabs: [{ id: "d", label: "What the console holds", render: () => h("div", { class: "stack-lg" },
        b.gap ? h("p", { class: "notice warn" }, b.gap) : null,
        b.items ? kv(Object.entries(b.items).map(([k, v]) => [k, String(v ?? "")])) : null,
        b.rows && b.rows.length ? dataTable({ caption: b.title, rows: b.rows, pageSize: 15, columns: Object.keys(b.rows[0]).filter((k) => typeof b.rows[0][k] !== "object").map((k) => ({
          key: k, label: k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), num: typeof b.rows[0][k] === "number" })) }) : null,
        !b.items && !(b.rows && b.rows.length) && !b.gap ? h("p", { class: "muted" }, "Nothing recorded yet.") : null) }] }) : overview()),
  });
  const overview = () => inspectorPane({ title: `AISHE return, ${a.year}`, sub: a.note,
    tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
      strip([{ label: "Blocks filled", value: `${a.filled} of ${a.total}` }, { label: "No data yet", value: String(a.blocks.filter((b) => b.status === "missing").length), tone: "bad" },
        { label: "Not held in the console", value: String(a.blocks.filter((b) => b.status === "not held").length), tone: "warn" }]),
      h("p", { class: "small muted" }, "The year follows the ribbon. Each block is filled from the registers and figures the console keeps; what it does not keep is said plainly.")) }] });
  const bench = workbench(queue, overview());
  return bench.el;
}

// ------------------------------------------------ Compliance > Disclosures
export async function disclosuresTab(ctx) {
  const d = await api("/api/disclosures");
  const groups = [...new Set(d.items.map((i) => i.group))];
  const ST = { published: ["ok", "Published"], recheck: ["warn", "Check again"], "not published": ["bad", "Not published"] };
  const linkChip = (i) => !i.url ? null : !i.link_status ? h("span", { class: "muted" }, "Not checked")
    : /^\d+$/.test(i.link_status) && Number(i.link_status) < 400 ? chip("ok", "Answers") : chip("bad", /^\d+$/.test(i.link_status) ? `Error ${i.link_status}` : i.link_status);
  const recorded = d.items.filter((i) => i.url).length;
  const failing = d.items.filter((i) => i.url && i.link_status && !(/^\d+$/.test(i.link_status) && Number(i.link_status) < 400)).length;
  const lastRun = d.items.map((i) => i.link_checked_at).filter(Boolean).sort().pop();
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel stack" }, h("div", { class: "row between" }, h("h2", {}, "Mandatory public self-disclosure"),
      d.can_write && recorded ? h("button", { class: "btn", type: "button", onclick: async (e) => {
        e.target.disabled = true; e.target.textContent = "Checking the pages…";
        try { const r = await api("/api/disclosures/check-links", { method: "POST" }); toast(`${r.answering} of ${r.checked} pages answer. Ledger entry ${r.ledger_seq}.`, r.failing ? "bad" : undefined); ctx.reload(); }
        catch (err) { toast(err.message, "bad"); e.target.disabled = false; e.target.textContent = "Check every link now"; }
      } }, "Check every link now") : null),
      h("p", { class: "muted" }, `${d.published} of ${d.total} items are recorded as published on the university website. Each needs its page address and a check every six months.`),
      recorded ? h("p", { class: `small ${failing ? "bad-text" : "muted"}` }, lastRun ? `Links last checked ${fmtDate(lastRun.slice(0, 10))}: ${failing ? `${failing} of ${recorded} do not answer.` : `all ${recorded} answer.`} The check needs internet access from the console's server.` : "The links have not been checked yet. The check needs internet access from the console's server.") : null,
      h("p", { class: "small muted" }, d.reference)),
    ...groups.map((g) => h("section", { class: "panel flush" }, h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, g))),
      dataTable({ caption: g, rows: d.items.filter((i) => i.group === g), onOpen: d.can_write ? (i) => disclosureDrawer(ctx, i) : undefined, columns: [
        { key: "title", label: "Item", title: true, render: (i) => titleCell(i.title, i.url || "No page recorded") },
        { key: "in_console", label: "Ready in the console", render: (i) => i.in_console === null ? h("span", { class: "muted" }, "Outside the console") : i.in_console ? chip("ok", "Yes") : chip("bad", "Not yet") },
        { key: "checked_on", label: "Checked", render: (i) => i.checked_on ? fmtDate(i.checked_on) : "" },
        { key: "link", label: "Link", render: (i) => linkChip(i) },
        { key: "status", label: "", render: (i) => chip(...ST[i.status]) }] }))));
}

function disclosureDrawer(ctx, i) {
  const { close } = drawer(i.title, form([
    field("Page address on the university website", h("input", { name: "url", type: "url", value: i.url || "", placeholder: "https://", maxlength: 400 })),
    field("Note", h("input", { name: "note", value: i.note || "", maxlength: 300 })),
  ], "Record as checked today", async (fd) => {
    await api(`/api/disclosures/${i.code}`, { method: "PUT", body: { url: fd.get("url") || null, note: fd.get("note") || null } });
    close(); toast("Recorded. The ledger keeps the address and the date."); ctx.reload();
  }), { subtitle: i.group });
}

// ------------------------------------------------ Compliance > Year plan
export async function yearPlanTab(ctx) {
  const year = ctx.query.year || thisYear();
  const p = await api(`/api/year-plan?year=${year}`);
  const y0 = Number(year.slice(0, 4));
  const nav = h("div", { class: "actions" }, [y0 - 1, y0, y0 + 1].map((y) => {
    const label = `${y}-${String(y + 1).slice(2)}`;
    return h("a", { class: `btn small${label === year ? " primary" : ""}`, href: ctx.href("compliance/yearplan", { year: label }) }, label);
  }));
  const KIND = { duty: ["seal", "Duty"], sitting: ["ok", "Sitting"], action: ["warn", "Action taken"] };
  const today = new Date().toISOString().slice(0, 10);
  return h("div", { class: "stack-lg" },
    yearTimeline(p, today, KIND, h("div", { class: "row between" }, h("div", {}, h("h2", {}, `Statutory year plan, ${p.year}`),
      h("p", { class: "muted" }, `${p.count} dated obligations, July to June: recurring duties, council sittings and action-taken dates.`)), nav)));
}

// The year as a timeline (12.17): twelve months across, each a stack of its sittings, duties and action-taken dates,
// with today marked. Selecting a month lists what falls in it beneath, in date order.
function yearTimeline(p, today, KIND, header) {
  const max = Math.max(1, ...p.months.map((m) => m.events.length));
  const nowMonth = p.months.findIndex((m) => m.month === today.slice(0, 7));
  let sel = nowMonth >= 0 ? nowMonth : p.months.findIndex((m) => m.events.length);
  if (sel < 0) sel = 0;
  const list = h("section", { class: "panel flush", "aria-live": "polite" });
  const cols = p.months.map((m, i) => {
    const by = (k) => m.events.filter((e) => e.kind === k).length;
    const b = h("button", { class: `tl-month${i === nowMonth ? " now" : ""}`, type: "button", "aria-pressed": String(i === sel),
      "aria-label": `${m.label}: ${m.events.length} dated`, onclick: () => show(i) },
      h("span", { class: "tl-stack", style: { height: `${(m.events.length / max) * 100}%` } },
        ["sitting", "duty", "action"].map((k) => by(k) ? h("span", { class: `tl-seg ${k}`, style: { flexGrow: String(by(k)) }, title: `${KIND[k][1]}: ${by(k)}` }) : null)),
      h("span", { class: "tl-n" }, String(m.events.length)),
      h("span", { class: "tl-label" }, m.label.split(" ")[0].slice(0, 3)));
    return b;
  });
  function show(i) {
    sel = i;
    cols.forEach((c, k) => c.setAttribute("aria-pressed", String(k === i)));
    const m = p.months[i];
    list.replaceChildren(
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, m.label), h("p", {}, `${m.events.length} dated ${m.events.length === 1 ? "obligation" : "obligations"}`))),
      m.events.length ? h("div", {}, m.events.map((e) => {
        const d = new Date(e.date + "T00:00:00");
        return h("a", { class: `cal-item${e.date < today ? " past" : ""}`, href: e.route },
          h("span", { class: "datebox" }, h("b", {}, String(d.getDate())), h("span", {}, d.toLocaleDateString("en-GB", { weekday: "short" }))),
          h("span", { style: { minWidth: 0 } }, h("strong", { class: "clamp", style: { fontWeight: 550 } }, e.title)), chip(...KIND[e.kind]));
      })) : empty("Nothing is dated in this month.", "Duties, sittings and action-taken dates appear here as they are recorded."));
  }
  show(sel);
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel stack" }, header,
      h("div", { class: "viz-legend", "aria-hidden": "true" }, h("span", {}, h("i", { class: "tl-key sitting" }), "Sittings"), h("span", {}, h("i", { class: "tl-key duty" }), "Statutory duties"),
        h("span", {}, h("i", { class: "tl-key action" }), "Action-taken dates")),
      h("div", { class: "timeline", role: "group", "aria-label": "Months of the year" }, cols)),
    list);
}

// ------------------------------------------------ Students > Admissions: applications
export async function applicationsPanel(ctx) {
  const year = Number(ctx.query.intake) || (ctx.lens?.year ? Number(ctx.lens.year.slice(0, 4)) : new Date().getFullYear());
  let a;
  try { a = await api(`/api/applications?year=${year}`); } catch { return null; }
  const canW = can(ctx, "STUDENTS");
  const steps = ["applied", "shortlisted", "offered", "admitted"];
  const first = a.reached.applied || 1;
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, `Applications for ${year}`),
      h("p", {}, `${a.total} applications. Each moves applied, shortlisted, offered, admitted; an admitted application becomes a student record.`)),
      canW ? h("button", { class: "btn primary", type: "button", onclick: () => newApplication(ctx, year) }, "Add an application") : null),
    h("div", { style: { padding: "0 24px 16px" } }, h("div", { class: "funnel" }, steps.map((s) => h("div", { class: "funnel-step" },
      h("span", { class: "small" }, `${s.charAt(0).toUpperCase() + s.slice(1)}: ${a.reached[s]}`), meter((100 * a.reached[s]) / first))))),
    a.applications.length ? dataTable({ caption: "Applications", rows: a.applications, pageSize: 15, onOpen: canW ? (r) => applicationDrawer(ctx, a, r) : undefined, columns: [
      { key: "ref", label: "Application", title: true, render: (r) => titleCell(r.ref, r.name) },
      { key: "programme", label: "Programme" },
      { key: "stage", label: "Stage", render: (r) => chip(r.stage === "admitted" ? "ok" : ["declined", "withdrawn"].includes(r.stage) ? "" : "seal", r.stage) },
      { key: "updated_at", label: "Updated", render: (r) => fmtDate(r.updated_at) }] })
      : h("div", { style: { padding: "0 24px 24px" } }, empty("No application yet for this intake.", "Add one, or import them with the student import.")));
}

async function newApplication(ctx, year) {
  const cur = await api("/api/curriculum");
  const progs = cur.programmes.map((p) => [String(p.id), `${p.title}${p.data.code ? ` (${p.data.code})` : ""}`]);
  const { close } = drawer("Add an application", form([
    field("Applicant's name", h("input", { name: "name", required: true, maxlength: 120 })),
    field("Date of birth", h("input", { name: "date_of_birth", type: "date", required: true })),
    field("Programme", select("programme_id", progs, progs[0]?.[0])),
    h("div", { class: "cols" }, field("Email", h("input", { name: "email", type: "email", maxlength: 120 })), field("Phone", h("input", { name: "phone", maxlength: 20 }))),
  ], "Add the application", async (fd) => {
    await api("/api/applications", { method: "POST", body: { name: fd.get("name"), date_of_birth: fd.get("date_of_birth"), programme_id: Number(fd.get("programme_id")),
      intake_year: year, email: fd.get("email") || null, phone: fd.get("phone") || null } });
    close(); toast("Added. Applications not admitted are erased a year after the intake."); ctx.reload();
  }), { subtitle: `Intake ${year}` });
}

function applicationDrawer(ctx, a, r) {
  const next = a.next[r.stage] || [];
  if (!next.length) { drawer(r.ref, h("p", {}, `${r.name}: ${r.stage}. Nothing further to do.`), { subtitle: r.programme }); return; }
  const enrol = field("Enrolment number for the new student", h("input", { name: "enrolment_no", maxlength: 40 }));
  const stage = select("stage", next.map((s) => [s, s.charAt(0).toUpperCase() + s.slice(1)]), next[0], { onchange: () => { enrol.hidden = stage.value !== "admitted"; } });
  enrol.hidden = stage.value !== "admitted";
  const { close } = drawer(r.ref, form([h("p", {}, `${r.name}, ${r.programme}. Now ${r.stage}.`), field("Move to", stage), enrol], "Move the application", async (fd) => {
    const out = await api(`/api/applications/${r.id}/stage`, { method: "POST", body: { stage: fd.get("stage"), enrolment_no: fd.get("enrolment_no") || null } });
    close(); toast(out.next ? `Admitted. ${out.next}` : "Moved."); ctx.reload();
  }), { subtitle: r.programme });
}

// ------------------------------------------------ Students > Placements: summary
export async function placementsPanel(ctx, year) {
  let p;
  try { p = await api(`/api/placements?year=${year || thisYear()}`); } catch { return null; }
  return h("section", { class: "panel stack" }, h("h2", {}, `Placements recorded per student, ${p.year}`),
    h("p", {}, `${p.students} students with an offer, ${p.higher_studies} to higher studies. Median salary of recorded offers: ${p.median_ctc_lakh === null ? "not enough offers with a salary" : `₹${p.median_ctc_lakh} lakh a year`}.`),
    h("p", { class: "small muted" }, `${p.note} Record an offer from the student's own record, which needs the student's consent for placement.`));
}

// ------------------------------------------------ Students > Alumni
export async function alumniTab(ctx) {
  const page = Number(ctx.query.page) || 1;
  const a = await api(`/api/alumni?page=${page}`);
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, `Alumni: ${a.total}`), h("p", {}, `${a.reachable} can be contacted. ${a.note}`)),
      a.pages > 1 ? h("div", { class: "actions" },
        page > 1 ? h("a", { class: "btn small", href: ctx.href("students/alumni", { page: page - 1 }) }, "Previous") : null,
        h("span", { class: "small muted" }, `Page ${a.page} of ${a.pages}`),
        page < a.pages ? h("a", { class: "btn small", href: ctx.href("students/alumni", { page: page + 1 }) }, "Next") : null) : null),
    a.alumni.length ? dataTable({ caption: "Alumni", rows: a.alumni, columns: [
      { key: "enrolment_no", label: "Graduate", title: true, render: (r) => titleCell(r.enrolment_no, r.name) },
      { key: "programme", label: "Programme", render: (r) => titleCell(r.programme, `Admitted ${r.admission_year}, left ${r.exit_on ? fmtDate(r.exit_on) : ""}`) },
      { key: "certificate_no", label: "Degree", render: (r) => r.certificate_no || h("span", { class: "muted" }, "Before the console") },
      { key: "employer", label: "Placed with", render: (r) => r.employer || "" },
      { key: "reachable", label: "Contact", render: (r) => r.reachable ? (r.email || "Yes") : h("span", { class: "muted" }, "No consent") }] })
      : h("div", { style: { padding: "0 24px 24px" } }, empty("No graduate yet.", "Graduates appear here once their degree is awarded.")));
}

// ------------------------------------------------ inside a student's record: degree and placement
export async function degreeAndPlacement(ctx, s) {
  let d;
  try { d = await api(`/api/students/${s.id}/degree`); } catch { return null; }
  const deg = d.degree;
  const box = h("section", { class: "stack" }, h("h3", {}, "Degree"),
    deg && deg.state === "awarded" ? h("p", {}, chip("ok", "Awarded"), ` ${deg.certificate_no}, ${fmtDate(deg.awarded_on)}${deg.convocation ? `, ${deg.convocation}` : ""}. Approved by ${deg.approved_by}.`)
      : deg ? h("div", { class: "stack" }, h("p", {}, chip("seal", "Proposed"), ` ${deg.certificate_no} by ${deg.proposed_by}. A second officer approves the award.`),
        ["registrar", "chair", "coe"].includes(ctx.user.role) && deg.proposed_by !== ctx.user.login ? form([field("Convocation", h("input", { name: "convocation", maxlength: 80, placeholder: "Optional" }))],
          "Approve the award", async (fd) => {
            await api(`/api/students/${s.id}/degree/award`, { method: "POST", body: { convocation: fd.get("convocation") || null } });
            toast("Awarded and signed. The student is now a graduate."); ctx.reload();
          }) : null)
      : h("p", { class: "muted" }, d.eligible ? "Eligible: every credit of the programme is earned." : `Not yet eligible. ${d.why_not}`,
        d.eligible && can(ctx, "EXAMINATIONS") ? h("button", { class: "btn small", type: "button", style: { marginLeft: "8px" }, onclick: async () => {
          try { const r = await api(`/api/students/${s.id}/degree`, { method: "POST" }); toast(`Proposed as ${r.certificate_no}. A second officer approves it.`); ctx.reload(); }
          catch (err) { toast(err.message, "bad"); }
        } }, "Propose the degree") : null));
  const place = can(ctx, "STUDENTS") ? h("button", { class: "btn small", type: "button", onclick: () => placementDrawer(ctx, s) }, "Record a placement offer") : null;
  return h("div", { class: "stack-lg" }, box, place ? h("section", { class: "stack" }, h("h3", {}, "Placement"), place) : null);
}

function placementDrawer(ctx, s) {
  const { close } = drawer("Record a placement offer", form([
    field("Employer or institution", h("input", { name: "employer", required: true, maxlength: 120 })),
    field("Role or programme", h("input", { name: "role", maxlength: 120 })),
    h("div", { class: "cols" },
      field("Kind", select("kind", [["campus", "Campus placement"], ["off-campus", "Off-campus"], ["higher studies", "Higher studies"], ["entrepreneurship", "Entrepreneurship"]], "campus")),
      field("Status", select("status", [["offered", "Offered"], ["accepted", "Accepted"], ["declined", "Declined"], ["joined", "Joined"]], "offered"))),
    h("div", { class: "cols" },
      field("Salary, ₹ lakh a year", h("input", { name: "annual_ctc_lakh", type: "number", min: 0, max: 500, step: 0.01, placeholder: "Optional" })),
      field("Offer date", h("input", { name: "offer_date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) }))),
    h("p", { class: "small muted" }, "Recorded only if the student has consented to placement; the offer letter can be added as evidence."),
  ], "Record the offer", async (fd) => {
    const body = { employer: fd.get("employer"), role: fd.get("role") || null, kind: fd.get("kind"), status: fd.get("status"), offer_date: fd.get("offer_date") };
    if (fd.get("annual_ctc_lakh")) body.annual_ctc_lakh = Number(fd.get("annual_ctc_lakh"));
    await api(`/api/students/${s.id}/placements`, { method: "POST", body });
    close(); toast("Recorded."); ctx.reload();
  }), { subtitle: s.enrolment_no });
}
