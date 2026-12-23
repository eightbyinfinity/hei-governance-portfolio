// Councils: calendar of sittings, the statutory bodies, resolutions and action-taken reports, and one
// page per sitting that carries it from notice to gazette.
import { t } from "../i18n.js";
import { api, crumbs, dataTable, hashText, drawer, dueChip, empty, field, fileInput, figures, fmtDate, form, h, icon, pageHead, previewFile, select, src,
  statusChip, titleCell, toast, uploadEvidence, verdict } from "../ui.js";
import { hub, tabOf } from "./shared.js";
import { inspectorPane, queuePane, workbench } from "../kit.js";
import { draftAtr, draftMinutesDrawer, modelChip, reviewDraft } from "./copilot.js";

const TABS = [
  { id: "calendar", label: "Calendar" },
  { id: "bodies", label: "Bodies" },
  { id: "resolutions", label: "Resolutions" },
  { id: "actions", label: "Action taken" },
  { id: "committees", label: "Committees" },
  { id: "agenda", label: "Agenda proposals" },
  { id: "report", label: "Monthly report" },
];
const OUTCOME = { unanimous: "Carried unanimously", majority: "Carried by majority", deferred: "Deferred", rejected: "Not carried" };
const OUTCOME_KIND = { unanimous: "ok", majority: "ok", deferred: "warn", rejected: "bad" };
const DESIGNATIONS = ["Chair of Council (Vice-Chancellor)", "Registrar", "Dean of Academic Affairs", "Director, IQAC", "Controller of Examinations",
  "Finance Officer", "Dean of a faculty", "External member nominated by the State", "Student representative"];
const STATE_LABEL = { scheduled: "Notice issued", held: "Held, minutes pending", minuted: "Minuted, awaiting signatures", gazetted: "Gazetted" };
const stateOf = (m) => m.source_id === "INSTITUTION-DOCS" ? "Signed minutes on file" : STATE_LABEL[m.state];
const demoSrc = () => src("demonstration", "Demonstration council records. Not the records of any real university.");
// A body or sitting read from the institution's signed documents says so, with the file and pages.
const recSrc = (x) => x && x.source_id === "INSTITUTION-DOCS" ? src("official", `Read from ${x.document || "the institution's signed documents"}`)
  : x && x.source_id === "ENTERED" ? src("entered", "Entered in the console") : demoSrc();
const fromDocs = (bodies) => bodies.some((b) => b.source_id === "INSTITUTION-DOCS");

export async function councilsView(ctx) {
  const g = await api("/api/governance");
  ctx.ai = g.ai;
  const everySitting = g.bodies.flatMap((b) => b.meetings.map((m) => ({ ...m, body: b })));
  if (ctx.path[1] === "sitting") return sittingPage(ctx, g, everySitting, ctx.path[2]);
  // 14.1: the ribbon's year and semester choose the sittings; the others are counted and one click away, never hidden.
  const L = ctx.lens || {};
  const allYears = ctx.query.all === "1";
  const inLens = (m) => allYears || !L.year || !m.academic_year || (m.academic_year === L.year
    && (!L.semester || L.semester === "year" || !m.semester || m.semester === "year" || m.semester === L.semester));
  const sittings = everySitting.filter(inLens);
  const elsewhere = everySitting.length - sittings.length;

  const tab = tabOf(ctx, TABS, "calendar");
  const resolutions = sittings.flatMap((m) => m.resolutions.map((r) => ({ ...r, sitting: m })));
  const atrs = resolutions.filter((r) => r.atr_id);
  const closed = atrs.filter((r) => r.atr_state === "closed").length;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = sittings.filter((m) => m.state === "scheduled" && m.scheduled_for >= today).sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
  const awaiting = sittings.filter((m) => m.state === "minuted" && m.source_id !== "INSTITUTION-DOCS").length;
  const canManage = g.can_manage;

  const body = tab === "committees" ? await committeesTab(ctx) : tab === "agenda" ? await agendaTab(ctx, g) : tab === "report" ? await reportTab(ctx) : {
    calendar: () => calendar(ctx, sittings, canManage, g),
    bodies: () => bodiesTable(ctx, g.bodies),
    resolutions: () => resolutionsTable(ctx, resolutions),
    actions: () => actionsTable(ctx, atrs),
  }[tab]();

  return hub(ctx, {
    area: "councils", title: "Councils", current: tab,
    purpose: "Sittings from notice to gazetted minutes, and the action taken on every resolution.",
    actions: canManage ? h("button", { class: "btn primary", type: "button", onclick: () => noticeDrawer(ctx, g.bodies) }, "Issue a sitting notice") : null,
    tabs: TABS.map((t) => ({ ...t, n: { bodies: g.bodies.length, resolutions: resolutions.length, actions: atrs.length - closed || null }[t.id] })),
    figuresEl: figures([
      { value: String(upcoming.length), label: "Sittings scheduled", meta: [upcoming[0] ? `Next on ${fmtDate(upcoming[0].scheduled_for)}` : "None called"] },
      { value: String(awaiting), label: "Minutes awaiting signatures", meta: ["Registrar and Chair of Council"] },
      { value: atrs.length ? `${((100 * closed) / atrs.length).toFixed(1)}%` : "None", label: "Action-taken reports closed", meta: [`${closed} of ${atrs.length}`, fromDocs(g.bodies) ? "None imported: the signed minutes carry no action-taken reports" : demoSrc()] },
      { value: String(g.bodies.length), label: "Statutory bodies", meta: [fromDocs(g.bodies) ? src("official", "Read from the institution's signed minutes") : demoSrc()] },
    ]),
    body: elsewhere || allYears ? h("div", { class: "stack" },
      h("p", { class: "notice", role: "status" }, allYears ? "Showing sittings of every year. " : `${elsewhere} ${elsewhere === 1 ? "sitting is" : "sittings are"} in other years or semesters than ${L.year}${L.semester && L.semester !== "year" ? `, ${L.semester} semester` : ""}. `,
        h("a", { href: ctx.href(`councils/${tab}`, allYears ? {} : { all: "1" }) }, allYears ? `Show ${L.year} only` : "Show every year")), body) : body,
  });
}

// ------------------------------------------------ sittings (14.0-d): every sitting in a queue, filtered by stage and body;
// the overview is the pipeline from notice to gazette and where each body stands; a sitting reads beside the queue.
const STAGES = [["scheduled", "Notice issued"], ["held", "Held, minutes pending"], ["minuted", "Awaiting signatures"], ["gazetted", "Gazetted"]];
const stageOfSitting = (m) => (m.source_id === "INSTITUTION-DOCS" ? "gazetted" : m.state);
function calendar(ctx, sittings, canManage, g) {
  const today = new Date().toISOString().slice(0, 10);
  const pulse = () => h("ul", { class: "pulse-list" }, g.bodies.map((b) => {
    const mine = sittings.filter((m) => m.body_id === b.id);
    const last = mine.filter((m) => m.scheduled_for < today).sort((a, c) => c.scheduled_for.localeCompare(a.scheduled_for))[0];
    const next = mine.filter((m) => m.scheduled_for >= today).sort((a, c) => a.scheduled_for.localeCompare(c.scheduled_for))[0];
    return h("li", {}, h("strong", {}, b.name),
      h("span", { class: "sub" }, `${mine.length} ${mine.length === 1 ? "sitting" : "sittings"} on record. ${last ? `Last ${fmtDate(last.scheduled_for)}` : "None held"}${next ? `; next ${fmtDate(next.scheduled_for)}` : ""}.`));
  }));
  const overview = () => inspectorPane({ title: "Sittings by stage", sub: "From notice to gazette. A sitting moves right as each step is done; select one to read it.",
    actions: canManage ? [h("button", { class: "btn small", type: "button", onclick: () => noticeDrawer(ctx, g.bodies) }, "Issue a sitting notice")] : [],
    tabs: [{ id: "p", label: "Pipeline", render: () => pipeline(ctx, sittings, { bare: true }) }, { id: "b", label: "Where each body stands", render: () => g.bodies.length ? pulse() : h("p", { class: "muted" }, "No statutory body is set up.") }] });
  const pane = (m) => {
    const atrs = m.resolutions.filter((r) => r.atr_id);
    return inspectorPane({ title: `${m.body.name}, sitting ${m.number}`, sub: `${fmtDate(m.scheduled_for)}. ${stateOf(m)}.`, back: () => queue.clear(),
      chips: [statusChip(stateOf(m).toLowerCase())],
      actions: [h("a", { class: "btn small primary", href: ctx.href(`councils/sitting/${m.id}`) }, "Open the sitting")],
      tabs: [
        { id: "s", label: "Summary", render: () => h("dl", { class: "kv" },
          h("dt", {}, "Quorum"), h("dd", {}, m.quorum_met === null || m.quorum_met === undefined ? `${m.body.quorum_required} of ${m.body.member_count} needed; not certified yet`
            : h("span", { class: `chip ${m.quorum_met ? "ok" : "bad"}` }, m.quorum_met ? `Met${m.present_count ? `, ${m.present_count} present` : ""}` : "Not met")),
          h("dt", {}, "Agenda"), h("dd", {}, m.agenda?.length ? `${m.agenda.length} items` : "Not recorded"),
          h("dt", {}, "Resolutions"), h("dd", {}, String(m.resolutions.length)),
          h("dt", {}, "Signatures"), h("dd", {}, `${(m.attestations || []).length} of 2`),
          h("dt", {}, "Action-taken reports"), h("dd", {}, atrs.length ? `${atrs.filter((r) => r.atr_state === "closed").length} of ${atrs.length} closed` : "None raised")) },
        { id: "r", label: `Resolutions (${m.resolutions.length})`, render: () => m.resolutions.length ? h("ul", { class: "plain-list" }, m.resolutions.map((r) => h("li", {},
          h("strong", {}, `${r.item_no}. `), r.text, " ", r.outcome ? h("span", { class: `chip ${OUTCOME_KIND[r.outcome]}` }, OUTCOME[r.outcome]) : null)))
          : empty(m.state === "scheduled" ? "Resolutions are recorded once attendance is certified." : "No resolution was recorded.") },
      ] });
  };
  let bench;
  const queue = queuePane({
    title: "Sittings", items: sittings, key: (m) => m.id, searchLabel: "Search body or sitting",
    text: (m) => `${m.body.name} ${m.number} ${m.scheduled_for}`,
    filters: [{ id: "stage", label: "Stages", all: "Every stage", options: STAGES, test: (m, v) => stageOfSitting(m) === v },
      { id: "body", label: "Bodies", all: "Every body", options: g.bodies.map((b) => [b.id, b.name]), test: (m, v) => m.body_id === v }],
    sort: [{ id: "next", label: "Coming first", by: (x, y) => (x.scheduled_for >= today) === (y.scheduled_for >= today) ? (x.scheduled_for >= today ? x.scheduled_for.localeCompare(y.scheduled_for) : y.scheduled_for.localeCompare(x.scheduled_for)) : x.scheduled_for >= today ? -1 : 1 },
      { id: "new", label: "Latest first", by: (x, y) => y.scheduled_for.localeCompare(x.scheduled_for) }],
    row: (m) => ({ meta: [statusChip(stateOf(m).toLowerCase())], title: `${m.body.name}, sitting ${m.number}`, aside: fmtDate(m.scheduled_for.slice(0, 10)),
      sub: m.state === "scheduled" ? `Quorum needed: ${m.body.quorum_required} of ${m.body.member_count}` : `${m.resolutions.length} resolutions`,
      tone: m.state === "minuted" ? "warn" : "" }),
    empty: empty("No sitting is recorded.", canManage ? "Issue a notice to call a sitting." : "Sittings appear here when the Registrar issues a notice."),
    onPick: (m) => bench.show(m ? pane(m) : overview()),
  });
  bench = workbench(queue, overview());
  return bench.el;
}

// The sittings as a pipeline (12.17): notice, held, minuted and awaiting signatures, gazetted. Each column holds the
// sittings at that stage, so where council business is stuck is visible at a glance; a card opens the sitting.
function pipeline(ctx, sittings, { bare = false } = {}) {
  const stages = [["scheduled", "Notice issued"], ["held", "Held, minutes pending"], ["minuted", "Awaiting signatures"], ["gazetted", "Gazetted"]];
  const stageOf = (m) => m.source_id === "INSTITUTION-DOCS" ? "gazetted" : m.state;
  return h("section", { class: "panel pipeline-panel", ...(bare ? { "aria-label": "Sittings by stage" } : { "aria-labelledby": "pipe-title" }) },
    bare ? null : h("div", { class: "panel-head" }, h("div", {}, h("h2", { id: "pipe-title" }, "Sittings by stage"), h("p", {}, "From notice to gazette. A sitting moves right as each step is done."))),
    h("div", { class: "pipeline" }, stages.map(([k, label], i) => {
      const list = sittings.filter((m) => stageOf(m) === k).sort((a, b) => (k === "gazetted" ? b.scheduled_for.localeCompare(a.scheduled_for) : a.scheduled_for.localeCompare(b.scheduled_for)));
      const shown = list.slice(0, k === "gazetted" ? 4 : 6);
      return h("div", { class: `pipe-col stage-${k}` },
        h("div", { class: "pipe-head" }, h("span", { class: "pipe-step", "aria-hidden": "true" }, String(i + 1)), h("strong", {}, label), h("span", { class: "n" }, String(list.length))),
        shown.length ? shown.map((m) => h("a", { class: "pipe-card", href: ctx.href(`councils/sitting/${m.id}`) },
          h("strong", { class: "clamp" }, `${m.body.name}, sitting ${m.number}`),
          h("span", { class: "sub" }, fmtDate(m.scheduled_for.slice(0, 10))))) : h("p", { class: "small muted pipe-empty" }, "None at this stage"),
        list.length > shown.length ? h("p", { class: "small muted pipe-empty" }, `and ${list.length - shown.length} more`) : null);
    })));
}

// ------------------------------------------------ bodies, resolutions, action taken
function bodiesTable(ctx, bodies) {
  return h("section", { class: "panel flush" },
    dataTable({ caption: "Statutory bodies", rows: bodies, onOpen: (b) => bodyDrawer(ctx, b), columns: [
      { key: "name", label: "Body", title: true, sort: (b) => b.name, render: (b) => titleCell(b.name, null, recSrc(b)) },
      { key: "member_count", label: b0(bodies) ? "Named at latest sitting" : "Members", num: true, sort: (b) => b.member_count },
      { key: "rule", label: "Quorum rule", render: (b) => b.quorum_rule === "PERCENT" ? `${b.quorum_value}% of members` : `${b.quorum_value} members` },
      { key: "quorum_required", label: "Quorum needed", num: true },
      { key: "sittings", label: "Sittings", num: true, render: (b) => String(b.meetings.length) },
      { key: "last", label: "Latest sitting", render: (b) => b.meetings[0] ? fmtDate(b.meetings[0].scheduled_for) : h("span", { class: "muted" }, "None") },
    ] }));
}

const b0 = (bodies) => fromDocs(bodies);

// The people the signed documents name at this body's sittings, newest first, and on what basis.
function peopleBlock(b) {
  if (!b.people?.length) return null;
  const latest = b.meetings.find((m) => m.attendance?.length);
  return h("div", { class: "stack" }, h("h3", {}, "People named in the documents"),
    h("p", { class: "small muted" }, latest ? `Membership is read from the sittings, not from the statutes: the latest named list is of ${fmtDate(latest.scheduled_for)} (${latest.attendance[0].basis}).` : ""),
    dataTable({ caption: `People named at ${b.name} sittings`, rows: b.people, pageSize: 12, columns: [
      { key: "name", label: "Name", title: true, render: (p) => titleCell(p.name, p.role || null) },
      { key: "sittings", label: "Sittings", num: true },
      { key: "last_seen", label: "Named from, to", sort: (p) => p.last_seen,
        render: (p) => p.first_seen === p.last_seen ? p.first_seen.slice(0, 7) : `${p.first_seen.slice(0, 7)} to ${p.last_seen.slice(0, 7)}` },
    ] }));
}

function bodyDrawer(ctx, b) {
  const docs = b.source_id === "INSTITUTION-DOCS";
  drawer(b.name, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, docs ? "Named at the latest sitting" : "Members"), h("dd", {}, String(b.member_count)),
      h("dt", {}, "Quorum"), h("dd", {}, `${b.quorum_rule === "PERCENT" ? `${b.quorum_value}% of members` : `${b.quorum_value} members`}, so at least ${b.quorum_required} must be present`),
      h("dt", {}, "Source"), h("dd", {}, docs ? h("span", {}, recSrc(b), " ", b.document) : "Demonstration record. Membership comes from the university's statutes; set it in the configuration before real use."),
      docs && b.record_note ? [h("dt", {}, "Note"), h("dd", {}, b.record_note)] : null),
    peopleBlock(b),
    h("div", { class: "stack" }, h("h3", {}, "Sittings"),
      b.meetings.length ? h("ul", { class: "stack", style: { listStyle: "none" } }, b.meetings.map((m) => h("li", {},
        h("a", { href: ctx.href(`councils/sitting/${m.id}`) }, `Sitting ${m.number}, ${fmtDate(m.scheduled_for)}`), " ", statusChip(STATE_LABEL[m.state].toLowerCase()))))
        : h("p", { class: "muted" }, "No sitting recorded."))), { subtitle: "Statutory body" });
}

function resolutionsTable(ctx, rows) {
  if (!rows.length) return h("section", { class: "panel" }, empty("No resolution is recorded.", "Resolutions are recorded in a sitting that met its quorum."));
  return h("section", { class: "panel flush" },
    dataTable({ caption: "Resolutions", rows, onOpen: (r) => { location.hash = ctx.href(`councils/sitting/${r.sitting.id}`); },
      initialSort: { key: "date", dir: -1 }, columns: [
        { key: "item_no", label: "Item", sort: (r) => r.item_no },
        { key: "text", label: "Resolution", title: true, render: (r) => titleCell(r.text, `${r.sitting.body.name}, sitting ${r.sitting.number}`) },
        { key: "date", label: "Date", sort: (r) => r.sitting.scheduled_for, render: (r) => fmtDate(r.sitting.scheduled_for) },
        { key: "outcome", label: "Outcome", render: (r) => r.outcome ? h("span", { class: `chip ${OUTCOME_KIND[r.outcome]}` }, OUTCOME[r.outcome]) : statusChip(r.status) },
        { key: "atr", label: "Action taken", render: (r) => !r.atr_id ? h("span", { class: "muted" }, "None needed") : r.atr_state === "open" ? dueChip(r.due_on) : statusChip(r.atr_state) },
      ] }));
}

function actionsTable(ctx, rows) {
  let filter = "open";
  const host = h("div", {});
  const sel = select("f", [["open", "Not yet closed"], ["closed", "Closed"], ["", "All"]], filter, { "aria-label": "Show", onchange: () => { filter = sel.value; render(); } });
  function render() {
    const list = rows.filter((r) => !filter || (filter === "open" ? r.atr_state !== "closed" : r.atr_state === "closed"));
    host.replaceChildren(list.length ? dataTable({ caption: "Action-taken reports", rows: list, onOpen: (r) => { location.hash = ctx.href(`councils/sitting/${r.sitting.id}`); },
      initialSort: { key: "due", dir: 1 }, columns: [
        { key: "item_no", label: "Item" },
        { key: "text", label: "Resolution", title: true, render: (r) => titleCell(r.text, r.action_taken ? `Action taken: ${r.action_taken}` : `${r.sitting.body.name}, sitting ${r.sitting.number}`) },
        { key: "owner", label: "Responsible office", render: (r) => ctx.officeName(r.owner_office) },
        { key: "due", label: "Due", sort: (r) => r.due_on, render: (r) => r.atr_state === "closed" ? fmtDate(r.due_on) : dueChip(r.due_on) },
        { key: "state", label: "State", render: (r) => statusChip(r.atr_state === "open" ? "not reported" : r.atr_state) },
      ] }) : filter === "open" ? h("div", { class: "empty rich" },
          h("strong", {}, rows.length ? "Every action-taken report is closed." : "No action-taken report is open."),
          h("p", {}, "A report opens for each resolution that asks an office to act. It closes when that office files what it did, with its evidence, and the Registrar accepts it; the next sitting reads the closed reports into its minutes."),
          h("span", { class: "benchmark" }, rows.length ? `${rows.length} ${rows.length === 1 ? "report is" : "reports are"} on record, all closed.` : "None on record: the councils' sittings carry no resolution that asks an office to act."),
          rows.length ? h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => { filter = "closed"; sel.value = "closed"; render(); } }, "Show the closed reports"),
            h("a", { class: "btn", href: ctx.href("councils/resolutions") }, "Open the resolutions")) : h("div", { class: "actions" }, h("a", { class: "btn", href: ctx.href("councils/resolutions") }, "Open the resolutions")))
        : empty("No report matches.", "Choose another filter."));
  }
  render();
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Action-taken reports"),
      h("p", {}, "Each carried resolution opens a report due 90 days after the sitting. A second officer closes it.")), sel),
    host);
}

// ------------------------------------------------ one sitting, notice to gazette
function sittingPage(ctx, g, sittings, id) {
  const m = sittings.find((x) => x.id === id);
  if (!m) return h("div", { class: "page" }, pageHead("Sitting not found", "It may have been opened from an old link."), h("a", { class: "btn", href: ctx.href("councils") }, "Back to Councils"));
  const b = m.body, u = ctx.user, canManage = g.can_manage;
  const signedRoles = new Set((m.attestations || []).map((a) => a.role));
  const signedLogins = new Set((m.attestations || []).map((a) => a.signed_by));
  const actions = [];
  if (canManage && m.state === "scheduled") actions.push(h("button", { class: "btn primary", type: "button", onclick: () => attendanceDrawer(ctx, b, m) }, "Certify attendance"));
  if (canManage && m.state === "held" && m.quorum_met) actions.push(h("button", { class: "btn primary", type: "button", onclick: () => resolutionDrawer(ctx, b, m) }, "Record a resolution"));
  if (canManage && m.state === "scheduled") actions.push(h("button", { class: "btn", type: "button", onclick: () => confirmDrawer(ctx, b, m) }, "Record confirmations"));
  if (canManage && m.state === "held") actions.push(h("button", { class: "btn primary", type: "button", onclick: () => draftMinutesDrawer(ctx, m, g.ai) }, icon("spark", 18), "Draft the minutes"));
  if (canManage && m.state === "held") actions.push(h("button", { class: "btn", type: "button", onclick: () => minutesDrawer(ctx, m) }, "Record the minutes myself"));
  const openDraft = (m.drafts || []).find((d) => d.state === "draft");
  if (canManage && m.state === "held" && openDraft) actions.push(h("button", { class: "btn", type: "button", onclick: async () => reviewDraft(ctx, await api(`/api/drafts/${openDraft.id}`), { title: "Review the draft minutes", approveLabel: "Approve and record the minutes" }) }, "Open the waiting draft"));
  const docs = m.source_id === "INSTITUTION-DOCS";
  // 14.2: a sitting read from the institution's documents is shown with its own signed minutes (the source document);
  // no PDF is generated over it. Minutes recorded in the console can be exported, and say so.
  if (!docs && m.minutes) actions.push(
    h("a", { class: "btn", href: `/api/meetings/${encodeURIComponent(m.id)}/minutes?download=1`, download: `sitting-${m.id}-minutes.pdf` }, icon("download", 18), "Export these minutes as PDF"),
  );
  if (!docs && m.state === "minuted" && u.can_attest && !signedRoles.has(u.role) && !signedLogins.has(u.login))
    actions.push(h("button", { class: "btn primary", type: "button", onclick: () => attest(ctx, m) }, icon("seal", 18), "Attest the minutes"));

  const present = m.present_count;
  const steps = [
    ["Notice issued", m.created_by === "import" || !!m.notice_issued_at],
    ["Attendance certified", m.quorum_met !== null && m.quorum_met !== undefined],
    ["Resolutions recorded", m.resolutions.length > 0],
    ["Minutes recorded", m.state === "minuted" || m.state === "gazetted"],
    ["Registrar signed", signedRoles.has("registrar")],
    ["Chair signed", signedRoles.has("chair")],
    ["Gazetted", m.state === "gazetted"],
  ];
  const lastDone = steps.reduce((k, [, done], i) => (done ? i : k), -1);
  const nowIdx = lastDone + 1 < steps.length ? lastDone + 1 : -1;     // the step after the furthest one completed

  const atrRows = m.resolutions.filter((r) => r.atr_id);
  const tabs = [
    { id: "d", label: "Details and agenda", render: () => h("div", { class: "cols" },
      h("section", { class: "panel stack" }, h("h2", {}, "Details"),
          h("dl", { class: "kv" },
            h("dt", {}, "Body"), h("dd", {}, b.name),
            h("dt", {}, "Date"), h("dd", {}, fmtDate(m.scheduled_for)),
            h("dt", {}, "Notice"), h("dd", {}, m.notice_issued_at ? `Issued ${fmtDate(m.notice_issued_at)} and entered in the dispatch register` : m.created_by === "import" ? "Imported record" : "Not issued"),
            h("dt", {}, "Quorum needed"), h("dd", {}, `${b.quorum_required} of ${b.member_count} members`),
            m.state === "scheduled" ? [h("dt", {}, "Confirmed so far"), h("dd", {}, m.confirmed_count === null || m.confirmed_count === undefined ? "No confirmations recorded"
              : h("span", {}, `${m.confirmed_count} members `, h("span", { class: `chip ${m.confirmed_count >= b.quorum_required ? "ok" : "warn"}` }, m.confirmed_count >= b.quorum_required ? "Quorum assured" : "Quorum at risk")))] : null,
            h("dt", {}, "Attendance"), h("dd", {}, docs ? (m.attendance?.length ? `${m.attendance.length} named (${m.attendance[0].basis === "circulated" ? "agenda circulation list, not attendance" : m.attendance[0].basis})` : "Not named in the document")
              : m.quorum_met === null || m.quorum_met === undefined ? "Not certified yet"
              : present === null || present === undefined ? (m.quorum_met ? "Quorum recorded as met (imported record)" : "Quorum not met")
              : h("span", {}, `${present} present. `, h("span", { class: `chip ${m.quorum_met ? "ok" : "bad"}` }, m.quorum_met ? "Quorum met" : "Quorum not met"))),
            h("dt", {}, "Source"), h("dd", {}, m.source_id === "ENTERED" ? `Entered by ${m.created_by}` : m.source_id === "INSTITUTION-DOCS" ? h("span", {}, recSrc(m), " ", m.document) : demoSrc()),
            m.record_note ? [h("dt", {}, "Note"), h("dd", {}, m.record_note)] : null)),
      docs ? h("section", { class: "panel stack" }, h("h2", {}, "Named in the document"),
          m.attendance?.length ? h("ol", { style: { paddingLeft: "20px" }, class: "stack" }, m.attendance.map((a) => h("li", {}, a.name, a.role ? h("span", { class: "muted" }, `, ${a.role}`) : null)))
            : h("p", { class: "muted" }, "The document does not list names for this sitting."),
          h("p", { class: "small muted" }, "The signed document is the record and carries its own signatures; the console does not attest or gazette it again.")) :
        h("section", { class: "panel stack" }, h("h2", {}, "Agenda"),
          m.agenda.length ? h("ol", { style: { paddingLeft: "20px" }, class: "stack" }, m.agenda.map((a) => h("li", {}, a)))
            : m.state !== "scheduled" ? h("p", { class: "muted" }, "No agenda was recorded for this sitting.")
            : empty("The agenda is empty.", "Every sitting opens with the confirmation of the previous minutes and the action taken on its resolutions. Proposals from offices are added from the Agenda proposals tab.",
              ctx.user.writable_offices.includes("GOVERNANCE") ? h("button", { class: "btn", type: "button", onclick: async () => {
                try { await api(`/api/meetings/${encodeURIComponent(m.id)}/agenda`, { method: "POST", body: { items: [
                  "Confirmation of the minutes of the previous sitting", "Action taken on the resolutions of the previous sitting"] } });
                  toast("Standing items added. The ledger records the change."); ctx.reload(); } catch (err) { toast(err.message, "bad"); }
              } }, icon("plus", 18), "Add the standing items") : null))) },
    { id: "r", label: `Resolutions (${m.resolutions.length})`, render: () =>
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Resolutions"),
        h("p", {}, "A carried resolution opens an action-taken report due 90 days after the sitting."))),
      m.resolutions.length ? dataTable({ caption: "Resolutions of this sitting", rows: m.resolutions, columns: [
        { key: "item_no", label: "Item" },
        { key: "text", label: "Resolution", title: true, render: (r) => titleCell(r.text, [r.mover ? `Moved by ${r.mover}, seconded by ${r.seconder}.` : null, r.action_taken ? `Action taken: ${r.action_taken}` : null].filter(Boolean).join(" ")) },
        { key: "outcome", label: "Outcome", render: (r) => r.outcome ? h("span", { class: `chip ${OUTCOME_KIND[r.outcome]}` }, OUTCOME[r.outcome]) : statusChip(r.status) },
        { key: "atr", label: "Action taken", render: (r) => !r.atr_id ? h("span", { class: "muted" }, "None needed") : r.atr_state === "open" ? dueChip(r.due_on) : statusChip(r.atr_state) },
        { key: "act", label: "", render: (r) => atrAction(ctx, r) },
      ] }) : empty(m.state === "scheduled" ? "Resolutions are recorded once attendance is certified." : "No resolution was recorded.")) },
    { id: "a", label: `Action taken (${atrRows.length})`, render: () => atrRows.length ? h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Raised automatically when the minutes were gazetted: each carried resolution became a task on the owning office's reporting line, closed only when the work is verified."),
      dataTable({ caption: "Action-taken reports from this sitting", rows: atrRows, columns: [
        { key: "item_no", label: "Item" },
        { key: "text", label: "Resolution", title: true, render: (r) => titleCell(r.text, r.action_taken ? `Action taken: ${r.action_taken}` : null) },
        { key: "due", label: "Due", render: (r) => r.atr_state === "open" ? dueChip(r.due_on) : statusChip(r.atr_state) },
        { key: "act", label: "", render: (r) => atrAction(ctx, r) },
      ] })) : empty(m.state === "gazetted" ? "No resolution needed action." : "Action-taken reports are raised when the minutes are gazetted.") },
    ...(m.minutes && m.created_by !== "import" ? [{ id: "m", label: "Minutes", render: () =>
      h("section", { class: "panel stack" }, h("div", { class: "row between" }, h("h2", {}, "Minutes"),
      (m.drafts || []).find((d) => d.state === "approved") ? h("span", { class: "row" }, modelChip(m.drafts.find((d) => d.state === "approved").model), h("span", { class: "small muted" }, "Drafted, then approved by an officer")) : null),
      h("p", { class: "minutes-text" }, m.minutes)) }] : []),
    ...(m.state === "minuted" || m.state === "gazetted" ? [{ id: "s", label: "Signatures", render: () => attestations(m, ctx) }] : []),
  ];
  const pane = inspectorPane({ tabs });
  pane.classList.add("sections");
  return h("div", { class: "page fit bench sitting" },
    crumbs([["Councils", ctx.href("councils")], ["Sittings", ctx.href("councils/calendar")], [`${b.name}, sitting ${m.number}`]]),
    pageHead(`${b.name}, sitting ${m.number}`, `${fmtDate(m.scheduled_for)}. ${stateOf(m)}.`, actions),
    h("ol", { class: "stepper", "aria-label": "Progress of this sitting" }, steps.map(([label, done], i) =>
      h("li", { class: done ? "done" : i === nowIdx ? "now" : "" }, done ? icon("check", 16) : h("span", { class: "dot", "aria-hidden": "true" }), label,
        h("span", { class: "sr-only" }, done ? ", done" : i === nowIdx ? ", next step" : ", not yet")))),
    h("div", { class: "workbench single" }, pane));
}

// Two keys gazette the minutes (12.14 canvas): the Registrar prepares and signs, the Chair of Council countersigns.
// Each stage shows who signed, when, and the SHA-256 of the minutes they signed; the second signature stamps the seal.
let justGazetted = null;
function attestations(m, ctx) {
  const at = m.attestations || [];
  if (m.state !== "minuted" && m.state !== "gazetted") return null;
  const u = ctx?.user;
  const signedRoles = new Set(at.map((a) => a.role));
  const stage = (n, role, who, what) => {
    const a = at.find((x) => x.role === role);
    const mine = u && m.state === "minuted" && u.role === role && !a && !at.some((x) => x.signed_by === u.login);
    return h("div", { class: `gz-stage${a ? " signed" : ""}` },
      h("div", { class: "gz-num", "aria-hidden": "true" }, a ? icon("check", 18) : String(n)),
      h("div", { class: "stack", style: { gap: "4px" } },
        h("span", { class: "small muted" }, `Stage ${n}: ${what}`),
        h("strong", {}, who),
        a ? [h("span", { class: "small" }, `Signed by ${a.signed_by}, ${fmtDate(a.signed_at)}`), hashText(a.minutes_sha256, `Minutes SHA-256 ${a.minutes_sha256.slice(0, 16)}…`, "span")]
          : h("span", { class: "small muted" }, signedRoles.size ? "Waiting for this signature to gazette the minutes" : "Waiting"),
        mine ? h("div", {}, h("button", { class: "btn seal small", type: "button", onclick: () => attest(ctx, m) }, icon("seal", 16), n === 1 ? "Sign the minutes" : "Countersign and gazette")) : null));
  };
  const seal = m.state === "gazetted" ? gazetteSeal(m, justGazetted === m.id) : null;
  if (justGazetted === m.id) justGazetted = null;
  return h("section", { class: "panel stack" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Gazetting: two signatures")),
      h("p", {}, "The Registrar and the Chair of Council each sign the same minutes. The second signature gazettes them and seals the text in the ledger."))),
    h("div", { class: "gz-canvas" }, stage(1, "registrar", "Registrar", "prepare and sign"), h("span", { class: "gz-link", "aria-hidden": "true" }),
      stage(2, "chair", "Chair of Council (Vice-Chancellor)", "countersign"), h("span", { class: "gz-link", "aria-hidden": "true" }),
      h("div", { class: `gz-seal${seal ? " done" : ""}` }, seal || h("span", { class: "small muted" }, "The seal is stamped when both have signed."))),
    m.state === "gazetted" ? h("p", { class: "small muted" }, "Gazette fingerprint: ", hashText(m.gazette_hash, m.gazette_hash.slice(0, 24) + "…", "span")) : null);
}

function gazetteSeal(m, stamp) {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); kids.forEach((k) => e.append(k)); return e; };
  const date = fmtDate(m.attestations?.slice(-1)[0]?.signed_at || m.scheduled_for);
  return el("svg", { viewBox: "0 0 120 120", class: `gazette-seal${stamp ? " stamp" : ""}`, role: "img", "aria-label": `Gazetted ${date}` },
    el("circle", { cx: "60", cy: "60", r: "56", fill: "none", stroke: "currentColor", "stroke-width": "3" }),
    el("circle", { cx: "60", cy: "60", r: "47", fill: "none", stroke: "currentColor", "stroke-width": "1.2", "stroke-dasharray": "2 3" }),
    el("path", { d: "M44 60l11 11 22-24", fill: "none", stroke: "currentColor", "stroke-width": "5", "stroke-linecap": "round", "stroke-linejoin": "round" }),
    el("text", { x: "60", y: "92", "text-anchor": "middle", "font-size": "13", "font-weight": "700", fill: "currentColor" }, "Gazetted"),
    el("text", { x: "60", y: "37", "text-anchor": "middle", "font-size": "13", fill: "currentColor" }, date));
}

function atrAction(ctx, r) {
  const u = ctx.user;
  if (!r.atr_id) return null;
  if (r.atr_state === "open" && u.writable_offices.includes(r.owner_office))
    return h("button", { class: "btn small", type: "button", onclick: () => atrDrawer(ctx, r) }, r.action_draft ? "Submit action taken" : "Report action taken");
  if (r.atr_state === "submitted" && u.can_approve && r.submitted_by !== u.login)
    return h("button", { class: "btn small primary", type: "button", onclick: () => closeAtr(ctx, r) }, "Close report");
  if (r.atr_state === "submitted" && r.submitted_by === u.login) return h("span", { class: "small muted" }, "A second officer will close it");
  return null;
}

// ------------------------------------------------ forms (in the side drawer)
function noticeDrawer(ctx, bodies) {
  const today = new Date().toISOString().slice(0, 10);
  const { close } = drawer("Issue a sitting notice", form([
    field("Statutory body", select("body_id", bodies.map((b) => [b.id, `${b.name} (quorum ${b.quorum_required} of ${b.member_count})`]))),
    field("Date of sitting", h("input", { type: "date", name: "date", min: today, required: true })),
    field("Agenda", h("textarea", { name: "agenda", required: true }), "One item per line."),
  ], "Issue notice", async (d) => {
    const r = await api("/api/meetings", { method: "POST", body: { body_id: d.get("body_id"), scheduled_for: d.get("date"), agenda: String(d.get("agenda")).split("\n") } });
    close(); toast(`Notice issued for sitting ${r.number} and entered in the dispatch register.`);
    location.hash = ctx.href(`councils/sitting/${r.id}`);
  }), { subtitle: "The notice and agenda are entered in the ledger and the dispatch register." });
}

function attendanceDrawer(ctx, b, m) {
  const { close } = drawer("Certify attendance", form([
    h("p", { class: "muted" }, `${b.name} needs ${b.quorum_required} of ${b.member_count} members present. Below that, no resolution can be carried.`),
    field("Members present", h("input", { type: "number", name: "present", min: 0, max: b.member_count, required: true })),
  ], "Certify attendance", async (d) => {
    const r = await api(`/api/meetings/${encodeURIComponent(m.id)}/hold`, { method: "POST", body: { present_count: Number(d.get("present")) } });
    close(); toast(r.quorum_met ? "Quorum met. Resolutions can now be recorded." : `Quorum not met: ${r.required} were needed. No resolution can be carried.`, r.quorum_met ? "" : "bad");
    ctx.reload();
  }), { subtitle: `${b.name}, sitting ${m.number}` });
}

function resolutionDrawer(ctx, b, m) {
  const due = new Date(new Date(m.scheduled_for + "T00:00:00").getTime() + 90 * 86400000).toISOString().slice(0, 10);
  const list = h("datalist", { id: "designations" }, DESIGNATIONS.map((d) => h("option", { value: d })));
  const { close } = drawer("Record a resolution", form([
    list,
    field("Resolution", h("textarea", { name: "text", required: true, minlength: 8 }), "Begin with \"Resolved that…\"."),
    h("div", { class: "field-row" },
      field("Moved by", h("input", { name: "mover", list: "designations", required: true }), "Designation of the member."),
      field("Seconded by", h("input", { name: "seconder", list: "designations", required: true }), "A different member.")),
    h("div", { class: "field-row" },
      field("Outcome", select("outcome", Object.entries(OUTCOME), "unanimous")),
      field("Office responsible for action", select("owner_office", ctx.offices.map((o) => [o.code, o.name]), "GOVERNANCE"))),
    h("p", { class: "small muted" }, `If carried, an action-taken report is due on ${fmtDate(due)}.`),
  ], "Record resolution", async (d) => {
    const r = await api(`/api/meetings/${encodeURIComponent(m.id)}/resolutions`, { method: "POST",
      body: { text: d.get("text"), mover: d.get("mover"), seconder: d.get("seconder"), outcome: d.get("outcome"), owner_office: d.get("owner_office") } });
    close(); toast(r.atr_due ? `Resolution ${r.item_no} recorded. Action-taken report due ${fmtDate(r.atr_due)}.` : `Resolution ${r.item_no} recorded.`);
    ctx.reload();
  }), { subtitle: `${b.name}, sitting ${m.number}` });
}

function minutesDrawer(ctx, m) {
  const { close } = drawer("Record the minutes", form([
    field("Minutes", h("textarea", { name: "minutes", required: true, minlength: 20, style: { minHeight: "240px" } }),
      "Once recorded, the minutes cannot be changed. They go to the Registrar and the Chair of Council to sign."),
  ], "Record minutes", async (d) => {
    await api(`/api/meetings/${encodeURIComponent(m.id)}/minutes`, { method: "POST", body: { minutes: d.get("minutes") } });
    close(); toast("Minutes recorded and sent for signature."); ctx.reload();
  }));
}

async function attest(ctx, m) {
  try {
    const r = await api(`/api/meetings/${encodeURIComponent(m.id)}/attest`, { method: "POST" });
    if (r.gazetted) justGazetted = m.id;
    toast(r.gazetted ? "Second signature recorded. The minutes are gazetted." : "Your signature is recorded. The other signature will gazette the minutes.");
    ctx.reload();
  } catch (err) { toast(err.message, "bad"); }
}

function atrDrawer(ctx, r) {
  const { close } = drawer(`Report action taken on item ${r.item_no}`, form([
    h("p", { class: "muted" }, r.text),
    r.action_draft ? null : h("button", { class: "btn small", type: "button", onclick: () => { close(); draftAtr(ctx, r, ctx.ai); } }, icon("spark", 16), "Draft it with the copilot"),
    field("Action taken", h("textarea", { name: "action", required: true, minlength: 10, rows: 8 }, r.action_draft || ""),
      r.action_draft ? "An approved draft. Replace every [to confirm] before submitting." : null),
    field("Evidence file", fileInput(), "PDF, image, Word, Excel, CSV or text, up to 10 MB. Its SHA-256 fingerprint is recorded."),
  ], "Submit for closure", async (d) => {
    const file = d.get("file");
    if (!file || !file.size) throw new Error("Attach the evidence file. It must not be empty.");
    const ev = await uploadEvidence(file, `Action taken on resolution ${r.item_no}`, r.owner_office);
    await api(`/api/atr/${encodeURIComponent(r.atr_id)}/submit`, { method: "POST", body: { action_taken: d.get("action"), evidence_id: ev.id } });
    close(); toast("Submitted. A different officer will close it."); ctx.reload();
  }));
}

async function closeAtr(ctx, r) {
  try { await api(`/api/atr/${encodeURIComponent(r.atr_id)}/close`, { method: "POST" }); toast(`Action-taken report for item ${r.item_no} closed.`); ctx.reload(); }
  catch (err) { toast(err.message, "bad"); }
}

function confirmDrawer(ctx, b, m) {
  const { close } = drawer("Record confirmations", form([
    h("p", { class: "muted" }, `${b.quorum_required} of ${b.member_count} members are needed for quorum. Record how many have confirmed they will attend; the console warns 14 days ahead if it is fewer.`),
    field("Members who have confirmed", h("input", { name: "count", type: "number", min: 0, max: b.member_count, required: true, value: m.confirmed_count ?? "" })),
  ], "Save", async (fd) => {
    await api(`/api/meetings/${encodeURIComponent(m.id)}/confirmations`, { method: "POST", body: { count: Number(fd.get("count")) } });
    close(); toast("Saved and recorded in the ledger."); ctx.reload();
  }), { subtitle: `${b.name}, sitting ${m.number}` });
}

// ------------------------------------------------ agenda proposals from departments
const AGENDA_STATE = { submitted: ["Waiting for the Registrar", "warn"], placed: ["On the agenda", "ok"], returned: ["Returned", "bad"] };
async function agendaTab(ctx, g) {
  const a = await api("/api/agenda");
  const today = new Date().toISOString().slice(0, 10);
  const propose = a.offices.length ? h("button", { class: "btn primary", type: "button", onclick: () => proposeDrawer(ctx, g, a.offices) }, "Propose an item") : null;
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Agenda proposals"),
      h("p", {}, "A department proposes an item for a statutory body; the Registrar places it on a scheduled sitting or returns it with a reason.")), propose),
    a.items.length ? dataTable({ caption: "Agenda proposals", rows: a.items, onOpen: (it) => agendaDrawer(ctx, g, a, it, today), columns: [
      { key: "title", label: "Item", title: true, render: (it) => titleCell(it.title, `${it.body}${it.faculty ? `, ${ctx.facultyName(it.faculty)}` : ""}. Proposed by ${it.submitted_by}`) },
      { key: "office", label: "From", render: (it) => ctx.officeName(it.office) },
      { key: "at", label: "Proposed", render: (it) => fmtDate(it.submitted_at.slice(0, 10)) },
      { key: "state", label: "Status", render: (it) => h("span", { class: `chip ${AGENDA_STATE[it.state][1]}` }, AGENDA_STATE[it.state][0]) },
    ] }) : h("div", { class: "empty rich" },
      h("strong", {}, "No item has been proposed."),
      h("p", {}, "A department proposes an item with its background and the decision it asks for. The Registrar places it on the next sitting of the body it names, or returns it with a reason; either way the proposer is told."),
      h("span", { class: "benchmark" }, (() => {
        const next = g.bodies.flatMap((b) => b.meetings.filter((m) => m.state === "scheduled" && m.scheduled_for >= today).map((m) => ({ b, m })))
          .sort((x, y) => x.m.scheduled_for.localeCompare(y.m.scheduled_for))[0];
        return next ? `Next sitting that can take an item: ${next.b.name}, ${fmtDate(next.m.scheduled_for)}.` : "No sitting is scheduled yet; a proposal waits until one is.";
      })()),
      h("div", { class: "actions" }, propose, h("a", { class: "btn", href: ctx.href("councils/calendar") }, "See the council calendar"))));
}

function proposeDrawer(ctx, g, offices) {
  const { close } = drawer("Propose an agenda item", form([
    field("Body", select("body_id", g.bodies.map((b) => [b.id, b.name]))),
    field("Item", h("input", { name: "title", required: true, minlength: 5, maxlength: 200 }), "As it should read on the agenda."),
    field("Why the body should take it up", h("textarea", { name: "rationale", required: true, minlength: 10, maxlength: 2000 })),
    h("div", { class: "field-row" },
      field("On behalf of", select("office", offices.map((o) => [o, ctx.officeName(o)]))),
      field("Faculty", select("faculty", [["", "Whole university"], ...ctx.faculties.map((f) => [f.code, f.name])], ctx.scope || ""))),
  ], "Send to the Registrar", async (fd) => {
    await api("/api/agenda", { method: "POST", body: { body_id: fd.get("body_id"), title: fd.get("title"), rationale: fd.get("rationale"), office: fd.get("office"), faculty: fd.get("faculty") || null } });
    close(); toast("Sent to the Registrar. It is in the ledger."); ctx.reload();
  }));
}

function agendaDrawer(ctx, g, a, it, today) {
  const sittings = g.bodies.find((b) => b.id === it.body_id)?.meetings.filter((m) => m.state === "scheduled" && m.scheduled_for >= today) || [];
  const canDecide = a.can_place && it.state === "submitted" && it.submitted_by !== ctx.user.login;
  const place = canDecide && sittings.length ? form([
    field("Place on", select("meeting_id", sittings.map((m) => [m.id, `Sitting ${m.number}, ${fmtDate(m.scheduled_for)}`]))),
  ], "Place on the agenda", async (fd) => {
    const r = await api(`/api/agenda/${it.id}/place`, { method: "POST", body: { meeting_id: fd.get("meeting_id") } });
    close(); toast(`Placed as agenda item ${r.item_no}.`); ctx.reload();
  }) : null;
  const ret = canDecide ? form([field("Reason for returning it", h("input", { name: "note", required: true, minlength: 3, maxlength: 500 }))], "Return to the department", async (fd) => {
    await api(`/api/agenda/${it.id}/return`, { method: "POST", body: { note: fd.get("note") } });
    close(); toast("Returned with your reason."); ctx.reload();
  }) : null;
  const { close } = drawer(it.title, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "Body"), h("dd", {}, it.body),
      h("dt", {}, "From"), h("dd", {}, `${ctx.officeName(it.office)}${it.faculty ? `, ${ctx.facultyName(it.faculty)}` : ""}`),
      h("dt", {}, "Proposed by"), h("dd", {}, `${it.submitted_by}, ${fmtDate(it.submitted_at.slice(0, 10))}`),
      h("dt", {}, "Why"), h("dd", {}, it.rationale),
      h("dt", {}, "Status"), h("dd", {}, AGENDA_STATE[it.state][0], it.meeting_number ? h("span", { class: "sub" }, `Sitting ${it.meeting_number}, ${fmtDate(it.meeting_date)}`) : null,
        it.note ? h("span", { class: "sub" }, `Reason: ${it.note}`) : null)),
    place, ret,
    canDecide && !sittings.length ? h("p", { class: "small muted" }, "No sitting of this body is scheduled. Issue a notice first, then place the item.") : null,
    a.can_place && it.state === "submitted" && it.submitted_by === ctx.user.login ? h("p", { class: "small muted" }, "You proposed this item, so another officer of the Registrar's office decides it.") : null),
  { subtitle: "Agenda proposal" });
}

// ------------------------------------------------ monthly governance report
async function reportTab(ctx) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
  const month = months.includes(ctx.query.month) ? ctx.query.month : months[0];
  const r = await api(`/api/reports/monthly/${month}`);
  const rep = r.report;
  const sel = select("month", months.map((m) => [m, new Date(`${m}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })]), month,
    { "aria-label": "Month", onchange: () => { location.hash = ctx.href("councils/report", { month: sel.value }); } });
  const summaryBox = h("textarea", { name: "summary", rows: 7, maxlength: 4000 }, rep.summary || "");
  const signArea = r.signed
    ? verdict(r.verified, r.verified ? `Signed by ${r.signed_by} on ${fmtDate(r.signed_at.slice(0, 10))}; the content is unchanged` : "The signed content no longer matches its signature",
      `SHA-256 ${r.sha256}`)
    : h("div", { class: "stack" },
      field("Summary for the Vice-Chancellor and the Board", summaryBox, "Optional. Draft it with the copilot, then edit."),
      h("div", { class: "actions" },
        h("button", { class: "btn", type: "button", onclick: async () => {
          try {
            const st = await api("/api/ai/status");
            const d = await api(`/api/reports/monthly/${month}/summary`, { method: "POST", body: { use_ai: st.active } });
            summaryBox.value = d.output.text; toast(`${d.model === "template" ? "Template" : d.model} draft placed in the box. Read and edit it before signing.`);
          } catch (e) { toast(e.message, "bad"); }
        } }, icon("spark", 18), "Draft the summary"),
        r.can_sign ? h("button", { class: "btn primary", type: "button", onclick: async () => {
          try { const s = await api(`/api/reports/monthly/${month}/sign`, { method: "POST", body: { summary: summaryBox.value } }); toast(`Signed. Ledger entry #${s.ledger_seq}.`); ctx.reload(); }
          catch (e) { toast(e.message, "bad"); }
        } }, icon("seal", 18), "Sign the report") : h("span", { class: "small muted" }, "The Registrar or the Chair of Council signs it.")));
  const a = rep.action_taken;
  return h("article", { class: "stack-lg", "aria-labelledby": "rep-title" },
    h("section", { class: "panel stack-lg" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", { id: "rep-title" }, `Monthly governance report: ${sel.selectedOptions[0].textContent}`),
        h("p", {}, r.signed ? "Signed and fixed: the text below is exactly what was signed." : "Compiled now from the records. Signing fixes it with a SHA-256 and the institution's key.")),
        h("div", { class: "actions" }, sel, h("button", { class: "btn small", type: "button", onclick: () => window.print() }, icon("print", 18), "Print"))),
      rep.summary && r.signed ? h("p", { class: "prose" }, rep.summary) : null,
      h("dl", { class: "kv" },
        h("dt", {}, "Sittings in the month"), h("dd", {}, rep.sittings.length ? rep.sittings.map((s) => `${s.body} ${s.number} (${fmtDate(s.scheduled_for)}, ${s.state}, ${s.resolutions} resolutions)`).join("; ") : "None"),
        h("dt", {}, "Action-taken reports"), h("dd", {}, `${a.closed} of ${a.total} closed; ${a.overdue} overdue at the end of the month`),
        h("dt", {}, "Statutory duties completed"), h("dd", {}, rep.duties_completed.length ? rep.duties_completed.map((d) => `${d.title} (${fmtDate(d.done_on)})`).join("; ") : "None"),
        h("dt", {}, "Figures corrected"), h("dd", {}, rep.figures_changed.length ? rep.figures_changed.map((f) => `${f.figure} by ${f.by} (${f.reason || "no reason"})`).join("; ") : "None"),
        h("dt", {}, "Copilot drafts"), h("dd", {}, rep.copilot.length ? rep.copilot.map((c) => `${c.n} ${c.kind} ${c.state} (${c.model})`).join("; ") : "None"),
        h("dt", {}, "AQAR"), h("dd", {}, `${rep.accreditation.aqar_year}: ${rep.accreditation.aqar_complete_pct}% complete`),
        h("dt", {}, "Ledger"), h("dd", {}, `${rep.ledger.entries_in_month} entries in the month; ${rep.ledger.verify.ok ? "verified intact" : "fault found"}`))),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Early warnings"), h("p", {}, r.signed ? "As at signing." : "As the console sees them now."))),
      rep.warnings.length ? dataTable({ caption: "Early warnings", rows: rep.warnings, columns: [
        { key: "severity", label: "Level", render: (w) => h("span", { class: `chip ${w.severity === "high" ? "bad" : w.severity === "medium" ? "warn" : ""}` }, w.severity === "high" ? "High" : w.severity === "medium" ? "Medium" : "Low") },
        { key: "title", label: "Warning", title: true },
        { key: "office", label: "Office", render: (w) => ctx.officeName(w.office) },
      ] }) : empty("No early warning.")),
    h("section", { class: "panel stack" }, h("h2", {}, "Signature"), signArea));
}


// ------------------------------------------------ mandatory committees
async function committeesTab(ctx) {
  const cs = await api("/api/committees");
  const ago = (d) => (d ? Math.round((Date.now() - new Date(d + "T00:00:00").getTime()) / 86400000) : null);
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Mandatory committees"),
      h("p", {}, "Committees the regulations require, beside the statutory bodies. Record each meeting so the constitution and activity can be shown on demand."))),
    dataTable({ caption: "Mandatory committees", rows: cs, onOpen: (c) => committeeDrawer(ctx, c), columns: [
      { key: "name", label: "Committee", title: true, render: (c) => titleCell(c.name, c.required_by) },
      { key: "meets", label: "Meets", wrap: true },
      { key: "last", label: "Last met", sort: (c) => c.last_meeting || "", render: (c) => c.last_meeting ? `${fmtDate(c.last_meeting)}` : h("span", { class: "chip bad" }, "Never recorded") },
      { key: "ago", label: "Days since", num: true, render: (c) => { const n = ago(c.last_meeting); return n === null ? "" : n > 120 ? h("span", { class: "chip warn" }, String(n)) : String(n); } },
      { key: "office", label: "Office", render: (c) => ctx.officeName(c.office) },
    ] }));
}

function committeeDrawer(ctx, c) {
  const today = new Date().toISOString().slice(0, 10);
  const record = c.can_write ? form([
    field("Met on", h("input", { type: "date", name: "held_on", max: today, value: today, required: true })),
    h("label", { class: "row" }, h("input", { type: "checkbox", name: "report", style: { width: "auto", minHeight: 0 } }), "A report was adopted at this meeting"),
  ], "Record meeting", async (fd) => {
    await api(`/api/committees/${c.id}/meeting`, { method: "POST", body: { held_on: fd.get("held_on"), report: fd.get("report") === "on" } });
    close(); toast("Meeting recorded in the ledger."); ctx.reload();
  }) : null;
  const { close } = drawer(c.name, h("div", { class: "stack-lg" },
    h("p", {}, c.purpose),
    h("dl", { class: "kv" },
      h("dt", {}, "Required by"), h("dd", {}, c.required_by),
      h("dt", {}, "Meets"), h("dd", {}, c.meets),
      h("dt", {}, "Constituted"), h("dd", {}, c.constituted_on ? fmtDate(c.constituted_on) : "Not recorded"),
      h("dt", {}, "Last meeting"), h("dd", {}, c.last_meeting ? fmtDate(c.last_meeting) : "Not recorded"),
      h("dt", {}, "Last report"), h("dd", {}, c.last_report ? fmtDate(c.last_report) : "Not recorded"),
      h("dt", {}, "Office"), h("dd", {}, ctx.officeName(c.office))),
    h("div", { class: "stack" }, h("h3", {}, "Members, by role"), h("ul", { style: { paddingLeft: "20px" }, class: "stack" }, c.composition.map((r) => h("li", {}, r)))),
    h("p", { class: "small muted" }, "Dates are demonstration records. Composition follows the regulation named; check it against the current text."),
    record ? h("div", { class: "stack" }, h("h3", {}, "Record a meeting"), record) : null), { subtitle: "Mandatory committee" });
}
