// Compliance: data protection under the DPDP Act and Rules, grievance redressal, statutes and policies.
import { api, dataTable, daysUntil, drawer, dueChip, empty, field, figures, fmtDate, form, h, select, src, titleCell, toast, uploadEvidence } from "../ui.js";
import { strip } from "../kit.js";
import { hub, office, regOf, registerBench, registerSection, tabOf } from "./shared.js";
import { consentTab, retentionTab } from "./learners.js";
import { disclosuresTab, yearPlanTab } from "./lifecycle.js";

const TABS = [
  { id: "calendar", label: "Statutory calendar" },
  { id: "yearplan", label: "Year plan" },
  { id: "privacy", label: "Data protection" },
  { id: "consent", label: "Consent" },
  { id: "retention", label: "Retention" },
  { id: "disclosures", label: "Disclosures" },
  { id: "grievances", label: "Grievances" },
  { id: "policies", label: "Statutes and policies" },
];
const fw = (t) => src("framework", t);

export async function complianceView(ctx) {
  const tab = tabOf(ctx, TABS, "calendar");
  const [p, g, pol] = await Promise.all([office(ctx, "PRIVACY"), office(ctx, "GRIEVANCE"), office(ctx, "POLICY")]);
  const reqs = regOf(p, "requests").entries, breaches = regOf(p, "breaches").entries, griev = regOf(g, "grievances").entries, pols = regOf(pol, "policies").entries;
  const openReq = reqs.filter((e) => e.status !== "closed");
  const openBreach = breaches.filter((e) => ["detected", "contained"].includes(e.status));
  const openGriev = griev.filter((e) => !["resolved"].includes(e.status));
  const lateGriev = openGriev.filter((e) => e.data.resolve_by && daysUntil(e.data.resolve_by) < 0);
  const calAll = (await api("/api/calendar")).duties;
  const dutiesSoon = calAll.filter((d) => d.days_left <= 30), dutiesLate = calAll.filter((d) => d.days_left < 0).length;
  const review = pols.filter((e) => e.data.review_on && daysUntil(e.data.review_on) <= 90);

  let body;
  if (tab === "calendar") body = await calendarTab(ctx);
  else if (tab === "yearplan") body = await yearPlanTab(ctx);
  else if (tab === "disclosures") body = await disclosuresTab(ctx);
  else if (tab === "privacy") {
    body = registerBench(ctx, [{ data: p, code: "requests" }, { data: p, code: "breaches" }], { title: "Data requests and breaches",
      overview: h("div", { class: "stack-lg" },
        openBreach.length ? h("div", { class: "stack" }, openBreach.map((e) => {
          const due = new Date(new Date(e.data.detected_on + "T00:00:00").getTime() + 3 * 86400000).toISOString().slice(0, 10);
          const d = daysUntil(due);
          return h("p", { class: `notice ${d < 0 ? "bad" : "warn"}`, role: "alert" }, `Breach "${e.title}": the Board's report is ${d < 0 ? `overdue since ${fmtDate(due)}` : `due by ${fmtDate(due)}`}.`);
        })) : null,
        h("div", { class: "wb-section" }, h("h3", {}, "What the law asks"),
          h("ul", { class: "plain-list" },
            h("li", {}, "The Digital Personal Data Protection Rules were notified on 14 November 2025. Most duties apply 18 months later. ", fw("Digital Personal Data Protection Rules, 2025")),
            h("li", {}, "After a personal data breach, inform each affected person without delay, and send the Data Protection Board a detailed report within 72 hours."),
            h("li", {}, "Processing data of anyone under 18 needs verifiable consent from a parent or guardian. ", h("a", { href: ctx.href("compliance/consent") }, "See consent")),
            h("li", {}, "Logs of processing are to be kept for at least one year.")))) });
  } else if (tab === "consent") body = await consentTab(ctx);
  else if (tab === "retention") body = await retentionTab(ctx);
  else if (tab === "grievances") {
    // 14.1: the 15-day reply clock the UGC grievance regulations set, at a glance.
    const today = new Date().toISOString().slice(0, 10);
    const soon = openGriev.filter((e) => e.data.resolve_by && daysUntil(e.data.resolve_by) >= 0 && daysUntil(e.data.resolve_by) <= 3);
    const doneOn = (e) => e.data.resolved_on || String(e.updated_at || "").slice(0, 10);
    const closedG = griev.filter((e) => e.status === "resolved" && e.data.received_on && doneOn(e));
    const avg = closedG.length ? Math.round(closedG.reduce((n, e) => n + (new Date(doneOn(e)) - new Date(e.data.received_on)) / 86400000, 0) / closedG.length) : null;
    const within = closedG.filter((e) => !e.data.resolve_by || doneOn(e) <= e.data.resolve_by).length;
    body = registerSection(ctx, g, "grievances", { sortKey: "received_on",
      overview: h("div", { class: "wb-section" }, h("h3", {}, "The 15-day reply clock"),
        strip([
          { label: "Open", value: String(openGriev.length) },
          { label: "Due in 3 days", value: String(soon.length), tone: soon.length ? "warn" : "" },
          { label: "Past their date", value: String(lateGriev.length), tone: lateGriev.length ? "bad" : "" },
          { label: "Resolved within the date", value: closedG.length ? `${within} of ${closedG.length}` : "None yet", meta: avg === null ? null : `Average ${avg} days` },
        ]),
        h("p", { class: "small muted" }, `Each row shows the days left or the days over. Counted from the date received; today is ${fmtDate(today)}.`)) });
  }
  else body = registerSection(ctx, pol, "policies");

  return hub(ctx, {
    area: "compliance", title: "Compliance", current: tab, tabs: TABS,
    purpose: "Every recurring statutory duty with its owner and due date, data protection under the DPDP Act, grievances, and policies.",
    figuresEl: figures([
      { value: String(dutiesSoon.length), label: "Statutory duties due in 30 days", meta: [`${dutiesLate} overdue`] },
      { value: String(openReq.length), label: "Data requests open", meta: [openReq.filter((e) => e.data.respond_by && daysUntil(e.data.respond_by) < 0).length + " past their reply date"] },
      { value: String(openBreach.length), label: "Breaches not yet reported", meta: ["Board report within 72 hours"] },
      { value: String(openGriev.length), label: "Grievances open", meta: [`${lateGriev.length} past their date`] },

    ]),
    body,
  });
}


// ------------------------------------------------ statutory calendar
const FREQ = { monthly: "Every month", quarterly: "Every quarter", "half-yearly": "Every six months", annual: "Every year", biennial: "Every two years", "five-yearly": "Every five years", once: "Once" };

async function calendarTab(ctx) {
  const cal = await api("/api/calendar");
  const duties = cal.duties;
  let cat = "", mine = false;
  const host = h("div", {});
  const cats = [...new Set(duties.map((d) => d.category))];
  const selC = select("cat", [["", "All categories"], ...cats.map((c) => [c, c])], "", { "aria-label": "Category", onchange: () => { cat = selC.value; render(); } });
  const mineBox = h("label", { class: "row small" }, h("input", { type: "checkbox", onchange: (e) => { mine = e.target.checked; render(); }, style: { width: "auto", minHeight: 0 } }), "Only duties my offices own");
  function render() {
    const rows = duties.filter((d) => (!cat || d.category === cat) && (!mine || d.can_complete));
    host.replaceChildren(rows.length ? dataTable({ caption: "Statutory calendar", rows, onOpen: (d) => dutyDrawer(ctx, d), columns: [
      { key: "due", label: "Due", sort: (d) => d.next_due, render: (d) => dueChip(d.next_due) },
      { key: "title", label: "Duty", title: true, render: (d) => titleCell(d.title, d.reference) },
      { key: "office", label: "Owner", render: (d) => ctx.officeName(d.office) },
      { key: "freq", label: "Repeats", render: (d) => FREQ[d.frequency] },
      { key: "basis", label: "Date set by", render: (d) => d.due_basis === "framework" ? h("span", { class: "chip seal" }, "The rule") : h("span", { class: "chip" }, "Institution") },
    ] }) : empty("No duty matches.", "Clear the filters."));
  }
  render();
  const want = Number(ctx.query.open);
  if (want) { const d = duties.find((x) => x.id === want); if (d) setTimeout(() => dutyDrawer(ctx, d), 0); }
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Statutory calendar"),
        h("p", {}, "Every recurring duty, sorted by due date. Marking one done records it in the ledger and moves it to its next date."))),
      h("div", { class: "toolbar", style: { padding: "12px 24px", borderBottom: "1px solid var(--rule)" } }, selC, mineBox),
      host),
    cal.completed.length ? h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("h2", {}, "Recently done")),
      dataTable({ caption: "Recently completed duties", rows: cal.completed.slice(0, 10), columns: [
        { key: "title", label: "Duty", title: true },
        { key: "due_on", label: "Was due", render: (c) => fmtDate(c.due_on) },
        { key: "done_on", label: "Done", render: (c) => fmtDate(c.done_on) },
        { key: "done_by", label: "By" },
      ] })) : null,
    h("p", { class: "small muted" }, "Dates marked \"Institution\" are demonstration defaults: set them from the university's own statutes and certificates. ",
      "Dates marked \"The rule\" are fixed by the regulation named. Check each reference against its current text."));
}

function dutyDrawer(ctx, d) {
  const today = new Date().toISOString().slice(0, 10);
  const doneForm = d.can_complete ? form([
    field("Done on", h("input", { type: "date", name: "done_on", max: today, value: today, required: true })),
    field("Evidence (optional)", h("input", { type: "file", name: "file" }), "The filed return, the minutes or the certificate. Its fingerprint is recorded."),
    field("Note", h("textarea", { name: "note", maxlength: 500, style: { minHeight: "72px" } })),
  ], "Mark as done", async (fd) => {
    const file = fd.get("file");
    let evidence_id = null;
    if (file && file.size) evidence_id = (await uploadEvidence(file, d.title.slice(0, 180), d.office)).id;
    const r = await api(`/api/calendar/${d.id}/done`, { method: "POST", body: { done_on: fd.get("done_on"), note: fd.get("note") || "", evidence_id } });
    close(); toast(r.next_due ? `Done. Next due ${fmtDate(r.next_due)}.` : "Done. This was a one-time duty."); ctx.reload();
  }) : null;
  const { close } = drawer(d.title, h("div", { class: "stack-lg" },
    h("div", { class: "row" }, dueChip(d.next_due), h("span", { class: "chip" }, FREQ[d.frequency])),
    h("dl", { class: "kv" },
      h("dt", {}, "Due"), h("dd", {}, fmtDate(d.next_due)),
      h("dt", {}, "Owner"), h("dd", {}, ctx.officeName(d.office)),
      h("dt", {}, "Comes from"), h("dd", {}, d.reference),
      h("dt", {}, "Date set by"), h("dd", {}, d.due_basis === "framework" ? "The rule itself" : "The institution (demonstration default until set)"),
      h("dt", {}, "Category"), h("dd", {}, d.category)),
    doneForm ? h("div", { class: "stack" }, h("h3", {}, "Record it as done"), doneForm)
      : h("p", { class: "small muted" }, `Marked done by ${ctx.officeName(d.office)}.`)), { subtitle: "Statutory duty" });
}
