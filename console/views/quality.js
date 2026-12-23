// Quality and accreditation: readiness across frameworks, NAAC, NIRF, NBA, NABH, directives and the
// NAAC dossier. A work item is ready only when a second officer has approved its evidence.
import { cycle, manual, hospital, nbaScope } from "../inst.js";
import { currentLang, t as tt } from "../i18n.js";
import { cockpitPanel, fitCockpit, hashText, api, chartBlock, dataTable, drawer, dueChip, empty, field, fileInput, figures, fmt, fmtDate, form, h, icon, meter, metricSrc, num,
  previewFile, select, src, statusChip, titleCell, toast, uploadEvidence } from "../ui.js";
import { hub, metricFigure, metrics, tabOf } from "./shared.js";
import { columns, heat, inspectorPane, kv, queuePane, strip, workbench } from "../kit.js";
import { aqarTab, crosswalkTab, metricEvidence, nabhIntro, nirfReturnSection, projectionTab } from "./returns.js";
import { checkEvidence } from "./copilot.js";
import { aisheTab, ssrTab } from "./lifecycle.js";
import { linksTab, metricMakeup, titleChip, typeBadge } from "./naacdata.js";
import { programmeScorecard } from "./programmes.js";
import { bridgePanel, shieldPanel } from "./shield.js";

// 12.15: four areas in the order an IQAC works, each with five sections at most, and the menu lists the same.
const AREAS_Q = [
  { id: "engine", title: "IQAC data engine", purpose: "One set of figures for every return: readiness by framework, contradictions to settle, the crosswalk, and the evidence review queue.",
    tabs: [{ id: "overview", label: "Readiness" }, { id: "crosswalk", label: "Crosswalk" }, { id: "directives", label: "Directives" }] },
  { id: "naac", title: "NAAC cycle", get purpose() { return `The NAAC ${manual()} manual (it applies because the university runs a ${hospital()}), covering all six faculties: the annual AQAR, the metrics, the ${cycle()} SSR against DVV, NEP links and the dossier.`; },
    tabs: [{ id: "aqar", label: "Annual AQAR" }, { id: "naac", label: "Metrics" }, { id: "ssr", label: "SSR values" }, { id: "links", label: "DVV and NEP links" }, { id: "dossier", label: "Dossier" }, { id: "basic", label: "Basic Accreditation (draft)" }] },
  { id: "rankings", title: "Rankings and boards", get purpose() { return `NIRF and AISHE for the university; NBA for ${nbaScope()}; NABH for the ${hospital()} only.`; },
    tabs: [{ id: "nirf", label: "NIRF" }, { id: "aishe", label: "AISHE" }, { id: "nba", label: "NBA" }, { id: "nabh", label: "NABH (hospital)" }] },
  { id: "simulator", title: "What-if simulator", purpose: "Move a decision and see the computed NAAC and NIRF parts move. A projection, never a promise of a grade or rank.",
    tabs: [{ id: "projection", label: "Simulator" }] },
];
const TABS = AREAS_Q.flatMap((a) => a.tabs);
const GROUP = { naac: "NAAC", nirf: "NIRF", nba: "NBA", nabh: "NABH" };
const ITEM_STATE = { approved: "approved", submitted: "submitted", assigned: "assigned", returned: "returned" };

const CRIT_SHORT = { 1: "Curricular aspects", 2: "Teaching and evaluation", 3: "Research and extension", 4: "Infrastructure", 5: "Student support", 6: "Governance", 7: "Values and practices" };

export async function qualityView(ctx) {
  const tab = tabOf(ctx, TABS, "overview");
  const [r, m, dirs] = await Promise.all([api("/api/quality/readiness"), metrics(), api("/api/directives")]);
  const naac = r.frameworks.find((f) => f.framework === "NAAC");
  const u = ctx.user;
  const mine = dirs.filter((d) => d.assigned_to === u.login && ["assigned", "returned"].includes(d.state)).length;
  const toReview = dirs.filter((d) => d.state === "submitted" && u.can_approve && d.submitted_by !== u.login && d.assigned_to !== u.login).length;

  let body;
  if (tab === "overview") body = await overview(ctx, r, m);
  else if (tab === "naac") body = await naacTab(ctx);
  else if (tab === "aqar") body = await aqarTab(ctx);
  else if (tab === "ssr") body = await ssrTab(ctx);
  else if (tab === "aishe") body = await aisheTab(ctx);
  else if (tab === "crosswalk") body = await crosswalkTab(ctx);
  else if (tab === "links") body = await linksTab(ctx);
  else if (tab === "basic") body = await basicTab(ctx);
  else if (tab === "projection") body = await projectionTab(ctx);
  else if (tab === "nabh") body = r.nabh_applicable ? h("div", { class: "stack-lg" }, nabhIntro(r), await programmeScorecard(ctx, "NABH"), frameworkTab(ctx, r, "NABH")) : nabhTab(r);
  else if (tab === "nba") body = h("div", { class: "stack-lg" }, await programmeScorecard(ctx, "NBA"), frameworkTab(ctx, r, "NBA"));
  else if (tab === "nirf") body = h("div", { class: "stack-lg" }, frameworkTab(ctx, r, "NIRF"), await nirfReturnSection(ctx));
  else if (GROUP[tab]) body = frameworkTab(ctx, r, GROUP[tab]);
  else if (tab === "directives") body = directivesTab(ctx, dirs);
  else body = await dossierTab(ctx);

  const qa = AREAS_Q.find((a) => a.tabs.some((x) => x.id === tab));
  return hub(ctx, {
    area: "quality", title: qa.title, current: tab, trail: [["Accreditation", ctx.href("quality/overview")], [qa.title]],
    purpose: qa.purpose,
    tabs: qa.tabs.map((t) => ({ ...t, n: t.id === "directives" ? (mine + toReview || null) : null })),
    figuresEl: ["aqar", "crosswalk", "projection"].includes(tab) ? null : figures([
      naac ? { value: `${naac.approved} of ${naac.items}`, label: "NAAC items ready", meta: [`${naac.in_progress} in progress`, `${naac.overdue} overdue`] } : null,
      { value: String(dirs.filter((d) => d.state !== "approved").length), label: "Open directives", meta: [`${mine} assigned to you`, `${toReview} for your review`] },
      metricFigure(ctx, m.student_teacher_ratio, "Students per full-time teacher"),
      { value: `${r.extended_profile.filter((x) => x.latest).length} of ${r.extended_profile.length}`, label: "Extended Profile sections filled", meta: ["From the published report"] },
    ]),
    body,
  });
}

// ------------------------------------------------ overview
// Overview as a cockpit (12.13): readiness on the left, the ratio and the Extended Profile on the right, each
// scrolling inside its panel, so the whole picture fits one screen.
// Readiness (12.15): the contradictions to settle first, readiness by framework beside them, then where the figures
// come from and the Extended Profile they print into. A page, not a cockpit, so no column is squeezed.
async function overview(ctx, r, m) {
  const year = ctx.lens.year;
  const [contra, bridge, mx] = await Promise.all([api("/api/contradictions"), api("/api/data-bridge"), api(`/api/naac/readiness${year ? `?year=${year}` : ""}`)]);
  const matrix = h("div", { class: "stack-lg" },
    h("div", { class: "table-wrap" }, h("table", { class: "table compact matrix" },
      h("caption", { class: "sr-only" }, `NAAC readiness by school and criterion, ${mx.year}`),
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Criterion"), mx.schools.map((x) => h("th", { scope: "col", class: "num", title: x.name }, x.code)),
        h("th", { scope: "col", class: "num" }, "University"))),
      h("tbody", {}, mx.criteria.map((c) => h("tr", {},
        h("th", { scope: "row" }, `${c.n}. ${c.name}`, h("span", { class: "sub" }, c.metrics ? `${c.metrics} metrics, ${c.required} school-wise inputs` : "Judged for the institution")),
        mx.schools.map((x) => h("td", { class: "num" }, c.metrics ? heat(c.cells[x.code]?.pct, { suffix: "%", title: `${x.name}: ${c.cells[x.code]?.filled} of ${c.required} inputs` }) : h("span", { class: "muted" }, "–"))),
        h("td", { class: "num" }, c.university ? heat(c.university.pct, { suffix: "%" }) : h("span", { class: "muted" }, "–"))))))),
    h("p", { class: "small muted" }, `${mx.rule} Inputs are entered under `, h("a", { href: ctx.href("quality/naac") }, "Metrics by criterion"),
      ", by school or for the institution; the examination loop writes its own."));
  const frameworks = h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "Readiness by framework"),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Framework"), h("th", { scope: "col", class: "num" }, "Ready"), h("th", { scope: "col" }, "Progress"),
      h("th", { scope: "col", class: "num" }, "Working"), h("th", { scope: "col", class: "num" }, "Overdue"))),
    h("tbody", {}, r.frameworks.map((f) => {
      const t = Object.entries(GROUP).find(([, g]) => g === f.framework)?.[0];
      return h("tr", { class: t ? "clickable" : null, onclick: t ? () => { location.hash = ctx.href(`quality/${t}`); } : null },
        h("th", { scope: "row" }, f.framework), h("td", { class: "num" }, `${f.approved} of ${f.items}`),
        h("td", {}, h("div", { class: "meter-cell" }, meter((100 * f.approved) / f.items, f.overdue ? "bad" : ""))),
        h("td", { class: "num" }, String(f.in_progress)), h("td", { class: "num" }, f.overdue ? h("span", { class: "chip bad" }, String(f.overdue)) : "0"));
    })));
  const ep = h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "Extended Profile"),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Indicator"), h("th", { scope: "col", class: "num" }, "Latest"), h("th", { scope: "col" }, "Year"))),
    h("tbody", {}, r.extended_profile.map((x) => h("tr", {}, h("th", { scope: "row" }, x.name, h("span", { class: "sub" }, `Section ${x.section}`)),
      h("td", { class: "num" }, x.latest ? fmt(x.latest.value, x.unit) : h("span", { class: "muted" }, "Missing")), h("td", {}, x.latest?.period || "")))));
  const left = inspectorPane({ title: `Readiness, ${mx.year}`, sub: "Where each school stands on each criterion, and each framework overall.",
    tabs: [{ id: "m", label: "By school and criterion", render: () => matrix }, { id: "f", label: "By framework", render: () => frameworks },
      { id: "e", label: "Extended Profile", render: () => ep }] });
  const right = inspectorPane({ title: "Settle first", sub: "Sources that disagree, and figures that wait for an office.",
    tabs: [{ id: "c", label: `Disagreements${contra.items?.length ? ` (${contra.items.length})` : ""}`, render: () => shieldPanel(ctx, contra, { limit: 12, compact: true }) },
      { id: "b", label: "Where figures come from", render: () => bridgePanel(ctx, bridge, { limit: 12, compact: true }) }] });
  return h("div", { class: "workbench duo" }, left, right);
}

// ------------------------------------------------ one framework's catalogue
function frameworkTab(ctx, r, group) {
  const items = r.catalog.filter((c) => c.group === group);
  const intro = {
    NAAC: "Self Study Report metrics. Each item is assigned to an officer as a directive, submitted with evidence, and approved by someone else.",
    NIRF: "NIRF ranks on five parameters. Below: which recorded figures feed each parameter, the work items that produce the rest, and the data return assembled from the figures. The estimated score is under Projection.",
    NBA: "",
    NABH: "",
  }[group];
  return h("div", { class: "stack-lg" },
    intro ? h("p", { class: "muted" }, intro) : null,
    group === "NIRF" ? nirfInputs(ctx, r) : null,
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("h2", {}, `${group} work items`)),
      items.length ? dataTable({ caption: `${group} work items`, rows: items, onOpen: (c) => itemDrawer(ctx, c), columns: [
        { key: "criterion", label: "Criterion", sort: (c) => c.criterion || "", render: (c) => (c.criterion || "").replace(/^Criterion\s*/, "") },
        { key: "title", label: "Item", title: true, sort: (c) => c.title, render: (c) => titleCell(c.title.replace(/^(NAAC|NIRF|NBA)\s*[\d.]*:\s*/, ""), c.evidence_hint ? `Evidence: ${c.evidence_hint}` : null) },
        { key: "office", label: "Office", render: (c) => ctx.officeName(c.office) },
        { key: "state", label: "Status", sort: (c) => c.state || "", render: (c) => c.state ? statusChip(ITEM_STATE[c.state] || c.state) : h("span", { class: "chip" }, "Not started") },
        { key: "due", label: "Due", sort: (c) => c.due_on || "9", render: (c) => c.state && c.state !== "approved" ? dueChip(c.due_on) : c.due_on ? fmtDate(c.due_on) : "" },
      ] }) : empty(`No ${group} item is in the catalogue.`)));
}

function nirfInputs(ctx, r) {
  const FEEDS = {
    TLR: "Students, full-time teachers, students per teacher, expenditure (Extended Profile 2.1, 3.1, 4.1)",
    RP: "Publications, patents and grants registers (Research)",
    GO: "Students graduating (Extended Profile 2.2); results and placements registers",
    OI: "Reserved seats filled; admissions register",
    PR: "Peer and employer survey; not recorded in the console",
  };
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Parameters and what feeds them"),
      h("p", {}, "Weights for universities, ", src("framework", r.nirf_reference), "."))),
    dataTable({ caption: "NIRF parameters", rows: r.nirf_parameters, columns: [
      { key: "code", label: "Parameter", render: (p) => h("strong", {}, p.code) },
      { key: "name", label: "Name", title: true, render: (p) => titleCell(p.name, FEEDS[p.code]) },
      { key: "weight", label: "Weight", num: true, render: (p) => `${Math.round(p.weight * 100)}%` },
    ] }));
}

function nabhTab(r) {
  return h("section", { class: "panel stack" },
    h("h2", {}, r.nabh_applicable ? "NABH" : "NABH does not apply to this institution"),
    h("p", {}, r.nabh_applicable
      ? "Hospital accreditation standards for the teaching hospital."
      : "NABH accredits hospitals. It applies when the university runs a teaching hospital, for example with a dental or medical college. No teaching hospital is configured, so nothing is tracked here."),
    h("p", { class: "muted" }, `For a ${hospital()} the NABH standards for Dental Healthcare Service Providers (3rd edition, May 2023) apply: 10 chapters, 83 standards and 466 objective elements.`),
    h("p", { class: "small muted" }, "To turn it on, set teaching_hospital = true in the institution settings file."));
}

// ------------------------------------------------ catalogue item and directives
async function itemDrawer(ctx, c) {
  const u = ctx.user;
  const canIssue = u.can_approve && u.writable_offices.includes(c.office);
  const people = canIssue && (!c.state || c.state === "approved") ? await api("/api/users/assignable") : [];
  const issueForm = people.length ? form([
    h("div", { class: "field-row" },
      field("Assign to", select("assigned_to", people.filter((p) => p.login !== u.login).map((p) => [p.login, `${p.display_name} (${p.login})`]))),
      field("Due by", h("input", { type: "date", name: "due_on", min: new Date().toISOString().slice(0, 10) }), `Leave empty for ${c.days} days from today.`)),
    field("Priority", select("priority", [["high", "High"], ["normal", "Normal"], ["low", "Low"]], "normal")),
  ], "Assign this item", async (fd) => {
    await api("/api/directives", { method: "POST", body: { office: c.office, catalog_id: c.id, assigned_to: fd.get("assigned_to"), priority: fd.get("priority"), due_on: fd.get("due_on") || null } });
    close(); toast("Assigned. It now appears in the officer's inbox."); ctx.reload();
  }) : null;
  const { close } = drawer(c.title, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "Framework"), h("dd", {}, c.framework),
      h("dt", {}, "Criterion"), h("dd", {}, c.criterion || "Not given"),
      h("dt", {}, "Office"), h("dd", {}, ctx.officeName(c.office)),
      h("dt", {}, "Evidence expected"), h("dd", {}, c.evidence_hint || "Not specified"),
      h("dt", {}, "Status"), h("dd", {}, c.state ? statusChip(c.state) : "Not started"),
      c.assigned_to ? [h("dt", {}, "Assigned to"), h("dd", {}, c.assigned_to)] : null,
      c.due_on ? [h("dt", {}, "Due"), h("dd", {}, fmtDate(c.due_on))] : null,
      c.evidence_id ? [h("dt", {}, "Evidence"), h("dd", {}, h("div", { class: "actions" },
        h("button", { class: "btn small", type: "button", onclick: () => previewFile(`Directive ${c.title} proof`, `/api/evidence/${c.evidence_id}/download?inline=1&proof=1`, `/api/evidence/${c.evidence_id}/download?proof=1`) }, "Preview"),
        h("a", { class: "btn small", href: `/api/evidence/${c.evidence_id}/download?inline=1&proof=1`, target: "_blank", rel: "noopener" }, "Open"),
        h("a", { class: "btn small", href: `/api/evidence/${c.evidence_id}/download?proof=1`, download: "" }, icon("download", 16), "Download")))] : null),
    issueForm ? h("div", { class: "stack" }, h("h3", {}, c.state === "approved" ? "Assign again for the next cycle" : "Assign to an officer"), issueForm)
      : c.state && c.state !== "approved" ? h("a", { class: "btn", href: ctx.href("quality/directives") }, "Open the directive")
      : h("p", { class: "small muted" }, "Items are assigned by the Registrar, the Chief AI Officer, the Director IQAC or a Dean for their offices.")),
  { subtitle: "Statutory catalogue item" });
}

function directivesTab(ctx, all) {
  const u = ctx.user;
  const lists = [
    ["mine", "Assigned to me", all.filter((d) => d.assigned_to === u.login && d.state !== "approved")],
    ["review", "For my review", all.filter((d) => d.state === "submitted" && u.can_approve && d.submitted_by !== u.login && d.assigned_to !== u.login)],
    ["open", "All open", all.filter((d) => d.state !== "approved")],
    ["done", "Approved", all.filter((d) => d.state === "approved")],
  ];
  let current = ctx.query.list || (lists[0][2].length ? "mine" : lists[1][2].length ? "review" : "open");
  const host = h("div", {});
  const sel = select("list", lists.map(([id, label, l]) => [id, `${label} (${l.length})`]), current, { "aria-label": "Show", onchange: () => { current = sel.value; render(); } });
  function render() {
    const list = lists.find(([id]) => id === current)[2];
    host.replaceChildren(list.length ? dataTable({ caption: "Directives", rows: list, initialSort: { key: "due", dir: 1 }, columns: [
      { key: "title", label: "Directive", title: true, sort: (d) => d.title, render: (d) => titleCell(d.title, [d.criterion, d.review_note ? `Reviewer: ${d.review_note}` : null].filter(Boolean).join(". ")) },
      { key: "office", label: "Office", render: (d) => ctx.officeName(d.office) },
      { key: "assigned_to", label: "Assigned to" },
      { key: "state", label: "Status", render: (d) => statusChip(d.state) },
      { key: "due", label: "Due", sort: (d) => d.due_on, render: (d) => d.state === "approved" ? fmtDate(d.due_on) : dueChip(d.due_on) },
      { key: "act", label: "", render: (d) => directiveAction(ctx, d) },
    ] }) : empty({ mine: "Nothing is assigned to you.", review: u.can_approve ? "Nothing is waiting for your review." : "Your role does not review directives.", open: "No directive is open.", done: "No directive has been approved yet." }[current],
      current === "open" ? "Assign catalogue items from the NAAC, NIRF or NBA tabs." : null));
  }
  render();
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Directives"),
      h("p", {}, "The officer who submits evidence can never be the one who approves it.")), sel),
    host);
}

function directiveAction(ctx, d) {
  const u = ctx.user;
  const proofBtns = d.evidence_id ? [
    h("button", { class: "btn small", type: "button", onclick: (e) => { e.stopPropagation(); previewFile(`${d.title} proof`, `/api/evidence/${d.evidence_id}/download?inline=1&proof=1`, `/api/evidence/${d.evidence_id}/download?proof=1`); } }, "Preview"),
    h("a", { class: "btn small", href: `/api/evidence/${d.evidence_id}/download?proof=1`, download: "", onclick: (e) => e.stopPropagation() }, icon("download", 16), "Download"),
  ] : [];
  let primary = null;
  if (d.assigned_to === u.login && ["assigned", "returned"].includes(d.state))
    primary = h("button", { class: "btn small primary", type: "button", onclick: () => submitDrawer(ctx, d) }, "Submit with evidence");
  else if (d.state === "submitted" && u.can_approve && d.submitted_by !== u.login && d.assigned_to !== u.login)
    primary = h("button", { class: "btn small primary", type: "button", onclick: () => reviewDrawer(ctx, d) }, "Review");
  else if (d.state === "submitted" && d.submitted_by === u.login) primary = h("span", { class: "small muted" }, "With a reviewer");
  return primary || proofBtns.length ? h("div", { class: "row", style: { gap: "6px", flexWrap: "wrap" } }, primary, ...proofBtns) : null;
}

function submitDrawer(ctx, d) {
  const { close } = drawer("Submit with evidence", form([
    h("p", {}, d.title),
    field("Evidence file", fileInput(), "Its SHA-256 fingerprint is recorded in the ledger."),
    field("Note for the reviewer", h("textarea", { name: "note", maxlength: 500 })),
  ], "Submit for review", async (fd) => {
    const file = fd.get("file");
    if (!file || !file.size) throw new Error("Attach the evidence file. It must not be empty.");
    const ev = await uploadEvidence(file, d.title.slice(0, 180), d.office);
    await api(`/api/directives/${d.id}/submit`, { method: "POST", body: { evidence_id: ev.id, note: fd.get("note") || "" } });
    close(); toast("Submitted. A different officer will review it."); ctx.reload();
  }));
}

function reviewDrawer(ctx, d) {
  const note = h("textarea", { name: "note", maxlength: 500 });
  const decide = (value) => async (fd) => {
    await api(`/api/directives/${d.id}/review`, { method: "POST", body: { decision: value, note: fd.get("note") || "" } });
    close(); toast(value === "approve" ? "Approved." : "Returned to the officer with your note."); ctx.reload();
  };
  const ret = h("button", { class: "btn danger", type: "button" }, "Return to officer");
  const f = form([field("Review note", note, "Required when you return it.")], "Approve", decide("approve"), { extra: ret });
  ret.addEventListener("click", async () => { try { await decide("return")(new FormData(f)); } catch (err) { toast(err.message, "bad"); } });
  const { close } = drawer("Review directive", h("div", { class: "stack-lg" },
    h("p", {}, d.title),
    h("p", { class: "small muted" }, `Submitted by ${d.submitted_by}.`, d.review_note ? ` Their note: ${d.review_note}` : ""),
    d.evidence_id ? h("div", { class: "actions" },
      h("button", { class: "btn primary", type: "button", onclick: () => previewFile(`${d.title} proof`, `/api/evidence/${d.evidence_id}/download?inline=1&proof=1`, `/api/evidence/${d.evidence_id}/download?proof=1`) }, "Preview proof"),
      h("a", { class: "btn", href: `/api/evidence/${d.evidence_id}/download?inline=1&proof=1`, target: "_blank", rel: "noopener" }, "Open"),
      h("a", { class: "btn", href: `/api/evidence/${d.evidence_id}/download?proof=1`, download: "" }, icon("download", 18), "Download"),
      d.metric_id ? h("button", { class: "btn", type: "button", onclick: async () => checkEvidence(ctx, d.evidence_id, d.metric_id.split(":")[1], await api("/api/ai/status")) },
        icon("spark", 18), "Check it against the metric") : null) : null,
    f));
}

// ------------------------------------------------ NAAC dossier
async function dossierTab(ctx) {
  const d = await api("/api/reports/dossier");
  const value = (r, p) => { const v = r.series.find((x) => x.period === p); return v ? fmt(v.value, r.unit) : ""; };
  const g = d.governance;
  return h("article", { class: "panel stack-lg", "aria-labelledby": "dossier-title" },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", { id: "dossier-title" }, `${d.institution}: NAAC dossier`),
        h("p", {}, `Compiled ${fmtDate(d.compiled_at)} at ${d.compiled_at.slice(11, 16)} UTC from recorded figures. No number here is typed by hand.`)),
      h("div", { class: "actions" },
        h("button", { class: "btn small", type: "button", onclick: () => window.print() }, icon("print", 18), "Print"),
        h("a", { class: "btn small", href: "/api/reports/dossier.csv", download: "naac-dossier.csv" }, icon("download", 18), "CSV"),
        h("a", { class: "btn small", href: "/api/reports/dossier.json", download: "naac-dossier.json" }, icon("download", 18), "JSON"),
        h("a", { class: "btn small primary", href: "/api/reports/dossier.zip", download: "naac-dossier-full.zip" }, icon("download", 18), "Dossier ZIP"))),
    h("div", { class: "stack" }, h("h3", {}, "Extended Profile"),
      h("div", { class: "table-wrap" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "Section"), h("th", {}, "Indicator"), d.periods.map((p) => h("th", { class: "num" }, p)))),
        h("tbody", {},
          d.extended_profile.map((r) => h("tr", {}, h("td", {}, r.section), h("td", { class: "wrap" }, r.name), d.periods.map((p) => h("td", { class: "num" }, value(r, p))))),
          d.derived.map((m) => h("tr", {}, h("td", { class: "muted" }, "Computed"), h("td", { class: "wrap" }, m.name, h("span", { class: "sub" }, m.formula.replace("/", " ÷ "))),
            d.periods.map((p) => h("td", { class: "num" }, value(m, p)))))))),
      d.source ? h("p", { class: "small muted" }, "Source: ", h("a", { href: d.source.url, target: "_blank", rel: "noopener noreferrer" }, `${d.source.publisher}, ${d.source.title}`), ".") : null),
    h("div", { class: "cols" },
      h("div", { class: "stack" }, h("h3", {}, "Council proceedings"), h("dl", { class: "kv" },
        h("dt", {}, "Statutory bodies"), h("dd", {}, String(g.bodies)),
        h("dt", {}, "Sittings"), h("dd", {}, `${g.meetings}, of which ${g.gazetted} gazetted`),
        h("dt", {}, "Resolutions"), h("dd", {}, String(g.resolutions)),
        h("dt", {}, "Action-taken reports"), h("dd", {}, `${g.atr_closed} of ${g.atr_total} closed`))),
      h("div", { class: "stack" }, h("h3", {}, "Ledger seal"), h("dl", { class: "kv" },
        h("dt", {}, "Ledger entries"), h("dd", {}, String(d.ledger.entries)),
        h("dt", {}, "Merkle root"), h("dd", {}, hashText(d.ledger.merkle_root))))),
    h("div", { class: "stack" }, h("h3", {}, "Statutory registers"),
      dataTable({ caption: "Statutory registers", rows: d.registers, columns: [
        { key: "register", label: "Register", title: true, render: (r) => titleCell(r.register, ctx.officeName(r.office)) },
        { key: "entries", label: "Records", num: true },
        { key: "by", label: "By status", render: (r) => Object.entries(r.by_status).map(([k, v]) => `${k} ${v}`).join(", ") || h("span", { class: "muted" }, "None") },
      ] })));
}


// ------------------------------------------------ NAAC: the 124 Health Sciences metrics (merged from NIRANTAR)
const PROV = { get 2() { return ["Verified", `Title and ${cycle()} value read from the DVV clarification exchange`]; }, 1: ["Title only", "Title read from the criterion facing sheet; value not yet recorded"],
  0: ["Not yet sourced", "The metric folder exists in the corpus but its definition has not been read yet"] };
const STATE = (m) => !m.state ? ["Not started", ""] : m.state === "approved" ? ["Ready", "ok"] : m.state === "returned" ? ["Returned", "bad"] : m.state === "submitted" ? ["With reviewer", "warn"] : ["Assigned", "warn"];

// NAAC metrics (14.0, stage 3): one workbench. Left, the metrics, filtered by criterion, type, source state and status.
// Right, the seven criteria until a metric is picked; then the metric in four tabs: what it is and who has it, how it
// is calculated (inputs by school or for the institution), its evidence with Open and Download, and the Cycle 1 record.
async function naacTab(ctx) {
  const a = await api("/api/accreditation/NAAC-HS");
  const ki = Object.fromEntries(a.key_indicators.map((k) => [k.code, k.name]));
  const order = (m) => m.code.split(".").map((x) => x.padStart(3, "0")).join(".");
  const queue = queuePane({
    title: "Metrics", items: [...a.metrics].sort((x, y) => order(x).localeCompare(order(y))), key: (m) => m.id, searchLabel: "Search metric number or words",
    note: `${a.metrics.length} metrics of the ${manual()} manual`,
    text: (m) => `${m.code} ${m.title} ${ki[m.key_indicator] || ""}`,
    filters: [
      { id: "c", label: "Criteria", initial: ctx.query.criterion || "", options: a.criteria.map((c) => [String(c.n), `${c.n}. ${CRIT_SHORT[c.n] || c.name}`]), test: (m, v) => String(m.criterion) === v },
      { id: "k", label: "Types", options: [["Q", "Quantitative (QnM)"], ["L", "Qualitative (QlM)"]], test: (m, v) => m.kind === v },
      { id: "s", label: "Statuses", options: [["none", "Not started"], ["open", "Assigned or with reviewer"], ["approved", "Ready"]],
        test: (m, v) => (v === "none" ? !m.state : v === "approved" ? m.state === "approved" : m.state && m.state !== "approved") },
      { id: "p", label: "Source states", options: [["2", "Verified from DVV"], ["1", "Title only"], ["0", "Not yet sourced"]], test: (m, v) => String(m.provenance) === v },
    ],
    row: (m) => { const [l, k] = STATE(m); return {
      meta: [h("span", { class: `chip ${k}` }, l), typeBadge(m.kind), m.dvv_revalidated ? h("span", { class: "chip warn" }, "Re-validated") : null].filter(Boolean),
      title: `${m.code} ${m.title}`, aside: m.cycle1_value ? String(m.cycle1_value).slice(0, 14) : null,
      sub: `${ki[m.key_indicator] || ""}${m.evidence_files ? `, ${m.evidence_files} files` : ""}`, tone: m.dvv_revalidated && !m.state ? "warn" : "" }; },
    onPick: (m) => bench.show(m ? metricPane(ctx, a, m, ki, () => queue.clear()) : overview()),
  });
  function overview() {
    const ready = a.criteria.reduce((n, c) => n + c.ready, 0), total = a.criteria.reduce((n, c) => n + c.metrics, 0);
    return inspectorPane({ title: "Seven criteria", sub: `${a.name}. A metric is ready when its directive has been approved by a second officer.`,
      tabs: [{ id: "o", label: "Readiness", render: () => h("div", { class: "stack-lg" },
        strip([{ label: "Ready", value: `${ready} of ${total}` }, { label: "Verified from DVV", value: String(a.criteria.reduce((n, c) => n + c.verified, 0)) },
          { label: "With evidence", value: String(a.criteria.reduce((n, c) => n + c.with_evidence, 0)) }]),
        h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "NAAC criteria"),
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Criterion"), h("th", { scope: "col", class: "num" }, "Metrics"), h("th", { scope: "col", class: "num" }, "With evidence"),
            h("th", { scope: "col", class: "num" }, "Ready"), h("th", { scope: "col" }, "Progress"))),
          h("tbody", {}, a.criteria.map((c) => h("tr", { class: "clickable", tabindex: "0", onclick: () => { location.hash = ctx.href("quality/naac", { criterion: c.n }); } },
            h("th", { scope: "row" }, `${c.n}. ${c.name}`, h("span", { class: "sub" }, ctx.officeName(c.office))),
            h("td", { class: "num" }, String(c.metrics)), h("td", { class: "num" }, String(c.with_evidence)), h("td", { class: "num" }, `${c.ready}`),
            h("td", {}, h("div", { class: "meter-cell" }, meter((100 * c.ready) / c.metrics))))))),
        h("p", { class: "small muted" }, "Source: ", a.source.url ? h("a", { href: a.source.url, target: "_blank", rel: "noopener noreferrer" }, `${a.source.publisher}, ${a.source.title}`) : a.source.title,
          `. Evidence: ${a.corpus.files} files (${(a.corpus.bytes / 1e9).toFixed(1)} GB) of the ${cycle()} evidence folder, indexed by path.`)) }] });
  }
  const bench = workbench(queue, overview());
  if (ctx.query.open) setTimeout(() => queue.pick(ctx.query.open), 0);
  return bench.el;
}

// 14.5: NAAC Basic (binary) Accreditation, draft framework. Each of the 68 draft metrics for universities (10 attributes)
// is matched to the Cycle 1 metrics that already collect its data, and the matched metrics are read live from the
// NAAC engine, so the bridge shows what can be carried over, what is partly held and what must be collected anew.
// The crosswalk is a working judgement kept in data/naac_basic_draft.json; replace that file when NAAC publishes
// the final ISAR metric list.
const REL = { D: [tt("Carry over"), "ok"], P: [tt("Partly held"), "warn"], N: [tt("New data"), "bad"] };
async function basicTab(ctx) {
  const [a, x] = await Promise.all([api("/api/accreditation/NAAC-HS"),
    fetch("data/naac_basic_draft.json").then((r) => { if (!r.ok) throw new Error("The draft framework file data/naac_basic_draft.json is missing."); return r.json(); })]);
  const gu = currentLang() === "gu";
  const L = (o, k) => (gu && o[`${k}_gu`]) || o[`${k}_en`] || o[k];
  const title = (m) => (gu ? m.gu : m.en);
  const byCode = Object.fromEntries(a.metrics.map((m) => [m.code, m]));
  const attrOf = Object.fromEntries(x.attributes.map((t) => [t.n, t]));
  const items = x.metrics.map((m) => ({ ...m, id: m.code, n: Number(m.code.split(".")[0]) }));
  const oldReady = (m) => m.old.filter((c) => byCode[c]?.state === "approved").length;
  const queue = queuePane({
    title: "Draft metrics", items, key: (m) => m.id, searchLabel: "Search metric number or words",
    note: gu ? `${x.attributes.length} ગુણધર્મોમાં ${items.length} ડ્રાફ્ટ મેટ્રિક્સ` : `${items.length} draft metrics in ${x.attributes.length} attributes`,
    text: (m) => `${m.code} ${m.en} ${m.gu} ${m.old.join(" ")}`,
    filters: [
      { id: "a", label: "Attributes", initial: ctx.query.attribute || "", options: x.attributes.map((t) => [String(t.n), `${t.n}. ${gu ? t.gu : t.en}`]), test: (m, v) => String(m.n) === v },
      { id: "r", label: "Relations", options: Object.entries(REL).map(([k, [l]]) => [k, l]), test: (m, v) => m.rel === v },
    ],
    row: (m) => ({
      meta: [h("span", { class: `chip ${REL[m.rel][1]}` }, tt(REL[m.rel][0])), m.window ? h("span", { class: "chip" }, m.window) : null].filter(Boolean),
      title: `${m.code} ${title(m)}`, aside: m.old.length ? m.old.join(", ") : "—",
      sub: `${m.n}. ${gu ? attrOf[m.n].gu : attrOf[m.n].en}` }),
    onPick: (m) => bench.show(m ? pane(m) : overview()),
  });
  function oldTable(codes) {
    if (!codes.length) return h("p", { class: "notice" }, "No Cycle 1 metric collects this. Start a new register or survey for it.");
    return h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "Cycle 1 metrics that hold the data"),
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, tt("Cycle 1 metric")), h("th", { scope: "col" }, tt("Value")), h("th", { scope: "col" }, tt("Status")), h("th", { scope: "col", class: "num" }, tt("Files")))),
      h("tbody", {}, codes.map((c) => { const om = byCode[c]; if (!om) return h("tr", {}, h("td", {}, c), h("td", { colspan: 3 }, "Not held in this console"));
        const [l, k] = STATE(om);
        return h("tr", { class: "clickable", tabindex: "0", onclick: () => { location.hash = ctx.href("quality/naac", { open: om.id }); } },
          h("th", { scope: "row" }, `${om.code} `, h("span", { class: "sub" }, om.title)),
          h("td", {}, om.cycle1_value ? String(om.cycle1_value) : h("span", { class: "muted" }, "—")),
          h("td", {}, h("span", { class: `chip ${k}` }, l)), h("td", { class: "num" }, String(om.evidence_files || 0))); })));
  }
  function pane(m) {
    const t = attrOf[m.n];
    return inspectorPane({
      title: `Draft ${m.code}`, sub: title(m), back: () => queue.clear(),
      chips: [h("span", { class: `chip ${REL[m.rel][1]}` }, tt(REL[m.rel][0])), h("span", { class: "chip" }, gu ? t.cat_gu : t.cat), m.window ? h("span", { class: "chip" }, `Window: ${m.window}`) : null].filter(Boolean),
      actions: m.old.length ? [h("a", { class: "btn small", href: ctx.href("quality/naac", { open: byCode[m.old[0]]?.id }) }, `Open ${m.old[0]}`)] : [],
      tabs: [{ id: "m", label: "Mapping", render: () => h("div", { class: "stack-lg" },
        kv([[tt("Attribute"), `${t.n}. ${gu ? t.gu : t.en} (${gu ? t.cat_gu : t.cat})`], [tt("Relation"), tt(REL[m.rel][0])],
          [tt("What to add or change"), gu ? m.add_gu : m.add_en], [tt("Counting window"), m.window || "As NAAC's final manual states"],
          [tt("Cycle 1 metrics ready"), m.old.length ? `${oldReady(m)} of ${m.old.length}` : "None mapped"]]),
        h("div", { class: "wb-section" }, h("h3", {}, tt("Cycle 1 metrics that hold the data")), oldTable(m.old)),
        h("p", { class: "small muted" }, L(x, "method"))) }],
    });
  }
  function overview() {
    const tot = x.totals, n = items.length;
    return inspectorPane({ title: gu ? "મૂળભૂત માન્યતા, ડ્રાફ્ટ માળખું" : "Basic Accreditation, draft framework", sub: L(x, "status"),
      tabs: [
        { id: "o", label: "Coverage", render: () => h("div", { class: "stack-lg" },
          strip([{ label: tt("Carry over"), value: `${tot.D} of ${n}`, meta: `${Math.round((100 * tot.D) / n)}%` },
            { label: tt("Partly held"), value: `${tot.P} of ${n}`, meta: `${Math.round((100 * tot.P) / n)}%` },
            { label: tt("New data"), value: `${tot.N} of ${n}`, meta: `${Math.round((100 * tot.N) / n)}%` }]),
          h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "Attributes"),
            h("thead", {}, h("tr", {}, h("th", { scope: "col" }, tt("Attribute")), h("th", { scope: "col", class: "num" }, tt("Metrics")),
              h("th", { scope: "col", class: "num" }, tt("Carry over")), h("th", { scope: "col", class: "num" }, tt("Partly held")), h("th", { scope: "col", class: "num" }, tt("New data")),
              h("th", { scope: "col" }, tt("Cycle 1 metrics ready")))),
            h("tbody", {}, x.attributes.map((t) => { const rows = items.filter((m) => m.n === t.n); const codes = [...new Set(rows.flatMap((m) => m.old))];
              const ready = codes.filter((c) => byCode[c]?.state === "approved").length;
              return h("tr", { class: "clickable", tabindex: "0", onclick: () => { location.hash = ctx.href("quality/basic", { attribute: t.n }); } },
                h("th", { scope: "row" }, `${t.n}. ${gu ? t.gu : t.en}`, h("span", { class: "sub" }, gu ? t.cat_gu : t.cat)),
                h("td", { class: "num" }, String(rows.length)), h("td", { class: "num" }, String(t.counts.D)), h("td", { class: "num" }, String(t.counts.P)),
                h("td", { class: "num" }, String(t.counts.N)), h("td", {}, h("div", { class: "meter-cell" }, meter(codes.length ? (100 * ready) / codes.length : 0), h("span", { class: "sub" }, `${ready} of ${codes.length}`)))); }))),
          h("p", { class: "small muted" }, L(x, "method")),
          h("p", { class: "small muted" }, L(x, "later_draft")),
          h("p", { class: "small muted" }, `Source: ${x.source}.`)) },
        { id: "u", label: `${tt("Not used")} (${x.old_unused.length})`, render: () => h("div", { class: "stack" },
          h("p", { class: "small muted" }, "Cycle 1 metrics no draft metric draws on. Keep their records: some return in later drafts, and AQAR still asks for them until the new framework applies."),
          h("ul", { class: "plain-list" }, x.old_unused.map((c) => { const om = byCode[c];
            return h("li", {}, h("a", { href: ctx.href("quality/naac", { open: om?.id }) }, c), om ? ` ${om.title}` : ""); }))) },
      ] });
  }
  const bench = workbench(queue, overview());
  if (ctx.query.open) setTimeout(() => queue.pick(ctx.query.open), 0);
  return bench.el;
}

function metricPane(ctx, a, m, ki, back) {
  const u = ctx.user;
  const [stateLabel, stateKind] = STATE(m);
  const canIssue = u.can_approve && u.writable_offices.includes(m.office) && (!m.state || m.state === "approved");
  const history = [m.dvv_queried ? `Queried by NAAC in the ${cycle()} DVV exchange` : `Not queried in the ${cycle()} DVV exchange`,
    m.dvv_revalidated ? "Re-validated after the DVV exchange: treat as high risk next cycle" : null].filter(Boolean);
  return inspectorPane({
    title: `NAAC ${m.code}`, sub: m.title, back,
    chips: [h("span", { class: `chip ${stateKind}` }, stateLabel), typeBadge(m.kind),
      !m.provenance && m.title_status ? titleChip(m.title_status) : h("span", { class: `chip ${m.provenance === 2 ? "ok" : m.provenance === 1 ? "" : "warn"}` }, PROV[m.provenance][0])],
    actions: [m.state && m.state !== "approved" ? h("a", { class: "btn small", href: ctx.href("quality/directives") }, "Open the directive") : null,
      h("a", { class: "btn small", href: ctx.href("quality/aqar", { open: `B:${m.code}` }) }, "Open in the AQAR")].filter(Boolean),
    tabs: [
      { id: "s", label: "Summary", render: async () => {
        const people = canIssue ? await api("/api/users/assignable") : [];
        return h("div", { class: "stack-lg" },
          kv([["Criterion", `${m.criterion}. ${a.criteria.find((c) => c.n === m.criterion).name}`], ["Key indicator", `${m.key_indicator} ${ki[m.key_indicator] || ""}`],
            ["Type", m.kind === "Q" ? "Quantitative: a number a validator can recount" : "Qualitative: a description with evidence"],
            [`${cycle()} value`, m.cycle1_value ? h("span", {}, m.cycle1_value, m.note ? h("span", { class: "sub" }, m.note) : null) : "Not recorded in the DVV exchange"],
            ["Submitted in the SSR", m.ssr_blank ? h("span", { class: "chip warn" }, "Filed blank") : m.ssr_value ? h("span", {}, m.ssr_value, ssrDiffers(m) ? h("span", { class: "sub" }, "Differs from the DVV figure, which is the later one and stands.") : null)
              : (m.kind === "L" ? "Narrative response" : "No value printed")],
            ["Verification", `${history.join(". ")}.`], ["Responsible office", ctx.officeName(m.office)],
            m.assigned_to ? ["Assigned to", `${m.assigned_to}, due ${fmtDate(m.due_on)}`] : null]),
          canIssue ? h("div", { class: "wb-section" }, h("h3", {}, m.state === "approved" ? "Assign again for this cycle" : "Assign to an officer"), form([
            h("div", { class: "field-row" },
              field("Assign to", select("assigned_to", people.filter((p) => p.login !== u.login).map((p) => [p.login, `${p.display_name} (${p.login})`]), suggestAssignee(people, m.office, u.login))),
              field("Due by", h("input", { type: "date", name: "due_on", min: new Date().toISOString().slice(0, 10) }), "Empty means 30 days from today."),
              field("Priority", select("priority", [["high", "High"], ["normal", "Normal"], ["low", "Low"]], m.dvv_revalidated ? "high" : "normal"))),
          ], "Assign this metric", async (fd) => {
            await api("/api/directives", { method: "POST", body: { office: m.office, metric_id: m.id, assigned_to: fd.get("assigned_to"), priority: fd.get("priority"), due_on: fd.get("due_on") || null } });
            toast(`Metric ${m.code} assigned. It now appears in the officer's inbox.`); location.hash = ctx.href("quality/naac", { open: m.id });
          })) : null);
      } },
      { id: "c", label: "Calculation", render: async () => { const host = h("div", {}); const load = async () => host.replaceChildren(metricMakeup(ctx, await api(`/api/accreditation/NAAC-HS/${m.code}`), load)); await load(); return host; } },
      { id: "e", label: `Evidence${m.evidence_files ? ` (${m.evidence_files})` : ""}`, render: () => metricEvidence(ctx, m.code) },
      ...(m.series ? [{ id: "y", label: `${cycle()} by year`, render: () => columns(a.years.map((y, i) => ({ label: y, value: m.series[i] })), { label: `${m.code} by year`, format: (x) => num(x) }) }] : []),
    ],
  });
}

// The officer who usually owns an office's work, proposed first; anyone else can still be chosen.
const OWNER_ROLE = { EXAMINATIONS: "coe", ACADEMIC: "dean", RESEARCH: "dean", STUDENTS: "dean", FACULTY: "dean", OUTREACH: "dean",
  QUALITY: "iqac", REPORTS: "iqac", POLICY: "iqac", PRIVACY: "iqac", EVIDENCE: "iqac", GOVERNANCE: "registrar" };
function suggestAssignee(people, office, me) {
  const want = OWNER_ROLE[office];
  return (people.find((p) => p.role === want && p.login !== me) || people.find((p) => p.role !== "chair" && p.login !== me))?.login;
}

// The SSR's printed value and the DVV figure, read as numbers where both are numbers.
function ssrDiffers(m) {
  const n = (x) => { const v = parseFloat(String(x ?? "").replace(/[%,₹\s]/g, "")); return Number.isFinite(v) ? v : null; };
  const a = n(m.cycle1_value), b = n(m.ssr_value);
  return a !== null && b !== null && Math.abs(a - b) > Math.max(0.05, Math.abs(a) * 0.005);
}
